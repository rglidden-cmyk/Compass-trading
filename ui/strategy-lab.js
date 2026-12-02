import { qualityLabel } from '../dataquality.js';
import { recordExperiment, backtestArgs } from './expstore.js';
import { STRATEGIES, FORMULAS, verdict, RULE_INDICATORS, RULE_OPS, NOT_OPTIMIZABLE } from '../strategies.js';
import { runBacktestJob } from './btworker.js';
import { clearCharts, svgLine, makeChart, addCandles, describeChart, PRICE_FORMAT, C } from './charts.js';
import { researchBars as bars } from './data.js';
import { PANELS } from './panels/registry.js';
import { MYSTERY_POOL, S, live, save } from './state.js';
import { $, esc, money, pct, sign, term } from './util.js';

// ------------------------------------------------------------------ Strategy Lab: try past techniques and algorithms
const runOpt = (fd) => ({ costBps: Number(fd.get('cost')), stopPct: Number(fd.get('stop')), volTarget: Number(fd.get('vt')) || 0, trailAtr: Number(fd.get('trail')) || 0 });
export const PARAM_LABELS = { fast: 'Fast period', slow: 'Slow period', signal: 'Signal period', rsiN: 'RSI period', entry: 'Buy when RSI below', exitN: 'Exit average', trendN: 'Trend average', entryN: 'Breakout days', n: 'Period', k: 'Band width (std devs)', lookback: 'Lookback (days)', every: 'Check every (days)' };
export const ruleSide = (prefix, x) => `<select name="${prefix}k">${Object.entries(RULE_INDICATORS).map(([k, v]) => `<option value="${k}" ${x.k === k ? 'selected' : ''}>${v}</option>`).join('')}</select><input name="${prefix}n" type="number" value="${x.n ?? x.v ?? 14}" style="width:64px" />`;
export const DEFAULT_CUSTOM = {
  entry: { a: { k: 'rsi', n: 14 }, op: 'xb', b: { k: 'value', v: 30 } },
  exit: { a: { k: 'rsi', n: 14 }, op: 'xa', b: { k: 'value', v: 55 } },
};

