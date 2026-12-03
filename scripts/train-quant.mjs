#!/usr/bin/env node
// Train Quant v3.1 on REAL data, honestly.
//   npm run train-quant            -> staged training on the first 70% of each symbol in research/universe.json
//   npm run train-quant -- --demo  -> plumbing check on simulated data (never counted, never saved as best)
//   npm run train-quant -- --ml    -> also try the ML rule as a final stage (needs `npm run train` first)
//
// How it works (docs/ALGO_IMPROVEMENT_PLAYBOOK.md Parts 1.3, 3 and 5):
// - Every backtest uses ONLY bars.slice(0, cut), cut = 70% of each symbol's history. The last 30% is the holdout and
//   is never read here. Costs: 5 bps per side (10 bps also reported).
// - Starts from a configuration identical to v3, then tries one stage of changes at a time. A candidate is kept
//   only if mean training Sharpe rises by ≥ 0.02 AND it beats the current best on ≥ 55% of symbols AND its turnover
//   is ≤ 1.5 × v3's. Within a stage, the best kept candidate wins.
// - Every candidate run on real data is counted in research/trials.json (feeds the Deflated Sharpe).
// - Output: research/train-<date>.json (all results) and research/best-config.json (the chosen parameters).
//   Then run the holdout ONCE with: npm run holdout
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, fetchUniverse, loadJson, STAMP } from './_data.mjs';
import { backtest } from '../strategies.js';

const args = process.argv.slice(2);
const DEMO = args.includes('--demo');
const ML = args.includes('--ml');
const TRAIN = 0.7;
const universe = loadJson('research/universe.json', { symbols: ['SPY', 'QQQ', 'IWM', 'TLT', 'GLD'] });

// v3-equivalent starting point, expressed in quantEnsemble31's parameters.
const V3 = { volTarget: 20, window: 252, buffer: 10, smooth: 5, ml: 0, h: 20, weights: 'mv', refit: 21, ruleCosts: 0, maxRuleWeight: 100, fdmFrom: 'returns', volFloorPct: '', floor: 0, offset: 0 };
const STAGES = [
  { name: 'Robust rule weights (playbook 3.3)', candidates: [
    { label: 'handcrafted, yearly, FDM from forecasts, cap 25%', p: { weights: 'handcrafted', refit: 252, fdmFrom: 'forecasts', maxRuleWeight: 25, window: 756 } },
    { label: 'shrunk MV, yearly, FDM from forecasts, cap 25%', p: { weights: 'shrunk', refit: 252, fdmFrom: 'forecasts', maxRuleWeight: 25, window: 756 } },
  ] },
  { name: 'Rule costs inside the weights (3.4)', candidates: [{ label: 'rule costs on', p: { ruleCosts: 1 } }] },
  { name: 'Volatility floor (3.5)', candidates: [{ label: '5th-percentile vol floor', p: { volFloorPct: 5 } }] },
  { name: 'Long-bias floor (3.6)', candidates: [
    { label: 'floor 0.3', p: { floor: 0.3 } }, { label: 'floor 0.5', p: { floor: 0.5 } }, { label: 'forecast offset +3', p: { offset: 3 } },
  ] },
  ...(ML ? [{ name: 'ML rule (pooled model)', candidates: [{ label: 'ML rule on', p: { ml: 1 } }] }] : []),
];

const mean = (x) => x.reduce((s, v) => s + v, 0) / (x.length || 1);

function evalConfig(data, key, params, costBps = 5) {
  const per = data.map(({ symbol, bars }) => {
    const train = bars.slice(0, Math.floor(bars.length * TRAIN));
    const r = backtest(train, key, params, { costBps });
    return { symbol, sharpe: r.metrics.sharpe ?? 0, turnover: r.metrics.turnoverPerYear ?? 0, maxDD: r.metrics.maxDDPct ?? 0, bars: train.length };
  });
  return { per, meanSharpe: mean(per.map((x) => x.sharpe)), turnover: mean(per.map((x) => x.turnover)), maxDD: mean(per.map((x) => x.maxDD)) };
}

console.error(`Fetching ${universe.symbols.length} symbols…`);
const { demo, data: raw } = await fetchUniverse(universe.symbols);
if (demo && !DEMO) {
  console.error('No real data: Alpaca keys are not set in .env, so this would only train on simulated prices.\nAdd ALPACA_KEY_ID and ALPACA_SECRET_KEY to .env, or run with --demo to check the plumbing.');
  process.exit(2);
}
// Need enough history for a 3-year weight window inside the training slice.
const data = raw.filter((d) => Math.floor(d.bars.length * TRAIN) >= 1100);
const skipped = raw.filter((d) => !data.includes(d)).map((d) => d.symbol);
if (data.length < 5) { console.error(`Only ${data.length} symbols have enough history (need ≥ 5).`); process.exit(2); }
const trials = loadJson('research/trials.json', { families: {}, log: [] });
const date = new Date().toISOString().slice(0, 10);
const count = (label, res) => {
  if (demo) return;
  trials.families.quantEnsemble31 = (trials.families.quantEnsemble31 || 0) + 1;
  trials.log.push({ date, family: 'quantEnsemble31', variant: label, window: `first ${TRAIN * 100}%`, meanSharpe: +res.meanSharpe.toFixed(4), symbols: data.length });
};

