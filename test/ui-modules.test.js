// Tests for the browser modules that don't need a DOM: indicators, the strategy catalog, equations and descriptive
// report statistics.
import test from 'node:test';
import assert from 'node:assert/strict';
import { STRATEGIES, engineOptions, statusOf, byId, MIN_PAPER_DAYS, PROMOTION } from '../ui/catalog.js';
import { PROMOTION_RULE } from '../promotion.js';
import { earlyBooks, lateBooks } from '../scripts/_books.mjs';
import { descriptive } from '../verify.js';

test('catalog: engine options match the books used by the paper record and the cross-market check', () => {
  const champ = { volTarget: 0.1, xsTilt: 0 };
  const books = { ...earlyBooks(champ, { aggressiveVolTarget: 0.5 }), ...lateBooks(champ, { withCarry: true }) };
  for (const [id, def] of Object.entries(books)) {
    if (def.kind !== 'trend') continue;
    assert.deepEqual(engineOptions(id, { aggressiveVolTarget: 0.5 }), JSON.parse(JSON.stringify(def.opt)), id);
    assert.ok(byId[id], `catalog has ${id}`);
  }
  assert.deepEqual(engineOptions('champion'), champ);
});

test('catalog: strategy descriptions are plain words, with no formulas (the site shows none)', () => {
  const MATH = /[√σΣμλρβ∑∫≈ₜ₀-₉²³⁻]|\b[a-z]_[a-z]|\b(sqrt|argmax|log)\(/;
  for (const s of STRATEGIES) {
    for (const k of ['short', 'description', 'signal', 'construction', 'risk', 'data']) {
      if (s[k]) assert.doesNotMatch(s[k], MATH, `${s.id}.${k}`);
    }
    for (const [, text] of s.history || []) assert.doesNotMatch(text, MATH, `${s.id} history`);
  }
});

test('catalog: the promotion rule shown on the site is the one in promotion.js', () => {
  for (const k of Object.keys(PROMOTION)) assert.equal(PROMOTION[k], PROMOTION_RULE[k], k);
});

test('catalog: status labels never claim more than the record shows', () => {
  const paper = { books: { champion: {} }, entries: [{ date: 'a', books: { champion: {} } }, { date: 'b', books: { champion: {} } }] };
  assert.equal(statusOf(byId.champion, { paper }).key, 'insufficient');
  assert.equal(statusOf(byId.kalman, { paper }).key, 'experimental');
  assert.equal(statusOf(byId['60-40'], { paper }).key, 'benchmark');
  assert.equal(statusOf(byId.kalman, {}).key, 'unavailable', 'no record is not the same as experimental');
  assert.equal(statusOf(byId['60-40'], {}).key, 'benchmark');
  const long = { books: { champion: {} }, entries: Array.from({ length: MIN_PAPER_DAYS + 1 }, () => ({ books: { champion: {} } })), verdicts: { champion: 'Verified' } };
  assert.equal(statusOf(byId.champion, { paper: long }).label, 'Verified');
  assert.ok(STRATEGIES.every((s) => s.description && s.short));
});

test('descriptive: total return, Sortino and profit factor', () => {
  const d = descriptive([0.1, -0.05, 0.02], 252);
  assert.ok(Math.abs(d.totalReturn - (1.1 * 0.95 * 1.02 - 1)) < 1e-12);
  assert.ok(Math.abs(d.profitFactor - 0.12 / 0.05) < 1e-12);
  assert.ok(d.sortino > 0);
  assert.equal(descriptive([0.01, 0.02], 252).profitFactor, null);
});
