// What kind of thing a ticker is, and which financial figures make sense for it. Pure: no DOM.

/** Exchange-traded funds and trusts Compass knows, with a one-line description. */
export const FUNDS = {
  SPY: 'Tracks the S&P 500: 500 large US companies.',
  QQQ: 'Tracks the Nasdaq-100: the largest non-financial Nasdaq companies, tech-heavy.',
  DIA: 'Tracks the Dow Jones Industrial Average: 30 large US companies, price-weighted.',
  IWM: 'Tracks the Russell 2000: about 2,000 small US companies.',
  EFA: 'Large and mid-size companies in developed markets outside North America.',
  EEM: 'Large and mid-size companies in emerging markets.',
  TLT: 'US Treasury bonds with 20+ years to maturity. Moves opposite to long-term interest rates.',
  GLD: 'A trust that holds physical gold bars in a vault; each share tracks the gold price.',
  XLK: 'S&P 500 technology companies.', XLC: 'S&P 500 communication services companies.',
  XLY: 'S&P 500 consumer discretionary companies.', XLP: 'S&P 500 consumer staples companies.',
  XLF: 'S&P 500 financial companies.', XLV: 'S&P 500 health care companies.', XLI: 'S&P 500 industrial companies.',
  XLE: 'S&P 500 energy companies.', XLB: 'S&P 500 materials companies.', XLU: 'S&P 500 utilities.',
  XLRE: 'S&P 500 real estate companies.', KRE: 'US regional banks.',
};

/** True for funds and trusts: a known fund, or an SEC filer named like one that reports no revenue. */
export function isFund(sym, fa) {
  if (FUNDS[sym]) return true;
  if (!fa?.name) return false;
  const noRevenue = !(fa.years || []).some((y) => y.revenue > 0);
  return noRevenue && /\b(ETF|TRUST|FUND|INDEX|SHARES)\b/i.test(fa.name);
}

const pctChange = (a, b) => (a != null && b != null && b !== 0 ? ((a - b) / Math.abs(b)) * 100 : null);

/**
 * Financial rows for the FA table, newest year last. Each row: { key, label, term, kind, values }, where kind is
 * 'usd', 'eps', 'x' (a multiple), 'pct' (a change: signed and coloured) or 'level' (a plain percentage like a margin).
 * Rows with no data in any year are dropped, so funds and odd filers don't show walls of dashes.
 */
export function financialRows(years) {
  const ys = [...(years || [])].sort((a, b) => a.year - b.year);
  const prev = (i) => ys[i - 1];
  const rows = [
    { key: 'revenue', label: 'Revenue', term: 'revenue', kind: 'usd', values: ys.map((y) => y.revenue ?? null) },
    { key: 'revGrowth', label: 'Revenue growth', term: 'growth', kind: 'pct', values: ys.map((y, i) => (i ? pctChange(y.revenue, prev(i).revenue) : null)) },
    { key: 'netIncome', label: 'Net income', term: 'netincome', kind: 'usd', values: ys.map((y) => y.netIncome ?? null) },
    { key: 'margin', label: 'Net margin', term: 'margin', kind: 'level', values: ys.map((y) => (y.revenue > 0 && y.netIncome != null ? (y.netIncome / y.revenue) * 100 : null)) },
    { key: 'eps', label: 'EPS (diluted)', term: 'eps', kind: 'eps', values: ys.map((y) => y.eps ?? null) },
    { key: 'epsGrowth', label: 'EPS growth', term: 'growth', kind: 'pct', values: ys.map((y, i) => (i && prev(i).eps > 0 ? pctChange(y.eps, prev(i).eps) : null)) },
    { key: 'opCashFlow', label: 'Operating cash flow', term: 'opcf', kind: 'usd', values: ys.map((y) => (y.opCashFlow ? y.opCashFlow : null)) },
    { key: 'assets', label: 'Total assets', term: 'assets', kind: 'usd', values: ys.map((y) => y.assets ?? null) },
    { key: 'liabilities', label: 'Total liabilities', term: 'liabilities', kind: 'usd', values: ys.map((y) => y.liabilities ?? null) },
    { key: 'equity', label: 'Shareholder equity', term: 'equity', kind: 'usd', values: ys.map((y) => y.equity ?? null) },
    { key: 'roe', label: 'Return on equity', term: 'roe', kind: 'level', values: ys.map((y) => (y.equity > 0 && y.netIncome != null ? (y.netIncome / y.equity) * 100 : null)) },
    { key: 'de', label: 'Liabilities to equity', term: 'leverage', kind: 'x', values: ys.map((y) => (y.equity > 0 && y.liabilities != null ? y.liabilities / y.equity : null)) },
  ];
  return { years: ys.map((y) => y.year), rows: rows.filter((r) => r.values.some((v) => v != null && Number.isFinite(v))) };
}

const ITEMS_8K = {
  '1.01': 'New major agreement', '1.02': 'Major agreement ended', '1.05': 'Cybersecurity incident', '2.01': 'Bought or sold a business',
  '2.02': 'Earnings results', '2.03': 'New debt', '2.05': 'Restructuring costs', '2.06': 'Asset write-down', '3.01': 'Listing problem',
  '4.01': 'Auditor change', '4.02': 'Earlier results can no longer be relied on', '5.02': 'Leadership change', '5.03': 'Bylaws changed',
  '5.07': 'Shareholder vote results', '7.01': 'Public announcement', '8.01': 'Other news',
};
/** Plain-English summary of an 8-K's item codes ("2.02,9.01" -> "Earnings results"). Exhibit-only items are skipped. */
export function describe8K(items) {
  const out = String(items || '').split(',').map((s) => s.trim()).filter((s) => s && s !== '9.01').map((s) => ITEMS_8K[s] || `Item ${s}`);
  return [...new Set(out)].join(', ');
}

/** Percent change over the last `sessions` trading days of a close series (null when there isn't enough history). */
export function changeOver(closes, sessions) {
  const c = (closes || []).filter((x) => Number.isFinite(x));
  if (c.length < 2) return null;
  const from = sessions == null ? c[0] : c[c.length - 1 - sessions];
  return from > 0 ? (c.at(-1) / from - 1) * 100 : null;
}

/** Price facts that make sense for any instrument, from a year of daily bars and a quote. */
export function priceFacts(bars, quote) {
  const hb = bars || [];
  const hi = hb.length ? Math.max(...hb.map((b) => b.h)) : null;
  const lo = hb.length ? Math.min(...hb.map((b) => b.l)) : null;
  const vols = hb.slice(-31, -1).map((b) => b.v);
  const avgVol = vols.length ? vols.reduce((a, b) => a + b, 0) / vols.length : null;
  const px = quote?.price;
  return {
    hi52: hi, lo52: lo, avgVol,
    relVol: avgVol && quote?.volume ? quote.volume / avgVol : null,
    rangePos: hi != null && lo != null && hi > lo && px != null ? ((px - lo) / (hi - lo)) * 100 : null,
    yearReturn: hb.length && px ? (px / hb[0].c - 1) * 100 : null,
  };
}
