import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanEvent, cleanFeedback, summarize, weekStart, EVENTS } from '../productmetrics.js';
import handler, { _reset, adminOk, rateOk } from '../api/event.js';

const ID = 'abcdefghijklmnop1234';
const DAY = 86400000;

test('cleanEvent keeps only known names, valid ids and allowed props', () => {
  assert.equal(cleanEvent({ id: ID, name: 'not_a_thing' }), null);
  assert.equal(cleanEvent({ id: 'short', name: 'app_open' }), null);
  assert.equal(cleanEvent({ id: 'Has Spaces And Caps!!', name: 'app_open' }), null);
  const e = cleanEvent({ id: ID, name: 'backtest_run', props: { strategy: 'smaCross', data: 'demo', symbol: 'AAPL', email: 'x@y.z' } }, 5);
  assert.deepEqual(e, { id: ID, name: 'backtest_run', ts: 5, env: 'production', props: { strategy: 'smaCross', data: 'demo' } });
  assert.equal(cleanEvent({ id: ID, name: 'app_open' }, 1, 'development').env, 'development');
  assert.deepEqual(cleanEvent({ id: ID, name: 'panel_open', props: { code: '<script>' } }).props, {});
  for (const props of Object.values(EVENTS)) assert.ok(!props.includes('symbol'), 'no event may carry a ticker');
});

test('cleanFeedback needs a rating or text, caps text and drops control characters', () => {
  assert.equal(cleanFeedback({}), null);
  assert.equal(cleanFeedback({ rating: 9 }), null);
  const f = cleanFeedback({ rating: 4, kind: 'weird', text: 'a\u0001b'.padEnd(3000, 'x'), contact: '  me@x.io ' }, 1);
  assert.equal(f.rating, 4);
  assert.equal(f.kind, 'other');
  assert.equal(f.text.length, 2000);
  assert.ok(!f.text.includes('\u0001'));
  assert.equal(f.contact, 'me@x.io');
  assert.equal(cleanFeedback({ text: 'hi' }).contact, undefined);
});

test('weekStart is Monday 00:00 UTC', () => {
  assert.equal(new Date(weekStart(Date.UTC(2026, 11, 3, 15))).toISOString(), '2026-11-30T00:00:00.000Z'); // Thu -> Mon
  assert.equal(new Date(weekStart(Date.UTC(2026, 10, 30))).toISOString(), '2026-11-30T00:00:00.000Z');
});

test('summarize computes north star, activation and funnel from definitions', () => {
  const now = Date.UTC(2026, 11, 2, 12); // Wed, week of Nov 30
  const last = now - 7 * DAY;
  const ev = (id, name, ts, props = {}) => ({ id, name, ts, props });
  const A = 'a'.repeat(16), B = 'b'.repeat(16), C = 'c'.repeat(16);
  const events = [
    // A: research last week and this week, two kinds -> retained + activated + returned
    ev(A, 'app_open', last), ev(A, 'counsel_read', last + 1000, { data: 'demo' }), ev(A, 'backtest_run', last + 2000, { data: 'demo' }), ev(A, 'backtest_run', now),
    // B: only this week, counsel only -> research user, not retained, not activated
    ev(B, 'app_open', now), ev(B, 'counsel_read', now, { data: 'alpaca' }),
    // C: opened, never researched
    ev(C, 'app_open', now), ev(C, 'panel_open', now, { code: 'BT' }),
  ];
  const s = summarize(events, [{ rating: 4 }, { rating: 5 }, { text: 'x' }], { now, weeks: 2 });
  assert.equal(s.visitors, 3);
  assert.equal(s.northStar.thisWeek, 1);
  assert.deepEqual(s.weekly.map((w) => [w.researchUsers, w.retainedResearchUsers, w.newVisitors]), [[1, 0, 1], [2, 1, 2]]);
  assert.equal(s.activation.activated, 1);
  assert.equal(s.activation.ratePct, 33.3);
  assert.equal(s.activation.medianMinutesToActivation, 0); // 2 seconds, rounded to 0.1 min
  assert.deepEqual(s.funnel, { visitors: 3, readCounsel: 2, ranBacktest: 1, returnedLaterWeek: 1 });
  assert.equal(s.features['panel:BT'], 1);
  assert.deepEqual(s.dataSource, { demoEvents: 2, liveEvents: 1 });
  assert.equal(s.feedback.avgRating, 4.5);
  assert.match(s.caveat, /anecdote/);
});

function call(method, body, headers = {}) {
  return new Promise((resolve) => {
    const res = { statusCode: 0, headers: {}, setHeader(k, v) { this.headers[k] = v; }, end(b) { resolve({ status: this.statusCode, body: JSON.parse(b) }); } };
    handler({ method, body, headers, socket: { remoteAddress: '1.2.3.4' } }, res);
  });
}

test('/api/event stores events and feedback; metrics need the admin token', async () => {
  _reset();
  delete process.env.UPSTASH_REDIS_REST_URL;
  delete process.env.ADMIN_TOKEN;
  assert.equal((await call('POST', { id: ID, name: 'nope' })).status, 400);
  assert.equal((await call('POST', JSON.stringify({ id: ID, name: 'app_open' }))).status, 200); // text body (sendBeacon / Vercel)
  assert.equal((await call('POST', { id: ID, name: 'backtest_run', props: { strategy: 'rsi' } })).status, 200);
  assert.equal((await call('POST', { type: 'feedback', rating: 5, text: 'useful' })).status, 200);
  assert.equal((await call('POST', { type: 'feedback' })).status, 400);
  assert.equal((await call('GET')).status, 404); // off without ADMIN_TOKEN
  process.env.ADMIN_TOKEN = 'x'.repeat(24);
  assert.equal((await call('GET', null, { authorization: 'Bearer wrong' })).status, 401);
  const ok = await call('GET', null, { authorization: `Bearer ${'x'.repeat(24)}` });
  assert.equal(ok.status, 200);
  assert.equal(ok.body.store, 'memory');
  assert.equal(ok.body.visitors, 1);
  assert.equal(ok.body.feedback.count, 1);
  assert.equal((await call('PUT', {})).status, 405);
  delete process.env.ADMIN_TOKEN;
});

