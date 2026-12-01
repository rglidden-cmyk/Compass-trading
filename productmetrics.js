// Product analytics for Compass: the event vocabulary, input cleaning, and the founder metrics summary.
// Pure (no DOM, no network) so the same rules run in the browser, the API and the tests.
//
// Privacy rules (docs/startup/PRODUCT_METRICS.md):
// - Visitors are identified only by a random id generated in their browser. No names, emails, IPs or tickers
//   are stored with events. The browser does not send events when Do Not Track is on or the visitor opts out.
// - Only names in EVENTS are accepted and only the props listed for each name are kept.

/** Accepted events and the props each may carry. */
export const EVENTS = {
  app_open: ['mode', 'data'],            // data: 'alpaca' | 'demo'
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
  feedback_sent: ['rating'],
};

/** Events that count as doing research: the basis of the north star metric. */
/** The activation event(s). */
export const ACTIVATION_EVENTS = new Set(['evidence_report_run', 'backtest_run', 'portfolio_backtest_run']);

export const RESEARCH_EVENTS = new Set([
  'evidence_report_run', 'counsel_read', 'backtest_run', 'optimize_run', 'multi_run', 'portfolio_backtest_run', 'scan_run', 'ask_sent', 'experiment_reproduced',
]);

const ID_RE = /^[a-z0-9]{16,40}$/;
const PROP_RULES = {
  mode: (v) => (['simple', 'chart', 'terminal'].includes(v) ? v : undefined),
  data: (v) => (['alpaca', 'demo'].includes(v) ? v : undefined),
  code: (v) => (typeof v === 'string' && /^[A-Z]{1,8}$/.test(v) ? v : undefined),
  strategy: (v) => (typeof v === 'string' && /^[A-Za-z0-9]{1,24}$/.test(v) ? v : undefined),
  source: (v) => (['file', 'paste', 'sample'].includes(v) ? v : undefined),
  rating: (v) => (Number.isInteger(v) && v >= 1 && v <= 5 ? v : undefined),
};

/** Returns a clean event { id, name, ts, props } or null if it is not acceptable. ts is set by the server. */
export function cleanEvent(raw, now = Date.now()) {
  if (!raw || typeof raw !== 'object') return null;
  const { id, name } = raw;
  if (typeof id !== 'string' || !ID_RE.test(id) || !Object.hasOwn(EVENTS, name)) return null;
  const props = {};
  for (const k of EVENTS[name]) {
    const v = PROP_RULES[k](raw.props?.[k]);
    if (v !== undefined) props[k] = v;
  }
  return { id, name, ts: now, props };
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
 * Founder metrics from a list of clean events (and optional feedback). Definitions:
 * - Research user (week W): a visitor with at least one research event in W.
 * - Weekly Retained Research User (north star, week W): research events in both W and W-1.
 * - Activated: got an evidence report on their own returns (EVID), or ran a backtest in Strategy Lab / Portfolio Lab
 *   (saved to the research log). See docs/startup/PRODUCT_METRICS.md.
 * - Time to activation: minutes from first event to first backtest (median over activated visitors).
 * - Funnel: visitors seen -> read a counsel -> ran a backtest -> came back in a later week to do research.
 */
export function summarize(events, feedback = [], { weeks = 8, now = Date.now() } = {}) {
  const byUser = new Map();
  const featureCounts = {};
  let demo = 0, live = 0;
  for (const e of events) {
    if (!byUser.has(e.id)) byUser.set(e.id, []);
    byUser.get(e.id).push(e);
    const key = e.name === 'panel_open' ? `panel:${e.props?.code || '?'}` : e.name;
    featureCounts[key] = (featureCounts[key] || 0) + 1;
    if (e.props?.data === 'demo') demo++; else if (e.props?.data === 'alpaca') live++;
  }
  const thisWeek = weekStart(now);
  const weekList = Array.from({ length: weeks }, (_, i) => thisWeek - (weeks - 1 - i) * 7 * DAY);
  const researchWeeks = new Map(); // id -> Set(weekStart)
  let activated = 0, sawCounsel = 0, ranBacktest = 0, returned = 0;
  const toActivation = [];
  for (const [id, list] of byUser) {
    list.sort((a, b) => a.ts - b.ts);
    const first = list[0].ts;
    const ws = new Set();
    for (const e of list) if (RESEARCH_EVENTS.has(e.name)) ws.add(weekStart(e.ts));
    researchWeeks.set(id, ws);
    const act = list.find((e) => ACTIVATION_EVENTS.has(e.name));
    if (act) { activated++; ranBacktest++; toActivation.push((act.ts - first) / 60000); }
    if (list.some((e) => e.name === 'counsel_read')) sawCounsel++;
    const firstWeek = weekStart(first);
    if ([...ws].some((w) => w > firstWeek)) returned++;
  }
  const weekly = weekList.map((w) => {
    let researchUsers = 0, retained = 0, newUsers = 0;
    for (const [id, ws] of researchWeeks) {
      if (ws.has(w)) { researchUsers++; if (ws.has(w - 7 * DAY)) retained++; }
      if (weekStart(byUser.get(id)[0].ts) === w) newUsers++;
    }
    return { week: new Date(w).toISOString().slice(0, 10), newVisitors: newUsers, researchUsers, retainedResearchUsers: retained };
  });
  const users = byUser.size;
  const ratings = feedback.map((f) => f.rating).filter(Number.isInteger);
  const pct = (n) => (users ? Math.round((n / users) * 1000) / 10 : 0);
  return {
    generatedAt: new Date(now).toISOString(),
    caveat: users < 30 ? 'Fewer than 30 visitors: treat every rate as anecdote, not evidence.' : null,
    northStar: { name: 'Weekly Retained Research Users', thisWeek: weekly.at(-1)?.retainedResearchUsers ?? 0 },
    visitors: users,
    events: events.length,
    activation: { event: 'evidence report on own returns, or a saved backtest', activated, ratePct: pct(activated), medianMinutesToActivation: median(toActivation) },
    funnel: { visitors: users, readCounsel: sawCounsel, ranBacktest, returnedLaterWeek: returned },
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
