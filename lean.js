// Reads the JSON file that QuantConnect saves with "Download Results" (and that its open-source engine, LEAN, writes): the
// account's value and the benchmark, through the whole backtest. Better than a list of trades, because it includes open
// positions, fees and the real starting balance. Pure: no DOM, no network.

const HOUR = 3600, DAY = 86400;
const pick = (o, name) => { // LEAN has written both "charts" and "Charts"
  if (!o || typeof o !== 'object') return undefined;
  const k = Object.keys(o).find((x) => x.toLowerCase() === name.toLowerCase());
  return k === undefined ? undefined : o[k];
};
/** One point as [seconds, value]. Written as [t, open, high, low, close], [t, value], {x, y} or a candle with names. */
function point(p) {
  const [t, v] = Array.isArray(p) ? [p[0], p.at(-1)] : [pick(p, 'x') ?? pick(p, 'time'), pick(p, 'y') ?? pick(p, 'close')];
  return t == null || v == null || !Number.isFinite(Number(t)) || !Number.isFinite(Number(v)) ? null : [Number(t), Number(v)];
}
const series = (charts, chart, name) => (pick(pick(pick(pick(charts, chart), 'series'), name), 'values') ?? []).map(point).filter(Boolean).sort((a, b) => a[0] - b[0]);
/**
 * The trading day a point belongs to. A day's last value is stamped at the midnight that ends it, in New York or UTC, so five
 * hours and a second are taken off first: Friday's close stays on Friday instead of landing on Saturday.
 */
const dayOf = (t) => Math.floor((t - 5 * HOUR - 1) / DAY);
const lastOfDay = (points) => new Map(points.map(([t, v]) => [dayOf(t), v]));
const iso = (d) => new Date(d * DAY * 1000).toISOString().slice(0, 10);
const weekend = (d) => { const w = (d + 4) % 7; return w === 0 || w === 6; };
const how = 'In QuantConnect, open the backtest, choose the Overview tab, then “Download Results”.';

/** { csv, notes } with daily returns (and the benchmark's), or { error: { what, how } }. */
export function leanResult(text) {
  let j; try { j = JSON.parse(String(text).replace(/^\uFEFF/, '')); } catch { return { error: { what: 'This looks like a JSON file, but it is damaged or cut short.', how: `Download it again. ${how}` } }; }
  const root = pick(j, 'backtest') ?? pick(j, 'live') ?? j, charts = pick(root, 'charts');
  if (!charts) return { error: { what: 'This JSON file is not a QuantConnect result, or a table with a date and a return in each row.', how: `Save the returns as CSV instead. ${how}` } };
  const equity = lastOfDay(series(charts, 'Strategy Equity', 'Equity'));
  let days = [...equity.keys()];
  if (days.length < 3) return { error: { what: 'This QuantConnect file has no daily account values in it.', how: `It needs the “Strategy Equity” chart. ${how}` } };
  if (days.some((d) => !(equity.get(d) > 0))) return { error: { what: `The account reaches zero on ${iso(days.find((d) => !(equity.get(d) > 0)))}, so there are no returns after it.`, how: 'A strategy that loses everything has no edge to check.' } };
  const notes = [];
  // A market that shuts at weekends has the same value repeated there, which is not a trading day.
  const quiet = days.every((d, i) => !weekend(d) || i === 0 || equity.get(d) === equity.get(days[i - 1]));
  if (quiet) days = days.filter((d, i) => i === 0 || !weekend(d));

  const bench = lastOfDay(series(charts, 'Benchmark', 'Benchmark')), known = [...bench.keys()];
  let at = 0, last = null;
  const market = days.map((d) => { while (at < known.length && known[at] <= d) last = bench.get(known[at++]); return last; });
  const usable = new Set(market.filter((x) => x > 0)).size > 2;
  const change = (a, b) => (a > 0 && b > 0 ? (b / a - 1).toFixed(10) : '');
  const rows = days.slice(1).map((d, i) => [iso(d), change(equity.get(days[i]), equity.get(d)), ...(usable ? [change(market[i], market[i + 1])] : [])].join(','));

  const n = (x) => x.toLocaleString('en-US', { maximumFractionDigits: 0 }), first = equity.get(days[0]), end = equity.get(days.at(-1));
  notes.push(`Read as a QuantConnect result: ${n(rows.length)} daily returns from the account’s value, which went from ${n(first)} to ${n(end)}.`);
  notes.push(usable ? 'Compared with the benchmark in the file.' : 'The file has no usable benchmark, so the strategy is compared with cash.');
  // The file states its own final balance. If the chart stops short of it, the chart is not the whole backtest.
  const said = Number(String(pick(pick(root, 'statistics'), 'End Equity') ?? '').replace(/[$,\s]/g, ''));
  if (said > 0 && Math.abs(end / said - 1) > 0.01) notes.push(`Careful: the file says the account ended at ${n(said)}, but its chart ends at ${n(end)}, so part of the backtest may be missing.`);
  return { csv: [`date,strategy${usable ? ',benchmark' : ''}`, ...rows].join('\n'), notes };
}
