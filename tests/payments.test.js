// Checks for automatic payment tracking. Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { tabCode, findCode, buildTabs, decidePayment, deviceTabs, venmoPayLink, paypalPayLink } from '../src/utils/payments.js';
import { readPayment, recordPayment, paymentsPath } from '../src/server/recordPayment.js';

const GRID_IDS = ['grid1', 'grid2', 'grid3'];
const grids = { grid1: { name: 'Grid 1', price: 10 }, grid2: { name: 'Grid 2', price: 20 }, grid3: { name: 'Grid 3', price: 20 } };
const ANN = 'ann@example.com';
const BOB = 'bob@example.com';

// Ann: 2 squares in Grid 1 and 1 in Grid 2 ($40). Bob and his wife share an email,
// claimed on two phones: Bob 1 in Grid 2 ($20), Sue 3 in Grid 1 ($30).
const pool = () => ({
  squares: {
    grid1: { 0: { name: 'Ann Lee', claimedBy: 'a', paid: false }, 1: { name: 'ann lee', claimedBy: 'a', paid: false },
      5: { name: 'Sue Ray', claimedBy: 's', paid: false }, 6: { name: 'Sue Ray', claimedBy: 's', paid: false }, 7: { name: 'Sue Ray', claimedBy: 's', paid: false } },
    grid2: { 3: { name: 'Ann Lee', claimedBy: 'a', paid: false }, 9: { name: 'Bob Ray', claimedBy: 'b', paid: false } },
    grid3: {}
  },
  contacts: {
    grid1: { 0: { email: ANN }, 1: { email: 'Ann@Example.com ' }, 5: { email: BOB }, 6: { email: BOB }, 7: { email: BOB } },
    grid2: { 3: { email: ANN }, 9: { email: BOB } },
    grid3: {}
  }
});
const tabsOf = (p) => buildTabs(GRID_IDS, grids, p.squares, p.contacts);
const decide = (payment, p = pool()) => decidePayment(payment, tabsOf(p), GRID_IDS);
const ids = (squares) => squares.map(s => `${s.gridId}/${s.squareId}`).sort();

test('a pay code is steady, readable and found inside a note', () => {
  const code = tabCode(ANN);
  assert.match(code, /^SB-[2-9A-HJ-NP-Z]{5}$/);
  assert.equal(tabCode(' ANN@example.com'), code);
  assert.notEqual(tabCode(BOB), code);
  assert.equal(tabCode(''), null);
  assert.equal(findCode(`thanks! ${code.toLowerCase()}`), code);
  assert.equal(findCode(code.replace('-', ' ')), code);
  assert.equal(findCode(code.replace('-', '')), code);
  assert.equal(findCode('Golf'), null);
  assert.equal(findCode('USB-CABLE'), null);
  const codes = new Set(Array.from({ length: 2000 }, (_, i) => tabCode(`person${i}@foth.com`)));
  assert.ok(codes.size >= 1998, 'codes rarely collide');
});

test('one tab per email, whatever the capitals; a household shares one', () => {
  const tabs = tabsOf(pool());
  assert.equal(tabs.length, 2);
  const bob = tabs.find(t => t.email === BOB);
  assert.deepEqual(bob.names.sort(), ['Bob Ray', 'Sue Ray']);
  assert.equal(bob.squares.length, 4);
  assert.equal(tabs.find(t => t.email === ANN).names.length, 1);
});

test('code and full amount: every square on the tab is marked paid', () => {
  const d = decide({ name: 'Somebody Else', amount: 40, note: tabCode(ANN) });
  assert.equal(d.status, 'matched');
  assert.deepEqual(ids(d.squares), ['grid1/0', 'grid1/1', 'grid2/3']);
});

test('code and one whole grid: that grid is marked paid', () => {
  const d = decide({ name: 'Ann Lee', amount: 20, note: `${tabCode(ANN)} grid 1` });
  assert.equal(d.status, 'matched');
  assert.deepEqual(ids(d.squares), ['grid1/0', 'grid1/1']);
});

test("code and the amount one phone's pay screen showed", () => {
  const d = decide({ name: 'Sue Ray', amount: 30, note: tabCode(BOB) });
  assert.equal(d.status, 'matched');
  assert.deepEqual(ids(d.squares), ['grid1/5', 'grid1/6', 'grid1/7']);
  assert.equal(decide({ name: 'Bob Ray', amount: 50, note: tabCode(BOB) }).squares.length, 4);
});

test('squares are never split: a code with the wrong amount waits for the commissioner', () => {
  const d = decide({ name: 'Ann Lee', amount: 25, note: tabCode(ANN) });
  assert.equal(d.status, 'unmatched');
  assert.equal(d.tabName, 'Ann Lee');
  assert.equal(d.squares.length, 0);
  assert.equal(d.aboutPool, true);
});

