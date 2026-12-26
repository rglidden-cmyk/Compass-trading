// A SIMULATED result in the layout of QuantConnect's "Download Results": the best of 30 strategies with no skill, on a
// made-up market. Run directly, it writes examples/quantconnect-results.json, which the site's example button checks.
import { gauss, lcg } from '../../ui/verify-samples.js';

/** Seconds at the midnight, in New York, that ends the day; summer time roughly, as the reader must not care. */
const stamp = (t) => { const d = new Date(t), m = d.getUTCMonth(); return t / 1000 + 86400 + (m > 2 && m < 10 ? 4 : 5) * 3600; };

/** strat and bench are daily returns; `week` is 5 or 7 trading days. Also writes a value during each day, as LEAN does. */
export function leanJson(strat, bench, { start = Date.UTC(2019, 0, 2), week = 5, cash = 100000, shape = 'candle', wrap = (x) => x } = {}) {
  const eq = [], bm = [], dates = []; let v = cash, b = 250, t = start - 864e5;
  const put = (s, x) => { const y = Number(x.toFixed(4)); eq.push(shape === 'xy' ? { x: s, y } : shape === 'pair' ? [s, y] : [s, y, y, y, y]); };
  put(start / 1000 - 86400 + 5 * 3600, v); bm.push([start / 1000 - 86400 + 5 * 3600, b]);
  for (let i = 0; i < strat.length;) {
    t += 864e5; const w = new Date(t).getUTCDay(), shut = week === 5 && w % 6 === 0;
    if (!shut) { put(t / 1000 + 17 * 3600, v * (1 + strat[i] / 3)); v *= 1 + strat[i]; b *= 1 + bench[i]; dates.push(new Date(t).toISOString().slice(0, 10)); i++; }
    put(stamp(t), v); bm.push([stamp(t), Number(b.toFixed(4))]);
  }
  return { dates, json: wrap({
    note: 'SIMULATED by Compass. Not a real backtest.',
    charts: { 'Strategy Equity': { name: 'Strategy Equity', series: { Equity: { name: 'Equity', unit: '$', values: eq } } }, Benchmark: { name: 'Benchmark', series: { Benchmark: { name: 'Benchmark', values: bm } } } },
    statistics: { 'Start Equity': String(cash), 'End Equity': v.toFixed(2) },
  }) };
}
export const TRIES = 30;
export function example(n = 1260) {
  const run = (seed, mu, sd) => { const r = lcg(seed); return Array.from({ length: n }, () => mu + sd * gauss(r)); };
  const bench = run(77, 0.0004, 0.011), total = (x) => x.reduce((a, y) => a + y, 0);
  const best = Array.from({ length: TRIES }, (_, k) => run(900 + k, 0.0001, 0.009)).sort((a, b) => total(b) - total(a))[0];
  return leanJson(best, bench).json;
}
if (import.meta.url === `file://${process.argv[1]}`) {
  const { writeFileSync } = await import('node:fs');
  writeFileSync(new URL('../../examples/quantconnect-results.json', import.meta.url), `${JSON.stringify(example())}\n`);
}
