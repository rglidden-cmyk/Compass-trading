#!/usr/bin/env node
// Judge the trained configuration ONCE on data it never saw (the last 30% of each symbol).
//   npm run holdout            -> Quant League with research/best-config.json, at 5 and 10 bps
//   npm run holdout -- --force -> run again even though this exact configuration was already judged (recorded)
// Each run is appended to research/holdouts.json. Re-running a holdout with changed settings turns it into
// training data, so the script refuses a second run of the same configuration unless forced, and records it if so.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, fetchUniverse, loadJson, STAMP } from './_data.mjs';
import { runLeague, formatLeague } from '../league.js';
import { fnv1a } from '../verify.js';

const force = process.argv.includes('--force');
const best = loadJson('research/best-config.json', null);
if (!best) { console.error('No research/best-config.json yet: run `npm run train-quant` first.'); process.exit(2); }
const universe = loadJson('research/universe.json', null);
const trials = loadJson('research/trials.json', { families: {} });
const log = loadJson('research/holdouts.json', { runs: [] });
const cfgId = fnv1a(JSON.stringify({ key: best.key, params: best.params, universe: universe?.asOf }));
const prior = log.runs.filter((r) => r.configId === cfgId && !r.demo);
if (prior.length && !force) {
  console.error(`This configuration (${cfgId}) was already judged on the holdout on ${prior.map((r) => r.date).join(', ')}.\nRe-running it adds nothing; changing settings and re-running would overfit the holdout. Use --force only if you understand that.`);
  process.exit(3);
}
const { demo, data } = await fetchUniverse(universe?.symbols || ['SPY', 'QQQ', 'IWM', 'TLT', 'GLD']);
const L5 = runLeague(data, { challenger: best.key, params: best.params, costBps: 5 });
const L10 = runLeague(data, { challenger: best.key, params: best.params, costBps: 10 });
const base = runLeague(data, { challenger: 'quantEnsemble', costBps: 5 });
const total = Object.values(trials.families || {}).reduce((a, b) => a + b, 0);
const date = new Date().toISOString().slice(0, 10);
log.runs.push({
  date, configId: cfgId, demo, forced: prior.length > 0, params: best.params, trialsTotal: total,
  v3: { beaten: base.beaten, ahead: base.ahead, sharpe: base.me?.sharpe },
  challenger: { beaten: L5.beaten, ahead: L5.ahead, sharpe: L5.me?.sharpe, sharpeAt10bps: L10.me?.sharpe, beatenAt10bps: L10.beaten, buyholdSharpe: L5.buyhold?.sharpe },
});
writeFileSync(join(ROOT, 'research/holdouts.json'), JSON.stringify(log, null, 2));
console.log(`\n${STAMP(demo)} · holdout = last 30% of each symbol · trials so far: ${total}`);
console.log(`v3 baseline: beats ${base.beaten} of 10 (ahead of ${base.ahead}), mean holdout Sharpe ${base.me?.sharpe?.toFixed(2)}`);
console.log(`${best.key} trained: beats ${L5.beaten} of 10 (ahead of ${L5.ahead}), mean holdout Sharpe ${L5.me?.sharpe?.toFixed(2)}; at 10 bps beats ${L10.beaten} (Sharpe ${L10.me?.sharpe?.toFixed(2)})\n`);
console.log(formatLeague(L5, { demo }));
console.log('\nRecorded in research/holdouts.json. Report the result as it is, even if worse.');
