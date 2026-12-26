// Checks for score protection, the key reader and waiting for real data. Run with: npm test
import { test } from 'node:test';
import { Buffer } from 'node:buffer';
import assert from 'node:assert/strict';
import { scoresToWrite } from '../src/utils/espn.js';
import { confirmedOnly } from '../src/utils/confirmed.js';
import { parseServiceAccount } from '../netlify/functions/autoScores.js';

test('ESPN fills a quarter that has no score yet', () => {
  const { write, kept } = scoresToWrite({ q1: { top: '', side: '' } }, { q1: { top: 7, side: 3 } });
  assert.deepEqual(write, { q1: { top: 7, side: 3 } });
  assert.deepEqual(kept, []);
});

test('ESPN never changes a hand-typed score', () => {
  const { write, kept } = scoresToWrite({ q1: { top: '14', side: '7', manual: true } }, { q1: { top: 7, side: 3 }, q2: { top: 10, side: 3 } });
  assert.deepEqual(write, { q2: { top: 10, side: 3 } });
  assert.deepEqual(kept, ['q1']);
});

test('ESPN fills a quarter marked hand-typed whose boxes are both blank', () => {
  const { write, kept } = scoresToWrite({ q1: { top: '', side: '', manual: true } }, { q1: { top: 7, side: 3 } });
  assert.deepEqual(write, { q1: { top: 7, side: 3 } });
  assert.deepEqual(kept, []);
});

test('a score ESPN agrees with is not rewritten, and a released one is', () => {
  assert.deepEqual(scoresToWrite({ q1: { top: '7', side: '3', manual: true } }, { q1: { top: 7, side: 3 } }), { write: {}, kept: [] });
  assert.deepEqual(scoresToWrite({ q1: { top: '14', side: '7', manual: false } }, { q1: { top: 7, side: 3 } }).write, { q1: { top: 7, side: 3 } });
});

const account = { type: 'service_account', client_email: 'robot@example.com', private_key: '-----BEGIN PRIVATE KEY-----\nabc\n-----END PRIVATE KEY-----\n' };
const json = JSON.stringify(account);

test('the Firebase key is read despite the usual paste mistakes', () => {
  assert.deepEqual(parseServiceAccount(json), account);
  assert.deepEqual(parseServiceAccount(`${json}" }`), account, 'stray characters after the closing brace');
  assert.deepEqual(parseServiceAccount(json.slice(1, -1)), account, 'missing outer braces');
  assert.deepEqual(parseServiceAccount(json.replace(/\\n/g, '\n')), account, 'real line breaks inside the private key');
  assert.deepEqual(parseServiceAccount(Buffer.from(json).toString('base64')), account, 'base64');
});

test('an unreadable key is reported by shape, never by content', () => {
  assert.throws(() => parseServiceAccount('****************m" }'), (err) => {
    assert.match(err.message, /not a readable service account/);
    assert.match(err.message, /20 characters/);
    assert.doesNotMatch(err.message, /\*\*\*\*/);
    return true;
  });
});

test('an unconfirmed "nothing there" is ignored until the server answers', () => {
  const seen = [];
  const handler = confirmedOnly((snap) => seen.push(snap.id));
  handler({ id: 'cached-empty', metadata: { fromCache: true } });
  assert.deepEqual(seen, []);
  handler({ id: 'server', metadata: { fromCache: false } });
  handler({ id: 'cached-later', metadata: { fromCache: true } });
  assert.deepEqual(seen, ['server', 'cached-later']);
});
