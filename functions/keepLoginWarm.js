/**
 * Login must answer at once. Two services sit behind the phone-login screen and both go
 * cold when nobody has signed in for a while:
 *   - the WhatsApp OTP server on Render's free plan sleeps after ~15 idle minutes and takes
 *     close to a minute to wake (the learner's code arrived a minute late);
 *   - resolvePhoneAccess (the Zoho check) has a 2–3 s cold start.
 * A scheduled call every 5 minutes keeps both up. Failures are logged, never thrown: a missed
 * ping must not page anyone, the next one is five minutes away.
 */
const DEFAULT_OTP_URL = 'https://new-app-7nn0.onrender.com';
const PHONE_ACCESS_URL = 'https://us-central1-lmsironlady.cloudfunctions.net/resolvePhoneAccess';

function targets(env = process.env) {
  const otp = String(env.IL_GUIDE_API_URL || DEFAULT_OTP_URL).trim().replace(/\/$/, '');
  return [
    { name: 'otp', url: `${otp}/health`, init: { method: 'GET' }, timeoutMs: 90000 },
    // No phone: the function answers "invalid-argument" at once, but its instance is now up.
    {
      name: 'phoneAccess',
      url: env.PHONE_ACCESS_WARM_URL || PHONE_ACCESS_URL,
      init: { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ data: {} }) },
      timeoutMs: 20000,
      expect: [400],
    },
  ];
}

async function pingOne(target, fetchImpl = fetch) {
  const started = Date.now();
  try {
    const res = await fetchImpl(target.url, { ...target.init, signal: AbortSignal.timeout(target.timeoutMs) });
    const ok = res.ok || (target.expect || []).includes(res.status);
    return { name: target.name, ok, status: res.status, ms: Date.now() - started };
  } catch (err) {
    return { name: target.name, ok: false, error: String(err.message || err).slice(0, 120), ms: Date.now() - started };
  }
}

async function runKeepLoginWarm(fetchImpl = fetch, env = process.env) {
  const results = await Promise.all(targets(env).map((t) => pingOne(t, fetchImpl)));
  results.forEach((r) => {
    // Slower than 5 s means it had gone to sleep in between: worth seeing in the log.
    if (!r.ok || r.ms > 5000) console.warn('keepLoginWarm', JSON.stringify(r));
  });
  return results;
}

module.exports = { runKeepLoginWarm, pingOne, targets };
