/**
 * Compare Firestore task docs vs static catalog.
 *   npx jiti scripts/check-program-tasks.mjs lep
 */
import { readFileSync, existsSync } from 'node:fs';
import { initializeApp, cert, getApps } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { getLepStaticTasks } from '../src/data/lepStaticTasks.js';
import { getBm100StaticTasks } from '../src/data/bm100StaticTasks.js';
import { getStaticTasks as getMbwStaticTasks } from '../src/services/mbwService.js';

const PROGRAM = (process.argv[2] || 'lep').toLowerCase();
const LOADERS = {
  lep: { collection: 'lep_tasks', load: getLepStaticTasks },
  '100bm': { collection: 'bm100_tasks', load: getBm100StaticTasks },
  bm100: { collection: 'bm100_tasks', load: getBm100StaticTasks },
  mbw: { collection: 'mbw_tasks', load: getMbwStaticTasks },
};

const cfg = LOADERS[PROGRAM];
if (!cfg) {
  console.error(`Unknown program: ${PROGRAM}`);
  process.exit(1);
}

const saPath = process.env.GOOGLE_APPLICATION_CREDENTIALS;
if (!saPath || !existsSync(saPath)) {
  console.error('Set GOOGLE_APPLICATION_CREDENTIALS to D:\\LMS\\new_lms\\.secrets\\lmsironlady-admin.json');
  process.exit(1);
}

const sa = JSON.parse(readFileSync(saPath, 'utf8'));
if (!getApps().length) {
  initializeApp({ credential: cert(sa), projectId: sa.project_id });
}
const db = getFirestore();

const staticTasks = cfg.load();
const snap = await db.collection(cfg.collection).get();
const remoteById = new Map(snap.docs.map((d) => [d.id, d.data()]));

const staticIds = new Set(staticTasks.map((t) => t.id));
const remoteIds = new Set(remoteById.keys());

const missingInFirestore = staticTasks.filter((t) => !remoteIds.has(t.id));
const extraInFirestore = [...remoteIds].filter((id) => !staticIds.has(id));

const titleMismatches = [];
const typeMismatches = [];
for (const t of staticTasks) {
  const r = remoteById.get(t.id);
  if (!r) continue;
  if (String(r.title || '') !== String(t.title || '')) {
    titleMismatches.push({ id: t.id, static: t.title, firestore: r.title });
  }
  if (r.type && t.type && r.type !== t.type) {
    typeMismatches.push({ id: t.id, static: t.type, firestore: r.type });
  }
}

console.log(`Project: ${sa.project_id}`);
console.log(`Program: ${PROGRAM} → ${cfg.collection}`);
console.log(`Static tasks:     ${staticTasks.length}`);
console.log(`Firestore docs:   ${snap.size}`);
console.log(`Missing in FS:    ${missingInFirestore.length}`);
console.log(`Extra in FS only: ${extraInFirestore.length}`);
console.log(`Title mismatches: ${titleMismatches.length}`);
console.log(`Type mismatches:  ${typeMismatches.length}`);

if (missingInFirestore.length) {
  console.log('\nMissing ids (first 10):');
  missingInFirestore.slice(0, 10).forEach((t) => console.log(`  ${t.id} — ${t.title}`));
}
if (titleMismatches.length) {
  console.log('\nTitle diffs (first 5):');
  titleMismatches.slice(0, 5).forEach((m) =>
    console.log(`  ${m.id}\n    static: ${m.static}\n    remote: ${m.firestore}`)
  );
}
if (typeMismatches.length) {
  console.log('\nType diffs (first 5):');
  typeMismatches.slice(0, 5).forEach((m) =>
    console.log(`  ${m.id}: static ${m.static} vs remote ${m.type}`)
  );
}

const ok =
  snap.size > 0 &&
  missingInFirestore.length === 0 &&
  titleMismatches.length === 0 &&
  typeMismatches.length === 0;
console.log(
  ok
    ? `\n✓ ${PROGRAM} catalog matches Firestore.`
    : `\n⚠ Catalog is out of sync — run: npm run sync:tasks -- --program ${PROGRAM}`
);
process.exit(ok ? 0 : 2);