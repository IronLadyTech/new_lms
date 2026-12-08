const test = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const { verifyChallenge, validSignature, readEvents } = require('./whatsappWebhook');

test('challenge echoed only with the right token', () => {
  const q = { 'hub.mode': 'subscribe', 'hub.verify_token': 'abc', 'hub.challenge': '42' };
  assert.strictEqual(verifyChallenge(q, 'abc'), '42');
  assert.strictEqual(verifyChallenge(q, 'xyz'), null);
  assert.strictEqual(verifyChallenge(q, ''), null);
});

test('signature checked with the app secret', () => {
  const raw = Buffer.from('{"a":1}');
  const sig = crypto.createHmac('sha256', 's3cret').update(raw).digest('hex');
  assert.ok(validSignature(raw, `sha256=${sig}`, 's3cret'));
  assert.ok(!validSignature(raw, `sha256=${sig}`, 'other'));
  assert.ok(!validSignature(raw, 'sha256=00', 's3cret'));
  assert.ok(!validSignature(raw, `sha256=${sig}`, ''));
});

test('statuses and STOP/START replies read', () => {
  const body = {
    entry: [{
      changes: [{
        field: 'messages',
        value: {
          statuses: [{ id: 'wamid.1', status: 'delivered', recipient_id: '919900000000', timestamp: '1700000000' }],
          messages: [
            { from: '919811111111', text: { body: ' STOP ' } },
            { from: '919822222222', text: { body: 'start' } },
            { from: '919833333333', text: { body: 'hello' } },
          ],
        },
      }],
    }],
  };
  const { statuses, replies } = readEvents(body);
  assert.strictEqual(statuses.length, 1);
  assert.strictEqual(statuses[0].status, 'delivered');
  assert.deepStrictEqual(replies, [
    { from: '919811111111', optOut: true },
    { from: '919822222222', optOut: false },
  ]);
});