test('no code: name and amount fitting one tab asks the commissioner, never marks by itself', () => {
  const d = decide({ name: 'ANN  LEE', amount: 40, note: 'squares' });
  assert.equal(d.status, 'confirm');
  assert.equal(ids(d.squares).length, 3);
});

test('money for something else is left alone', () => {
  const d = decide({ name: 'Wes Paul', amount: 508, note: '' });
  assert.equal(d.status, 'unmatched');
  assert.equal(d.aboutPool, false);
  // An amount somebody owes, under a name not on the board, is shown but not guessed at.
  const maybe = decide({ name: 'Annie L', amount: 40, note: '' });
  assert.equal(maybe.status, 'unmatched');
  assert.equal(maybe.aboutPool, true);
});

test('a tab that is already paid is not matched again', () => {
  const p = pool();
  Object.values(p.squares.grid1).concat(Object.values(p.squares.grid2)).forEach(s => { if (s.claimedBy === 'a') s.paid = true; });
  assert.equal(decide({ name: 'Ann Lee', amount: 40, note: tabCode(ANN) }, p).status, 'unmatched');
});

test("the pay screen shows what this phone claimed, by email, and drops squares that aren't its any more", () => {
  const p = pool();
  const claims = [
    { year: '2027', gridId: 'grid1', squareId: 5, email: BOB, uid: 's' },
    { year: '2027', gridId: 'grid1', squareId: 6, email: BOB, uid: 's' },
    { year: '2027', gridId: 'grid1', squareId: 7, email: BOB, uid: 's' },
    { year: '2027', gridId: 'grid2', squareId: 9, email: BOB, uid: 's' },   // re-claimed by another phone
    { year: '2026', gridId: 'grid1', squareId: 5, email: BOB, uid: 's' }    // last year
  ];
  const [tab, ...rest] = deviceTabs(claims, '2027', GRID_IDS, grids, p.squares);
  assert.equal(rest.length, 0);
  assert.equal(tab.code, tabCode(BOB));
  assert.equal(tab.owed, 30);
  p.squares.grid1[5].paid = true;
  assert.equal(deviceTabs(claims, '2027', GRID_IDS, grids, p.squares)[0].owed, 20);
});

test('pay links carry the amount, and Venmo the code', () => {
  assert.equal(venmoPayLink('Pete-B', 40, 'SB-7K2QF'), 'https://venmo.com/Pete-B?txn=pay&amount=40.00&note=SB-7K2QF');
  assert.equal(paypalPayLink('PBailen', 17.5), 'https://paypal.me/PBailen/17.50USD');
});

// ---- The receiver, against a small stand-in for the database ----

function fakeDb(p, year = '2027') {
  const docs = new Map();
  const base = `artifacts/foth-superbowl-pool/public/data`;
  docs.set(`${base}/config/settings`, { activeYear: year });
  GRID_IDS.forEach(id => {
    docs.set(`${base}/years/${year}/grids/${id}`, { price: grids[id].price });
    Object.entries(p.squares[id]).forEach(([sq, data]) => docs.set(`${base}/years/${year}/grids/${id}/squares/${sq}`, { ...data }));
    Object.entries(p.contacts[id]).forEach(([sq, data]) => docs.set(`${base}/years/${year}/grids/${id}/contacts/${sq}`, { ...data }));
  });
  const snap = (path) => ({ id: path.split('/').pop(), exists: docs.has(path), data: () => docs.get(path) });
  const ref = (path) => ({ path, get: async () => snap(path) });
  const db = {
    docs,
    doc: ref,
    collection: (path) => ({ get: async () => ({ docs: [...docs.keys()].filter(k => k.startsWith(`${path}/`) && !k.slice(path.length + 1).includes('/')).map(snap) }) }),
    runTransaction: async (fn) => {
      const ops = [];
      const result = await fn({
        get: async (r) => snap(r.path),
        set: (r, data) => ops.push(() => docs.set(r.path, data)),
        update: (r, data) => ops.push(() => docs.set(r.path, { ...docs.get(r.path), ...data }))
      });
      ops.forEach(op => op());
      return result;
    }
  };
  return db;
}
const square = (db, gridId, id) => db.docs.get(`artifacts/foth-superbowl-pool/public/data/years/2027/grids/${gridId}/squares/${id}`);
const saved = (db, id) => db.docs.get(`${paymentsPath('2027')}/${id}`);

test('a Venmo payment with the code marks the squares paid, once', async () => {
  const db = fakeDb(pool());
  const payment = readPayment({ source: 'Venmo', name: 'Ann Lee', amount: '40.00', note: tabCode(ANN), txnId: '4709531487569949032' });
  assert.equal((await recordPayment(db, payment, 1)).status, 'matched');
  assert.deepEqual([square(db, 'grid1', 0), square(db, 'grid1', 1), square(db, 'grid2', 3)].map(s => [s.paid, s.paymentMethod]), [[true, 'Venmo'], [true, 'Venmo'], [true, 'Venmo']]);
  assert.equal(square(db, 'grid2', 9).paid, false);
  assert.equal(saved(db, 'venmo-4709531487569949032').settledBy, 'auto');
  // The same email read twice changes nothing.
  assert.deepEqual(await recordPayment(db, payment, 2), { status: 'matched', duplicate: true });
});

