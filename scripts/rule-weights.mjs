#!/usr/bin/env node
// Experiment A-005 (docs/research/EXPERIMENTS.md): rule weights. Inside each fund the champion blends its ten rules
// with weights fitted every month on the past year of each rule's returns. Does giving every rule the same share,
// with nothing fitted, do at least as well?
// TRAINING-ERA data only (Tiingo, to 2023-12-31), so the holdout years stay unseen. One candidate, fixed in the
// pre-registration: weights 'equal'. Everything else is the champion's frozen settings.
//   npm run rule-weights                -> prints the table and the pre-registered decision
//   npm run rule-weights -- --write     -> also saves the summary to research/rule-weights.json (numbers only)
//   npm run rule-weights -- --dry-run   -> the same code on simulated prices, to check it runs (never written)
// Every variant runs on all 21 rebalance calendars (phases 0..20), as in A-003 and A-004, so calendar luck averages out.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, fetchTiingo, hasTiingo, loadJson } from './_data.mjs';
import { trendPortfolio, summarize } from '../portfolio-trend.js';
import { quantModel31 } from '../quant31.js';

const TO = '2023-12-31', CALENDARS = 21, CANDIDATE = { weights: 'equal' };
const DRY = process.argv.includes('--dry-run'), WRITE = process.argv.includes('--write') && !DRY;
const judged = loadJson('research/holdouts.json', { runs: [] }).runs.find((r) => r.type === 'portfolio' && !r.forced);
if (!judged) { console.error('No frozen champion yet: run `npm run portfolio` first.'); process.exit(2); }
const champ = { volTarget: judged.volTarget, xsTilt: judged.xsTilt ?? 0 };
const day = (t) => String(t).slice(0, 10);

let series;
if (DRY) {
  const { trending } = await import('../test/helpers/synthetic.js');
  series = Object.fromEntries(Array.from({ length: 8 }, (_, k) => [`S${k}`, trending(2600, { seed: 70 + k, period: 300 + 50 * k, amp: 0.3 })]));
} else {
  if (!hasTiingo()) { console.error('Add a free TIINGO_API_KEY to .env (https://www.tiingo.com) to run this.'); process.exit(2); }
  const uni = loadJson('research/universe.json', null);
  const { data } = await fetchTiingo(uni.symbols, { log: (m) => console.error(m) });
  const cut = (bars) => bars.filter((b) => day(b.t) <= TO);
  series = Object.fromEntries(data.map((d) => [d.symbol, cut(d.bars)]).filter(([, b]) => b.length > 900));
  // All or nothing: a run on part of the universe would not be comparable with A-001 to A-004. Retry later instead.
  if (Object.keys(series).length < uni.symbols.length) { console.error(`Only ${Object.keys(series).length} of ${uni.symbols.length} funds loaded; not running on partial data.`); process.exit(2); }
}

// The variants, fixed in the pre-registration. "As tested" is how every backtest and the paper record keep books;
// "real execution" is A-003's: holdings drift with prices and each decision trades at the next day's close.
const REAL = { drift: true, lag: 1, costBps: 20 };
const VARIANTS = [
  { id: 'champion', label: 'Champion as tested, 5 bps', opt: {} },
  { id: 'equal', label: 'Equal rule weights as tested, 5 bps (the candidate)', opt: { model: CANDIDATE }, vs: 'champion' },
  { id: 'champion-real-20', label: 'Champion, real execution, 20 bps', opt: { ...REAL } },
  { id: 'equal-real-20', label: 'Equal rule weights, real execution, 20 bps', opt: { ...REAL, model: CANDIDATE }, vs: 'champion-real-20' },
];

const runs = VARIANTS.map((v) => ({ ...v, cals: Array.from({ length: CALENDARS }, (_, phase) => trendPortfolio(series, { ...champ, ...v.opt, phase })) }));
const all = runs.flatMap((v) => v.cals);
const from = Math.max(...all.map((r) => r.start)), dates = all[0].dates;
const rets = (curve) => { const r = []; for (let t = from + 1; t < curve.length; t++) r.push(curve[t] / curve[t - 1] - 1); return r; };
const mean = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;
const stat = (xs) => ({ cal0: xs[0], mean: mean(xs), min: Math.min(...xs), max: Math.max(...xs) });
for (const v of runs) {
  v.m = v.cals.map((r) => ({ ...summarize(rets(r.curve)), turnover: r.turnoverPerYear }));
  for (const k of ['sharpe', 'cagr', 'vol', 'maxDD', 'turnover']) v[k] = stat(v.m.map((x) => x[k]));
}
const by = Object.fromEntries(runs.map((v) => [v.id, v]));
for (const v of runs) if (v.vs) {
  const b = by[v.vs];
  v.diff = stat(v.m.map((x, j) => x.sharpe - b.m[j].sharpe));
  v.ddDiff = stat(v.m.map((x, j) => x.maxDD - b.m[j].maxDD));
  v.turnChange = v.turnover.mean / b.turnover.mean - 1;
}

