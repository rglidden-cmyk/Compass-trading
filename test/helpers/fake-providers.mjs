// Loaded with `node --import` by test/helpers/sandbox.mjs: replaces fetch with simulated Alpaca and Tiingo prices.
// Nothing leaves the machine and none of these numbers say anything about markets. FAKE (JSON) sets the failures:
//   status   every request answers with this HTTP status
//   missing  symbols that answer HTTP 500
//   short    { SYM: 'YYYY-MM-DD' }: that symbol's prices stop there
//   frozen   { SYM: ['YYYY-MM-DD', n] }: from that day, the same close on n trading days in a row
//   gap      { SYM: ['YYYY-MM-DD', n] }: from that day, n trading days with no price at all
//   now      ISO time the script believes it is (default: the real clock)
//   noCarry  symbols Tiingo has no data for
import { trending } from './synthetic.js';

const { status, missing = [], short = {}, frozen = {}, gap = {}, now, noCarry = [] } = JSON.parse(process.env.FAKE || '{}');
if (now) { const Real = Date, at = Real.parse(now); globalThis.Date = class extends Real { constructor(...a) { super(...(a.length ? a : [at])); } static now() { return at; } }; }
const realSetTimeout = globalThis.setTimeout;
globalThis.setTimeout = (fn, _ms, ...a) => realSetTimeout(fn, 0, ...a); // no rate-limit pauses

/** Weekday dates from `from` to `to`. */
function weekdays(from, to) {
  const out = [];
  for (let d = Date.parse(`${from}T05:00:00Z`); d <= Date.parse(`${to}T23:00:00Z`); d += 864e5) if (new Date(d).getUTCDay() % 6) out.push(new Date(d).toISOString());
  return out;
}
function bars(symbol, from, to) {
  const days = weekdays(from, to), seed = [...symbol].reduce((a, c) => a * 31 + c.charCodeAt(0), 7) % 9973;
  const px = trending(days.length, { seed, period: 300 + (seed % 200), amp: 0.3 });
  const out = days.map((t, i) => ({ ...px[i], t }));
  const at = (day) => out.findIndex((b) => b.t.slice(0, 10) >= day);
  if (frozen[symbol]) { const [day, n] = frozen[symbol], k = at(day); for (let i = k + 1; i < k + n; i++) out[i] = { ...out[k], t: out[i].t }; }
  if (gap[symbol]) { const [day, n] = gap[symbol]; out.splice(at(day), n); }
  return out.filter((b) => b.t.slice(0, 10) <= (short[symbol] ?? '9999'));
}

globalThis.fetch = async (url) => {
  const u = new URL(url);
  const alpaca = u.pathname.match(/^\/v2\/stocks\/([^/]+)\/bars$/), tiingo = u.pathname.match(/^\/tiingo\/daily\/([^/]+)\/prices$/);
  const symbol = decodeURIComponent((alpaca || tiingo)?.[1] ?? '').toUpperCase();
  if (status) return new Response('{"message":"forbidden."}', { status });
  if (!symbol || missing.includes(symbol)) return new Response('{}', { status: 500 });
  if (tiingo && noCarry.includes(symbol)) return new Response('{}', { status: 404 });
  if (alpaca) return Response.json({ bars: bars(symbol, u.searchParams.get('start').slice(0, 10), '2026-12-18'), next_page_token: null });
  return Response.json(bars(symbol, '2012-01-02', '2024-03-29').map((b) => ({ date: b.t, adjClose: b.c, adjOpen: b.o, adjHigh: b.h, adjLow: b.l, adjVolume: b.v, divCash: 0, close: b.c })));
};
