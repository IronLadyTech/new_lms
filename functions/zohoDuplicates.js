/**
 * One learner, several Zoho Leads.
 *
 * Zoho makes a Lead from IL Registration, from Contacts, from Master Class and from the app,
 * so one email (or one mobile) often has two or three. Nothing here merges or edits a Lead:
 * it picks her main Lead (the one furthest along the path), borrows a programme's batch and
 * dates from her other Leads when the main one has none, and writes what it saw to
 * `zoho_duplicates` so CX can merge them in Zoho.
 *
 * ZOHO_DUPLICATE_MODE
 *   report (default) — only write the list; the app behaves exactly as before.
 *   apply            — also use the borrowed batch/dates and re-link accounts.
 */
const { leadStatusRank, pickFurthestLead } = require('./zohoFieldMap');

const COLLECTION = 'zoho_duplicates';

/** A programme's batch and dates travel together: never the name from one Lead and the end date from another. */
const PROGRAM_FIELD_GROUPS = {
  lep: ['LEP_Batch', 'LEP_Reg_Date', 'LEP_End_Date'],
  bm100: ['BM_Batch', 'BM_Reg_Date1', 'BM_End_Date'],
};

function duplicateMode() {
  return String(process.env.ZOHO_DUPLICATE_MODE || 'report').trim().toLowerCase() === 'apply' ? 'apply' : 'report';
}

const filled = (v) => v != null && String(v).trim() !== '';

function leadSummary(lead) {
  return {
    id: String(lead.id),
    status: lead.Lead_Status || '',
    rank: leadStatusRank(lead.Lead_Status),
    source: lead.Lead_Source || '',
    mobile: lead.Mobile || lead.Phone || '',
    modified: lead.Modified_Time || '',
  };
}

/**
 * @param leads every Lead Zoho returned for one email
 * @returns null when there is one Lead or none, else
 *   { main, others, lead, filled: [programme], conflicts: [{ program, field, main, other, leadId }] }
 *   `lead` is the main Lead with borrowed fields added (the main Lead itself is not changed).
 */
function resolveDuplicateLeads(leads = []) {
  const rows = (leads || []).filter((l) => l && l.id);
  if (rows.length < 2) return null;
  const main = pickFurthestLead(rows);
  // Her next-furthest Lead is asked first, so a paid Lead's batch beats a "New" Lead's.
  const others = rows
    .filter((l) => l.id !== main.id)
    .sort((a, b) => leadStatusRank(b.Lead_Status) - leadStatusRank(a.Lead_Status));

  const lead = { ...main };
  const filledPrograms = [];
  const conflicts = [];
  Object.entries(PROGRAM_FIELD_GROUPS).forEach(([program, fields]) => {
    const mainHas = fields.some((f) => filled(main[f]));
    if (!mainHas) {
      const donor = others.find((o) => fields.some((f) => filled(o[f])));
      if (!donor) return;
      fields.forEach((f) => {
        if (filled(donor[f])) lead[f] = donor[f];
      });
      filledPrograms.push({ program, fromLeadId: String(donor.id) });
      return;
    }
    others.forEach((o) => {
      fields.forEach((f) => {
        if (filled(o[f]) && filled(main[f]) && String(o[f]).trim() !== String(main[f]).trim())
          conflicts.push({ program, field: f, main: String(main[f]), other: String(o[f]), leadId: String(o.id) });
      });
    });
  });

  return { main, others, lead, filled: filledPrograms, conflicts };
}

/** Where a Lead keeps her web-LMS password, and when it was last set. */
const PASSWORD_FIELDS = ['LMS_Password', 'Password', 'IL_Password', 'Login_Password'];
const PASSWORD_STAMP = 'LMS_Password_Updated_At';

function stampMs(lead) {
  const ms = lead && lead[PASSWORD_STAMP] ? new Date(lead[PASSWORD_STAMP]).getTime() : 0;
  return Number.isFinite(ms) ? ms : 0;
}

