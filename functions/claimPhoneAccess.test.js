const test = require('node:test');
const assert = require('node:assert');
const { claimPhoneAccess } = require('./phoneAccess');

// Stops before any Zoho or Firestore work: resolvePhoneAccess is reached only with a proven number.
const reached = (deps) => ({ ...deps, isConfigured: () => { throw new Error('REACHED'); } });
const db = { collection: () => ({ doc: () => ({ get: async () => ({ exists: false, data: () => null }) }) }) };

test('WhatsApp session: the number comes from the signed-in account, and the phone check runs', async () => {
  const deps = reached({
    verifyIdToken: async () => ({ uid: 'u1', firebase: { sign_in_provider: 'custom' }, phone_number: '+910000000000' }),
    getAuthUser: async (uid) => ({ uid, phoneNumber: '+918309882198' }),
  });
  await assert.rejects(() => claimPhoneAccess(db, 'tok', deps), /REACHED/);
});

test('a custom-token session on an account with no phone proves nothing', async () => {
  const out = await claimPhoneAccess(db, 'tok', {
    verifyIdToken: async () => ({ uid: 'u1', firebase: { sign_in_provider: 'custom' }, phone_number: '+918309882198' }),
    getAuthUser: async () => ({ uid: 'u1' }),
  });
  assert.strictEqual(out.ok, false);
});

test('an email-and-password session cannot claim a phone', async () => {
  const out = await claimPhoneAccess(db, 'tok', {
    verifyIdToken: async () => ({ uid: 'u1', firebase: { sign_in_provider: 'password' }, phone_number: '+918309882198' }),
    getAuthUser: async () => ({ uid: 'u1', phoneNumber: '+918309882198' }),
  });
  assert.strictEqual(out.ok, false);
});

test('SMS session still works as before; a bad token is refused', async () => {
  const deps = reached({ verifyIdToken: async () => ({ uid: 'u1', firebase: { sign_in_provider: 'phone' }, phone_number: '+918309882198' }) });
  await assert.rejects(() => claimPhoneAccess(db, 'tok', deps), /REACHED/);
  const bad = await claimPhoneAccess(db, 'tok', { verifyIdToken: async () => { throw new Error('expired'); } });
  assert.strictEqual(bad.ok, false);
});
