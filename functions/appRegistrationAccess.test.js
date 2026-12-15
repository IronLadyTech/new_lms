import { describe, it, expect } from 'vitest';
import phoneAccess from './phoneAccess.js';
import { recordRegistrationPaid } from './registrationPayments.js';

/**
 * A guest who pays a registration fee in the app becomes a registered learner, even when Zoho
 * has no email for her (app guests give only a name and a mobile).
 */
const { appRegistration, openAppRegistrationAccount } = phoneAccess;
const PHONE = '+919999900000';
const GUEST = 'app_guests/9999900000';
const reg = (paymentId) => ({ paymentId, orderId: 'o', amountPaise: 1, paidAt: new Date('2026-12-15T04:15:40Z') });

function merge(a, b) {
  const out = { ...(a || {}) };
  for (const [k, v] of Object.entries(b)) {
    out[k] = v && typeof v === 'object' && v.constructor === Object ? merge(out[k], v) : v;
  }
  return out;
}
function makeDb(data) {
  const store = { ...data };
  const ref = (key) => ({
    key,
    get: async () => ({ exists: Boolean(store[key]), data: () => store[key], ref: ref(key) }),
    set: async (v) => void (store[key] = merge(store[key], v)),
    update: async (v) => {
      for (const [path, x] of Object.entries(v)) {
        const obj = path.split('.').reverse().reduce((acc, k) => ({ [k]: acc }), x);
        store[key] = merge(store[key], obj);
      }
    },
  });
  return {
    store,
    collection: (col) => ({ doc: (id) => ref(`${col}/${id}`) }),
    runTransaction: async (fn) => fn({ get: (r) => r.get(), set: (r, v) => void (store[r.key] = merge(store[r.key], v)) }),
  };
}
const notFound = () => Promise.reject(Object.assign(new Error('none'), { code: 'auth/user-not-found' }));
const fakeAuth = (over = {}) => ({
  created: 0,
  getUser: notFound,
  getUserByPhoneNumber: notFound,
  async createUser() {
    this.created += 1;
    return { uid: 'new1' };
  },
  createCustomToken: async (uid) => `token-${uid}`,
  ...over,
});
const deps = (status, auth) => ({
  auth,
  ensureCourseEnrollment: async () => {},
  searchLeadsByPhone: async () => [{ status }],
});

describe('who counts as registered in the app', () => {
  it('LEP paid: yes. Only the Masterclass, or nothing: still a guest', async () => {
    expect((await appRegistration(makeDb({ [GUEST]: { registrations: { lep: reg('p1'), mc: reg('p2') } } }), PHONE, deps('LEP Enrolled'))).programs).toEqual(['lep']);
    expect(await appRegistration(makeDb({ [GUEST]: { registrations: { mc: reg('p2') } } }), PHONE, deps('MC Enrolled'))).toBe(null);
    expect(await appRegistration(makeDb({}), PHONE, deps('New'))).toBe(null);
  });
  it('refunded in Zoho: a guest again', async () => {
    expect(await appRegistration(makeDb({ [GUEST]: { registrations: { lep: reg('p1') } } }), PHONE, deps('LEP Refund Completed'))).toBe(null);
  });
});

describe('her learner account', () => {
  const data = () => ({ [GUEST]: { name: 'Asha Rao', zohoLeadId: 'L1', registrations: { lep: reg('p1'), mc: reg('p2') } } });
  it('opens at registered (not paid) for LEP, with her receipts and Masterclass seat', async () => {
    const db = makeDb(data());
    const auth = fakeAuth();
    const d = deps('LEP Enrolled', auth);
    const out = await openAppRegistrationAccount(db, PHONE, await appRegistration(db, PHONE, d), d);
    expect(out).toMatchObject({ ok: true, guest: false, uid: 'new1', token: 'token-new1' });
    const u = db.store['users/new1'];
    expect(u).toMatchObject({ role: 'student', program: 'lep', programs: ['lep'], paymentStatus: 'register', displayName: 'Asha Rao', zohoLeadId: 'L1' });
    expect(u.programAccess).toEqual({ lep: { paymentStatus: 'register', registrationPaymentId: 'p1', registrationPaidAt: reg().paidAt } });
    expect(u.registrations.mc.paymentId).toBe('p2');
    expect(db.store[GUEST].accountUid).toBe('new1');
  });
  it('the next sign-in opens the same account and never lowers a full payment', async () => {
    const db = makeDb({ ...data(), 'users/u9': { role: 'student', program: 'lep', programs: ['lep'], paymentStatus: 'paid', programAccess: { lep: { paymentStatus: 'paid' } } } });
    db.store[GUEST].accountUid = 'u9';
    const auth = fakeAuth({ getUser: async (uid) => ({ uid }) });
    const d = deps('LEP started', auth);
    const out = await openAppRegistrationAccount(db, PHONE, await appRegistration(db, PHONE, d), d);
    expect(out.uid).toBe('u9');
    expect(auth.created).toBe(0);
    expect(db.store['users/u9'].programAccess.lep.paymentStatus).toBe('paid');
  });
  it('a guest payment recorded after that reaches the account too', async () => {
    const db = makeDb({
      [GUEST]: { accountUid: 'u9', registrations: {} },
      'users/u9': { role: 'student', programAccess: {} },
      'razorpay_orders/o1': { kind: 'registration', uid: null, phone: '9999900000', programId: 'mc', amountPaise: 12900, status: 'created' },
    });
    const snap = { id: 'o1', ref: db.collection('razorpay_orders').doc('o1') };
    await recordRegistrationPaid(db, snap, { paymentId: 'p7', amountPaise: 12900, paidAt: new Date() }, 'recovered', null);
    expect(db.store['users/u9'].registrations.mc.paymentId).toBe('p7');
    expect(db.store[GUEST].registrations.mc.paymentId).toBe('p7');
  });
});
