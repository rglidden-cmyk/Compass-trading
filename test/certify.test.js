import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import handler from '../api/verify.js';
import { checkFile, publicSummary } from '../verify.js';
import { canSign, certify } from '../ui/certify.js';
import { sampleCsv } from '../ui/verify-samples.js';

const example = (n) => readFileSync(new URL(`../examples/${n}`, import.meta.url), 'utf8');
let visitor = 0;
/** The real handler, behind the same call the page makes. */
const server = (sent = []) => async (url, { body }) => {
  sent.push(JSON.parse(body)); let status = 200, out = '';
  const res = { setHeader() {}, writeHead(s) { status = s; return res; }, status(s) { status = s; return res; }, json(x) { out = JSON.stringify(x); return res; }, send(x) { out = x; return res; }, end(x) { if (x != null) out = x; return res; } };
  Object.defineProperty(res, 'statusCode', { set(s) { status = s; }, get() { return status; } });
  await handler({ method: 'POST', url, headers: { 'x-forwarded-for': `10.0.0.${++visitor}` }, body: JSON.parse(body), socket: {} }, res);
  return { ok: status < 400, status, json: async () => JSON.parse(out) };
};
const claims = (token) => { const { issued, ...s } = JSON.parse(Buffer.from(token.split('.')[0], 'base64url')); return s; };

test('a certificate says what the report says, whatever was checked', async () => {
  process.env.VERIFY_SIGNING_SECRET = 'test-secret';
  try {
    const log = example('trade-log-mt5-simulated.csv'), steady = example('1-steady-edge.csv');
    const cases = [[log, { trials: 5 }], [log, { trials: 5, accountSize: 2000 }], [log, { trials: 5, accountSize: 50000 }], [steady, { trials: 3, turnoverPerYear: 12, live: true }], ...['honest', 'overfit', 'martingale', 'peek'].map((k) => { const x = sampleCsv(k); return [x.csv, x.meta]; })];
    for (const [csv, meta] of cases) {
      const { report, series } = checkFile({ csv }, meta), { token, why } = await certify({ csv }, meta, report, series, server());
      assert.ok(token, `${JSON.stringify(meta)}: ${why}`);
      const { issued, ...page } = publicSummary(report); assert.deepEqual(claims(token), page);
    }
    // A trade log's own rows stay in the browser: only dates and returns go.
    const sent = [], { report, series } = checkFile({ csv: log }, { accountSize: 2000 }); await certify({ csv: log }, { accountSize: 2000 }, report, series, server(sent));
    assert.equal(sent.length, 1); assert.equal(sent[0].csv, undefined); assert.equal(sent[0].returns.length, series.returns.length);
  } finally { delete process.env.VERIFY_SIGNING_SECRET; }
});

test('a certificate that would say something else is never handed over, and each failure has its own plain reason', async () => {
  const csv = example('1-steady-edge.csv'), { report, series } = checkFile({ csv }, {}), ask = (post) => certify({ csv }, {}, report, series, post);
  const reply = (status, body) => async () => ({ ok: status < 400, status, json: async () => { if (body === undefined) throw new Error('not JSON'); return body; } });
  const answer = { ...JSON.parse(JSON.stringify(report)), token: 'a.b' };
  assert.deepEqual(await ask(reply(200, answer)), { token: 'a.b' });
  for (const other of [{ ...answer, id: 'cv-0' }, { ...answer, verdict: { ...answer.verdict, key: 'verified' } }, { ...answer, stats: { ...answer.stats, fullMaxDrawdown: 0.028 } }, { token: 'a.b' }]) assert.match((await ask(reply(200, other))).why, /read this file differently/);
  assert.match((await ask(reply(200, { ...answer, token: null }))).why, /not switched on/);
  assert.match((await ask(reply(429, { error: 'x' }))).why, /busy/);
  for (const post of [reply(500), reply(200), async () => { throw new Error('offline'); }]) assert.match((await ask(post)).why, /could not be reached/);
});

test('whether the site can sign is asked with made-up returns, and only a clear answer counts', async () => {
  const sent = [], was = process.env.VERIFY_SIGNING_SECRET;
  const post = async (url, o) => {
    sent.push(JSON.parse(o.body)); let out = '';
    const res = { statusCode: 200, setHeader() {}, end: (x) => { out = x; } };
    await handler({ method: 'POST', url, headers: {}, body: JSON.parse(o.body), socket: { remoteAddress: '1.1.1.1' } }, res);
    return { ok: res.statusCode === 200, status: res.statusCode, json: async () => JSON.parse(out) };
  };
  try {
    process.env.VERIFY_SIGNING_SECRET = 'test-only-not-a-real-key'; assert.equal(await canSign(post), true);
    delete process.env.VERIFY_SIGNING_SECRET; assert.equal(await canSign(post), false);
  } finally { if (was === undefined) delete process.env.VERIFY_SIGNING_SECRET; else process.env.VERIFY_SIGNING_SECRET = was; }
  assert.equal(sent[0].name, 'SIMULATED');
  assert.equal(await canSign(async () => { throw new Error('offline'); }), null);
  assert.equal(await canSign(async () => ({ ok: false, status: 429, json: async () => ({ error: 'busy' }) })), null);
  assert.equal(await canSign(async () => ({ ok: false, status: 401, json: async () => ({}) })), false);
});
