import test from 'node:test';
import assert from 'node:assert/strict';
import { holm, pairedSharpeTest, runLeague, formatLeague, RIVALS } from '../league.js';

function walk(n, seed, drift = 0.0003) {
  let a = seed, px = 100; const bars = [];
  const r = () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 4294967296; };
  for (let i = 0; i < n; i++) {
    const z = Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
    const o = px; px *= Math.exp(drift + 0.012 * z);
    const t = new Date(Date.UTC(2015, 0, 1) + i * 86400000).toISOString();
    bars.push({ t, o, h: Math.max(o, px) * 1.003, l: Math.min(o, px) * 0.997, c: px, v: 1e6 });
  }
  return bars;
}

test('holm: monotone, capped at 1, and never below the raw p-value', () => {
  const adj = holm([0.01, 0.04, 0.03, 0.5]);
  assert.deepEqual(adj.map((x) => +x.toFixed(2)), [0.04, 0.09, 0.09, 0.5]);
  assert.ok(holm([0.9, 0.9]).every((x) => x <= 1));
});

test('pairedSharpeTest: detects a real edge and not a fake one', () => {
  const n = 1000; let a = 3; const r = () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 4294967296 - 0.5; };
  const base = Array.from({ length: n }, () => r() * 0.02);
  const better = base.map((x) => x + 0.002);
  assert.ok(pairedSharpeTest([{ a: better, b: base }], { B: 200 }).p < 0.05);
  assert.ok(pairedSharpeTest([{ a: base, b: base }], { B: 200 }).p > 0.4);
});

test('runLeague: compares the challenger with all 10 rivals on held-out data only', () => {
  const data = [1, 2, 3].map((k) => ({ symbol: `S${k}`, bars: walk(1400, k * 77) }));
  const L = runLeague(data, { B: 60 });
  assert.equal(L.ok, true);
  assert.equal(L.rows.length, RIVALS.length);
  assert.equal(L.symbols.length, 3);
  for (const r of L.rows) { assert.ok(r.pHolm >= r.p - 1e-12); assert.ok(['beaten', 'ahead (not significant)', 'behind'].includes(r.verdict)); }
  assert.ok(L.beaten <= L.ahead);
  const txt = formatLeague(L, { demo: true });
  assert.match(txt, /DEMO/);
  assert.match(txt, /Beats \d+ of 10/);
  assert.equal(runLeague([{ symbol: 'X', bars: walk(300, 1) }]).ok, false);
});
