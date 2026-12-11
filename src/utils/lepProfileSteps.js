/**
 * The two Pre-Program steps that live on the learner's profile, not in a
 * submission: her B-HAG and her profile details (city, field of work, years of
 * experience). Same rules as the app (utils/programAccess learnerBhagText,
 * utils/registeredHomeData isLepProfileInfoDone), so a goal written in the app
 * or already on her Zoho lead counts here too.
 */

export const PROFILE_STEP = { BHAG: 'bhag', DETAILS: 'details' };

/** Exactly the Zoho "Industry/Field of Work" picklist (app constants/learnerProfileOptions). */
export const FIELDS_OF_WORK = [
  'Banking & Finance',
  'Doctor & Healthcare',
  'Education',
  'Entrepreneur (Business)',
  'HR',
  'IT & Engineering',
  'Operations and Admin',
  'Sales & Marketing',
  'Government & PSU',
  'Lawyer',
  'Food/ Agriculture',
  'Logistics/ Transport/ Supply chain',
  'NGO/ Community Service',
  'Automobile/ Aviation/ Merchant',
  'Architect/ Interior Designer',
  'Science/ Researcher/ Scientist',
  'Saloon/ Parlour Owner',
  'Travel & Tourism',
  'Manufacturing',
  'Other',
];

const BHAG_FIELDS = [
  'Month_B_HAG',
  'B-HAG (Next 3 month)',
  'B_HAG_Next_3_month',
  'BHAG_Next_3_month',
  'bhag',
  'bHag',
  'threeMonthGoal',
];

function leadKey(value) {
  return String(value || '').toLowerCase().replace(/[^a-z0-9]/g, '');
}

function leadBags(profile) {
  if (!profile || typeof profile !== 'object') return [];
  const bags = [profile];
  for (const value of Object.values(profile)) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) continue;
    bags.push(value);
    for (const nested of Object.values(value)) {
      if (nested && typeof nested === 'object' && !Array.isArray(nested)) bags.push(nested);
    }
  }
  return bags;
}

function leadScalar(value) {
  if (value == null) return '';
  if (typeof value === 'number' || typeof value === 'boolean') return String(value).trim();
  if (typeof value === 'string') return value.trim();
  if (typeof value !== 'object' || typeof value.toDate === 'function') return '';
  if (Array.isArray(value)) return value.map(leadScalar).find(Boolean) || '';
  const picked = value.name ?? value.display_value ?? value.displayValue ?? value.id;
  if (picked == null || typeof picked === 'object') return '';
  return String(picked).trim();
}

function usableLeadText(value) {
  const text = leadScalar(value);
  if (!text) return '';
  const v = text.toLowerCase().replace(/\s+/g, ' ');
  if (
    v.includes('check with the learner') ||
    v.includes('please check') ||
    ['n/a', 'na', 'none', 'nil', '-', '--', 'tbd', 'unknown'].includes(v)
  ) {
    return '';
  }
  return text;
}

function readLeadField(profile, names) {
  const want = new Set(names.map(leadKey));
  for (const bag of leadBags(profile)) {
    for (const [key, value] of Object.entries(bag)) {
      if (!want.has(leadKey(key))) continue;
      const text = leadScalar(value);
      if (text && text !== 'default' && text !== '#batch') return text;
    }
  }
  return null;
}

function acceptedBhag(value) {
  const text = usableLeadText(value);
  if (!text || /^(yes|no|done|completed)$/i.test(text)) return '';
  return text;
}

export function learnerBhagText(profile) {
  const direct = acceptedBhag(readLeadField(profile, BHAG_FIELDS));
  if (direct) return direct;
  for (const bag of leadBags(profile)) {
    for (const [key, value] of Object.entries(bag)) {
      if (!leadKey(key).includes('bhag')) continue;
      const text = acceptedBhag(value);
      if (text) return text;
    }
  }
  return acceptedBhag(profile?.zohoLead?.Month_B_HAG || profile?.zohoLead?.LMS_BHAG) || '';
}

/** City, field of work and experience as the app reads them (profile first, then the lead). */
export function learnerProfileDetails(profile) {
  const city = String(
    profile?.city || usableLeadText(readLeadField(profile, ['City', 'city'])) || ''
  ).trim();
  const domain = String(
    profile?.domain ||
      profile?.leadershipRole ||
      usableLeadText(
        readLeadField(profile, ['Industry/Field of Work', 'Industry_Field_of_Work', 'Industry'])
      ) ||
      ''
  ).trim();
  const experience = String(
    usableLeadText(
      profile?.experience ||
        profile?.zohoLead?.Total_Years_Of_Experience ||
        readLeadField(profile, [
          'Total Years Of Experience.',
          'Total Years Of Experience',
          'Total_Years_Of_Experience',
          'Years_of_Experience',
          'Experience',
          'experience',
        ])
    ) || ''
  ).trim();
  return { city, domain, experience };
}

export function isLepProfileInfoDone(profile) {
  const { city, domain, experience } = learnerProfileDetails(profile);
  return Boolean(city && domain && experience);
}

export function isProfileStepDone(step, profile) {
  if (step === PROFILE_STEP.BHAG) return Boolean(learnerBhagText(profile).trim());
  if (step === PROFILE_STEP.DETAILS) return isLepProfileInfoDone(profile);
  return false;
}

/** "8", "8 years", "8 yrs" → "8 years", the way the app saves it. */
export function experienceLabel(raw) {
  const n = String(raw || '').trim().replace(/\s*(years?|yrs?)\.?$/i, '');
  return n ? `${n} years` : '';
}

/** "8 years" → "8", for the input. */
export function experienceNumber(label) {
  return String(label || '').trim().replace(/\s*(years?|yrs?)\.?$/i, '');
}
