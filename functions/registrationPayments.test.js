import { describe, it, expect } from 'vitest';
import { registeredLeadStatus, newLeadFields, paymentNote, syncPaymentToZoho } from './paymentZohoSync.js';
import { REGISTRATION, alreadyRegistered } from './registrationPayments.js';

/** Registration fee paid in the app: her Lead becomes "<Program> Enrolled", source App. */
describe('Registration fees', () => {
  it('are fixed on the server', () => {
    expect(REGISTRATION.mc.paise).toBe(12900);
    expect(REGISTRATION.lep.paise).toBe(299900);
    expect(REGISTRATION.mbw.paise).toBe(899900);
    expect(REGISTRATION['100bm'].paise).toBe(1000000);
  });
  it('a learner already registered or paid cannot pay again', () => {
    expect(alreadyRegistered({ registrations: { mc: { paymentId: 'pay_1' } }, profile: {} }, 'mc')).toBe(true);
    expect(alreadyRegistered({ registrations: {}, profile: { programAccess: { lep: { paymentStatus: 'register' } } } }, 'lep')).toBe(true);
    expect(alreadyRegistered({ registrations: {}, profile: { programAccess: { lep: { paymentStatus: 'paid' } } } }, 'lep')).toBe(true);
    expect(alreadyRegistered({ registrations: {}, profile: {} }, '100bm')).toBe(false);
  });
});

describe('Lead Status after a registration fee', () => {
  it('moves to the programme’s Enrolled, in Zoho’s spelling', () => {
    expect(registeredLeadStatus('mc', 'New')).toBe('MC Enrolled');
    expect(registeredLeadStatus('lep', 'MC Completed')).toBe('LEP Enrolled');
    expect(registeredLeadStatus('mbw', 'Follow up')).toBe('MBW Enrolled');
    expect(registeredLeadStatus('100bm', 'LEP Completed')).toBe('100 BM Enrolled');
  });
  it('never moves backwards or over a refund', () => {
    expect(registeredLeadStatus('lep', 'LEP Enrolled')).toBe(null);
    expect(registeredLeadStatus('lep', 'LEP Started')).toBe(null);
    expect(registeredLeadStatus('100bm', '100 BM started')).toBe(null);
    expect(registeredLeadStatus('mbw', 'MBW Completed')).toBe(null);
    expect(registeredLeadStatus('lep', 'LEP Refund Initiated')).toBe(null);
  });
  it('a Masterclass booking leaves a Lead already in a programme alone', () => {
    expect(registeredLeadStatus('mc', 'MC Enrolled')).toBe(null);
    expect(registeredLeadStatus('mc', 'GA MC Completed')).toBe(null);
    expect(registeredLeadStatus('mc', 'LEP Started')).toBe(null);
    expect(registeredLeadStatus('mc', '100 BM Enrolled')).toBe(null);
  });
  it('the Note says registration', () => {
    const n = paymentNote({ kind: 'registration', programId: 'lep', amountPaise: 299900, paymentId: 'pay_9', orderId: 'order_9', from: 'New', to: 'LEP Enrolled', at: new Date('2026-12-14T06:30:00Z') });
    expect(n.title).toBe('Paid in the app: LEP registration ₹2,999');
    expect(n.content).toContain('LEP registration of ₹2,999');
  });
  it('a new Lead is made with source App', () => {
    expect(newLeadFields({ displayName: 'Asha Rani Rao', phone: '+919999900000' })).toEqual({
      First_Name: 'Asha Rani',
      Last_Name: 'Rao',
      Mobile: '+919999900000',
      Lead_Source: 'App',
      Lead_Status: 'New',
      Description: 'Registered and paid in the Iron Lady app.',
    });
  });
});

function fakeDb(data) {
  const store = { ...data };
  const doc = (col, id) => ({
    get: async () => ({ exists: Boolean(store[`${col}/${id}`]), data: () => store[`${col}/${id}`] }),
    set: async (v) => {
      store[`${col}/${id}`] = { ...(store[`${col}/${id}`] || {}), ...v };
    },
  });
  return { store, collection: (col) => ({ doc: (id) => doc(col, id) }) };
}

