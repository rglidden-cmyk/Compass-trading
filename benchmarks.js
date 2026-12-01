// Benchmark library: investable ETF proxies for the indexes a strategy should be judged against. Pure data.
// These are proxies, not the indexes: they include fund fees and tracking error, and with `adjustment=all` their
// prices include reinvested distributions (total-return style). Inception years are approximate and are used only
// to warn when a comparison asks for history before the fund existed.
export const BENCHMARKS = [
  { sym: 'SPY', name: 'S&P 500 (total-return proxy)', index: 'S&P 500 Total Return', since: 1993, group: 'US equity', primary: true },
  { sym: 'RSP', name: 'S&P 500 Equal Weight', index: 'S&P 500 Equal Weight', since: 2003, group: 'US equity' },
  { sym: 'QQQ', name: 'Nasdaq-100', index: 'Nasdaq-100', since: 1999, group: 'US equity' },
  { sym: 'DIA', name: 'Dow Jones Industrial Average', index: 'DJIA', since: 1998, group: 'US equity' },
  { sym: 'IWB', name: 'Russell 1000', index: 'Russell 1000', since: 2000, group: 'US equity' },
  { sym: 'IWD', name: 'Russell 1000 Value', index: 'Russell 1000 Value', since: 2000, group: 'US equity' },
  { sym: 'IWF', name: 'Russell 1000 Growth', index: 'Russell 1000 Growth', since: 2000, group: 'US equity' },
  { sym: 'IWM', name: 'Russell 2000', index: 'Russell 2000', since: 2000, group: 'US equity' },
  { sym: 'URTH', name: 'MSCI World', index: 'MSCI World', since: 2012, group: 'Global equity' },
  { sym: 'EFA', name: 'MSCI EAFE', index: 'MSCI EAFE', since: 2001, group: 'Global equity' },
  { sym: 'EEM', name: 'MSCI Emerging Markets', index: 'MSCI Emerging Markets', since: 2003, group: 'Global equity' },
  { sym: 'AGG', name: 'US Aggregate Bond', index: 'Bloomberg US Aggregate', since: 2003, group: 'Bonds' },
  { sym: 'IEF', name: '7–10 Year Treasury', index: 'ICE 7–10Y US Treasury', since: 2002, group: 'Bonds' },
  { sym: 'SHY', name: '1–3 Year Treasury', index: 'ICE 1–3Y US Treasury', since: 2002, group: 'Bonds' },
  { sym: 'BIL', name: 'T-bills (cash proxy)', index: 'Bloomberg 1–3 Month T-Bill', since: 2007, group: 'Cash' },
];
export const BENCH_BY_SYM = Object.fromEntries(BENCHMARKS.map((b) => [b.sym, b]));

/** Warnings for a comparison window: fund didn't exist yet, or the data is simulated. */
export function benchmarkWarnings(sym, fromYear, demo) {
  const b = BENCH_BY_SYM[sym];
  const out = [];
  if (demo) out.push(`${sym}: simulated data, not the fund's history.`);
  if (b && fromYear < b.since) out.push(`${sym} launched around ${b.since}; earlier dates would be a hypothetical reconstruction.`);
  if (b) out.push(`${sym} is an investable proxy for ${b.index} (fees and tracking error included).`);
  return out;
}

/** Ready-made universes for Portfolio Lab. Today's members only: survivorship bias applies. */
export const UNIVERSES = {
  sectors: { name: 'US sector ETFs (11)', syms: ['XLK', 'XLC', 'XLY', 'XLP', 'XLF', 'XLV', 'XLI', 'XLE', 'XLB', 'XLU', 'XLRE'] },
  assets: { name: 'Multi-asset (stocks, bonds, gold)', syms: ['SPY', 'QQQ', 'IWM', 'EFA', 'EEM', 'AGG', 'IEF', 'TLT', 'GLD'] },
  megacap: { name: 'US mega caps (15)', syms: ['AAPL', 'MSFT', 'NVDA', 'AMZN', 'GOOGL', 'META', 'TSLA', 'JPM', 'V', 'UNH', 'LLY', 'XOM', 'WMT', 'COST', 'KO'] },
};
