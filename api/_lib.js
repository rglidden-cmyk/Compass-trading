// Shared helpers for the Compass beta API (files starting with "_" are not exposed as routes).
import { isTradingDay, sessionCloseMinutes, replayDateProblem } from '../calendar.js';
import { guarded } from '../ingestion/providers.js';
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
  return guarded('alpaca', () => alpacaRaw(path, fetchImpl));
}

async function alpacaRaw(path, fetchImpl) {
  const r = await fetchImpl(ALPACA_DATA + path, {
    headers: {
      'APCA-API-KEY-ID': process.env.ALPACA_KEY_ID,
      'APCA-API-SECRET-KEY': process.env.ALPACA_SECRET_KEY,
      accept: 'application/json',
    },
    signal: AbortSignal.timeout(15000),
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

// ------------------------------------------------------------------ demo prices
// Approximate real price levels, so demo mode looks believable. Not live quotes: each symbol's simulated
// history is scaled so it passes through this level on DEMO_ANCHOR, then keeps wandering from there.
export const DEMO_REF = {
  SPY: 660, QQQ: 590, DIA: 460, IWM: 240, EFA: 92, EEM: 52, TLT: 89, GLD: 360,
  XLK: 280, XLC: 115, XLY: 235, XLP: 79, XLF: 53, XLV: 140, XLI: 150, XLE: 90, XLB: 89, XLU: 85, XLRE: 42, KRE: 62,
  AAPL: 255, MSFT: 510, NVDA: 180, AMZN: 225, GOOGL: 245, GOOG: 246, META: 720, TSLA: 430, AMD: 165, NFLX: 1200,
  JPM: 300, XOM: 115, KO: 69, DIS: 113, INTC: 37, WMT: 102, COST: 920, NKE: 70, BA: 215, PYPL: 68, V: 345, MA: 570,
  UBER: 95, SBUX: 85, MCD: 300, PLTR: 180, CRM: 245, ORCL: 290, ADBE: 350, GME: 25, UNH: 340, JNJ: 180, LLY: 800,
  PG: 155, BAC: 50, CVX: 155, CAT: 470, BRK_B: 490,
};
const DEMO_START = '2010-01-04';
const DEMO_ANCHOR = '2026-11-27';
const nextDay = (d) => new Date(Date.parse(d + 'T12:00:00Z') + DAY).toISOString().slice(0, 10);
const refPrice = (symbol) => DEMO_REF[symbol.replace('.', '_')] ?? 20 + (hashSeed(symbol) % 480);
const dailyVol = (symbol) => 0.012 + (hashSeed(symbol) % 20) / 1000;

const pathCache = new Map();
/** One canonical daily path per symbol: every NYSE trading day from 2010 through `lastDay`, scaled to its reference price. */
function dailyPath(symbol, lastDay) {
  const end = lastDay > DEMO_ANCHOR ? lastDay : DEMO_ANCHOR;
  const key = `${symbol}|${end}`;
  if (pathCache.has(key)) return pathCache.get(key);
  const rand = rng(hashSeed(symbol + '1Day'));
  const vol = dailyVol(symbol);
  const baseVol = 1e6 + (hashSeed(symbol) % 9) * 1e6;
  const raw = [];
  let x = 0; // log price
  let anchorX = null;
  for (let d = DEMO_START; d <= end; d = nextDay(d)) {
    if (!isTradingDay(d)) continue;
    const o = x + vol * 0.15 * gauss(rand); // overnight gap
    const c = o + 0.0004 + vol * gauss(rand);
    const h = Math.max(o, c) + Math.abs(gauss(rand)) * vol * 0.4;
    const l = Math.min(o, c) - Math.abs(gauss(rand)) * vol * 0.4;
    raw.push({ d, o, h, l, c, v: Math.round(baseVol * (0.6 + rand()) * (1 + 3 * Math.abs(c - x) / vol / 10)) });
    if (d <= DEMO_ANCHOR) anchorX = c;
    x = c;
  }
  const scale = Math.log(refPrice(symbol)) - anchorX;
  const px = (v) => +Math.exp(v + scale).toFixed(2);
  const out = raw.map((b) => ({ day: b.d, t: `${b.d}T00:00:00.000Z`, o: px(b.o), h: px(b.h), l: px(b.l), c: px(b.c), v: b.v }));
  if (pathCache.size > 300) pathCache.delete(pathCache.keys().next().value);
  pathCache.set(key, out);
  return out;
}

/** The last trading day whose session has started (at or after 9:30 ET) by `now`. */
function lastStartedDay(now) {
  let d = nyDay.format(new Date(now));
  for (let i = 0; i < 15; i++, d = prevDay(d)) if (isTradingDay(d) && nyInstant(d, 570) <= now) return d;
  return d;
}

/** Daily bars for sessions that have closed by `now`, newest last. */
function closedDaily(symbol, now) {
  const today = lastStartedDay(now);
  const path = dailyPath(symbol, today);
  return path.filter((b) => b.day < today || (b.day === today && nyInstant(today, sessionCloseMinutes(today)) <= now));
}

/** 5-minute bars for one session: a Brownian bridge from that day's open to its close, kept inside its high and low. */
export function demoDayBars(symbol, day, now = Infinity) {
  if (!isTradingDay(day)) return [];
  const bar = dailyPath(symbol, day).find((b) => b.day === day);
  if (!bar) return [];
  const close = sessionCloseMinutes(day);
  const n = (close - 570) / 5;
  const rand = rng(hashSeed(`${symbol}:${day}:5Min`));
  const lo = Math.log(bar.o), lc = Math.log(bar.c);
  const step = (Math.log(bar.h) - Math.log(bar.l)) / Math.sqrt(n) / 2;
  const w = [0];
  for (let k = 1; k <= n; k++) w.push(w[k - 1] + step * gauss(rand));
  const pts = w.map((v, k) => Math.exp(lo + (lc - lo) * (k / n) + v - (k / n) * w[n]));
  const clamp = (p) => Math.min(bar.h, Math.max(bar.l, p));
  const out = [];
  const perBar = bar.v / n;
  for (let k = 0; k < n; k++) {
    const t = nyInstant(day, 570 + 5 * k);
    if (t + 5 * 60000 > now) break;
    const o = clamp(pts[k]), c = clamp(pts[k + 1]);
    const wig = Math.abs(gauss(rand)) * step * 0.5;
    const shape = 1.6 - Math.sin((Math.PI * (k + 0.5)) / n) * 1.1; // busier open and close, quieter midday
    out.push({ t: new Date(t).toISOString(), o: +o.toFixed(2), h: +clamp(Math.max(o, c) * (1 + wig)).toFixed(2), l: +clamp(Math.min(o, c) * (1 - wig)).toFixed(2), c: +c.toFixed(2), v: Math.round(perBar * shape * (0.6 + rand() * 0.8)) });
  }
  return out;
}

/**
 * Demo bars ending at `now`. Daily: the last `count` closed sessions of the symbol's canonical path, so every
 * range is a slice of the same history. 5-minute: whole sessions back from the latest, trimmed to `count`.
 */
export function demoBars(symbol, timeframe = '1Day', count = 300, now = Date.now()) {
  if (timeframe === '1Day') {
    const daily = closedDaily(symbol, now).map(({ day, ...b }) => b);
    // During a session, today's unfinished daily bar comes last (as real data feeds do), so charts match the quote.
    const today = lastStartedDay(now);
    if (!daily.at(-1)?.t.startsWith(today)) {
      const live = demoDayBars(symbol, today, now);
      if (live.length) daily.push({ t: `${today}T00:00:00.000Z`, o: live[0].o, h: Math.max(...live.map((b) => b.h)), l: Math.min(...live.map((b) => b.l)), c: live.at(-1).c, v: live.reduce((s, b) => s + b.v, 0) });
    }
    return daily.slice(-count);
  }
  const out = [];
  let d = lastStartedDay(now);
  for (let guard = 0; out.length < count && guard < 40; guard++, d = prevDay(d)) {
    if (!isTradingDay(d)) continue;
    out.unshift(...demoDayBars(symbol, d, now));
  }
  return out.slice(-count);
}

export function demoSnapshot(symbol, now = Date.now()) {
  const daily = closedDaily(symbol, now);
  const today = lastStartedDay(now);
  const live = daily.at(-1)?.day === today ? [] : demoDayBars(symbol, today, now); // session in progress
  if (live.length) {
    return {
      symbol, price: live.at(-1).c, prevClose: daily.at(-1).c, open: live[0].o,
      high: Math.max(...live.map((b) => b.h)), low: Math.min(...live.map((b) => b.l)),
      volume: live.reduce((s, b) => s + b.v, 0), time: live.at(-1).t,
    };
  }
  const last = daily.at(-1), prev = daily.at(-2);
  return { symbol, price: last.c, prevClose: prev.c, open: last.o, high: last.h, low: last.l, volume: last.v, time: last.t };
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
