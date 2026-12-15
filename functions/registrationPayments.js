/**
 * Registration payments in the app: the fixed fee that books her place.
 *
 *   Masterclass ₹129 · LEP ₹2,999 · MBW ₹8,999 · 100 Board Members ₹10,000
 *
 * The amount is set here, never by the app. A signed-in learner pays as herself; a guest (not
 * signed in to Firebase) pays with the mobile she verified on WhatsApp, which must belong to a
 * guest seen in the app in the last 7 days (app_guests).
 *
 * After Razorpay confirms it, her Lead moves to "<Program> Enrolled" through the Blueprint, Lead
 * Source becomes "App" and a Note records the payment (paymentZohoSync, kind 'registration').
 * A registration is never a full payment: it opens no paid content (that is the balance,
 * razorpayPayments).
 */
const { HttpsError } = require('firebase-functions/v2/https');
const {
  PAYMENT_STATUS,
  accessTierFromPaymentStatus,
  maxPaymentStatus,
  normalizePaymentStatus,
} = require('./accessTiers');

const ORDERS = 'razorpay_orders';
const PAYMENTS = 'razorpay_payments';
const GUESTS = 'app_guests';
const GUEST_WINDOW_MS = 7 * 24 * 3600 * 1000;

/** Fee in paise and the name on the checkout, per programme. */
const REGISTRATION = {
  mc: { paise: 12900, title: 'Masterclass' },
  lep: { paise: 299900, title: 'Leadership Essentials Program' },
  mbw: { paise: 899900, title: 'Master of Business Warfare' },
  '100bm': { paise: 1000000, title: '100 Board Members' },
};

const MC_CACHE_MS = 10 * 60 * 1000;
const IST_MS = 330 * 60000;

/**
 * The Masterclass a guest can book now: in Zoho's Meeting Link Manager, the soonest
 * "Iron Lady Leadership Masterclass" batch whose Status is "Admission Started" and whose first
 * evening is still ahead. When CX close admission, the next open batch takes its place. Pure.
 */
function pickOpenMasterclass(records, now = Date.now()) {
  return (
    (records || [])
      .filter((r) => /masterclass/i.test(r.Course_Name || '') && /admission\s*started/i.test(r.Status || ''))
      .map((r) => ({ r, t: Date.parse(r.Day_1_Date_and_Time || '') }))
      .filter(({ t }) => Number.isFinite(t) && t > now)
      .sort((a, b) => a.t - b.t)[0]?.r || null
  );
}

/** India date and clock of a Zoho date-time ("2026-12-18T19:00:00+05:30"). Pure. */
function istParts(iso) {
  const t = Date.parse(iso || '');
  if (!Number.isFinite(t)) return null;
  const s = new Date(t + IST_MS).toISOString();
  return { date: s.slice(0, 10), time: s.slice(11, 16), t };
}