// Diagnostics (not tries): the rule weights inside each fund, at every monthly refit from the first measured day.
// Each fund's model is the one the portfolio uses (asset volatility target 0.2), run on that fund's own bars.
const startDay = day(dates[from]);
const REV = 'Reversal 5';
function weightStats(opt) {
  const acc = { refits: 0, used: 0, off: 0, top: 0, moved: 0, movedN: 0, fdm: 0, rev: 0, revOn: 0, equalOk: true };
  for (const bars of Object.values(series)) {
    const m = quantModel31(bars, { volTarget: 0.2, ...opt });
    const ri = m.names.indexOf(REV);
    let prev = null;
    for (let i = 0; i < bars.length; i++) {
      const w = m.weightsAt[i];
      if (!w || (i % 21 !== 0 && m.weightsAt[i - 1])) continue; // refit bars only
      if (day(bars[i].t) >= startDay) {
        acc.refits++;
        acc.used += w.filter((x) => x > 0).length;
        // Switched off: every weight is zero although some rule has a forecast (no rule earned its risk last year).
        if (w.every((x) => x === 0) && m.forecasts.some((fk) => fk[i] != null)) acc.off++;
        acc.top += Math.max(...w);
        acc.fdm += m.fdmAt[i];
        acc.rev += ri >= 0 ? w[ri] : 0;
        acc.revOn += ri >= 0 && w[ri] > 0 ? 1 : 0;
        if (prev) { acc.moved += 0.5 * w.reduce((a, x, k) => a + Math.abs(x - prev[k]), 0); acc.movedN++; }
        if (opt.weights === 'equal') {
          const on = m.forecasts.map((fk) => fk[i] != null), k = on.filter(Boolean).length;
          if (!w.every((x, j) => x === (on[j] ? 1 / k : 0))) acc.equalOk = false;
        }
      }
      prev = w;
    }
  }
  const n = acc.refits || 1;
  return { refits: acc.refits, rulesUsed: acc.used / n, switchedOff: acc.off / n, topWeight: acc.top / n, movedPerRefit: acc.moved / (acc.movedN || 1), fdm: acc.fdm / n, reversalWeight: acc.rev / n, reversalUsed: acc.revOn / n, equalOk: acc.equalOk };
}
const wChamp = weightStats({}), wEqual = weightStats(CANDIDATE);

const p = (x, d = 1) => `${(x * 100).toFixed(d)}%`, s2 = (x) => `${x >= 0 ? '+' : '−'}${Math.abs(x).toFixed(2)}`;
const span = `${startDay} → ${day(dates.at(-1))}`;
console.log(`${DRY ? 'SIMULATED DATA: NOT EVIDENCE (dry run)' : 'REAL DATA (Tiingo)'} · TRAINING ERA ONLY (to ${TO}) · ${Object.keys(series).length} funds · champion settings · every variant on all ${CALENDARS} calendars · measured ${span}\n`);
console.log(`${'Variant'.padEnd(18)}${'Sharpe'.padStart(8)}${'21-cal mean'.padStart(13)}${'vs champion'.padStart(13)}${'range of that'.padStart(16)}${'CAGR'.padStart(8)}${'Vol'.padStart(7)}${'Max DD'.padStart(9)}${'Turnover'.padStart(10)}`);
for (const v of runs) console.log(`${v.id.padEnd(18)}${v.sharpe.cal0.toFixed(2).padStart(8)}${v.sharpe.mean.toFixed(2).padStart(13)}${(v.diff ? s2(v.diff.mean) : '').padStart(13)}${(v.diff ? `${s2(v.diff.min)} to ${s2(v.diff.max)}` : '').padStart(16)}${p(v.cagr.mean).padStart(8)}${p(v.vol.mean).padStart(7)}${p(v.maxDD.mean).padStart(9)}${`${v.turnover.mean.toFixed(2)}×`.padStart(10)}`);
console.log('\n"Sharpe" is calendar 0, the calendar the champion runs on. The other columns average all 21 calendars. Each');
console.log('equal-weight row is compared with the champion under the same accounting.');
console.log(`\nRule weights inside each fund, at every monthly refit from ${startDay} (${wChamp.refits} refits over ${Object.keys(series).length} funds):`);
console.log(`  fitted (champion): ${wChamp.rulesUsed.toFixed(1)} of 10 rules used on average; fund switched off at ${p(wChamp.switchedOff, 0)} of refits; largest weight ${p(wChamp.topWeight, 0)}; ${p(wChamp.movedPerRefit, 0)} of the weight moved at each refit; reversal rule used at ${p(wChamp.reversalUsed, 0)} of refits (average weight ${p(wChamp.reversalWeight, 0)}); FDM ${wChamp.fdm.toFixed(2)}`);
console.log(`  equal (candidate): ${wEqual.rulesUsed.toFixed(1)} rules used; largest weight ${p(wEqual.topWeight, 0)}; ${p(wEqual.movedPerRefit, 0)} moved at each refit; FDM ${wEqual.fdm.toFixed(2)}`);

