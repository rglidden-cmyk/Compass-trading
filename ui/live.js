import { equity, ensureDay, processOrders } from '../core.js';
import { quotes } from './data.js';
import { recordEquity } from '../analytics.js';
import { analyticsHtml, drawEquityCurve } from './analytics.js';
import { clearCharts } from './charts.js';
import { nyToday } from '../calendar.js';
import { PANELS } from './panels/registry.js';
import { toast } from './shell.js';
import { S, live, save } from './state.js';
import { $, money, num, signed } from './util.js';

// ------------------------------------------------------------------ live refresh
export async function refreshLive() {
  const syms = [...new Set([...S.watchlist, ...Object.keys(S.acct.positions), ...S.acct.orders.map((o) => o.symbol), S.symbol, 'SPY'])];
  try { await quotes(syms); } catch { return; }
  ensureDay(S.acct, live.prices);
  const fills = processOrders(S.acct, live.prices, Date.now(), S.risk);
  // One equity snapshot per New York day, with SPY alongside, for the equity curve and stats.
  S.equityLog = recordEquity(S.equityLog, nyToday(), equity(S.acct, live.prices), live.prices.SPY);
  save();
  if (fills.length) {
    toast(fills.map((f) => `Paper ${f.orderType} ${f.side} filled: ${num(f.qty, 2)} ${f.symbol} at ${money(f.price)}`).join('<br>'), 6000);
  }
  refreshLivePanels();
}
export function refreshLivePanels() {
  document.querySelectorAll('[data-live]').forEach((b) => { if (document.body.contains(b)) PANELS[b.dataset.live](b); });
  if (S.mode === 'simple') {
    const eq = equity(S.acct, live.prices);
    const day = ensureDay(S.acct, live.prices);
    const e = $('[data-eq]'); if (e) e.textContent = money(eq);
    const d = $('[data-day]'); if (d) d.innerHTML = `${signed(eq - day.startEquity)} today`;
    const a = $('[data-analytics]');
    if (a) { clearCharts(a); a.innerHTML = `<h3>How you're doing</h3>${analyticsHtml(true)}`; drawEquityCurve(a); }
  }
}
