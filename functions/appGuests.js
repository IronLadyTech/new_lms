/**
 * App guests — everyone who signs in with a number that has no program seat.
 *
 *   Lead status "MC Enrolled" / "MC Completed"  → guest + Masterclass recordings
 *   any other status, or no status              → guest
 *   number not in Zoho at all                   → guest + a new Zoho Lead (name, mobile,
 *                                                 Lead Source "App", status "New")
 *
 * Every guest has a record in app_guests/{10-digit phone} that the CMS lists for CX:
 * first and last visit, visits, challenge progress, lead status, and whether CX
 * should check the number (e.g. Zoho says LEP Enrolled but no seat came through).
 * Nothing here creates an account or signs anyone in.
 */
const { FieldValue } = require('firebase-admin/firestore');
const { pickFurthestLead } = require('./zohoFieldMap');

const COLLECTION = 'app_guests';

/** Exactly these Lead statuses unlock the Masterclass recordings. */
const MC_RECORDING_STATUSES = new Set(['mc enrolled', 'mc completed']);

/** A program status on the Lead without a seat in IL_Users means the seat did not sync. */
const PROGRAM_STATUS = /^(lep|100 bm|mbw)\b.*\b(enrolled|started|completed)$/i;

function phoneKey(phone) {
  return String(phone || '')
    .replace(/\D/g, '')
    .slice(-10);
}