describe('A guest registers in the app', () => {
  it('her Lead moves to MBW Enrolled, Lead Source App, Note added', async () => {
    const db = fakeDb({ 'app_guests/9999900000': { name: 'Asha', zohoLeadId: 'L1' } });
    const calls = [];
    const deps = {
      findLeadId: async (p) => (p.zohoLeadId === 'L1' && p.phone === '+919999900000' ? 'L1' : null),
      getLeadById: async () => ({ Lead_Status: 'New', Lead_Source: 'Meta Ads 100BM' }),
      moveToStatus: async (id, lead, to) => calls.push(['status', id, to]),
      setLeadSource: async (id, s) => calls.push(['source', id, s]),
      addNote: async (id, title) => calls.push(['note', id, title]),
    };
    const res = await syncPaymentToZoho(db, { kind: 'registration', uid: null, phone: '9999900000', programId: 'mbw', paymentId: 'pay_g', orderId: 'order_g', amountPaise: 899900 }, deps);
    expect(res).toMatchObject({ ok: true, from: 'New', to: 'MBW Enrolled' });
    expect(calls).toEqual([
      ['status', 'L1', 'MBW Enrolled'],
      ['source', 'L1', 'App'],
      ['note', 'L1', 'Paid in the app: MBW registration ₹8,999'],
    ]);
  });
  it('not in Zoho: a Lead is created first', async () => {
    const db = fakeDb({ 'app_guests/8888800000': { name: 'Meera' } });
    const made = [];
    const deps = {
      findLeadId: async () => null,
      createLead: async (f) => (made.push(f), 'L2'),
      getLeadById: async () => ({ Lead_Status: 'New', Lead_Source: 'App' }),
      moveToStatus: async () => true,
      setLeadSource: async () => {
        throw new Error('should not be called when already App');
      },
      addNote: async () => true,
    };
    const res = await syncPaymentToZoho(db, { kind: 'registration', phone: '8888800000', programId: 'mc', paymentId: 'pay_m', orderId: 'o', amountPaise: 12900 }, deps);
    expect(res).toMatchObject({ ok: true, leadId: 'L2', to: 'MC Enrolled' });
    expect(made[0]).toMatchObject({ Last_Name: 'Meera', Mobile: '+918888800000', Lead_Source: 'App' });
  });
  it('a balance payment never creates a Lead or touches Lead Source', async () => {
    const db = fakeDb({ 'users/u1': { email: 'a@b.c' } });
    const deps = {
      findLeadId: async () => null,
      createLead: async () => {
        throw new Error('must not create');
      },
      getLeadById: async () => null,
      addNote: async () => true,
    };
    const res = await syncPaymentToZoho(db, { uid: 'u1', programId: 'lep', paymentId: 'pay_b', orderId: 'o', amountPaise: 100 }, deps);
    expect(res.ok).toBe(false);
  });
});

import { transitionData } from './paymentZohoSync.js';

