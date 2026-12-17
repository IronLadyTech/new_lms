/**
 * App usage — time spent, pages opened and main buttons tapped, for guests and learners.
 *
 * The app sends one small batch when it goes to the background and every few minutes while
 * open (app-new services/appUsage.js). Only page and button names travel, never typed text.
 *
 *   app_guests/{10-digit phone}.usage   one guest's own totals (CMS > App guests)
 *   app_usage/{uid}.usage               one learner's own totals
 *   app_usage_daily/{day}_{segment}_{n} everyone's totals for a day. Split in SHARDS
 *                                       documents, so many phones can write at once.
 *
 * `cohort` on a daily row belongs to the guests first counted on that day: how many ever saw
 * a program, tapped Book and paid, whenever that happened.
 */
const { FieldValue } = require('firebase-admin/firestore');
const { HttpsError } = require('firebase-functions/v2/https');

const GUESTS = 'app_guests';
const PEOPLE = 'app_usage';
const DAILY = 'app_usage_daily';
const SHARDS = 5;
const SEGMENTS = ['guest', 'lep', '100bm', 'mbw', 'other'];
const STEPS = ['open', 'program', 'book', 'paid'];
const STAFF = ['admin', 'superadmin', 'pl', 'cem', 'moderator'];
const NAME = /^[A-Za-z0-9][A-Za-z0-9._-]{0,39}$/;
const MAX_NAMES = 40;
const MAX_SECONDS = 4 * 3600;
const KEEP_DAYS = 60;
const DAY_MS = 86400000;