const v3 = evalConfig(data, 'quantEnsemble', {});
const v3as31 = evalConfig(data, 'quantEnsemble31', V3);
console.error(`${STAMP(demo)} · ${data.length} symbols${skipped.length ? ` (skipped, too short: ${skipped.join(', ')})` : ''}`);
console.error(`v3 baseline: mean training Sharpe ${v3.meanSharpe.toFixed(3)}, turnover ${v3.turnover.toFixed(1)}×/yr` + (Math.abs(v3.meanSharpe - v3as31.meanSharpe) > 1e-9 ? ` (v3.1 at v3 settings: ${v3as31.meanSharpe.toFixed(3)})` : ''));

let best = { label: 'v3-equivalent', params: { ...V3 }, res: v3as31 };
const history = [];
for (const stage of STAGES) {
  let winner = null;
  for (const c of stage.candidates) {
    const params = { ...best.params, ...c.p };
    const res = evalConfig(data, 'quantEnsemble31', params);
    count(`${stage.name}: ${c.label}`, res);
    const wins = res.per.filter((x, i) => x.sharpe > best.res.per[i].sharpe).length / res.per.length;
    const gain = res.meanSharpe - best.res.meanSharpe;
    const ok = gain >= 0.02 && wins >= 0.55 && res.turnover <= 1.5 * Math.max(v3.turnover, 0.5);
    history.push({ stage: stage.name, candidate: c.label, params, meanSharpe: res.meanSharpe, gain, winShare: wins, turnover: res.turnover, maxDD: res.maxDD, kept: ok });
    console.error(`  ${ok ? 'KEEP' : 'drop'}  ${stage.name} → ${c.label}: Sharpe ${res.meanSharpe.toFixed(3)} (${gain >= 0 ? '+' : ''}${gain.toFixed(3)}), better on ${Math.round(wins * 100)}% of symbols, turnover ${res.turnover.toFixed(1)}×`);
    if (ok && (!winner || res.meanSharpe > winner.res.meanSharpe)) winner = { label: c.label, params, res };
  }
  if (winner) best = winner;
}
const at10 = evalConfig(data, 'quantEnsemble31', best.params, 10);

const out = {
  date, stamp: STAMP(demo), demo, universe: universe.asOf, symbols: data.map((d) => d.symbol), skipped, trainShare: TRAIN,
  rule: 'keep if mean training Sharpe +0.02, better on ≥55% of symbols, turnover ≤ 1.5× v3',
  v3: { meanSharpe: v3.meanSharpe, turnover: v3.turnover, maxDD: v3.maxDD },
  best: { params: best.params, meanSharpe: best.res.meanSharpe, turnover: best.res.turnover, maxDD: best.res.maxDD, meanSharpeAt10bps: at10.meanSharpe },
  history, trialsTotal: Object.values(trials.families).reduce((a, b) => a + b, 0),
};
writeFileSync(join(ROOT, `research/train-${date}${demo ? '-SIMULATED' : ''}.json`), JSON.stringify(out, null, 2));
if (!demo) {
  writeFileSync(join(ROOT, 'research/trials.json'), JSON.stringify(trials, null, 2));
  writeFileSync(join(ROOT, 'research/best-config.json'), JSON.stringify({ date, key: 'quantEnsemble31', params: best.params, trainingMeanSharpe: best.res.meanSharpe, v3TrainingMeanSharpe: v3.meanSharpe, trialsTotal: out.trialsTotal, note: 'Chosen on the first 70% only. Run `npm run holdout` ONCE to judge it on the last 30%.' }, null, 2));
}
console.log(`\n${out.stamp}\nTraining done. v3 ${v3.meanSharpe.toFixed(3)} → best ${best.res.meanSharpe.toFixed(3)} mean training Sharpe (${best.res.meanSharpe >= v3.meanSharpe ? '+' : ''}${(best.res.meanSharpe - v3.meanSharpe).toFixed(3)}), at 10 bps ${at10.meanSharpe.toFixed(3)}.`);
console.log(`Best configuration: ${JSON.stringify(best.params)}`);
console.log(demo ? 'Simulated run: nothing counted or saved as best.' : `Trials so far: ${out.trialsTotal}. Next: npm run holdout (once).`);
