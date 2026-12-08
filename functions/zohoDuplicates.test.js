const test = require('node:test');
const assert = require('node:assert');
const dup = require('./zohoDuplicates');
const { createGuestLead } = require('./appGuests');

const paid = { id: 'A', Lead_Status: 'MBW Started', Modified_Time: '2026-11-01T10:00:00+05:30', Mobile: '8309882198' };
const appNew = {
  id: 'B',
  Lead_Status: 'New',
  Lead_Source: 'Online - IronLady App',
  Modified_Time: '2026-12-01T10:00:00+05:30',
  LEP_Batch: 'LEP Oct 2026',
  LEP_Reg_Date: '28/10/2026',
  LEP_End_Date: '28/11/2026',
};

function fakeDb(initial = {}) {
  const docs = { ...initial };
  return {
    docs,
    collection: (c) => ({
      doc: (id) => ({
        get: async () => ({ exists: !!docs[`${c}/${id}`], data: () => docs[`${c}/${id}`] }),
        set: async (v, o) => {
          docs[`${c}/${id}`] = o?.merge ? { ...(docs[`${c}/${id}`] || {}), ...v } : v;
        },
      }),
    }),
  };
}

test('one Lead is not a duplicate', () => {
  assert.strictEqual(dup.resolveDuplicateLeads([paid]), null);
  assert.strictEqual(dup.resolveDuplicateLeads([]), null);
});

test('main Lead is the one furthest along, whatever order Zoho returns', () => {
  assert.strictEqual(dup.resolveDuplicateLeads([appNew, paid]).main.id, 'A');
  assert.strictEqual(dup.resolveDuplicateLeads([paid, appNew]).main.id, 'A');
});

test('a programme with no batch on the main Lead borrows the whole group from another Lead', () => {
  const r = dup.resolveDuplicateLeads([paid, appNew]);
  assert.strictEqual(r.lead.LEP_Batch, 'LEP Oct 2026');
  assert.strictEqual(r.lead.LEP_End_Date, '28/11/2026');
  assert.strictEqual(r.lead.Lead_Status, 'MBW Started');
  assert.deepStrictEqual(r.filled, [{ program: 'lep', fromLeadId: 'B' }]);
  assert.strictEqual(paid.LEP_Batch, undefined, 'the main Lead object is not changed');
});

test('main Lead keeps its own dates; a different value elsewhere is a conflict for CX', () => {
  const main = { ...paid, LEP_Batch: 'LEP Aug 2025', LEP_Reg_Date: '06/08/2025' };
  const r = dup.resolveDuplicateLeads([main, appNew]);
  assert.strictEqual(r.lead.LEP_Batch, 'LEP Aug 2025');
  assert.strictEqual(r.lead.LEP_End_Date, undefined, 'no mixing: end date is not taken from the other Lead');
  assert.deepStrictEqual(r.filled, []);
  assert.deepStrictEqual(
    r.conflicts.map((c) => c.field),
    ['LEP_Batch', 'LEP_Reg_Date']
  );
  assert.strictEqual(dup.duplicateReport('A@B.com', r).needsCx, true);
});

test('the borrowed batch comes from the furthest of her other Leads', () => {
  const lepLead = { id: 'C', Lead_Status: 'LEP Started', LEP_Batch: 'LEP Nov 2026' };
  const r = dup.resolveDuplicateLeads([appNew, paid, lepLead]);
  assert.strictEqual(r.lead.LEP_Batch, 'LEP Nov 2026');
});

test('default mode is report', () => {
  delete process.env.ZOHO_DUPLICATE_MODE;
  assert.strictEqual(dup.duplicateMode(), 'report');
  process.env.ZOHO_DUPLICATE_MODE = 'Apply';
  assert.strictEqual(dup.duplicateMode(), 'apply');
  delete process.env.ZOHO_DUPLICATE_MODE;
});

test('the list is written by email and keeps when it was first seen', async () => {
  const db = fakeDb();
  const r = dup.resolveDuplicateLeads([paid, appNew]);
  await dup.recordDuplicates(db, ' Learner@Example.com ', r);
  const doc = db.docs['zoho_duplicates/learner@example.com'];
  assert.strictEqual(doc.mainLeadId, 'A');
  assert.strictEqual(doc.leadCount, 2);
  assert.deepStrictEqual(doc.leads.map((l) => l.id), ['A', 'B']);
  const first = doc.firstSeenAt;
  await dup.recordDuplicates(db, 'learner@example.com', r);
  assert.strictEqual(db.docs['zoho_duplicates/learner@example.com'].firstSeenAt, first);
});