function normStatus(s) {
  return String(s || '')
    .toLowerCase()
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * What kind of guest this number is, from every Lead on it.
 * @param leads [{ id, status, email, name }]
 */
function classifyGuest(leads = []) {
  const statuses = leads.map((l) => normStatus(l.status)).filter(Boolean);
  const mc = leads.find((l) => MC_RECORDING_STATUSES.has(normStatus(l.status)));
  const program = leads.find((l) => PROGRAM_STATUS.test(normStatus(l.status)));
  const emails = new Set(
    leads
      .map((l) =>
        String(l.email || '')
          .trim()
          .toLowerCase()
      )
      .filter(Boolean)
  );

  let needsCx = null;
  if (program)
    needsCx = `Zoho says “${program.status}” but no program seat came through — check IL_Users.`;
  else if (emails.size > 1)
    needsCx = `${emails.size} different people share this number in Zoho — check which one is her.`;

  const primary = mc || program || leads[0] || null;
  return {
    tier: mc ? 'mc' : 'explore',
    leadStatus: primary?.status || '',
    leadName: primary?.name || '',
    zohoLeadId: primary?.id || null,
    leadCount: leads.length,
    inZoho: leads.length > 0,
    needsCx,
    statuses,
  };
}

/**
 * Guest pass number on the guest home ("No. 78,412 — that's you"): 78,000 women trained,
 * plus her place among app guests. Given once, kept for good. The counter starts from the
 * guests already recorded, so earlier guests keep a low number when they next open the app.
 */
const PASS_BASE = 78000;
const PASS_COUNTER = ['app_stats', 'guestPass'];

async function ensurePassNo(db, ref) {
  const counterRef = db.collection(PASS_COUNTER[0]).doc(PASS_COUNTER[1]);
  let seed = null;
  if (!(await counterRef.get()).exists) {
    const agg = await db.collection(COLLECTION).count().get();
    seed = agg.data().count;
  }
  return db.runTransaction(async (tx) => {
    const [guest, counter] = await Promise.all([tx.get(ref), tx.get(counterRef)]);
    if (!guest.exists) return null;
    const have = guest.data().passNo;
    if (Number.isFinite(have)) return have;
    const last = counter.exists && Number.isFinite(counter.data().last) ? counter.data().last : seed || 0;
    const passNo = PASS_BASE + last + 1;
    tx.set(counterRef, { last: last + 1, updatedAt: new Date() }, { merge: true });
    tx.set(ref, { passNo }, { merge: true });
    return passNo;
  });
}

/** Called from resolvePhoneAccess for every guest sign-in. */
async function recordGuestVisit(db, phone, info = {}) {
  const key = phoneKey(phone);
  if (key.length !== 10) return;
  const ref = db.collection(COLLECTION).doc(key);
  const snap = await ref.get();
  const now = new Date();
  await ref.set(
    {
      phone: `+91${key}`,
      tier: info.tier || 'explore',
      leadStatus: info.leadStatus || '',
      ...(info.leadName ? { zohoLeadName: info.leadName } : {}),
      inZoho: Boolean(info.inZoho),
      ...(info.zohoLeadId ? { zohoLeadId: info.zohoLeadId } : {}),
      needsCx: info.needsCx || null,
      lastSeenAt: now,
      visits: FieldValue.increment(1),
      ...(snap.exists ? {} : { firstSeenAt: now, challengeDay: 0 }),
      updatedAt: now,
    },
    { merge: true }
  );
}

function splitName(name) {
  const parts = String(name || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (!parts.length) return { First_Name: '', Last_Name: 'App guest' };
  if (parts.length === 1) return { First_Name: '', Last_Name: parts[0] };
  return { First_Name: parts.slice(0, -1).join(' '), Last_Name: parts[parts.length - 1] };
}

/** Lead Source for people who first reached Iron Lady through the app (Zoho picklist value). */
const APP_LEAD_SOURCE = 'App';
/** One Zoho try per guest per day when it fails, so a broken Zoho never costs a call per app open. */
const LEAD_RETRY_MS = 24 * 3600 * 1000;

/**
 * Her number is not in Zoho: create the Lead (name, mobile, source "App", status "New").
 * Returns the fields to save on her guest record (lead id, or the error and when it was tried).
 */
async function createGuestLead(key, name, deps) {
  const triedAt = new Date();
  try {
    // Her number may have reached Zoho since she signed in (a Master Class form, CX typing it):
    // look once more, and use that Lead instead of making a second one.
    if (deps.searchLeadsByPhone) {
      const existing = await deps.searchLeadsByPhone(`+91${key}`).catch(() => null);
      if (existing === null) return { leadTriedAt: triedAt, leadError: 'Could not check Zoho for an existing Lead' };
      if (existing.length) {
        const main = pickFurthestLead(existing.map((l) => ({ ...l, Lead_Status: l.status })));
        return { zohoLeadId: main.id, inZoho: true, leadCreatedByApp: false, leadStatus: main.status || '', leadTriedAt: triedAt, leadError: null };
      }
    }
    const leadId = await deps.createLead({
      ...splitName(name),
      Mobile: `+91${key}`,
      Lead_Source: APP_LEAD_SOURCE,
      Lead_Status: 'New',
      Description: 'Joined the Iron Lady app as a guest (number was not in Zoho).',
    });
    if (!leadId) return { leadTriedAt: triedAt, leadError: 'Zoho returned no Lead id' };
    return { zohoLeadId: leadId, inZoho: true, leadCreatedByApp: true, leadStatus: 'New', leadTriedAt: triedAt, leadError: null };
  } catch (err) {
    return { leadTriedAt: triedAt, leadError: String(err.message || err).slice(0, 200) };
  }
}

function needsLead(guest, deps, now = Date.now()) {
  if (!guest || guest.inZoho || guest.zohoLeadId || !deps?.createLead) return false;
  const tried = guest.leadTriedAt?.toMillis ? guest.leadTriedAt.toMillis() : Number(guest.leadTriedAt ? new Date(guest.leadTriedAt) : 0);
  return !tried || now - tried > LEAD_RETRY_MS;
}

/**
 * The guest typed her name (or skipped it). Save it, and — if her number is not in Zoho —
 * create the Lead once. Only for a number that signed in as a guest in the last day.
 */
async function runRegisterAppGuest(db, deps, data = {}) {
  const key = phoneKey(data.phone);
  const name = String(data.name || '')
    .trim()
    .slice(0, 80);
  if (key.length !== 10) return { ok: false, reason: 'phone' };
  const ref = db.collection(COLLECTION).doc(key);
  const snap = await ref.get();
  const guest = snap.data();
  const lastSeen = guest?.lastSeenAt?.toMillis ? guest.lastSeenAt.toMillis() : 0;
  if (!snap.exists || Date.now() - lastSeen > 24 * 3600 * 1000)
    return { ok: false, reason: 'not-a-recent-guest' };

  const patch = { updatedAt: new Date(), ...(name ? { name } : {}) };
  if (!guest.inZoho && !guest.zohoLeadId && deps?.createLead) {
    Object.assign(patch, await createGuestLead(key, name || guest.name, deps));
  }
  await ref.set(patch, { merge: true });
  const passNo = await ensurePassNo(db, ref).catch(() => null);
  return { ok: true, passNo };
}

/** What a guest may write about herself on her profile page, and the longest answer kept. */
const PROFILE_FIELDS = { city: 40, work: 60, experience: 40, next: 60, goal: 160 };

/**
 * Her profile answers for the CMS guest list. Only the answers sent are touched; an empty one
 * is removed. An empty name is ignored: her bookings and receipts need the last one she gave.
 */
function profilePatch(sent) {
  const given = sent && typeof sent === 'object' ? sent : {};
  const clean = (v, max) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');
  const profile = {};
  for (const [field, max] of Object.entries(PROFILE_FIELDS))
    if (Object.hasOwn(given, field)) profile[field] = clean(given[field], max) || FieldValue.delete();
  const name = clean(given.name, 80);
  return {
    ...(name ? { name } : {}),
    ...(Object.keys(profile).length ? { profile, profileUpdatedAt: new Date() } : {}),
  };
}

/**
 * She saved answers on her profile page. Only for known guests. Nothing about her is sent
 * back: the phone only learns that it was saved.
 */
async function runSaveGuestProfile(db, data = {}) {
  const key = phoneKey(data.phone);
  if (key.length !== 10) return { ok: false };
  const ref = db.collection(COLLECTION).doc(key);
  if (!(await ref.get()).exists) return { ok: false };
  await ref.set({ ...profilePatch(data.profile), updatedAt: new Date() }, { merge: true });
  return { ok: true, saved: true };
}

/**
 * Guest activity: app opened, challenge opened or finished. Only for known guests.
 * On an app open, a guest whose number is still not in Zoho gets her Lead then (e.g. the
 * name step never reached the server), at most one try a day.
 */
async function runTrackAppGuest(db, data = {}, deps = null) {
  const key = phoneKey(data.phone);
  if (key.length !== 10) return { ok: false };
  const ref = db.collection(COLLECTION).doc(key);
  const snap = await ref.get();
  if (!snap.exists) return { ok: false };
  const event = String(data.event || 'open');
  // The guest home asks for her pass number; nothing else to record.
  if (event === 'pass') {
    const passNo = await ensurePassNo(db, ref).catch(() => null);
    return { ok: true, passNo };
  }
  const now = new Date();
  const patch = { lastSeenAt: now, updatedAt: now };
  if (event === 'open') patch.opens = FieldValue.increment(1);
  if (event === 'open' && needsLead(snap.data(), deps)) Object.assign(patch, await createGuestLead(key, snap.data()?.name, deps));
  if (event === 'challenge-start')
    patch.challengeStartedAt = snap.data()?.challengeStartedAt || now;
  if (event === 'challenge-day') {
    const day = Math.max(0, Math.min(30, Number(data.day) || 0));
    if (day > (snap.data()?.challengeDay || 0)) patch.challengeDay = day;
    patch.lastChallengeAt = now;
  }
  if (event === 'challenge-done')
    Object.assign(patch, { challengeDoneAt: now, lastChallengeAt: now });
  if (event === 'recording') patch.recordingsWatched = FieldValue.increment(1);
  await ref.set(patch, { merge: true });
  return { ok: true };
}

module.exports = {
  classifyGuest,
  recordGuestVisit,
  runRegisterAppGuest,
  runTrackAppGuest,
  profilePatch,
  runSaveGuestProfile,
  createGuestLead,
  needsLead,
  APP_LEAD_SOURCE,
  ensurePassNo,
  PASS_BASE,
  phoneKey,
  MC_RECORDING_STATUSES,
};
