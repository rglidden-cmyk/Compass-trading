// Product analytics for Compass: the event vocabulary, input cleaning, and the founder metrics summary.
// Pure (no DOM, no network) so the same rules run in the browser, the API and the tests.
//
// Privacy rules (docs/startup/PRODUCT_METRICS.md):
// - Visitors are identified only by a random id generated in their browser. No names, emails, IPs or tickers
//   are stored with events. The browser does not send events when Do Not Track is on or the visitor opts out.
// - Only names in EVENTS are accepted and only the props listed for each name are kept.

/** Accepted events and the props each may carry. */
export const EVENTS = {
  app_open: ['mode', 'data', 'src', 'ref'], // data: 'alpaca' | 'demo'; src: ?src= campaign slug; ref: referrer bucket
  panel_open: ['code'],                  // which function was opened (BT, PLAB, ...)
  counsel_read: ['data'],                // a counsel read finished for a symbol
  backtest_run: ['strategy', 'data'],    // Strategy Lab single backtest
  optimize_run: ['strategy', 'data'],    // Strategy Lab walk-forward optimizer
  multi_run: ['strategy', 'data'],       // Strategy Lab run across the watchlist
  portfolio_backtest_run: ['data'],      // Portfolio Lab
  scan_run: ['data'],                    // counsel scan across the watchlist
  regime_run: ['data'],                  // market regime panel computed
  evidence_report_run: ['source'],       // EVID: evidence report on the user's own returns (source: file | paste | sample)
  ask_sent: [],                          // ASK question sent
  experiment_reproduced: [],             // Research log reproduce check
  experiment_exported: [],
  evidence_report_error: ['source'],     // the report could not be built (bad file or data): workflow completion
  evidence_saved: [],                    // a report was saved to the research log
  result_shared: [],                     // copied a share link (summary only)
  shared_view_open: [],                  // someone opened a shared summary link
  tour_done: [],
  investigation_started: [],
  investigation_concluded: [],                         // finished the guided tour (onboarding completion)
  feedback_sent: ['rating'],
  verify_open: ['ref'],                  // Compass Verify page opened
  verify_run: ['source'],                // one strategy verified (source: file | sample)
  verify_batch_run: ['source'],          // a batch screen ran (firms)
  verify_exported: [],                   // a report or screen was downloaded
  verify_registered: [],                 // a strategy was registered for forward tracking
  verify_tracked: [],                    // live returns were appended to a tracked strategy
};

/** Delivering value: a report on the user's own returns (not the sample), or a saved backtest. */
export const isValue = (e) => ((e.name === 'evidence_report_run' || e.name === 'verify_run' || e.name === 'verify_batch_run') && e.props?.source !== 'sample') || e.name === 'backtest_run' || e.name === 'portfolio_backtest_run';

/** Events that count as doing research: the basis of the north star metric. */
/** The activation event(s). */
export const ACTIVATION_EVENTS = new Set(['evidence_report_run', 'backtest_run', 'portfolio_backtest_run', 'verify_run', 'verify_batch_run']);

export const RESEARCH_EVENTS = new Set([
  'evidence_report_run', 'verify_run', 'verify_batch_run', 'verify_tracked', 'counsel_read', 'backtest_run', 'optimize_run', 'multi_run', 'portfolio_backtest_run', 'scan_run', 'ask_sent', 'experiment_reproduced',
]);

const ID_RE = /^[a-z0-9]{16,40}$/;
/** Referrers are reduced to a bucket in the browser; the full URL is never sent. */
export const REF_BUCKETS = ['none', 'internal', 'search', 'reddit', 'github', 'hn', 'social', 'quant', 'other'];

/** Bucket a referrer host (browser side). */
export function refBucket(host, ownHost = '') {
  const h = String(host || '').toLowerCase();
  if (!h) return 'none';
  if (ownHost && h === ownHost.toLowerCase()) return 'internal';
  if (/(^|\.)(google|bing|duckduckgo|yahoo|ecosia|brave|kagi)\./.test(h)) return 'search';
  if (/(^|\.)reddit\.com$/.test(h)) return 'reddit';
  if (/(^|\.)github\.com$/.test(h)) return 'github';
  if (/news\.ycombinator\.com$/.test(h)) return 'hn';
  if (/(^|\.)(x|twitter|t|linkedin|facebook|youtube|discord|discordapp)\.(com|co|gg)$/.test(h)) return 'social';
  if (/(^|\.)(quantconnect|quantopian|elitetrader|wilmott)\.com$/.test(h)) return 'quant';
  return 'other';
}
const PROP_RULES = {
  mode: (v) => (['simple', 'chart', 'terminal'].includes(v) ? v : undefined),
  data: (v) => (['alpaca', 'demo'].includes(v) ? v : undefined),
  code: (v) => (typeof v === 'string' && /^[A-Z]{1,8}$/.test(v) ? v : undefined),
  strategy: (v) => (typeof v === 'string' && /^[A-Za-z0-9]{1,24}$/.test(v) ? v : undefined),
  src: (v) => (typeof v === 'string' && /^[a-z0-9-]{1,24}$/.test(v) ? v : undefined),
  ref: (v) => (REF_BUCKETS.includes(v) ? v : undefined),
  source: (v) => (['file', 'paste', 'sample'].includes(v) ? v : undefined),
  rating: (v) => (Number.isInteger(v) && v >= 1 && v <= 5 ? v : undefined),
};

