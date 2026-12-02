// Compass beta - pure logic shared by the browser app and the tests. No DOM access here.

// ------------------------------------------------------------------ commands
export const CODES = {
  GP: { name: 'Chart', level: 1, symbol: true, aliases: ['chart', 'graph', 'price chart'],
    lesson: 'A candlestick shows one period: the body runs from open to close (green if it closed higher), and the thin wicks show the high and low. The bars at the bottom are volume, meaning how many shares traded. Big moves on high volume usually matter more than moves on low volume. The two lines are 20- and 50-period moving averages: when price stays above them, the trend is up.' },
  GIP: { name: 'Intraday chart', level: 1, symbol: true, aliases: ['intraday', 'intraday chart', 'today chart', 'chart today'],
    lesson: "The intraday chart shows today's session in 5-minute candles. The first 30 minutes after the 9:30 ET open are usually the most volatile, so beginners often wait for things to settle before trading." },
  DES: { name: 'About', level: 1, symbol: true, aliases: ['about', 'describe', 'overview', 'profile', 'snapshot', 'stock page'],
    lesson: 'DES is the company snapshot. Market cap is the price of the whole company (price x shares). P/E compares the price with one year of profit per share: a P/E of 25 means investors pay $25 for each $1 of yearly earnings. High P/E usually means investors expect growth.' },
  FA: { name: 'Financials', level: 2, symbol: true, aliases: ['financials', 'fundamentals', 'income statement', 'balance sheet', 'financial statements'],
    lesson: 'Financial statements come from the company\'s SEC filings. Revenue is money from sales. Net income is what is left after all costs. Operating cash flow is the cash the business actually generated, which is harder to dress up than profit. Rising revenue with rising margins is a sign of a healthy business.' },
  N: { name: 'News', level: 1, symbol: true, aliases: ['news', 'headlines for', 'stories'],
    lesson: 'News moves prices when it changes what investors expect about future profits. Read the headline, then ask: is this new information, and is it already in the price? "Why did it move?" lists likely causes, but prices often move for reasons no headline explains.' },
  TOP: { name: 'Top news', level: 1, symbol: false, aliases: ['top news', 'market news', 'headlines', 'top headlines'],
    lesson: 'Market-wide news (interest rates, inflation, jobs data, big tech earnings) can move almost every stock at once. Checking it first each morning tells you whether a stock moved on its own news or with the market.' },
  WEI: { name: 'World markets', level: 1, symbol: false, aliases: ['world markets', 'world indices', 'indices', 'indexes', 'markets', 'market overview'],
    lesson: 'An index tracks a basket of stocks. SPY follows the S&P 500 (large US companies), QQQ the Nasdaq-100 (big tech-heavy), DIA the Dow (30 blue chips), IWM the Russell 2000 (small companies). EFA and EEM cover developed and emerging markets outside the US.' },
  MOST: { name: 'Biggest movers', level: 1, symbol: false, aliases: ['movers', 'biggest movers', 'top gainers', 'gainers', 'losers', 'most active', 'top movers'],
    lesson: 'Movers are today\'s biggest gainers and losers. Big gaps often partly reverse, and many movers are small, risky companies. Use this list to find stocks to study, not to chase.' },
  SECT: { name: 'Sectors', level: 2, symbol: false, aliases: ['sectors', 'sector', 'heatmap', 'sector heatmap'],
    lesson: 'The market is split into sectors such as technology, energy and health care. Money rotates between them as the economy changes. If a stock is up but its whole sector is up more, it is actually lagging.' },
  W: { name: 'Watchlist', level: 1, symbol: false, aliases: ['watchlist', 'watch list', 'my list'],
    lesson: 'A focused watchlist of 5 to 15 names you understand beats scanning hundreds of tickers. Professionals know their list deeply.' },
  TRADE: { name: 'Order ticket', level: 1, symbol: true, aliases: ['trade', 'order', 'order ticket'],
    lesson: 'A market order fills right away at the current price. A limit order only fills at your price or better. A stop sells automatically if price falls to a level, which caps your loss. Size every trade so that hitting your stop costs about 1% of your account or less.' },
  PORT: { name: 'Portfolio', level: 1, symbol: false, aliases: ['portfolio', 'my portfolio', 'positions', 'holdings'],
    lesson: 'Unrealized P&L is the gain or loss on positions you still hold. Realized P&L is locked in when you sell. Keep any single position to a modest share of your account, so one bad trade can\'t sink you.' },
  JRNL: { name: 'Journal', level: 2, symbol: false, aliases: ['journal', 'my trades', 'stats', 'trade journal'],
    lesson: 'Expectancy is the average result per trade: (win rate x average win) - (loss rate x average loss). A positive number means your process makes money over many trades, even with plenty of losers. Write why you entered every trade.' },
  RISK: { name: 'Risk center', level: 2, symbol: false, aliases: ['risk', 'my risk', 'limits', 'risk limits'],
    lesson: 'A daily loss limit stops one bad day from becoming a disaster. When you hit it, the console blocks new buys until tomorrow. The cool-off button locks trading for an hour when emotions are running hot.' },
  REPLAY: { name: 'Replay practice', level: 1, symbol: true, aliases: ['replay', 'practice', 'time machine', 'bar replay', 'practice trading', 'go back in time', 'the past'],
    lesson: 'Replay hides everything after a past date and lets you step forward one candle at a time, trading as you go. It is the safest way to practice: no hindsight, no real money, and hundreds of situations in an hour. Use Mystery mode so you can\'t recognize the stock or remember what happened next, and always compare your result with simply buying and holding.' },
  BT: { name: 'Strategy Lab', level: 2, symbol: true, aliases: ['backtest', 'strategy lab', 'strategies', 'strategy', 'algorithms', 'algorithm', 'algos', 'techniques', 'test a strategy', 'try a strategy'],
    lesson: 'A backtest replays a fixed set of rules on past prices to see how they would have done. It is honest only if the rules trade on information available at the time, include costs, and are judged on data they weren\'t tuned on. The fair benchmark is always simply buying and holding.' },
  PLAB: { name: 'Portfolio Lab', level: 3, symbol: false, aliases: ['portfolio lab', 'portfolio backtest', 'backtest a portfolio', 'allocation', 'asset allocation', 'rebalance', 'rebalancing'],
    lesson: 'Portfolio Lab backtests a whole basket: pick a universe, a rule for which assets to hold (momentum, trend, low volatility, counsel score), how to weight them (equal, inverse volatility, risk parity, minimum variance) and how often to rebalance. It is compared with SPY and with simply holding the basket in equal weights, on the same dates, with costs, and gets the same evidence rating as Strategy Lab.' },
  EXP: { name: 'Research log', level: 3, symbol: false, aliases: ['experiments', 'experiment log', 'research log', 'my backtests', 'drift', 'model drift', 'counsel record', 'counsel track record'],
    lesson: 'The research log keeps every Strategy Lab and Portfolio Lab run with its exact settings and the data it used, so you can compare runs, export them, and re-run one to check it reproduces. It also scores the counsel: every read is logged, and once 20 trading days have passed it checks what happened next, so you can see whether the calls and the ML odds are holding up.' },
  REGIME: { name: 'Market regime', level: 2, symbol: false, aliases: ['regime', 'market regime', 'bull or bear', 'is it a bull market', 'market state', 'breadth', 'market breadth'],
    lesson: 'The regime panel labels the market (SPY) as bull, bear or sideways, with low, normal or high volatility, and flags stress and transitions. Each label shows its confidence, the evidence for it, breadth across the 11 sector ETFs, and how SPY behaved in the past under the same label. It describes the recent past; it is not a forecast.' },
  DATA: { name: 'Data center', level: 2, symbol: false, aliases: ['data center', 'data sources', 'data quality', 'providers', 'provenance', 'api status'],
    lesson: 'The data center shows which data sources are switched on and checks the price history behind your watchlist: where it came from, whether it is simulated or real, how it is adjusted, the dates it covers, missing days, and any quality problems such as unadjusted splits or a stale feed.' },
  EVID: { name: 'Evidence report', level: 3, symbol: false, aliases: ['evidence', 'evidence report', 'validate', 'validate my backtest', 'check my backtest', 'upload returns', 'my returns', 'second opinion', 'overfitting check'],
    lesson: 'Bring the daily returns from your own backtest (Python, QuantConnect, Backtrader, vectorbt, a spreadsheet) as a CSV and get an honest second opinion: out-of-sample excess return with a bootstrap interval, Newey-West t, Probabilistic and Deflated Sharpe for the number of versions you tried, White\'s Reality Check across any variants, and year-by-year robustness. Enter the first date you did not tune on; without it the verdict can\'t be Robust. The file is analysed in your browser and never uploaded.' },
  REL: { name: 'Company connections', level: 2, symbol: true, aliases: ['connections', 'relationships', 'related companies', 'knowledge graph', 'graph', 'peers', 'same industry', 'company profile'],
    lesson: 'What a company has reported to the SEC about itself (tickers, industry code, headquarters, incorporation, former names, recent filings) as a small knowledge graph, and which companies on your watchlist share its industry or home region. Every relationship links to its SEC source; nothing is guessed.' },
  INV: { name: 'Investigations', level: 3, symbol: false, aliases: ['investigation', 'investigations', 'research workspace', 'workspace', 'notebook', 'research notes', 'case file'],
    lesson: 'Keep a research question together with its sources, notes, calculations from the research log (copied as snapshots), and a conclusion that must state its confidence and cite its evidence. Export to Markdown to keep or share. Stored in this browser.' },
  SYS: { name: 'System monitor', level: 3, symbol: false, aliases: ['system', 'system monitor', 'status', 'health', 'providers', 'founder metrics', 'metrics', 'monitor'],
    lesson: 'Live state of Compass: each data provider (configured or not, healthy, failing, how fast), the processing pipeline and which stages exist, and this tab\'s cache and worker counters. Founder metrics (usage, retention, funnel, feedback) need the admin token. Nothing here is simulated: server counters cover this server process since it started.' },
  SCAN: { name: 'Watchlist scan', level: 2, symbol: false, aliases: ['scan', 'scanner', 'screener', 'rank', 'ranking', 'rank my watchlist', 'best setups', 'top picks'],
    lesson: 'The scan runs the trading counsel on every stock in your watchlist (or a list you type) and ranks them by score. It is a cross-sectional view: instead of asking "is this stock good?", it asks "which of these looks best right now, and why?". Click any row for the full counsel.' },
  HELP: { name: 'Help', level: 1, symbol: false, aliases: ['help', 'commands', 'what can i do', 'menu'],
    lesson: 'Type a ticker then a code (AAPL GP), or plain English ("apple chart", "my portfolio"). Anything that looks like a question goes to ASK.' },
  ASK: { name: 'Trading counsel', level: 2, symbol: true, aliases: ['ask', 'counsel', 'trading counsel', 'quant', 'quant view', 'quant read', 'signals', 'advisor', 'position size', 'position sizing', 'size calculator'],
    lesson: 'The trading counsel scores a stock from -100 to +100 on five quant factors: trend, 12-1 month momentum, short-term mean reversion, the volatility regime, and a poll of 16 classic strategies weighted by how they held up out of sample. It then proposes a paper trade plan: a stop 2 ATR below price, a 2R target, and a position sized so the stop costs at most 1% of the account. Ask it questions and it answers from the same numbers. It is a model, not a forecast: check the out-of-sample column before trusting any signal.' },
};