test('a failing list write never throws', async () => {
  const db = { collection: () => ({ doc: () => ({ get: async () => { throw new Error('down'); } }) }) };
  await dup.recordDuplicates(db, 'a@b.com', dup.resolveDuplicateLeads([paid, appNew]));
  assert.strictEqual(await dup.staleLinkFor(db, 'a@b.com', 'B'), null);
});

test('an account linked to her other Lead is found from the list', async () => {
  const db = fakeDb({ 'zoho_duplicates/a@b.com': { mainLeadId: 'A' } });
  assert.strictEqual(await dup.staleLinkFor(db, 'a@b.com', 'B'), 'A');
  assert.strictEqual(await dup.staleLinkFor(db, 'a@b.com', 'A'), null);
  assert.strictEqual(await dup.staleLinkFor(db, 'nobody@b.com', 'B'), null);
  await dup.noteStaleLink(db, 'a@b.com', 'uid1', 'B', false);
  assert.strictEqual(db.docs['zoho_duplicates/a@b.com'].linkedLeadId, 'B');
  assert.strictEqual(db.docs['zoho_duplicates/a@b.com'].mainLeadId, 'A');
});

test('guest: number already in Zoho by now -> no second Lead', async () => {
  let made = 0;
  const out = await createGuestLead('9876543210', 'Priya', {
    createLead: async () => (made++, 'L9'),
    searchLeadsByPhone: async () => [
      { id: 'X1', status: 'New' },
      { id: 'X2', status: 'LEP Enrolled' },
    ],
  });
  assert.strictEqual(made, 0);
  assert.strictEqual(out.zohoLeadId, 'X2');
  assert.strictEqual(out.leadCreatedByApp, false);
  assert.strictEqual(out.inZoho, true);
});

test('guest: number still not in Zoho -> Lead is created as before', async () => {
  const fields = [];
  const out = await createGuestLead('9876543210', 'Priya Sharma', {
    createLead: async (f) => (fields.push(f), 'L9'),
    searchLeadsByPhone: async () => [],
  });
  assert.strictEqual(out.zohoLeadId, 'L9');
  assert.strictEqual(out.leadCreatedByApp, true);
  assert.strictEqual(fields[0].Mobile, '+919876543210');
});

test('guest: the Zoho check itself fails -> no Lead now, retried later', async () => {
  let made = 0;
  const out = await createGuestLead('9876543210', 'Priya', {
    createLead: async () => (made++, 'L9'),
    searchLeadsByPhone: async () => {
      throw new Error('timeout');
    },
  });
  assert.strictEqual(made, 0);
  assert.ok(out.leadError);
});

test('guest: old callers without the check still create the Lead', async () => {
  const out = await createGuestLead('9876543210', 'Priya', { createLead: async () => 'L9' });
  assert.strictEqual(out.zohoLeadId, 'L9');
});

test('web password: main Lead keeps its own when it is the newest or the only dated one', () => {
  const main = { id: 'A', LMS_Password: 'mainpw', LMS_Password_Updated_At: '2026-11-10T10:00:00+05:30' };
  const other = { id: 'B', LMS_Password: 'oldpw', LMS_Password_Updated_At: '2026-01-01T10:00:00+05:30' };
  assert.strictEqual(dup.withNewestPassword(main, [main, other]), main);
  assert.strictEqual(dup.withNewestPassword(main, [main, { id: 'C', LMS_Password: 'undated' }]), main);
});

test('web password: a newer password on another of her Leads is the one read', () => {
  const main = { id: 'A', Lead_Status: 'MBW Started', LMS_Password: 'stale', LMS_Password_Updated_At: '2026-01-01T10:00:00+05:30' };
  const other = { id: 'B', LMS_Password: 'current', LMS_Password_Updated_At: '2026-11-10T10:00:00+05:30' };
  const out = dup.withNewestPassword(main, [main, other]);
  assert.strictEqual(out.LMS_Password, 'current');
  assert.strictEqual(out.LMS_Password_Updated_At, other.LMS_Password_Updated_At);
  assert.strictEqual(out.id, 'A');
  assert.strictEqual(out.Lead_Status, 'MBW Started');
  assert.strictEqual(main.LMS_Password, 'stale', 'the main Lead object is not changed');
});

test('web password: main Lead has none, her other Lead has the dated one', () => {
  const main = { id: 'A', Lead_Status: 'LEP Started' };
  const other = { id: 'B', LMS_Password: 'current', LMS_Password_Updated_At: '2026-11-10T10:00:00+05:30' };
  assert.strictEqual(dup.withNewestPassword(main, [main, other]).LMS_Password, 'current');
});
