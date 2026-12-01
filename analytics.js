// Portfolio analytics for the paper account. Pure: no DOM.
import { drawdown } from './risk.js';

/** Which sector each symbol belongs to, named after the SPDR sector ETFs. Broad index funds and others are grouped separately. */
export const SECTOR_MAP = {
  AAPL: 'Technology', MSFT: 'Technology', NVDA: 'Technology', AMD: 'Technology', INTC: 'Technology', CRM: 'Technology', ORCL: 'Technology', ADBE: 'Technology', PLTR: 'Technology', XLK: 'Technology',
  GOOGL: 'Communication', GOOG: 'Communication', META: 'Communication', NFLX: 'Communication', DIS: 'Communication', XLC: 'Communication',
  AMZN: 'Consumer discretionary', TSLA: 'Consumer discretionary', NKE: 'Consumer discretionary', SBUX: 'Consumer discretionary', MCD: 'Consumer discretionary', UBER: 'Industrials', GME: 'Consumer discretionary', XLY: 'Consumer discretionary',
  KO: 'Consumer staples', WMT: 'Consumer staples', COST: 'Consumer staples', PG: 'Consumer staples', XLP: 'Consumer staples',
  JPM: 'Financials', V: 'Financials', MA: 'Financials', PYPL: 'Financials', BAC: 'Financials', KRE: 'Financials', XLF: 'Financials',
  UNH: 'Health care', JNJ: 'Health care', LLY: 'Health care', XLV: 'Health care',
  BA: 'Industrials', CAT: 'Industrials', XLI: 'Industrials',
  XOM: 'Energy', CVX: 'Energy', XLE: 'Energy',
  XLB: 'Materials', XLU: 'Utilities', XLRE: 'Real estate',
  SPY: 'Broad market', QQQ: 'Broad market', DIA: 'Broad market', IWM: 'Broad market', EFA: 'Broad market', EEM: 'Broad market',
  TLT: 'Bonds and gold', GLD: 'Bonds and gold',
};

/** Add or replace today's snapshot. Keeps one row per day, the last `max` days. Returns a new array. */
export function recordEquity(log, date, equity, spy, max = 400) {
  if (!date || !Number.isFinite(equity)) return log || [];
  const row = { date, equity: Math.round(equity * 100) / 100, spy: Number.isFinite(spy) && spy > 0 ? spy : null };
  const out = (log || []).filter((r) => r.date !== date && r.date < date).concat(row);
  return out.slice(-max);
}

/** Largest fall from a running peak, in percent (a positive number). */
/** Worst peak-to-trough fall in percent (computed by risk.js, the single source of truth). */
export function maxDrawdownPct(values) {
  return values.length ? drawdown(values).maxDD * 100 : 0;
}

/**
 * R-multiples of closed trades: realized P&L divided by the risk taken (entry minus stop, times shares).
 * Uses the stop recorded on buy fills; trades bought without a stop have no R.
 */
export function tradeRs(fills) {
  const pos = {}; // symbol -> { qty, riskQty, risk }  risk = total $ at risk for shares with a known stop
  const out = [];
  for (const f of [...(fills || [])].sort((a, b) => String(a.time).localeCompare(String(b.time)) || a.id - b.id)) {
    const p = (pos[f.symbol] ||= { qty: 0, riskQty: 0, risk: 0 });
    if (f.side === 'buy') {
      p.qty += f.qty;
      if (f.stop > 0 && f.stop < f.price) { p.riskQty += f.qty; p.risk += (f.price - f.stop) * f.qty; }
    } else if (f.realized != null) {
      const perShare = p.riskQty > 0 ? p.risk / p.riskQty : null;
      out.push({ id: f.id, realized: f.realized, r: perShare ? f.realized / (perShare * f.qty) : null });
      const frac = p.qty > 0 ? Math.min(1, f.qty / p.qty) : 1;
      p.qty = Math.max(0, p.qty - f.qty);
      p.risk *= 1 - frac; p.riskQty *= 1 - frac;
    }
  }
  return out;
}

/**
 * Headline stats. equityLog: [{ date, equity, spy }]; fills: the journal.
 * Returns { days, totalPct, spyPct, maxDDPct, bestDay, worstDay, winRate, trades, expectancyR, rBasis }.
 * rBasis is 'stop' when R comes from recorded stops, 'avgLoss' when the average loss stands in for 1R, or null.
 */
export function portfolioStats(equityLog, fills) {
  const log = (equityLog || []).filter((r) => Number.isFinite(r.equity));
  const first = log[0], last = log.at(-1);
  const totalPct = log.length ? (last.equity / first.equity - 1) * 100 : null;
  const withSpy = log.filter((r) => r.spy > 0);
  const spyPct = withSpy.length >= 2 ? (withSpy.at(-1).spy / withSpy[0].spy - 1) * 100 : null;
  let bestDay = null, worstDay = null;
  for (let i = 1; i < log.length; i++) {
    const pct = (log[i].equity / log[i - 1].equity - 1) * 100;
    if (!bestDay || pct > bestDay.pct) bestDay = { date: log[i].date, pct };
    if (!worstDay || pct < worstDay.pct) worstDay = { date: log[i].date, pct };
  }
  const closed = tradeRs(fills);
  const wins = closed.filter((t) => t.realized > 0);
  const losses = closed.filter((t) => t.realized <= 0);
  const withR = closed.filter((t) => t.r != null);
  let expectancyR = null, rBasis = null;
  if (withR.length) {
    expectancyR = withR.reduce((s, t) => s + t.r, 0) / withR.length;
    rBasis = 'stop';
  } else if (closed.length && losses.length) {
    const oneR = Math.abs(losses.reduce((s, t) => s + t.realized, 0) / losses.length);
    if (oneR > 0) { expectancyR = closed.reduce((s, t) => s + t.realized / oneR, 0) / closed.length; rBasis = 'avgLoss'; }
  }
  return {
    days: log.length, totalPct, spyPct, maxDDPct: log.length ? maxDrawdownPct(log.map((r) => r.equity)) : null,
    bestDay, worstDay, trades: closed.length, winRate: closed.length ? wins.length / closed.length : null, expectancyR, rBasis,
  };
}

/** Value of open positions by sector, largest first. Percent is of the invested total. */
export function sectorExposure(positions, prices, sectorMap = SECTOR_MAP) {
  const by = {};
  let total = 0;
  for (const [sym, p] of Object.entries(positions || {})) {
    const value = p.qty * (prices?.[sym] ?? p.avg);
    if (!(value > 0)) continue;
    const sector = sectorMap[sym] || 'Other';
    by[sector] = (by[sector] || 0) + value;
    total += value;
  }
  return Object.entries(by).map(([sector, value]) => ({ sector, value, pct: (value / total) * 100 })).sort((a, b) => b.value - a.value);
}

/** Equity and SPY rebased to 100 on the first day, for an apples-to-apples curve. */
export function rebased(equityLog) {
  const log = (equityLog || []).filter((r) => Number.isFinite(r.equity));
  if (!log.length) return [];
  const e0 = log[0].equity;
  const s0 = log.find((r) => r.spy > 0)?.spy;
  return log.map((r) => ({ date: r.date, account: (r.equity / e0) * 100, spy: s0 && r.spy > 0 ? (r.spy / s0) * 100 : null }));
}