export const NAME_TO_TICKER = {
  apple: 'AAPL', microsoft: 'MSFT', nvidia: 'NVDA', amazon: 'AMZN', google: 'GOOGL', alphabet: 'GOOGL',
  meta: 'META', facebook: 'META', tesla: 'TSLA', netflix: 'NFLX', amd: 'AMD', intel: 'INTC',
  'coca cola': 'KO', 'coca-cola': 'KO', coke: 'KO', disney: 'DIS', jpmorgan: 'JPM', 'jp morgan': 'JPM', exxon: 'XOM',
  walmart: 'WMT', costco: 'COST', nike: 'NKE', starbucks: 'SBUX', mcdonalds: "MCD", "mcdonald's": 'MCD',
  boeing: 'BA', palantir: 'PLTR', paypal: 'PYPL', visa: 'V', mastercard: 'MA', berkshire: 'BRK.B', uber: 'UBER',
  's&p 500': 'SPY', 's&p': 'SPY', sp500: 'SPY', 'the market': 'SPY', nasdaq: 'QQQ', dow: 'DIA', 'russell 2000': 'IWM',
};

export const KNOWN_TICKERS = new Set([
  ...Object.values(NAME_TO_TICKER), 'SPY', 'QQQ', 'DIA', 'IWM', 'EFA', 'EEM', 'XLK', 'XLF', 'XLV', 'XLE', 'XLY', 'XLP',
  'XLI', 'XLU', 'XLB', 'XLRE', 'XLC', 'GLD', 'TLT', 'SMCI', 'AVGO', 'ORCL', 'CRM', 'ADBE', 'COIN', 'SHOP', 'SQ', 'SOFI', 'HOOD',
]);

