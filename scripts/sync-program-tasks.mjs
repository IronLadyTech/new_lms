/**
 * Publish program task catalogs from static JS → Firestore (bm100_tasks, lep_tasks, mbw_tasks).
 * Learners + phone app read these docs; `type` drives checklist / upload / text / video UI.
 *
 *   PowerShell: $env:GOOGLE_APPLICATION_CREDENTIALS = "D:\path\sa.json"; npm run sync:tasks
 *   Bash:     GOOGLE_APPLICATION_CREDENTIALS=path/sa.json npm run sync:tasks
 *   node scripts/sync-program-tasks.mjs --dry-run
 *   node scripts/sync-program-tasks.mjs --program 100bm
 */
import { readFileSync, existsSync } from 'node:fs';
import { initializeApp, cert, getApps } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { getBm100StaticTasks } from '../src/data/bm100StaticTasks.js';
import { getLepStaticTasks } from '../src/data/lepStaticTasks.js';
import { getStaticTasks as getMbwStaticTasks } from '../src/services/mbwService.js';

const BATCH_LIMIT = 400;
const args = new Set(process.argv.slice(2));
const dryRun = args.has('--dry-run');
const programFilter = (() => {
  const i = process.argv.indexOf('--program');
  return i >= 0 ? String(process.argv[i + 1] || '').toLowerCase() : null;
})();

const CATALOGS = [
  { key: '100bm', collection: 'bm100_tasks', load: getBm100StaticTasks },
  { key: 'lep', collection: 'lep_tasks', load: getLepStaticTasks },
  { key: 'mbw', collection: 'mbw_tasks', load: getMbwStaticTasks },
];

function stripUndefined(obj) {
  const out = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) out[k] = v;
  }
  return out;
}

function taskToDoc(task) {
  const { id, ...rest } = task;
  return stripUndefined({ ...rest, id });
}

async function writeCatalog(db, collection, tasks) {
  let written = 0;
  for (let i = 0; i < tasks.length; i += BATCH_LIMIT) {
    const batch = db.batch();
    const slice = tasks.slice(i, i + BATCH_LIMIT);
    for (const task of slice) {
      if (!task?.id) continue;
      const ref = db.collection(collection).doc(task.id);
      batch.set(ref, taskToDoc(task), { merge: true });
      written += 1;
    }
    if (!dryRun) await batch.commit();
    process.stdout.write(`\r  ${collection}: ${written}/${tasks.length}`);
  }
  process.stdout.write('\n');
}

const saPath = process.env.GOOGLE_APPLICATION_CREDENTIALS;
if (!dryRun && (!saPath || !existsSync(saPath))) {
  console.error(
    'Set GOOGLE_APPLICATION_CREDENTIALS to a service-account JSON path, or pass --dry-run.'
  );
  process.exit(1);
}

let db;
if (!dryRun) {
  const sa = JSON.parse(readFileSync(saPath, 'utf8'));
  if (!getApps().length) {
    initializeApp({ credential: cert(sa), projectId: sa.project_id });
  }
  db = getFirestore();
  console.log(`Project: ${sa.project_id}`);
} else {
  console.log('Dry run — no Firestore writes.');
}

const targets = CATALOGS.filter((c) => !programFilter || c.key === programFilter);

for (const { key, collection, load } of targets) {
  const tasks = load();
  console.log(`${key}: ${tasks.length} tasks → ${collection}`);
  if (dryRun) {
    tasks.slice(0, 3).forEach((t) => console.log(`  sample ${t.id}: ${t.title} · ${t.type}`));
    continue;
  }
  await writeCatalog(db, collection, tasks);
}

console.log('Done.');