function plusMinutes(time, mins) {
  const [h, m] = time.split(':').map(Number);
  const total = Math.min(23 * 60 + 59, h * 60 + m + mins);
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

/**
 * The batch in the app's shape (constants/masterclassOffer rows). Zoho keeps start times only:
 * evening 1 runs 1½ hours, evening 2 two hours (7:00–8:30, 6:30–8:30, 5:00–7:00). Pure.
 */
function masterclassRow(rec) {
  if (!rec) return null;
  const d1 = istParts(rec.Day_1_Date_and_Time);
  if (!d1) return null;
  const d2 = istParts(rec.Day_2_Date_and_Time) || istParts(new Date(d1.t + 24 * 3600 * 1000).toISOString());
  return {
    batchId: String(rec.id),
    name: rec.Name || '',
    day1: rec.Day_1_Date_and_Time,
    date1: d1.date,
    start1: d1.time,
    end1: plusMinutes(d1.time, 90),
    date2: d2.date,
    start2: d2.time,
    end2: plusMinutes(d2.time, 120),
  };
}

/** The open batch, read from Zoho at most every 10 minutes (cached in app_stats/mcOpenBatch). */
async function openMasterclass(db, deps = null) {
  const ref = db.collection('app_stats').doc('mcOpenBatch');
  const snap = await ref.get().catch(() => null);
  const cached = snap?.exists ? snap.data() : null;
  const fresh = cached && Date.now() - millis(cached.at) < MC_CACHE_MS;
  const stillAhead = cached?.row ? Date.parse(cached.row.day1) > Date.now() : true;
  if (fresh && stillAhead) return cached.row || null;
  const list = deps?.listMeetingLinks || require('./zoho').listMeetingLinks;
  try {
    const row = masterclassRow(pickOpenMasterclass(await list()));
    await ref.set({ at: new Date(), row: row || null }).catch(() => {});
    return row;
  } catch (err) {
    console.warn('openMasterclass:', err.message);
    return cached?.row && stillAhead ? cached.row : null;
  }
}

/**
 * What she gets once she has paid for a Masterclass: the two evenings, both Zoom links, the
 * WhatsApp group and the trainers. Only ever sent to the payer (verify), never in the
 * public batch. Pure.
 */
function masterclassJoining(rec) {
  const row = masterclassRow(rec);
  if (!row) return null;
  const url = (v) => (/^https:\/\/\S+$/.test(String(v || '').trim()) ? String(v).trim() : null);
  return {
    ...row,
    day1Link: url(rec.Day_1_Meeting_Link),
    day2Link: url(rec.Day_2_Meeting_Link),
    whatsapp: url(rec.WhatsApp_Group_Link),
    day1Trainer: rec.Day_1_Trainer_Name || '',
    day2Trainer: rec.Day_2_Trainer_Name || '',
  };
}

async function masterclassJoiningFor(batchId, deps = null) {
  if (!batchId) return null;
  const get = deps?.getMeetingLink || require('./zoho').getMeetingLink;
  try {
    return masterclassJoining(await get(batchId));
  } catch (err) {
    console.warn('masterclassJoining:', err.message);
    return null;
  }
}

async function getMasterclassBatch(db) {
  return { batch: await openMasterclass(db) };
}

function rp() {
  return require('./razorpayPayments');
}

function phoneKey(phone) {
  return String(phone || '').replace(/\D/g, '').slice(-10);
}

function millis(t) {
  if (!t) return 0;
  if (typeof t.toMillis === 'function') return t.toMillis();
  const n = new Date(t).getTime();
  return Number.isFinite(n) ? n : 0;
}

/** Who is paying: a signed-in learner (users/{uid}) or a recent guest (app_guests/{mobile}). */
async function payer(request, db) {
  const uid = request.auth?.uid || null;
  if (uid) {
    const snap = await db.collection('users').doc(uid).get();
    const profile = snap.exists ? snap.data() || {} : {};
    const phone = profile.phoneNumber || profile.phone || request.auth.token?.phone_number || '';
    return {
      uid,
      key: phoneKey(phone) || null,
      ref: snap.exists ? snap.ref : null,
      profile: { ...profile, phone, email: profile.email || request.auth.token?.email || '' },
      registrations: profile.registrations || {},
    };
  }
  const key = phoneKey(request.data?.phone);
  if (key.length !== 10) throw new HttpsError('unauthenticated', 'Sign in or verify your mobile number first.');
  const ref = db.collection(GUESTS).doc(key);
  const snap = await ref.get();
  const guest = snap.data() || {};
  if (!snap.exists || Date.now() - millis(guest.lastSeenAt) > GUEST_WINDOW_MS)
    throw new HttpsError('permission-denied', 'Please open the app again with your verified mobile number.');
  return {
    uid: null,
    key,
    ref,
    profile: { displayName: guest.name || '', phone: `+91${key}`, zohoLeadId: guest.zohoLeadId || null },
    registrations: guest.registrations || {},
  };
}

/** Already registered (or further) for this programme? Pure. */
function alreadyRegistered(who, programId) {
  if (who.registrations?.[programId]?.paymentId) return true;
  if (programId === 'mc') return false;
  const s = normalizePaymentStatus(who.profile?.programAccess?.[programId]?.paymentStatus);
  return s === PAYMENT_STATUS.REGISTER || s === PAYMENT_STATUS.PAID;
}

/**
 * Payments Razorpay took for her that never reached us (the app was closed, or lost the answer
 * from UPI): asks Razorpay about her own unpaid orders of the last 2 days and records what was
 * captured. Runs when the app asks for her registrations and before a new order, so she is not
 * asked to pay twice and does not wait for the nightly check. Returns how many were recorded.
 */
async function recoverMissedPayments(db, who, deps = {}) {
  const [field, value] = who.uid ? ['uid', who.uid] : ['phone', who.key];
  let found = 0;
  try {
    const snap = await db.collection(ORDERS).where(field, '==', value).get();
    const open = snap.docs
      .filter((d) => {
        const o = d.data() || {};
        return (
          o.kind === 'registration' &&
          o.status !== 'paid' &&
          (who.uid || !o.uid) &&
          Date.now() - millis(o.createdAt) < 2 * 24 * 3600 * 1000
        );
      })
      .sort((a, b) => millis(b.data().createdAt) - millis(a.data().createdAt))
      .slice(0, 5);
    for (const d of open) {
      const { testKeys, getKeys, razorpayClient, paidAtOf } = rp();
      const ask = (id) => {
        const keys = d.data().testMode ? testKeys() : getKeys();
        return razorpayClient(keys.keyId, keys.keySecret).orders.fetchPayments(id);
      };
      const list = deps.orderPayments || ask;
      const pay = ((await list(d.id))?.items || []).find((p) => p.status === 'captured');
      if (!pay) continue;
      await recordRegistrationPaid(
        db,
        d,
        { paymentId: pay.id, amountPaise: pay.amount, paidAt: paidAtOf(pay) },
        'recovered',
        deps.zoho
      );
      found += 1;
    }
  } catch (err) {
    console.warn('recoverMissedPayments:', err?.error?.description || err?.message);
  }
  return found;
}

async function createRegistrationOrder(request, db) {
  const programId = String(request.data?.programId || '').toLowerCase();
  const fee = REGISTRATION[programId];
  if (!fee) throw new HttpsError('invalid-argument', 'Unknown programme');
  let who = await payer(request, db);
  if (!alreadyRegistered(who, programId) && (await recoverMissedPayments(db, who))) who = await payer(request, db);
  if (alreadyRegistered(who, programId))
    throw new HttpsError('already-exists', `You are already registered for the ${fee.title}.`);
  // The Masterclass is sold for the batch open in Zoho now; none open → no payment.
  const mcBatch = programId === 'mc' ? await openMasterclass(db) : null;
  if (programId === 'mc' && !mcBatch)
    throw new HttpsError('failed-precondition', 'Admission for the next Masterclass opens soon. Please check again later.');

  const { isTestAccount, testKeys, getKeys, razorpayClient } = rp();
  const testMode = isTestAccount(who.profile);
  const keys = testMode ? testKeys() : getKeys();
  const instance = razorpayClient(keys.keyId, keys.keySecret);
  const receipt = `reg_${programId}_${who.uid ? who.uid.slice(0, 8) : who.key}_${Date.now()}`.slice(0, 40);
  const order = await instance.orders.create({
    amount: fee.paise,
    currency: 'INR',
    receipt,
    notes: { kind: 'registration', programId, uid: who.uid || '', phone: who.key || '' },
  });
  await db.collection(ORDERS).doc(order.id).set({
    orderId: order.id,
    kind: 'registration',
    uid: who.uid,
    phone: who.key,
    programId,
    amountPaise: fee.paise,
    currency: 'INR',
    receipt,
    ...(mcBatch ? { mcBatch: { id: mcBatch.batchId, name: mcBatch.name, day1: mcBatch.day1 } } : {}),
    status: 'created',
    createdAt: new Date(),
    ...(testMode ? { testMode: true } : {}),
  });
  return {
    orderId: order.id,
    amount: fee.paise,
    currency: 'INR',
    keyId: keys.keyId,
    name: 'Iron Lady',
    description: `${fee.title}${mcBatch ? ` · ${mcBatch.date1}` : ''} — registration${testMode ? ' (TEST, no money)' : ''}`,
    testMode,
    programId,
    prefill: {
      name: who.profile.displayName || '',
      email: who.profile.email || '',
      contact: who.profile.phone || '',
    },
    theme: { color: '#E8272A' },
  };
}

/** She already holds a receipt for this programme from another payment: that one stays. Pure. */
function otherReceipt(entry, paymentId) {
  return Boolean(entry?.paymentId && entry.paymentId !== paymentId);
}

/** Her record says she is registered: Firestore user (learner) or guest record. */
async function markRegistered(db, order, paymentId, paidAt) {
  const entry = { paidAt, paymentId, orderId: order.orderId, amountPaise: order.amountPaise };
  const pid = order.programId;
  if (order.uid) {
    const ref = db.collection('users').doc(order.uid);
    const snap = await ref.get();
    if (!snap.exists) return;
    const profile = snap.data() || {};
    const updates = { updatedAt: new Date() };
    if (!otherReceipt(profile.registrations?.[pid], paymentId)) updates[`registrations.${pid}`] = entry;
    if (pid !== 'mc') {
      updates[`programAccess.${pid}.paymentStatus`] = maxPaymentStatus(
        profile.programAccess?.[pid]?.paymentStatus,
        PAYMENT_STATUS.REGISTER
      );
      updates[`programAccess.${pid}.registrationPaymentId`] = paymentId;
      updates.paymentStatus = maxPaymentStatus(profile.paymentStatus, PAYMENT_STATUS.REGISTER);
      updates.accessTier = accessTierFromPaymentStatus(updates.paymentStatus);
    }
    await ref.update(updates);
    return;
  }
  if (order.phone) {
    const ref = db.collection(GUESTS).doc(order.phone);
    const guest = (await ref.get()).data() || {};
    if (otherReceipt(guest.registrations?.[pid], paymentId)) return;
    // She has since opened her learner account: the payment belongs there too.
    if (guest.accountUid) await markRegistered(db, { ...order, uid: guest.accountUid }, paymentId, paidAt);
    await ref.set({ registrations: { [pid]: entry }, updatedAt: new Date() }, { merge: true });
  }
}

/**
 * A captured registration payment, recorded once: order paid, payment saved, her record
 * marked, Zoho updated. Shared by the app's verify, the webhook and the nightly check.
 */
async function recordRegistrationPaid(db, orderSnap, { paymentId, amountPaise, paidAt = new Date() }, source, zohoDeps) {
  const payRef = db.collection(PAYMENTS).doc(paymentId);
  // The app's verify and Razorpay's webhook arrive together: only one of them records it and
  // tells Zoho. A claim older than 10 minutes with no payment saved was cut off: take it over.
  const claim = await db.runTransaction(async (tx) => {
    const [o, paid] = await Promise.all([tx.get(orderSnap.ref), tx.get(payRef)]);
    const cur = o.data() || {};
    if (paid.exists && cur.status === 'paid') return null;
    if (cur.claimedAt && Date.now() - millis(cur.claimedAt) < 10 * 60 * 1000) return null;
    tx.set(orderSnap.ref, { status: 'paid', paymentId, paidAt, via: source, claimedAt: new Date() }, { merge: true });
    return cur;
  });
  if (!claim) return { already: true };
  const order = { orderId: orderSnap.id, ...claim };
  await payRef.set(
    {
      paymentId,
      orderId: order.orderId,
      kind: 'registration',
      uid: order.uid || null,
      phone: order.phone || null,
      programId: order.programId,
      amountPaise: amountPaise ?? order.amountPaise,
      ...(order.mcBatch ? { mcStart: order.mcBatch.day1, mcBatchId: order.mcBatch.id } : {}),
      paidAt,
      verifiedAt: new Date(),
      source,
      ...(order.testMode ? { testMode: true } : {}),
    },
    { merge: true }
  );
  await markRegistered(db, order, paymentId, paidAt);
  const { syncPaymentToZoho } = require('./paymentZohoSync');
  const zoho = await syncPaymentToZoho(db, {
    kind: 'registration',
    uid: order.uid || null,
    phone: order.phone || null,
    programId: order.programId,
    paymentId,
    orderId: order.orderId,
    amountPaise: amountPaise ?? order.amountPaise,
    mcStart: order.mcBatch?.day1 || null,
    paidAt,
    testMode: Boolean(order.testMode),
  }, zohoDeps);
  return { zoho };
}

async function verifyRegistrationPayment(request, db) {
  const { orderId, paymentId, signature } = request.data || {};
  if (!orderId || !paymentId || !signature)
    throw new HttpsError('invalid-argument', 'orderId, paymentId and signature are required');
  const orderSnap = await db.collection(ORDERS).doc(String(orderId)).get();
  if (!orderSnap.exists) throw new HttpsError('not-found', 'Order not found');
  const order = orderSnap.data();
  if (order.kind !== 'registration') throw new HttpsError('failed-precondition', 'Not a registration order');
  const owner = order.uid
    ? request.auth?.uid === order.uid
    : phoneKey(request.data?.phone) === order.phone;
  if (!owner) throw new HttpsError('permission-denied', 'Order does not belong to you');

  const { testKeys, getKeys, verifySignature, fetchPaidAt } = rp();
  const secret = order.testMode ? testKeys()?.keySecret : getKeys().keySecret;
  if (!secret || !verifySignature(orderId, paymentId, signature, secret))
    throw new HttpsError('permission-denied', 'Payment verification failed');

  const paidAt = await fetchPaidAt(paymentId, Boolean(order.testMode));
  const res = await recordRegistrationPaid(db, orderSnap, { paymentId, amountPaise: order.amountPaise, paidAt }, 'app');
  const mc = order.programId === 'mc' ? await masterclassJoiningFor(order.mcBatch?.id) : null;
  return {
    ok: true,
    paymentId,
    orderId,
    programId: order.programId,
    amountPaise: order.amountPaise,
    paidAt: paidAt.toISOString(),
    testMode: Boolean(order.testMode),
    ...(mc ? { mc } : {}),
    zoho: res.zoho ? { ok: Boolean(res.zoho.ok), to: res.zoho.to || null } : null,
  };
}

/**
 * Her paid registrations, for a phone that does not have them saved (new phone, reinstall):
 * receipt details and, for a Masterclass not yet over, the evenings and links.
 */
async function getMyRegistrations(request, db, deps = null) {
  let who = await payer(request, db);
  if (await recoverMissedPayments(db, who, deps || {})) who = await payer(request, db);
  const out = {};
  for (const [programId, entry] of Object.entries(who.registrations || {})) {
    if (!REGISTRATION[programId] || !entry?.paymentId) continue;
    const order = entry.orderId ? (await db.collection(ORDERS).doc(String(entry.orderId)).get()).data() || {} : {};
    const paidAt = millis(entry.paidAt);
    const reg = {
      programId,
      paymentId: entry.paymentId,
      orderId: entry.orderId || null,
      amountPaise: entry.amountPaise || REGISTRATION[programId].paise,
      paidAt: paidAt ? new Date(paidAt).toISOString() : null,
      testMode: Boolean(order.testMode),
    };
    if (programId === 'mc') {
      const mc = await masterclassJoiningFor(order.mcBatch?.id, deps);
      if (mc) reg.mc = mc;
    }
    out[programId] = reg;
  }
  return { registrations: out };
}

module.exports = {
  REGISTRATION,
  getMyRegistrations,
  recoverMissedPayments,
  pickOpenMasterclass,
  masterclassRow,
  openMasterclass,
  getMasterclassBatch,
  masterclassJoining,
  alreadyRegistered,
  createRegistrationOrder,
  verifyRegistrationPayment,
  recordRegistrationPaid,
};
