const test = require('node:test');
const assert = require('node:assert');
const { runKeepLoginWarm, targets } = require('./keepLoginWarm');

test('pings the OTP health page and the phone check', async () => {
  const seen = [];
  const out = await runKeepLoginWarm(async (url, init) => {
    seen.push([url, init.method]);
    return url.includes('/health') ? { ok: true, status: 200 } : { ok: false, status: 400 };
  }, {});
  assert.deepStrictEqual(seen.map((s) => s[1]).sort(), ['GET', 'POST']);
  assert.ok(seen.some((s) => s[0] === 'https://new-app-7nn0.onrender.com/health'));
  assert.deepStrictEqual(out.map((r) => r.ok), [true, true], 'the 400 from an empty phone check counts as awake');
});

test('a dead server is reported, not thrown', async () => {
  const out = await runKeepLoginWarm(async () => {
    throw new Error('ECONNREFUSED');
  }, {});
  assert.deepStrictEqual(out.map((r) => r.ok), [false, false]);
});

test('a 500 is not "awake"; the OTP address can be changed in .env', async () => {
  const out = await runKeepLoginWarm(async () => ({ ok: false, status: 500 }), { IL_GUIDE_API_URL: 'https://x.example/' });
  assert.deepStrictEqual(out.map((r) => r.ok), [false, false]);
  assert.strictEqual(targets({ IL_GUIDE_API_URL: 'https://x.example/' })[0].url, 'https://x.example/health');
});