describe('Blueprint step fields for a registration', () => {
  it('fills status, transaction id, date, MC flag and the mandatory Note', () => {
    const fields = [
      { api_name: 'MBW_Payment_Status' },
      { api_name: 'MBW_Payment_Transaction_ID' },
      { api_name: 'MBW_Registration_Date' },
      { display_label: 'Notes', data_type: 'notes', mandatory: true },
      { display_label: 'message', data_type: 'message' },
    ];
    const d = transitionData(fields, {}, { kind: 'registration', programId: 'mbw', paymentId: 'pay_1', amountPaise: 899900 });
    expect(d.MBW_Payment_Status).toBe('Completed');
    expect(d.MBW_Payment_Transaction_ID).toBe('pay_1');
    expect(d.MBW_Registration_Date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(d.Notes[0].Note_Title).toBe('Paid in the app: MBW registration ₹8,999');
    expect(Object.keys(d)).toHaveLength(4);
  });
  it('Masterclass: MC ticked, payment Completed, no start date invented', () => {
    const d = transitionData(
      [{ api_name: 'MC' }, { api_name: 'MC_Start_Date_Time' }, { api_name: 'Payment_Status' }, { api_name: 'Program_To_Start_With' }],
      {},
      { kind: 'registration', programId: 'mc', paymentId: 'pay_2', amountPaise: 12900 }
    );
    expect(d).toEqual({ MC: true, Payment_Status: 'Completed' });
  });
});

import { pickOpenMasterclass, masterclassRow } from './registrationPayments.js';

describe('Masterclass batch from Zoho Meeting Link Manager', () => {
  const recs = [
    { id: '1', Course_Name: 'Iron Lady Leadership Masterclass', Name: 'IL - 2 Day MC :18th December 2026', Status: 'Admission Started', Day_1_Date_and_Time: '2026-12-18T19:00:00+05:30', Day_2_Date_and_Time: '2026-12-19T17:00:00+05:30' },
    { id: '2', Course_Name: 'Iron Lady Leadership Masterclass', Name: 'IL - 2 Day MC :15th December 2026', Status: 'Admission Closed', Day_1_Date_and_Time: '2026-12-15T19:00:00+05:30', Day_2_Date_and_Time: '2026-12-16T18:30:00+05:30' },
    { id: '3', Course_Name: '100 Board Members Fast Track Session', Status: 'Admission Started', Day_1_Date_and_Time: '2026-12-16T20:00:00+05:30' },
    { id: '4', Course_Name: 'Iron Lady Leadership Masterclass', Status: 'Admission Started', Day_1_Date_and_Time: '2026-12-22T19:00:00+05:30', Day_2_Date_and_Time: '2026-12-23T18:30:00+05:30' },
  ];
  const now = Date.parse('2026-12-14T12:00:00+05:30');
  it('the soonest Masterclass with admission open, never a closed one or another course', () => {
    expect(pickOpenMasterclass(recs, now).id).toBe('1');
    expect(pickOpenMasterclass(recs, Date.parse('2026-12-18T20:00:00+05:30')).id).toBe('4');
    expect(pickOpenMasterclass(recs.slice(1, 3), now)).toBe(null);
  });
  it('in the app’s shape, India time, with the usual end times', () => {
    expect(masterclassRow(recs[0])).toEqual({
      batchId: '1',
      name: 'IL - 2 Day MC :18th December 2026',
      day1: '2026-12-18T19:00:00+05:30',
      date1: '2026-12-18',
      start1: '19:00',
      end1: '20:30',
      date2: '2026-12-19',
      start2: '17:00',
      end2: '19:00',
    });
  });
  it('MC Start Date/Time is the batch she paid for', async () => {
    const { transitionData } = await import('./paymentZohoSync.js');
    const d = transitionData(
      [{ api_name: 'MC' }, { api_name: 'MC_Start_Date_Time' }, { api_name: 'Payment_Status' }],
      {},
      { kind: 'registration', programId: 'mc', paymentId: 'p', amountPaise: 12900, mcStart: '2026-12-18T19:00:00+05:30' }
    );
    expect(d).toEqual({ MC: true, MC_Start_Date_Time: '2026-12-18T19:00:00+05:30', Payment_Status: 'Completed' });
  });
});

/** Firestore-like store whose transactions run one at a time, as Firestore's do for one doc. */
function txDb(data) {
  const store = { ...data };
  let chain = Promise.resolve();
  const ref = (col, id) => ({
    id,
    key: `${col}/${id}`,
    get: async () => ({ exists: Boolean(store[`${col}/${id}`]), data: () => store[`${col}/${id}`] }),
    set: async (v) => {
      store[`${col}/${id}`] = { ...(store[`${col}/${id}`] || {}), ...v };
    },
    update: async (v) => {
      store[`${col}/${id}`] = { ...(store[`${col}/${id}`] || {}), ...v };
    },
  });
  return {
    store,
    collection: (col) => ({ doc: (id) => ref(col, id) }),
    runTransaction(fn) {
      const run = chain.then(() =>
        fn({
          get: (r) => r.get(),
          set: (r, v) => {
            store[r.key] = { ...(store[r.key] || {}), ...v };
          },
        })
      );
      chain = run.catch(() => {});
      return run;
    },
  };
}

describe('A registration payment is recorded once', () => {
  it('app confirm and webhook together: Zoho is told once', async () => {
    const { recordRegistrationPaid } = await import('./registrationPayments.js');
    const db = txDb({
      'razorpay_orders/order_1': { kind: 'registration', uid: null, phone: '9999900000', programId: 'lep', amountPaise: 299900, status: 'created' },
      'app_guests/9999900000': { name: 'Asha', zohoLeadId: 'L1' },
    });
    const calls = [];
    const deps = {
      findLeadId: async () => 'L1',
      getLeadById: async () => ({ id: 'L1', Lead_Status: 'Follow Up', Lead_Source: 'App' }),
      updateLead: async () => true,
      moveToStatus: async (id, lead, to) => calls.push(to),
      addNote: async () => calls.push('note'),
    };
    const snap = { id: 'order_1', ref: db.collection('razorpay_orders').doc('order_1'), data: () => db.store['razorpay_orders/order_1'] };
    const [a, b] = await Promise.all([
      recordRegistrationPaid(db, snap, { paymentId: 'pay_1', amountPaise: 299900 }, 'app', deps),
      recordRegistrationPaid(db, snap, { paymentId: 'pay_1', amountPaise: 299900 }, 'webhook', deps),
    ]);
    expect([a.already, b.already].filter(Boolean)).toHaveLength(1);
    expect(calls).toEqual(['LEP Enrolled', 'note']);
    expect(db.store['razorpay_payments/pay_1'].kind).toBe('registration');
    expect(db.store['app_guests/9999900000'].registrations.lep.paymentId).toBe('pay_1');
    // The nightly check later finds it already recorded.
    const again = await recordRegistrationPaid(db, snap, { paymentId: 'pay_1', amountPaise: 299900 }, 'razorpay-check', deps);
    expect(again.already).toBe(true);
  });
});

describe('Lead Source', () => {
  it('stays as it was when the payment does not move her status', async () => {
    const db = fakeDb({ 'app_guests/8309800000': { name: 'Y', zohoLeadId: 'L9' } });
    const calls = [];
    const res = await syncPaymentToZoho(
      db,
      { kind: 'registration', phone: '8309800000', programId: 'mc', paymentId: 'pay_s', orderId: 'o', amountPaise: 12900 },
      {
        findLeadId: async () => 'L9',
        getLeadById: async () => ({ id: 'L9', Lead_Status: 'MBW started', Lead_Source: 'Website leads - 100BM' }),
        updateLead: async () => true,
        moveToStatus: async () => calls.push('move'),
        setLeadSource: async () => calls.push('source'),
        addNote: async () => calls.push('note'),
      }
    );
    expect(res.ok).toBe(true);
    expect(calls).toEqual(['note']);
  });
});

describe('A Lead in another programme', () => {
  it('is never moved down or sideways while active', () => {
    expect(registeredLeadStatus('lep', 'MBW started')).toBe(null);
    expect(registeredLeadStatus('lep', '100 BM Enrolled')).toBe(null);
    expect(registeredLeadStatus('100bm', 'LEP Started')).toBe(null);
    expect(registeredLeadStatus('mbw', '100 BM started')).toBe(null);
    expect(registeredLeadStatus('lep', 'MBW Completed')).toBe(null);
  });
  it('moves up after completing a lower one', () => {
    expect(registeredLeadStatus('100bm', 'LEP Completed')).toBe('100 BM Enrolled');
    expect(registeredLeadStatus('mbw', 'LEP Completed')).toBe('MBW Enrolled');
    expect(registeredLeadStatus('lep', 'MC Enrolled')).toBe('LEP Enrolled');
    expect(registeredLeadStatus('lep', 'GA MC Completed')).toBe('LEP Enrolled');
  });
});

describe('A Lead with no Blueprint step', () => {
  it('gets the payment fields with the status', async () => {
    const { directFields, transitionData } = await import('./paymentZohoSync.js');
    const d = transitionData(directFields('mc'), {}, { kind: 'registration', programId: 'mc', paymentId: 'pay_1', amountPaise: 12900, mcStart: '2026-12-18T19:00:00+05:30' });
    expect(d).toEqual({ MC: true, MC_Start_Date_Time: '2026-12-18T19:00:00+05:30', Payment_Status: 'Completed' });
    const l = transitionData(directFields('lep'), {}, { kind: 'registration', programId: 'lep', paymentId: 'pay_2', amountPaise: 299900 });
    expect(l.LEP_Registration_Transaction_Id).toBe('pay_2');
    expect(l.LEP_Registration_Payment_Status).toBe('Completed');
  });
});

describe('After paying for a Masterclass', () => {
  it('she gets both Zoom links, the WhatsApp group and the trainers', async () => {
    const { masterclassJoining } = await import('./registrationPayments.js');
    const j = masterclassJoining({
      id: 'b1',
      Name: 'IL - 2 Day MC',
      Day_1_Date_and_Time: '2026-12-18T19:00:00+05:30',
      Day_2_Date_and_Time: '2026-12-19T17:00:00+05:30',
      Day_1_Meeting_Link: 'https://us02web.zoom.us/j/1',
      Day_2_Meeting_Link: 'https://us02web.zoom.us/j/2',
      WhatsApp_Group_Link: 'https://chat.whatsapp.com/abc',
      Day_1_Trainer_Name: 'A',
      Day_2_Trainer_Name: 'B',
    });
    expect(j).toMatchObject({ date1: '2026-12-18', start1: '19:00', date2: '2026-12-19', start2: '17:00', day1Link: 'https://us02web.zoom.us/j/1', day2Link: 'https://us02web.zoom.us/j/2', whatsapp: 'https://chat.whatsapp.com/abc', day1Trainer: 'A' });
  });
  it('a missing or odd link is left out', async () => {
    const { masterclassJoining } = await import('./registrationPayments.js');
    const j = masterclassJoining({ id: 'b2', Day_1_Date_and_Time: '2026-12-18T19:00:00+05:30', Day_1_Meeting_Link: 'zoom 123', WhatsApp_Group_Link: null });
    expect(j.day1Link).toBe(null);
    expect(j.whatsapp).toBe(null);
  });
});

describe('Her registrations on a new phone', () => {
  it('come back with the receipt and the Masterclass links', async () => {
    const { getMyRegistrations } = await import('./registrationPayments.js');
    const db = fakeDb({
      'app_guests/9392800000': { lastSeenAt: new Date(), registrations: { mc: { paymentId: 'pay_1', orderId: 'order_1', amountPaise: 12900, paidAt: new Date('2026-12-14T16:35:50Z') } } },
      'razorpay_orders/order_1': { testMode: true, mcBatch: { id: 'b1' } },
    });
    const res = await getMyRegistrations({ data: { phone: '9392800000' } }, db, {
      getMeetingLink: async () => ({ id: 'b1', Day_1_Date_and_Time: '2026-12-18T19:00:00+05:30', WhatsApp_Group_Link: 'https://chat.whatsapp.com/x' }),
    });
    expect(res.registrations.mc).toMatchObject({ paymentId: 'pay_1', testMode: true, paidAt: '2026-12-14T16:35:50.000Z' });
    expect(res.registrations.mc.mc.whatsapp).toBe('https://chat.whatsapp.com/x');
  });
  it('a number not seen in the app gets nothing', async () => {
    const { getMyRegistrations } = await import('./registrationPayments.js');
    await expect(getMyRegistrations({ data: { phone: '9000000000' } }, fakeDb({}))).rejects.toThrow();
  });
});

describe('The payment time is when she paid, not when we recorded it', () => {
  const PAID = 1797266079; // 14 Dec 2026, 10:04:39 PM IST
  const zoho = (notes) => ({
    findLeadId: async () => 'L1',
    getLeadById: async () => ({ id: 'L1', Lead_Status: 'Follow Up', Lead_Source: 'App' }),
    updateLead: async () => true,
    moveToStatus: async () => true,
    addNote: async (id, title, content) => notes.push(content),
  });
  /** txDb with the one query recoverMissedPayments makes. */
  function queryDb(data) {
    const db = txDb(data);
    const base = db.collection;
    db.collection = (col) => ({
      ...base(col),
      where: (field, op, value) => ({
        get: async () => ({
          docs: Object.keys(db.store)
            .filter((k) => k.startsWith(`${col}/`) && db.store[k][field] === value)
            .map((k) => ({ id: k.split('/')[1], ref: base(col).doc(k.split('/')[1]), data: () => db.store[k] })),
        }),
      }),
    });
    return db;
  }
  const guest = { name: 'Asha', zohoLeadId: 'L1', lastSeenAt: new Date() };
  const order = { kind: 'registration', uid: null, phone: '9999900000', programId: 'mc', amountPaise: 12900, status: 'created', createdAt: new Date() };

  it('a missed payment is found when she opens the app, with its own time everywhere', async () => {
    const { getMyRegistrations } = await import('./registrationPayments.js');
    const db = queryDb({ 'app_guests/9999900000': guest, 'razorpay_orders/order_1': { ...order } });
    const notes = [];
    const res = await getMyRegistrations({ data: { phone: '9999900000' } }, db, {
      orderPayments: async () => ({ items: [{ id: 'pay_x', status: 'failed' }, { id: 'pay_1', status: 'captured', amount: 12900, created_at: PAID }] }),
      zoho: zoho(notes),
    });
    expect(res.registrations.mc.paymentId).toBe('pay_1');
    expect(res.registrations.mc.paidAt).toBe(new Date(PAID * 1000).toISOString());
    expect(db.store['razorpay_payments/pay_1'].paidAt.getTime()).toBe(PAID * 1000);
    expect(notes[0]).toContain('2026-12-14 22:04 IST');
  });
  it('an unpaid order is left alone', async () => {
    const { recoverMissedPayments } = await import('./registrationPayments.js');
    const db = queryDb({ 'razorpay_orders/order_1': { ...order } });
    const n = await recoverMissedPayments(db, { uid: null, key: '9999900000' }, { orderPayments: async () => ({ items: [{ id: 'p', status: 'failed' }] }) });
    expect(n).toBe(0);
    expect(db.store['razorpay_orders/order_1'].status).toBe('created');
  });
  it('a second payment found later does not replace her receipt', async () => {
    const { recordRegistrationPaid } = await import('./registrationPayments.js');
    const db = queryDb({
      'app_guests/9999900000': { ...guest, registrations: { mc: { paymentId: 'pay_card', orderId: 'order_2' } } },
      'razorpay_orders/order_1': { ...order },
    });
    const snap = { id: 'order_1', ref: db.collection('razorpay_orders').doc('order_1') };
    await recordRegistrationPaid(db, snap, { paymentId: 'pay_upi', amountPaise: 12900, paidAt: new Date(PAID * 1000) }, 'razorpay-check', zoho([]));
    expect(db.store['app_guests/9999900000'].registrations.mc.paymentId).toBe('pay_card');
    expect(db.store['razorpay_payments/pay_upi'].paymentId).toBe('pay_upi');
  });
  it('the registration date in Zoho is the day she paid', async () => {
    const { transitionData, directFields } = await import('./paymentZohoSync.js');
    const d = transitionData(directFields('lep'), {}, { kind: 'registration', programId: 'lep', paymentId: 'p', paidAt: new Date(PAID * 1000) });
    expect(d.LEP_Registration_Date).toBe('2026-12-14');
  });
});
