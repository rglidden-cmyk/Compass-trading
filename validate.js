// Evidence report for returns produced anywhere (Python, QuantConnect, Backtrader, vectorbt, a spreadsheet).
// Quant coders keep their own backtester; Compass gives the second opinion: out-of-sample excess return with a
// bootstrap interval, Newey-West t, Probabilistic and Deflated Sharpe for the number of variants tried, White's
// Reality Check across the variants, calendar-year robustness, and the same evidence labels as Strategy Lab.
// Pure: no DOM, no network. Used by the EVID panel (in the worker) and by scripts/evidence.mjs.
import { riskReport, PERIODS, mean } from './risk.js';
import { neweyWestT, blockBootstrap, psr, deflatedSharpe, classifyEvidence, realityCheck } from './stats.js';
import { yearly } from './evaluate.js';

export const MAX_ROWS = 20000;
const BENCH_RE = /^(bench(mark)?|spy|market|index|bm)\b/i;

function normDate(s) {
  const t = String(s).trim().replace(/^"|"$/g, '');
  let m = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
  m = t.match(/^(\d{4})\/(\d{1,2})\/(\d{1,2})/);
  if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
  m = t.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/); // US month/day/year
  if (m) return `${m[3]}-${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}`;
  m = t.match(/^(\d{4})(\d{2})(\d{2})$/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  return null;
}

const median = (xs) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[s.length >> 1] : NaN; };

/** How a numeric column is written: daily returns as decimals, as percents, or an equity / price curve. */
export function columnKind(name, values) {
  if (/%|pct|percent/i.test(name)) return 'percent';
  const v = values.filter(Number.isFinite);
  if (v.length && v.every((x) => x > 0) && median(v) > 0.5) return 'equity';
  return 'returns';
}

function toReturns(kind, values) {
  if (kind === 'percent') return values.map((x) => x / 100);
  if (kind === 'equity') return values.slice(1).map((x, i) => (values[i] > 0 ? x / values[i] - 1 : NaN));
  return values;
}

/**
 * Parse CSV text: first column dates, a header row, then numeric columns. The strategy is the first numeric column
 * not named like a benchmark; a column named benchmark / spy / market / index is the benchmark; any other numeric
 * columns are variants you also tried (they feed the Reality Check and the trial count). Comma, semicolon or tab.
 */
export function parseReturnsCsv(text) {
  const lines = String(text || '').replace(/^﻿/, '').split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith('#'));
  if (lines.length < 3) throw new Error('Need a header row and at least two rows of data.');
  if (lines.length - 1 > MAX_ROWS) throw new Error(`Too many rows (${lines.length - 1}); the limit is ${MAX_ROWS}.`);
  const delim = [',', ';', '\t'].map((d) => [d, lines[0].split(d).length]).sort((a, b) => b[1] - a[1])[0][0];
  const header = lines[0].split(delim).map((h) => h.trim().replace(/^"|"$/g, ''));
  if (header.length < 2) throw new Error('Need at least two columns: date and strategy returns.');
  const rows = lines.slice(1).map((l) => l.split(delim));
  const dates = rows.map((r) => normDate(r[0]));
  const bad = dates.findIndex((d) => !d);
  if (bad >= 0) throw new Error(`Row ${bad + 2}: "${String(rows[bad][0]).slice(0, 30)}" is not a date (use YYYY-MM-DD).`);
  const cols = header.slice(1).map((name, j) => ({ name: name || `col${j + 2}`, raw: rows.map((r) => Number(String(r[j + 1] ?? '').trim().replace(/^"|"$/g, '').replace('%', ''))) }));
  const numeric = cols.filter((c) => c.raw.filter(Number.isFinite).length >= c.raw.length * 0.9);
  if (!numeric.length) throw new Error('No numeric column found after the date column.');
  const bench = numeric.find((c) => BENCH_RE.test(c.name)) || null;
  const others = numeric.filter((c) => c !== bench);
  if (!others.length) throw new Error('Only a benchmark column was found; add your strategy returns.');
  const conv = (c) => { const kind = columnKind(c.name, c.raw); return { name: c.name, kind, r: toReturns(kind, c.raw) }; };
  const strat = conv(others[0]);
  const variants = others.slice(1).map(conv);
  const b = bench ? conv(bench) : null;
  // Equity columns lose their first row; align everything to the shortest series from the end.
  const n = Math.min(strat.r.length, ...(b ? [b.r.length] : []), ...variants.map((v) => v.r.length));
  const tail = (x) => x.slice(x.length - n);
  return {
    dates: tail(dates), strategy: { ...strat, r: tail(strat.r) }, benchmark: b && { ...b, r: tail(b.r) },
    variants: variants.map((v) => ({ ...v, r: tail(v.r) })), delimiter: delim,
  };
}

