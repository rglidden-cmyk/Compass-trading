// How the forward paper record books one closed trading day for one book: the same accounting as the backtest engine
// (portfolio-trend.js), so the record measures each book the way its backtest did.
//   1. Yesterday's holdings earn today's price changes. Idle cash earns 0%, or a T-bill fund for books that hold
//      cash in one; anything borrowed above 100% invested pays financing for the days since the last booked close.
//   2. Moving to today's weights pays trading costs on every traded amount, as in the backtest: 5 basis points of
//      each unit traded unless the book sets its own.
// Records booked before 2026-12-09 left out step 2. No forward return day had been booked by then (the record held
// only its start day), so every booked return is net of costs. The record notes the first day it charged them.
// When the daily run misses days, the next entry covers all of them at once and says so (`days`, set when above 1).
// Such an entry is a real result, so it counts in totals and falls, but it is not one day's return: anything that
// treats returns as daily (Sharpe, volatility, the count of booked days) leaves it out. See isGap below.
// Pure: no network, no clock, no files.

export const PAPER_ACCOUNTING = Object.freeze({ version: 'book-2', declared: '2026-12-09', costBps: 5, financing: 0.05 });

/** Does this record entry cover more than one trading day? */
export const isGap = (entry) => (entry?.days ?? 1) > 1;

/** Single trading days booked: for one book (after its first entry), or for the whole record when no id is given. */
export const bookedDays = (entries, id) => (entries ?? []).filter((e) => !id || e.books?.[id]).slice(1).filter((e) => !isGap(e)).length;

/**
 * Do all funds have a price for the same latest day? series = { SYM: bars }, symbols = every fund that must be there.
 * Returns { day, late }: the latest day any fund has, and [{ symbol, last }] for each fund that stops before it (last is
 * null when the fund is missing). A late fund would be booked at 0% and its real move never counted.
 */
export function latestDay(series, symbols = Object.keys(series)) {
  const ends = symbols.map((symbol) => ({ symbol, last: series[symbol]?.at(-1)?.t.slice(0, 10) ?? null }));
  const day = ends.map((e) => e.last ?? '').sort().at(-1) || null;
  return { day, late: ends.filter((e) => e.last !== day || !day) };
}

/**
 * Book one day.
 *   prev    the book's last entry ({ weights, equity }), or null on its first day (nothing to earn or trade yet).
 *   weights the weights set at today's close ({ SYM: share of the book }).
 *   move    (sym) => the fund's price change from the last booked close to today's, or null when unknown.
 *   cashMove  the cash fund's change over the same days, for books that hold idle cash in one (else null).
 *   years   time since the last booked close, for financing.
 * Returns { ret, equity, weights } plus cost when trading costs were charged; ret is net of costs.
 */
export function bookDay(prev, weights, { move = () => null, cashMove = null, years = 0, costBps = PAPER_ACCOUNTING.costBps, financing = PAPER_ACCOUNTING.financing } = {}) {
  let ret = 0, cost = 0;
  if (prev) {
    const held = prev.weights || {};
    let gross = 0;
    for (const [sym, w] of Object.entries(held)) { const m = move(sym); if (w && Number.isFinite(m)) ret += w * m; gross += w; }
    if (gross > 1) ret -= (gross - 1) * financing * years;
    else if (cashMove != null) ret += (1 - gross) * cashMove;
    let traded = 0;
    for (const sym of new Set([...Object.keys(held), ...Object.keys(weights)])) traded += Math.abs((weights[sym] ?? 0) - (held[sym] ?? 0));
    cost = traded * (costBps / 1e4);
  }
  const net = (1 + ret) * (1 - cost) - 1;
  const out = { ret: +net.toFixed(6), equity: +((prev?.equity ?? 1) * (1 + net)).toFixed(6), weights };
  if (+cost.toFixed(6) > 0) out.cost = +cost.toFixed(6);
  return out;
}
