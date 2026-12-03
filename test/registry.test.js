import test from 'node:test';
import assert from 'node:assert/strict';
import { registry, pooledEntry, historyEntry } from '../registry.js';
import { FEATURES } from '../learn.js';

test('registry lists every model with the same fields; the untrained pooled model says so', () => {
  const r = registry(null);
  assert.deepEqual(r.map((m) => m.id), ['pooled-direction', 'per-stock-walk-forward', 'quant-ensemble-v3', 'quant-ensemble-v3.1', 'super-ensemble-v2', 'counsel-ensemble']);
  for (const m of r) for (const k of ['id', 'version', 'family', 'status', 'features', 'horizon', 'knownWeaknesses']) assert.ok(k in m, `${m.id} lacks ${k}`);
  assert.equal(r[0].status, 'untrained');
  assert.equal(r[0].features.length, FEATURES.length);
});

test('a trained model gets a stable dataset version and history entries never mutate the model', () => {
  const model = { version: 1, h: 10, trainedAt: '2026-12-01', trainedOn: ['SPY', 'AAPL'], l2: 0.1, cv: { folds: 5, purgeDays: 10, embargoDays: 5 }, oos: { auc: 0.53, hitRate: 0.55, baseRate: 0.54, brier: 0.24, logLoss: 0.69 }, samples: { fit: 1, validation: 1, test: 1 } };
  const a = pooledEntry(model), b = pooledEntry({ ...model });
  assert.equal(a.status, 'trained');
  assert.equal(a.datasetVersion, b.datasetVersion);
  assert.notEqual(a.datasetVersion, pooledEntry({ ...model, trainedOn: ['SPY'] }).datasetVersion);
  assert.equal(a.version, '1.2026-12-01');
  const h = historyEntry(model, '2026-12-01T00:00:00Z');
  assert.equal(h.metrics.auc, 0.53);
  assert.equal(pooledEntry({ ...model, demo: true }).status, 'demo (not for use)');
});
