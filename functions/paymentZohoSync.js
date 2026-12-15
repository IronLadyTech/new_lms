/**
 * A balance paid in the app reaches Zoho at once.
 *
 * Zoho's Lead Status is where CX record what somebody paid for, and the LMS reads access from
 * it: "<Program> Enrolled" is registered (part paid), "<Program> Started" is paid in full
 * (zohoFieldMap). So when a learner pays her balance in the app, her Lead moves from
 * "LEP Enrolled" to "LEP Started" (100BM: "100 BM started", MBW: "MBW started") and a Note
 * records the amount, the Razorpay ids and the date for CX.
 *
 * Zoho runs Lead Status through a Blueprint, so the status cannot just be written: the app
 * performs the Blueprint step ("LEP Started", "100BM Started", "MBW Started") and fills the
 * payment fields that step asks for (amount, Razorpay payment id, payment status Completed).
 *
 * Only forward: a Lead already Started or Completed for that programme, or in a refund, keeps
 * its status (the Note is still added). Each payment is sent once (razorpay_payments
 * zohoSyncedAt), however many times Razorpay and the app both report it.
 */
const STARTED = { lep: 'LEP Started', '100bm': '100 BM started', mbw: 'MBW started' };
/** Registration fee paid in the app (registrationPayments): the Lead becomes "<Program> Enrolled". */
const ENROLLED = { mc: 'MC Enrolled', lep: 'LEP Enrolled', '100bm': '100 BM Enrolled', mbw: 'MBW Enrolled' };
const PROGRAM = { mc: /^((ga|wm)\s+)?mc\b/i, lep: /^lep\b/i, '100bm': /^100\s*bm\b/i, mbw: /^mbw\b/i };
/** Order of the programmes: a Lead only moves up. */
const RANK = { mc: 0, lep: 1, '100bm': 2, mbw: 2 };
const TITLE = { mc: 'Masterclass', lep: 'LEP', '100bm': '100BM', mbw: 'MBW' };
const ANY_PROGRAM = /^(((ga|wm)\s+)?mc|lep|100\s*bm|mbw)\b.*\b(enrol|start|complete)/i;
/** Lead Source for anyone who registers through the app. */
const APP_SOURCE = 'App';

/** The Lead Status after a full payment, or null to leave it as it is. Pure. */
function paidLeadStatus(programId, current) {
  const target = STARTED[programId];
  if (!target) return null;
  const s = String(current || '').trim();
  if (/refund/i.test(s)) return null;
  if (PROGRAM[programId].test(s) && /(start|complete)/i.test(s)) return null;
  return target;
}

/**
 * The Lead Status after a registration fee, or null to leave it. Pure.
 * Never backwards: a Lead already Enrolled, Started or Completed for that programme, or in a
 * refund, or active in another programme, keeps its status. The Masterclass is the first step, so a Lead already in any
 * programme keeps its status when she books a Masterclass.
 */
function registeredLeadStatus(programId, current) {
  const target = ENROLLED[programId];
  if (!target) return null;
  const s = String(current || '').trim();
  if (/refund/i.test(s)) return null;
  if (PROGRAM[programId].test(s) && /(enrol|start|complete)/i.test(s)) return null;
  if (programId === 'mc' && ANY_PROGRAM.test(s)) return null;
  // Already in another programme (LEP, 100BM, MBW): only someone who has completed a lower
  // one moves up. "MBW started" paying for LEP keeps MBW; "LEP Completed" paying 100BM moves.
  const now = Object.keys(RANK).find((k) => k !== 'mc' && PROGRAM[k].test(s));
  if (now && /(enrol|start|complete)/i.test(s)) {
    if (!/complete/i.test(s) || RANK[programId] <= RANK[now]) return null;
  }
  return target;
}

function rupees(paise) {
  const n = Math.round(Number(paise || 0) / 100);
  return n > 0 ? `₹${n.toLocaleString('en-IN')}` : 'an amount';
}

/** When she paid (Date, Firestore Timestamp or ISO); now for old records without it. Pure. */
function paidDate(payment) {
  const v = payment?.paidAt;
  const d = typeof v?.toDate === 'function' ? v.toDate() : new Date(v || NaN);
  return Number.isFinite(d.getTime()) ? d : new Date();
}

function istStamp(d) {
  return new Date(d.getTime() + 330 * 60000).toISOString().slice(0, 16).replace('T', ' ') + ' IST';
}

