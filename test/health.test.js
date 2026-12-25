// Forward health checks (health.js). Made-up records with hand-set bands check the logic; the last test checks that
// the declared bands are the ones experiment A-003 measured. Nothing here is evidence about markets.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { healthCheck, HEALTH_RULE } from '../health.js';
import { lcg, gauss } from './helpers/synthetic.js';

const RULE = { ...HEALTH_RULE, volBand: [0.04, 0.09], ddUsual: 0.06, ddWorst: 0.15 };
/** A record whose champion books the given daily returns (and weights), starting from a start day. */
function record(rets, weights = { A: 0.2, B: 0.25 }) {
  let eq = 1;
  const entries = [{ date: 'd0', books: { champion: { ret: 0, equity: 1, weights } } }];
  rets.forEach((r, i) => { eq *= 1 + r; entries.push({ date: `d${i + 1}`, books: { champion: { ret: r, equity: eq, weights } } }); });
  return { entries };
}
const by = (h, id) => h.checks.find((c) => c.id === id);
const noise = (n, sd, seed = 5) => { const r = lcg(seed); return Array.from({ length: n }, () => sd * gauss(r)); };

test('an empty or one-day record waits, without inventing a verdict', () => {
  assert.equal(by(healthCheck(null, { rule: RULE }), 'limits').status, 'No days yet');
  const h = healthCheck(record([]), { rule: RULE });
  assert.equal(h.days, 0);
  assert.equal(by(h, 'limits').status, 'Yes');
  assert.equal(by(h, 'risk').status, 'Not enough days yet');
  assert.equal(by(h, 'fall').status, 'Not enough days yet');
});

test('limits: a fund above its cap, or more than 100% invested, is flagged with the first day', () => {
  assert.equal(by(healthCheck(record([0.001]), { rule: RULE }), 'limits').tone, 'pos');
  const capped = record([0.001], { A: 0.25, B: 0.25, C: 0.25, D: 0.2499 }); // rounding to 4 decimals is allowed for
  assert.equal(by(healthCheck(capped, { rule: RULE }), 'limits').status, 'Yes');
  const bad = record([0.001, 0.002]); bad.entries[2].books.champion.weights = { A: 0.3 };
  const c = by(healthCheck(bad, { rule: RULE }), 'limits');
  assert.equal(c.status, 'Over a limit'); assert.match(c.text, /d2/);
  const gross = record([0.001]); gross.entries[1].books.champion.weights = { A: 0.25, B: 0.25, C: 0.25, D: 0.25, E: 0.1 };
  assert.equal(by(healthCheck(gross, { rule: RULE }), 'limits').status, 'Over a limit');
});

test('swings: measured over the last 63 days, against the training band', () => {
  const daily = (annual) => annual / Math.sqrt(252);
  assert.equal(by(healthCheck(record(noise(62, daily(0.06))), { rule: RULE }), 'risk').status, 'Not enough days yet');
  assert.equal(by(healthCheck(record(noise(100, daily(0.06))), { rule: RULE }), 'risk').status, 'Within its usual range');
  assert.equal(by(healthCheck(record(noise(100, daily(0.02))), { rule: RULE }), 'risk').status, 'Calmer than usual');
  assert.equal(by(healthCheck(record(noise(100, daily(0.2))), { rule: RULE }), 'risk').status, 'Livelier than usual');
  // Only the last 63 days count: a wild start followed by 63 calm days reads as calm.
  assert.equal(by(healthCheck(record([...noise(80, daily(0.3)), ...noise(63, daily(0.02), 9)]), { rule: RULE }), 'risk').status, 'Calmer than usual');
});

test('fall from its high: against the usual and the worst training-year falls, within the last 252 days', () => {
  const fall = (rets) => by(healthCheck(record(rets), { rule: RULE }), 'fall');
  assert.equal(fall([0.01, 0.01]).status, 'Within its usual range');
  assert.equal(fall([0.01, 0.01]).value, 0);
  assert.equal(fall([0.1, -0.05]).status, 'Within its usual range');
  assert.equal(fall([0.1, -0.1]).status, 'Deeper than usual');
  assert.equal(fall([0.1, -0.2]).status, 'Deeper than any training year');
  // A high from more than 252 booked days ago no longer counts.
  const old = [0.3, ...Array(300).fill(-0.0003)];
  assert.ok(fall(old).value < 0.08 && fall(old).value > 0.07, String(fall(old).value));
});

test('a challenger that joined later is measured from its own first day', () => {
  const r = record([0.01, 0.01, 0.01]);
  r.entries[2].books.late = { ret: 0, equity: 1, weights: {} };
  r.entries[3].books.late = { ret: -0.05, equity: 0.95, weights: {} };
  const h = healthCheck(r, { rule: RULE, book: 'late' });
  assert.equal(h.days, 1);
  assert.ok(Math.abs(by(h, 'fall').value - 0.05) < 1e-12);
});

test('the declared bands are the ones experiment A-003 measured on the frozen champion', () => {
  const run = JSON.parse(readFileSync(new URL('../research/shortcuts.json', import.meta.url), 'utf8'));
  assert.equal(run.experiment, 'A-003');
  assert.deepEqual([...HEALTH_RULE.volBand], [run.health.vol63.p5, run.health.vol63.p95]);
  assert.equal(HEALTH_RULE.ddUsual, run.health.dd252.p95);
  assert.equal(HEALTH_RULE.ddWorst, run.health.worstDD);
  assert.equal(HEALTH_RULE.declared, '2026-12-09');
  assert.ok(HEALTH_RULE.volBand[0] < HEALTH_RULE.volBand[1] && HEALTH_RULE.ddUsual < HEALTH_RULE.ddWorst);
});

test('an entry covering several days counts for the fall, not for the swings', () => {
  const calm = noise(63, 0.06 / Math.sqrt(252)), rec = record([-0.1, ...calm]); rec.entries[1].days = 15;
  const h = healthCheck(rec, { rule: { ...RULE, volWindow: 64 } });
  assert.equal(h.days, 63);
  assert.equal(by(h, 'risk').status, 'Not enough days yet');
  const only = record([-0.1]); only.entries[1].days = 15;
  assert.equal(healthCheck(only, { rule: RULE }).days, 0);
  assert.equal(by(healthCheck(only, { rule: RULE }), 'fall').status, 'Deeper than usual');
});
