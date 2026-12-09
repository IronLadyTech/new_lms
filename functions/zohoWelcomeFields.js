/**
 * Zoho Leads API names for welcome / profile saves (verified on lmsironlady layout).
 * Do not add aliases here unless the field exists on the Lead module — extra keys
 * cause updateLeadByIdResilient to drop fields and can empty the whole payload.
 */

const WELCOME = {
  city: 'City',
  domain: 'Industry_Field_of_Work',
  bhag: 'Month_B_HAG',
  salaryRange: 'Annual_Income',
  chapters: 'Chapters',
};

const COHORT = {
  batch: () => process.env.ZOHO_LEAD_LEP_BATCH_FIELD?.trim() || 'LEP_Batch',
  start: () => process.env.ZOHO_LEAD_LEP_START_FIELD?.trim() || 'LEP_Reg_Date',
  end: () => process.env.ZOHO_LEAD_LEP_END_FIELD?.trim() || 'LEP_End_Date',
};

/** Keys we may send on updateMyWelcomeProfile → Zoho (for tests and docs). */
const VERIFIED_WELCOME_API_NAMES = new Set([
  WELCOME.city,
  WELCOME.domain,
  WELCOME.bhag,
  WELCOME.salaryRange,
  WELCOME.chapters,
  'LEP_Batch',
  'LEP_Reg_Date',
  'LEP_End_Date',
]);

function cohortFieldNames() {
  return {
    batch: COHORT.batch(),
    start: COHORT.start(),
    end: COHORT.end(),
  };
}

function splitWelcomeZohoPayload(payload) {
  const names = cohortFieldNames();
  const batchText = {};
  const cohortDates = {};
  const profile = {};
  for (const [k, v] of Object.entries(payload || {})) {
    if (k === names.batch) batchText[k] = v;
    else if (k === names.start || k === names.end) cohortDates[k] = v;
    else profile[k] = v;
  }
  return { batchText, cohortDates, profile };
}

/**
 * LEP_Reg_Date / LEP_End_Date are often missing from the API layout (logs: "invalid field").
 * Default: write LEP_Batch text only; set ZOHO_WELCOME_WRITE_COHORT_DATES=1 when layout is fixed.
 */
function shouldWriteCohortDateFields() {
  const v = String(process.env.ZOHO_WELCOME_WRITE_COHORT_DATES || '').trim().toLowerCase();
  return v === '1' || v === 'true' || v === 'yes';
}

module.exports = {
  WELCOME,
  cohortFieldNames,
  VERIFIED_WELCOME_API_NAMES,
  splitWelcomeZohoPayload,
  shouldWriteCohortDateFields,
};
