// Text alternatives for charts: a one-sentence summary and data-table rows. Pure: no DOM.
// Bars are { t, o?, h?, l?, c, v? }; a line series can pass only { t, c }.

const dollars = (x) => (x < 0 ? '−$' : '$') + Math.abs(x).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const signedPct = (x) => (x > 0 ? '+' : x < 0 ? '−' : '') + Math.abs(x).toFixed(2) + '%';
const day = (b) => String(b.t).slice(0, 10);

/**
 * One plain-English sentence describing a price or value chart.
 * opts: name ("AAPL price"), when(bar, index) -> label for a bar, fmt(number) -> text.
 */
export function chartSummary(bars, { name = 'Chart', when = day, fmt = dollars } = {}) {
  const list = (bars || []).filter((b) => b && Number.isFinite(b.c));
  if (!list.length) return `${name}: no data to show.`;
  const first = list[0], last = list.at(-1);
  const start = Number.isFinite(first.o) ? first.o : first.c;
  let hi = list[0], lo = list[0];
  for (const b of list) {
    if ((b.h ?? b.c) > (hi.h ?? hi.c)) hi = b;
    if ((b.l ?? b.c) < (lo.l ?? lo.c)) lo = b;
  }
  const i = (b) => list.indexOf(b);
  const change = start ? ((last.c / start) - 1) * 100 : 0;
  const n = list.length;
  return `${name}, ${n} ${n === 1 ? 'point' : 'points'} from ${when(first, 0)} to ${when(last, n - 1)}. `
    + `Started at ${fmt(start)} and ended at ${fmt(last.c)} (${signedPct(change)}). `
    + `High ${fmt(hi.h ?? hi.c)} on ${when(hi, i(hi))}; low ${fmt(lo.l ?? lo.c)} on ${when(lo, i(lo))}.`;
}

/** The most recent `max` rows for a data table, newest first, as display strings. */
export function chartRows(bars, { when = day, fmt = (x) => x.toFixed(2), max = 250 } = {}) {
  const list = (bars || []).filter((b) => b && Number.isFinite(b.c));
  const from = Math.max(0, list.length - max);
  const rows = [];
  for (let k = list.length - 1; k >= from; k--) {
    const b = list[k];
    rows.push(Number.isFinite(b.o)
      ? [when(b, k), fmt(b.o), fmt(b.h), fmt(b.l), fmt(b.c), Number.isFinite(b.v) ? Math.round(b.v).toLocaleString('en-US') : '']
      : [when(b, k), fmt(b.c)]);
  }
  return { rows, total: list.length, shown: rows.length, ohlc: list.length ? Number.isFinite(list[0].o) : true };
}
