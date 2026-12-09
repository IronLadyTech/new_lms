const test = require('node:test');
const assert = require('node:assert');
const ex = require('./exportTaskFiles');

const url = (p) => `https://firebasestorage.googleapis.com/v0/b/b.appspot.com/o/${encodeURIComponent(p)}?alt=media&token=t`;

test('storage path from a download URL', () => {
  assert.strictEqual(ex.pathFromDownloadUrl(url('lep/u1/lep-photo-day1/file/1_me.jpg')), 'lep/u1/lep-photo-day1/file/1_me.jpg');
  assert.strictEqual(ex.pathFromDownloadUrl('not a url'), null);
});

test('files list wins; old single-file uploads still found; no duplicates', () => {
  const a = url('lep/u1/t/file/1_a.jpg');
  assert.deepStrictEqual(
    ex.submissionFiles({ files: [{ url: a, name: 'a.jpg' }, { url: a, name: 'a.jpg' }], fileUrl: a, filePath: 'lep/u1/t/file/1_a.jpg' }).map((f) => f.path),
    ['lep/u1/t/file/1_a.jpg']
  );
  assert.deepStrictEqual(ex.submissionFiles({ filePath: 'lep/u2/t/file/2_b.png', fileName: 'b.png' }).map((f) => f.name), ['b.png']);
  assert.deepStrictEqual(ex.submissionFiles({}), []);
});

test('zip names: learner name, extension kept, duplicates numbered, odd characters removed', () => {
  const names = ex.zipEntryNames([
    { learner: 'Priya Sharma', name: 'IMG_1.JPG' },
    { learner: 'Priya Sharma', name: 'photo.jpeg' },
    { learner: 'Priya Sharma', name: 'x.jpg' },
    { learner: 'A/B: "C"', name: 'p', type: 'image/png' },
    { learner: '', name: 'q.heic' },
  ]);
  assert.deepStrictEqual(names, ['Priya Sharma.jpg', 'Priya Sharma.jpeg', 'Priya Sharma (2).jpg', 'A B C.png', 'Learner.heic']);
});

/** Minimal reader: walks the central directory the way unzip tools do. */
function readZip(buf) {
  const end = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  const count = buf.readUInt16LE(end + 10);
  let p = buf.readUInt32LE(end + 16);
  const out = {};
  for (let i = 0; i < count; i += 1) {
    assert.strictEqual(buf.readUInt32LE(p), 0x02014b50);
    const crc = buf.readUInt32LE(p + 16);
    const size = buf.readUInt32LE(p + 20);
    const nameLen = buf.readUInt16LE(p + 28);
    const local = buf.readUInt32LE(p + 42);
    const name = buf.toString('utf8', p + 46, p + 46 + nameLen);
    const start = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
    const data = buf.subarray(start, start + size);
    assert.strictEqual(require('zlib').crc32(data) >>> 0, crc, `crc of ${name}`);
    out[name] = data;
    p += 46 + nameLen;
  }
  return out;
}

test('the zip opens and holds the exact bytes', () => {
  const a = Buffer.from('first photo bytes');
  const b = Buffer.from([0, 1, 2, 3, 255, 254]);
  const files = readZip(ex.buildZip([{ name: 'Priya Sharma.jpg', data: a }, { name: 'Ānanya.png', data: b }]));
  assert.deepStrictEqual(Object.keys(files), ['Priya Sharma.jpg', 'Ānanya.png']);
  assert.deepStrictEqual(files['Priya Sharma.jpg'], a);
  assert.deepStrictEqual(files['Ānanya.png'], b);
});

test('export: reads the batch, names by learner, saves one zip, returns a link', async () => {
  const subs = [
    { userId: 'u1', taskId: 'lep-photo-day1', batchId: 'B1', fileUrl: url('lep/u1/lep-photo-day1/file/1_me.jpg'), fileName: 'me.jpg' },
    { userId: 'u2', taskId: 'lep-photo-day1', batchId: 'B1', filePath: 'lep/u2/lep-photo-day1/file/2_x.png', fileName: 'x.png' },
  ];
  const wheres = [];
  const db = {
    collection: (c) => ({
      where(f, op, v) { wheres.push([c, f, v]); return this; },
      limit() { return this; },
      get: async () => ({ docs: subs.map((s) => ({ data: () => s })) }),
      doc: (id) => ({ get: async () => ({ data: () => ({ u1: { fullName: 'Priya Sharma' }, u2: { displayName: 'Meera N' } }[id]) }) }),
    }),
  };
  const saved = {};
  const bucket = {
    name: 'b.appspot.com',
    file: (p) => ({
      download: async () => [Buffer.from(`bytes of ${p}`)],
      save: async (buf, opts) => { saved.path = p; saved.buf = buf; saved.opts = opts; },
    }),
    getFiles: async () => [[]],
  };
  const out = await ex.runExportTaskFiles(db, bucket, { program: 'lep', taskId: 'lep-photo-day1', batchId: 'B1' }, Date.UTC(2026, 11, 9, 10, 30));
  assert.strictEqual(out.ok, true);
  assert.strictEqual(out.count, 2);
  assert.deepStrictEqual(wheres, [['lep_submissions', 'taskId', 'lep-photo-day1'], ['lep_submissions', 'batchId', 'B1']]);
  assert.match(saved.path, /^exports\/task-files\/lep-photo-day1-B1-2026-12-09-10-30\.zip$/);
  assert.match(out.url, /alt=media&token=/);
  assert.ok(saved.buf.includes(Buffer.from('Priya Sharma.jpg')) && saved.buf.includes(Buffer.from('Meera N.png')));
});

test('export: unknown programme or no uploads', async () => {
  assert.strictEqual((await ex.runExportTaskFiles({}, {}, { program: 'x', taskId: 't' })).ok, false);
  const db = { collection: () => ({ where() { return this; }, limit() { return this; }, get: async () => ({ docs: [] }) }) };
  const out = await ex.runExportTaskFiles(db, {}, { program: 'lep', taskId: 'lep-photo-day1' });
  assert.strictEqual(out.count, 0);
});