/** Problems that make a report meaningless (errors) or that the user should know about (warnings). */
export function checkSeries(dates, r, bench) {
  const errors = [], warnings = [];
  for (let i = 1; i < dates.length; i++) {
    if (dates[i] <= dates[i - 1]) { errors.push(`Dates must increase with no duplicates (row with ${dates[i]}).`); break; }
  }
  const nonFinite = r.findIndex((x) => !Number.isFinite(x));
  if (nonFinite >= 0) errors.push(`Return on ${dates[nonFinite]} is missing or not a number.`);
  if (bench && bench.some((x) => !Number.isFinite(x))) errors.push('The benchmark column has missing or non-numeric values.');
  if (r.length < 60) errors.push(`Only ${r.length} returns; need at least 60 daily returns (a year or more is better).`);
  if (!errors.length) {
    const m = mean(r), s = Math.sqrt(mean(r.map((x) => (x - m) ** 2)));
    if (!(s > 0)) errors.push('Returns never change; nothing to test.');
    const days = (Date.parse(dates.at(-1)) - Date.parse(dates[0])) / 86400000 / Math.max(1, dates.length - 1);
    if (days > 3) errors.push(`Rows are about ${days.toFixed(0)} days apart. This report needs daily returns (one row per trading day).`);
    if (r.some((x) => Math.abs(x) > 0.5)) warnings.push('Some daily returns are above 50%. If your column is in percent, name it with "%" or "pct".');
    if (r.length < 252) warnings.push('Less than a year of data: every statistic here is very uncertain.');
    const zeros = r.filter((x) => x === 0).length / r.length;
    if (zeros > 0.5) warnings.push(`${Math.round(zeros * 100)}% of days have a return of exactly zero (mostly in cash?). Statistics use every day, including flat ones.`);
  }
  return { errors, warnings };
}

const curveOf = (r) => { const c = [10000]; for (const x of r) c.push(c.at(-1) * (1 + x)); return c; };

/**
 * opt: { trials (variants you tried in total, ≥ 1), holdoutStart (YYYY-MM-DD: the first day you did NOT tune on),
 *        seed }. Without a declared holdout, the last 30% is used and the verdict can't be "Robust", because we
 *        can't know whether you tuned on it.
 */
export function evidenceReport(parsed, opt = {}) {
  const { dates, strategy, benchmark, variants = [] } = parsed;
  const r = strategy.r;
  const rb = benchmark ? benchmark.r : r.map(() => 0);
  const { errors, warnings } = checkSeries(dates, r, benchmark?.r);
  if (errors.length) return { ok: false, errors, warnings };
  const trialsIn = Math.max(1, Math.floor(Number(opt.trials) || 1));
  const trials = Math.max(trialsIn, 1 + variants.length);
  if (trialsIn < 1 + variants.length) warnings.push(`You listed ${variants.length} variant column(s), so trials is at least ${1 + variants.length}.`);
  if (trialsIn === 1 && !variants.length) warnings.push('Trials is 1: the Deflated Sharpe assumes this was the only version you ever tried. If you tried others, enter how many.');
  if (!benchmark) warnings.push('No benchmark column, so excess return is measured against cash (0%). Add a "benchmark" column (e.g. SPY daily returns) for a fair comparison.');

  // Curves have one more point than returns; point i+1 is the value after dates[i].
  const curve = curveOf(r), bcurve = curveOf(rb);
  const cDates = [dates[0], ...dates];
  const n = r.length;
  let m; // first OOS return index
  const declared = Boolean(opt.holdoutStart && normDate(opt.holdoutStart));
  if (declared) {
    const h = normDate(opt.holdoutStart);
    m = dates.findIndex((d) => d >= h);
    if (m < 0) return { ok: false, errors: [`The holdout start ${h} is after your last date (${dates.at(-1)}).`], warnings };
    if (m < 20) warnings.push('Almost all of the data is in the holdout; the in-sample part is too short to compare.');
  } else {
    m = Math.floor(n * 0.7);
  }
  const a = 0, b = curve.length - 1, mc = m; // curve index of the value before the first OOS return is m
  const full = riskReport(curve, bcurve, a, b, [], n / PERIODS);
  const oos = riskReport(curve, bcurve, mc, b, [], (n - m) / PERIODS);
  const rO = r.slice(m), rbO = rb.slice(m);
  const active = rO.map((x, i) => x - rbO[i]);
  const excessAnnual = mean(active) * PERIODS;
  const ci = active.length >= 40 ? blockBootstrap([active], (x) => mean(x) * PERIODS, { seed: opt.seed ?? 11 }) : { lo: -Infinity, hi: Infinity, median: excessAnnual };
  const ds = deflatedSharpe(rO, trials);
  const years = yearly(cDates, curve, bcurve, 0).map((y) => ({ ...y }));
  const complete = years.filter((y) => y.complete);
  const robustShare = complete.length >= 3 ? complete.filter((y) => y.ret > y.bench).length / complete.length : null;
  const sh = (x) => { const mm = mean(x); const s = Math.sqrt(x.reduce((acc, v) => acc + (v - mm) ** 2, 0) / Math.max(1, x.length - 1)); return s > 0 ? (mm / s) * Math.sqrt(PERIODS) : 0; };
  let evidence = classifyEvidence({
    oosYears: oos.years, active: false, oosTrades: null, oosExcessAnnual: excessAnnual, oosMaxDD: oos.maxDD, oosBenchMaxDD: oos.benchMaxDD,
    oosSharpe: oos.sharpe, oosBenchSharpe: sh(rbO), excessCI: ci, dsr: ds.dsr, trials, robustShare,
  });
  // classifyEvidence words robustness as "stocks"; for a returns file it is calendar years.
  evidence = { ...evidence, why: evidence.why.map((w) => w.replace('Not yet tested across 10 stocks.', 'Fewer than 3 complete calendar years, so year-by-year robustness is unknown.')
    .replace(/Beat buy-and-hold on only (\d+) of 10 stocks\./, (_, k) => `Beat the benchmark in only ${k * 10}% of complete calendar years (need 70%).`)
    .replace(/beat buy-and-hold on (\d+) of 10 stocks\./, (_, k) => `beat the benchmark in ${k * 10}% of complete calendar years.`)) };
  if (!declared && evidence.key === 'robust') {
    evidence = { label: 'Promising', key: 'promising', why: [...evidence.why, 'No holdout date was declared, so we can\'t rule out that the last 30% was used for tuning. Enter the first date you did not tune on to allow a "Robust" verdict.'] };
  }
  let rc = null;
  if (variants.length) {
    const ex = [r, ...variants.map((v) => v.r)].map((x) => x.slice(m).map((v, i) => v - rbO[i]));
    rc = realityCheck(ex, { seed: opt.seed ?? 13 });
    if (rc) rc.names = [strategy.name, ...variants.map((v) => v.name)];
  }
  return {
    ok: true, warnings, evidence,
    meta: {
      from: dates[0], to: dates.at(-1), returns: n, holdoutStart: dates[m], holdoutDeclared: declared, oosReturns: n - m,
      strategy: strategy.name, strategyKind: strategy.kind, benchmark: benchmark?.name ?? null, variants: variants.map((v) => v.name), trials,
    },
    full, oos, years, robustShare,
    stats: { excessAnnual, excessCI: ci, neweyWest: neweyWestT(active), psr: psr(rO), dsr: ds.dsr, srStarAnnual: ds.srStarAnnual, trials },
    realityCheck: rc,
    curve: { dates: cDates, strategy: curve, benchmark: bcurve },
  };
}