// E5, plumbing and bug checks: the champion rows must reproduce A-004's (same data, same code), to the precision it
// reported, and the equal book's weights must be exactly 1/k for the k rules with a forecast, at every refit.
const a4 = loadJson('research/turnover.json', null)?.variants?.find((v) => v.id === 'champion');
const C = by.champion;
const sameAsA4 = DRY ? null : !!a4 && Math.abs(C.sharpe.cal0 - a4.sharpe.cal0) < 0.005 && Math.abs(C.sharpe.mean - a4.sharpe.mean) < 0.005
  && Math.abs(C.maxDD.mean - a4.maxDD.mean) < 0.0005 && Math.abs(C.turnover.mean - a4.turnover.mean) < 0.05;
const bugFree = (DRY || sameAsA4) && wEqual.equalOk;

const E = by.equal;
const checks = [
  ['E1 the fitted weights use fewer than 6 of the 10 rules on average, and at least 10% of the weight moves at each refit', wChamp.rulesUsed < 6 && wChamp.movedPerRefit >= 0.1],
  ['E2 turnover changes by less than 25% either way', Math.abs(E.turnChange) < 0.25],
  ['E3 as tested at 5 bps, the mean Sharpe moves by between −0.03 and +0.06', E.diff.mean >= -0.03 && E.diff.mean <= 0.06],
  ['E4 the mean worst drawdown moves by less than 2 points either way', Math.abs(E.ddDiff.mean) < 0.02],
  [`E5 plumbing and bug checks: the champion rows reproduce A-004's${DRY ? ' (skipped in a dry run)' : ''}, and every equal weight is exactly 1/k`, bugFree],
];
console.log('\nPre-registered expectations (docs/research/EXPERIMENTS.md, A-005):');
for (const [k, ok] of checks) console.log(`  ${ok ? 'met    ' : 'NOT met'}  ${k}`);
const rules = [
  ['D1 mean Sharpe no more than 0.02 below the champion\'s', E.diff.mean >= -0.02],
  ['D2 mean worst drawdown no more than 2 points deeper', E.ddDiff.mean <= 0.02],
  ['D3 turnover no more than 25% higher', E.turnChange <= 0.25],
];
const register = rules.every(([, ok]) => ok) && bugFree;
console.log('\nPre-registered decision (as tested, 21-calendar means):');
for (const [k, ok] of rules) console.log(`  ${ok ? 'yes' : 'NO '}  ${k}`);
console.log(`  -> ${!bugFree ? 'void: a plumbing or bug check failed, so nothing is registered' : register ? 'register `equal-rules` (the champion with equal rule weights) as a forward challenger' : 'drop it: no book is added'}`);
console.log(`\nEqual rule weights against the champion, as tested: mean Sharpe ${s2(E.diff.mean)} (better on ${E.m.filter((x, j) => x.sharpe > C.m[j].sharpe).length} of ${CALENDARS} calendars); mean worst drawdown ${E.ddDiff.mean >= 0 ? '+' : '−'}${p(Math.abs(E.ddDiff.mean))}; turnover ${C.turnover.mean.toFixed(2)}× → ${E.turnover.mean.toFixed(2)}× a year (${E.turnChange >= 0 ? '+' : '−'}${p(Math.abs(E.turnChange))}).`);
console.log('Training-era evidence only. It can register a challenger for the forward record; it is not evidence that one is better.');

if (WRITE) {
  const r4 = (x) => +x.toFixed(4), st = (o) => Object.fromEntries(Object.entries(o).map(([k, x]) => [k, typeof x === 'number' ? r4(x) : x]));
  const out = {
    experiment: 'A-005', date: new Date().toISOString().slice(0, 10), command: 'npm run rule-weights -- --write',
    data: 'Tiingo daily closes adjusted for splits and dividends, research universe, training era only (to 2023-12-31)',
    funds: Object.keys(series).length, calendars: CALENDARS, span, champion: champ, candidate: { model: CANDIDATE },
    variants: runs.map((v) => ({ id: v.id, label: v.label, vs: v.vs ?? null, sharpe: st(v.sharpe), cagr: st(v.cagr), vol: st(v.vol), maxDD: st(v.maxDD), turnover: st(v.turnover), vsChampion: v.diff ? st(v.diff) : null, ddVsChampion: v.ddDiff ? st(v.ddDiff) : null, turnoverChange: v.vs ? r4(v.turnChange) : null })),
    ruleWeights: { fitted: st(wChamp), equal: st(wEqual) },
    expectations: checks.map(([k, ok]) => ({ text: k, met: ok })),
    decision: { rules: rules.map(([k, ok]) => ({ text: k, met: ok })), bugFree, register },
  };
  writeFileSync(join(ROOT, 'research/rule-weights.json'), `${JSON.stringify(out, null, 2)}\n`);
  console.log('\nSaved research/rule-weights.json.');
}
