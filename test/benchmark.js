// Strategy benchmark: every strategy on up to 10 years of daily bars, with costs, the 70/30 honesty split,
// and buy-and-hold alongside. Real prices when ALPACA_KEY_ID / ALPACA_SECRET_KEY are set; otherwise demo data,
// which is a random walk with no trends to find, so demo results only show that the plumbing works.
// Usage: npm run bench [-- SYMBOL]      (default SPY)
import { getBars } from '../api/market.js';
import { hasAlpaca } from '../api/_lib.js';
import { STRATEGIES, backtest, splitTest } from '../strategies.js';

const sym = (process.argv[2] || 'SPY').toUpperCase();
const { bars, demo } = await getBars(sym, 'MAX');
const pct = (x) => (x == null ? '—' : `${x >= 0 ? '+' : '−'}${Math.abs(x).toFixed(1)}%`);
const rows = [];
for (const key of Object.keys(STRATEGIES).filter((k) => k !== 'custom')) {
  const r = backtest(bars, key, {}, { costBps: 5 });
  const s = splitTest(bars, r);
  rows.push({
    key, name: STRATEGIES[key].name.replace(/ \(.*\)$/, ''),
    total: r.metrics.totalPct, cagr: r.metrics.cagrPct, dd: r.metrics.maxDDPct, sharpe: r.metrics.sharpe, trades: r.metrics.trades,
    oos: s.outSample.strat?.totalPct, oosBH: s.outSample.bh?.totalPct, bhTotal: r.bhMetrics.totalPct, bhDD: r.bhMetrics.maxDDPct,
  });
}
const from = bars[0].t.slice(0, 10), to = bars.at(-1).t.slice(0, 10);
console.log(`\n${sym} daily, ${from} to ${to} (${bars.length} bars), 5 bps per side. Data: ${demo ? 'DEMO (simulated random walk: no real edge can show up here)' : 'Alpaca IEX (real prices)'}\n`);
console.log('Strategy'.padEnd(38), 'Total'.padStart(9), 'CAGR'.padStart(8), 'Worst drop'.padStart(11), 'Sharpe'.padStart(7), 'Trades'.padStart(7), 'Last 30% vs B&H'.padStart(18));
for (const r of rows.sort((a, b) => b.sharpe - a.sharpe)) {
  console.log(r.name.slice(0, 37).padEnd(38), pct(r.total).padStart(9), pct(r.cagr).padStart(8), `${r.dd.toFixed(1)}%`.padStart(11), r.sharpe.toFixed(2).padStart(7), String(r.trades).padStart(7), `${pct(r.oos)} / ${pct(r.oosBH)}`.padStart(18));
}
const bh = rows.find((r) => r.key === 'buyhold');
const comp = rows.find((r) => r.key === 'compass');
console.log(`\nCompass Composite vs buy-and-hold: total ${pct(comp.total)} vs ${pct(bh.total)}, worst drop ${comp.dd.toFixed(1)}% vs ${bh.dd.toFixed(1)}%, Sharpe ${comp.sharpe.toFixed(2)} vs ${bh.sharpe.toFixed(2)}.`);
console.log(hasAlpaca() ? 'Past results do not predict future results.' : 'Set ALPACA_KEY_ID and ALPACA_SECRET_KEY to run this on real prices.');