/** Returns a clean event { id, name, ts, props } or null if it is not acceptable. ts is set by the server. */
export function cleanEvent(raw, now = Date.now(), env = 'production') {
  if (!raw || typeof raw !== 'object') return null;
  const { id, name } = raw;
  if (typeof id !== 'string' || !ID_RE.test(id) || !Object.hasOwn(EVENTS, name)) return null;
  const props = {};
  for (const k of EVENTS[name]) {
    const v = PROP_RULES[k](raw.props?.[k]);
    if (v !== undefined) props[k] = v;
  }
  return { id, name, ts: now, env: env === 'development' ? 'development' : 'production', props };
}

/** Returns clean feedback or null. Text is trimmed and capped; contact is optional and only kept if given. */
export function cleanFeedback(raw, now = Date.now()) {
  if (!raw || typeof raw !== 'object') return null;
  const text = typeof raw.text === 'string' ? raw.text.replace(/[\u0000-\u0008\u000b-\u001f]/g, '').trim().slice(0, 2000) : '';
  const rating = PROP_RULES.rating(raw.rating);
  const kind = ['bug', 'idea', 'praise', 'confusing', 'other'].includes(raw.kind) ? raw.kind : 'other';
  if (!text && rating === undefined) return null;
  const out = { ts: now, kind, text };
  if (rating !== undefined) out.rating = rating;
  if (typeof raw.id === 'string' && ID_RE.test(raw.id)) out.id = raw.id;
  if (typeof raw.code === 'string' && /^[A-Z]{1,8}$/.test(raw.code)) out.code = raw.code;
  const contact = typeof raw.contact === 'string' ? raw.contact.trim().slice(0, 200) : '';
  if (contact) out.contact = contact;
  return out;
}

const DAY = 86400000;
const median = (xs) => { if (!xs.length) return null; const s = [...xs].sort((a, b) => a - b); const m = s.length >> 1; return Math.round((s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2) * 10) / 10; };
/** ISO week start (Monday 00:00 UTC) for a timestamp. */
export function weekStart(ts) {
  const d = new Date(ts);
  const day = (d.getUTCDay() + 6) % 7;
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - day * DAY;
}

/**
 * Founder metrics from a list of clean events (and optional feedback). Definitions (docs/startup/PRODUCT_METRICS.md):
 * - Environment: only production events count unless `env` is 'development' or 'all' (directive 13.8).
 * - Research user (week W): a visitor with at least one research event in W.
 * - Weekly Retained Research User (north star, week W): research events in both W and W-1.
 * - Activation: reached the core workflow (any evidence report, including the sample, or a lab backtest).
 * - First value: an evidence report on their own returns (file or paste) or a saved lab backtest.
 * - Return: any event on a later UTC day than the first. Repeated value: value events in two or more ISO weeks.
 * - Recommendation: copied a share link or left feedback rated 4–5. Payment: not offered yet (null).
 * - D1 / D7 / D30: share of eligible visitors active on day 1, days 7–13, days 30–59 after their first day.
 */
