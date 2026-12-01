// Automatic practice detection for the Academy. Pure: no DOM.
// The app reports what the learner actually did; practiceDone() decides whether a week's practice task is met.
import { COURSE } from './training.js';

export function newPracticeEvents() {
  return { orders: { market: 0, limit: 0, stop: 0 }, rangesSeen: [], drillWindow: {}, backtests: [], notedTrades: 0, replaysDone: [] };
}

/**
 * Reducer: returns a new events object. Actions:
 * { type: 'order', kind: 'market'|'limit'|'stop' }   { type: 'range', range }
 * { type: 'drill', id, ok }   { type: 'backtest', key, split?, multi? }
 * { type: 'notes', count }    { type: 'replay', scenario }
 */
export function practiceEvents(events, a) {
  const e = structuredClone({ ...newPracticeEvents(), ...(events || {}) });
  if (a.type === 'order' && a.kind in e.orders) e.orders[a.kind] += 1;
  if (a.type === 'range' && a.range && !e.rangesSeen.includes(a.range)) e.rangesSeen = [...e.rangesSeen, a.range].slice(-10);
  if (a.type === 'drill' && a.id) e.drillWindow[a.id] = [...(e.drillWindow[a.id] || []), !!a.ok].slice(-10);
  if (a.type === 'backtest' && a.key) e.backtests = [...e.backtests, { key: a.key, split: !!a.split, multi: !!a.multi }].slice(-50);
  if (a.type === 'notes') e.notedTrades = Math.max(0, Number(a.count) || 0);
  if (a.type === 'replay' && a.scenario && !e.replaysDone.includes(a.scenario)) e.replaysDone = [...e.replaysDone, a.scenario];
  return e;
}

const DRILL_WEEKS = { 2: 1, 3: 1, 9: 1, 10: 1 };
const BT_WEEKS = { 4: 1, 5: 1, 6: 1 };

/** True when the real events satisfy week `week`'s practice task (week is 0-based, like COURSE). */
export function practiceDone(week, events) {
  const e = { ...newPracticeEvents(), ...(events || {}) };
  const p = COURSE[week]?.practice;
  if (!p) return false;
  if (week === 0) return e.orders.market > 0 && e.orders.limit > 0 && e.orders.stop > 0;
  if (week === 1) return e.rangesSeen.length >= 3;
  if (DRILL_WEEKS[week]) { const w = e.drillWindow[p.drill] || []; return w.length >= 10 && w.filter(Boolean).length >= 8; }
  if (BT_WEEKS[week]) {
    const runs = e.backtests.filter((b) => b.key === p.strategy);
    if (week !== 6) return runs.length > 0;
    return runs.some((b) => b.split) && runs.some((b) => b.multi);
  }
  if (week === 7) return e.notedTrades >= 3;
  if (week === 8 || week === 11) return e.replaysDone.includes(p.scenario);
  return false;
}

/** How a week's practice is detected, in plain words for the Academy card. */
export function practiceRule(week) {
  const p = COURSE[week]?.practice || {};
  if (week === 0) return 'Ticks itself when you have placed a market, a limit and a stop order.';
  if (week === 1) return 'Ticks itself when you have viewed a chart in 3 different ranges.';
  if (DRILL_WEEKS[week]) return 'Ticks itself when you get 8 of your last 10 answers right in this drill.';
  if (week === 6) return 'Ticks itself when you run the golden cross and then test it on 10 stocks.';
  if (BT_WEEKS[week]) return 'Ticks itself when you run this backtest.';
  if (week === 7) return 'Ticks itself when 3 of your trades have a journal note.';
  if (p.scenario) return 'Ticks itself when you finish this scenario replay.';
  return '';
}