const STOP = new Set(['A', 'I', 'IS', 'IT', 'THE', 'AND', 'OR', 'ME', 'MY', 'TO', 'OF', 'FOR', 'ON', 'IN', 'WHY', 'WHAT', 'HOW',
  'SHOW', 'OPEN', 'GET', 'DID', 'DO', 'DOES', 'UP', 'DOWN', 'TODAY', 'NOW', 'ALL', 'ARE', 'BE', 'CAN', 'YOU', 'AT', 'BY', 'WAS']);

const ALIAS_WORDS = new Set(Object.values(CODES).flatMap((d) => d.aliases.flatMap((a) => a.split(' '))));

const ALIAS_INDEX = Object.entries(CODES)
  .flatMap(([code, d]) => d.aliases.map((a) => [a, code]))
  .sort((a, b) => b[0].length - a[0].length);

function findAlias(lower) {
  for (const [alias, code] of ALIAS_INDEX) {
    const re = new RegExp(`(^|[^a-z])${alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^a-z])`);
    if (re.test(lower)) return { code, alias };
  }
  return null;
}

function findName(lower) {
  const names = Object.keys(NAME_TO_TICKER).sort((a, b) => b.length - a.length);
  for (const n of names) {
    const re = new RegExp(`(^|[^a-z])${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^a-z'])`);
    if (re.test(lower)) return NAME_TO_TICKER[n];
  }
  return null;
}

