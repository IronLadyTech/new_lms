import { describe, it, expect } from 'vitest';
import { runTrackAppUsage, runCmsAppUsage, cleanBatch } from './appUsage.js';

const NOW = Date.parse('2026-12-17T10:00:00Z');
const DAY = '2026-12-17';

/** Enough of Firestore for this file: merged sets, increments, deletes, >= queries. */
function fakeDb(seed = {}) {
  const store = structuredClone(seed);
  const merge = (into, from) => {
    for (const [k, v] of Object.entries(from)) {
      const t = v?.constructor?.name || '';
      if (/Increment/i.test(t)) into[k] = (into[k] || 0) + v.operand;
      else if (/Delete/i.test(t)) delete into[k];
      else if (v && typeof v === 'object' && !Array.isArray(v) && !(v instanceof Date)) into[k] = merge({ ...(into[k] || {}) }, v);
      else into[k] = v;
    }
    return into;
  };
  const snap = (p) => ({ exists: p in store, data: () => store[p] && structuredClone(store[p]) });
  const col = (c) => {
    const q = (field, from) => ({
      limit: () => q(field, from),
      get: async () => ({
        docs: Object.entries(store)
          .filter(([p, d]) => p.startsWith(`${c}/`) && field.split('.').reduce((o, k) => o?.[k], d) >= from)
          .map(([p]) => snap(p)),
      }),
    });
    return { doc: (id) => ({ path: `${c}/${id}`, get: async () => snap(`${c}/${id}`) }), where: (f, _op, v) => q(f, v) };
  };
  return {
    store,
    collection: col,
    runTransaction: async (fn) => fn({ get: async (r) => snap(r.path), set: (r, d) => (store[r.path] = merge(store[r.path] || {}, d)) }),
  };
}
const staff = { 'users/boss': { role: 'admin' } };
const cms = (db, data = {}) => runCmsAppUsage(db, { auth: { uid: 'boss' }, data }, NOW);
const guest = (db, data) => runTrackAppUsage(db, { data: { phone: '+919999900000', day: DAY, ...data } }, NOW);

describe('app usage', () => {
  it('drops anything that is not a page or button name, and caps sizes', () => {
    const b = cleanBatch({ day: '2020-01-01', screens: { GuestHome: [60, 2], 'My goal is ₹1 crore': [5, 1], __proto__x: [9e9, 9e9] }, taps: { 'book.mc': 1e9, 'a b': 1 } }, NOW);
    expect(b.day).toBe(DAY);
    expect(b.screens).toEqual({ GuestHome: { sec: 60, views: 2 } });
    expect(b.taps).toEqual({ 'book.mc': 200 });
    expect(cleanBatch({ screens: {} }, NOW)).toBe(null);
  });

  it('a guest: time, pages, taps, and a batch sent twice counts once', async () => {
    const db = fakeDb({ ...staff, 'app_guests/9999900000': { name: 'Asha' } });
    await guest(db, { id: 'a', visits: 1, screens: { GuestHome: [60, 1], 'ProgramDetail.lep': [30, 1] }, taps: { 'open.lep': 1 } });
    await guest(db, { id: 'a', visits: 1, screens: { GuestHome: [60, 1] } });
    await guest(db, { id: 'b', screens: { GuestHome: [10, 1] } });
    expect(db.store['app_guests/9999900000']).toMatchObject({ name: 'Asha', usage: { seconds: 100, visits: 1, days: { [DAY]: 100 } } });
    const r = await cms(db);
    expect(r.totals).toEqual({ personDays: 1, visits: 1, seconds: 100 });
    expect(r.screens[0]).toEqual({ name: 'GuestHome', sec: 70, views: 2 });
    expect(r.funnel).toEqual({ open: 1, program: 1, book: 0, paid: 0 });
  });

  it('path to payment: paying later counts for the day she was first seen; test payments do not', async () => {
    const reg = (x) => ({ mc: { paymentId: 'p', paidAt: '2026-12-17T09:00:00Z', ...x } });
    const db = fakeDb({ ...staff, 'app_guests/9999900000': { registrations: reg({ testMode: true }) } });
    await guest(db, { id: 'a', day: '2026-12-15', screens: { GuestHome: [5, 1] } });
    await guest(db, { id: 'b', taps: { 'book.mc': 1 } });
    expect((await cms(db)).funnel).toEqual({ open: 1, program: 1, book: 1, paid: 0 });
    db.store['app_guests/9999900000'].registrations = reg({});
    await guest(db, { id: 'c', screens: { GuestHome: [5, 1] } });
    await guest(db, { id: 'd', screens: { GuestHome: [5, 1] } });
    expect((await cms(db)).funnel).toEqual({ open: 1, program: 1, book: 1, paid: 1 });
    const first = Object.entries(db.store).filter(([p]) => p.startsWith('app_usage_daily/2026-12-15'));
    expect(first.reduce((n, [, d]) => n + (d.cohort?.paid || 0), 0)).toBe(1);
  });

  it('learners by program; staff and unknown numbers are not counted', async () => {
    const db = fakeDb({ ...staff, 'users/u1': { displayName: 'Meera Iyer', role: 'student' } });
    const as = (uid, data) => runTrackAppUsage(db, { auth: uid && { uid }, data: { day: DAY, screens: { LepHome: [120, 1] }, ...data } }, NOW);
    await as('u1', { segment: 'lep' });
    await as('boss', { segment: 'lep' });
    expect(await as(null, {})).toEqual({ ok: false });
    expect(await as(null, { phone: '8888800000' })).toEqual({ ok: false });
    expect(db.store['app_guests/8888800000']).toBeUndefined();
    const r = await cms(db, { segment: 'lep' });
    expect(r.totals.personDays).toBe(1);
    expect(r.people).toEqual([{ name: 'Meera', segment: 'lep', days: 1, seconds: 120, lastDay: DAY }]);
    expect((await cms(db, { segment: 'mbw' })).totals.personDays).toBe(0);
  });

  it('the CMS page is for staff only', async () => {
    const db = fakeDb({ 'users/u1': { role: 'student' } });
    await expect(runCmsAppUsage(db, { auth: { uid: 'u1' }, data: {} }, NOW)).rejects.toThrow(/Staff/);
    await expect(runCmsAppUsage(db, { data: {} }, NOW)).rejects.toThrow(/Sign in/);
  });
});