PANELS.BT = async function BT(body, sym) {
  live.bt = null;
  const sel = S.btStrategy && STRATEGIES[S.btStrategy] ? S.btStrategy : 'smaCross';
  body.innerHTML = `<div class="bt">
    <form class="stack bt-form" data-bt>
      <p class="muted" style="margin:0">Test a classic technique on years of past prices, with trading costs, and see whether it really beat simply buying and holding.</p>
      <label>Strategy <select name="strategy" data-strat>${Object.entries(STRATEGIES).map(([k, s]) => `<option value="${k}" ${k === sel ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select></label>
      <div class="muted" data-desc></div>
      <fieldset class="bt-group"><legend>Settings</legend><div class="stack" data-params></div></fieldset>
      <fieldset class="bt-group"><legend>Market</legend><div class="row"><label>Stock <input name="sym" value="${esc(sym)}" style="width:90px" /></label>
        <label>Period <select name="range"><option value="1Y">1 year</option><option value="5Y" selected>5 years</option><option value="MAX">Max (up to 10 years)</option></select></label></div></fieldset>
      <fieldset class="bt-group"><legend>Risk and costs</legend><div class="row"><label>Stop-loss % <input name="stop" type="number" min="0" max="50" step="0.5" value="0" style="width:64px" /></label>
        <label>Cost per trade (bps) <input name="cost" type="number" min="0" max="100" value="5" style="width:64px" /></label></div>
      <div class="row"><label title="Size each entry so the position swings about this much a year; 0 = always fully invested">Volatility target % <input name="vt" type="number" min="0" max="100" step="1" value="0" style="width:64px" /></label>
        <label title="Exit when price falls this many ATRs below its best close since entry; 0 = off">Trailing stop (ATR) <input name="trail" type="number" min="0" max="10" step="0.5" value="0" style="width:64px" /></label></div></fieldset>
      <div class="row bt-actions"><button class="primary">Run backtest</button><button type="button" data-multi>Test on 10 stocks</button><button type="button" data-opt>Optimize settings</button><span class="muted" data-btmsg></span></div>
    </form>
    <div class="bt-out" data-btout><div class="card muted">Pick a strategy and press <b>Run backtest</b>. Every trade is decided at a day's close and filled at the next day's open, so the test can't peek at the future.</div></div>
  </div>`;
  const form = $('[data-bt]', body);
  const drawParams = () => {
    const key = form.strategy.value;
    const st = STRATEGIES[key];
    $('[data-desc]', form).innerHTML = `${esc(st.desc)} <span class="mono" style="font-size:11px">(${esc(st.ref)})</span>
      ${FORMULAS[key] ? `<details class="formula"><summary>The exact rule</summary><p class="mono">${esc(FORMULAS[key])}</p><p style="font-size:12px">Decided at each day's close, filled at the next open, costs included.</p></details>` : ''}`;
    const box = $('[data-params]', form);
    if (key === 'custom') {
      const c = S.btCustom || DEFAULT_CUSTOM;
      const rule = (pre, r, label) => `<div class="row"><b style="min-width:42px">${label}</b> when ${ruleSide(pre + 'a', r.a)}
        <select name="${pre}op">${Object.entries(RULE_OPS).map(([k, v]) => `<option value="${k}" ${r.op === k ? 'selected' : ''}>${v}</option>`).join('')}</select>${ruleSide(pre + 'b', r.b)}</div>`;
      box.innerHTML = rule('en', c.entry, 'Buy') + rule('ex', c.exit, 'Sell') + '<div class="muted" style="font-size:12px">The number box is the period for SMA/EMA/RSI, or the level when you choose Number.</div>';
    } else {
      box.innerHTML = Object.entries(st.params).map(([k, v]) => `<label class="row">${esc(st.labels?.[k] || PARAM_LABELS[k] || k)} <input name="p_${k}" type="number" step="any" value="${v}" style="width:80px" /></label>`).join('') || '<span class="muted">No settings.</span>';
    }
  };
  form.strategy.onchange = () => { S.btStrategy = form.strategy.value; save(); drawParams(); };
  drawParams();

  const readParams = (fd) => {
    const key = fd.get('strategy');
    if (key === 'custom') {
      const side = (pre) => { const k = fd.get(pre + 'k'); const n = Number(fd.get(pre + 'n')); return k === 'value' ? { k, v: n } : k === 'close' ? { k } : { k, n: Math.max(1, Math.round(n)) }; };
      const p = { entry: { a: side('ena'), op: fd.get('enop'), b: side('enb') }, exit: { a: side('exa'), op: fd.get('exop'), b: side('exb') } };
      S.btCustom = p; save();
      return p;
    }
    const p = {};
    for (const k of Object.keys(STRATEGIES[key].params)) p[k] = Number(fd.get('p_' + k));
    return p;
  };

  form.onsubmit = async (e) => {
    e.preventDefault();
    const fd = new FormData(form);
    const msg = $('[data-btmsg]', form);
    const s = String(fd.get('sym')).trim().toUpperCase();
    if (!/^[A-Z][A-Z.\-]{0,9}$/.test(s)) { msg.textContent = 'Enter a ticker like SPY.'; return; }
    msg.textContent = 'Testing…';
    try {
      const d = await bars(s, fd.get('range'));
      const key = fd.get('strategy');
      const params = readParams(fd);
      // The backtest runs in a Web Worker, so a 10-year test never freezes the page.
      const robustShare = live.btRobust?.[key] ?? null; // from "Test on 10 stocks" with this strategy, if run
      const { res, split, evaluation, quality } = await runBacktestJob({ type: 'run', bars: d.bars, key, params, opt: runOpt(fd), robustShare });
      live.bt = { sym: s, bars: d.bars, res, split, demo: d.demo, evaluation, quality, provenance: d.provenance };
      live.bt.exp = recordExperiment(backtestArgs({ sym: s, key, params, range: fd.get('range'), opt: runOpt(fd), robustShare, d, out: { res, evaluation, quality } }));
      msg.textContent = '';
      S.missions.bt = true; save();
      renderBtResult($('[data-btout]', body), live.bt);
    } catch (ex) { msg.textContent = ex.message; }
  };

  $('[data-opt]', form).onclick = async () => {
    const fd = new FormData(form);
    const msg = $('[data-btmsg]', form);
    const key = fd.get('strategy');
    const s = String(fd.get('sym')).trim().toUpperCase();
    if (NOT_OPTIMIZABLE.has(key)) { msg.textContent = key === 'custom' ? 'Optimizing works on the built-in strategies.' : 'This strategy has nothing to tune here (the ML ones already retrain themselves).'; return; }
    msg.textContent = 'Tuning on the first 70%…';
    const out = $('[data-btout]', body);
    try {
      const d = await bars(s, fd.get('range'));
      const o = await runBacktestJob({ type: 'optimize', bars: d.bars, key, opt: runOpt(fd) });
      msg.textContent = '';
      clearCharts(out);
      const st = STRATEGIES[key];
      const lab = (k) => esc(st.labels?.[k] || PARAM_LABELS[k] || k);
      const fin = (x) => x.final.strat?.totalPct, bh = o.defaultsResult.final.bh?.totalPct;
      const better = fin(o.tunedResult) > fin(o.defaultsResult);
      out.innerHTML = `<div class="card stack"><h3>Tuning ${esc(st.name)} on ${esc(s)}${d.demo ? ' <span class="badge demo">SIMULATED DATA: NOT EVIDENCE</span>' : ''}</h3>
        <p class="muted" style="margin:0">Three locked windows. <b>Research</b> (to ${esc(o.validationFrom)}): ${o.runs} settings tried, best Sharpe kept. <b>Validation</b> (${esc(o.validationFrom)} → ${esc(o.finalFrom)}): the top ${o.finalists.length} research candidates and the defaults compete; best validation Sharpe wins. <b>Final test</b> (from ${esc(o.finalFrom)}): shown once, never used to choose.</p>
        ${o.changed.length ? `<table><tr><th style="text-align:left">Setting</th><th>Default</th><th>Chosen</th></tr>${o.changed.map((k) => `<tr><td style="text-align:left">${lab(k)}</td><td class="mono">${o.defaults[k]}</td><td class="mono">${o.tuned[k]}</td></tr>`).join('')}</table>` : '<p><b>The defaults won validation.</b></p>'}
        <table><tr><th style="text-align:left"></th><th>Sharpe, research</th><th>Sharpe, validation</th><th>Return, final test</th><th>Buy &amp; hold, final test</th></tr>
          <tr><td style="text-align:left">Default settings</td><td class="mono">${Number.isFinite(o.inSampleSharpe.defaults) ? o.inSampleSharpe.defaults.toFixed(2) : 'too few trades'}</td><td class="mono">${o.validationSharpe.defaults == null ? '—' : o.validationSharpe.defaults.toFixed(2)}</td><td>${pct(fin(o.defaultsResult))}</td><td>${pct(bh)}</td></tr>
          <tr><td style="text-align:left">Chosen settings</td><td class="mono">${Number.isFinite(o.inSampleSharpe.tuned) ? o.inSampleSharpe.tuned.toFixed(2) : 'too few trades'}</td><td class="mono">${Number.isFinite(o.validationSharpe.tuned) ? o.validationSharpe.tuned.toFixed(2) : '—'}</td><td>${pct(fin(o.tunedResult))}</td><td>${pct(bh)}</td></tr></table>
        <p>${!o.changed.length ? 'Nothing to change.' : better ? '<b class="up">The chosen settings also did better in the final test.</b> Encouraging, not proof: test them on 10 stocks next.' : '<b class="warn">The chosen settings did no better in the final test.</b> The research and validation windows found noise, not an edge. Keep the defaults.'}${fin(o.tunedResult) < bh && fin(o.defaultsResult) < bh ? ' Both lagged buy-and-hold in the final test.' : ''}</p>
        ${o.changed.length ? '<div class="row"><button data-use>Use chosen settings</button></div>' : ''}</div>`;
      const use = $('[data-use]', out);
      if (use) use.onclick = () => { for (const k of o.changed) { const inp = form.querySelector(`[name="p_${k}"]`); if (inp) inp.value = o.tuned[k]; } form.requestSubmit(); };
    } catch (ex) { msg.textContent = ex.message; }
  };

  $('[data-multi]', form).onclick = async () => {
    const fd = new FormData(form);
    const msg = $('[data-btmsg]', form);
    const key = fd.get('strategy');
    const params = readParams(fd);
    const pool = MYSTERY_POOL.filter((x) => x !== 'SPY' && x !== 'QQQ').sort(() => Math.random() - 0.5).slice(0, 10);
    const out = $('[data-btout]', body);
    clearCharts(out);
    out.innerHTML = '<div class="card"><p class="muted">Testing on 10 stocks…</p></div>';
    // Fetch all 10 in parallel, then backtest them together in the worker.
    msg.textContent = 'Loading 10 stocks…';
    const list = await Promise.all(pool.map((s) => bars(s, fd.get('range')).then((d) => ({ s, bars: d.bars }), () => ({ s, err: true }))));
    msg.textContent = 'Testing…';
    let rows;
    try {
      ({ rows } = await runBacktestJob({ type: 'multi', list, key, params, opt: runOpt(fd) }));
    } catch (ex) { msg.textContent = ex.message; return; }
    msg.textContent = '';
    const ok = rows.filter((r) => !r.err);
    const beat = ok.filter((r) => r.m.totalPct > r.h.totalPct).length;
    if (ok.length >= 5) live.btRobust = { ...(live.btRobust || {}), [key]: beat / ok.length };
    const safer = ok.filter((r) => r.m.maxDDPct < r.h.maxDDPct).length;
    out.innerHTML = `<div class="card"><h3>${esc(STRATEGIES[key].name)} on 10 random stocks</h3>
      <p><b>Beat buy-and-hold on ${beat} of ${ok.length}.</b> Had a smaller worst drop on ${safer} of ${ok.length}.</p>
      <table><tr><th>Stock</th><th>Strategy</th><th>Buy &amp; hold</th><th>Strategy worst drop</th><th>B&amp;H worst drop</th><th>Trades</th></tr>
      ${rows.map((r) => (r.err ? `<tr><td class="mono">${r.s}</td><td colspan="5" class="muted">no data</td></tr>` : `<tr><td class="mono">${r.s}</td><td>${pct(r.m.totalPct)}</td><td>${pct(r.h.totalPct)}</td><td class="mono">${r.m.maxDDPct.toFixed(0)}%</td><td class="mono">${r.h.maxDDPct.toFixed(0)}%</td><td class="mono">${r.m.trades}</td></tr>`)).join('')}</table>
      <p class="muted" style="font-size:13px">A technique that only works on one stock is probably luck. Techniques that hold up across many stocks are rare, and when they do, it is usually by reducing drops rather than by beating buy-and-hold.</p></div>`;
  };
};

export function renderBtResult(out, bt) {
  clearCharts(out);
  const { res, split, sym, bars: B } = bt;
  const m = res.metrics, h = res.bhMetrics;
  const row = (label, a, b, fmt, better) => `<tr><td>${label}</td><td>${fmt(a)}</td><td>${fmt(b)}</td><td>${a == null || b == null ? '' : better(a, b) ? '<span class="up">strategy</span>' : '<span class="muted">buy &amp; hold</span>'}</td></tr>`;
  const p1 = (x) => (x == null ? '—' : x.toFixed(1) + '%');
  const s1 = (x) => (x == null ? '—' : sign(+x.toFixed(1)) + Math.abs(x).toFixed(1) + '%'); // returns carry a +/− sign
  const sp = split;
  const segRow = (label, s) => (s.strat ? `<tr><td>${label}</td><td>${pct(s.strat.totalPct)}</td><td>${pct(s.bh.totalPct)}</td></tr>` : '');
  const trades = res.trades.slice(-14).reverse();
  out.innerHTML = `<div class="card stack">
      <div class="row"><b>${esc(STRATEGIES[res.key].name)}</b><span class="mono">${esc(sym)}</span><span class="muted">${B[res.start].t.slice(0, 10)} → ${B.at(-1).t.slice(0, 10)}</span>${bt.demo ? '<span class="badge demo">DEMO DATA</span>' : ''}
        <button style="margin-left:auto" data-bt-watch>Watch it trade ▶</button></div>
      <div class="bt-chart" data-btprice></div>
      <div class="bt-chart small" data-bteq></div>
      <div class="eq-legend muted"><span class="key key-acct"></span>Strategy account <span class="key key-spy"></span>Buy &amp; hold, both starting at $10,000</div>
      <table><tr><th>Result</th><th>Strategy</th><th>Buy &amp; hold</th><th>Better</th></tr>
        ${row('Total return', m.totalPct, h.totalPct, s1, (a, b) => a > b)}
        ${row('Yearly return', m.cagrPct, h.cagrPct, s1, (a, b) => a > b)}
        ${row(term('maxdd', 'Worst drop'), m.maxDDPct, h.maxDDPct, p1, (a, b) => a < b)}
        ${row(term('sharpe', 'Sharpe ratio'), m.sharpe, h.sharpe, (x) => x.toFixed(2), (a, b) => a > b)}
        <tr><td>Trades</td><td class="mono">${m.trades}</td><td class="mono">1</td><td></td></tr>
        <tr><td>${term('winrate', 'Win rate')}</td><td class="mono">${m.winRate == null ? '—' : (m.winRate * 100).toFixed(0) + '%'}</td><td></td><td></td></tr>
        <tr><td>${res.continuous ? 'Average position (share of account)' : 'Time in the market'}</td><td class="mono">${m.exposurePct.toFixed(0)}%</td><td class="mono">100%</td><td></td></tr>
        ${res.continuous ? `<tr><td>Turnover (account traded per year)</td><td class="mono">${m.turnoverPerYear == null ? '—' : m.turnoverPerYear.toFixed(1) + '×'}</td><td class="mono">0×</td><td></td></tr><tr><td>Rebalances</td><td class="mono">${m.rebalances}</td><td></td><td></td></tr>` : ''}</table>
      ${res.continuous ? `<div data-btweights>${weightsSvg(res.weights.slice(res.start), B[res.start].t.slice(0, 10), B.at(-1).t.slice(0, 10))}</div>` : ''}
      <div class="tiles stats">${[
        ['Sortino ratio', m.sortino?.toFixed(2)], ['Calmar ratio', m.calmar == null ? null : m.calmar.toFixed(2)], ['Profit factor', m.profitFactor == null ? null : m.profitFactor.toFixed(2)],
        ['Average win', m.avgWinPct == null ? null : s1(m.avgWinPct), 'up'], ['Average loss', m.avgLossPct == null ? null : s1(m.avgLossPct), 'down'],
        ['Best trade', m.bestTradePct == null ? null : s1(m.bestTradePct), 'up'], ['Worst trade', m.worstTradePct == null ? null : s1(m.worstTradePct), 'down'],
      ].map(([l, v, c]) => `<div class="tile"><span>${l}</span><b class="${v == null ? '' : c || ''}">${v ?? '—'}</b></div>`).join('')}</div>
      <h4 style="margin:6px 0 0">${term('oos', 'Honesty check')}: before vs after ${sp.splitDate}</h4>
      <table><tr><th>Period</th><th>Strategy</th><th>Buy &amp; hold</th></tr>${segRow('First 70% (where rules usually get tuned)', sp.inSample)}${segRow('Last 30% (the fairer test)', sp.outSample)}</table>
      <ul>${verdict(res, sp).map((v) => `<li>${esc(v)}</li>`).join('')}</ul>
      ${bt.evaluation ? evidenceHtml(bt) : ''}
      <h4 style="margin:6px 0 0">Recent trades and why they happened</h4>
      ${trades.length ? `<table>${trades.map((t) => `<tr><td class="mono">${t.t.slice(0, 10)}</td><td>${t.side === 'buy' ? '<span class="up">Buy</span>' : '<span class="down">Sell</span>'} @ ${money(t.price)}</td><td style="text-align:left;white-space:normal">${esc(t.reason)}</td><td>${t.pnlPct != null ? pct(t.pnlPct) : ''}</td></tr>`).join('')}</table>` : '<p class="muted">No trades in this period.</p>'}
    </div>`;
  drawBtCharts(out, bt, B.length - 1);
  $('[data-bt-watch]', out).onclick = () => watchBt(out, bt);
}

export function btMarkers(bt, upto) {
  return bt.res.trades.filter((t) => t.i <= upto).map((t) => (t.side === 'buy'
    ? { time: bt.bars[t.i].t.slice(0, 10), position: 'belowBar', color: C().up, shape: 'arrowUp', text: 'Buy' }
    : { time: bt.bars[t.i].t.slice(0, 10), position: 'aboveBar', color: t.stop ? '#d29922' : C().down, shape: 'arrowDown', text: t.stop ? 'Stop' : 'Sell' }));
}

export function drawBtCharts(out, bt, upto) {
  const LWC = window.LightweightCharts;
  const B = bt.bars.slice(0, upto + 1);
  const priceEl = $('[data-btprice]', out);
  const eqEl = $('[data-bteq]', out);
  const from = bt.res.start;
  describeChart(priceEl, B.slice(from), { name: `${bt.sym} price with this strategy's trades` });
  describeChart(eqEl, bt.res.curve.slice(from, upto + 1).map((c, k) => ({ t: bt.bars[from + k].t, c })), { name: 'Strategy account, starting at $10,000', valueLabel: 'Account value', cell: (x) => x.toFixed(2) });
  if (!LWC) {
    svgLine(priceEl, B.map((b) => b.c));
    svgLine(eqEl, bt.res.curve.slice(from, upto + 1));
    return null;
  }
  const opts = {
    autoSize: true, layout: { background: { color: 'transparent' }, textColor: '#8b96a5' },
    grid: { vertLines: { color: '#1a212b' }, horzLines: { color: '#1a212b' } },
    rightPriceScale: { borderColor: '#252d38' }, timeScale: { borderColor: '#252d38' }, crosshair: { mode: 0 },
  };
  const pc = makeChart(priceEl, opts);
  const candles = addCandles(pc);
  candles.setData(B.map((b) => ({ time: b.t.slice(0, 10), open: b.o, high: b.h, low: b.l, close: b.c })));
  candles.setMarkers(btMarkers(bt, upto));
  const ec = makeChart(eqEl, opts);
  const sLine = ec.addLineSeries({ color: C().blue, lineWidth: 2, priceLineVisible: false, priceFormat: PRICE_FORMAT });
  const bLine = ec.addLineSeries({ color: C().text, lineWidth: 1, lineStyle: 2, priceLineVisible: false, priceFormat: PRICE_FORMAT });
  const pts = (arr) => arr.map((v, i) => ({ time: bt.bars[i].t.slice(0, 10), value: +v.toFixed(2) })).slice(from, upto + 1);
  sLine.setData(pts(bt.res.curve));
  bLine.setData(pts(bt.res.bh));
  pc.timeScale().fitContent(); ec.timeScale().fitContent();


  return { pc, ec, candles, sLine, bLine };
}

export function watchBt(out, bt) {
  // Candle-by-candle playback of the backtest, narrating each decision as it happens.
  clearCharts(out);
  const card = $('.card', out);
  card.innerHTML = `<div class="row"><b>Watching ${esc(STRATEGIES[bt.res.key].name)} trade ${esc(bt.sym)}</b>
      <span class="muted" data-wdate></span><span style="margin-left:auto" class="row"><select data-wspeed aria-label="Playback speed"><option value="10">Slow</option><option value="30" selected>Medium</option><option value="90">Fast</option></select>
      <button data-wpause>Pause</button><button data-wend>Skip to results</button></span></div>
    <div class="bt-chart" data-btprice></div><div class="bt-chart small" data-bteq></div>
    <div class="card" style="margin-top:8px" data-wsay aria-live="polite"><span class="muted">Waiting for the first signal…</span></div>`;
  let i = Math.min(bt.res.start + 20, bt.bars.length - 1);
  const ch = drawBtCharts(out, bt, i);
  const byBar = new Map(bt.res.trades.map((t) => [t.i, t]));
  let paused = false;
  const tick = () => {
    if (paused) return;
    const steps = Math.max(1, Math.round(Number($('[data-wspeed]', out)?.value || 30) / 10));
    for (let k = 0; k < steps && i < bt.bars.length - 1; k++) {
      i += 1;
      const b = bt.bars[i];
      if (ch) {
        const t = b.t.slice(0, 10);
        ch.candles.update({ time: t, open: b.o, high: b.h, low: b.l, close: b.c });
        ch.sLine.update({ time: t, value: +bt.res.curve[i].toFixed(2) });
        ch.bLine.update({ time: t, value: +bt.res.bh[i].toFixed(2) });
      }
      const tr = byBar.get(i);
      if (tr) {
        if (ch) ch.candles.setMarkers(btMarkers(bt, i));
        $('[data-wsay]', out).innerHTML = `<b class="${tr.side === 'buy' ? 'up' : 'down'}">${tr.side === 'buy' ? 'Bought' : 'Sold'}</b> at ${money(tr.price)} on ${tr.t.slice(0, 10)}. ${esc(tr.reason)}${tr.pnlPct != null ? ` Trade result: ${pct(tr.pnlPct)}.` : ''}`;
      }
    }
    if (!ch) { svgLine($('[data-btprice]', out), bt.bars.slice(0, i + 1).map((b) => b.c)); svgLine($('[data-bteq]', out), bt.res.curve.slice(bt.res.start, i + 1)); }
    const dEl = $('[data-wdate]', out);
    if (dEl) dEl.textContent = `${bt.bars[i].t.slice(0, 10)} · account ${money(bt.res.curve[i] , 0)} vs hold ${money(bt.res.bh[i], 0)}`;
    if (i >= bt.bars.length - 1) { clearInterval(live.btTimer); live.btTimer = null; setTimeout(() => renderBtResult(out, bt), 900); }
  };
  clearInterval(live.btTimer);
  live.btTimer = setInterval(tick, 120);
  $('[data-wpause]', out).onclick = (e) => { paused = !paused; e.target.textContent = paused ? 'Resume' : 'Pause'; };
  $('[data-wend]', out).onclick = () => { clearInterval(live.btTimer); live.btTimer = null; renderBtResult(out, bt); };
}

const EVIDENCE_TONE = { robust: 'up', promising: 'up', competitive: '', under: 'down', insufficient: 'warn', benchmark: '' };

/** Evidence, risk and data panel for a backtest (all numbers from evaluate.js and dataquality.js in the worker). */
function evidenceHtml(bt) {
  const e = bt.evaluation, f = e.full, o = e.oos, st = e.stats;
  const p1 = (x, d = 1) => (x == null || !Number.isFinite(x) ? '—' : `${(x * 100).toFixed(d)}%`);
  const sg = (x, d = 1) => (x == null || !Number.isFinite(x) ? '—' : `${x > 0 ? '+' : x < 0 ? '−' : ''}${Math.abs(x * 100).toFixed(d)}%`);
  const n2 = (x) => (x == null || !Number.isFinite(x) ? '—' : x.toFixed(2));
  const tile = (l, v, c = '') => `<div class="tile"><span>${l}</span><b class="${c}">${v}</b></div>`;
  const q = bt.quality, pv = bt.provenance;
  return `<section class="evidence ev-${e.evidence.key}">
    <div class="ev-head"><span class="ev-label ${EVIDENCE_TONE[e.evidence.key]}">${esc(e.evidence.label)}</span><span class="muted">evidence on the unseen data after ${esc(e.splitDate)}</span>${bt.demo ? '<span class="badge demo">SIMULATED DATA: NOT EVIDENCE</span>' : ''}</div>
    <ul class="ev-why">${e.evidence.why.map((w) => `<li>${esc(w)}</li>`).join('')}</ul>
    <h4>Statistics (unseen period, strategy minus buy-and-hold, daily)</h4>
    <div class="tiles stats">
      ${tile('Excess return / yr', sg(st.excessAnnual), st.excessAnnual > 0 ? 'up' : 'down')}
      ${tile('95% interval', `${sg(st.excessCI.lo)} to ${sg(st.excessCI.hi)}`)}
      ${tile('Newey-West t', n2(st.neweyWest.t), Math.abs(st.neweyWest.t) >= 2 ? (st.neweyWest.t > 0 ? 'up' : 'down') : '')}
      ${tile('Prob. Sharpe > 0', p1(st.psr, 0))}
      ${tile(`Deflated Sharpe (${st.trials} trials)`, p1(st.dsr, 0), st.dsr >= 0.95 ? 'up' : '')}
      ${tile('Out-of-sample trades', st.oosTrades)}
      ${tile('Break-even cost', st.breakevenCostBps == null ? '—' : `${st.breakevenCostBps.toFixed(0)} bps/side`)}
    </div>
    <h4>Risk (full period · unseen period)</h4>
    <div class="tiles stats">
      ${tile('Volatility / yr', `${p1(f.vol, 0)} · ${p1(o.vol, 0)}`)}
      ${tile('1-day VaR 95%', `${p1(f.var95, 2)} · ${p1(o.var95, 2)}`)}
      ${tile('Expected shortfall 95%', `${p1(f.es95, 2)} · ${p1(o.es95, 2)}`)}
      ${tile('Ulcer index', `${n2(f.ulcer)} · ${n2(o.ulcer)}`)}
      ${tile('Worst drop vs B&amp;H', `${sg(-f.maxDD, 0)} vs ${sg(-f.benchMaxDD, 0)}`)}
      ${tile('Recovery from worst drop', f.recoveryDays == null ? 'Not yet' : `${f.recoveryDays} days`)}
      ${tile('Information ratio', `${n2(f.informationRatio)} · ${n2(o.informationRatio)}`)}
      ${tile('Up / down capture', `${n2(f.upsideCapture)} / ${n2(f.downsideCapture)}`)}
      ${tile('Beta to B&amp;H', n2(f.beta))}
      ${tile('Turnover / yr', f.turnover == null ? '—' : `${f.turnover.toFixed(1)}×`)}
    </div>
    <p class="muted" style="font-size:12px;margin:4px 0 0">Interval: stationary block bootstrap (400 resamples, 20-day blocks). Deflated Sharpe corrects for trying ${st.trials} strategies (Bailey &amp; López de Prado). Beta and capture are against buy-and-hold of the same stock; this is not factor-adjusted alpha. ${live.btRobust?.[bt.res.key] == null ? 'Run "Test on 10 stocks" with this strategy, then run it again, to add cross-stock robustness to the verdict.' : `10-stock test: beat buy-and-hold on ${Math.round(live.btRobust[bt.res.key] * 10)} of 10.`}</p>
    <h4>Data</h4>
    <p class="ev-data ${q?.severity === 'fail' ? 'down' : q?.severity === 'warn' ? 'warn' : ''}">${esc(qualityLabel(q))}${q?.stats?.from ? ` · ${esc(q.stats.from)} → ${esc(q.stats.to)}, ${q.stats.bars} bars` : ''}</p>
    ${pv ? `<p class="muted" style="font-size:12px;margin:0">Source: ${esc(pv.provider)} (${esc(pv.kind)}), adjustment: ${esc(pv.adjustment)}. ${pv.limitations.map(esc).join(' ')}</p>` : ''}
  </section>`;
}

/** Position size over time for continuous strategies (share of the account invested, 0–100%). */
function weightsSvg(ws, from, to) {
  const W = 700, H = 70, n = ws.length;
  if (n < 2) return '';
  const step = Math.max(1, Math.floor(n / 700));
  const pts = ws.map((w, i) => (i % step === 0 || i === n - 1 ? `${((i / (n - 1)) * W).toFixed(1)},${(H - w * (H - 4) - 2).toFixed(1)}` : null)).filter(Boolean);
  const avg = ws.reduce((a, x) => a + x, 0) / n;
  return `<figure class="cchart" style="margin:6px 0"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" style="width:100%;height:80px;display:block" role="img" aria-label="Position size over time, average ${(avg * 100).toFixed(0)}% of the account">
    <polygon fill="var(--accent)" fill-opacity="0.18" points="0,${H} ${pts.join(' ')} ${W},${H}"/><polyline fill="none" stroke="var(--accent)" stroke-width="1.5" vector-effect="non-scaling-stroke" points="${pts.join(' ')}"/></svg>
    <figcaption class="muted" style="font-size:12px">Position size, 0–100% of the account · ${esc(from)} → ${esc(to)} · average ${(avg * 100).toFixed(0)}%</figcaption></figure>`;
}
