/**
 * WhatsApp Cloud API webhook (Meta → us).
 *
 * GET  — Meta's one-time check when the Callback URL is saved: echo hub.challenge when
 *        hub.verify_token matches WHATSAPP_VERIFY_TOKEN.
 * POST — events, signed with the app secret (X-Hub-Signature-256). We keep:
 *        - delivery status of what we send (sent / delivered / read / failed) → whatsapp_status/{wamid}
 *        - STOP / START replies → whatsapp_optout/{phone} (reminders must skip opted-out numbers)
 *
 * functions/.env: WHATSAPP_VERIFY_TOKEN, WHATSAPP_APP_SECRET (App settings → Basic → App secret).
 */
const crypto = require('crypto');

const STOP_WORDS = new Set(['stop', 'unsubscribe', 'stop all', 'cancel']);
const START_WORDS = new Set(['start', 'subscribe', 'unstop']);

function verifyChallenge(query, verifyToken) {
  const mode = query['hub.mode'];
  const token = query['hub.verify_token'];
  const challenge = query['hub.challenge'];
  if (!verifyToken || mode !== 'subscribe' || token !== verifyToken) return null;
  return String(challenge ?? '');
}

function validSignature(rawBody, header, appSecret) {
  if (!appSecret || !rawBody || !header) return false;
  const [algo, sig] = String(header).split('=');
  if (algo !== 'sha256' || !sig) return false;
  const expected = crypto.createHmac('sha256', appSecret).update(rawBody).digest('hex');
  const a = Buffer.from(sig, 'hex');
  const b = Buffer.from(expected, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/** Flatten a webhook body into { statuses, replies }. */
function readEvents(body) {
  const statuses = [];
  const replies = [];
  for (const entry of body?.entry || []) {
    for (const change of entry?.changes || []) {
      if (change?.field !== 'messages') continue;
      const v = change.value || {};
      for (const s of v.statuses || []) {
        if (!s?.id) continue;
        statuses.push({
          wamid: s.id,
          status: s.status || '',
          to: s.recipient_id || '',
          at: Number(s.timestamp || 0) * 1000 || Date.now(),
          error: s.errors?.[0]?.title || s.errors?.[0]?.message || null,
          errorCode: s.errors?.[0]?.code ?? null,
        });
      }
      for (const m of v.messages || []) {
        const text = String(m?.text?.body || m?.button?.text || '').trim().toLowerCase();
        const from = String(m?.from || '');
        if (!from) continue;
        if (STOP_WORDS.has(text)) replies.push({ from, optOut: true });
        else if (START_WORDS.has(text)) replies.push({ from, optOut: false });
      }
    }
  }
  return { statuses, replies };
}

async function saveEvents(db, admin, { statuses, replies }) {
  const batch = db.batch();
  for (const s of statuses) {
    batch.set(
      db.collection('whatsapp_status').doc(s.wamid),
      {
        status: s.status,
        to: s.to,
        error: s.error,
        errorCode: s.errorCode,
        [`at_${s.status || 'unknown'}`]: new Date(s.at),
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      },
      { merge: true }
    );
  }
  for (const r of replies) {
    const ref = db.collection('whatsapp_optout').doc(r.from);
    if (r.optOut) batch.set(ref, { at: admin.firestore.FieldValue.serverTimestamp() });
    else batch.delete(ref);
  }
  if (statuses.length || replies.length) await batch.commit();
}

async function handleWhatsAppWebhook(req, res, db, admin, env = process.env) {
  if (req.method === 'GET') {
    const challenge = verifyChallenge(req.query || {}, env.WHATSAPP_VERIFY_TOKEN);
    if (challenge === null) return res.status(403).send('forbidden');
    return res.status(200).send(challenge);
  }
  if (req.method !== 'POST') return res.status(405).send('method');
  if (!validSignature(req.rawBody, req.get('x-hub-signature-256'), env.WHATSAPP_APP_SECRET)) {
    return res.status(401).send('signature');
  }
  try {
    await saveEvents(db, admin, readEvents(req.body));
  } catch (err) {
    console.error('whatsappWebhook save:', err);
    return res.status(500).send('error'); // Meta retries
  }
  return res.status(200).send('ok');
}

module.exports = { handleWhatsAppWebhook, verifyChallenge, validSignature, readEvents };
