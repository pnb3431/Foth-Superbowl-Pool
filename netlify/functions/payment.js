import { createHash, timingSafeEqual } from 'node:crypto';
import { getDb } from '../../src/server/admin.js';
import { readPayment, recordPayment } from '../../src/server/recordPayment.js';

// Receives one payment at a time from the Gmail watcher (dev/gmail-watcher), which
// reads the commissioner's Venmo and PayPal emails. Squares are marked paid when the
// pay code and the amount both fit; everything else waits for the commissioner.
// Needs PAYMENT_HOOK_SECRET (the same value the watcher has) and FIREBASE_SERVICE_ACCOUNT.

/*! Fresh upload 2026-12-26 08:45: Netlify reuses the old copy, with its old key, when this file is unchanged. */

const reply = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const digest = (text) => createHash('sha256').update(String(text)).digest();

export default async (req) => {
  if (req.method !== 'POST') return reply(405, { error: 'POST only' });
  const secret = process.env.PAYMENT_HOOK_SECRET;
  if (!secret || secret.length < 16) return reply(503, { error: 'Payment tracking is not set up.' });
  if (!timingSafeEqual(digest(req.headers.get('x-pool-secret') || ''), digest(secret))) return reply(401, { error: 'Not allowed' });

  let body;
  try { body = await req.json(); } catch { return reply(400, { error: 'Not JSON' }); }
  const payment = readPayment(body);
  if (typeof payment === 'string') return reply(400, { error: payment });

  try {
    const db = getDb();
    if (!db) return reply(503, { error: 'FIREBASE_SERVICE_ACCOUNT is not set.' });
    const result = await recordPayment(db, payment);
    // Names and amounts stay out of the log.
    console.log(`Payment ${payment.source}-${payment.txnId}: ${result.status}${result.duplicate ? ' (seen before)' : ''}`);
    return reply(200, result);
  } catch (err) {
    console.error('Payment could not be recorded:', err);
    // The caller has the password, so it may see why (the messages never hold a key).
    return reply(500, { error: 'Could not record the payment.', why: String(err?.message || err).slice(0, 300) });
  }
};

export const config = { path: '/api/payment' };
