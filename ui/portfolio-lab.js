// Portfolio Lab (PLAB): backtest a basket with a selection rule, a weighting scheme and constraints, against SPY and
// the equal-weight basket on the same dates. Loaded on first use; all maths runs in the worker.
import { BENCHMARKS, UNIVERSES, benchmarkWarnings } from '../benchmarks.js';
import { SELECTIONS, WEIGHTINGS } from '../portfolio.js';
import { runBacktestJob } from './btworker.js';
import { researchBars } from './data.js';
import { recordExperiment, portfolioArgs } from './expstore.js';
import { PANELS } from './panels/registry.js';
import { S, save } from './state.js';
import { $, esc, num, skeleton } from './util.js';

const sg = (x, d = 1) => (x == null || !Number.isFinite(x) ? '—' : `${x > 0 ? '+' : x < 0 ? '−' : ''}${Math.abs(x * 100).toFixed(d)}%`);
const p1 = (x, d = 1) => (x == null || !Number.isFinite(x) ? '—' : `${(x * 100).toFixed(d)}%`);
const n2 = (x) => (x == null || !Number.isFinite(x) ? '—' : x.toFixed(2));
const cls = (x) => (x > 0 ? 'up' : x < 0 ? 'down' : '');
const TONE = { robust: 'up', promising: 'up', competitive: '', under: 'down', insufficient: 'warn' };

function chart(dates, lines, start) {
  const w = 700, h = 220;
  const all = lines.flatMap((l) => l.v.slice(start));
  const lo = Math.min(...all), hi = Math.max(...all);
  const n = dates.length - start;
  const y = (v) => h - 8 - ((Math.log(v) - Math.log(lo)) / (Math.log(hi) - Math.log(lo) || 1)) * (h - 16);
  const path = (v) => v.slice(start).map((x, i) => `${((i / (n - 1)) * w).toFixed(1)},${y(x).toFixed(1)}`).join(' ');
  const last = (l) => l.v.at(-1) / 10000 - 1;
  return `<figure class="cchart"><svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" role="img" aria-label="Growth of 10,000 from ${esc(dates[start])} to ${esc(dates.at(-1))}: ${lines.map((l) => `${l.name} ${sg(last(l))}`).join(', ')} (log scale).">
    ${lines.map((l) => `<polyline fill="none" stroke="${l.color}" stroke-width="${l.wd}" ${l.dash ? 'stroke-dasharray="5 4"' : ''} points="${path(l.v)}" vector-effect="non-scaling-stroke"/>`).join('')}</svg>
    <figcaption>${lines.map((l) => `<span><i style="background:${l.color}"></i>${esc(l.name)} ${sg(last(l), 0)}</span>`).join('')}<span class="muted">${esc(dates[start])} → ${esc(dates.at(-1))} · log scale</span></figcaption></figure>`;
}

function heat(syms, corr) {
  const cell = (v) => { const a = Math.min(1, Math.abs(v)); return `background:color-mix(in srgb, ${v >= 0 ? 'var(--down)' : 'var(--blue)'} ${Math.round(a * 60)}%, transparent)`; };
  return `<div class="scan-wrap"><table class="corr"><tr><th></th>${syms.map((s) => `<th class="mono">${esc(s)}</th>`).join('')}</tr>
    ${corr.map((row, i) => `<tr><th class="mono" style="text-align:left">${esc(syms[i])}</th>${row.map((v) => `<td class="mono" style="${cell(v)}">${v.toFixed(2)}</td>`).join('')}</tr>`).join('')}</table></div>`;
}

/** Fetch data and run a Portfolio Lab config in the worker (used by the lab and by research-log re-runs). */
export async function runPortfolio(cfg, syms) {
  const [list, spy] = await Promise.all([
    Promise.all(syms.map((s) => researchBars(s, cfg.range).then((d) => ({ s, bars: d.bars, demo: d.demo, provenance: d.provenance }), () => ({ s, err: true })))),
    researchBars('SPY', cfg.range),
  ]);
  const r = await runBacktestJob({ type: 'portfolio', list: list.map(({ s, bars, err }) => ({ s, bars, err })), bench: spy.bars, trials: Object.keys(SELECTIONS).length * Object.keys(WEIGHTINGS).length,
    cfg: { select: cfg.select, weighting: cfg.weighting, topK: cfg.topK, rebalance: cfg.rebalance, maxWeight: cfg.maxWeight / 100, maxSector: cfg.maxSector / 100, costBps: cfg.costBps } });
  return { list, spy, r };
}

