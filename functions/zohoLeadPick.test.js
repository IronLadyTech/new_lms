const test = require('node:test');
const assert = require('node:assert');
const { leadStatusRank, pickFurthestLead } = require('./zohoFieldMap');

test('the path is in order', () => {
  const path = [
    'New',
    'Follow Up',
    'MC Enrolled',
    'MC Completed',
    'LEP Enrolled',
    'LEP Started',
    'LEP Completed',
    '100 BM Enrolled',
    '100 BM started',
    'MBW Enrolled',
    'MBW started',
  ];
  const ranks = path.map(leadStatusRank);
  for (let i = 1; i < ranks.length; i += 1) {
    assert.ok(ranks[i] > ranks[i - 1], `${path[i]} should be after ${path[i - 1]}`);
  }
});

test('a duplicate "New" Lead never beats the Lead with her program', () => {
  const picked = pickFurthestLead([
    { id: 'app', Lead_Status: 'New', Modified_Time: '2026-12-01T10:00:00+05:30' },
    { id: 'real', Lead_Status: 'MBW started', Modified_Time: '2026-07-01T10:00:00+05:30' },
  ]);
  assert.strictEqual(picked.id, 'real');
});

test('a direct 100BM enrolment outranks a LEP Lead', () => {
  const picked = pickFurthestLead([
    { id: 'lep', Lead_Status: 'LEP Started' },
    { id: 'bm', Lead_Status: '100 BM Enrolled' },
  ]);
  assert.strictEqual(picked.id, 'bm');
});

test('same status: the one changed most recently', () => {
  const picked = pickFurthestLead([
    { id: 'old', Lead_Status: 'LEP Enrolled', Modified_Time: '2026-10-01T10:00:00+05:30' },
    { id: 'new', Lead_Status: 'LEP Enrolled', Modified_Time: '2026-11-01T10:00:00+05:30' },
  ]);
  assert.strictEqual(picked.id, 'new');
});

test('a completed refund ranks with Follow up, below an enrolment', () => {
  assert.strictEqual(leadStatusRank('100 BM Refund Completed'), leadStatusRank('Follow Up'));
  assert.ok(leadStatusRank('LEP Enrolled') > leadStatusRank('LEP Refund Completed'));
});

test('one Lead, no Lead, and the phone-search shape', () => {
  assert.strictEqual(pickFurthestLead([{ id: 'only', Lead_Status: '' }]).id, 'only');
  assert.strictEqual(pickFurthestLead([]), null);
  assert.strictEqual(pickFurthestLead(undefined), null);
  assert.strictEqual(
    pickFurthestLead([{ id: 'a', status: 'New' }, { id: 'b', status: 'LEP Started' }]).id,
    'b'
  );
});
