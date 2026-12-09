/**
 * CX: every file learners uploaded for one task (e.g. the LEP "Your photograph before Day 1"),
 * in one zip, each file named after the learner.
 *
 * The browser cannot fetch the files and zip them itself (the Storage bucket sends no CORS
 * header), so the zip is built here, saved under exports/, and handed back as a link.
 * Exports older than a day are removed on the next export.
 */
const crypto = require('crypto');
const zlib = require('zlib');

const COLLECTIONS = { lep: 'lep_submissions', bm100: 'bm100_submissions', mbw: 'mbw_submissions' };
const EXPORT_PREFIX = 'exports/task-files/';
const EXPORT_TTL_MS = 24 * 3600 * 1000;
const MAX_FILES = 400;
const MAX_TOTAL_BYTES = 450 * 1024 * 1024;

/** Storage object path inside a Firebase download URL (…/o/<encoded path>?alt=media…). */
function pathFromDownloadUrl(url) {
  const m = /\/o\/([^?#]+)/.exec(String(url || ''));
  if (!m) return null;
  try {
    return decodeURIComponent(m[1]);
  } catch {
    return null;
  }
}

/** Every stored file on one submission: the `files` list, else the single fileUrl/filePath. */
function submissionFiles(sub = {}) {
  const out = [];
  const seen = new Set();
  const add = (path, name, type) => {
    if (!path || seen.has(path)) return;
    seen.add(path);
    out.push({ path, name: name || path.split('/').pop(), type: type || null });
  };
  (Array.isArray(sub.files) ? sub.files : []).forEach((f) => add(pathFromDownloadUrl(f?.url), f?.name, f?.type));
  if (!out.length) add(sub.filePath || pathFromDownloadUrl(sub.fileUrl), sub.fileName, sub.fileType);
  return out;
}

function safeName(text, fallback) {
  const s = String(text || '')
    .normalize('NFKD')
    .replace(/[^\w .()-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 60);
  return s || fallback;
}

function extensionOf(name, type) {
  const m = /\.([A-Za-z0-9]{2,5})$/.exec(String(name || ''));
  if (m) return m[1].toLowerCase();
  const t = String(type || '');
  if (t.includes('jpeg')) return 'jpg';
  if (t.includes('png')) return 'png';
  if (t.includes('heic')) return 'heic';
  if (t.includes('pdf')) return 'pdf';
  return 'bin';
}

/** "Priya Sharma.jpg", "Priya Sharma (2).jpg" … — unique inside the zip. */
function zipEntryNames(items) {
  const used = new Map();
  return items.map((it) => {
    const base = safeName(it.learner, 'Learner');
    const ext = extensionOf(it.name, it.type);
    const key = `${base}.${ext}`.toLowerCase();
    const n = (used.get(key) || 0) + 1;
    used.set(key, n);
    return n === 1 ? `${base}.${ext}` : `${base} (${n}).${ext}`;
  });
}

/** A plain (stored, not compressed) zip: photos are already compressed. */
function buildZip(entries) {
  const locals = [];
  const centrals = [];
  let offset = 0;
  const date = new Date();
  const dosTime = (date.getHours() << 11) | (date.getMinutes() << 5) | Math.floor(date.getSeconds() / 2);
  const dosDate = ((date.getFullYear() - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate();
  for (const { name, data } of entries) {
    const nameBuf = Buffer.from(name, 'utf8');
    const crc = zlib.crc32(data) >>> 0;
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6); // UTF-8 names
    local.writeUInt16LE(0, 8);
    local.writeUInt16LE(dosTime, 10);
    local.writeUInt16LE(dosDate, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    local.writeUInt16LE(0, 28);
    locals.push(local, nameBuf, data);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(0, 10);
    central.writeUInt16LE(dosTime, 12);
    central.writeUInt16LE(dosDate, 14);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(data.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(nameBuf.length, 28);
    central.writeUInt32LE(offset, 42);
    centrals.push(central, nameBuf);
    offset += 30 + nameBuf.length + data.length;
  }
  const centralSize = centrals.reduce((n, b) => n + b.length, 0);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(centralSize, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, ...centrals, end]);
}

function learnerName(user = {}) {
  return (
    user.fullName ||
    user.displayName ||
    [user.firstName, user.lastName].filter(Boolean).join(' ') ||
    user.name ||
    user.email ||
    ''
  );
}

/**
 * @returns {{ ok, count, skipped, url?, fileName?, reason? }}
 */
async function runExportTaskFiles(db, bucket, data = {}, now = Date.now()) {
  const program = String(data.program || 'lep');
  const taskId = String(data.taskId || '').trim();
  const batchId = data.batchId ? String(data.batchId).trim() : '';
  const collection = COLLECTIONS[program];
  if (!collection || !taskId) return { ok: false, reason: 'Pick a programme and a task.' };

  let q = db.collection(collection).where('taskId', '==', taskId);
  if (batchId) q = q.where('batchId', '==', batchId);
  const snap = await q.limit(MAX_FILES).get();
  const subs = snap.docs.map((d) => d.data());
  if (!subs.length) return { ok: true, count: 0, skipped: 0, reason: 'No uploads for this task yet.' };

  const users = new Map();
  await Promise.all(
    [...new Set(subs.map((s) => s.userId).filter(Boolean))].map(async (uid) => {
      const u = await db.collection('users').doc(uid).get();
      users.set(uid, u.data() || {});
    })
  );

  const items = [];
  subs.forEach((s) => {
    const who = learnerName(users.get(s.userId)) || s.userId;
    submissionFiles(s).forEach((f) => items.push({ ...f, learner: who }));
  });
  const names = zipEntryNames(items);

  const entries = [];
  let skipped = 0;
  let total = 0;
  for (let i = 0; i < items.length; i += 1) {
    try {
      const [buf] = await bucket.file(items[i].path).download();
      if (total + buf.length > MAX_TOTAL_BYTES) {
        skipped += items.length - i;
        break;
      }
      total += buf.length;
      entries.push({ name: names[i], data: buf });
    } catch {
      skipped += 1;
    }
  }
  if (!entries.length) return { ok: false, count: 0, skipped, reason: 'The files could not be read from storage.' };

  // Old exports go first, so the folder never grows.
  try {
    const [old] = await bucket.getFiles({ prefix: EXPORT_PREFIX });
    await Promise.all(
      old
        .filter((f) => now - new Date(f.metadata?.timeCreated || 0).getTime() > EXPORT_TTL_MS)
        .map((f) => f.delete().catch(() => null))
    );
  } catch {
    /* cleanup is best effort */
  }

  const stamp = new Date(now).toISOString().slice(0, 16).replace(/[:T]/g, '-');
  const fileName = `${safeName(taskId, 'task')}${batchId ? `-${safeName(batchId, 'batch')}` : ''}-${stamp}.zip`;
  const path = `${EXPORT_PREFIX}${fileName}`;
  const token = crypto.randomUUID();
  await bucket.file(path).save(buildZip(entries), {
    contentType: 'application/zip',
    resumable: false,
    metadata: {
      contentDisposition: `attachment; filename="${fileName}"`,
      metadata: { firebaseStorageDownloadTokens: token },
    },
  });
  const url = `https://firebasestorage.googleapis.com/v0/b/${bucket.name}/o/${encodeURIComponent(path)}?alt=media&token=${token}`;
  return { ok: true, count: entries.length, skipped, url, fileName };
}

module.exports = {
  runExportTaskFiles,
  submissionFiles,
  pathFromDownloadUrl,
  zipEntryNames,
  buildZip,
  learnerName,
};