PANELS.PLAB = async function PLAB(body) {
  const c = { universe: 'sectors', custom: '', select: 'momentum', weighting: 'invvol', topK: 4, rebalance: 21, maxWeight: 35, maxSector: 50, costBps: 5, range: 'MAX', ...(S.plab || {}) };
  const opts = (obj, sel) => Object.entries(obj).map(([k, v]) => `<option value="${k}" ${k === sel ? 'selected' : ''}>${esc(typeof v === 'string' ? v : v.name)}</option>`).join('');
  body.innerHTML = `<div class="bt">
    <form class="stack bt-form" data-plab>
      <p class="muted" style="margin:0">Backtest a basket: which assets to hold, how to weight them and how often to rebalance. Decided at each rebalance close, traded at the next open, with costs. Compared with SPY and the equal-weight basket on the same dates.</p>
      <fieldset class="bt-group"><legend>Universe</legend>
        <label>Preset <select name="universe">${opts(UNIVERSES, c.universe)}<option value="custom" ${c.universe === 'custom' ? 'selected' : ''}>My list…</option></select></label>
        <label>My list <input name="custom" value="${esc(c.custom)}" placeholder="AAPL MSFT XLE …" /></label>
        <label>Period <select name="range"><option value="5Y" ${c.range === '5Y' ? 'selected' : ''}>5 years</option><option value="MAX" ${c.range === 'MAX' ? 'selected' : ''}>Max (up to 10 years)</option></select></label></fieldset>
      <fieldset class="bt-group"><legend>Rules</legend>
        <label>Hold <select name="select">${opts(SELECTIONS, c.select)}</select></label>
        <label>Weighting <select name="weighting">${opts(WEIGHTINGS, c.weighting)}</select></label>
        <label>Top K <input name="topK" type="number" min="1" max="25" value="${c.topK}" /></label>
        <label>Rebalance every (days) <input name="rebalance" type="number" min="5" max="252" value="${c.rebalance}" /></label></fieldset>
      <fieldset class="bt-group"><legend>Constraints and costs</legend>
        <label>Max per asset % <input name="maxWeight" type="number" min="5" max="100" value="${c.maxWeight}" /></label>
        <label>Max per sector % <input name="maxSector" type="number" min="5" max="100" value="${c.maxSector}" /></label>
        <label>Cost per trade (bps) <input name="costBps" type="number" min="0" max="100" value="${c.costBps}" /></label></fieldset>
      <div class="row bt-actions"><button class="primary">Run portfolio backtest</button><span class="muted" data-pmsg></span></div>
    </form>
    <div class="bt-out" data-pout><div class="card muted">Pick a universe and rules, then run. The verdict uses the same evidence rules as Strategy Lab; for a portfolio, robustness means beating SPY in at least 7 of 10 calendar years.</div></div></div>`;
  const form = $('[data-plab]', body);
  form.onsubmit = async (e) => {
    e.preventDefault();
    const fd = new FormData(form);
    const cfg = { universe: fd.get('universe'), custom: String(fd.get('custom') || ''), select: fd.get('select'), weighting: fd.get('weighting'), topK: Number(fd.get('topK')), rebalance: Number(fd.get('rebalance')), maxWeight: Number(fd.get('maxWeight')), maxSector: Number(fd.get('maxSector')), costBps: Number(fd.get('costBps')), range: fd.get('range') };
    S.plab = cfg; save();
    const syms = cfg.universe === 'custom' ? [...new Set(cfg.custom.toUpperCase().split(/[\s,]+/).filter((x) => /^[A-Z][A-Z.\-]{0,9}$/.test(x)))].slice(0, 30) : UNIVERSES[cfg.universe].syms;
    const msg = $('[data-pmsg]', form), out = $('[data-pout]', body);
    if (syms.length < 2) { msg.textContent = 'Give at least 2 tickers.'; return; }
    msg.textContent = `Loading ${syms.length} assets…`;
    out.innerHTML = skeleton('Running the portfolio backtest…', 8);
    try {
      msg.textContent = 'Loading and testing…';
      const { list, spy, r } = await runPortfolio(cfg, syms);
      msg.textContent = '';
      const demo = list.some((x) => x.demo) || spy.demo;
      recordExperiment(portfolioArgs({ cfg, syms, subject: cfg.universe === 'custom' ? syms.join(' ') : UNIVERSES[cfg.universe].name, list, spy, r }));
      render(out, r, { cfg, demo, missing: list.filter((x) => x.err).map((x) => x.s), provenance: spy.provenance });
    } catch (ex) { msg.textContent = ex.message; out.innerHTML = `<div class="card warn">${esc(ex.message)}</div>`; }
  };
};

