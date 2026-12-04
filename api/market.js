// GET /api/market?fn=bars|snapshots|news|movers
// Uses Alpaca's free market data when ALPACA_KEY_ID / ALPACA_SECRET_KEY are set; otherwise demo data.
import { checkDailyBars, provenance } from '../dataquality.js';
import {
  alpaca, hasAlpaca, cleanSymbol, cleanSymbols, send,
  demoBars, demoDayBars, demoSnapshot, demoNews, DEMO_UNIVERSE, replayDateProblem,
} from './_lib.js';
import { sessionCloseMinutes } from '../calendar.js';

const RANGES = { '1D': 1, '5D': 5, '1M': 31, '6M': 183, '1Y': 366, '5Y': 1830, MAX: 3650 };

// Regular US session (9:30 to 16:00 New York time, 13:00 on early-close days), DST-safe.
const nyClock = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
export function inRegularSession(iso, closeMins = 960) {
  const [h, m] = nyClock.format(new Date(iso)).split(':').map(Number);
  const mins = h * 60 + m;
  return mins >= 570 && mins < closeMins;
}

/** 5-minute bars for one past trading day (used by Replay). Early-close days end at 13:00. */
export async function getDayBars(symbol, day, fetchImpl) {
  const closeMins = sessionCloseMinutes(day);
  if (!hasAlpaca()) return { demo: true, timeframe: '5Min', bars: demoDayBars(symbol, day) };
  const q = new URLSearchParams({ timeframe: '5Min', start: `${day}T00:00:00Z`, end: `${day}T23:59:59Z`, limit: '10000', adjustment: 'split', feed: 'iex' });
  const data = await alpaca(`/v2/stocks/${encodeURIComponent(symbol)}/bars?${q}`, fetchImpl);
  const bars = (data.bars || []).filter((b) => inRegularSession(b.t, closeMins)).map(({ t, o, h, l, c, v }) => ({ t, o, h, l, c, v }));
  return { demo: false, timeframe: '5Min', bars };
}

/**
 * Daily or 5-minute bars. adjust: 'split' (default: prices as traded, for charts and Replay) or 'all' (splits and
 * dividends, for research: backtests, the counsel, training and benchmarks compare total-return style prices).
 * Daily responses carry provenance and a data-quality report.
 */
function withQuality(out, provider, adj) {
  out.provenance = provenance({ provider, demo: out.demo, adjustment: out.demo ? 'n/a (simulated)' : adj, timeframe: out.timeframe, bars: out.bars, feed: out.demo ? null : 'iex' });
  if (out.timeframe === '1Day') out.quality = checkDailyBars(out.bars);
  return out;
}

export async function getBars(symbol, range, fetchImpl, adjust = 'split') {
  const adj = adjust === 'all' ? 'all' : 'split';
  const days = RANGES[range] || 366;
  const tf = days <= 5 ? '5Min' : '1Day';
  if (!hasAlpaca()) {
    const count = tf === '5Min' ? Math.round(days * 78) : range === 'MAX' ? days : Math.min(days * 0.69 | 0, 2600);
    let bars = demoBars(symbol, tf, Math.max(count, 30));
    if (days <= 1 && bars.length) { const lastDay = bars.at(-1).t.slice(0, 10); bars = bars.filter((b) => b.t.slice(0, 10) === lastDay); } // 1D: latest session only
    return withQuality({ demo: true, timeframe: tf, bars }, 'demo', adj);
  }
  // Ask for extra calendar days so weekends/holidays don't leave a 1D chart empty.
  const start = new Date(Date.now() - (days + (days <= 5 ? 4 : 0)) * 86400000).toISOString();
  let token = '';
  let bars = [];
  for (let page = 0; page < 6; page++) {
    const q = new URLSearchParams({ timeframe: tf, start, limit: '10000', adjustment: adj, feed: 'iex' });
    if (token) q.set('page_token', token);
    const data = await alpaca(`/v2/stocks/${encodeURIComponent(symbol)}/bars?${q}`, fetchImpl);
    bars = bars.concat(data.bars || []);
    token = data.next_page_token;
    if (!token) break;
  }
  if (days <= 1 && bars.length) {
    // Keep only the most recent session for the 1D view.
    const lastDay = bars[bars.length - 1].t.slice(0, 10);
    bars = bars.filter((b) => b.t.slice(0, 10) === lastDay);
  }
  const clean = bars.map(({ t, o, h, l, c, v }) => ({ t, o, h, l, c, v }));
  return withQuality({ demo: false, timeframe: tf, bars: clean }, 'alpaca', adj);
}