const istDay = (ms) => new Date(ms + 5.5 * 3600 * 1000).toISOString().slice(0, 10);
const addDays = (day, n) => new Date(Date.parse(`${day}T00:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);
const whole = (v, max) => Math.max(0, Math.min(max, Math.floor(Number(v)) || 0));

function names(sent, read) {
  const out = {};
  for (const [name, v] of Object.entries(sent && typeof sent === 'object' ? sent : {}).slice(0, MAX_NAMES)) {
    if (!NAME.test(name)) continue;
    const kept = read(v);
    if (kept) out[name] = kept;
  }
  return out;
}

/** What one phone sent, cut to sane sizes. Null when there is nothing to count. */
function cleanBatch(data = {}, now = Date.now()) {
  const today = istDay(now);
  // A phone that was offline sends older days later; anything else counts for today.
  const given = String(data.day || '');
  const day = /^\d{4}-\d{2}-\d{2}$/.test(given) && given <= today && given >= addDays(today, -7) ? given : today;
  const screens = names(data.screens, (v) => {
    const sec = whole(v?.[0], MAX_SECONDS);
    const views = whole(v?.[1], 200);
    return sec || views ? { sec, views } : null;
  });
  const taps = names(data.taps, (v) => whole(v, 200));
  const seconds = Math.min(MAX_SECONDS, Object.values(screens).reduce((n, s) => n + s.sec, 0));
  const visits = whole(data.visits, 50);
  if (!seconds && !visits && !Object.keys(screens).length && !Object.keys(taps).length) return null;
  return { id: String(data.id || '').slice(0, 40), day, seconds, visits, screens, taps };
}

const millis = (v) => (v?.toMillis ? v.toMillis() : v ? Date.parse(v) || 0 : 0);

/** Which steps towards paying this batch shows. A later step includes the ones before it. */
function stepsIn(batch, guest, firstDay) {
  const paid = Object.values(guest?.registrations || {}).some(
    (r) => r?.paymentId && !r.testMode && istDay(millis(r.paidAt)) >= firstDay
  );
  const book = Object.keys(batch.taps).some((t) => t.startsWith('book.'));
  const program = Object.keys(batch.screens).some((s) => s.startsWith('ProgramDetail'));
  const last = paid ? 3 : book ? 2 : program ? 1 : 0;
  return STEPS.slice(0, last + 1);
}

function segmentOf(sent) {
  return SEGMENTS.includes(sent) && sent !== 'guest' ? sent : 'other';
}

async function runTrackAppUsage(db, request, now = Date.now()) {
  const data = request.data || {};
  const batch = cleanBatch(data, now);
  if (!batch) return { ok: true };
  const uid = request.auth?.uid || null;
  const phone = String(data.phone || '').replace(/\D/g, '').slice(-10);
  const isGuest = phone.length === 10;
  if (!isGuest && !uid) return { ok: false };

  const ref = isGuest ? db.collection(GUESTS).doc(phone) : db.collection(PEOPLE).doc(uid);
  const account = isGuest ? null : (await db.collection('users').doc(uid).get()).data();
  // Staff open the app to check things: they would change the numbers.
  if (!isGuest && (!account || STAFF.includes(account.role))) return { ok: true };

  const segment = isGuest ? 'guest' : segmentOf(data.segment);
  const shard = Math.floor(Math.random() * SHARDS);
  const daily = (day) => db.collection(DAILY).doc(`${day}_${segment}_${shard}`);

  return db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    // Only numbers that signed in as a guest (resolvePhoneAccess) are counted.
    if (isGuest && !snap.exists) return { ok: false };
    const person = snap.data() || {};
    const had = person.usage || {};
    // The phone sends a batch again when it did not hear back: count it once.
    if (batch.id && (had.lastIds || []).includes(batch.id)) return { ok: true };

    const firstDay = had.firstDay || batch.day;
    const add = (map, get = (v) => v) => Object.fromEntries(Object.entries(map).map(([k, v]) => [k, FieldValue.increment(get(v))]));
    const oldDays = Object.keys(had.days || {}).filter((d) => d < addDays(batch.day, -KEEP_DAYS));
    const usage = {
      firstDay,
      lastDay: had.lastDay > batch.day ? had.lastDay : batch.day,
      seconds: FieldValue.increment(batch.seconds),
      visits: FieldValue.increment(batch.visits),
      days: { [batch.day]: FieldValue.increment(batch.seconds), ...Object.fromEntries(oldDays.map((d) => [d, FieldValue.delete()])) },
      screens: add(batch.screens, (s) => s.sec),
      taps: add(batch.taps),
      lastIds: [...(had.lastIds || []), batch.id].filter(Boolean).slice(-10),
    };

    const newSteps = isGuest ? stepsIn(batch, person, firstDay).filter((s) => !had.steps?.[s]) : [];
    if (newSteps.length) usage.steps = Object.fromEntries(newSteps.map((s) => [s, batch.day]));

    tx.set(
      ref,
      isGuest
        ? { usage }
        : { usage, segment, name: String(account.displayName || account.firstName || account.name || 'Learner').trim().split(/\s+/)[0].slice(0, 40), updatedAt: new Date(now) },
      { merge: true }
    );
    const row = {
      day: batch.day,
      segment,
      people: FieldValue.increment(had.days && batch.day in had.days ? 0 : 1),
      visits: FieldValue.increment(batch.visits),
      seconds: FieldValue.increment(batch.seconds),
      screens: Object.fromEntries(
        Object.entries(batch.screens).map(([k, s]) => [k, { sec: FieldValue.increment(s.sec), views: FieldValue.increment(s.views) }])
      ),
      taps: add(batch.taps),
    };
    const cohort = Object.fromEntries(newSteps.map((s) => [s, FieldValue.increment(1)]));
    if (newSteps.length && firstDay === batch.day) row.cohort = cohort;
    tx.set(daily(batch.day), row, { merge: true });
    if (newSteps.length && firstDay !== batch.day) tx.set(daily(firstDay), { day: firstDay, segment, cohort }, { merge: true });
    return { ok: true };
  });
}

const addTo = (into, from) => {
  for (const [k, v] of Object.entries(from || {})) into[k] = (into[k] || 0) + (Number(v) || 0);
  return into;
};

/** CMS > App usage: one group of people (or everyone) over the last 7, 14 or 30 days. */
async function runCmsAppUsage(db, request, now = Date.now()) {
  const uid = request.auth?.uid;
  if (!uid) throw new HttpsError('unauthenticated', 'Sign in required');
  const me = await db.collection('users').doc(uid).get();
  if (!STAFF.includes(me.data()?.role)) throw new HttpsError('permission-denied', 'Staff CMS access required');

  const count = [7, 14, 30].includes(Number(request.data?.days)) ? Number(request.data.days) : 7;
  const segment = SEGMENTS.includes(request.data?.segment) ? request.data.segment : 'all';
  const today = istDay(now);
  const from = addDays(today, 1 - count);
  const rows = (await db.collection(DAILY).where('day', '>=', from).get()).docs.map((d) => d.data());

  const trend = Object.fromEntries(Array.from({ length: count }, (_, i) => [addDays(from, i), { people: 0, seconds: 0 }]));
  const totals = { personDays: 0, visits: 0, seconds: 0 };
  const groups = Object.fromEntries(SEGMENTS.map((s) => [s, { personDays: 0, seconds: 0 }]));
  const screens = {};
  const taps = {};
  const funnel = Object.fromEntries(STEPS.map((s) => [s, 0]));
  for (const r of rows) {
    if (groups[r.segment]) addTo(groups[r.segment], { personDays: r.people, seconds: r.seconds });
    addTo(funnel, r.cohort);
    if (segment !== 'all' && r.segment !== segment) continue;
    addTo(totals, { personDays: r.people, visits: r.visits, seconds: r.seconds });
    if (trend[r.day]) addTo(trend[r.day], { people: r.people, seconds: r.seconds });
    addTo(taps, r.taps);
    for (const [k, s] of Object.entries(r.screens || {})) screens[k] = addTo(screens[k] || { sec: 0, views: 0 }, s);
  }

  // Who spent the most time (learners only; each guest shows her own on CMS > App guests).
  let people = [];
  if (segment !== 'guest') {
    const snap = await db.collection(PEOPLE).where('usage.lastDay', '>=', from).limit(1000).get();
    people = snap.docs
      .map((d) => d.data())
      .filter((p) => segment === 'all' || p.segment === segment)
      .map((p) => {
        const mine = Object.entries(p.usage?.days || {}).filter(([d]) => d >= from);
        return { name: p.name, segment: p.segment, days: mine.length, seconds: mine.reduce((n, [, s]) => n + s, 0), lastDay: p.usage?.lastDay };
      })
      .sort((a, b) => b.seconds - a.seconds)
      .slice(0, 50);
  }

  const list = (map, value, size) =>
    Object.entries(map)
      .sort((a, b) => value(b[1]) - value(a[1]))
      .slice(0, size);
  return {
    today,
    days: count,
    segment,
    totals,
    groups,
    trend: Object.entries(trend).map(([day, t]) => ({ day, ...t })),
    screens: list(screens, (s) => s.sec, 25).map(([name, s]) => ({ name, ...s })),
    taps: list(taps, (n) => n, 25).map(([name, n]) => ({ name, count: n })),
    funnel,
    people,
  };
}

module.exports = { runTrackAppUsage, runCmsAppUsage, cleanBatch, stepsIn };