test('admin token must be long; rate limit trips after 60 a minute', () => {
  process.env.ADMIN_TOKEN = 'short';
  assert.equal(adminOk('Bearer short'), false);
  delete process.env.ADMIN_TOKEN;
  _reset();
  let ok = 0;
  for (let i = 0; i < 70; i++) if (rateOk('9.9.9.9', 120000)) ok++;
  assert.equal(ok, 60);
  assert.equal(rateOk('9.9.9.9', 180000), true); // next minute
});

test('directive metrics: env separation, acquisition, D1/D7/D30, cohorts, product funnel and its largest drop-off', async () => {
  const { refBucket } = await import('../productmetrics.js');
  const { analyticsEnv } = await import('../api/event.js');
  const now = Date.UTC(2026, 11, 2, 12);
  const ev = (id, name, ts, props = {}, env = 'production') => ({ id, name, ts, env, props });
  const A = 'a'.repeat(16), B = 'b'.repeat(16), C = 'c'.repeat(16), D = 'd'.repeat(16), DEV = 'e'.repeat(16);
  const t0 = now - 40 * DAY;
  const events = [
    ev(A, 'app_open', t0, { src: 'reddit-post', ref: 'reddit' }), ev(A, 'evidence_report_run', t0 + 60000, { source: 'file' }), ev(A, 'result_shared', t0 + 120000),
    ev(A, 'app_open', t0 + DAY), ev(A, 'evidence_report_run', t0 + 8 * DAY, { source: 'file' }), ev(A, 'evidence_report_run', t0 + 31 * DAY, { source: 'paste' }),
    ev(B, 'app_open', t0, { ref: 'search' }), ev(B, 'evidence_report_run', t0 + 30000, { source: 'sample' }), ev(B, 'evidence_report_error', t0 + 40000, { source: 'file' }),
    ev(C, 'app_open', now - DAY, { ref: 'none' }), ev(C, 'tour_done', now - DAY),
    ev(D, 'app_open', now, { ref: 'github' }), ev(D, 'backtest_run', now + 1000),
    ev(DEV, 'app_open', now, {}, 'development'), ev(DEV, 'evidence_report_run', now, { source: 'file' }, 'development'),
  ];
  const s = summarize(events, [{ id: B, rating: 5 }], { now });
  assert.equal(s.visitors, 4, 'development visitor excluded');
  assert.equal(summarize(events, [], { now, env: 'all' }).visitors, 5);
  assert.equal(summarize(events, [], { now, env: 'development' }).visitors, 1);
  assert.equal(s.acquisition.channels['src:reddit-post'].firstValue, 1);
  assert.equal(s.acquisition.channels['ref:search'].activated, 1);
  assert.equal(s.acquisition.channels['ref:search'].firstValue, 0, 'sample is not first value');
  assert.equal(s.activation.activated, 3);   // A (file), B (sample), D (backtest)
  assert.equal(s.activation.firstValue, 2);  // A, D
  assert.equal(s.activation.workflowCompletionPct, 80); // 4 runs (3 by A, 1 sample by B), 1 error
  assert.equal(s.activation.onboardingCompletedPct, 25);
  assert.deepEqual([s.retention.d1.eligible, s.retention.d1.pct], [3, 33.3]); // A,B,C eligible; A back on day 1
  assert.deepEqual([s.retention.d7.eligible, s.retention.d7.pct], [2, 50]);   // A,B; A on day 8
  assert.equal(s.retention.d30.eligible, 0); // nobody is 59+ days old
  assert.equal(s.productFunnel.steps.signup, null);
  assert.equal(s.productFunnel.steps.payment, null);
  assert.equal(s.productFunnel.steps.repeatedValue, 1); // A has value in 3 different weeks
  assert.equal(s.productFunnel.steps.recommendation, 2); // A shared, B rated 5
  assert.ok(s.productFunnel.largestDropOff && typeof s.productFunnel.largestDropOff.conversion === 'number');
  assert.equal(s.engagement.repeatSessionVisitors, 1);
  assert.equal(s.engagement.shares, 1);
  assert.ok(s.retention.weeklyCohorts.length >= 2);
  // Referrer buckets and environment detection
  assert.equal(refBucket('www.google.com'), 'search');
  assert.equal(refBucket('old.reddit.com'), 'reddit');
  assert.equal(refBucket(''), 'none');
  assert.equal(refBucket('compass.app', 'compass.app'), 'internal');
  assert.equal(refBucket('example.org'), 'other');
  delete process.env.VERCEL_ENV; delete process.env.ANALYTICS_ENV;
  assert.equal(analyticsEnv({ headers: { host: 'localhost:3000' } }), 'development');
  assert.equal(analyticsEnv({ headers: { host: 'compass.example.com' } }), 'production');
  process.env.VERCEL_ENV = 'preview';
  assert.equal(analyticsEnv({ headers: { host: 'compass.example.com' } }), 'development');
  delete process.env.VERCEL_ENV;
});