export async function getSnapshots(symbols, fetchImpl) {
  if (!hasAlpaca()) return { demo: true, snapshots: symbols.map((s) => demoSnapshot(s)) };
  const q = new URLSearchParams({ symbols: symbols.join(','), feed: 'iex' });
  const data = await alpaca(`/v2/stocks/snapshots?${q}`, fetchImpl);
  const snapshots = symbols
    .filter((s) => data[s])
    .map((s) => {
      const d = data[s];
      const day = d.dailyBar || {};
      const prev = d.prevDailyBar || {};
      return {
        symbol: s,
        price: d.latestTrade?.p ?? day.c ?? null,
        prevClose: prev.c ?? null,
        open: day.o ?? null,
        high: day.h ?? null,
        low: day.l ?? null,
        volume: day.v ?? null,
        time: d.latestTrade?.t ?? day.t ?? null,
      };
    });
  return { demo: false, snapshots };
}

export async function getNews(symbols, fetchImpl) {
  if (!hasAlpaca()) return { demo: true, news: demoNews(symbols) };
  const q = new URLSearchParams({ limit: '15', sort: 'desc' });
  if (symbols.length) q.set('symbols', symbols.join(','));
  const data = await alpaca(`/v1beta1/news?${q}`, fetchImpl);
  const news = (data.news || []).map((n) => ({
    headline: n.headline, summary: n.summary, source: n.source, url: n.url,
    created_at: n.created_at, symbols: n.symbols,
  }));
  return { demo: false, news };
}

export async function getMovers(fetchImpl) {
  if (!hasAlpaca()) {
    const snaps = DEMO_UNIVERSE.map((s) => demoSnapshot(s)).map((x) => ({
      symbol: x.symbol, price: x.price, percent_change: +(((x.price / x.prevClose) - 1) * 100).toFixed(2), volume: x.volume,
    }));
    const sorted = [...snaps].sort((a, b) => b.percent_change - a.percent_change);
    return {
      demo: true,
      gainers: sorted.slice(0, 5),
      losers: sorted.slice(-5).reverse(),
      actives: [...snaps].sort((a, b) => b.volume - a.volume).slice(0, 5),
    };
  }
  const [mv, act] = await Promise.all([
    alpaca('/v1beta1/screener/stocks/movers?top=10', fetchImpl),
    alpaca('/v1beta1/screener/stocks/most-actives?by=volume&top=10', fetchImpl),
  ]);
  const pick = (x) => ({ symbol: x.symbol, price: x.price, percent_change: x.percent_change, volume: x.volume });
  return {
    demo: false,
    gainers: (mv.gainers || []).map(pick),
    losers: (mv.losers || []).map(pick),
    actives: (act.most_actives || []).map((x) => ({ symbol: x.symbol, volume: x.volume, trade_count: x.trade_count })),
  };
}

export default async function handler(req, res) {
  const url = new URL(req.url, 'http://local');
  const fn = url.searchParams.get('fn');
  try {
    if (fn === 'status') {
      // Whether real market data is configured. Never reveals keys; pages show unavailable states when it isn't.
      return send(res, 200, hasAlpaca() ? { connected: true, provider: 'Alpaca', feed: 'IEX daily bars' } : { connected: false, reason: 'No market-data keys on this server (ALPACA_KEY_ID / ALPACA_SECRET_KEY in .env). Prices are never invented: pages show unavailable states instead.' }, 30);
    }
    if (fn === 'bars') {
      const symbol = cleanSymbol(url.searchParams.get('symbol'));
      if (!symbol) return send(res, 400, { error: 'Bad symbol' });
      const day = url.searchParams.get('day');
      if (day) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || Date.parse(day) > Date.now()) return send(res, 400, { error: 'Bad day' });
        const closed = replayDateProblem(day);
        if (closed) return send(res, 400, { error: 'Market closed', detail: closed.message, holiday: closed.why, nextOpen: closed.next });
        const out = await getDayBars(symbol, day);
        return send(res, 200, { symbol, day, ...out }, 86400);
      }
      const range = url.searchParams.get('range') || '1Y';
      const out = await getBars(symbol, range, undefined, url.searchParams.get('adj') === 'all' ? 'all' : 'split');
      return send(res, 200, { symbol, range, ...out }, range === '1D' || range === '5D' ? 30 : 300);
    }
    if (fn === 'snapshots') {
      const symbols = cleanSymbols(url.searchParams.get('symbols'));
      if (!symbols.length) return send(res, 400, { error: 'No symbols' });
      return send(res, 200, await getSnapshots(symbols), 15);
    }
    if (fn === 'news') {
      const symbols = cleanSymbols(url.searchParams.get('symbols'), 5);
      return send(res, 200, await getNews(symbols), 60);
    }
    if (fn === 'movers') {
      return send(res, 200, await getMovers(), 60);
    }
    return send(res, 400, { error: 'Unknown fn' });
  } catch (err) {
    return send(res, 502, { error: 'Data provider error', detail: String(err.message || err).slice(0, 300) });
  }
}