export function summarize(events, feedback = [], { weeks = 8, now = Date.now(), env = 'production' } = {}) {
  const evs = env === 'all' ? events : events.filter((e) => (e.env || 'production') === env);
  const byUser = new Map();
  const featureCounts = {};
  let demo = 0, live = 0;
  for (const e of evs) {
    if (!byUser.has(e.id)) byUser.set(e.id, []);
    byUser.get(e.id).push(e);
    const key = e.name === 'panel_open' ? `panel:${e.props?.code || '?'}` : e.name;
    featureCounts[key] = (featureCounts[key] || 0) + 1;
    if (e.props?.data === 'demo') demo++; else if (e.props?.data === 'alpaca') live++;
  }
  const dayOf = (ts) => Math.floor(ts / DAY);
  const thisWeek = weekStart(now);
  const weekList = Array.from({ length: weeks }, (_, i) => thisWeek - (weeks - 1 - i) * 7 * DAY);
  const researchWeeks = new Map();
  const ratedHigh = new Set(feedback.filter((f) => f.rating >= 4 && f.id).map((f) => f.id));
  const f = { visitors: 0, activated: 0, firstValue: 0, returned: 0, repeatedValue: 0, recommended: 0 };
  let sawCounsel = 0, returnedLaterWeek = 0, onboarded = 0, repeatSessions = 0;
  const toActivation = [], toValue = [];
  const ret = { d1: [0, 0], d7: [0, 0], d30: [0, 0] };
  const channels = {};
  const cohorts = new Map(); // week -> { size, active: [counts by week offset] }
  const monthCohorts = new Map();
  for (const [id, list] of byUser) {
    list.sort((a, b) => a.ts - b.ts);
    const first = list[0].ts, fd = dayOf(first);
    f.visitors++;
    const ws = new Set();
    for (const e of list) if (RESEARCH_EVENTS.has(e.name)) ws.add(weekStart(e.ts));
    researchWeeks.set(id, ws);
    const act = list.find((e) => ACTIVATION_EVENTS.has(e.name));
    if (act) { f.activated++; toActivation.push((act.ts - first) / 60000); }
    const vals = list.filter(isValue);
    if (vals.length) { f.firstValue++; toValue.push((vals[0].ts - first) / 60000); }
    const days = new Set(list.map((e) => dayOf(e.ts)));
    if ([...days].some((d) => d > fd)) f.returned++;
    if (new Set(vals.map((e) => weekStart(e.ts))).size >= 2) f.repeatedValue++;
    if (list.some((e) => e.name === 'result_shared') || ratedHigh.has(id)) f.recommended++;
    if (list.some((e) => e.name === 'counsel_read')) sawCounsel++;
    if (list.some((e) => e.name === 'tour_done')) onboarded++;
    if (new Set(list.filter((e) => e.name === 'app_open').map((e) => dayOf(e.ts))).size >= 2) repeatSessions++;
    if ([...ws].some((w) => w > weekStart(first))) returnedLaterWeek++;
    // Day-N retention (only visitors old enough to be measured)
    const age = dayOf(now) - fd;
    const activeIn = (a, b) => [...days].some((d) => d - fd >= a && d - fd <= b);
    if (age >= 1) { ret.d1[1]++; if (activeIn(1, 1)) ret.d1[0]++; }
    if (age >= 13) { ret.d7[1]++; if (activeIn(7, 13)) ret.d7[0]++; }
    if (age >= 59) { ret.d30[1]++; if (activeIn(30, 59)) ret.d30[0]++; }
    // Acquisition: the first app_open's src/ref
    const open = list.find((e) => e.name === 'app_open');
    const ch = open?.props?.src ? `src:${open.props.src}` : `ref:${open?.props?.ref || 'unknown'}`;
    channels[ch] ||= { visitors: 0, activated: 0, firstValue: 0 };
    channels[ch].visitors++; if (act) channels[ch].activated++; if (vals.length) channels[ch].firstValue++;
    // Weekly cohorts by first week; share doing research in week +k
    const cw = weekStart(first);
    if (!cohorts.has(cw)) cohorts.set(cw, { size: 0, active: Array(6).fill(0) });
    const c = cohorts.get(cw); c.size++;
    for (let k = 0; k < 6; k++) if (ws.has(cw + k * 7 * DAY)) c.active[k]++;
    const fm = new Date(first); const mKey = `${fm.getUTCFullYear()}-${String(fm.getUTCMonth() + 1).padStart(2, '0')}`;
    if (!monthCohorts.has(mKey)) monthCohorts.set(mKey, { size: 0, active: Array(3).fill(0) });
    const mc = monthCohorts.get(mKey); mc.size++;
    const months = new Set(list.filter((e) => RESEARCH_EVENTS.has(e.name)).map((e) => { const d = new Date(e.ts); return (d.getUTCFullYear() - fm.getUTCFullYear()) * 12 + d.getUTCMonth() - fm.getUTCMonth(); }));
    for (let k = 0; k < 3; k++) if (months.has(k)) mc.active[k]++;
  }
  const weekly = weekList.map((w) => {
    let researchUsers = 0, retained = 0, newUsers = 0;
    for (const [id, ws2] of researchWeeks) {
      if (ws2.has(w)) { researchUsers++; if (ws2.has(w - 7 * DAY)) retained++; }
      if (weekStart(byUser.get(id)[0].ts) === w) newUsers++;
    }
    return { week: new Date(w).toISOString().slice(0, 10), newVisitors: newUsers, researchUsers, retainedResearchUsers: retained };
  });
  const users = byUser.size;
  const activeSince = (ms) => [...byUser.values()].filter((l) => l.some((e) => e.ts > now - ms)).length;
  const researchSince = (ms) => [...byUser.values()].filter((l) => l.some((e) => e.ts > now - ms && RESEARCH_EVENTS.has(e.name))).length;
  const count = (name, ms = Infinity) => evs.filter((e) => e.name === name && e.ts > now - ms).length;
  const ratings = feedback.map((x) => x.rating).filter(Number.isInteger);
  const pct = (n, d = users) => (d ? Math.round((n / d) * 1000) / 10 : 0);
  const steps = [['visit', f.visitors], ['signup', null], ['activation', f.activated], ['firstValue', f.firstValue], ['return', f.returned], ['repeatedValue', f.repeatedValue], ['recommendation', f.recommended], ['payment', null]];
  let worst = null, prev = null;
  for (const [name, n] of steps) {
    if (n == null) continue;
    if (prev && prev[1] > 0) { const conv = n / prev[1]; if (!worst || conv < worst.conversion) worst = { from: prev[0], to: name, conversion: Math.round(conv * 1000) / 10 }; }
    prev = [name, n];
  }
  const runs = count('evidence_report_run'), errs = count('evidence_report_error');
  return {
    generatedAt: new Date(now).toISOString(),
    environment: env,
    caveat: users < 30 ? 'Fewer than 30 visitors: treat every rate as anecdote, not evidence.' : null,
    northStar: { name: 'Weekly Retained Research Users', thisWeek: weekly.at(-1)?.retainedResearchUsers ?? 0 },
    visitors: users,
    events: evs.length,
    acquisition: { note: 'No accounts, so there are no signups; visitors are browsers.', channels: Object.fromEntries(Object.entries(channels).sort((a, b) => b[1].visitors - a[1].visitors)) },
    activation: {
      event: 'reached the core workflow (evidence report incl. sample, or a lab backtest)', activated: f.activated, ratePct: pct(f.activated), medianMinutesToActivation: median(toActivation),
      firstValue: f.firstValue, firstValueRatePct: pct(f.firstValue), medianMinutesToFirstValue: median(toValue),
      onboardingCompletedPct: pct(onboarded), workflowCompletionPct: runs + errs ? pct(runs, runs + errs) : null,
    },
    engagement: {
      wau: activeSince(7 * DAY), mau: activeSince(30 * DAY), researchWau: researchSince(7 * DAY), researchMau: researchSince(30 * DAY),
      coreWorkflows7d: evs.filter((e) => isValue(e) && e.ts > now - 7 * DAY).length, savedResearch: count('evidence_saved') + count('backtest_run') + count('portfolio_backtest_run'),
      repeatSessionVisitors: repeatSessions, shares: count('result_shared'), sharedViews: count('shared_view_open'),
    },
    retention: {
      d1: { pct: pct(...ret.d1), eligible: ret.d1[1] }, d7: { pct: pct(...ret.d7), eligible: ret.d7[1] }, d30: { pct: pct(...ret.d30), eligible: ret.d30[1] },
      weeklyCohorts: [...cohorts].sort((a, b) => a[0] - b[0]).slice(-8).map(([w, c]) => ({ week: new Date(w).toISOString().slice(0, 10), size: c.size, researchPctByWeek: c.active.map((n) => pct(n, c.size)) })),
      monthlyCohorts: [...monthCohorts].sort().slice(-6).map(([m, c]) => ({ month: m, size: c.size, researchPctByMonth: c.active.map((n) => pct(n, c.size)) })),
    },
    funnel: { visitors: users, readCounsel: sawCounsel, ranBacktest: f.activated, returnedLaterWeek },
    productFunnel: { steps: Object.fromEntries(steps), largestDropOff: worst },
    weekly,
    features: Object.fromEntries(Object.entries(featureCounts).sort((a, b) => b[1] - a[1])),
    dataSource: { demoEvents: demo, liveEvents: live },
    feedback: {
      count: feedback.length,
      avgRating: ratings.length ? Math.round((ratings.reduce((a, b) => a + b, 0) / ratings.length) * 10) / 10 : null,
      latest: feedback.slice(-20).reverse(),
    },
  };
}
