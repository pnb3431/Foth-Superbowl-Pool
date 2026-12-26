// Checks for the live leader, "Your squares" and Who Owes What. Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PERIODS, livePeriod, findLiveLeader, buildPeople, computeOwed, payHandle } from '../src/utils/pool.js';
import { findSuperBowlEvent, liveGameState } from '../src/utils/espn.js';

const DIGITS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
// Numbers in order, so square id = side digit * 10 + top digit.
const numbers = () => Object.fromEntries(PERIODS.map(p => [p, { top: [...DIGITS], side: [...DIGITS] }]));
const grid = (price, extra = {}) => ({ name: `$${price} grid`, price, revealed: true, numbers: numbers(), ...extra });
const blank = { top: '', side: '' };
const noScores = { q1: blank, q2: blank, q3: blank, final: blank };
const live = (period, top, side, state = 'in') => ({ state, period, top, side });

test('the period being played maps to a pool period, overtime to the Final', () => {
  assert.equal(livePeriod(live(1, 0, 0)), 'q1');
  assert.equal(livePeriod(live(3, 0, 0)), 'q3');
  assert.equal(livePeriod(live(4, 0, 0)), 'final');
  assert.equal(livePeriod(live(5, 0, 0)), 'final');
  assert.equal(livePeriod(live(2, 0, 0, 'pre')), null);
  assert.equal(livePeriod(live(4, 0, 0, 'post')), null);
  assert.equal(livePeriod(null), null);
});

test('the leader is the square matching the running score', () => {
  const squares = { 37: { name: 'Ann' } };
  assert.deepEqual(findLiveLeader(grid(10), noScores, squares, live(2, 17, 13)), { period: 'q2', squareId: 37, name: 'Ann' });
  assert.deepEqual(findLiveLeader(grid(10), noScores, {}, live(2, 17, 13)), { period: 'q2', squareId: 37, name: null });
});

test('no leader before reveal, outside the game, or once the period is recorded', () => {
  const squares = { 37: { name: 'Ann' } };
  assert.equal(findLiveLeader({ ...grid(10), revealed: false }, noScores, squares, live(2, 17, 13)), null);
  assert.equal(findLiveLeader(grid(10), noScores, squares, live(2, 17, 13, 'post')), null);
  assert.equal(findLiveLeader(grid(10), { ...noScores, q2: { top: 17, side: 13 } }, squares, live(2, 17, 13)), null);
});

test('ESPN live state reads the two teams by abbreviation', () => {
  const scoreboard = JSON.parse(readFileSync(new URL('./sb-lx-final.json', import.meta.url)));
  const found = findSuperBowlEvent(scoreboard);
  const [a, b] = found.comp.competitors.map(c => c.team.abbreviation);
  const state = liveGameState(found, a, b);
  assert.equal(state.state, 'post');
  assert.equal(state.top, Number(found.comp.competitors[0].score));
  assert.equal(state.side, Number(found.comp.competitors[1].score));
  assert.equal(liveGameState(found, 'XXX', b), null);
});

const grids = { grid1: grid(10), grid2: grid(20, { paidOut: { q1: true } }) };
const squaresByGrid = {
  grid1: { 0: { name: 'Ann Lee', paid: true, paymentMethod: 'Venmo' }, 37: { name: 'ann  lee', paid: false }, 5: { name: 'Bob Ray', paid: false } },
  grid2: { 0: { name: 'Bob Ray', paid: true, paymentMethod: 'Zelle' }, 37: { name: 'Cy Fox', paid: false } }
};
const contactsByGrid = {
  grid1: { 0: { email: 'ann@x.com' }, 37: { email: 'ann@x.com' }, 5: { email: 'bob@x.com' } },
  grid2: { 0: { email: 'bob@x.com' }, 37: { email: 'cy@x.com' } }
};
// Q1 0-0 lands on square 0, Q2 17-13 on square 37.
const scores = { ...noScores, q1: { top: 0, side: 0 }, q2: { top: 17, side: 13 } };
const ids = ['grid1', 'grid2'];

test('people are matched by name across grids, with winnings', () => {
  const people = buildPeople(ids, grids, scores, squaresByGrid);
  assert.deepEqual(Object.keys(people).sort(), ['ANN LEE', 'BOB RAY', 'CY FOX']);
  assert.deepEqual(people['ANN LEE'].squares, [{ gridId: 'grid1', squareId: 0 }, { gridId: 'grid1', squareId: 37 }]);
  // Grid 1 pot is 3 x $10: Q1 and Q2 each pay 20%.
  assert.equal(people['ANN LEE'].winnings, 12);
  // Grid 2 pot is 2 x $20: Bob won Q1, Cy won Q2.
  assert.equal(people['BOB RAY'].winnings, 8);
  assert.equal(people['CY FOX'].winnings, 8);
});

test('who owes what: unpaid squares, and winners not yet paid with how they paid', () => {
  const owed = computeOwed(ids, grids, scores, squaresByGrid, contactsByGrid);
  assert.deepEqual(owed.owedToYou.map(p => [p.name, p.amount, p.unpaidByGrid, p.emails]), [
    ['Ann Lee', 10, { grid1: 1 }, ['ann@x.com']],
    ['Bob Ray', 10, { grid1: 1 }, ['bob@x.com']],
    ['Cy Fox', 20, { grid2: 1 }, ['cy@x.com']]
  ]);
  assert.equal(owed.owedToYouTotal, 40);
  // Bob's Grid 2 Q1 win is already marked paid, so he isn't listed.
  assert.deepEqual(owed.youOwe.map(p => [p.name, p.amount, p.methods, p.wins]), [
    ['Ann Lee', 12, ['Venmo'], [{ gridId: 'grid1', period: 'q1', amount: 6 }, { gridId: 'grid1', period: 'q2', amount: 6 }]],
    ['Cy Fox', 8, [], [{ gridId: 'grid2', period: 'q2', amount: 8 }]]
  ]);
  assert.equal(owed.youOweTotal, 20);
});

test('pay links use the bare username however it was typed', () => {
  ['PBailen', '@PBailen', 'paypal.me/PBailen', 'https://paypal.me/PBailen/', 'https://www.paypal.com/paypalme/PBailen?country.x=US', ' venmo.com/u/PBailen '].forEach(typed => {
    assert.equal(payHandle(typed), 'PBailen', typed);
  });
  assert.equal(payHandle(''), '');
});
