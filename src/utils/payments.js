// Automatic payment tracking, shared by the page, the payment receiver and the tests.
// Keep this file free of browser-only and server-only APIs.
import { personKey, cleanName } from './pool.js';

// Letters and digits that can't be mistaken for each other (no 0, 1, I or O).
const CODE_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
const CODE_LENGTH = 5;
export const CODE_PREFIX = 'SB';

export const cleanEmail = (email) => String(email || '').trim().toLowerCase();

/**
 * The pay code for an email address, like "SB-7K2QF". It is worked out from the
 * address itself, so the page and the server agree without storing anything.
 * The same email always gives the same code; the code can't be turned back into the email.
 */
export function tabCode(email) {
  const text = cleanEmail(email);
  if (!text) return null;
  // cyrb53: a small, well-spread string hash.
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const ch = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  let n = (h2 >>> 0) * 4096 + ((h1 >>> 0) % 4096);
  let code = '';
  for (let i = 0; i < CODE_LENGTH; i++) {
    code += CODE_ALPHABET[n % 32];
    n = Math.floor(n / 32);
  }
  return `${CODE_PREFIX}-${code}`;
}

/** The pay code inside a payment note ("sb 7k2qf", "SB-7K2QF thanks"), or null. */
export function findCode(text) {
  const m = String(text || '').toUpperCase().match(/(?:^|[^A-Z0-9])SB[\s-]?([2-9A-HJ-NP-Z]{5})(?![A-Z0-9])/);
  return m ? `${CODE_PREFIX}-${m[1]}` : null;
}

const cents = (amount) => Math.round((Number(amount) || 0) * 100);

/**
 * Everyone's tab: one per email address (a household sharing an email is one tab).
 * A square with no email on file gets a tab by name, with no code.
 * Returns [{ key, email, code, names, squares: [{ gridId, squareId, name, price, paid, claimedBy }] }]
 */
export function buildTabs(gridIds, grids, squaresByGrid, contactsByGrid) {
  const tabs = {};
  gridIds.forEach(gridId => {
    const price = Number(grids[gridId]?.price) || 0;
    Object.entries(squaresByGrid[gridId] || {}).forEach(([squareId, square]) => {
      if (!square?.name) return;
      const email = cleanEmail(contactsByGrid?.[gridId]?.[squareId]?.email);
      const key = email || `name:${personKey(square.name)}`;
      const tab = (tabs[key] ||= { key, email, code: tabCode(email), names: [], squares: [] });
      if (!tab.names.some(n => personKey(n) === personKey(square.name))) tab.names.push(cleanName(square.name));
      tab.squares.push({ gridId, squareId: Number(squareId), name: cleanName(square.name), price, paid: Boolean(square.paid), claimedBy: square.claimedBy || null });
    });
  });
  return Object.values(tabs);
}

// Every non-empty combination of a short list.
const combinations = (items) => {
  const out = [];
  for (let mask = 1; mask < (1 << items.length); mask++) out.push(items.filter((_, i) => mask & (1 << i)));
  return out.sort((a, b) => b.length - a.length);
};

/**
 * The whole-square amounts a tab could be paying, most complete first: everything
 * unpaid, whole grids, and what one phone or computer claimed (its pay screen shows
 * that total). Squares are never split.
 */
function payableSets(tab, gridIds) {
  const unpaid = tab.squares.filter(s => !s.paid);
  const devices = [...new Set(unpaid.map(s => s.claimedBy))];
  const groups = [unpaid, ...(devices.length > 1 ? devices.map(d => unpaid.filter(s => s.claimedBy === d)) : [])];
  const sets = [];
  const seen = new Set();
  groups.forEach(group => {
    const groupGrids = gridIds.filter(id => group.some(s => s.gridId === id));
    combinations(groupGrids).forEach(combo => {
      const squares = group.filter(s => combo.includes(s.gridId));
      const id = squares.map(s => `${s.gridId}/${s.squareId}`).sort().join(',');
      if (!squares.length || seen.has(id)) return;
      seen.add(id);
      sets.push({ squares, total: squares.reduce((sum, s) => sum + cents(s.price), 0) });
    });
  });
  return sets;
}

const tabLabel = (tab) => tab.names.join(' & ');
const owes = (tab) => tab.squares.filter(s => !s.paid).reduce((sum, s) => sum + s.price, 0);
const pick = (squares) => squares.map(s => ({ gridId: s.gridId, squareId: s.squareId }));

/**
 * What to do with one payment that came in.
 *   matched   - the code and the amount both fit: mark these squares paid.
 *   confirm   - no code, but the name and amount fit exactly one tab: ask the commissioner.
 *   unmatched - anything else. Never guessed at; `reason` says what was noticed.
 * Returns { status, reason, tabKey, tabName, squares: [{ gridId, squareId }], aboutPool }
 */