/**
 * Her web-LMS login (email + password) must not change because a different Lead became
 * the main one. The password is read from whichever of her Leads had it set most recently
 * — the same "newest wins" rule the LMS already uses against its own copy. With no dated
 * password on any Lead, the main Lead's fields are left exactly as they are.
 * @returns `lead` itself, or a copy carrying the newest Lead's password fields
 */
function withNewestPassword(lead, leads = [], extraPasswordField = null) {
  if (!lead) return lead;
  const fields = [...new Set([extraPasswordField, ...PASSWORD_FIELDS].filter(Boolean))];
  const hasPassword = (l) => fields.some((f) => filled(l[f]));
  const newest = (leads || [])
    .filter((l) => l && hasPassword(l) && stampMs(l) > 0)
    .sort((a, b) => stampMs(b) - stampMs(a))[0];
  if (!newest || String(newest.id) === String(lead.id) || stampMs(newest) <= stampMs(lead)) return lead;
  const out = { ...lead };
  fields.forEach((f) => {
    if (filled(newest[f])) out[f] = newest[f];
    else delete out[f];
  });
  out[PASSWORD_STAMP] = newest[PASSWORD_STAMP];
  return out;
}

function emailKey(email) {
  return String(email || '').trim().toLowerCase().replace(/\//g, '_');
}

/** What CX sees for one learner. Plain data, safe to write as-is. */
function duplicateReport(email, resolved, extra = {}) {
  return {
    email: String(email || '').trim().toLowerCase(),
    mainLeadId: String(resolved.main.id),
    mainStatus: resolved.main.Lead_Status || '',
    leadCount: resolved.others.length + 1,
    leads: [resolved.main, ...resolved.others].map(leadSummary),
    filled: resolved.filled,
    conflicts: resolved.conflicts,
    needsCx: resolved.conflicts.length > 0,
    mode: duplicateMode(),
    ...extra,
  };
}

/** Never throws: the list is a by-product, a learner's login must not wait on it or fail with it. */
async function recordDuplicates(db, email, resolved, extra = {}) {
  if (!db || !resolved || !emailKey(email)) return;
  try {
    const ref = db.collection(COLLECTION).doc(emailKey(email));
    const snap = await ref.get();
    await ref.set(
      { ...duplicateReport(email, resolved, extra), seenAt: new Date(), firstSeenAt: snap.data()?.firstSeenAt || new Date() },
      { merge: true }
    );
  } catch (err) {
    console.warn('zoho_duplicates write failed:', err.message);
  }
}

/**
 * The account remembers a Lead id. Is it still her main Lead?
 * Reads the list only (no Zoho call). Never throws.
 * @returns the main Lead id when the account points at one of her other Leads, else null
 */
async function staleLinkFor(db, email, linkedLeadId) {
  if (!db || !linkedLeadId || !emailKey(email)) return null;
  try {
    const snap = await db.collection(COLLECTION).doc(emailKey(email)).get();
    const mainLeadId = snap.data()?.mainLeadId;
    return mainLeadId && String(mainLeadId) !== String(linkedLeadId) ? String(mainLeadId) : null;
  } catch {
    return null;
  }
}

/** Put the account that points at the wrong Lead on the list. Never throws. */
async function noteStaleLink(db, email, uid, linkedLeadId, relinked) {
  try {
    await db
      .collection(COLLECTION)
      .doc(emailKey(email))
      .set({ linkedUid: uid, linkedLeadId: String(linkedLeadId), relinked: !!relinked, linkCheckedAt: new Date() }, { merge: true });
  } catch (err) {
    console.warn('zoho_duplicates link note failed:', err.message);
  }
}

module.exports = {
  COLLECTION,
  PROGRAM_FIELD_GROUPS,
  duplicateMode,
  resolveDuplicateLeads,
  withNewestPassword,
  duplicateReport,
  recordDuplicates,
  staleLinkFor,
  noteStaleLink,
};
