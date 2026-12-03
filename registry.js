// Model registry (directive v3 §8.5–8.6). Pure. Describes every model Compass uses with the same fields:
// id, version, family, dataset version, training window, hyperparameters, features, horizon, metrics, status and
// known weaknesses. The pooled model's history is appended by `npm run train` to models/history.json and never
// overwritten; this module reads what model.js holds now.
import { MODEL } from './model.js';
import { FEATURES } from './learn.js';
import { WEIGHTS } from './factors.js';

function fnv(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16).padStart(8, '0');
}

/** Registry entry for a pooled model object (as written by scripts/train.mjs), or the untrained placeholder. */
export function pooledEntry(model = MODEL) {
  const base = {
    id: 'pooled-direction', family: 'Logistic regression (L2) + gradient-boosted stumps, averaged, Platt-calibrated',
    features: FEATURES.map(([key, label]) => ({ key, label })), horizon: `${model?.h ?? 10} trading days ahead, up or down`,
    output: 'Probability that the price is higher after the horizon',
    knownWeaknesses: ['Daily bars only; no fundamentals or macro inputs', 'Universe is today\'s large US listings (survivorship bias)', 'An AUC near 0.5 means no usable skill; the counsel then down-weights it'],
  };
  if (!model) return { ...base, version: null, status: 'untrained', datasetVersion: null, trainingWindow: null, hyperparameters: null, metrics: null, note: 'Run `npm run train` with Alpaca keys to train on real data. Until then each stock uses its own walk-forward model.' };
  return {
    ...base, version: `${model.version ?? 1}.${model.trainedAt ?? 'unknown'}`, status: model.demo ? 'demo (not for use)' : 'trained',
    datasetVersion: fnv(`${(model.trainedOn || []).join(',')}|${model.trainedAt}`), trainedOn: model.trainedOn || [], trainedAt: model.trainedAt ?? null,
    trainingWindow: model.window ?? null,
    hyperparameters: { l2: model.l2 ?? null, cvFolds: model.cv?.folds ?? null, purgeDays: model.cv?.purgeDays ?? null, embargoDays: model.cv?.embargoDays ?? null, stumps: model.gbm?.stumps?.length ?? null },
    metrics: model.oos ? { auc: model.oos.auc, hitRate: model.oos.hitRate, baseRate: model.oos.baseRate, brier: model.oos.brier, logLoss: model.oos.logLoss } : null,
    samples: model.samples ?? null,
  };
}

/** Every model the counsel can draw on, in registry form. */
export function registry(model = MODEL) {
  return [
    pooledEntry(model),
    {
      id: 'per-stock-walk-forward', version: '1', family: 'Same two models, refit walk-forward on one stock\'s own history', status: 'active (computed per request)',
      datasetVersion: 'the bars being analysed', trainingWindow: 'expanding window; labels only from data available before each prediction',
      hyperparameters: { l2: 'fixed', refit: 'warm-start every 20 bars' }, features: FEATURES.map(([key, label]) => ({ key, label })),
      horizon: '10 trading days ahead', output: 'Probability of a higher price', metrics: 'reported per stock as out-of-sample AUC in the counsel',
      knownWeaknesses: ['Few samples on short histories', 'Used only when the pooled model is untrained or weaker'],
    },
    {
      id: 'quant-ensemble-v3', version: '3', family: 'Systematic forecast ensemble: EWMAC trend (4 speeds), breakouts (3), risk-adjusted momentum (2), reversal; scaled forecasts; mean-variance rule weights with shrunk covariance; FDM; volatility-targeted continuous position', status: 'active (Strategy Lab: quantEnsemble)',
      datasetVersion: 'the bars being analysed', trainingWindow: 'rule weights refit every 21 days on the last 252 days of realised rule returns; forecast scalars on an expanding window',
      hyperparameters: { volTarget: '20% a year', window: 252, refit: 21, shrinkage: 0.5, fdmCap: 2.5, forecastCap: 20, buffer: '10% of the account' },
      features: [], horizon: 'daily target position (0–100% of the account)', output: 'Combined forecast (−20…+20) and target weight', metrics: 'per run in Strategy Lab, with turnover and average position',
      knownWeaknesses: ['Long-only on one instrument: negative forecasts mean cash, not shorts', 'Mean-variance weights are noisy on short windows despite shrinkage', 'Rules are all price-based (no carry, value or fundamentals)', 'Turnover can be high when volatility moves quickly'],
    },
    {
      id: 'quant-ensemble-v3.1', version: '3.1', family: 'Quant Ensemble v3 rules with clustered, capped rule weights, rule-level costs, forecast-based FDM and a volatility floor', status: 'experimental (Strategy Lab: quantEnsemble31); not used by the counsel until it passes the holdout on real data',
      datasetVersion: 'the bars being analysed', trainingWindow: 'rule weights refit yearly on the last 3 years; forecast scalars on an expanding window',
      hyperparameters: { volTarget: '20% a year', window: 756, refit: 252, weights: 'handcrafted (correlation clusters)', maxRuleWeight: '25%', ruleCosts: true, fdmFrom: 'forecasts (ρ ≥ 0)', volFloor: '5th percentile', floor: 0 },
      features: [], horizon: 'daily target position (0–100% of the account)', output: 'Combined forecast (−20…+20) and target weight', metrics: 'Quant League and research harness on real data (docs/ALGO_IMPROVEMENT_PLAYBOOK.md)',
      knownWeaknesses: ['Not yet judged on real data', 'Long-only on one instrument', '3-year weight window means a longer warm-up than v3'],
    },
    {
      id: 'super-ensemble-v2', version: '2', family: 'Adaptive ensemble of 12 rule strategies + ML: walk-forward Sharpe weights, regime-conditional, correlation-discounted, with abstention', status: 'active (Strategy Lab: superAdaptive)',
      datasetVersion: 'the bars being analysed', trainingWindow: 'trailing 252 days of returns each member already earned, refreshed every 5 days',
      hyperparameters: { window: 252, entry: 0.6, exit: 0.3, minMembers: 3, minWeight: 0.25, shrinkage: 'n ÷ (n + 126)' },
      features: [], horizon: 'daily position', output: 'Weighted share of trusted members that are long (0–1)', metrics: 'per run in Strategy Lab (out-of-sample split, Deflated Sharpe)',
      knownWeaknesses: ['Members share price-only inputs, so diversification is limited', 'Weights chase recent performance; regime shifts hurt it', 'Thresholds are judgement, not fitted (fitting them on demo data would be overfitting)'],
    },
    {
      id: 'counsel-ensemble', version: '1', family: 'Weighted blend of factor scores with abstention', status: 'active',
      datasetVersion: 'the bars being analysed', trainingWindow: 'none (fixed weights)', hyperparameters: { weights: WEIGHTS, abstainBelow: 20 },
      features: Object.keys(WEIGHTS).map((key) => ({ key, label: key })), horizon: 'current stance', output: 'Score −100…+100, stance, decision (signal or abstain) with attribution',
      metrics: 'own track record replayed as a strategy (counselScore) with an out-of-sample split', knownWeaknesses: ['Weights are judgement, not fitted', 'Long-only'],
    },
  ];
}

/** History file entry appended by the training script. */
export function historyEntry(model, now = new Date().toISOString()) {
  const e = pooledEntry(model);
  return { recordedAt: now, id: e.id, version: e.version, status: e.status, datasetVersion: e.datasetVersion, trainedOn: e.trainedOn, hyperparameters: e.hyperparameters, metrics: e.metrics };
}
