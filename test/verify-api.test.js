import test from 'node:test';
import assert from 'node:assert/strict';
import handler, { signSummary, readToken } from '../api/verify.js';
import { lcg, gauss } from './helpers/synthetic.js';

function fakeRes() {
  return {
    statusCode: 200, headers: {}, body: null, raw: null,
    setHeader(k, v) { this.headers[k.toLowerCase()] = v; },
    end(b) { this.raw = b; try { this.body = JSON.parse(b); } catch { this.body = b; } },
  };
}
const req = (url, extra = {}) => ({ url, method: 'GET', headers: {}, ...extra });
const D = []; { let t = Date.UTC(2014, 0, 2); while (D.length < 1500) { const d = new Date(t); if (d.getUTCDay() % 6) D.push(d.toISOString().slice(0, 10)); t += 864e5; } }
const R = (() => { const r = lcg(4); return D.map(() => 0.0005 + 0.01 * gauss(r)); })();

function reset() { delete process.env.VERIFY_API_KEYS; delete process.env.VERIFY_SIGNING_SECRET; }

test('single report over JSON, no storage of inputs, slim output', async () => {
  reset();
  const res = fakeRes();
  await handler(req('/api/verify', { method: 'POST', headers: { 'x-forwarded-for': '1.2.3.4' }, body: { dates: D, returns: R, trials: 4, name: 'demo' } }), res);
  assert.equal(res.statusCode, 200);
  assert.ok(res.body.verdict && Number.isFinite(res.body.score.score));
  assert.equal(res.body.evidence, undefined);
  assert.equal(res.body.token, null); // no signing secret
});

test('bad input is a 400; unreadable CSV is a 422 data problem', async () => {
  reset();
  let res = fakeRes();
  await handler(req('/api/verify', { method: 'POST', headers: {}, body: { nope: 1 } }), res);
  assert.equal(res.statusCode, 400);
  res = fakeRes();
  await handler(req('/api/verify', { method: 'POST', headers: {}, body: { csv: 'x\ny' } }), res);
  assert.equal(res.statusCode, 422);
  assert.equal(res.body.verdict.key, 'data');
});

test('API keys: required when configured; batch always needs one', async () => {
  reset();
  let res = fakeRes();
  await handler(req('/api/verify', { method: 'POST', headers: {}, body: { batch: [] } }), res);
  assert.equal(res.statusCode, 401);
  process.env.VERIFY_API_KEYS = 'k1,k2';
  res = fakeRes();
  await handler(req('/api/verify', { method: 'POST', headers: {}, body: { dates: D, returns: R } }), res);
  assert.equal(res.statusCode, 401);
  res = fakeRes();
  await handler(req('/api/verify', { method: 'POST', headers: { authorization: 'Bearer k2' }, body: { batch: [{ id: 'a', dates: D, returns: R }, { id: 'b', dates: D, returns: R.map((x) => x * 0.5) }], thresholds: { minYears: 1 } } }), res);
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.total, 2);
  assert.equal(res.body.thresholds.minYears, 1);
  reset();
});

test('rate limit for open access', async () => {
  reset();
  let last;
  for (let i = 0; i < 22; i++) { last = fakeRes(); await handler(req('/api/verify', { method: 'POST', headers: { 'x-forwarded-for': '9.9.9.9' }, body: { nope: 1 } }), last); }
  assert.equal(last.statusCode, 429);
});

test('signed summaries: badge shows the verdict only when the signature matches', async () => {
  reset();
  process.env.VERIFY_SIGNING_SECRET = 'test-secret';
  const tok = signSummary({ id: 'cv-1', verdict: 'verified', label: 'Verified', score: 88 });
  assert.equal(readToken(tok).signed, true);
  const forged = tok.split('.')[0].slice(0, -2) + 'xx.' + tok.split('.')[1];
  assert.equal(readToken(forged).signed, false);
  let res = fakeRes();
  await handler(req(`/api/verify?badge=${tok}`), res);
  assert.match(res.raw, /Verified 88/);
  assert.equal(res.headers['content-type'], 'image/svg+xml; charset=utf-8');
  const fake = Buffer.from(JSON.stringify({ verdict: 'verified', label: 'Verified', score: 99 })).toString('base64url') + '.bad';
  res = fakeRes();
  await handler(req(`/api/verify?badge=${fake}`), res);
  assert.match(res.raw, /unsigned/);
  reset();
});

test('certificate summary: signed tokens carry haircut and challenge figures; edited tokens are not signed', async () => {
  process.env.VERIFY_SIGNING_SECRET = 'test-secret';
  const { signSummary, readToken } = await import('../api/verify.js');
  const { verify, publicSummary } = await import('../verify.js');
  const { sampleCsv } = await import('../ui/verify-samples.js');
  const s = sampleCsv('honest');
  const sum = publicSummary(verify({ csv: s.csv }, s.meta));
  assert.ok(sum.haircutSharpe != null && sum.challengePass != null && Array.isArray(sum.flags));
  const tok = signSummary(sum);
  assert.equal(readToken(tok).signed, true);
  const [body, mac] = tok.split('.');
  const edited = Buffer.from(JSON.stringify({ ...sum, score: 99 })).toString('base64url');
  assert.equal(readToken(`${edited}.${mac}`).signed, false);
  assert.equal(readToken(body).signed, false);
});
