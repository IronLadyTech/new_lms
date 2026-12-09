/**
 * After Razorpay verify: learner confirms 100BM cohort start → Firestore + Zoho Lead.
 */
const { PAYMENT_STATUS, normalizePaymentStatus } = require('./accessTiers');
const { cohortDatesFromProgramStart, zohoBmBatchRangeDmy } = require('./bmZohoBatchDates');

const PROGRAM_ID = '100bm';

async function confirm100bmCohort(db, uid, fields, deps) {
  if (!uid) return { ok: false, reason: 'Sign in required' };

  const startDate = String(fields?.startDate || '').trim().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate)) {
    return { ok: false, reason: 'A valid cohort start date is required (YYYY-MM-DD).' };
  }

  const ref = db.collection('users').doc(uid);
  const snap = await ref.get();
  if (!snap.exists) return { ok: false, reason: 'Profile not found' };
  const profile = snap.data() || {};
  const access = profile.programAccess?.[PROGRAM_ID] || {};

  const payStatus = normalizePaymentStatus(access.paymentStatus || profile.paymentStatus);
  const paymentId = String(access.razorpayPaymentId || profile.razorpayPaymentId || '').trim();
  if (payStatus !== PAYMENT_STATUS.PAID || !paymentId) {
    return {
      ok: false,
      reasonCode: 'payment-required',
      reason: 'Programme balance must be paid in the app before confirming your cohort.',
    };
  }

  const { start, end } = cohortDatesFromProgramStart(startDate);
  const zohoBatchKey = zohoBmBatchRangeDmy(start, end);
  const cmsBatchId = String(fields?.cmsBatchId || '').trim() || null;
  const amountRupees =
    access.amountRupees != null
      ? Number(access.amountRupees)
      : access.amountPaise != null
        ? Number(access.amountPaise) / 100
        : null;

  const firestorePatch = {
    updatedAt: new Date(),
    programAccess: {
      ...(profile.programAccess || {}),
      [PROGRAM_ID]: {
        ...access,
        startDate: start,
        endDate: end,
        zohoBatchKey,
        zohoRawBatch: zohoBatchKey,
        batchName: String(fields?.batchName || '').trim() || zohoBatchKey,
        ...(cmsBatchId ? { cmsBatchId, batchId: cmsBatchId } : {}),
        cohortConfirmedAt: new Date().toISOString(),
      },
    },
    zohoLead: {
      ...(profile.zohoLead || {}),
      ...(zohoBatchKey ? { BM_Batch: zohoBatchKey } : {}),
      ...(start ? { BM_Reg_Date1: start } : {}),
      ...(end ? { BM_End_Date: end } : {}),
      id: profile.zohoLeadId || profile.leadId || profile.zohoLead?.id || null,
    },
  };

  await ref.set(firestorePatch, { merge: true });

  const email = String(profile.email || '').trim();
  const phone = String(profile.phoneNumber || profile.phone || '').trim();

  if (!deps?.updateLead100bmPaymentFields) {
    return {
      ok: true,
      zoho: false,
      reasonCode: 'zoho_unavailable',
      startDate: start,
      endDate: end,
      zohoBatchKey,
    };
  }

  try {
    const zohoLeadId = await deps.updateLead100bmPaymentFields(
      { email, phone, leadId: profile.zohoLeadId || profile.leadId, uid },
      { startDate, paymentId, amountRupees, orderId: access.razorpayOrderId }
    );
    if (zohoLeadId) {
      await ref.set(
        {
          zohoLeadId: zohoLeadId,
          zohoLead: { ...(firestorePatch.zohoLead || {}), id: zohoLeadId },
          updatedAt: new Date(),
        },
        { merge: true }
      );
    }
    return {
      ok: true,
      zoho: Boolean(zohoLeadId),
      zohoLeadId: zohoLeadId || null,
      startDate: start,
      endDate: end,
      zohoBatchKey,
    };
  } catch (err) {
    console.warn('confirm100bmCohort Zoho:', err.message);
    return {
      ok: true,
      zoho: false,
      reasonCode: 'zoho_write_failed',
      zohoHint: String(err.message || '').slice(0, 200),
      startDate: start,
      endDate: end,
      zohoBatchKey,
    };
  }
}

module.exports = { confirm100bmCohort };
