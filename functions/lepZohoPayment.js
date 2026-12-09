/**
 * Zoho Leads fields when LEP programme balance is paid (Razorpay verify).
 * Registration fee / part-pay uses IL_Registration webhooks — not this module.
 */

const { cohortDatesFromDay1, zohoLepBatchRangeDmy } = require('./lepZohoBatchDates');

const LEP = {
  batch: () => process.env.ZOHO_LEAD_LEP_BATCH_FIELD?.trim() || 'LEP_Batch',
  start: () => process.env.ZOHO_LEAD_LEP_START_FIELD?.trim() || 'LEP_Reg_Date',
  end: () => process.env.ZOHO_LEAD_LEP_END_FIELD?.trim() || 'LEP_End_Date',
  paymentStatus: () =>
    process.env.ZOHO_LEAD_LEP_BALANCE_STATUS_FIELD?.trim() || 'LEP_Registration_Payment_Status',
  txnId: () =>
    process.env.ZOHO_LEAD_LEP_BALANCE_TXN_FIELD?.trim() || 'LEP_Enrollment_Transaction_Id',
  amount: () => process.env.ZOHO_LEAD_LEP_BALANCE_AMOUNT_FIELD?.trim() || 'LEP_Full_Amount',
};

/**
 * Razorpay charges a ₹1 test amount for now, but Zoho should record the real LEP
 * enrollment amount. A ₹1 (or smaller) payment is written as LEP_TEST_ENROLLMENT_AMOUNT;
 * any real amount is written as paid, so nothing needs changing when the test charge ends.
 */
const LEP_TEST_ENROLLMENT_AMOUNT = 20000;

function enrollmentAmountForZoho(paidRupees) {
  if (paidRupees == null) return null;
  const paid = Number(paidRupees);
  if (!Number.isFinite(paid) || paid <= 0) return null;
  return paid <= 1 ? LEP_TEST_ENROLLMENT_AMOUNT : paid;
}

function shouldWriteLepLeadStatus() {
  const v = String(process.env.ZOHO_WRITE_LEP_LEAD_STATUS || '1').trim().toLowerCase();
  return v === '1' || v === 'true' || v === 'yes';
}

function startedLeadStatusLabel() {
  return process.env.ZOHO_LEP_STARTED_LEAD_STATUS?.trim() || 'LEP Started';
}

/**
 * @param {{
 *   paymentId: string,
 *   amountRupees?: number|null,
 *   day1Date?: string,
 *   lepBatchText?: string,
 * }} input
 */
function lepBalancePaymentToLeadPayload(input = {}) {
  const paymentId = String(input.paymentId || '').trim();
  if (!paymentId) return {};

  const payload = {};
  const day1 = String(input.day1Date || '').trim().slice(0, 10);
  const batchText = String(input.lepBatchText || '').trim();
  if (batchText) payload[LEP.batch()] = batchText;
  else if (day1) {
    const { start, end } = cohortDatesFromDay1(day1);
    const range = zohoLepBatchRangeDmy(start, end);
    if (range) payload[LEP.batch()] = range;
    if (start) payload[LEP.start()] = start;
    if (end) payload[LEP.end()] = end;
  }

  payload[LEP.paymentStatus()] = 'Completed';
  payload[LEP.txnId()] = paymentId;
  const amount = enrollmentAmountForZoho(input.amountRupees);
  if (amount != null && Number(amount) > 0) {
    // LEP_Full_Amount ("LEP Enrollment Amount") is a text field — a number is rejected.
    payload[LEP.amount()] = String(Number(amount));
  }

  if (shouldWriteLepLeadStatus()) {
    payload.Lead_Status = startedLeadStatusLabel();
  }

  return payload;
}

function splitLepPaymentPayload(payload) {
  const names = {
    batch: LEP.batch(),
    start: LEP.start(),
    end: LEP.end(),
    paymentStatus: LEP.paymentStatus(),
    txnId: LEP.txnId(),
    amount: LEP.amount(),
  };
  const batchText = {};
  const cohortDates = {};
  const payment = {};
  const status = {};
  for (const [k, v] of Object.entries(payload || {})) {
    if (k === names.batch) batchText[k] = v;
    else if (k === names.start || k === names.end) cohortDates[k] = v;
    else if (k === names.paymentStatus || k === names.txnId || k === names.amount) payment[k] = v;
    else if (k === 'Lead_Status') status[k] = v;
  }
  return { batchText, cohortDates, payment, status };
}

module.exports = {
  LEP,
  LEP_TEST_ENROLLMENT_AMOUNT,
  enrollmentAmountForZoho,
  lepBalancePaymentToLeadPayload,
  splitLepPaymentPayload,
  shouldWriteLepLeadStatus,
};
