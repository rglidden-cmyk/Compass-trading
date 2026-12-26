// What a list of closed trades says that daily returns can't: how much extra cost each trade could carry, how few
// trades made the profit, and how long a losing streak to expect. Pure: no DOM, no network, no clock; the same trades
// give the same answer (seeded). It never changes the verdict or the score.
import { mean, sd } from './risk.js';
import { rng } from './stats.js';

const DAY = 864e5;
const sharpe = (r, ppy) => { const s = sd(r); return s > 0 ? (mean(r) / s) * Math.sqrt(ppy) : 0; };
const sum = (a) => a.reduce((s, x) => s + x, 0);

/** Oldest first. Exports often list the newest trade first, so a file in falling order is turned round, not just sorted. */
export function inOrder(rows) {
  const falling = rows.length > 1 && rows[0].d > rows.at(-1).d;
  return (falling ? [...rows].reverse() : [...rows]).sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : 0));
}

/** Does this record run seven days a week (crypto)? Both weekend days have to be common: a Sunday open alone is not enough. */
export function everyDay(dates) {
  const on = [0, 0, 0, 0, 0, 0, 0];
  for (const d of dates) on[new Date(d).getUTCDay()]++;
  return on[0] > 0.1 * dates.length && on[6] > 0.1 * dates.length;
}

/**
 * Daily returns from closed trades: each day's profit over the equity it started with. Weekdays with no closed trade
 * count as 0%, and so do weekends when the trades themselves run seven days a week (`seven`). `extra` is a further cost taken from every trade. Returns { days, r, wiped } (wiped: the date the
 * account reached zero, when it did).
 */
export function dailyReturns(rows, accountSize, extra = 0, seven = everyDay([...new Set(rows.map((t) => t.d))])) {
  const byDay = new Map();
  for (const t of rows) byDay.set(t.d, (byDay.get(t.d) || 0) + t.pnl - extra);
  const dates = [...byDay.keys()].sort(), days = [], r = [];
  let eq = accountSize;
  for (let t = Date.parse(dates[0]); t <= Date.parse(dates.at(-1)); t += DAY) {
    const dt = new Date(t), d = dt.toISOString().slice(0, 10), wd = dt.getUTCDay();
    if (!seven && (wd === 0 || wd === 6) && !byDay.has(d)) continue;
    const pnl = byDay.get(d) || 0;
    if (eq + pnl <= 0) return { days, r, wiped: d };
    days.push(d); r.push(pnl / eq); eq += pnl;
  }
  return { days, r, wiped: null };
}

/** The longest run of losing trades in a row. A trade that broke even ends a run. */
export function longestLosing(pnl) {
  let run = 0, max = 0;
  for (const x of pnl) { run = x < 0 ? run + 1 : 0; if (run > max) max = run; }
  return max;
}

/** The same trades in other orders: the longest losing streak in the middle replay, and the one 1 in 20 go beyond. */
function streakRange(pnl, seed = 17) {
  const a = pnl.map((x) => (x < 0 ? -1 : 1)), rand = rng(seed), out = [];
  const replays = Math.max(100, Math.min(1000, Math.floor(3e6 / a.length)));
  for (let b = 0; b < replays; b++) {
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; }
    out.push(longestLosing(a));
  }
  out.sort((x, y) => x - y);
  return { replays, median: out[Math.floor(replays * 0.5)], high: out[Math.floor(replays * 0.95)] };
}

/** Bars of trade results with zero always on an edge. The end bars also hold the few results beyond them. */
function resultBars(pnl, want = 20) {
  const size = pnl.map(Math.abs).sort((a, b) => a - b), reach = size[Math.floor((size.length - 1) * 0.98)] || size.at(-1);
  if (!(reach > 0)) return null;
  const raw = (2 * reach) / want, mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((k) => k * mag).find((s) => s >= raw * 0.999);
  const lowest = Math.min(...size.length ? pnl.map((x) => Math.floor(x / step)) : [0]), k = Math.ceil(reach / step);
  const highest = Math.max(...pnl.map((x) => Math.floor(x / step)));
  const lo = Math.min(-1, Math.max(-k, lowest)), hi = Math.max(0, Math.min(k - 1, highest)), counts = new Array(hi - lo + 1).fill(0);
  for (const x of pnl) counts[Math.min(hi, Math.max(lo, Math.floor(x / step))) - lo]++;
  return { step, from: lo * step, counts, beyondLow: lowest < lo, beyondHigh: highest > hi };
}

/**
 * rows: [{ d: 'YYYY-MM-DD', pnl }], after the costs in the file. null under 10 trades. Money is in the file's currency.
 *   perTrade  the average result, which is also the extra cost per trade that would erase the profit
 *   toErase   how many of the best trades hold the whole profit (null when there is no profit)
 *   costs     profit and yearly Sharpe after a quarter, a half and three quarters of that room is spent
 */
export function tradeStats(rows, accountSize, ppy = 252) {
  if (!rows || rows.length < 10) return null;
  const pnl = inOrder(rows).map((t) => t.pnl), n = pnl.length, total = sum(pnl), perTrade = total / n;
  const wins = pnl.filter((x) => x > 0), losses = pnl.filter((x) => x < 0), best = [...wins].sort((a, b) => b - a);
  const avgWin = wins.length ? sum(wins) / wins.length : 0, avgLoss = losses.length ? -sum(losses) / losses.length : 0;
  let toErase = null;
  if (total > 0) { let left = total; toErase = 0; while (left > 0 && toErase < best.length) left -= best[toErase++]; }
  const drop = Math.min(5, best.length), after = (c) => {
    const x = dailyReturns(rows, accountSize, c);
    return { perTrade: c, profit: total - c * n, sharpe: x.wiped ? null : sharpe(x.r, ppy) };
  };
  return {
    n, total, perTrade, winRate: wins.length / n, avgWin, avgLoss,
    needWinRate: avgWin && avgLoss ? avgLoss / (avgWin + avgLoss) : null,
    best: { count: drop, profit: total - sum(best.slice(0, drop)) }, toErase,
    streak: { actual: longestLosing(pnl), ...streakRange(pnl) },
    costs: total > 0 ? [0, 0.25, 0.5, 0.75].map((k) => after(perTrade * k)) : null,
    bars: resultBars(pnl),
  };
}