function render(out, r, ctx) {
  const e = r.evaluation, f = e.full, o = e.oos, st = e.stats, ew = r.ewEvaluation;
  const fromYear = Number(r.dates[r.start].slice(0, 4));
  const warn = [...benchmarkWarnings('SPY', fromYear, ctx.demo), ...(ctx.missing.length ? [`No data for ${ctx.missing.join(', ')}.`] : []), ...(r.dropped.length ? [`Dropped for failing data checks: ${r.dropped.join(', ')}.`] : []),
    'Universe = today\'s members (survivorship bias).'];
  const row = (name, x, oo) => `<tr><td style="text-align:left">${name}</td><td class="${cls(x.total)}">${sg(x.total, 0)}</td><td>${sg(x.cagr)}</td><td>${p1(x.vol, 0)}</td><td>${n2(x.sharpe)}</td><td>${sg(-x.maxDD, 0)}</td><td>${n2(x.ulcer)}</td><td>${x.ir == null ? '—' : n2(x.ir)}</td><td>${x.turn == null ? '—' : `${x.turn.toFixed(1)}×`}</td><td class="${cls(oo)}">${oo == null ? '—' : sg(oo, 0)}</td></tr>`;
  const tot = (v) => v.at(-1) / v[r.start] - 1;
  const cagr = (v) => (1 + tot(v)) ** (252 / (v.length - 1 - r.start)) - 1;
  const oosRet = (v) => v.at(-1) / v[Math.floor(r.start + (v.length - 1 - r.start) * 0.7)] - 1;
  const last = r.rebalances.at(-1);
  out.innerHTML = `<div class="card stack">
    ${chart(r.dates, [{ name: 'Strategy', v: r.curve, color: 'var(--accent)', wd: 2 }, { name: 'SPY', v: r.spy, color: 'var(--text)', wd: 1.4 }, { name: 'Equal-weight basket', v: r.ew, color: 'var(--blue)', wd: 1.2, dash: true }], r.start)}
    <section class="evidence ev-${e.evidence.key}">
      <div class="ev-head"><span class="ev-label ${TONE[e.evidence.key] || ''}">${esc(e.evidence.label)}</span><span class="muted">vs SPY on the unseen data after ${esc(e.splitDate)}</span>${ctx.demo ? '<span class="badge demo">SIMULATED DATA: NOT EVIDENCE</span>' : ''}</div>
      <ul class="ev-why">${e.evidence.why.map((w) => `<li>${esc(w)}</li>`).join('')}</ul>
      <div class="tiles stats">
        <div class="tile"><span>Excess vs SPY / yr</span><b class="${cls(st.excessAnnual)}">${sg(st.excessAnnual)}</b></div>
        <div class="tile"><span>95% interval</span><b>${sg(st.excessCI.lo)} to ${sg(st.excessCI.hi)}</b></div>
        <div class="tile"><span>Newey-West t</span><b>${n2(st.neweyWest.t)}</b></div>
        <div class="tile"><span>Deflated Sharpe (${st.trials} trials)</span><b>${p1(st.dsr, 0)}</b></div>
        <div class="tile"><span>Years beating SPY</span><b>${e.robustShare == null ? '—' : `${Math.round(e.robustShare * e.years.filter((y) => y.complete).length)} of ${e.years.filter((y) => y.complete).length}`}</b></div>
        <div class="tile"><span>Information ratio</span><b>${n2(f.informationRatio)}</b></div>
        <div class="tile"><span>Break-even cost</span><b>${st.breakevenCostBps == null ? '—' : `${st.breakevenCostBps.toFixed(0)} bps/side`}</b></div>
      </div></section>
    <h4 class="sec-h">Compared on the same dates</h4>
    <div class="scan-wrap"><table class="scan"><tr><th style="text-align:left"></th><th>Total</th><th>Per year</th><th>Volatility</th><th>Sharpe</th><th>Worst drop</th><th>Ulcer</th><th>Info ratio</th><th>Turnover</th><th>Last 30%</th></tr>
      ${row('<b>Strategy</b>', { total: tot(r.curve), cagr: cagr(r.curve), vol: f.vol, sharpe: f.sharpe, maxDD: f.maxDD, ulcer: f.ulcer, ir: f.informationRatio, turn: r.turnover }, oosRet(r.curve))}
      ${row('Equal-weight basket', { total: tot(r.ew), cagr: cagr(r.ew), vol: ew.full.vol, sharpe: ew.full.sharpe, maxDD: ew.full.maxDD, ulcer: ew.full.ulcer, ir: ew.full.informationRatio }, oosRet(r.ew))}
      ${row('SPY (S&amp;P 500 proxy)', { total: tot(r.spy), cagr: cagr(r.spy), vol: r.spyReport.vol, sharpe: r.spyReport.sharpe, maxDD: r.spyReport.maxDD, ulcer: r.spyReport.ulcer, ir: null }, oosRet(r.spy))}</table></div>
    <h4 class="sec-h">Calendar years</h4>
    <div class="scan-wrap"><table class="scan"><tr><th style="text-align:left">Year</th>${e.years.map((y) => `<th>${esc(y.year)}${y.complete ? '' : '*'}</th>`).join('')}</tr>
      <tr><td style="text-align:left">Strategy</td>${e.years.map((y) => `<td class="${cls(y.ret)}">${sg(y.ret, 0)}</td>`).join('')}</tr>
      <tr><td style="text-align:left">SPY</td>${e.years.map((y) => `<td class="${cls(y.bench)}">${sg(y.bench, 0)}</td>`).join('')}</tr>
      <tr><td style="text-align:left">Difference</td>${e.years.map((y) => `<td class="${cls(y.ret - y.bench)}">${sg(y.ret - y.bench, 0)}</td>`).join('')}</tr></table></div>
    <p class="muted" style="font-size:12px;margin:0">* partial year. Turnover ${r.turnover.toFixed(1)}× a year; costs paid ${num(r.costPaid, 0)} on a 10,000 start; ${r.rebalanceCount} rebalances. Risk: VaR 95% ${p1(f.var95, 2)}, expected shortfall ${p1(f.es95, 2)}, beta to SPY ${n2(f.beta)}, average exposure ${p1(r.exposure.slice(r.start).reduce((a, b) => a + b, 0) / (r.exposure.length - r.start), 0)}.</p>
    ${last ? `<h4 class="sec-h">Latest allocation (${esc(last.date)})</h4><p style="margin:0;font-size:13px">${esc(last.why)}</p>
      <div class="tiles stats">${Object.entries(last.weights).sort((a, b) => b[1] - a[1]).map(([s, w]) => `<div class="tile"><span class="mono">${esc(s)}</span><b>${p1(w, 0)}</b></div>`).join('')}${(() => { const c = 1 - Object.values(last.weights).reduce((a, b) => a + b, 0); return c > 0.005 ? `<div class="tile"><span>Cash</span><b>${p1(c, 0)}</b></div>` : ''; })()}</div>` : ''}
    <details><summary>Correlation of daily returns, last year</summary>${heat(r.syms, r.corr)}<p class="muted" style="font-size:12px">Correlations rise in crises; past diversification is not a promise.</p></details>
    <ul class="c-warn">${warn.map((w) => `<li>${esc(w)}</li>`).join('')}</ul>
    <p class="muted" style="font-size:12px;margin:0">Benchmarks available as proxies: ${BENCHMARKS.map((b) => `${b.sym} (${esc(b.name)})`).join(', ')}.</p>
  </div>`;
}
