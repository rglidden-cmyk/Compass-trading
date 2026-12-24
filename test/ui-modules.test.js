// Tests for the browser modules that don't need a DOM: indicators, the strategy catalog, equations and descriptive
// report statistics.
import test from 'node:test';
import assert from 'node:assert/strict';
import { STRATEGIES, engineOptions, describeSettings, stepsOf, statusOf, byId, MIN_PAPER_DAYS, PROMOTION } from '../ui/catalog.js';
import { whereItStands } from '../ui/standing.js';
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

// A version's settings on the site: exactly what its book sets beyond the champion, each of them said in words.
test('catalog: the settings shown for a version are the ones its book runs on, and every one is described', () => {
  const champ = { volTarget: 0.1, xsTilt: 0 };
  const books = { ...earlyBooks(champ, { aggressiveVolTarget: 0.5 }), ...lateBooks(champ, { withCarry: true }) };
  for (const s of STRATEGIES) {
    const def = books[s.id];
    if (s.role === 'benchmark') { assert.deepEqual(s.settings, def.weights, s.id); assert.equal(describeSettings(s), null); continue; }
    if (s.id === 'champion') { assert.ok(describeSettings(s).every((r) => !r.differs)); continue; }
    const own = Object.fromEntries(Object.entries(def.opt).filter(([k, v]) => champ[k] !== v));
    if (def.cash) own.cash = def.cash;
    if (def.needsCarry) Object.assign(own, { carry: true, carryShrink: 0.5 });
    assert.deepEqual(s.settings, own, `${s.id}: the catalog's settings`);
    // Taking any one setting away must change the words, or the page would keep quiet about it.
    const words = (settings) => describeSettings({ ...s, settings }).map((r) => r.value).join('|');
    for (const k of Object.keys(s.settings)) {
      if (k === 'carryShrink') continue; // says how much, for `carry`
      const { [k]: gone, ...rest } = s.settings;
      assert.notEqual(words(rest), words(s.settings), `${s.id}: ${k} is not described`);
    }
    for (const k of Object.keys(s.settings.model || {})) {
      const { [k]: gone, ...rest } = s.settings.model;
      assert.notEqual(words({ ...s.settings, model: rest }), words(s.settings), `${s.id}: model.${k} is not described`);
    }
    for (const r of describeSettings(s)) assert.doesNotMatch(`${r.label} ${r.value}`, /undefined|NaN|[{}[\]]|EWMAC|[a-z][A-Z]/, `${s.id}: ${r.label}`);
  }
});

// The plain-words steps can't leave out a change: each setting that differs belongs to a step, and that step must say so.
test('catalog: the four plain steps mark every step a version changes, and no other', () => {
  const step = { 'Trend rules used': 1, "Each rule's share": 1, 'Funds that pay less than T-bills': 2, 'Shares across funds': 2, 'Lean toward the strongest funds': 2, 'Buy-and-hold part': 2, 'Idle cash earns': 3, 'Target volatility, whole portfolio': 3, 'Volatility measured from': 2,
    'Most in one fund': 3, 'Most invested in total': 3, 'Whole portfolio rescaled to its target': 3, 'Extra cut when bad days get worse': 3, 'Size follows the market state': 2, 'Trades every': 4, 'Days it trades on': 4, 'Part of each change it trades': 4 };
  for (const s of STRATEGIES) {
    const steps = stepsOf(s);
    if (s.role === 'benchmark') { assert.equal(steps, null); continue; }
    const want = [...new Set(describeSettings(s).filter((r) => r.differs).map((r) => step[r.label]))].sort();
    assert.deepEqual(steps.flatMap((x, i) => (x.changed ? [i + 1] : [])), want, s.id);
    for (const x of steps) assert.doesNotMatch(x.text, /volatility|EWMA|Sharpe|covariance|basis points|undefined/i, `${s.id}: ${x.text}`);
  }
});

// Overview's opening lines follow the records: turn a result around and the words turn with it.
test('where it stands: every sentence is backed by the records, and says so when they are missing', () => {
  const day = (i) => ({ date: `d${i}`, books: { champion: { ret: 0 } } });
  const mk = ({ dd = 0.16, diff = 0.01, p = 0.48, days = 0, verdict, verdicts = ['Likely overfit', 'Likely overfit'] } = {}) => ({
    backcast: { span: '1996-01-26 → 2018-10-31', results: { portfolio: { sharpe: 0.6, cagr: 0.037, maxDD: dd }, '60/40': { sharpe: 0.6 - diff, cagr: 0.075, maxDD: 0.46 } }, leadVs6040: { diff, p } },
    crosscheck: { funds: 25, results: Object.fromEntries(verdicts.map((v, i) => [`v${i}`, { verdict: v }])) },
    paper: { started: '2026-12-03', books: { champion: {} }, entries: Array.from({ length: days + 1 }, (_, i) => day(i)), verdicts: verdict ? { champion: verdict } : {} },
  });
  const say = (r) => { const s = whereItStands(r); return [s.title, s.lead, ...s.points.map((x) => `${x.label}: ${x.head}. ${x.text}`)].join('\n'); };
  const now = say(mk());
  assert.match(now, /^Not proven yet\./); assert.match(now, /all 2 versions "Likely overfit"/);
  assert.match(now, /Held up: Smaller falls.*16%.*46%/); assert.match(now, /Did not: No clear edge.*luck could explain/); assert.match(now, /Still open.*0 of the 60 trading days/);
  assert.match(say(mk({ dd: 0.5 })), /Did not: No smaller falls/);
  assert.match(say(mk({ diff: 0.3, p: 0.01 })), /Held up: More return for its risk/);
  assert.match(say(mk({ diff: -0.3, p: 0.01 })), /Did not: No clear edge/);
  assert.match(say(mk({ verdicts: ['Likely overfit', 'Promising'] })), /called 1 of 2 versions/);
  // A verdict needs the days as well: one that turns up early is not repeated.
  assert.match(say(mk({ days: 10, verdict: 'Verified' })), /^Not proven yet\./);
  assert.match(say(mk({ days: 60, verdict: 'Verified' })), /^Verified on its live record\./);
  assert.match(say(mk({ days: 60, verdict: 'Likely overfit' })), /^It has not held up\.[^]*Judged/);
  assert.deepEqual(whereItStands({}).points, []); assert.match(say({}), /could not be loaded/);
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
