// Shared helpers for the Compass beta API (files starting with "_" are not exposed as routes).
import { isTradingDay, sessionCloseMinutes, replayDateProblem } from '../calendar.js';
export { replayDateProblem };

export const ALPACA_DATA = 'https://data.alpaca.markets';

export function hasAlpaca() {
  return Boolean(process.env.ALPACA_KEY_ID && process.env.ALPACA_SECRET_KEY);
}

export function hasAnthropic() {
  return Boolean(process.env.ANTHROPIC_API_KEY);
}

export function cleanSymbol(s) {
  const sym = String(s || '').trim().toUpperCase();
  return /^[A-Z][A-Z.\-]{0,9}$/.test(sym) ? sym : null;
}

export function cleanSymbols(list, max = 30) {
  return String(list || '')
    .split(',')
    .map(cleanSymbol)
    .filter(Boolean)
    .slice(0, max);
}

export function send(res, status, body, cacheSeconds = 0) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  if (cacheSeconds > 0) {
    res.setHeader('Cache-Control', `public, s-maxage=${cacheSeconds}, stale-while-revalidate=${cacheSeconds * 4}`);
  } else {
    res.setHeader('Cache-Control', 'no-store');
  }
  res.end(JSON.stringify(body));
}

export async function alpaca(path, fetchImpl = fetch) {
  const r = await fetchImpl(ALPACA_DATA + path, {
    headers: {
      'APCA-API-KEY-ID': process.env.ALPACA_KEY_ID,
      'APCA-API-SECRET-KEY': process.env.ALPACA_SECRET_KEY,
      accept: 'application/json',
    },
  });
  if (!r.ok) {
    const text = await r.text().catch(() => '');
    throw new Error(`Alpaca ${r.status}: ${text.slice(0, 200)}`);
  }
  return r.json();
}

// ---------------------------------------------------------------- demo data
// Deterministic simulated prices so the app works with no API keys. Always labeled DEMO in the UI.

function hashSeed(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function rng(seed) {
  let a = seed || 1;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function gauss(rand) {
  const u = Math.max(rand(), 1e-12);
  const v = rand();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

const DAY = 86400000;

const nyHM = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const nyDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' });
/** The UTC instant of `mins` minutes after midnight New York time on `day` (DST-safe). */
export function nyInstant(day, mins) {
  const guess = Date.parse(`${day}T00:00:00Z`) + (mins + 300) * 60000; // assume EST, then correct for EDT
  const [h, m] = nyHM.format(new Date(guess)).split(':').map(Number);
  return guess - ((h * 60 + m) - mins) * 60000;
}
const prevDay = (d) => new Date(Date.parse(d + 'T12:00:00Z') - DAY).toISOString().slice(0, 10);

/**
 * Timestamps for the last `count` bars at or before `now`, on NYSE trading days only:
 * daily bars on each session that has closed, 5-minute bars inside 9:30 to the close (13:00 on early-close days).
 */
function demoTimes(intraday, count, now) {
  const out = [];
  let day = nyDay.format(new Date(now));
  for (let guard = 0; out.length < count && guard < count * 3 + 30; guard++, day = prevDay(day)) {
    if (!isTradingDay(day)) continue;
    const close = sessionCloseMinutes(day);
    if (!intraday) { if (nyInstant(day, close) <= now) out.push(`${day}T00:00:00.000Z`); continue; }
    for (let m = close - 5; m >= 570 && out.length < count; m -= 5) {
      const t = nyInstant(day, m);
      if (t + 5 * 60000 <= now) out.push(new Date(t).toISOString());
    }
  }
  return out.reverse();
}

export function demoBars(symbol, timeframe = '1Day', count = 300, now = Date.now()) {
  const rand = rng(hashSeed(symbol + timeframe));
  const base = 20 + (hashSeed(symbol) % 480);
  const intraday = timeframe !== '1Day';
  const vol = (0.012 + (hashSeed(symbol) % 20) / 1000) * (intraday ? 0.15 : 1);
  const drift = intraday ? 0 : 0.0004;
  const bars = [];
  let price = base;
  for (const t of demoTimes(intraday, count, now)) {
    const o = price;
    const c = Math.max(1, o * Math.exp(drift + vol * gauss(rand)));
    const h = Math.max(o, c) * (1 + Math.abs(gauss(rand)) * vol * 0.4);
    const l = Math.min(o, c) * (1 - Math.abs(gauss(rand)) * vol * 0.4);
    const v = Math.round((1e6 + (hashSeed(symbol) % 9) * 1e6) * (0.6 + rand()) * (intraday ? 0.02 : 1));
    bars.push({ t, o: +o.toFixed(2), h: +h.toFixed(2), l: +l.toFixed(2), c: +c.toFixed(2), v });
    price = c;
  }
  return bars;
}

export function demoSnapshot(symbol, now = Date.now()) {
  const bars = demoBars(symbol, '1Day', 300, now);
  const last = bars[bars.length - 1];
  const prev = bars[bars.length - 2];
  return {
    symbol,
    price: last.c,
    prevClose: prev.c,
    open: last.o,
    high: last.h,
    low: last.l,
    volume: last.v,
    time: last.t,
  };
}

export function demoNews(symbols = []) {
  const s = symbols[0] || 'the market';
  const now = Date.now();
  const items = [
    `${s} shares move as investors weigh the latest earnings outlook`,
    `Analysts discuss ${s} valuation after recent run`,
    `Sector rotation: what's driving today's moves`,
    `Fed officials signal patience on interest rates`,
    `Market breadth improves as small caps rally`,
  ];
  return items.map((headline, i) => ({
    headline: '[DEMO] ' + headline,
    summary: 'Demo headline. Add your free Alpaca keys to see real news.',
    source: 'Demo',
    url: '',
    created_at: new Date(now - i * 3600000).toISOString(),
    symbols: symbols.slice(0, 1),
  }));
}

export const DEMO_UNIVERSE = ['AAPL', 'MSFT', 'NVDA', 'AMZN', 'GOOGL', 'META', 'TSLA', 'AMD', 'NFLX', 'JPM', 'XOM', 'KO', 'DIS', 'INTC', 'PLTR'];
