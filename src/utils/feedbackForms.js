/*
 * Feedback forms (Google Forms / Zoho Survey) shown inside a LEP task, with the
 * learner's details filled in. Same forms and prefill ids as the mobile app
 * (app-new utils/feedbackForms.js), so CX sees one set of responses.
 */

// Google Form question ids, per form (read from the live forms, 26 Nov 2026).
const GOOGLE_PREFILL = {
  // Day 1–2 feedback: name, city, batch (dropdown "28th Nov 26").
  '1FAIpQLSdznJWqprFRmTjYOovjixhjC-9rilL4mB0eaK0StjpmYLTlzQ': {
    name: '1851737840',
    city: '893030630',
    batch: '1871340838',
  },
  // Graduation feedback: full name, email, city.
  '1FAIpQLScvMWo0CHUECMLvFYSotw51411k3Mh0Dxdc7_9vKMR0SdoZ9A': {
    name: '1051168791',
    email: '403470362',
    city: '1601181504',
  },
};

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function ordinal(n) {
  const v = n % 100;
  if (v >= 11 && v <= 13) return `${n}th`;
  return `${n}${{ 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] || 'th'}`;
}

/** Her Day 1 the way the Day 1–2 form lists batches: "28th Nov 26". */
export function formBatchLabel(day1Iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(day1Iso || ''));
  if (!m) return '';
  return `${ordinal(Number(m[3]))} ${MON[Number(m[2]) - 1]} ${m[1].slice(2)}`;
}

export function feedbackFormKind(url) {
  const u = String(url || '');
  if (/docs\.google\.com\/forms|forms\.gle/.test(u)) return 'google';
  if (/zoho(public)?\.(in|com)\/zs|survey\.zoho|survey\.iamironlady\.com/.test(u)) return 'zoho';
  return 'other';
}

function details(profile) {
  const name = String(profile?.fullName || profile?.displayName || profile?.name || '').trim();
  return {
    name,
    city: String(profile?.city || '').trim(),
    mobile: String(profile?.phoneNumber || profile?.phone || '').replace(/[^\d+]/g, ''),
    email: String(profile?.email || '').trim(),
    batch: formBatchLabel(profile?.programAccess?.lep?.day1Date),
  };
}

/**
 * The form's address with her details filled in. `embed` asks Google for the
 * frame-friendly page (the normal one refuses to show inside another site).
 */
export function feedbackFormUrl(url, profile, { embed = false } = {}) {
  if (!url) return '';
  const kind = feedbackFormKind(url);
  const d = details(profile);
  const params = [];
  const add = (k, v) => v && params.push(`${k}=${encodeURIComponent(v)}`);
  if (kind === 'google') {
    const id = (/\/forms\/d\/e\/([^/]+)/.exec(url) || [])[1];
    const ids = GOOGLE_PREFILL[id] || {};
    Object.entries(ids).forEach(([field, entry]) => add(`entry.${entry}`, d[field]));
    if (params.length) params.unshift('usp=pp_url');
    if (embed) params.push('embedded=true');
  } else if (kind === 'zoho') {
    ['name', 'mobile', 'email', 'batch'].forEach((k) => add(k, d[k]));
  }
  if (!params.length) return url;
  return `${url}${url.includes('?') ? '&' : '?'}${params.join('&')}`;
}
