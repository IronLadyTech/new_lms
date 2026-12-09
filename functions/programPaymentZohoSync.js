/**
 * After Razorpay verify: push programme-balance fields to Zoho Lead.
 * 100BM balance fields are written on confirm100bmCohort (batch confirm first).
 */

const { LEP, enrollmentAmountForZoho } = require('./lepZohoPayment');

async function syncProgrammeBalancePaidToZoho(db, uid, programId, paymentMeta, deps) {
  const pid = String(programId || 'lep').toLowerCase();
  if (pid === '100bm') {
    return { ok: true, skipped: true, reasonCode: 'use_confirm100bm_cohort' };
  }
  if (pid !== 'lep') {
    return { ok: true, skipped: true, reasonCode: 'program_not_wired' };
  }
  if (!deps?.updateLeadLepPaymentFields) {
    return { ok: true, zoho: false, reasonCode: 'zoho_unavailable' };
  }

  const ref = db.collection('users').doc(uid);
  const snap = await ref.get();
  if (!snap.exists) return { ok: false, reason: 'Profile not found' };
  const profile = snap.data() || {};
  const lep = profile.programAccess?.lep || {};

  const email = String(profile.email || '').trim();
  const phone = String(profile.phoneNumber || profile.phone || '').trim();
  const paymentId = String(paymentMeta.paymentId || '').trim();
  const amountRupees =
    paymentMeta.amountPaise != null
      ? Number(paymentMeta.amountPaise) / 100
      : lep.amountRupees != null
        ? Number(lep.amountRupees)
        : null;

  const day1Date = String(lep.day1Date || '').slice(0, 10);
  const lepBatchText =
    String(lep.zohoBatchKey || lep.zohoRawBatch || profile.zohoLead?.LEP_Batch || '').trim() ||
    null;

  try {
    const zohoLeadId = await deps.updateLeadLepPaymentFields(
      {
        email,
        phone,
        leadId: profile.zohoLeadId || profile.leadId,
        uid,
      },
      { paymentId, amountRupees, day1Date, lepBatchText }
    );
    if (zohoLeadId) {
      await ref.set(
        {
          zohoLeadId: zohoLeadId,
          zohoLead: {
            ...(profile.zohoLead || {}),
            id: zohoLeadId,
            [LEP.paymentStatus()]: 'Completed',
            ...(paymentId ? { [LEP.txnId()]: paymentId } : {}),
            ...(enrollmentAmountForZoho(amountRupees) != null
              ? { [LEP.amount()]: String(enrollmentAmountForZoho(amountRupees)) }
              : {}),
          },
          updatedAt: new Date(),
        },
        { merge: true }
      );
    }
    return { ok: true, zoho: Boolean(zohoLeadId), zohoLeadId: zohoLeadId || null };
  } catch (err) {
    console.warn('syncProgrammeBalancePaidToZoho:', err.message);
    return {
      ok: true,
      zoho: false,
      reasonCode: 'zoho_write_failed',
      zohoHint: String(err.message || '').slice(0, 200),
    };
  }
}

module.exports = { syncProgrammeBalancePaidToZoho };
