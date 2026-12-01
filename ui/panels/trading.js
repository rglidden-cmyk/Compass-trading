import { equity, ensureDay, checkOrder, placeOrder, cancelOrder, journalStats } from '../../core.js';
import { quotes, news } from '../data.js';
import { refreshLivePanels } from '../live.js';
import { setSymbol } from '../nav.js';
import { rerender } from './common.js';
import { analyticsHtml, drawEquityCurve } from '../analytics.js';
import { clearCharts } from '../charts.js';
import { PANELS } from './registry.js';
import { toast } from '../shell.js';
import { S, live, save } from '../state.js';
import { $, esc, money, num, signed, term } from '../util.js';
import { renderView } from '../views.js';

Object.assign(PANELS, {
  async TRADE(body, sym, opt = {}) {
    let q = {};
    try { q = await quotes([sym]); } catch { /* handled below */ }
    const price = q[sym]?.price;
    const held = S.acct.positions[sym]?.qty || 0;
    const side = opt.side || 'buy';
    body.innerHTML = `
      <div class="row"><b class="mono">${esc(sym)}</b><span class="mono">${money(price)}</span><span class="muted">You hold ${num(held, 4).replace(/\.?0+$/, '') || 0}</span></div>
      <form class="stack" data-ticket style="margin-top:8px">
        <div class="row"><label><input type="radio" name="side" value="buy" ${side === 'buy' ? 'checked' : ''}/> Buy</label><label><input type="radio" name="side" value="sell" ${side === 'sell' ? 'checked' : ''}/> Sell</label></div>
        <div class="row"><label>Amount <input name="amt" type="number" min="0" step="any" value="${opt.qty || ''}" style="width:100px" required /></label>
          <select name="unit" aria-label="Amount is in"><option value="shares">shares</option><option value="dollars">dollars</option></select></div>
        <div class="row"><label>Type <select name="type"><option value="market">${'Market'}</option><option value="limit">Limit</option></select></label>
          <label data-lim class="hidden">${term('limit', 'Limit')} $<input name="limit" type="number" step="0.01" style="width:90px" /></label></div>
        <div class="row" data-stoprow><label>${term('stop', 'Stop')} $<input name="stop" type="number" step="0.01" placeholder="optional" value="${opt.stop || ''}" style="width:100px" /></label></div>
        <div class="msgs" data-msgs></div>
        <label class="row"><input type="checkbox" name="ok" /> I've read the preview. Place this paper order.</label>
        <button class="primary" data-submit disabled>Place paper order</button>
      </form>`;
    const form = $('[data-ticket]', body);
    const build = () => {
      const fd = new FormData(form);
      const type = fd.get('type');
      $('[data-lim]', form).classList.toggle('hidden', type !== 'limit');
      $('[data-stoprow]', form).classList.toggle('hidden', fd.get('side') !== 'buy');
      const px = type === 'limit' ? Number(fd.get('limit')) || price : price;
      const amt = Number(fd.get('amt'));
      const qty = fd.get('unit') === 'dollars' ? +(amt / (px || 1)).toFixed(4) : amt;
      return { symbol: sym, side: fd.get('side'), qty, type, limit: type === 'limit' ? Number(fd.get('limit')) : null, stop: fd.get('side') === 'buy' && fd.get('stop') ? Number(fd.get('stop')) : null };
    };
    const preview = () => {
      const req = build();
      const msgs = $('[data-msgs]', form);
      if (!req.qty) { msgs.innerHTML = '<span class="muted">Enter an amount to see the preview.</span>'; $('[data-submit]', form).disabled = true; return; }
      const c = checkOrder(structuredClone(S.acct), req, price, S.risk, live.prices);
      const p = c.preview;
      msgs.innerHTML = `<div class="kv"><div>Shares</div><div>${num(req.qty, 4)}</div><div>Order value</div><div>${money(p.notional)}</div>
        <div>Share of account</div><div>${p.pctOfEquity.toFixed(1)}%</div>
        <div>${req.side === 'buy' ? (req.stop ? 'Loss if stop is hit' : 'Worst case (no stop)') : 'Realizes'}</div><div>${req.side === 'buy' ? money(p.worstCase) : money((price - (S.acct.positions[sym]?.avg || 0)) * req.qty)}</div></div>`
        + c.errors.map((e) => `<div class="err">✕ ${esc(e)}</div>`).join('') + c.warnings.map((w) => `<div class="wrn">! ${esc(w)}</div>`).join('');
      $('[data-submit]', form).disabled = !c.ok || !form.ok.checked;
    };
    form.oninput = preview;
    form.onchange = preview;
    form.onsubmit = (e) => {
      e.preventDefault();
      const req = build();
      const r = placeOrder(S.acct, req, price, S.risk, live.prices);
      if (!r.ok) { toast(r.errors.join(' ')); return; }
      S.missions.trade = true;
      save();
      toast(r.fills.length ? `Paper ${req.side} filled: ${num(req.qty, 4)} ${sym} at ${money(price)}. Logged in your journal (JRNL).` : `Paper ${req.type} order placed for ${sym}. It fills when the price reaches ${money(req.limit)}.`);
      refreshLivePanels();
      rerender(body, 'TRADE', sym);
      if (S.mode === 'simple') renderView();
    };
    preview();
  },

  async PORT(body) {
    body.dataset.live = 'PORT';
    clearCharts(body);
    const syms = Object.keys(S.acct.positions);
    try { await quotes(syms); } catch { /* use avg cost */ }
    const eq = equity(S.acct, live.prices);
    const day = ensureDay(S.acct, live.prices);
    const pend = S.acct.orders.filter((o) => o.side === 'buy' && o.type === 'limit').reduce((s, o) => s + o.qty * o.limit, 0);
    body.innerHTML = `<div class="kv"><div>Account value</div><div>${money(eq)}</div><div>Today</div><div>${signed(eq - day.startEquity)}</div>
      <div>Since start</div><div>${signed(eq - S.acct.startCash)}</div><div>${term('buyingpower', 'Buying power')}</div><div>${money(S.acct.cash - pend)}</div></div>
      <h4 style="margin:10px 0 4px">Positions</h4>
      ${syms.length ? `<table><tr><th>Symbol</th><th>Qty</th><th>Avg</th><th>Price</th><th>Value</th><th>${term('unrealized', 'Unrealized')}</th></tr>
      ${syms.map((s) => { const p = S.acct.positions[s]; const px = live.prices[s] ?? p.avg; return `<tr class="click" data-sym="${s}"><td class="mono">${s}</td><td class="mono">${num(p.qty, 2)}</td><td class="mono">${money(p.avg)}</td><td class="mono">${money(px)}</td><td class="mono">${money(px * p.qty)}</td><td>${signed((px - p.avg) * p.qty)}</td></tr>`; }).join('')}</table>`
        : '<p class="muted">No positions yet. Try <span class="mono">buy 5 aapl</span> in the command line.</p>'}
      <h4 style="margin:10px 0 4px">Open orders</h4>
      ${S.acct.orders.length ? `<table>${S.acct.orders.map((o) => `<tr><td class="mono">${o.symbol}</td><td>${o.side} ${num(o.qty, 2)}</td><td>${o.type} ${money(o.type === 'stop' ? o.stop : o.limit)}</td><td><button data-cancel="${o.id}">Cancel</button></td></tr>`).join('')}</table>` : '<p class="muted">None.</p>'}
      <h4 style="margin:12px 0 6px">Analytics</h4>${analyticsHtml()}`;
    drawEquityCurve(body);
    body.onclick = (e) => {
      const c = e.target.closest('[data-cancel]');
      if (c) { cancelOrder(S.acct, Number(c.dataset.cancel)); save(); rerender(body, 'PORT'); return; }
      const t = e.target.closest('[data-sym]');
      if (t) setSymbol(t.dataset.sym);
    };
  },

  async JRNL(body) {
    const st = journalStats(S.acct.fills);
    const fills = [...S.acct.fills].reverse().slice(0, 50);
    body.innerHTML = `<div class="kv"><div>Closed trades</div><div>${st.trades}</div><div>${term('winrate', 'Win rate')}</div><div>${st.trades ? (st.winRate * 100).toFixed(0) + '%' : '—'}</div>
      <div>Average win</div><div>${money(st.avgWin)}</div><div>Average loss</div><div>${money(st.avgLoss)}</div>
      <div>${term('expectancy', 'Expectancy')}</div><div>${st.trades ? signed(st.expectancy) : '—'}</div><div>${term('realized', 'Realized P&L')}</div><div>${signed(st.total)}</div></div>
      ${st.trades < 20 ? '<p class="muted" style="font-size:12px">Fewer than 20 closed trades: these stats are still mostly luck.</p>' : ''}
      <h4 style="margin:10px 0 4px">Fills</h4>
      ${fills.length ? fills.map((f) => `<div class="news-item"><div class="row"><b class="mono">${f.side.toUpperCase()} ${num(f.qty, 2)} ${f.symbol}</b><span class="mono">@ ${money(f.price)}</span>${f.slippage || f.fee ? `<span class="muted" title="Simulated slippage and commission">costs ${money((f.slippage || 0) + (f.fee || 0))}</span>` : ''}${f.realized != null ? signed(f.realized) : ''}<span class="muted" style="margin-left:auto">${new Date(f.time).toLocaleString()}</span></div>
        <input data-note="${f.id}" placeholder="Why did you take this trade? What was the plan?" value="${esc(S.notes[f.id] || '')}" style="width:100%;margin-top:4px" /></div>`).join('') : '<p class="muted">Your paper trades appear here automatically.</p>'}`;
    body.oninput = (e) => { const n = e.target.closest('[data-note]'); if (n) { S.notes[n.dataset.note] = n.value.slice(0, 500); save(); } };
  },

  async RISK(body) {
    const eq = equity(S.acct, live.prices);
    const day = ensureDay(S.acct, live.prices);
    const used = Math.max(0, -(eq - day.startEquity)) / ((S.risk.maxDailyLossPct / 100) * day.startEquity);
    const cool = S.risk.cooloffUntil > Date.now();
    body.innerHTML = `<form class="stack" data-risk>
      <label class="row">Max position size <input name="maxPositionPct" type="number" min="1" max="100" value="${S.risk.maxPositionPct}" style="width:70px" />% of account</label>
      <label class="row">${term('dailyloss', 'Daily loss limit')} <input name="maxDailyLossPct" type="number" min="0.5" max="50" step="0.5" value="${S.risk.maxDailyLossPct}" style="width:70px" />%</label>
      <label class="row">Per-trade risk guide <input name="riskPerTradePct" type="number" min="0.1" max="10" step="0.1" value="${S.risk.riskPerTradePct}" style="width:70px" />%</label>
      <label class="row" title="Market and stop orders fill this much worse than the last price; limit orders don't slip">Simulated slippage <input name="slippageBps" type="number" min="0" max="100" step="0.5" value="${S.risk.slippageBps ?? 2}" style="width:70px" /> bps</label>
      <label class="row">Commission per fill $<input name="commission" type="number" min="0" max="50" step="0.01" value="${S.risk.commission ?? 0}" style="width:70px" /></label>
      <button>Save limits</button></form>
      <p class="muted" style="font-size:12px">Fills are simulated: market and stop orders pay slippage, standing in for the spread and market impact. Nothing is sent to a broker.</p>
      <h4 style="margin:12px 0 4px">Today's loss limit used</h4><div class="bar"><i style="width:${Math.min(used * 100, 100)}%;background:${used > 0.8 ? 'var(--down)' : 'var(--up)'}"></i></div>
      <p class="muted">${(used * 100).toFixed(0)}% of ${money((S.risk.maxDailyLossPct / 100) * day.startEquity)}</p>
      <h4 style="margin:12px 0 4px">Cool-off</h4>
      ${cool ? `<p class="warn">Trading paused until ${new Date(S.risk.cooloffUntil).toLocaleTimeString()}.</p>` : '<button data-cool>Pause trading for 1 hour</button><p class="muted" style="font-size:12px">Use it after a big loss or when you feel the urge to win it back.</p>'}`;
    $('[data-risk]', body).onsubmit = (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const next = { ...S.risk };
      for (const k of ['maxPositionPct', 'maxDailyLossPct', 'riskPerTradePct', 'slippageBps', 'commission']) next[k] = Number(fd.get(k));
      // Loosening limits mid-day is a classic tilt move: allow tightening now, loosening tomorrow is the full product's rule.
      S.risk = next; save(); toast('Risk limits saved.'); rerender(body, 'RISK');
    };
    const c = $('[data-cool]', body);
    if (c) c.onclick = () => { S.risk.cooloffUntil = Date.now() + 3600000; save(); rerender(body, 'RISK'); toast('Trading paused for 1 hour. Take a walk.'); };
  },
});
