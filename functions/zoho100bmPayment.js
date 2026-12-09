/**
 * Zoho Leads fields for 100BM balance payment + cohort (verified API names).
 */

const { cohortDatesFromProgramStart, zohoBmBatchRangeDmy } = require('./bmZohoBatchDates');

const BM = {
  batch: () => process.env.ZOHO_LEAD_BM_BATCH_FIELD?.trim() || 'BM_Batch',
  start: () => process.env.ZOHO_LEAD_BM_START_FIELD?.trim() || 'BM_Reg_Date1',
  end: () => process.env.ZOHO_LEAD_BM_END_FIELD?.trim() || 'BM_End_Date',
  paymentStatus: () => process.env.ZOHO_LEAD_BM_PAYMENT_STATUS_FIELD?.trim() || 'BM_Payment_Status',
  txnId: () =>
    process.env.ZOHO_LEAD_BM_TXN_FIELD?.trim() || 'BM_Payment_Transaction_ID',
  amount: () => process.env.ZOHO_LEAD_BM_AMOUNT_FIELD?.trim() || 'BM_Payment_Amount',
};

function shouldWrite100bmLeadStatus() {
  const v = String(process.env.ZOHO_WRITE_100BM_LEAD_STATUS || '1').trim().toLowerCase();
  return v === '1' || v === 'true' || v === 'yes';
}

function startedLeadStatusLabel() {
  return process.env.ZOHO_100BM_STARTED_LEAD_STATUS?.trim() || '100 BM started';
}

/**
 * @param {{ startDate: string, paymentId: string, amountRupees?: number|null, orderId?: string }} input
 */
function hundredBmPaymentToLeadPayload(input = {}) {
  const startDate = String(input.startDate || '').trim().slice(0, 10);
  const paymentId = String(input.paymentId || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate) || !paymentId) return {};

  const { start, end } = cohortDatesFromProgramStart(startDate);
  const range = zohoBmBatchRangeDmy(start, end);
  const payload = {};

  if (range) payload[BM.batch()] = range;
  if (start) payload[BM.start()] = start;
  if (end) payload[BM.end()] = end;
  payload[BM.paymentStatus()] = 'Completed';
  payload[BM.txnId()] = paymentId;

  const amount = input.amountRupees;
  if (amount != null && Number(amount) > 0) {
    payload[BM.amount()] = Number(amount);
  }

  if (shouldWrite100bmLeadStatus()) {
    payload.Lead_Status = startedLeadStatusLabel();
  }

  return payload;
}

function split100bmPayload(payload) {
  const names = {
    batch: BM.batch(),
    start: BM.start(),
    end: BM.end(),
    paymentStatus: BM.paymentStatus(),
    txnId: BM.txnId(),
    amount: BM.amount(),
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
  BM,
  hundredBmPaymentToLeadPayload,
  split100bmPayload,
  shouldWrite100bmLeadStatus,
};