/** Plain-text report for the command line. */
export function formatReport(rep) {
  if (!rep.ok) return ['Could not build a report:', ...rep.errors.map((e) => `  - ${e}`), ...rep.warnings.map((w) => `  ! ${w}`)].join('\n');
  const p = (x, d = 1) => (Number.isFinite(x) ? `${(x * 100).toFixed(d)}%` : '—');
  const s = rep.stats, mt = rep.meta;
  const lines = [
    `COMPASS EVIDENCE REPORT  ${mt.strategy}${mt.benchmark ? ` vs ${mt.benchmark}` : ' vs cash'}  ${mt.from} → ${mt.to} (${mt.returns} daily returns)`,
    '',
    `Verdict: ${rep.evidence.label.toUpperCase()}`,
    ...rep.evidence.why.map((w) => `  - ${w}`),
    '',
    `Out of sample: from ${mt.holdoutStart} (${mt.oosReturns} days, ${mt.holdoutDeclared ? 'declared holdout' : 'last 30%, not declared'})`,
    `  Excess return / yr     ${p(s.excessAnnual)}   95% interval ${p(s.excessCI.lo)} to ${p(s.excessCI.hi)}`,
    `  Newey-West t           ${Number.isFinite(s.neweyWest.t) ? s.neweyWest.t.toFixed(2) : '—'}`,
    `  Prob. Sharpe > 0       ${p(s.psr, 0)}`,
    `  Deflated Sharpe        ${p(s.dsr, 0)} after ${s.trials} trial(s)`,
    `  Sharpe (strategy/bm)   ${rep.oos.sharpe.toFixed(2)}`,
    `  Max drawdown (str/bm)  ${p(-rep.oos.maxDD, 0)} / ${p(-rep.oos.benchMaxDD, 0)}`,
    '',
    `Full period: Sharpe ${rep.full.sharpe.toFixed(2)}, volatility ${p(rep.full.vol, 0)}, max drawdown ${p(-rep.full.maxDD, 0)}, 1-day VaR95 ${p(rep.full.var95, 2)}`,
    rep.robustShare == null ? 'Calendar years: fewer than 3 complete years.' : `Calendar years beating the benchmark: ${Math.round(rep.robustShare * 100)}% of complete years.`,
  ];
  if (rep.realityCheck) lines.push(`White's Reality Check over ${rep.realityCheck.K} variants: best is "${rep.realityCheck.names[rep.realityCheck.best]}", p = ${rep.realityCheck.p.toFixed(3)}${rep.realityCheck.p < 0.05 ? ' (unlikely to be luck from trying them all)' : ' (could be luck from trying them all)'}`);
  if (rep.warnings.length) lines.push('', 'Warnings:', ...rep.warnings.map((w) => `  ! ${w}`));
  lines.push('', 'Historical analysis of the returns you supplied. Not a forecast and not investment advice.');
  return lines.join('\n');
}