/**
 * Parse console input.
 * Returns { code, symbol, text, trade? } where code may be 'ASK' for free-form questions,
 * or { error } when nothing matched.
 */
export function parseCommand(input, currentSymbol = 'AAPL', extraTickers = []) {
  const raw = String(input || '').trim();
  if (!raw) return { error: 'Type a command, a ticker, or a question.' };
  const lower = raw.toLowerCase();
  const known = new Set([...KNOWN_TICKERS, ...extraTickers.map((t) => t.toUpperCase())]);

  // "buy 5 aapl", "sell 10 shares of tesla"
  const tm = /^(buy|sell)\s+(\d+(?:\.\d+)?)\s+(?:shares?\s+(?:of\s+)?)?([a-z.\- ']+?)\s*$/i.exec(raw);
  if (tm) {
    const sym = findName(tm[3].toLowerCase()) || tm[3].trim().toUpperCase();
    if (/^[A-Z][A-Z.\-]{0,9}$/.test(sym)) {
      return { code: 'TRADE', symbol: sym, trade: { side: tm[1].toLowerCase(), qty: Number(tm[2]) } };
    }
  }

  const tokens = raw.split(/\s+/);
  let code = null;
  let capsSymbol = null;
  let knownSymbol = null;
  let loneSymbol = null;
  for (const tok of tokens) {
    const clean = tok.replace(/[?,!]/g, '');
    const up = clean.toUpperCase();
    if (!code && CODES[up] && (clean === up || tokens.length <= 2)) { code = up; continue; }
    if (!/^[A-Z][A-Z.\-]{0,5}$/.test(up) || STOP.has(up) || CODES[up]) continue;
    if (!capsSymbol && clean === up && clean.length >= 2) capsSymbol = up; // typed in capitals, e.g. NVDA
    else if (!knownSymbol && known.has(up)) knownSymbol = up;
    else if (tokens.length === 1 && !ALIAS_WORDS.has(clean.toLowerCase())) loneSymbol = up; // a lone word like "aapl"
  }
  const nameSymbol = findName(lower);
  let symbol = capsSymbol || knownSymbol || nameSymbol || loneSymbol || null;
  if (!code) {
    const hit = findAlias(lower);
    if (hit) code = hit.code;
  }

  const looksLikeQuestion = /\?$/.test(raw) || /^(why|what|how|is|are|should|when|which|who|explain|compare|can)\b/i.test(raw);
  if (looksLikeQuestion && (code === null || tokens.length >= 4)) {
    return { code: 'ASK', symbol: symbol || currentSymbol, text: raw, question: true };
  }
  if (!code && symbol) return { code: 'DES', symbol, text: raw };
  if (!code) {
    if (tokens.length >= 3) return { code: 'ASK', symbol: currentSymbol, text: raw, question: true };
    return { error: `I don't know "${raw}" yet. Try HELP, a ticker like AAPL, or ask a question ending with "?".` };
  }
  return { code, symbol: CODES[code].symbol ? (symbol || currentSymbol) : (symbol || currentSymbol), text: raw };
}

// ------------------------------------------------------------------ indicators
export function sma(values, n) {
  const out = new Array(values.length).fill(null);
  let sum = 0;
  for (let i = 0; i < values.length; i++) {
    sum += values[i];
    if (i >= n) sum -= values[i - n];
    if (i >= n - 1) out[i] = sum / n;
  }
  return out;
}

export function rsi(values, n = 14) {
  const out = new Array(values.length).fill(null);
  let gain = 0;
  let loss = 0;
  for (let i = 1; i < values.length; i++) {
    const d = values[i] - values[i - 1];
    const g = Math.max(d, 0);
    const l = Math.max(-d, 0);
    if (i <= n) {
      gain += g; loss += l;
      if (i === n) { gain /= n; loss /= n; out[i] = loss === 0 ? 100 : 100 - 100 / (1 + gain / loss); }
    } else {
      gain = (gain * (n - 1) + g) / n;
      loss = (loss * (n - 1) + l) / n;
      out[i] = loss === 0 ? 100 : 100 - 100 / (1 + gain / loss);
    }
  }
  return out;
}

// ------------------------------------------------------------------ paper trading
export const DEFAULT_RISK = { maxPositionPct: 20, maxDailyLossPct: 3, riskPerTradePct: 1, cooloffUntil: 0, slippageBps: 2, commission: 0 };

/**
 * Simulated execution costs. Market and stop orders fill `slippageBps` worse than the last price (buys higher,
 * sells lower), standing in for the half-spread and impact; limit orders fill at their price or better, with no
 * slippage. `commission` is a flat dollar fee per fill. Defaults: 2 bps, $0 (as at most US retail brokers).
 */
export function execPrice(side, price, type, risk = DEFAULT_RISK) {
  if (type === 'limit') return price;
  const bps = (risk?.slippageBps ?? DEFAULT_RISK.slippageBps) / 1e4;
  return side === 'buy' ? price * (1 + bps) : price * (1 - bps);
}

export function newAccount(cash = 100000) {
  return { cash, startCash: cash, positions: {}, orders: [], fills: [], day: null, seq: 1 };
}

export function equity(acct, prices = {}) {
  let v = acct.cash;
  for (const [s, p] of Object.entries(acct.positions)) v += p.qty * (prices[s] ?? p.avg);
  return v;
}

export function ensureDay(acct, prices, now = Date.now()) {
  const date = new Date(now).toISOString().slice(0, 10);
  if (!acct.day || acct.day.date !== date) acct.day = { date, startEquity: equity(acct, prices) };
  return acct.day;
}

function round(x, d = 4) { const f = 10 ** d; return Math.round(x * f) / f; }

function applyFill(acct, symbol, side, qty, quoted, now, orderType, stop = null, risk = DEFAULT_RISK) {
  const price = execPrice(side, quoted, orderType, risk);
  const fee = Math.max(0, Number(risk?.commission ?? 0));
  const pos = acct.positions[symbol] || { qty: 0, avg: 0 };
  let realized = null;
  if (side === 'buy') {
    const newQty = pos.qty + qty;
    pos.avg = (pos.avg * pos.qty + price * qty) / newQty;
    pos.qty = round(newQty);
    acct.cash = round(acct.cash - qty * price - fee, 2);
  } else {
    realized = round((price - pos.avg) * qty - fee, 2);
    pos.qty = round(pos.qty - qty);
    acct.cash = round(acct.cash + qty * price - fee, 2);
  }
  if (pos.qty <= 1e-9) delete acct.positions[symbol];
  else acct.positions[symbol] = pos;
  const fill = { id: acct.seq++, time: new Date(now).toISOString(), symbol, side, qty, price: round(price, 4), quoted: round(quoted, 4), fee, slippage: round(Math.abs(price - quoted) * qty, 4), realized, orderType };
  if (side === 'buy' && Number(stop) > 0) fill.stop = Number(stop); // lets analytics measure results in R
  acct.fills.push(fill);
  return fill;
}

function pendingBuyNotional(acct) {
  return acct.orders.filter((o) => o.side === 'buy' && o.type === 'limit').reduce((s, o) => s + o.qty * o.limit, 0);
}

/**
 * Check an order against the beta risk rules. Returns { ok, errors[], warnings[], preview }.
 * req: { symbol, side, qty, type: 'market'|'limit', limit?, stop? }
 */
export function checkOrder(acct, req, price, risk = DEFAULT_RISK, prices = {}, now = Date.now()) {
  const errors = [];
  const warnings = [];
  const all = { ...prices, [req.symbol]: price };
  const eq = equity(acct, all);
  const day = ensureDay(acct, all, now);
  const qty = Number(req.qty);
  const px = req.type === 'limit' ? Number(req.limit) : price;
  const held = acct.positions[req.symbol]?.qty || 0;

  if (!(qty > 0)) errors.push('Enter a quantity above zero.');
  if (!(price > 0)) errors.push('No price available for this symbol right now.');
  if (req.type === 'limit' && !(px > 0)) errors.push('Enter a limit price.');
  if (risk.cooloffUntil && now < risk.cooloffUntil) errors.push('Cool-off is on. Trading unlocks at ' + new Date(risk.cooloffUntil).toLocaleTimeString() + '.');

  const notional = qty * (px || 0);
  const dayPnl = eq - day.startEquity;
  const lossLimit = (risk.maxDailyLossPct / 100) * day.startEquity;

  if (req.side === 'buy') {
    if (dayPnl <= -lossLimit) errors.push(`Daily loss limit hit (${risk.maxDailyLossPct}% of your account). New buys unlock tomorrow.`);
    if (notional > acct.cash - pendingBuyNotional(acct) + 1e-6) errors.push('Not enough paper cash for this order.');
    const after = (held + qty) * price;
    if (after > (risk.maxPositionPct / 100) * eq + 1e-6) {
      errors.push(`This would make ${req.symbol} ${(after / eq * 100).toFixed(1)}% of your account. Your limit is ${risk.maxPositionPct}%.`);
    }
    if (req.stop != null && req.stop !== '') {
      const stop = Number(req.stop);
      if (!(stop > 0) || stop >= (px || price)) errors.push('A stop for a buy must be below the entry price.');
      else {
        const loss = (px - stop) * qty;
        if (loss > (risk.riskPerTradePct / 100) * eq) {
          warnings.push(`If the stop is hit you lose about $${loss.toFixed(0)}, more than your ${risk.riskPerTradePct}% per-trade guide ($${((risk.riskPerTradePct / 100) * eq).toFixed(0)}).`);
        }
      }
    } else if (qty > 0) {
      warnings.push('No stop set. Consider deciding now where you would admit the trade is wrong.');
    }
  } else if (req.side === 'sell') {
    if (qty > held + 1e-9) errors.push(held > 0 ? `You only hold ${held} ${req.symbol}.` : `You don't hold ${req.symbol}. Short selling isn't part of the beta.`);
  } else {
    errors.push('Choose buy or sell.');
  }
  if (req.type === 'limit' && px > 0 && price > 0 && Math.abs(px / price - 1) > 0.1) {
    warnings.push('Your limit is more than 10% away from the current price, so it may never fill.');
  }
  if (notional > 0.25 * eq) warnings.push('This single order is over 25% of your account.');

  const worstCase = req.side === 'buy'
    ? (req.stop ? (px - Number(req.stop)) * qty : notional)
    : 0;
  return {
    ok: errors.length === 0,
    errors,
    warnings,
    preview: { notional, pctOfEquity: eq ? (notional / eq) * 100 : 0, worstCase, equity: eq },
  };
}

/** Place an order. Market (or marketable limit) orders fill now; others rest. */
export function placeOrder(acct, req, price, risk = DEFAULT_RISK, prices = {}, now = Date.now()) {
  const check = checkOrder(acct, req, price, risk, prices, now);
  if (!check.ok) return { ...check, fills: [] };
  const qty = Number(req.qty);
  const fills = [];
  const marketable = req.type === 'market'
    || (req.side === 'buy' && Number(req.limit) >= price)
    || (req.side === 'sell' && Number(req.limit) <= price);
  if (marketable) {
    fills.push(applyFill(acct, req.symbol, req.side, qty, price, now, req.type, req.side === 'buy' ? req.stop : null, risk));
    if (req.side === 'buy' && req.stop) {
      acct.orders.push({ id: acct.seq++, symbol: req.symbol, side: 'sell', type: 'stop', qty, stop: Number(req.stop), created: now });
    }
  } else {
    acct.orders.push({ id: acct.seq++, symbol: req.symbol, side: req.side, type: 'limit', qty, limit: Number(req.limit), stop: req.stop ? Number(req.stop) : null, created: now });
  }
  return { ...check, fills };
}

/** Check resting orders against new prices; returns the fills that happened. */
export function processOrders(acct, prices, now = Date.now(), risk = DEFAULT_RISK) {
  const fills = [];
  const keep = [];
  const added = [];
  for (const o of [...acct.orders]) {
    const p = prices[o.symbol];
    if (!(p > 0)) { keep.push(o); continue; }
    const held = acct.positions[o.symbol]?.qty || 0;
    if (o.side === 'sell' && held <= 1e-9) continue; // nothing left to protect or sell
    const qty = o.side === 'sell' ? Math.min(o.qty, held) : o.qty;
    let hit = false;
    if (o.type === 'limit') hit = o.side === 'buy' ? p <= o.limit : p >= o.limit;
    if (o.type === 'stop') hit = p <= o.stop;
    if (hit) {
      if (o.side === 'buy' && qty * p > acct.cash + 1e-6) { keep.push(o); continue; }
      fills.push(applyFill(acct, o.symbol, o.side, qty, p, now, o.type, o.side === 'buy' ? o.stop : null, risk));
      if (o.side === 'buy' && o.stop) added.push({ id: acct.seq++, symbol: o.symbol, side: 'sell', type: 'stop', qty, stop: o.stop, created: now });
    } else keep.push(o);
  }
  acct.orders = keep.concat(added);
  return fills;
}

/**
 * Fill resting orders for one symbol against a full OHLC bar (used by Replay).
 * Gaps are handled realistically: a stop that the open gaps through fills at the open, not at the stop.
 */
export function fillBar(acct, symbol, bar, now = Date.parse(bar.t), risk = DEFAULT_RISK) {
  const fills = [];
  const keep = [];
  const added = [];
  for (const o of [...acct.orders]) {
    if (o.symbol !== symbol) { keep.push(o); continue; }
    const held = acct.positions[symbol]?.qty || 0;
    if (o.side === 'sell' && held <= 1e-9) continue;
    const qty = o.side === 'sell' ? Math.min(o.qty, held) : o.qty;
    let px = null;
    if (o.type === 'limit' && o.side === 'buy' && bar.l <= o.limit) px = Math.min(o.limit, bar.o);
    if (o.type === 'limit' && o.side === 'sell' && bar.h >= o.limit) px = Math.max(o.limit, bar.o);
    if (o.type === 'stop' && bar.l <= o.stop) px = Math.min(o.stop, bar.o);
    if (px == null || (o.side === 'buy' && qty * px > acct.cash + 1e-6)) { keep.push(o); continue; }
    fills.push(applyFill(acct, symbol, o.side, qty, px, now, o.type, o.side === 'buy' ? o.stop : null, risk));
    if (o.side === 'buy' && o.stop) added.push({ id: acct.seq++, symbol, side: 'sell', type: 'stop', qty, stop: o.stop, created: now });
  }
  acct.orders = keep.concat(added);
  return fills;
}

// ------------------------------------------------------------------ replay (practice on the past)
/** Start a replay: bars are full history; the user only ever sees bars[0..i]. */
export function newReplay(bars, startIdx, cash = 100000) {
  const i = Math.max(1, Math.min(startIdx, bars.length - 2));
  const acct = newAccount(cash);
  return { bars, startIdx: i, i, acct, curve: [{ i, equity: cash }], done: false };
}

export const replayPrice = (r) => r.bars[r.i].c;

/** Advance one bar: resting orders fill against that bar, then equity is marked at its close. */
export function replayStep(r) {
  if (r.done) return [];
  r.i += 1;
  const bar = r.bars[r.i];
  const fills = fillBar(r.acct, 'X', bar, Date.parse(bar.t), r.risk || DEFAULT_RISK);
  r.curve.push({ i: r.i, equity: equity(r.acct, { X: bar.c }) });
  if (r.i >= r.bars.length - 1) r.done = true;
  return fills;
}

/** Trade at the close of the current bar. The replay account always uses the internal symbol 'X'. */
export function replayTrade(r, req, risk = DEFAULT_RISK) {
  r.risk = risk; // later stop and limit fills in this replay use the same cost settings
  const bar = r.bars[r.i];
  const res = placeOrder(r.acct, { ...req, symbol: 'X' }, bar.c, risk, { X: bar.c }, Date.parse(bar.t));
  if (res.ok && req.side === 'buy') {
    r.buyOrders = (r.buyOrders || 0) + 1;
    if (req.stop) r.buysWithStop = (r.buysWithStop || 0) + 1;
  }
  return res;
}

export function replayReport(r) {
  const start = r.curve[0].equity;
  const last = equity(r.acct, { X: replayPrice(r) });
  let peak = start;
  let maxDD = 0;
  for (const p of r.curve) {
    peak = Math.max(peak, p.equity);
    maxDD = Math.max(maxDD, (peak - p.equity) / peak);
  }
  const p0 = r.bars[r.startIdx].c;
  const buys = r.acct.fills.filter((f) => f.side === 'buy');
  const stats = journalStats(r.acct.fills);
  return {
    bars: r.i - r.startIdx,
    returnPct: (last / start - 1) * 100,
    buyHoldPct: (replayPrice(r) / p0 - 1) * 100,
    maxDrawdownPct: maxDD * 100,
    trades: buys.length,
    closed: stats.trades,
    winRate: stats.winRate,
    expectancy: stats.expectancy,
    stopsUsed: r.buyOrders ? (r.buysWithStop || 0) / r.buyOrders : 0,
    endEquity: last,
  };
}

/** Plain-English coaching notes from a finished replay. Teaches process, not predictions. */
export function replayLessons(rep) {
  const out = [];
  if (rep.trades === 0) out.push('You watched without trading. That is fine practice: next time, write down where you would enter and why before you step forward.');
  if (rep.trades > 0 && rep.stopsUsed < 0.5) out.push('Most of your entries had no stop. Deciding your exit before you enter is the habit that protects accounts.');
  if (rep.maxDrawdownPct > 10) out.push(`Your account fell ${rep.maxDrawdownPct.toFixed(1)}% from its peak at one point. Smaller positions would have made that easier to sit through.`);
  if (rep.trades > 0 && rep.returnPct < rep.buyHoldPct - 1) out.push(`Simply holding would have returned ${rep.buyHoldPct.toFixed(1)}% vs. your ${rep.returnPct.toFixed(1)}%. Beating buy-and-hold is hard; that is useful to know before risking money.`);
  if (rep.trades > 0 && rep.returnPct >= rep.buyHoldPct - 1 && rep.returnPct > 0) out.push('You kept up with or beat buy-and-hold here. One session is mostly luck, so repeat this on several random stocks and dates before trusting it.');
  if (rep.trades >= 8) out.push(`You made ${rep.trades} trades. More trades means more costs and more chances for emotion; quality beats quantity.`);
  if (!out.length) out.push('Repeat on a random mystery stock to test whether your approach holds up without hindsight.');
  return out;
}

export function cancelOrder(acct, id) {
  const before = acct.orders.length;
  acct.orders = acct.orders.filter((o) => o.id !== id);
  return acct.orders.length < before;
}

export function journalStats(fills) {
  const closed = fills.filter((f) => f.side === 'sell' && f.realized != null);
  const wins = closed.filter((f) => f.realized > 0);
  const losses = closed.filter((f) => f.realized <= 0);
  const avg = (arr) => (arr.length ? arr.reduce((s, f) => s + f.realized, 0) / arr.length : 0);
  const n = closed.length;
  return {
    trades: n,
    winRate: n ? wins.length / n : 0,
    avgWin: avg(wins),
    avgLoss: avg(losses),
    expectancy: avg(closed),
    total: closed.reduce((s, f) => s + f.realized, 0),
  };
}

// ------------------------------------------------------------------ Explain glossary
export const GLOSSARY = {
  price: 'The price of the most recent trade.',
  change: 'How much the price moved since yesterday\'s close.',
  open: 'The first trade price of today\'s session.',
  dayrange: 'Today\'s lowest and highest prices.',
  volume: 'How many shares traded today. Compare it with the usual amount: unusual volume means unusual interest.',
  relvol: 'Today\'s volume divided by the average daily volume. 2x means twice as busy as normal.',
  range52: 'The lowest and highest prices over the last year.',
  marketcap: 'The value of the whole company: share price times shares outstanding.',
  pe: 'Price-to-earnings. How many dollars investors pay for $1 of yearly profit per share. High = expectations of growth (or overpricing).',
  eps: 'Earnings per share: net income divided by shares. The "E" in P/E.',
  revenue: 'Total money from sales, before any costs. Also called the top line.',
  netincome: 'Profit after every cost, interest and tax. Also called the bottom line.',
  margin: 'Net income divided by revenue: how many cents of profit each dollar of sales produces.',
  opcf: 'Operating cash flow: cash the business actually generated from its operations.',
  assets: 'Everything the company owns.',
  liabilities: 'Everything the company owes.',
  equity: 'Assets minus liabilities: what belongs to shareholders on paper.',
  sma: 'Simple moving average: the average closing price over the last N periods. It smooths noise to show the trend.',
  unrealized: 'Gain or loss on positions you still hold. It changes until you sell.',
  realized: 'Gain or loss locked in when you sold.',
  buyingpower: 'Paper cash available for new buys, after setting aside cash for open buy orders.',
  stop: 'A price where you exit automatically to cap your loss.',
  limit: 'An order that only fills at your price or better.',
  market: 'An order that fills right away at the current price.',
  expectancy: 'Average profit or loss per trade. Positive means your process works over many trades.',
  filings: 'Reports US-listed companies must file with the SEC: the 10-K (annual), 10-Q (quarterly) and 8-K (any major event, such as earnings or a new CEO). They are the original source behind most financial news.',
  form4: 'Company insiders (executives, directors and big owners) must report their own trades in the stock on Form 4 within two business days. Many filings are routine, like scheduled sales or stock awards, so a count alone is not a signal.',
  month: 'The closing price over roughly the last month (about 21 trading days), drawn as a small line. Green if it ended higher than it started.',
  growth: 'How much this figure rose or fell compared with the year before.',
  roe: 'Return on equity: net income divided by shareholder equity. How much profit the company makes on the money owners have in it.',
  leverage: 'Total liabilities divided by shareholder equity. Above about 2 means the company relies heavily on borrowed money (banks naturally run higher).',
  rangepos: 'Where today\'s price sits between the lowest (0%) and highest (100%) prices of the past year.',
  yearreturn: 'The change in price over the past year (dividends not included).',
  fund: 'A fund (ETF or trust) pools money to hold a basket of investments, like an index or gold. You own a slice of the basket, not a company.',
  expectancyR:'Expectancy in R: the average trade measured in units of what you risked. 1R is the loss if your stop is hit. +0.3R means you made 30% of your risk per trade on average. Without stops, your average loss stands in for 1R.',
  vsspy: 'Your account against simply holding SPY (the S&P 500) over the same days, both starting at 100. It shows whether your trading added anything over doing nothing.',
  bestday: 'Your largest one-day gain and loss in account value. Big days in either direction usually mean positions are too large.',
  totalreturn: 'How much your paper account has grown or shrunk since the first day Compass recorded it.',
  sectorexp: 'How your invested money splits across sectors. Several positions in one sector tend to move together, so they act like one bigger bet.',
  winrate: 'The share of closed trades that made money. A low win rate can still be profitable if wins are bigger than losses.',
  dailyloss: 'The most you allow yourself to lose in one day before trading stops.',
  etf: 'Exchange-traded fund: one ticker that holds a basket of stocks or bonds.',
  maxdd: 'Maximum drawdown: the biggest fall from a peak to a low. It shows how painful a strategy is to hold through.',
  sharpe: 'Sharpe ratio: return per unit of ups and downs. Higher is smoother. Above 1 over many years is rare.',
  oos: 'Out-of-sample test: checking a rule on data it was not designed or tuned on. If results collapse there, the original result was probably luck.',
};

export const WEEK1 = [
  ['What a stock is', 'A share is a small piece of ownership in a company. Its price moves as buyers and sellers change their view of the company\'s future profits.'],
  ['Bid and ask', 'The bid is the highest price someone will pay; the ask is the lowest price someone will sell for. The gap between them is the spread, a hidden cost every time you trade.'],
  ['Order types', 'Market orders fill now at the going price. Limit orders wait for your price. Stop orders exit automatically if price falls to a level. Try each one in TRADE.'],
  ['Your first rule', 'Never risk more than 1% of your account on one trade. With $100,000 of paper money, that is $1,000 between your entry and your stop.'],
];
