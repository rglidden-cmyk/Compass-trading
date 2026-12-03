#!/usr/bin/env node
// Compass research report: one dated, reproducible scoreboard on the fixed universe (research/universe.json).
//   npm run research                 -> v3, v3.1 (trained config if present), both Super Ensembles and buy-and-hold
// Writes research/<date>.md and research/<date>.json (no price data). Holdout = last 30% of each symbol.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, fetchUniverse, loadJson, STAMP } from './_data.mjs';
import { backtest } from '../strategies.js';
import { runLeague, formatLeague } from '../league.js';
import { deflatedSharpe, realityCheck } from '../stats.js';

const HOLD = 0.3;
const universe = loadJson('research/universe.json', { asOf: 'default', symbols: ['SPY', 'QQQ', 'IWM', 'TLT', 'GLD'] });
const trials = loadJson('research/trials.json', { families: { quantEnsemble: 1 } });
const best = loadJson('research/best-config.json', null);
const total = Object.values(trials.families).reduce((a, b) => a + b, 0);
const STRATS = [['buyhold', {}], ['superEnsemble', {}], ['superAdaptive', {}], ['quantEnsemble', {}], ['quantEnsemble31', best?.params || {}]];

const { demo, data } = await fetchUniverse(universe.symbols);
const rows = [], excess = new Map();
for (const { symbol, bars } of data) {
  if (bars.length < 600) continue;
  const runs = STRATS.map(([k, p]) => [k, backtest(bars, k, p, { costBps: 5 })]);
  const from = Math.max(...runs.map(([, r]) => r.start));
  const cut = from + Math.floor((bars.length - 1 - from) * (1 - HOLD));
  const rets = (c) => { const o = []; for (let i = cut + 1; i < c.length; i++) o.push(c[i] / c[i - 1] - 1); return o; };
  const bh = rets(runs[0][1].curve);
  for (const [k, r] of runs) {
    const x = rets(r.curve);
    const m = x.reduce((a, b) => a + b, 0) / x.length;
    const sd = Math.sqrt(x.reduce((a, b) => a + (b - m) ** 2, 0) / (x.length - 1));
    let eq = 1, pk = 1, dd = 0; for (const v of x) { eq *= 1 + v; pk = Math.max(pk, eq); dd = Math.max(dd, 1 - eq / pk); }
    rows.push({ symbol, strategy: k, sharpe: sd > 0 ? (m / sd) * Math.sqrt(252) : 0, cagr: eq ** (252 / x.length) - 1, maxDD: dd, dsr: deflatedSharpe(x, total).dsr, turnover: r.metrics.turnoverPerYear ?? null });
    if (k !== 'buyhold') { if (!excess.has(k)) excess.set(k, []); excess.get(k).push(...x.map((v, i) => v - bh[i])); }
  }
}
const league = runLeague(data, { challenger: 'quantEnsemble31', params: best?.params });
const keys = [...excess.keys()], len = Math.min(...keys.map((k) => excess.get(k).length));
const rc = keys.length ? realityCheck(keys.map((k) => excess.get(k).slice(0, len))) : null;
const date = new Date().toISOString().slice(0, 10);
const avg = (k, f) => { const rs = rows.filter((r) => r.strategy === k && Number.isFinite(r[f])); return rs.length ? rs.reduce((a, r) => a + r[f], 0) / rs.length : NaN; };
const pct = (x) => `${(x * 100).toFixed(1)}%`;
const md = [
  `# Compass research report ${date}`, '', `**${STAMP(demo)}**. Universe fixed ${universe.asOf}; ${data.length} symbols; holdout = last ${HOLD * 100}% of each; costs 5 bps per side; trials so far: ${total}.`,
  best ? `Quant v3.1 uses the trained configuration from ${best.date}: \`${JSON.stringify(best.params)}\`.` : 'Quant v3.1 uses its default parameters (no trained configuration yet).', '',
  '## Mean holdout results', '| Strategy | Sharpe | CAGR | Max DD | Deflated Sharpe | Turnover/yr |', '|---|---|---|---|---|---|',
  ...STRATS.map(([k]) => `| ${k} | ${avg(k, 'sharpe').toFixed(2)} | ${pct(avg(k, 'cagr'))} | ${pct(avg(k, 'maxDD'))} | ${pct(avg(k, 'dsr'))} | ${Number.isFinite(avg(k, 'turnover')) ? avg(k, 'turnover').toFixed(1) : '—'} |`), '',
  "## Quant League (Quant v3.1 vs 10 published playbooks)", '```', formatLeague(league, { demo }), '```', '',
  `## White's Reality Check (best of ${keys.length} strategies vs buy-and-hold): p = ${rc ? rc.p.toFixed(3) : 'n/a'}`, '',
  'Survivorship note: the universe is ETFs chosen today. Past results do not predict future results. Paper trading only.', '',
].join('\n');
const tag = demo ? '-SIMULATED' : '';
writeFileSync(join(ROOT, `research/${date}${tag}.md`), md);
writeFileSync(join(ROOT, `research/${date}${tag}.json`), JSON.stringify({ date, stamp: STAMP(demo), trials: total, rows, league: { headline: league.headline, beaten: league.beaten, ahead: league.ahead, me: league.me, rows: league.rows }, realityCheck: rc && { p: rc.p } }, null, 2));
console.log(md);
