// Train the pooled Compass ML model on real daily bars and save it to model.js for the counsel.
// Usage: npm run train [-- SYMBOL SYMBOL ...]   (needs ALPACA_KEY_ID and ALPACA_SECRET_KEY in .env)
//        npm run train -- --demo   only checks the pipeline on simulated data; it never writes model.js
import { writeFileSync, readFileSync, existsSync, mkdirSync } from 'node:fs';
import { historyEntry } from '../registry.js';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { getBars } from '../api/market.js';
import { hasAlpaca } from '../api/_lib.js';
import { trainPooled } from '../learn.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
try { process.loadEnvFile(join(ROOT, '.env')); } catch { /* environment variables only */ }

export const UNIVERSE = ['SPY', 'QQQ', 'IWM', 'DIA', 'AAPL', 'MSFT', 'NVDA', 'AMZN', 'GOOGL', 'META', 'TSLA', 'AMD', 'NFLX', 'JPM', 'BAC', 'XOM', 'CVX',
  'KO', 'PEP', 'PG', 'JNJ', 'UNH', 'LLY', 'MRK', 'DIS', 'INTC', 'WMT', 'COST', 'HD', 'NKE', 'BA', 'CAT', 'V', 'MA', 'ORCL', 'CRM', 'ADBE', 'AVGO',
  'XLK', 'XLF', 'XLV', 'XLE', 'XLY', 'XLP', 'XLI', 'XLU', 'XLB', 'GLD', 'TLT'];

const args = process.argv.slice(2);
const demo = args.includes('--demo');
const symbols = args.filter((a) => !a.startsWith('--')).map((s) => s.toUpperCase());
const list = symbols.length ? symbols : UNIVERSE;

if (!demo && !hasAlpaca()) {
  console.error('Training needs real prices. Add ALPACA_KEY_ID and ALPACA_SECRET_KEY to .env (free at alpaca.markets), then run npm run train again.\nTo only test the pipeline on simulated data: npm run train -- --demo');
  process.exit(1);
}
if (demo) delete process.env.ALPACA_KEY_ID;

console.log(`Fetching up to 10 years of daily bars for ${list.length} symbols${demo ? ' (DEMO data)' : ''}…`);
const series = [];
for (const symbol of list) {
  try {
    const d = await getBars(symbol, 'MAX', undefined, 'all'); // splits and dividends: total-return style
    series.push({ symbol, bars: d.bars });
    process.stdout.write(`  ${symbol} ${d.bars.length} bars\n`);
  } catch (e) { console.warn(`  ${symbol} skipped: ${e.message}`); }
}

const t0 = Date.now();
const model = trainPooled(series);
model.trainedAt = new Date().toISOString().slice(0, 10);
model.demo = demo;
const sc = model.oos;
console.log(`\nTrained on ${model.trainedOn.length} symbols in ${((Date.now() - t0) / 1000).toFixed(1)}s. Samples: ${model.samples.fit} fit, ${model.samples.validation} validation, ${model.samples.test} test.`);
console.log(`L2 chosen by ${model.cv.folds}-fold purged CV (purge ${model.cv.purgeDays}d, embargo ${model.cv.embargoDays}d): ${model.l2}`);
console.log(`  ${model.tuning.map((t) => `${t.l2}: CV AUC ${t.cvAuc.toFixed(3)} ± ${t.cvSd.toFixed(3)} (hold-out ${t.valAuc.toFixed(3)})`).join('\n  ')}`);
console.log(`Out-of-sample test: AUC ${sc.auc.toFixed(3)} (0.5 = coin flip), hit rate ${(sc.hitRate * 100).toFixed(1)}% vs ${(sc.baseRate * 100).toFixed(1)}% of periods that were up anyway.`);
if (sc.confidentN) console.log(`When the model was over 55% sure (${sc.confidentN} cases): up ${(sc.confidentHit * 100).toFixed(1)}% of the time, average ${sc.confidentFwdPct.toFixed(2)}% vs ${sc.avgFwdPct.toFixed(2)}% overall.`);
console.log(`  Logistic alone: AUC ${model.oosLogistic.auc.toFixed(3)} · boosted stumps alone: AUC ${model.oosBoosted.auc.toFixed(3)} · averaged (used): AUC ${sc.auc.toFixed(3)}`);
console.log(`  Classification at 50%: accuracy ${(sc.accuracy * 100).toFixed(1)}%, precision ${sc.precision == null ? '—' : (sc.precision * 100).toFixed(1) + '%'}, recall ${sc.recall == null ? '—' : (sc.recall * 100).toFixed(1) + '%'}, F1 ${sc.f1 == null ? '—' : sc.f1.toFixed(3)}, log loss ${sc.logLoss.toFixed(4)}, PR-AUC ${sc.prAuc?.toFixed(3)}, Brier ${sc.brier.toFixed(4)}`);
console.log(`  Calibration (said → happened): ${sc.calibration.filter((b) => b.n >= 50).map((b) => `${(b.predicted * 100).toFixed(0)}%→${(b.actual * 100).toFixed(0)}% (n=${b.n})`).join(', ')}`);
console.log('Top features:', model.importance.slice(0, 5).map((f) => `${f.label} ${f.weight >= 0 ? '+' : ''}${f.weight.toFixed(2)}`).join(' · '));

if (demo) { console.log('\nDEMO run: model.js not written (a model trained on simulated prices would only learn noise).'); process.exit(0); }
const round = (x) => (typeof x === 'number' ? Number(x.toPrecision(6)) : x);
const clean = JSON.parse(JSON.stringify(model, (k, v) => round(v)));
writeFileSync(join(ROOT, 'model.js'), `// The pooled Compass ML model, written by \`npm run train\` (scripts/train.mjs). Do not edit by hand.\n// Trained ${model.trainedAt} on ${model.trainedOn.length} symbols. Out-of-sample AUC ${sc.auc.toFixed(3)}.\nexport const MODEL = ${JSON.stringify(clean)};\n`);
// Model registry history: append, never overwrite (directive §8.6).
const histPath = join(ROOT, 'models', 'history.json');
mkdirSync(join(ROOT, 'models'), { recursive: true });
const history = existsSync(histPath) ? JSON.parse(readFileSync(histPath, 'utf8')) : [];
history.push(historyEntry(clean));
writeFileSync(histPath, JSON.stringify(history, null, 2) + '\n');
console.log('\nSaved model.js and appended models/history.json. Commit both so the counsel uses the model everywhere.');