export function decidePayment(payment, tabs, gridIds) {
  const amount = cents(payment.amount);
  const code = findCode(payment.note) || findCode(payment.code);
  // `aboutPool`: worth showing the commissioner (it has a code, a known name, or an
  // amount somebody owes). Other money through the same accounts is left alone.
  const none = (reason, tab) => ({
    status: 'unmatched', reason, tabKey: tab?.key || null, tabName: tab ? tabLabel(tab) : null, squares: [],
    aboutPool: Boolean(code || tab) || tabs.some(t => payableSets(t, gridIds).some(s => s.total === amount))
  });
  if (amount <= 0) return none('No amount could be read.');
  if (code) {
    const withCode = tabs.filter(t => t.code === code);
    if (withCode.length > 1) return none(`Two people share the code ${code}.`);
    if (withCode.length === 1) {
      const tab = withCode[0];
      if (owes(tab) === 0) return none(`${tabLabel(tab)} (${code}) has nothing left to pay.`, tab);
      const set = payableSets(tab, gridIds).find(s => s.total === amount);
      if (set) return { status: 'matched', reason: `Code ${code}`, tabKey: tab.key, tabName: tabLabel(tab), squares: pick(set.squares) };
      return none(`The code is ${tabLabel(tab)}'s, but they owe $${owes(tab)}, not $${payment.amount}.`, tab);
    }
    // A code nobody has: fall through to the name.
  }

  const payer = personKey(payment.name);
  const named = payer ? tabs.filter(t => t.names.some(n => personKey(n) === payer)) : [];
  const fits = named
    .map(tab => ({ tab, set: payableSets(tab, gridIds).find(s => s.total === amount) }))
    .filter(f => f.set);
  if (fits.length === 1) {
    const { tab, set } = fits[0];
    return { status: 'confirm', reason: code ? `Code ${code} isn't anyone's, but the name and amount fit.` : 'No code, but the name and amount fit.', tabKey: tab.key, tabName: tabLabel(tab), squares: pick(set.squares) };
  }
  if (fits.length > 1) return none(`More than one ${cleanName(payment.name)} owes this amount.`);
  const owing = named.find(t => owes(t) > 0);
  if (owing) return none(`${tabLabel(owing)} owes $${owes(owing)}, not $${payment.amount}.`, owing);
  return none(code ? `Nobody has the code ${code}.` : 'No code, and no unpaid square under this name.');
}

/** True while at least one taken square is unpaid (otherwise stray payments aren't kept). */
export const anyoneOwes = (tabs) => tabs.some(t => owes(t) > 0);

/**
 * The pay screen for this phone or computer: the squares it claimed, grouped by the
 * email typed when claiming. `claims` is this device's own record
 * ([{ year, gridId, squareId, email, uid }]); a square that was removed or re-claimed
 * by someone else drops out.
 * Returns [{ email, code, squares: [{ gridId, squareId, name, price, paid }], owed, total }]
 */
export function deviceTabs(claims, year, gridIds, grids, squaresByGrid) {
  const tabs = {};
  (claims || []).forEach(claim => {
    if (claim.year !== year || !gridIds.includes(claim.gridId)) return;
    const square = squaresByGrid[claim.gridId]?.[claim.squareId];
    if (!square?.name || square.claimedBy !== claim.uid) return;
    const email = cleanEmail(claim.email);
    if (!email) return;
    const tab = (tabs[email] ||= { email, code: tabCode(email), squares: [], owed: 0, total: 0 });
    if (tab.squares.some(s => s.gridId === claim.gridId && s.squareId === Number(claim.squareId))) return;
    const price = Number(grids[claim.gridId]?.price) || 0;
    tab.squares.push({ gridId: claim.gridId, squareId: Number(claim.squareId), name: cleanName(square.name), price, paid: Boolean(square.paid) });
    tab.total += price;
    if (!square.paid) tab.owed += price;
  });
  return Object.values(tabs).map(tab => ({
    ...tab,
    squares: tab.squares.sort((a, b) => gridIds.indexOf(a.gridId) - gridIds.indexOf(b.gridId) || a.squareId - b.squareId)
  }));
}

/** Venmo and PayPal links with the amount (and, for Venmo, the code) already filled in. */
export const venmoPayLink = (handle, amount, code) =>
  `https://venmo.com/${encodeURIComponent(handle)}?txn=pay&amount=${encodeURIComponent(Number(amount).toFixed(2))}&note=${encodeURIComponent(code)}`;
export const paypalPayLink = (handle, amount) =>
  `https://paypal.me/${encodeURIComponent(handle)}/${encodeURIComponent(Number(amount).toFixed(2))}USD`;
