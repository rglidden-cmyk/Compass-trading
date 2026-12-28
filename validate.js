// Evidence report for returns produced anywhere (Python, QuantConnect, Backtrader, vectorbt, a spreadsheet).
// Quant coders keep their own backtester; Compass gives the second opinion: out-of-sample excess return with a
// bootstrap interval, Newey-West t, Probabilistic and Deflated Sharpe for the number of variants tried, White's
// Reality Check across the variants, calendar-year robustness, and the same evidence labels as Strategy Lab.
// Pure: no DOM, no network. Used by the EVID panel (in the worker) and by scripts/evidence.mjs.
import { riskReport, PERIODS, mean } from './risk.js';
import { neweyWestT, blockBootstrap, psr, deflatedSharpe, classifyEvidence, realityCheck, spaTest, minTrackRecord } from './stats.js';
import { normInv } from './stats.js';
import { dailyReturns, everyDay, inOrder } from './trades.js';

export const MAX_ROWS = 20000;
// \b does not end a word at an underscore, so "market_returns" needs its own branch. "market_neutral" stays a strategy.
const BENCH_RE = /^(bench(mark)?|spy|market|index|bm)(\b|_((log|daily|adj)_)?(rets?|returns?|close|price|equity|nav|value)(\b|_))/i;
/** Fama-French / Carhart factor columns (e.g. pasted from Ken French's data library), matched by name. */
const FACTOR_RE = /^(mkt[-_ ]?rf|mktrf|smb|hml|rmw|cma|mom|umd|wml|rf)\s*(%|\(%\))?$/i;
/** What a column holds, going by its name: 'benchmark', 'factor' or 'strategy'. */
export const columnRole = (name) => (FACTOR_RE.test(name) ? 'factor' : BENCH_RE.test(name) ? 'benchmark' : 'strategy');
/** Working columns a backtester writes beside its returns. Whole names only: "Position" is one, "Position trading" is a strategy. */
const HELPER_RE = /^((adj(usted)?\.? )?close|price|volume|vwap|positions?|signals?|weights?|exposure|leverage|turnover|(max(imum)? )?draw ?downs?( (pct|percent(age)?|duration|days))?|dd|(algorithm|benchmark) period returns?|(cum(ulative)?|total)( strategy)? (returns?|rets?|pnl|profit)|cum(ret|returns?|pnl)|(excess|active|relative|abnormal)( (returns?|rets?))?|(risk ?free|t ?bills?)( (rate|returns?|rets?))?)$/;
const PRICE_RE = /^((adj(usted)?\.? )?close|price)$/;
/** Never a result, whatever stands beside it: cash left at some moment ("Cash" alone can be an asset class, so its figures decide), counts, costs, and figures over a rolling window. */
const SIDE_RE = /^(starting|ending|available|free|idle) cash( balance)?$|^cash balance$|^(starting|start|beginning|opening) (value|balance|equity)$|^(positions?|holdings?|invested) (value|exposure)|^(gross|net|long|short) exposure$|^((num(ber)?( of)?|n|no|#|total|open|daily) )?(trades|orders|positions held)$|^(trade|order) count$|^rolling .+|^.+ rolling( \d+d?)?$|^max( daily)? ?(draw ?down|dd)$|^win ?rate$|^((transaction|trading|total) )?(costs?|fees?|commissions?|slippage|interest)$/;
/** Indicators, only beside a price or a column named as returns: "RSI, MACD, SMA" can also be three strategies. */
const INDICATOR_RE = /^(sma|ema|wma|ma|rsi|macd|atr|adx|cci|roc|obv|stoch|z ?score|bb|bollinger|upper|lower|middle)( ?\d+)*( (signal|line|hist(ogram)?|band|upper|lower|middle|k|d|fast|slow))*$|^(fast|slow|short|long) (sma|ema|ma)$|^(k|d) ?\d+$|^((annuali[sz]ed|realized|daily|\d+d) )?(volatility|vol|sharpe( ratio)?|sortino( ratio)?)$/;
/** The strategy's lead over its benchmark, or its alpha and beta: not another version, but only beside the strategy's own returns. */
const LEAD_RE = /^((daily|cum(ulative)?) )?(excess|active|relative|abnormal)( strategy)?( (rets?|returns?))?( (vs|over) .+)?$|^(alpha|beta|outperformance|difference|diff|tracking (error|difference))$|^(strat(egy)?|returns?|portfolio) (minus|less|vs) (the )?(bench(mark)?|market|index|spy)$/, RESULT_RE = /^((strat(egy)?|portfolio|fund|account|daily|net|log|simple) )*(rets?|returns?)( net)?$|^strat(egy)?( net)?$/;
/** How pandas, R, Excel and databases write an empty cell. Not "-", which can stand for 0 in a sheet, nor "inf", which is a fault. */
const EMPTY_RE = /^(#?n\/?a|<na>|-?nan|null|none)$/i;
/** A profit in money, only beside the returns or the balance that it belongs to. */
const MADE_RE = /^((daily|net|gross|realized) )*(pnl|p ?& ?l|profit)( (usd|eur|gbp))?$/;
const BAR_RE = /^(open|high|low|last)$/; // only beside a price: "low" and "high" can also be two risk levels
const WORTH_RE = /^((account|portfolio|total|ending|closing) )*(equity|balance|nav|value)( curve)?$/; // only beside returns: alone, it is the result
/** "DrawdownPct" as "Drawdown Pct". Short runs of capitals ("PnL") stay whole. */
const apart = (n) => String(n).replace(/([a-z]{2,})(?=[A-Z][a-z]{2,})/g, '$1 ');
const plainName = (n) => apart(n).toLowerCase().replace(/\(?%\)?|\(.*\)/g, '').replace(/[_\s-]+/g, ' ').trim();
/** A tutorial's layout, date,returns,strategy: the strategy has its own column, so bare "returns" are what the market did. */
const OWN_RE = /^strat(egy)?( (log|daily|net|gross))?( (rets?|returns?))?( net)?$/, MARKET_RE = /^((asset|stock|underlying|log|daily|simple) )*(rets?|returns?)$/;
/** What simply holding would have made. A benchmark beside a strategy; alone, or beside a price only, it is what gets judged. */
const HOLD_RE = /^(daily )?(buy ?(and|&|n)? ?hold|b ?& ?h|bh|hodl|s ?& ?p ?500|sp ?500|spx|\^?gspc)( (strategy|index|log|daily))*( (rets?|returns?|equity|balance|nav|value|close|price|curve))*$/;
/** Other indexes, funds and coins people compare with. Only beside a column named as the strategy: "QQQ, IWM, BTC" can be three strategies. */
const INDEX_RE = /^\^?(qqqm?|voo|ivv|vti|vt|acwi|iwm|dia|ndx|dji|djia|nasdaq( ?100| composite)?|dow( jones)?|russell ?[123]000|msci (world|acwi|em)|nifty( ?50)?|sensex|ftse( ?100)?|dax( ?40)?|(euro )?stoxx ?(50|600)|nikkei( ?225)?|hang seng|(btc|bitcoin|eth|ethereum)([ \/]?usd[tc]?)?)( (index|etf|log|daily|adj))*( (rets?|returns?|equity|balance|nav|value|close|price|curve))*$/, STRATEGY_RE = /\bstrat(egy)?\b/;
/** Running totals beside the returns, as in most pandas tutorials: cumulative_market and cumulative_strategy. */
const MARKET_SUM_RE = /^(market )?(cum(ulative)? (market|bench(mark)?|buy ?(and|&|n)? ?hold|bh|spy|asset|stock)( (rets?|returns?))?|(market|bench(mark)?|buy ?(and|&|n)? ?hold|bh|spy|asset|stock) cum(ulative)?( (rets?|returns?))?)$/, OWN_SUM_RE = /^(cum(ulative)? strat(egy)?( (rets?|returns?))?|strat(egy)? cum(ulative)?( (rets?|returns?))?)$/;
/** The places of the columns that hold what the market itself did, buy and hold first and a running total last. */
function marketColumns(names) {
  const plain = names.map(plainName), own = plain.some((n) => OWN_RE.test(n)), priced = plain.some((n) => PRICE_RE.test(n));
  const other = plain.some((n, i) => OWN_SUM_RE.test(n) || RUNNING_RE.test(n) || !HOLD_RE.test(n) && !MARKET_SUM_RE.test(n) && !HELPER_RE.test(n) && !SIDE_RE.test(n) && !(priced && BAR_RE.test(n)) && columnRole(names[i]) === 'strategy');
  const mine = plain.some((n) => RESULT_RE.test(n) || WORTH_RE.test(n) || STRATEGY_RE.test(n));
  const at = (re) => plain.flatMap((n, i) => (re.test(n) ? [i] : []));
  return [...(other ? at(HOLD_RE) : []), ...(own ? at(MARKET_RE).slice(0, 1) : []), ...(mine ? at(INDEX_RE) : []), ...(other ? at(MARKET_SUM_RE) : [])];
}
/** The place of the column to use as the benchmark when none is named as one, or -1. */
export const marketColumn = (names) => marketColumns(names)[0] ?? -1;
const UNCOSTED_RE = /\bgross\b|\b(before|pre|excl(uding)?) (costs?|fees?|commissions?)\b/, COSTED_RE = /\bnet\b|\b(after|incl(uding)?) (costs?|fees?|commissions?)\b/;
const costless = (n) => n.replace(UNCOSTED_RE, '').replace(COSTED_RE, '').replace(/ +/g, ' ').trim();
/** Is column i the same result before costs as another column holds after them? What was kept is judged, never both. */
const beforeCosts = (plain, i) => UNCOSTED_RE.test(plain[i]) && plain.some((n) => !UNCOSTED_RE.test(n) && costless(n) === costless(plain[i]));
// The same result before costs, or one half of it. Judged as versions, they would make one strategy look like the best of several.
const GROSS_RE = /^gross\b|\bgross$|\bbefore (costs?|fees?)$/, NET_RE = /^net\b|\bnet$|\bafter (costs?|fees?)$/;
const LEG_RE = /^(long|short)( (only|leg|side|book))?( (returns?|rets?|pnl|profit))?$/, WHOLE_RE = /^(total|net|combined|overall|portfolio|long short)( (returns?|rets?|pnl|profit))?$/;
// An account's value at the start of a day is yesterday's at the end: only the second is the result of that day.
const START_RE = /^(start(ing)?|open(ing)?|begin(ning)?|initial) (equity|balance|nav|value|capital)$/, END_RE = /^(end(ing)?|clos(e|ing)|final) (equity|balance|nav|value|capital)$/;
/**
 * Which columns only support the others and must not be judged, or counted as versions tried: a price, a position, a drawdown.
 * `names` are the columns after the date. Gives their places; none when nothing else would be left to judge.
 */
export function helperColumns(names) {
  const plain = names.map(plainName), markets = marketColumns(names), market = markets.slice(names.some((n) => BENCH_RE.test(n)) ? 0 : 1); // one benchmark is enough
  const result = (n) => !HELPER_RE.test(n) && !SIDE_RE.test(n) && !BENCH_RE.test(n) && !HOLD_RE.test(n) && !MARKET_SUM_RE.test(n) && !OWN_SUM_RE.test(n) && /(^| )(rets?|returns?)$|^strat(egy)?$/.test(n);
  const priced = plain.some((n) => PRICE_RE.test(n)), returns = plain.some(result), worth = plain.some((n) => WORTH_RE.test(n)), own = plain.some((n) => RESULT_RE.test(n));
  const words = names.map((n) => String(n).toLowerCase().replace(/[()%_\s-]+/g, ' ').trim()), gross = words.map((n) => GROSS_RE.test(n) && !BENCH_RE.test(n));
  const net = words.some((n, i) => !gross[i] && !BENCH_RE.test(n) && NET_RE.test(n)) || plain.some((n, i) => !gross[i] && result(n));
  const halves = ['long', 'short'].every((s) => plain.some((n) => n.startsWith(s) && LEG_RE.test(n))), whole = halves && plain.some((n) => WHOLE_RE.test(n) || (result(n) && !LEG_RE.test(n)));
  const ends = plain.some((n) => END_RE.test(n));
  const helper = plain.map((n, i) => market.includes(i) || beforeCosts(words, i) || (net && gross[i] && /^(rets?|returns?|pnl|profit)?$/.test(costless(words[i]))) || OWN_SUM_RE.test(n) || SIDE_RE.test(n) || (ends && START_RE.test(n))
    || (whole ? LEG_RE.test(n) || (HELPER_RE.test(n) && !WHOLE_RE.test(n)) : HELPER_RE.test(n)) || (priced && BAR_RE.test(n)) || (returns && WORTH_RE.test(n))
    || ((priced || returns) && INDICATOR_RE.test(n)) || ((returns || worth) && MADE_RE.test(n)) || (own && LEAD_RE.test(n)));
  const left = names.some((n, i) => !helper[i] && !markets.includes(i) && columnRole(n) === 'strategy');
  return new Set(left ? helper.flatMap((x, i) => (x ? [i] : [])) : []);
}
const factorKey = (name) => name.toLowerCase().replace(/\s*(%|\(%\))$/, '').replace(/[-_ ]/g, '').replace('mktrf', 'mkt_rf').replace('umd', 'mom').replace('wml', 'mom');
const GAMMA = 0.5772156649;

/** A day as YYYY-MM-DD, or null: also for a day no calendar has, such as 2021-02-30. */
function normDate(s) {
  const d = writtenDate(s), t = d && new Date(`${d}T00:00:00Z`);
  return t && Number.isFinite(+t) && t.toISOString().slice(0, 10) === d ? d : null;
}
function writtenDate(s) {
  const t = String(s).trim().replace(/^"|"$/g, '');
  let m = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
  m = t.match(/^(\d{4})\/(\d{1,2})\/(\d{1,2})/);
  if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
  m = t.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/); // US month/day/year
  if (m) return +m[1] <= 12 ? `${m[3]}-${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}` : null; // 31/12/2024 is day first: refuse it, never "month 31"
  m = t.match(/^(\d{4})(\d{2})(\d{2})$/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  return null;
}

/** Seconds since 1970, also in thousandths, millionths or billionths (TradingView and pandas write these): the time as text, or null. */
export function unixTime(c) {
  const t = String(c).trim().replace(/\.\d+$/, ''), per = { 10: 1, 13: 1e3, 16: 1e6, 19: 1e9 }[/^[1-9]\d+$/.test(t) ? t.length : 0];
  return per ? new Date(Math.floor(Number(t) / per + 1e-4) * 1000).toISOString().slice(0, 19).replace('T', ' ') : null;
}
/**
 * Excel's own day numbers: 41641 is 2 January 2014, 41641.5 noon that day. A date column that lost its date format is saved like this. Gives the
 * dates as text, or null. Only for a column named as a date and whole years from 1970 to 2069, since a price can look the same.
 */
export function excelDays(name, cells) {
  const n = cells.map((c) => String(c).trim().replace(/^(\d{5}),(?=\d+$)/, '$1.')), filled = n.filter(Boolean);
  if (!/^$|date|time|day|period|datum|data|fecha|jour/i.test(String(name).trim()) || filled.length < 2 || !filled.every((c) => /^\d{5}(\.\d+)?$/.test(c) && +c >= 25569 && +c < 62093)) return null;
  return n.map((c) => { if (!c) return c; const t = new Date(Math.round((+c - 25569) * 86400) * 1000).toISOString(); return c.includes('.') ? t.slice(0, 19).replace('T', ' ') : t.slice(0, 10); });
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
/**
 * A month without a day, as funds publish their returns: 2018-01, 2018/01, 201801, 01/2018, Jan 2018, January-2018. Gives the last day
 * of that month, when its return is known; null for anything else. "Jan-18" is not read: it can also be a day.
 */
export function monthEnd(s) {
  const t = String(s ?? '').trim().replace(/^"|"$/g, '');
  const a = t.match(/^((?:19|20)\d\d)[-/.]?(\d{1,2})$/), b = t.match(/^(\d{1,2})[-/.]((?:19|20)\d\d)$/), c = t.match(/^(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\.?,?[\s-]((?:19|20)\d\d)$/i);
  const [y, m] = a ? [+a[1], +a[2]] : b ? [+b[2], +b[1]] : c ? [+c[2], MONTHS.indexOf(c[1].slice(0, 3).toLowerCase()) + 1] : [];
  return m >= 1 && m <= 12 ? new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10) : null;
}

const median = (xs) => { const s = Float64Array.from(xs).sort(); return s.length ? s[s.length >> 1] : NaN; };

/**
 * The same returns written twice are one version: in decimals and in percent, or simple and logarithmic. Compares two columns of returns
 * ({ pct, r }, as decimals) and gives the one to leave out, or null. Rounding to 0.01% is allowed for, a steady difference such as a cost is not.
 * Two equal columns in the same unit stay two versions: the owner tried both.
 */
function twin(a, b) {
  const x = a.r, y = b.r, n = x.length;
  const close = (f, g) => {
    let k = 0, sum = 0, size = 0; const lim = 6e-5;
    for (let i = 0; i < n; i++) { if (!Number.isFinite(x[i]) || !Number.isFinite(y[i])) continue; const u = f(x[i]), d = u - g(y[i]); if (!(Math.abs(d) <= lim)) return false; k++; sum += d; size += u * u; }
    return k >= 20 && k >= 0.9 * n && size / k > 1e-6 && Math.abs(sum / k) <= (1.8 * lim) / Math.sqrt(k);
  };
  const same = (v) => v, cent = (v) => v / 100;
  if (close(same, same)) return a.pct !== b.pct ? b : null;
  if (close(same, cent)) return b;
  if (close(cent, same)) return a;
  return close(Math.log1p, same) ? b : close(same, Math.log1p) ? a : null;
}
/** The places of columns that repeat another one, and the place of the column that stands in for the first, when that is left out. */
export function repeats(named) {
  const out = new Map(), cols = named.map(({ name, raw, unit }) => { const pct = /%|pct|percent/i.test(name); return { pct: pct || unit === 'bps', r: pct && !unit ? raw.map((x) => x / 100) : raw }; });
  for (let i = 0; i < cols.length; i++) for (let j = i + 1; j < cols.length && !out.has(i); j++) {
    if (out.has(j)) continue;
    const t = twin(cols[i], cols[j]); if (t) t === cols[i] ? out.set(i, j) : out.set(j, i);
  }
  let first = 0; while (out.has(first)) first = out.get(first);
  return { out: new Set(out.keys()), first };
}

/** How a numeric column is written: daily returns as decimals, as percents, or an equity / price curve. */
export function columnKind(name, values) {
  if (/%|pct|percent/i.test(name)) return 'percent';
  const v = values.filter(Number.isFinite);
  if (v.length && v.every((x) => x > 0) && median(v) > 0.5) return 'equity';
  return 'returns';
}

const BALANCE_RE = /\b(equity|balance|nav|net liq(uidation)?( value)?|(account|portfolio) value)\b/;
const RUNNING_RE = /^(strat(egy)? )?(cum(ulative)?( strat(egy)?)? (rets?|returns?)|cum(ret|returns?))$/;
/** Units a column's name can give besides percent: hundredths of a percent, and logarithmic returns. */
const BPS_RE = /(^|[^a-z])(bps?|basis[\s_-]*points?)([^a-z]|$)/i, LOG_RE = /(^|[^a-z])(log|ln)[\s_.-]*(rets?|returns?)([^a-z]|$)|(^|[^a-z])(rets?|returns?)[\s_(-]+log([^a-z]|$)/i;
/** The same with a strategy's name on either side, and a running profit in percent. In money, a running profit needs the account's size. */
const NAMED_SUM_RE = /^(.+ )?(cum(ulative)? ((net|total) )?(rets?|returns?)|cum(ret|returns?))( .+)?$/, MADE_SUM_RE = /^(.+ )?cum(ulative)? ((net|total|gross) )?(pnl|p ?[&\/] ?l|profit|gains?)$/;
function isRunning(name) {
  const n = plainName(name).replace(/\b(log|ln) ?(?=ret)/, '').replace(/\bcum\./, 'cum').replace(/ ?\b(pct|percent(age)?)\b/g, '').trim();
  return [RUNNING_RE, OWN_SUM_RE, MARKET_SUM_RE, NAMED_SUM_RE].some((re) => re.test(n)) || MADE_SUM_RE.test(n) && columnKind(name, []) === 'percent';
}
/**
 * A cumulative return is a running total since the start, not a day's return. Gives the balance it stands for (1 = the start),
 * or null when the name says something else. One that starts near 1 (or 100 in percent) already is a balance.
 */
function runningBalance(name, values) {
  if (!isRunning(name)) return null;
  const unit = BPS_RE.test(name) ? 1e4 : columnKind(name, []) === 'percent' ? 100 : 1, first = values.find(Number.isFinite);
  if (LOG_RE.test(name)) return values.map((x) => Math.exp(x / unit));
  return values.map((x) => (Math.abs(first) < unit / 2 ? 1 : 0) + x / unit);
}

/**
 * Growth factors (1.002 is a gain of 0.2%) look like a balance near 1, but a balance drifts and factors jump around 1. Gives their
 * returns, or null. In 4,000 simulated balances of 120 days, even choppy ones, none had a day-to-day correlation under 0.2; a column that
 * is shorter or in between stays a balance, unless its name says that it holds returns or growth.
 */
function factorReturns(name, values) {
  const v = values.filter(Number.isFinite), mid = median(v);
  if (v.length < (/ret|growth|factor/i.test(name) ? 20 : 120) || columnKind(name, v) !== 'equity' || mid < 0.8 || mid > 1.25) return null;
  const m = mean(v), swing = v.reduce((s, x) => s + (x - m) ** 2, 0), next = v.slice(1).reduce((s, x, i) => s + (x - m) * (v[i] - m), 0);
  return swing > 0 && next / swing < 0.2 ? values.map((x) => x - 1) : null;
}

/** Figures that are neither plain returns nor a balance, turned into one of the two: { raw, running | unit | factors }, or null. */
export function figuresOf(name, values) {
  const total = runningBalance(name, values); if (total) return { raw: total, running: true };
  if (BPS_RE.test(name)) return { raw: values.map((x) => x / 1e4), unit: 'bps' };
  const grown = factorReturns(name, values); return grown && { raw: grown, factors: true };
}
export const isLog = (name) => LOG_RE.test(name);

const NAMED_RE = /(^| )(rets?|returns?)$|^strat(egy)?$/, BOOK_RE = /^(cash|holdings?|invested|(stock|positions?|market) value|margin( used)?|buying power)$/, TOTAL_RE = /^(total|net liq(uidation)?|net liquidation value|total( (account|portfolio))? (value|equity|assets)|(account|portfolio) total)$/;
/**
 * Columns whose figures cannot be results, whatever they are called: a setting that never changes, or, beside a column of
 * returns, an indicator on the scale of a price, a flag of whole numbers, or moves of over 50% at a time. And the parts of an
 * account beside its total. Fewer than 20 figures say too little. `cols` are { name, raw }, with `kind` when it is known better. Gives their places; the column of returns itself is never one.
 */
export function notResults(cols) {
  const c = cols.map((x) => ({ name: plainName(x.name), v: x.raw.filter(Number.isFinite), kind: x.kind ?? columnKind(x.name, x.raw), own: columnRole(x.name) === 'strategy' }));
  const typical = (x) => (x.typical ??= median(x.v.filter(Boolean).map(Math.abs)) / (x.kind === 'percent' ? 100 : 1)), still = (x) => x.v.length > 1 && x.v.every((y) => y === x.v[0]);
  const at = c.findIndex((x) => x.own && NAMED_RE.test(x.name) && !HELPER_RE.test(x.name) && !still(x)), small = at >= 0 && c[at].kind !== 'equity' && typical(c[at]) < 0.05;
  const parts = c.filter((x) => x.own && BOOK_RE.test(x.name)).length, account = c.some((x) => x.own && x.kind === 'equity' && (WORTH_RE.test(x.name) || (parts > 0 && TOTAL_RE.test(x.name))));
  const out = c.flatMap((x, i) => (x.own && i !== at && x.v.length >= 20 && (still(x) || (account && BOOK_RE.test(x.name))
    || (small && (x.kind === 'equity' ? !/(equity|balance|nav|value)$/.test(x.name) : x.kind === 'returns' && (x.v.every(Number.isInteger) || typical(x) > 0.5)))) ? [i] : []));
  return new Set(c.some((x, i) => x.own && !out.includes(i)) ? out : []);
}

/** The same returns at another size (twice the money, percents beside decimals), within rounding. Size changes neither skill nor luck. */
export function sameBets(a, b) {
  const n = Math.min(a.length, b.length), x = a.slice(a.length - n), y = b.slice(b.length - n); if (n < 20) return false;
  let xx = 0, xy = 0, yy = 0; for (let i = 0; i < n; i++) { xx += x[i] * x[i]; xy += x[i] * y[i]; yy += y[i] * y[i]; }
  return xy > 0 && xx > 0 && yy - (xy * xy) / xx < 1e-4 * yy;
}

function toReturns(kind, values) {
  if (kind === 'percent') return values.map((x) => x / 100);
  if (kind === 'equity') return values.slice(1).map((x, i) => (values[i] > 0 ? x / values[i] - 1 : NaN));
  return values;
}

/**
 * Parse CSV text: first column dates, a header row, then numeric columns. The strategy is the first numeric column
 * not named like a benchmark or a working column (helperColumns; those are left out and listed in `ignored`); a column named benchmark / spy / market / index is the benchmark, or else bare "returns" beside a "strategy" (marketColumn); any other numeric
 * columns are variants you also tried (they feed the Reality Check and the trial count). Comma, semicolon or tab.
 */
/** Split one CSV line, honouring double quotes (so "1,234.50" stays one field). */
export function splitCsv(line, delim) {
  const out = []; let cur = '', q = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') { if (q && line[i + 1] === '"') { cur += '"'; i++; } else q = !q; }
    else if (ch === delim && !q) { out.push(cur); cur = ''; }
    else cur += ch;
  }
  out.push(cur);
  return out.map((x) => x.trim());
}
// A column of money made: "Profit", "P/L", "Realized PnL", "Profit/Loss", "Net P&L (USD)". Never one in percent: that is a return.
const PROFIT_RE = /^(?!.*(%|\b(pct|percent)\b))((net\s*)?(realized\s*)?(profit(\s*(\/|&|and)\s*loss)?|p\s*[&/]\s*l|pnl)|(net|realized)\s*pl|(net\s*)?(realized|gain)|net\s*\(?(usd|eur|gbp|chf|jpy|aud|cad)\)?)(\s*\(.*\))?$/i;
const DAILY_PROFIT_RE = /^(?!.*(%|\b(pct|percent)\b))(daily\s*)?((gross|net|realized)\s*)*(profit(\s*(\/|&|and)\s*loss)?|p\s*[&/]\s*l|pnl)(\s*\(.*\)|\s*(usd|eur|gbp|chf|jpy|aud|cad))?$/i;
const CLOSE_RE = /^(close|exit|closing)\s*(time|date|timestamp|date\s*\/\s*time)?$|^(time|date)\s*(closed|of\s*close)$|^closed$/i;
const DAY_RE = /^(date|time|date\s*\/\s*time|trade\s*date)$/i; // the last of these is the close when no column says so
const COST_RE = /^((entry|exit|total)\s*)?(commissions?|fees?|swaps?)$/i;

/**
 * An amount of money as written: "-50", "−50" (a real minus sign), "50-", "(50)", "$1,234.50", "CHF 1'234.50", "50 USD".
 * Returns { value, unit }; value is NaN when it can't be read. A loss that can't be read must never pass for no trade.
 */
export function readAmount(cell) {
  let t = String(cell ?? '').replace(/[\s\u00a0\u202f'’]/g, '').replace(/[−–—]/g, '-'), unit = '';
  const take = (re) => { t = t.replace(re, (_, a, b) => { unit += b; return a; }); };
  take(/^([-+(]*)([A-Za-z]{0,3}\p{Sc}|[A-Za-z]{2,3}\.?)(?=[-+(]?[\d.])/u); take(/([\d.)-])(\p{Sc}|[A-Za-z]{3,5})$/u);
  t = t.replace(/,(?=\d{3}(\D|$))/g, '').replace(/^\((.*)\)$/, '-$1').replace(/^([\d.]+)-$/, '-$1');
  return { value: t === '' ? NaN : Number(t), unit: unit.toUpperCase() };
}
const DATE_LIKE = /\b(19|20)\d\d\b|^\d{1,2}[/-]\d{1,2}\b|\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s*\d|\d(st|nd|rd|th)?\s*(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)/i;

/**
 * How a log's cost columns bear on its profit column. Platforms disagree twice: a cost is written as -2 (MetaTrader) or as 2
 * (QuantConnect), and the profit is before costs (both of those) or after them (backtesting.py, vectorbt, NinjaTrader).
 * Returns { included, signs }: whether the profit already has them off, and what to multiply each column by. Costs count as
 * already off only when the name, the running total or the prices show it; otherwise they come off, which never flatters.
 */
function readCosts(h, rows, pi, costs, num) {
  const col = (re) => h.findIndex((x) => re.test(x)), at = (f, i) => num(f[i]);
  // Swap can be earned, so its sign is taken as written. A commission or fee written only as positive is still a cost.
  const signs = costs.map((i) => (!/swap/i.test(h[i]) && !rows.some((f) => at(f, i) < 0) && rows.some((f) => at(f, i) > 0) ? -1 : 1));
  if (!costs.length) return { included: false, signs };
  if (/^(daily )?net\b/i.test(h[pi])) return { included: true, signs };
  const cost = (f) => costs.reduce((a, i, k) => a + (at(f, i) || 0) * signs[k], 0); // negative: money paid
  const paid = rows.filter((f) => Number.isFinite(at(f, pi)) && Math.abs(cost(f)) > 0.005), most = (test) => paid.length > 0 && paid.filter(test).length >= 0.9 * paid.length;
  const near = (a, b) => Math.abs(a - b) <= 0.011 + 1e-6 * Math.abs(b);
  const ni = col(/^cum(\.|ulative)?\s*net\s*(profit|p\s*&\s*l|pnl)$/i);
  if (ni >= 0) { let was = 0; const steps = new Map(rows.map((f) => { const d = at(f, ni) - was; was = at(f, ni); return [f, d]; })); if (most((f) => near(steps.get(f), at(f, pi)))) return { included: true, signs }; }
  const [a, b, q] = [/^(avg\.?\s*)?entry\s*price$/i, /^(avg\.?\s*)?exit\s*price$/i, /^(size|qty|quantity|shares)$/i].map(col);
  const gross = (f) => Math.abs((at(f, b) - at(f, a)) * at(f, q)), after = (f) => near(Math.abs(at(f, pi) - cost(f)), gross(f)), before = (f) => near(Math.abs(at(f, pi)), gross(f));
  return { included: a >= 0 && b >= 0 && q >= 0 && most(after) && !most(before), signs };
}

/** True when a CSV header looks like a list of trades (a profit column and a close-time column) rather than returns. */
/** Column names as words, so that net_pnl and exit_date read like "net pnl" and "exit date". */
const words = (h) => h.map((x) => x.replace(/_+/g, ' ').trim());
/** The profit column: after costs when the file has both, else as its platform names it. -1 without one. */
function profitColumn(h) {
  const at = h.flatMap((x, i) => (PROFIT_RE.test(x) || DAILY_PROFIT_RE.test(x) ? [i] : []));
  return at.find((i) => /^(daily )?net\b/i.test(h[i])) ?? at.find((i) => !/\bgross\b/i.test(h[i])) ?? at[0] ?? -1;
}
/** The one column that is a running total of money made ("Cumulative P&L ($)"), when nothing better stands beside it: or -1. */
function runningProfit(raw) {
  const n = raw.map(plainName), at = n.flatMap((x, i) => (/^(cum(ulative)?\.?|running|accumulated) ((net|total|gross|realized) )?(pnl|p ?[&\/] ?l|profit)( (usd|eur|gbp|chf|jpy|aud|cad))?$/.test(x) ? [i] : []));
  return at.length === 1 && !raw.some((x, i) => /%|\b(pct|percent)\b/i.test(x) || i !== at[0] && /\b(rets?|returns?|strategy|equity|balance|nav)\b/i.test(n[i])) && profitColumn(words(raw)) < 0 ? at[0] : -1;
}
export function isTradeLog(text) {
  const first = String(text || '').replace(/^\uFEFF/, '').split(/\r?\n/).find((l) => l.trim() && !l.trim().startsWith('#')) || '';
  const delim = [',', ';', '\t'].map((d) => [d, first.split(d).length]).sort((a, b) => b[1] - a[1])[0][0];
  const h = splitCsv(first, delim).map((x) => x.replace(/^"|"$/g, ''));
  const w = words(h), run = runningProfit(h), pi = run < 0 ? profitColumn(w) : run;
  if (pi < 0) return false;
  const money = () => { const made = String(text).split(/\r?\n/).filter((l) => l.trim() && !l.trim().startsWith('#')).slice(1).map((l) => splitCsv(l, delim)[pi] ?? '').filter((c) => /\d/.test(c)); return made.length > 0 && !made.some((c) => /%/.test(c)) && median(made.map((c) => Math.abs(readAmount(c).value)).filter(Number.isFinite)) > 5; };
  if (run >= 0) return w.some((x) => CLOSE_RE.test(x) || DAY_RE.test(x)) && money();
  if (w.some((x) => CLOSE_RE.test(x))) return true;
  if (!w.some((x) => DAY_RE.test(x))) return false;
  if (PROFIT_RE.test(h[pi])) return true;
  // "Daily P&L" can also be a return. It is money when half the days are above 5, which no return is, in percent or not. Beside the
  // returns or the balance themselves it is not used: those also know the size of the account.
  if (w.some((x, i) => i !== pi && /\b(rets?|returns?|strategy|equity|balance|nav)\b/i.test(x))) return false;
  return money();
}

/**
 * Turn a trade log (MetaTrader, NinjaTrader, broker exports: one row per closed trade with a close time and a profit)
 * into daily returns. Profit, after commission, fee and swap columns if present (readCosts), is summed per close date; weekdays with no
 * closed trade count as 0%. Each day's return = that day's P&L ÷ equity at the start of the day, starting from
 * `accountSize`. Returns CSV text in the normal date,strategy format plus a note on what was assumed.
 */
export function tradesToReturnsCsv(text, { accountSize = 100000 } = {}) {
  const lines = String(text || '').replace(/^\uFEFF/, '').split(/\r?\n/).filter((l) => l.trim() && !l.trim().startsWith('#'));
  const delim = [',', ';', '\t'].map((d) => [d, lines[0].split(d).length]).sort((a, b) => b[1] - a[1])[0][0];
  const raw = splitCsv(lines[0], delim).map((x) => x.replace(/^"|"$/g, '')), h = words(raw), run = runningProfit(raw), pi = run < 0 ? profitColumn(h) : run;
  let ci = h.findIndex((x) => CLOSE_RE.test(x));
  if (ci < 0) ci = h.map((x, i) => [x, i]).filter(([x]) => DAY_RE.test(x)).map(([, i]) => i).at(-1) ?? -1; // last date/time column = close
  const costs = h.map((x, i) => (COST_RE.test(x) ? i : -1)).filter((i) => i >= 0);
  if (pi < 0 || ci < 0) throw new Error('Trade log needs a profit column and a close time column.');
  const ti = h.findIndex((x) => /^type$/i.test(x)); // MetaTrader lists money paid in or out among the trades
  const num = (v) => readAmount(v).value, units = new Set(); let empty = 0;
  let list = [], begun = '', runningFrom = ''; const rows = lines.slice(1).map((l) => splitCsv(l, delim)).filter((f) => !/^(balance|credit|deposit|withdrawal)\b/i.test(f[ti] ?? ''));
  const { included, signs } = readCosts(h, rows, pi, costs, num);
  for (const f of rows) {
    const d = normDate(String(f[ci] ?? '').replace(/^(\d{4})\.(\d{1,2})\.(\d{1,2})/, '$1-$2-$3'));
    const cell = String(f[pi] ?? '').trim(), { value: pnl, unit } = readAmount(cell);
    // A trade that can't be read must not vanish from the totals: say so (31/12/2024 and 31.12.2024 are day first).
    if (!d && Number.isFinite(pnl) && (/^\d{1,2}[./]\d{1,2}[./]\d{4}/.test(f[ci] ?? '') || (DATE_LIKE.test(f[ci] ?? '') && !/total|sum|average/i.test(f[ci])))) throw new Error(`"${f[ci]}" is not a date this can read (use YYYY-MM-DD).`);
    if (!d) continue; // totals and the headings of other tables
    if (!Number.isFinite(pnl)) {
      if (/\d/.test(cell)) throw new Error(`The profit "${cell.slice(0, 30)}" on ${d} can't be read${/%/.test(cell) ? ': it is a percent, and this column should be an amount of money' : ' (write it like -1234.50)'}.`);
      empty++; continue; // open trades and cancelled orders have no profit
    }
    if (unit) units.add(unit);
    const lost = included ? undefined : costs.find((i) => /\d/.test(f[i] ?? '') && !Number.isFinite(num(f[i])));
    if (lost !== undefined) throw new Error(`The cost "${String(f[lost]).slice(0, 30)}" on ${d} can't be read (write it like 2.50).`);
    const extra = included ? 0 : costs.reduce((a, i, k) => a + (num(f[i]) || 0) * signs[k], 0);
    list.push(run < 0 ? { d, pnl: pnl + extra } : { d, total: pnl, extra });
  }
  if (units.size > 1) throw new Error(`The profits are in more than one currency (${[...units].join(', ')}), so they can't be added up. Keep the trades of one.`);
  if (list.length < 2) throw new Error('Found fewer than two closed trades with a date and a profit.');
  if (run >= 0) {
    // Each row's profit is how far the total moved. A file that starts partway has a first total far beyond any row's move: that row is only the start.
    const l = inOrder(list), step = l.map((t, i) => t.total - (i ? l[i - 1].total : 0)), usual = median(step.slice(1).map(Math.abs)), partway = Math.abs(step[0]) > 20 * usual;
    if (l[0].d === l.at(-1).d) throw new Error(`"${raw[pi]}" is a running total, so it takes two days or more to see what was made.`);
    list = l.map((t, i) => ({ d: t.d, pnl: step[i] + t.extra })).slice(partway ? 1 : 0);
    runningFrom = l[0].d;
    begun = `“${raw[pi]}” is a running total, so each row's profit was worked out from it.${partway ? ` It already stood at ${l[0].total.toLocaleString('en-US')} on ${l[0].d}, so the first profit counted is the next one.` : ''}`;
  }
  const { days, r, wiped } = dailyReturns(list, accountSize);
  if (wiped) throw new Error(`The account would be wiped out on ${wiped} with a starting balance of ${accountSize}. Set the account size.`);
  const named = costs.map((i) => `“${raw[i]}”`).join(' and '), costNote = !costs.length ? (/\bgross\b/i.test(h[pi]) ? `“${raw[pi]}” is before costs and the file lists none, so the real result is lower.` : '') : included ? `The profit is already after ${named}, so nothing more was taken off.` : signs.includes(-1) ? `${named} ${costs.length === 1 ? 'was' : 'were'} taken off each trade's profit.` : '';
  const emptyNote = empty ? `${empty} ${empty === 1 ? 'row has' : 'rows have'} no profit (an open or cancelled trade, for example) and ${empty === 1 ? 'was' : 'were'} left out.` : '';
  const out = ['date,strategy', ...days.map((d, i) => `${d},${r[i].toFixed(8)}`)];
  return { csv: out.join('\n'), list, trades: list.length, days: days.length, accountSize, profitColumn: raw[pi], closeColumn: raw[ci], runningFrom, costColumns: costs.map((i) => raw[i]), costNote: [begun, costNote, emptyNote].filter(Boolean).join(' ') };
}

/**
 * True for a list of orders: what was bought and sold, with no profit or return. Its numbers are share counts and prices, and
 * judging "Quantity" as if it were returns gives a confident answer about nothing.
 */
export function isOrderList(names) {
  const h = names.map((n) => String(n).trim().replace(/^"|"$/g, '')), has = (re) => h.some((x) => re.test(x));
  return has(/^((filled?|order)\s*)?(quantity|qty)$|^shares$/i) && has(/price$/i) && has(/^((order\s*)?(type|status|side|action)|direction)$/i)
    && !has(PROFIT_RE) && !has(/\b(rets?|returns?|strategy|equity|balance|nav|pnl|profit)\b|p\s*[&/]\s*l|%/i);
}
export const ORDERS = { what: 'This is a list of orders. It shows what was bought and sold, but not what was made or lost.',
  how: 'Export the closed trades, or the account’s daily value, instead. In QuantConnect that is “Download Results” on the Overview tab, or “Download Trades” on the Trades tab.' };

/** A column of its own for the time, beside the date. MetaTrader writes <TIME>. */
export const TIME_COLUMN = /^<?(time|hour|uhrzeit|hora)>?$/i;
/** The time of day in "2024-01-02 10:30" or "2024-01-02T10:30:00Z", or in "10:30 PM", as seconds; NaN without one. */
export function daySeconds(s) {
  const m = String(s).match(/(?:^|[T\s])"?(\d{1,2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?\s*([ap]m)?/i);
  return m ? ((m[4] ? (+m[1] % 12) + (/p/i.test(m[4]) ? 12 : 0) : +m[1]) * 60 + +m[2]) * 60 + +(m[3] || 0) : NaN;
}
/**
 * Several rows a day with rising times (hourly bars): gives, for each day, the places of its rows. Null when every day has one row, or
 * when a row has no time or repeats one, since that is a different fault: two stocks in one column, or a row pasted twice.
 * On the Sunday night the clocks go back, an hour does come twice.
 */
function sameDay(dates, times) {
  const days = []; let turned = null;
  for (let i = 0; i < dates.length; i++) {
    if (i && dates[i] === dates[i - 1]) {
      const back = times[i] > times[i - 1] - 3600 && times[i] < 4 * 3600 && dates[i] !== turned && new Date(dates[i]).getUTCDay() === 0;
      if (!(times[i] > times[i - 1])) {
        // In a file of hours, name the row at fault. Otherwise the check of the dates says that the day has more than one row.
        if (!back && times.every(Number.isFinite) && dates.some((d, k) => k && d === dates[k - 1] && times[k] > times[k - 1])) throw new Error(`${dates[i]} ${new Date(times[i] * 1000).toISOString().slice(11, 16)} ${times[i] === times[i - 1] ? 'has more than one row' : 'comes after a later time'}. Give each time one row, in order, and each stock or strategy a column of its own.`);
        if (!back) return null;
        turned = dates[i];
      }
      days.at(-1).push(i);
    } else days.push([i]);
  }
  return days.length < dates.length ? days : null;
}

const PRICES = /^(open|high|low|close|price|adj(usted)?\.? close|volume|dividends|stock splits|capital gains)$/;
// Indicators drawn from a price, and what a rule held or decided. Neither is a result.
const STUDY = /^((sma|ema|wma|hma|dema|tema|vwap|rsi|macd|atr|adx|cci|roc|obv|mfi|stoch(astic)?|z ?score|momentum|volatility|bollinger|boll|bb|donchian|keltner|ma|moving average|(fast|slow|short|long) (sma|ema|ma)|(upper|lower|middle|mid)( (bb|band|channel))?)( ?[a-z]?\d+)*( (signal|hist(ogram)?|line|upper|lower|middle|mid|band|k|d))*|\d+ ?(day )?(sma|ema|ma))$/;
const HELD = /^((target )?(positions?|weights?|exposure)|(trade |trading )?signals?|(buy|sell|entry|exit|long|short)( or sell)? (signals?|flags?))$/;
const SIGNALS = { what: 'This file has prices and signals, but not what the strategy made.', how: 'Add a column with its daily returns or its balance, then check it again. Judged as it is, only the price would be checked.' };
/** A column of figures as people write them, by the page's rule (numberReader in ui/tidy.js): "$1,234.50", "1.234,5", "−0.5 %". An empty cell is NaN. */
function plainFigures(cells) {
  const bare = cells.map((c) => c.replace(/[$€£%\s\u00a0\u202f]/g, '').replace(/[−–]/g, '-')), percent = cells.filter((c) => c.endsWith('%')).length > cells.filter(Boolean).length / 2;
  // A comma is a decimal comma when some cell can't be read with it as a thousands mark (0,5 or 1.234,5).
  const decimal = bare.some((c) => /^-?[\d.]*,\d+$/.test(c) && !/^-?[1-9]\d{0,2}(,\d{3})+$/.test(c)) || (percent && bare.some((c) => c.includes(',')) && !bare.some((c) => c.includes('.')));
  return bare.map((c) => (c === '' ? NaN : Number(decimal ? c.replace(/\./g, '').replace(',', '.') : c.replace(/,(?=\d{3}(\D|$))/g, ''))));
}

/**
 * A table of prices with nothing in it that a strategy made. With signals or positions there is no result to check: { error }.
 * Otherwise it is buying and holding: { use: places of the price and a benchmark, studies: whether indicators stood beside it }.
 * Null for any other table. `cells` holds the text of each column.
 */
export function priceFile(names, cells) {
  const all = names.map((n, j) => ({ j, name: String(n), n: String(n).toLowerCase().replace(/[()_\s-]+/g, ' ').trim(), v: cells[j].filter((c) => c !== '') })).filter((c) => c.v.length);
  const price = (c) => PRICES.test(c.n), study = (c) => STUDY.test(c.n), signal = (c) => !study(c) && (HELD.test(c.n) || c.v.every((x) => /^(-?[01](\.0+)?|true|false)$/i.test(x)));
  const bench = all.filter((c) => !price(c) && columnRole(c.name) === 'benchmark').slice(0, 1), rest = all.filter((c) => !bench.includes(c));
  const at = rest.find((c) => /^adj(usted)?\.? close$/.test(c.n)) ?? rest.find((c) => /^(close|price)$/.test(c.n));
  if (!at || rest.length < 2 || !rest.every((c) => price(c) || study(c) || signal(c))) return null;
  return rest.some((c) => !price(c) && signal(c)) ? { error: SIGNALS } : { use: [at, ...bench].map((c) => c.j), studies: rest.some(study) };
}

/** Which rows of a column carry a percent sign and which have a figure without one. Zeros are in neither: 0 and 0% are the same. A loss can stand in brackets: (1.2%). */
export function percentSigns(cells) {
  const signed = [], bare = [];
  cells.forEach((c, i) => { if (/[1-9]/.test(c)) (/%\s*\)?$/.test(c) ? signed : bare).push(i); });
  return { signed, bare };
}
export function parseReturnsCsv(text, opt = {}) {
  if (isTradeLog(text)) {
    const t = tradesToReturnsCsv(text, opt);
    const parsed = parseReturnsCsv(t.csv);
    return { ...parsed, trades: t.list, fromTrades: { trades: t.trades, days: t.days, accountSize: t.accountSize, assumedAccount: !opt.accountSize, profitColumn: t.profitColumn, closeColumn: t.closeColumn, costColumns: t.costColumns, costNote: t.costNote } };
  }
  const lines = String(text || '').replace(/^﻿/, '').split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith('#'));
  if (!lines.length) throw new Error('This file is empty. Export it again and check that it holds your results.');
  if (lines.length < 3) throw new Error('This does not read as returns yet: it needs a date and a return on each line, two lines or more.');
  if (lines.length - 1 > MAX_ROWS) throw new Error(`Too many rows (${lines.length - 1}); the limit is ${MAX_ROWS}.`);
  // A comma inside quotes belongs to the name or the figure: "my, rule" is one column and "10,050.20" one balance.
  const delim = [',', ';', '\t'].map((d) => [d, splitCsv(lines[0], d).length]).sort((a, b) => b[1] - a[1])[0][0];
  const header = splitCsv(lines[0], delim);
  if (header.length < 2) throw new Error('Need at least two columns: date and strategy returns.');
  if (isOrderList(header)) throw new Error(`${ORDERS.what} ${ORDERS.how}`);
  let rows = lines.slice(1).map((l) => splitCsv(l, delim));
  // Seconds since 1970 and Excel's day numbers stand for dates when the whole column is written so.
  const stamps = rows.map((r) => r[0].trim().replace(/^"|"$/g, '')), told = stamps.every(unixTime) ? stamps.map(unixTime) : excelDays(header[0], stamps);
  if (told) rows = rows.map((r, i) => [told[i], ...r.slice(1)]);
  let dates = rows.map((r) => normDate(r[0]));
  if (dates.every((d) => !d)) { const months = rows.map((r) => monthEnd(r[0])); if (months.every(Boolean)) dates = months; }
  const bad = dates.findIndex((d) => !d);
  if (bad >= 0 && rows.every((r) => /^"?(19|20)\d\d"?$/.test(r[0].trim()))) throw new Error(tooFar('a year'));
  if (bad >= 0) throw new Error(`Row ${bad + 2}: "${String(rows[bad][0]).slice(0, 30)}" is not a date (use YYYY-MM-DD).`);
  // Many exports put the newest day first. Only a file that runs backwards from end to end is turned around; a shuffled one is still refused.
  if (dates.length > 1 && dates.every((d, i) => !i || d < dates[i - 1])) { dates.reverse(); rows.reverse(); }
  // A blank cell is no figure (NaN), never 0: a blanked losing day must not pass for a flat one. A column with nothing in it
  // (a comma at the end of each line) is not a version tried.
  const cell = (r, j) => String(r[j + 1] ?? '').trim().replace(/^"|"$/g, '').trim().replace(EMPTY_RE, '').replace(/^\((.*\d.*)\)$/, '-$1');
  const bars = priceFile(header.slice(1), header.slice(1).map((_, j) => rows.map((r) => cell(r, j)))); if (bars?.error) throw new Error(`${bars.error.what} ${bars.error.how}`);
  const cols = header.slice(1).map((name, j) => ({ name: name || `col${j + 2}`, blank: rows.map((r) => cell(r, j) === ''), raw: plainFigures(rows.map((r) => cell(r, j))) }))
    .map((c, j) => ({ ...c, j, filled: c.blank.filter((x) => !x).length })).filter((c) => c.filled && (!bars || bars.use.includes(c.j)));
  // "1.5%" in the cells says percent as clearly as "%" in the heading does; the sign used to be dropped, and 1.5 read as 150%.
  // A flat day is often written 0 beside them, which says nothing about the unit: 0 and 0% are the same.
  for (const c of cols) if (!/%|pct|percent/i.test(c.name)) { const { signed, bare } = percentSigns(rows.map((r) => cell(r, c.j))); if (signed.length && !bare.length) c.name += ' (%)'; else if (signed.length) c.mixed = [signed[0], bare[0]].sort((a, b) => a - b); }
  const numeric = cols.filter((c) => c.raw.filter(Number.isFinite).length >= c.filled * 0.9);
  if (!numeric.length) {
    // A column that is mostly numbers but has stray text ("n/a", "Infinity", a blank) is a data fault, not a missing column:
    // say which column and where, so the fix is obvious.
    const best = cols.map((c) => ({ c, ok: c.raw.filter(Number.isFinite).length })).sort((x, y) => y.ok - x.ok)[0];
    if (best && best.ok >= best.c.raw.length * 0.5) {
      const at = best.c.raw.findIndex((v, i) => !best.c.blank[i] && !Number.isFinite(v));
      throw new Error(`Column "${best.c.name}" has ${best.c.filled - best.ok} of ${best.c.raw.length} values that are not numbers (first: row ${at + 2}, "${cell(rows[at], best.c.j).slice(0, 20)}"). Fix or remove those rows.`);
    }
    throw new Error('No numeric column found after the date column.');
  }
  const aside = helperColumns(numeric.map((c) => c.name)), ignored = bars ? header.slice(1).filter((n, j) => n && !bars.use.includes(j)) : numeric.filter((_, i) => aside.has(i)).map((c) => c.name);
  for (let i = numeric.length - 1; i >= 0; i--) if (aside.has(i)) numeric.splice(i, 1);
  for (const c of numeric) if (c.mixed) throw new Error(`Some cells of "${c.name}" have a percent sign and some don't: ${c.mixed.map((i) => `"${cell(rows[i], c.j).slice(0, 20)}" on ${dates[i]}`).join(', ')}.`);
  for (const c of numeric) Object.assign(c, figuresOf(c.name, c.raw));
  const kindOf = (c) => (c.running ? 'equity' : c.factors || c.unit ? 'returns' : columnKind(c.name, c.raw));
  const not = notResults(numeric.map((c) => ({ name: c.name, raw: c.raw, kind: c.running ? 'running' : kindOf(c) }))); ignored.push(...numeric.filter((_, i) => not.has(i)).map((c) => c.name));
  for (let i = numeric.length - 1; i >= 0; i--) if (not.has(i)) numeric.splice(i, 1);
  const factorCols = numeric.filter((c) => FACTOR_RE.test(c.name));
  const named = numeric.find((c) => BENCH_RE.test(c.name) && !factorCols.includes(c)), market = named ? null : numeric[marketColumn(numeric.map((c) => c.name))] ?? null;
  const bench = named || market;
  let others = numeric.filter((c) => c !== bench && !factorCols.includes(c));
  if (!others.length) throw new Error(`Only a benchmark column was found ("${bench.name}"); add your strategy returns.`);
  const again = others.every((c) => kindOf(c) !== 'equity') ? repeats(others) : { out: new Set() };
  if (again.out.size) {
    for (const i of again.out) ignored.push(others[i].name);
    others = [others[again.first], ...others.filter((_, i) => i !== again.first && !again.out.has(i))];
  }
  // Logarithmic returns add up, simple ones compound: left as they are, a gain reads too small and a loss too large.
  for (const c of [...others, ...(bench ? [bench] : [])]) if (LOG_RE.test(c.name) && !c.running && !c.factors && kindOf(c) !== 'equity') { const by = kindOf(c) === 'percent' ? 100 : 1; c.raw = c.raw.map((x) => Math.expm1(x / by)); c.unit = 'log'; }
  // Dates without a figure for the strategy or its benchmark are left out. Blanks before the first or after the last figure
  // only say when it ran; the ones in between are counted, because they can hide losses. In a balance the change carries over.
  const need = [others[0], ...(bench ? [bench] : [])];
  for (const c of need) {
    const at = c.raw.findIndex((x, i) => !c.blank[i] && !Number.isFinite(x));
    if (at >= 0) throw new Error(`On ${dates[at]}, "${c.name}" says "${cell(rows[at], c.j).slice(0, 20)}", which is not a number.`);
    // A balance of zero or less is not a list of returns: "equity" that starts at 0 is a running profit.
    const low = BALANCE_RE.test(plainName(c.name)) && kindOf(c) === 'returns' && median(c.raw.filter(Number.isFinite).map(Math.abs)) >= 10 ? c.raw.findIndex((x, i) => !c.blank[i] && x <= 0) : -1;
    if (low >= 0) throw new Error(`"${c.name}" is ${c.raw[low].toLocaleString('en-US')} on ${dates[low]}. A return can't be worked out from a balance of zero or less.`);
  }
  const full = rows.map((_, i) => need.every((c) => !c.blank[i]));
  const from = full.indexOf(true), to = full.lastIndexOf(true);
  if (from < 0) throw new Error('No date has a figure for both the strategy and the benchmark.');
  const balances = need.every((c) => kindOf(c) === 'equity');
  const blanks = balances ? 0 : full.slice(from, to).filter((x) => !x).length;
  if (full.includes(false)) {
    const keep = (x) => x.filter((_, i) => full[i]);
    for (const c of numeric) { c.raw = keep(c.raw); c.blank = keep(c.blank); }
    rows = keep(rows); dates = keep(dates);
  }
  // A version or factor with no figure for a day the strategy has: flat that day.
  for (const c of numeric) if (!need.includes(c) && c.blank.includes(true)) {
    const equity = kindOf(c) === 'equity'; let last = c.raw[c.blank.indexOf(false)] ?? 0;
    c.raw = c.raw.map((x, i) => (c.blank[i] ? (equity ? last : 0) : (last = x)));
  }
  const conv = (c) => { const kind = kindOf(c); return { name: c.name, kind, ...(c.running && { running: true }), ...(c.factors && { factors: true }), ...(c.unit && { unit: c.unit }), r: toReturns(kind, c.raw) }; };
  const strat = conv(others[0]);
  const variants = [];
  for (const v of others.slice(1).map(conv)) if ([strat, ...variants].some((s) => sameBets(s.r, v.r))) ignored.push(v.name); else variants.push(v);
  const b = bench ? conv(bench) : null;
  // Factor files (Ken French) are in percent; daily decimal returns are tiny. Detect per column.
  // One factor file uses one unit, so if any factor column looks like percent, all are treated as percent.
  const looksPct = (c) => /%/.test(c.name) || mean(c.raw.filter(Number.isFinite).map(Math.abs)) > 0.1;
  const pct = factorCols.some(looksPct);
  const factors = factorCols.map((c) => ({ name: c.name, key: factorKey(c.name), percent: pct, r: c.raw.map((x) => (pct ? x / 100 : x)) }));
  // Equity columns lose their first row; align everything to the shortest series from the end.
  const n = Math.min(strat.r.length, ...(b ? [b.r.length] : []), ...variants.map((v) => v.r.length), ...factors.map((f) => f.r.length));
  const last = (x) => x.slice(x.length - n), clock = Math.max(0, header.findIndex((h, j) => j && TIME_COLUMN.test(h)));
  // A column of names that repeat ("AAPL", "MSFT") says that the rows of a day belong to different stocks, so they are not one record's hours.
  const stocks = cols.some((c) => { if (c.j + 1 === clock || c.raw.some(Number.isFinite)) return false; const n = new Set(rows.map((r) => cell(r, c.j))).size; return n > 1 && n <= rows.length / 2; });
  const days = stocks ? null : sameDay(last(dates), last(rows).map((r) => daySeconds(r[clock])));
  // Hours are compounded into the day's return; what is annualised, and every check after this, is about days.
  const tail = (all) => { const x = last(all); return days ? days.map((d) => (typeof x[0] === 'string' ? x[d[0]] : d.reduce((g, i) => g * (1 + x[i]), 1) - 1)) : x; };
  return {
    intraday: days ? n : null, dates: tail(dates), strategy: { ...strat, r: tail(strat.r) }, benchmark: b && { ...b, r: tail(b.r) },
    variants: variants.map((v) => ({ ...v, r: tail(v.r) })), factors: factors.map((f) => ({ ...f, r: tail(f.r) })), delimiter: delim, blanks, ignored, market: market?.name ?? null,
  };
}

/** Rows per year from the median gap between dates: daily 252 (365 when weekends are in it), weekly 52, monthly 12; null if irregular. */
export function periodicity(dates) {
  if (dates.length < 2) return null;
  const gaps = dates.slice(1).map((d, i) => (Date.parse(d) - Date.parse(dates[i])) / 86400000).sort((a, b) => a - b);
  const g = gaps[gaps.length >> 1];
  if (g <= 1.6) return { name: 'daily', ppy: everyDay(dates) ? 365 : 252 };
  if (g >= 5 && g <= 9) return { name: 'weekly', ppy: 52 };
  if (g >= 25 && g <= 35) return { name: 'monthly', ppy: 12 };
  return null;
}
const tooFar = (every) => `These returns are ${every} apart, which is too far to check. Export daily, weekly or monthly returns instead.`;
/** Why dates that are not daily, weekly or monthly can't be checked, and what to bring instead. */
export function spacingText(dates) {
  const gaps = dates.slice(1).map((d, i) => Math.round((Date.parse(d) - Date.parse(dates[i])) / 86400000)).sort((a, b) => a - b), g = gaps[gaps.length >> 1];
  if (!(g > 0)) return 'One row is not enough to check. Export daily, weekly or monthly returns.';
  // Over a few rows, one weekend is enough to look irregular: the number of rows is the real problem.
  if (dates.length < 10 && g <= 35) return `Only ${dates.length} rows are not enough to check. Export at least ${MIN_ROWS.daily} daily, ${MIN_ROWS.weekly} weekly or ${MIN_ROWS.monthly} monthly returns.`;
  if (gaps.filter((x) => Math.abs(x - g) <= 0.2 * g).length >= 0.8 * gaps.length) {
    if (g > 35) return tooFar(g >= 85 && g <= 95 ? 'three months' : g >= 360 && g <= 370 ? 'a year' : `about ${g} days`);
    return `These returns are about ${g} days apart. The check needs daily, weekly or monthly returns.`;
  }
  return `The dates are irregular: usually ${g} days apart, but not always. If each row is a trade, use a list with each trade’s profit in money. If days without a trade were left out, add them with a return of 0.`;
}
const MIN_ROWS = { daily: 60, weekly: 52, monthly: 36 };

/**
 * A bootstrap range for an average, widened for a short record. Resampling blocks understates the spread by about one block's
 * share of the data, and a few blocks say little about how wide the spread is (the t-distribution's correction, (z³ + z) / 4 per
 * block). Without this the 95% range missed the truth 6 to 13% of the time instead of 5%.
 */
export function honestRange(ci, centre, blocks) {
  const k = (1 + 1.21 / blocks) / Math.sqrt(1 - Math.min(0.5, 1 / blocks));
  return { ...ci, lo: centre + (ci.lo - centre) * k, hi: centre + (ci.hi - centre) * k };
}

/** How far a readable series is from the fewest returns a report needs: { have, need, freq }, or null when there are enough. */
export function shortfall(dates) {
  const freq = periodicity(dates)?.name, need = MIN_ROWS[freq];
  return need > dates.length ? { have: dates.length, need, freq } : null;
}

/** Problems that make a report meaningless (errors) or that the user should know about (warnings). */
export function checkSeries(dates, r, bench) {
  const errors = [], warnings = [];
  for (let i = 1; i < dates.length; i++) {
    if (dates[i] <= dates[i - 1]) { errors.push(dates[i] === dates[i - 1] ? `${dates[i]} has more than one row. Give each day one row, and each stock or strategy a column of its own.` : `Dates must increase: ${dates[i]} comes after ${dates[i - 1]}.`); break; }
  }
  const nonFinite = r.findIndex((x) => !Number.isFinite(x));
  if (nonFinite >= 0) errors.push(`Return on ${dates[nonFinite]} is missing or not a number.`);
  if (bench && bench.some((x) => !Number.isFinite(x))) errors.push('The benchmark column has missing or non-numeric values.');
  const per = periodicity(dates);
  if (!per) errors.push(spacingText(dates));
  else if (r.length < MIN_ROWS[per.name]) errors.push(`Only ${r.length} ${per.name} returns; need at least ${MIN_ROWS[per.name]}.`);
  if (!errors.length) {
    const m = mean(r), s = Math.sqrt(mean(r.map((x) => (x - m) ** 2)));
    if (!(s > 1e-9 * Math.abs(m))) errors.push('Every return is the same, so there is nothing to test.'); // rounding leaves a trace of movement in 0.0004, 0.0004, …
    if (r.some((x) => Math.abs(x) > (per.name === 'daily' ? 0.5 : 1))) warnings.push(`Some ${per.name} returns are above ${per.name === 'daily' ? 50 : 100}%. If your column is in percent, name it with "%" or "pct".`);
    if (r.length < per.ppy) warnings.push('Less than a year of data: every statistic here is very uncertain.');
    if (per.ppy === 365) warnings.push('This record includes weekends, so a year is 365 days here, not 252.');
    if (per.name !== 'daily') warnings.push(`${per.name[0].toUpperCase() + per.name.slice(1)} returns: annualised with ${per.ppy} periods a year; tail-risk figures are per ${per.name.replace('ly', '')}.`);
    const zeros = r.filter((x) => x === 0).length / r.length;
    if (zeros > 0.5) warnings.push(`${Math.round(zeros * 100)}% of days have a return of exactly zero (mostly in cash?). Statistics use every day, including flat ones.`);
  }
  return { errors, warnings };
}

const curveOf = (r) => { const c = [10000]; for (const x of r) c.push(c.at(-1) * (1 + x)); return c; };

/** Calendar-year returns; a year is complete with at least 90% of a full year's rows. dates/curves share indexes. */
function yearlyP(dates, curve, bench, ppy) {
  const out = [];
  let y = null, s = 0, n = 0;
  for (let i = 1; i < dates.length; i++) {
    const yr = dates[i].slice(0, 4);
    if (yr !== y) {
      if (y) out.push({ year: y, ret: curve[i - 1] / curve[s] - 1, bench: bench[i - 1] / bench[s] - 1, complete: n >= 0.9 * ppy });
      y = yr; s = i - 1; n = 0;
    }
    n++;
  }
  if (y) out.push({ year: y, ret: curve.at(-1) / curve[s] - 1, bench: bench.at(-1) / bench[s] - 1, complete: n >= 0.9 * ppy });
  return out;
}

/** riskReport annualises with 252 periods; rescale its annualised fields for weekly or monthly data. */
function rescale(rep, ppy) {
  if (ppy === PERIODS) return rep;
  const k = ppy / PERIODS, rk = Math.sqrt(k);
  const out = { ...rep };
  for (const f of ['vol', 'downsideDev', 'trackingError', 'sharpe', 'informationRatio']) if (Number.isFinite(out[f])) out[f] *= rk;
  if (Number.isFinite(out.alphaAnnual)) out.alphaAnnual *= k;
  return out;
}

/**
 * Minimum backtest length (Bailey, Borwein, López de Prado & Zhu 2014): years of data needed before an annual Sharpe
 * of `srAnnual` beats what the best of `trials` skill-less versions would show by luck.
 */
export function minBacktestYears(srAnnual, trials) {
  if (!(srAnnual > 0)) return Infinity; // no edge: no amount of data makes the claim
  if (!(trials > 1)) return 0;
  const e = (1 - GAMMA) * normInv(1 - 1 / trials) + GAMMA * normInv(1 - 1 / (trials * Math.E));
  return (e * e) / (srAnnual * srAnnual);
}

/** Periods of holdout needed for the mean excess return to reach t = 1.96 (i.i.d. approximation). */
export function holdoutNeeded(active) {
  const m = mean(active), sd = Math.sqrt(active.reduce((a, x) => a + (x - m) ** 2, 0) / Math.max(1, active.length - 1));
  if (!(m > 0) || !(sd > 0)) return null;
  return Math.ceil(((1.96 * sd) / m) ** 2);
}

/** Ordinary least squares with an intercept. Returns coefficients, standard errors, t-stats and R². */
export function ols(y, X) {
  const n = y.length, k = X[0].length + 1;
  const A = X.map((row) => [1, ...row]);
  const XtX = Array.from({ length: k }, (_, i) => Array.from({ length: k }, (_, j) => A.reduce((s, r) => s + r[i] * r[j], 0)));
  const Xty = Array.from({ length: k }, (_, i) => A.reduce((s, r, t) => s + r[i] * y[t], 0));
  const inv = invert(XtX);
  if (!inv) return null;
  const b = inv.map((row) => row.reduce((s, v, j) => s + v * Xty[j], 0));
  const resid = y.map((v, t) => v - A[t].reduce((s, x, j) => s + x * b[j], 0));
  const sse = resid.reduce((s, e) => s + e * e, 0), ym = mean(y), sst = y.reduce((s, v) => s + (v - ym) ** 2, 0);
  const s2 = sse / Math.max(1, n - k);
  const se = inv.map((row, i) => Math.sqrt(Math.max(0, row[i] * s2)));
  return { b, se, t: b.map((v, i) => (se[i] > 0 ? v / se[i] : 0)), r2: sst > 0 ? 1 - sse / sst : 0, n };
}
function invert(M) {
  const n = M.length, A = M.map((r, i) => [...r, ...Array.from({ length: n }, (_, j) => (i === j ? 1 : 0))]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
    if (Math.abs(A[p][c]) < 1e-14) return null;
    [A[c], A[p]] = [A[p], A[c]];
    const d = A[c][c];
    for (let j = 0; j < 2 * n; j++) A[c][j] /= d;
    for (let r = 0; r < n; r++) if (r !== c) { const f = A[r][c]; for (let j = 0; j < 2 * n; j++) A[r][j] -= f * A[c][j]; }
  }
  return A.map((r) => r.slice(n));
}

/** Factor regression of the strategy's excess return (over rf if given) on the supplied factor columns. */
function factorModel(r, factors, ppy) {
  const rf = factors.find((f) => f.key === 'rf');
  const fs = factors.filter((f) => f.key !== 'rf');
  if (!fs.length || r.length < 30) return null;
  const y = r.map((x, i) => x - (rf ? rf.r[i] : 0));
  const res = ols(y, r.map((_, i) => fs.map((f) => f.r[i])));
  if (!res) return null;
  return {
    factors: fs.map((f) => f.name), riskFree: rf ? rf.name : null,
    alphaAnnual: res.b[0] * ppy, alphaT: res.t[0],
    loadings: fs.map((f, j) => ({ factor: f.name, beta: res.b[j + 1], t: res.t[j + 1] })), r2: res.r2, n: res.n,
  };
}

/**
 * opt: { trials (variants you tried in total, ≥ 1), holdoutStart (YYYY-MM-DD: the first day you did NOT tune on),
 *        seed }. Without a declared holdout, the last 30% is used and the verdict can't be "Robust", because we
 *        can't know whether you tuned on it.
 */
export function evidenceReport(parsed, opt = {}) {
  const { dates, strategy, benchmark, variants = [], factors = [] } = parsed;
  const r = strategy.r;
  const rb = benchmark ? benchmark.r : r.map(() => 0);
  const { errors, warnings } = checkSeries(dates, r, benchmark?.r);
  if (errors.length) return { ok: false, errors, warnings };
  const per = periodicity(dates), ppy = per.ppy;
  const block = Math.max(3, Math.round((20 * ppy) / PERIODS));
  const trialsIn = Math.max(1, Math.floor(Number(opt.trials) || 1));
  const trials = Math.max(trialsIn, 1 + variants.length);
  if (trialsIn < 1 + variants.length) warnings.push(`You listed ${variants.length} variant column(s), so trials is at least ${1 + variants.length}.`);
  if (trialsIn === 1 && !variants.length) warnings.push('Trials is 1: the Deflated Sharpe assumes this was the only version you ever tried. If you tried others, enter how many.');
  if (parsed.ignored?.length) warnings.push(`Judged "${strategy.name}". Not used: ${parsed.ignored.map((x) => `"${x}"`).join(', ')} (working columns, not strategies).`);
  if (strategy.factors) warnings.push(`"${strategy.name}" was read as growth factors: 1.002 is a gain of 0.2%.`);
  if (strategy.running) warnings.push(`"${strategy.name}" is a running total, so each period's return was worked out from it.`);
  if (parsed.market) warnings.push(`Judged "${strategy.name}". "${parsed.market}" was read as the market's own returns and used as the benchmark.`);
  if (!benchmark) warnings.push('No benchmark column, so excess return is measured against cash (0%). Add a "benchmark" column (e.g. SPY daily returns) for a fair comparison.');

  // Curves have one more point than returns; point i+1 is the value after dates[i].
  const curve = curveOf(r), bcurve = curveOf(rb);
  const cDates = [dates[0], ...dates];
  const n = r.length;
  let m; // first OOS return index
  const declared = Boolean(opt.holdoutStart && normDate(opt.holdoutStart));
  if (declared) {
    const h = normDate(opt.holdoutStart);
    m = dates.findIndex((d) => d >= h);
    if (m < 0) return { ok: false, errors: [`The holdout start ${h} is after your last date (${dates.at(-1)}).`], warnings };
    if (m < 20) warnings.push('Almost all of the data is in the holdout; the in-sample part is too short to compare.');
  } else {
    m = Math.floor(n * 0.7);
  }
  const a = 0, b = curve.length - 1, mc = m; // curve index of the value before the first OOS return is m
  const full = rescale(riskReport(curve, bcurve, a, b, [], n / ppy), ppy);
  const oos = rescale(riskReport(curve, bcurve, mc, b, [], (n - m) / ppy), ppy);
  const rO = r.slice(m), rbO = rb.slice(m);
  const active = rO.map((x, i) => x - rbO[i]);
  const excessAnnual = mean(active) * ppy;
  const minCI = ppy >= PERIODS ? 40 : ppy >= 52 ? 26 : 12;
  const ci = active.length >= minCI ? honestRange(blockBootstrap([active], (x) => mean(x) * ppy, { seed: opt.seed ?? 11, block }), excessAnnual, active.length / block) : { lo: -Infinity, hi: Infinity, median: excessAnnual };
  const ds = deflatedSharpe(rO, trials);
  const years = yearlyP(cDates, curve, bcurve, ppy);
  const complete = years.filter((y) => y.complete);
  const robustShare = complete.length >= 3 ? complete.filter((y) => y.ret > y.bench).length / complete.length : null;
  const sh = (x) => { const mm = mean(x); const s = Math.sqrt(x.reduce((acc, v) => acc + (v - mm) ** 2, 0) / Math.max(1, x.length - 1)); return s > 0 ? (mm / s) * Math.sqrt(ppy) : 0; };
  let evidence = classifyEvidence({
    oosYears: oos.years, active: false, oosTrades: null, oosExcessAnnual: excessAnnual, oosMaxDD: oos.maxDD, oosBenchMaxDD: oos.benchMaxDD,
    oosSharpe: oos.sharpe, oosBenchSharpe: sh(rbO), excessCI: ci, dsr: ds.dsr, trials, robustShare,
  });
  // classifyEvidence words robustness as "stocks"; for a returns file it is calendar years.
  evidence = { ...evidence, why: evidence.why.map((w) => w.replace('Not yet tested across 10 stocks.', 'Fewer than 3 complete calendar years, so year-by-year robustness is unknown.')
    .replace(/Beat buy-and-hold on only (\d+) of 10 stocks\./, (_, k) => `Beat the benchmark in only ${k * 10}% of complete calendar years (need 70%).`)
    .replace(/beat buy-and-hold on (\d+) of 10 stocks\./, (_, k) => `beat the benchmark in ${k * 10}% of complete calendar years.`)) };
  if (!declared && evidence.key === 'robust') {
    evidence = { label: 'Promising', key: 'promising', why: [...evidence.why, 'No holdout date was declared, so we can\'t rule out that the last 30% was used for tuning. Enter the first date you did not tune on to allow a "Robust" verdict.'] };
  }
  let rc = null;
  if (variants.length) {
    const ex = [r, ...variants.map((v) => v.r)].map((x) => x.slice(m).map((v, i) => v - rbO[i]));
    rc = realityCheck(ex, { seed: opt.seed ?? 13, block });
    if (rc) { rc.names = [strategy.name, ...variants.map((v) => v.name)]; rc.bestMeanAnnual *= ppy / PERIODS; rc.spa = spaTest(ex, { seed: (opt.seed ?? 13) + 4, block }); }
  }
  // What it would take: minimum backtest length for this Sharpe and trial count, and holdout needed for t = 1.96.
  const oosSharpe = oos.sharpe;
  const minYears = minBacktestYears(oosSharpe, trials);
  const needN = holdoutNeeded(active);
  const sufficiency = {
    minBacktestYears: minYears, haveYears: n / ppy, enough: minYears <= n / ppy,
    minTrackYears: minTrackRecord(r) / ppy, // years of returns like these needed for 95% confidence that Sharpe > 0
    holdoutPeriodsNeeded: needN, holdoutPeriodsHave: n - m,
    moreMonthsNeeded: needN == null ? null : Math.max(0, Math.ceil(((needN - (n - m)) / ppy) * 12)),
  };
  const fm = factors.length ? factorModel(r, factors, ppy) : null;
  if (factors.length && !fm) warnings.push('Factor columns were found but the regression could not run (too few rows or collinear factors).');
  return {
    ok: true, warnings, evidence,
    meta: {
      frequency: per.name, periodsPerYear: ppy,
      from: dates[0], to: dates.at(-1), returns: n, holdoutStart: dates[m], holdoutDeclared: declared, oosReturns: n - m,
      strategy: strategy.name, strategyKind: strategy.kind, benchmark: benchmark?.name ?? null, variants: variants.map((v) => v.name), trials,
    },
    full, oos, years, robustShare,
    stats: { excessAnnual, excessCI: ci, neweyWest: neweyWestT(active), psr: psr(rO), dsr: ds.dsr, srStarAnnual: ds.srStarAnnual * Math.sqrt(ppy / PERIODS), trials },
    realityCheck: rc, sufficiency, factorModel: fm,
    curve: { dates: cDates, strategy: curve, benchmark: bcurve },
  };
}

/** Plain-text report for the command line. */
export function formatReport(rep) {
  if (!rep.ok) return ['Could not build a report:', ...rep.errors.map((e) => `  - ${e}`), ...rep.warnings.map((w) => `  ! ${w}`)].join('\n');
  const p = (x, d = 1) => (Number.isFinite(x) ? `${(x * 100).toFixed(d)}%` : '—');
  const s = rep.stats, mt = rep.meta;
  const lines = [
    `COMPASS EVIDENCE REPORT  ${mt.strategy}${mt.benchmark ? ` vs ${mt.benchmark}` : ' vs cash'}  ${mt.from} → ${mt.to} (${mt.returns} ${mt.frequency} returns)`,
    '',
    `Verdict: ${rep.evidence.label.toUpperCase()}`,
    ...rep.evidence.why.map((w) => `  - ${w}`),
    '',
    `Out of sample: from ${mt.holdoutStart} (${mt.oosReturns} periods, ${mt.holdoutDeclared ? 'declared holdout' : 'last 30%, not declared'})`,
    `  Excess return / yr     ${p(s.excessAnnual)}   95% interval ${p(s.excessCI.lo)} to ${p(s.excessCI.hi)}`,
    `  Newey-West t           ${Number.isFinite(s.neweyWest.t) ? s.neweyWest.t.toFixed(2) : '—'}`,
    `  Prob. Sharpe > 0       ${p(s.psr, 0)}`,
    `  Deflated Sharpe        ${p(s.dsr, 0)} after ${s.trials} trial(s)`,
    `  Sharpe (strategy/bm)   ${rep.oos.sharpe.toFixed(2)}`,
    `  Max drawdown (str/bm)  ${p(-rep.oos.maxDD, 0)} / ${p(-rep.oos.benchMaxDD, 0)}`,
    '',
    `Full period: Sharpe ${rep.full.sharpe.toFixed(2)}, volatility ${p(rep.full.vol, 0)}, max drawdown ${p(-rep.full.maxDD, 0)}, 1-day VaR95 ${p(rep.full.var95, 2)}`,
    rep.robustShare == null ? 'Calendar years: fewer than 3 complete years.' : `Calendar years beating the benchmark: ${Math.round(rep.robustShare * 100)}% of complete years.`,
  ];
  const su = rep.sufficiency;
  if (su) {
    if (su.minBacktestYears === Infinity) lines.push(`Out-of-sample Sharpe is ${rep.oos.sharpe.toFixed(2)}: no length of data can show an edge that isn't there.`);
    else if (su.minBacktestYears > 0) lines.push(`Minimum backtest length for a Sharpe of ${rep.oos.sharpe.toFixed(2)} after ${s.trials} trials: ${su.minBacktestYears.toFixed(1)} years (you have ${su.haveYears.toFixed(1)}).`);
    if (su.moreMonthsNeeded != null) lines.push(su.moreMonthsNeeded === 0 ? 'Holdout length: long enough for the excess return to reach t = 1.96 at its current size.' : `Holdout length: about ${su.moreMonthsNeeded} more months of live or untouched data needed for t = 1.96 at the current excess return.`);
  }
  if (rep.factorModel) {
    const f = rep.factorModel;
    lines.push(`Factor-adjusted alpha: ${p(f.alphaAnnual)} a year (t = ${f.alphaT.toFixed(2)}), R² ${f.r2.toFixed(2)}; loadings ${f.loadings.map((l) => `${l.factor} ${l.beta.toFixed(2)} (t ${l.t.toFixed(1)})`).join(', ')}.`);
  }
  if (rep.realityCheck) lines.push(`White's Reality Check over ${rep.realityCheck.K} variants: best is "${rep.realityCheck.names[rep.realityCheck.best]}", p = ${rep.realityCheck.p.toFixed(3)}${rep.realityCheck.p < 0.05 ? ' (unlikely to be luck from trying them all)' : ' (could be luck from trying them all)'}`);
  if (rep.realityCheck?.spa) lines.push(`Hansen's SPA test (stricter about weak variants): p = ${rep.realityCheck.spa.p.toFixed(3)}`);
  if (rep.warnings.length) lines.push('', 'Warnings:', ...rep.warnings.map((w) => `  ! ${w}`));
  lines.push('', 'Historical analysis of the returns you supplied. Not a forecast and not investment advice.');
  return lines.join('\n');
}

// ------------------------------------------------------------------ share links (summary only, never the returns)
const b64e = (str) => {
  const bytes = new TextEncoder().encode(str);
  let bin = ''; for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const b64d = (s) => {
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/'));
  return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
};
const num = (x) => (Number.isFinite(x) ? Math.round(x * 1e6) / 1e6 : null);
const LABELS = { insufficient: 'Insufficient Evidence', under: 'Underperforming', competitive: 'Competitive', promising: 'Promising', robust: 'Robust Historical Outperformance' };

/** The shareable part of a report: verdict, reasons and headline numbers. No return series. */
export function reportSummary(rep) {
  const s = rep.stats, m = rep.meta;
  return {
    v: 1, key: rep.evidence.key, why: rep.evidence.why.slice(0, 6),
    strategy: m.strategy, benchmark: m.benchmark, frequency: m.frequency, from: m.from, to: m.to, n: m.returns,
    holdout: m.holdoutStart, declared: m.holdoutDeclared, trials: s.trials,
    excess: num(s.excessAnnual), lo: num(s.excessCI.lo), hi: num(s.excessCI.hi), nwt: num(s.neweyWest.t), psr: num(s.psr), dsr: num(s.dsr),
    sharpe: num(rep.oos.sharpe), dd: num(rep.oos.maxDD), bdd: num(rep.oos.benchMaxDD),
    alpha: rep.factorModel ? num(rep.factorModel.alphaAnnual) : null, alphaT: rep.factorModel ? num(rep.factorModel.alphaT) : null,
    rcp: rep.realityCheck ? num(rep.realityCheck.p) : null,
  };
}

export const encodeSummary = (sum) => b64e(JSON.stringify(sum));

/** Decode and validate a shared summary; returns null if it isn't one. Strings are length-capped (callers escape). */
export function decodeSummary(token) {
  try {
    if (typeof token !== 'string' || token.length > 6000) return null;
    const o = JSON.parse(b64d(token));
    if (!o || o.v !== 1 || !Object.hasOwn(LABELS, o.key) || !Array.isArray(o.why)) return null;
    const str = (x, n = 200) => (typeof x === 'string' ? x.slice(0, n) : null);
    const nums = ['n', 'trials', 'excess', 'lo', 'hi', 'nwt', 'psr', 'dsr', 'sharpe', 'dd', 'bdd', 'alpha', 'alphaT', 'rcp'];
    const out = { v: 1, key: o.key, label: LABELS[o.key], why: o.why.slice(0, 6).map((w) => str(w, 300)).filter(Boolean),
      strategy: str(o.strategy, 80), benchmark: str(o.benchmark, 80), frequency: ['daily', 'weekly', 'monthly'].includes(o.frequency) ? o.frequency : 'daily',
      from: str(o.from, 10), to: str(o.to, 10), holdout: str(o.holdout, 10), declared: o.declared === true };
    for (const k of nums) out[k] = Number.isFinite(o[k]) ? o[k] : null;
    return out;
  } catch { return null; }
}
