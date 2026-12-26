// Takes one payment the Gmail watcher read from a Venmo or PayPal email, decides
// whose it is, and marks squares paid when the code and amount both fit.
// `db` is the firebase-admin database (the tests pass a small stand-in).
import { DEFAULT_GRIDS, cleanName } from '../utils/pool.js';
import { buildTabs, decidePayment, anyoneOwes } from '../utils/payments.js';

const ROOT = 'artifacts/foth-superbowl-pool';
const DATA = `${ROOT}/public/data`;
// Payments are kept outside the public data: only the commissioner can read them.
export const paymentsPath = (year) => `${ROOT}/private/data/years/${year}/payments`;

const GRID_IDS = Object.keys(DEFAULT_GRIDS);
const METHODS = { venmo: 'Venmo', paypal: 'PayPal' };

const toMap = (snapshot) => Object.fromEntries(snapshot.docs.map(d => [d.id, d.data()]));

/** Checks what the watcher sent. Returns a clean payment, or a string saying what's wrong. */
export function readPayment(body) {
  const source = String(body?.source || '').toLowerCase();
  if (!METHODS[source]) return 'Unknown source.';
  const txnId = String(body?.txnId || '').trim();
  if (!/^[A-Za-z0-9]{6,40}$/.test(txnId)) return 'Missing transaction ID.';
  const amount = Number(body?.amount);
  if (!Number.isFinite(amount) || amount <= 0 || amount > 100000) return 'Bad amount.';
  const name = cleanName(String(body?.name || '')).slice(0, 100);
  if (!name) return 'Missing name.';
  return {
    source, txnId, amount, name,
    note: String(body?.note || '').trim().slice(0, 300),
    code: String(body?.code || '').trim().slice(0, 20)
  };
}

export async function recordPayment(db, payment, now = Date.now()) {
  const year = (await db.doc(`${DATA}/config/settings`).get()).data()?.activeYear;
  if (!year) return { status: 'ignored', reason: 'No pool is open.' };

  const payRef = db.doc(`${paymentsPath(year)}/${payment.source}-${payment.txnId}`);
  // Each transaction is used once, however many times its email is read.
  const before = await payRef.get();
  if (before.exists) return { status: before.data().status, duplicate: true };

  const yearPath = `${DATA}/years/${year}`;
  const savedGrids = toMap(await db.collection(`${yearPath}/grids`).get());
  const grids = Object.fromEntries(GRID_IDS.map(id => [id, { ...DEFAULT_GRIDS[id], ...savedGrids[id] }]));
  const squaresByGrid = {};
  const contactsByGrid = {};
  await Promise.all(GRID_IDS.map(async id => {
    squaresByGrid[id] = toMap(await db.collection(`${yearPath}/grids/${id}/squares`).get());
    contactsByGrid[id] = toMap(await db.collection(`${yearPath}/grids/${id}/contacts`).get());
  }));

  const tabs = buildTabs(GRID_IDS, grids, squaresByGrid, contactsByGrid);
  let decision = decidePayment(payment, tabs, GRID_IDS);
  // Money for something else comes through the same accounts: it isn't kept at all.
  if (decision.status === 'unmatched' && (!anyoneOwes(tabs) || !decision.aboutPool)) {
    return { status: 'ignored', reason: decision.reason };
  }

  const method = METHODS[payment.source];
  return db.runTransaction(async (tx) => {
    const again = await tx.get(payRef);
    if (again.exists) return { status: again.data().status, duplicate: true };

    const squareRefs = decision.squares.map(s => db.doc(`${yearPath}/grids/${s.gridId}/squares/${s.squareId}`));
    if (decision.status === 'matched') {
      // The squares may have changed since they were read.
      const current = await Promise.all(squareRefs.map(ref => tx.get(ref)));
      if (current.some(snap => !snap.exists || snap.data().paid)) {
        decision = { ...decision, status: 'unmatched', reason: 'Those squares changed while the payment was being matched.', squares: [] };
      } else {
        squareRefs.forEach(ref => tx.update(ref, { paid: true, paymentMethod: method }));
      }
    }
    tx.set(payRef, {
      source: payment.source, method, txnId: payment.txnId, name: payment.name, amount: payment.amount, note: payment.note,
      status: decision.status, reason: decision.reason, tabName: decision.tabName, squares: decision.squares,
      receivedAt: now, ...(decision.status === 'matched' ? { settledAt: now, settledBy: 'auto' } : {})
    });
    return { status: decision.status, reason: decision.reason };
  });
}