/** The Note CX read on the Lead. Pure. */
function paymentNote({ kind, programId, amountPaise, paymentId, orderId, from, to, at, testMode }) {
  const program = TITLE[programId] || programId;
  const what = kind === 'registration' ? 'registration' : 'balance';
  return {
    title: `${testMode ? 'TEST payment (no money): ' : 'Paid in the app: '}${program}${kind === 'registration' ? ' registration' : ''} ${rupees(amountPaise)}`,
    content: [
      ...(testMode ? ['TEST: Razorpay test mode, no money was received. Change the Lead Status back if needed.'] : []),
      `${program} ${what} of ${rupees(amountPaise)} paid in the Iron Lady app on ${istStamp(at)}.`,
      `Razorpay payment ${paymentId}, order ${orderId}.`,
      to ? `Lead Status changed from "${from || '-'}" to "${to}" by the app.` : `Lead Status left as "${from || '-'}".`,
    ].join('\n'),
  };
}

function defaultDeps() {
  const zoho = require('./zoho');
  if (!zoho.isConfigured()) return null;
  return zoho.paymentSyncDeps();
}

/**
 * @param payment { uid, programId, paymentId, orderId, amountPaise }
 * @param deps { findLeadId(profile), getLeadById, updateLead(id, fields), addNote(id, title, content) }
 */
async function syncPaymentToZoho(db, payment, deps = defaultDeps()) {
  if (!deps) return { ok: false, reason: 'zoho-not-configured' };
  const { programId, paymentId } = payment;
  const registration = payment.kind === 'registration';
  const ref = db.collection('razorpay_payments').doc(paymentId);
  const snap = await ref.get();
  if (snap.exists && snap.data()?.zohoSyncedAt) return { ok: true, already: true };
  try {
    const profile = await payerProfile(db, payment);
    let leadId = await deps.findLeadId(profile);
    // Someone who registers in the app and is not in Zoho yet gets her Lead now.
    if (!leadId && registration && deps.createLead) leadId = await deps.createLead(newLeadFields(profile));
    if (!leadId) throw new Error('No Zoho Lead for this learner (email or mobile)');
    const lead = await deps.getLeadById(leadId);
    const from = lead?.Lead_Status || '';
    const to = registration ? registeredLeadStatus(programId, from) : paidLeadStatus(programId, from);
    if (to) {
      if (deps.moveToStatus) await deps.moveToStatus(leadId, lead, to, payment);
      else await deps.updateLead(leadId, { Lead_Status: to });
    }
    // Lead Source becomes App only when this payment enrolled her: a Lead already further on
    // keeps the source that brought her.
    if (registration && to && deps.setLeadSource && lead?.Lead_Source !== APP_SOURCE) {
      await deps.setLeadSource(leadId, APP_SOURCE).catch((e) => console.warn('Lead Source not set', e.message));
    }
    const note = paymentNote({ ...payment, from, to, at: paidDate(payment) });
    await deps.addNote(leadId, note.title, note.content).catch((e) => console.warn('payment note failed', e.message));
    await ref.set(
      { zohoSyncedAt: new Date(), zohoLeadId: String(leadId), zohoStatusFrom: from || null, zohoStatusTo: to || null, zohoError: null },
      { merge: true }
    );
    return { ok: true, leadId: String(leadId), from, to };
  } catch (err) {
    const message = String(err?.message || err).slice(0, 300);
    console.error(`Payment ${paymentId} → Zoho failed:`, message);
    await ref.set({ zohoError: message, zohoTriedAt: new Date() }, { merge: true }).catch(() => {});
    return { ok: false, reason: message };
  }
}

/** The learner (users/{uid}) or the guest (app_guests/{mobile}) who paid. */
async function payerProfile(db, payment) {
  if (payment.uid) {
    return { uid: payment.uid, ...((await db.collection('users').doc(payment.uid).get()).data() || {}) };
  }
  const key = String(payment.phone || '').replace(/\D/g, '').slice(-10);
  const guest = key ? (await db.collection('app_guests').doc(key).get()).data() || {} : {};
  return { displayName: guest.name || '', phone: key ? `+91${key}` : '', zohoLeadId: guest.zohoLeadId || null };
}

/** A new Lead for someone who paid in the app and is not in Zoho. Pure. */
function newLeadFields(profile) {
  const name = String(profile.displayName || profile.name || '').trim().split(/\s+/).filter(Boolean);
  const last = name.length > 1 ? name.pop() : name[0] || 'App learner';
  return {
    ...(name.length ? { First_Name: name.join(' ') } : {}),
    Last_Name: last,
    ...(profile.phone || profile.phoneNumber ? { Mobile: profile.phone || profile.phoneNumber } : {}),
    ...(profile.email ? { Email: profile.email } : {}),
    Lead_Source: APP_SOURCE,
    Lead_Status: 'New',
    Description: 'Registered and paid in the Iron Lady app.',
  };
}