test('a payment without a code is saved for the commissioner and marks nothing', async () => {
  const db = fakeDb(pool());
  const result = await recordPayment(db, readPayment({ source: 'paypal', name: 'Ann Lee', amount: 40, note: '', txnId: '8AD99826VC4123613' }), 1);
  assert.equal(result.status, 'confirm');
  assert.equal(square(db, 'grid1', 0).paid, false);
  assert.equal(saved(db, 'paypal-8AD99826VC4123613').squares.length, 3);
});

test('unrelated money is not kept', async () => {
  const db = fakeDb(pool());
  assert.equal((await recordPayment(db, readPayment({ source: 'paypal', name: 'Wes Paul', amount: 508, txnId: '6BM68624NJ451624Y' }), 1)).status, 'ignored');
  assert.equal(saved(db, 'paypal-6BM68624NJ451624Y'), undefined);
});

test('what the watcher sends is checked', () => {
  assert.equal(typeof readPayment({ source: 'zelle', name: 'A', amount: 5, txnId: '123456' }), 'string');
  assert.equal(typeof readPayment({ source: 'venmo', name: 'A', amount: -5, txnId: '123456' }), 'string');
  assert.equal(typeof readPayment({ source: 'venmo', name: 'A', amount: 5, txnId: '../x' }), 'string');
  assert.equal(typeof readPayment({ source: 'venmo', name: '', amount: 5, txnId: '123456' }), 'string');
});

// ---- The Gmail watcher's reading of real email wording ----

const watcher = {};
vm.runInNewContext(`${readFileSync(new URL('../dev/gmail-watcher/Code.gs', import.meta.url), 'utf8')}\nthis.parse = parsePaymentEmail; this.reallyFrom = reallyFrom;`, watcher);
const plain = (v) => JSON.parse(JSON.stringify(v));

test('the watcher reads a Venmo "paid you" email', () => {
  const body = 'Katie Luther paid you $171.50 Katie Luther paid you $171.50\n\n| |\n|---|\n| Katie Luther paid you $ 171. 50 SB-7K2QF [See transaction](https://venmo.com/story/4709531488634416210?k=84f7) ## Money credited to your Venmo account. ## Transaction details### Date Oct 16, 2026### Transaction ID 4709531487569949032### Sent to @Somebody [ ](https://venmo.com/card/apply)';
  assert.deepEqual(plain(watcher.parse('Venmo <venmo@venmo.com>', 'Katie Luther paid you $171.50', body)),
    { source: 'venmo', name: 'Katie Luther', amount: 171.5, note: 'SB-7K2QF', code: 'SB-7K2QF', txnId: '4709531487569949032' });
  assert.equal(watcher.parse('Venmo <venmo@venmo.com>', 'You paid Katie Luther $20.00', body), null);
  assert.equal(watcher.parse('Venmo <venmo@venmo.com>', 'Big Co, LLC paid you $1,204.00', '').amount, 1204);
});

test('the watcher reads a PayPal "sent you" email, with or without a note', () => {
  const body = ' Dustin Demmin sent you $17.00 USD #### Peter, here are the details.\n\n| Dustin Demmin sent you $17.00 USD |\n\n| *Amount* |\n\n| $17.00 USD |\n\n| *Note from Dustin Demmin* |\n\n| Packers Pool - Dustin |\n\n| *Transaction date* |\n\n| August 14, 2026 |\n\n| *Transaction ID* |\n\n| 8AD99826VC4123613 |\n\n| [Go to PayPal](https://www.paypal.com/x/8AD99826VC4123613?a=b) |';
  assert.deepEqual(plain(watcher.parse('"service@paypal.com" <service@paypal.com>', 'Dustin Demmin sent you $17.00 USD', body)),
    { source: 'paypal', name: 'Dustin Demmin', amount: 17, note: 'Packers Pool - Dustin', code: '', txnId: '8AD99826VC4123613' });
  const noNote = body.replace('| *Note from Dustin Demmin* |\n\n| Packers Pool - Dustin |\n\n', '');
  assert.equal(watcher.parse('service@paypal.com', 'Dustin Demmin sent you $17.00 USD', noNote).note, '');
});

test('the watcher only trusts email Gmail confirms came from Venmo or PayPal', () => {
  assert.equal(watcher.reallyFrom('mx.google.com; dkim=pass header.i=@venmo.com header.s=x; spf=pass', 'venmo.com'), true);
  assert.equal(watcher.reallyFrom('mx.google.com; dkim=fail header.i=@venmo.com', 'venmo.com'), false);
  assert.equal(watcher.reallyFrom('mx.google.com; dkim=pass header.i=@evil.example', 'venmo.com'), false);
  assert.equal(watcher.reallyFrom('', 'paypal.com'), false);
});
