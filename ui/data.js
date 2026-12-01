import { equity } from '../core.js';
import { S, live, save } from './state.js';
import { $, money } from './util.js';

// ------------------------------------------------------------------ data
export const cache = new Map();
export async function api(path, ttl = 15000) {
  const hit = cache.get(path);
  if (hit && Date.now() - hit.t < ttl) return hit.v;
  const r = await fetch('/api/' + path);
  const v = await r.json().catch(() => ({ error: 'Bad response' }));
  if (!r.ok || v.error) throw new Error(v.error || `HTTP ${r.status}`);
  cache.set(path, { t: Date.now(), v });
  return v;
}
export async function quotes(symbols) {
  const list = [...new Set(symbols.filter(Boolean))];
  if (!list.length) return {};
  const out = {};
  for (let i = 0; i < list.length; i += 30) {
    const chunk = list.slice(i, i + 30);
    const d = await api('market?fn=snapshots&symbols=' + encodeURIComponent(chunk.join(',')), 10000);
    for (const s of d.snapshots) {
      out[s.symbol] = s;
      live.snaps[s.symbol] = s;
      if (s.price > 0) live.prices[s.symbol] = s.price;
    }
  }
  return out;
}
export const bars = (sym, range) => api(`market?fn=bars&symbol=${encodeURIComponent(sym)}&range=${range}`, range === '1D' || range === '5D' ? 30000 : 300000);
export const news = (syms) => api('market?fn=news&symbols=' + encodeURIComponent(syms.join(',')), 60000);
export const fundamentals = (sym) => api('fundamentals?symbol=' + encodeURIComponent(sym), 3600000);
export const chg = (s) => (s && s.prevClose ? ((s.price / s.prevClose) - 1) * 100 : null);

export async function ask(question, symbol) {
  const today = new Date().toISOString().slice(0, 10);
  if (S.ask.date !== today) S.ask = { date: today, n: 0 };
  const limit = live.status.askDailyLimit || 10;
  if (S.ask.n >= limit) return { error: `You've used today's ${limit} ASK questions. They reset tomorrow. Try LEARN meanwhile.` };
  const eq = equity(S.acct, live.prices);
  const context = `Viewing ${symbol || S.symbol}. Paper account equity ${money(eq)}, positions: ${Object.entries(S.acct.positions).map(([s, p]) => `${s} ${p.qty}`).join(', ') || 'none'}.`;
  try {
    const r = await fetch('/api/ask', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ question, symbol, context }) });
    const d = await r.json();
    if (!r.ok) return { error: d.error || 'ASK failed' };
    if (!d.disabled) { S.ask.n += 1; save(); }
    return d;
  } catch (e) {
    return { error: 'Could not reach ASK. Check your connection.' };
  }
}