/**
 * Payments whose Zoho update failed (Zoho down, Lead not found yet …) are tried again, up to
 * 10 times, by a schedule. The payment itself always stands; only the Zoho copy is retried.
 */
async function retryFailedPaymentSyncs(db, deps = defaultDeps(), limit = 20) {
  if (!deps) return { tried: 0 };
  const snap = await db.collection('razorpay_payments').where('zohoError', '!=', null).limit(limit).get();
  let tried = 0;
  let fixed = 0;
  for (const doc of snap.docs) {
    const p = doc.data() || {};
    if (p.zohoSyncedAt || (p.zohoTries || 0) >= 10 || (!p.uid && !p.phone)) continue;
    tried += 1;
    await doc.ref.set({ zohoTries: (p.zohoTries || 0) + 1 }, { merge: true });
    const res = await syncPaymentToZoho(
      db,
      { kind: p.kind || 'balance', uid: p.uid || null, phone: p.phone || null, mcStart: p.mcStart || null, paidAt: p.paidAt || p.verifiedAt || null, programId: p.programId || 'lep', paymentId: doc.id, orderId: p.orderId, amountPaise: p.amountPaise, testMode: Boolean(p.testMode) },
      deps
    );
    if (res.ok) fixed += 1;
  }
  return { tried, fixed };
}

/**
 * The data a Blueprint step asks for, from the payment. Pure.
 * Amount fields keep the amount already on the Lead (CX enter the programme fee there) and
 * get the paid amount only when empty; the transaction id is the Razorpay payment id; the
 * payment status is "Completed". Anything else the step shows is left as it is.
 */
function transitionData(fields, lead, payment) {
  const data = {};
  const today = new Date(paidDate(payment).getTime() + 330 * 60000).toISOString().slice(0, 10);
  for (const f of fields || []) {
    const key = f.api_name;
    // A step that asks for a Note (CX steps "Notes", mandatory): say what was paid.
    if (!key && f.data_type === 'notes') {
      data.Notes = [
        {
          Note_Title: `Paid in the app: ${TITLE[payment.programId] || payment.programId} ${payment.kind === 'registration' ? 'registration ' : ''}${rupees(payment.amountPaise)}`,
          Note_Content: `Razorpay payment ${payment.paymentId}${payment.testMode ? ' (TEST, no money)' : ''}.`,
        },
      ];
      continue;
    }
    if (!key) continue;
    if (/registration_date/i.test(key)) {
      data[key] = today;
    } else if (key === 'MC' && payment.programId === 'mc') {
      data[key] = true;
    } else if (key === 'MC_Start_Date_Time' && payment.mcStart) {
      // The Masterclass batch she paid for (Meeting Link Manager, Admission Started).
      data[key] = String(payment.mcStart);
    } else if (/amount/i.test(key)) {
      const have = lead?.[key];
      data[key] = have != null && String(have).trim() !== '' ? String(have) : String(Math.round(Number(payment.amountPaise || 0) / 100));
    } else if (/transaction/i.test(key)) {
      data[key] = String(payment.paymentId);
    } else if (/payment_status/i.test(key)) {
      data[key] = 'Completed';
    }
  }
  return data;
}

/**
 * The fields the Blueprint's Enrolled step fills, for a Lead with no Blueprint step to take
 * (no Lead Status yet): the same payment fields are then written with the status.
 */
const DIRECT_FIELDS = {
  mc: ['MC', 'MC_Start_Date_Time', 'Payment_Status'],
  lep: ['LEP_Registration_Payment_Status', 'LEP_Registration_Date', 'LEP_Registration_Transaction_Id'],
  '100bm': ['BM_Payment_Status', 'BM_Registration_Date'],
  mbw: ['MBW_Payment_Status', 'MBW_Payment_Transaction_ID', 'MBW_Registration_Date'],
};
function directFields(programId) {
  return (DIRECT_FIELDS[programId] || []).map((api_name) => ({ api_name }));
}

/** Pick the Blueprint step that leads to `to` (e.g. "LEP Started" or "100BM Started"). Pure. */
function pickTransition(transitions, to) {
  const n = (s) => String(s || '').toLowerCase().replace(/\s+/g, '');
  return (transitions || []).find((t) => n(t.next_field_value) === n(to) || n(t.name) === n(to)) || null;
}

module.exports = {
  syncPaymentToZoho,
  directFields,
  retryFailedPaymentSyncs,
  paidLeadStatus,
  registeredLeadStatus,
  newLeadFields,
  paymentNote,
  transitionData,
  pickTransition,
};
