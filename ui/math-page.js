// Mathematics workspace: every equation with variables, a plain-English reading, the implementing function and,
// where possible, an interactive example on real records or real market data (never invented numbers).
import { mountShell } from './shell.js';
import { $, $$, esc, num, pct, records, marketStatus, bars } from './fmt.js';
import { EQUATIONS, GROUPS } from './equations.js';
import { normCdf, normInv } from '../stats.js';
import { kalmanTrend, yangZhangVol, linearTrend } from '../quant31.js';
import { byId as CAT } from './catalog.js';
import { lineSvg } from './render.js';

mountShell('math');
const rec = await records();
const GH = 'https://github.com/rglidden-cmyk/Compass-trading/blob/main/';

$('#toc').innerHTML = GROUPS.map(([g, label]) => `<h3>${esc(label)}</h3>${EQUATIONS.filter((e) => e.group === g).map((e) => `<a href="#${e.id}">${esc(e.title)}</a>`).join('')}`).join('');
$('#eqs').innerHTML = GROUPS.map(([g, label]) => `<h2 class="eyebrow" style="margin-top:24px">${esc(label)}</h2>${EQUATIONS.filter((e) => e.group === g).map((e) => `
  <article class="eqc" id="${e.id}" aria-labelledby="${e.id}-t">
    <header><h3 id="${e.id}-t">${esc(e.title)}</h3><span class="ref">${esc(e.cite)}</span></header>
    <div class="eq-body">
      <div class="eq-formula">${e.mathml}</div>
      <div class="eq-side"><p style="margin:0;font-size:.875rem;color:var(--text2)">${esc(e.plain)}</p>
        <dl>${e.vars.map(([k, v]) => `<dt>${esc(k).replace(/_([A-Za-z0-9,]+)/g, '<sub>$1</sub>')}</dt><dd>${esc(v)}</dd>`).join('')}</dl>
        <p class="impl">Implementation: ${e.impl.split('; ').map((x) => { const f = x.split(' · ')[0]; return `<a href="${GH}${esc(f)}" target="_blank" rel="noopener">${esc(x)}</a>`; }).join('; ')}</p></div>
    </div>
    ${e.lab ? `<div class="lab" data-lab="${e.lab}"></div>` : ''}
  </article>`).join('')}`).join('');

// Highlight the current section in the table of contents.
if ('IntersectionObserver' in window) {
  const io = new IntersectionObserver((es) => es.forEach((x) => { if (x.isIntersecting) $$('#toc a').forEach((a) => a.classList.toggle('on', a.getAttribute('href') === `#${x.target.id}`)); }), { rootMargin: '-30% 0px -60% 0px' });
  $$('.eqc').forEach((e) => io.observe(e));
}

// ---------- labs ----------
const G = 0.5772156649;
const expMax = (N) => (N <= 1 ? 0 : (1 - G) * normInv(1 - 1 / N) + G * normInv(1 - 1 / (N * Math.E)));
const yearsOf = (span) => { const [a, b] = (span || '').split(' → '); return (Date.parse(b) - Date.parse(a)) / (365.25 * 864e5); };
const unavailable = (what) => `<div class="unavail" style="padding:20px"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M3 12h4l3-8 4 16 3-8h4"/></svg><strong>Needs market data</strong><p>${what} This server has no market-data keys, so the example is not shown rather than run on invented prices. Add free Alpaca keys to <code>.env</code> (see SETUP.md) and restart.</p></div>`;

function ratiosLab(el) {
  const cc = rec.crosscheck, bc = rec.backcast;
  if (!cc && !bc) { el.innerHTML = '<p class="muted">Research records unavailable.</p>'; return; }
  const rows = [];
  if (bc) for (const [k, m] of Object.entries(bc.results)) rows.push({ set: 'Backcast', name: k === 'portfolio' ? 'Champion' : k, ...m });
  if (cc) { for (const [k, m] of Object.entries(cc.results)) rows.push({ set: 'Cross-market', name: CAT[k]?.name || k, ...m }); rows.push({ set: 'Cross-market', name: 'Equal weight', ...cc.equalWeight }); }
  rows.forEach((r) => { r.calmar = r.cagr / r.maxDD; });
  rows.sort((a, b) => b.calmar - a.calmar);
  el.innerHTML = `<p class="small-note" style="margin:0 0 8px"><b style="color:var(--text)">On real records:</b> Sharpe and Calmar for every published result. Ranking by Calmar instead of Sharpe changes the order: the measures reward different things.</p>
    <div class="tablewrap" style="max-height:300px"><table class="cardtable"><thead><tr><th scope="col">Test</th><th scope="col">Version</th><th class="n" scope="col">Sharpe</th><th class="n" scope="col">CAGR</th><th class="n" scope="col">Max drawdown</th><th class="n" scope="col">Calmar</th></tr></thead><tbody>
    ${rows.map((r) => `<tr${r.name === 'Champion' ? ' class="me"' : ''}><td class="muted">${esc(r.set)}</td><td>${esc(r.name)}</td><td class="n">${num(r.sharpe)}</td><td class="n">${pct(r.cagr)}</td><td class="n">−${pct(r.maxDD)}</td><td class="n"><b>${num(r.calmar)}</b></td></tr>`).join('')}</tbody></table></div>`;
}

function luckLab(el) {
  const cc = rec.crosscheck;
  const ccS = cc ? Object.values(cc.results).map((m) => m.sharpe) : [];
  const ccV = ccS.length > 1 ? ccS.reduce((a, b) => a + (b - ccS.reduce((x, y) => x + y, 0) / ccS.length) ** 2, 0) / (ccS.length - 1) : 0.01;
  const presets = [
    cc && { id: 'cc', label: `Champion, cross-market (real)`, sr: cc.results.champion.sharpe, y: yearsOf(cc.span), n: cc.tries, v: ccV },
    rec.backcast && { id: 'bc', label: 'Champion, backcast (real)', sr: rec.backcast.results.portfolio.sharpe, y: yearsOf(rec.backcast.span), n: 5, v: ccV },
    rec.portfolio && { id: 'ho', label: 'Champion, holdout (real; ~2.3 yrs)', sr: rec.portfolio.holdout.portfolio.sharpe, y: 2.3, n: 5, v: ccV },
    { id: 'demo', label: 'A typical retail backtest (example)', sr: 1.5, y: 3, n: 50, v: 0.25 },
  ].filter(Boolean);
  el.innerHTML = `<div class="ctl">
      <label class="field">Preset <select id="lp">${presets.map((p) => `<option value="${p.id}">${esc(p.label)}</option>`).join('')}</select></label>
      <label class="field">Annual Sharpe <input id="lsr" type="number" step="0.01" style="width:90px"></label>
      <label class="field">Years <input id="ly" type="number" step="0.1" min="0.1" style="width:80px"></label>
      <label class="field">Versions tried N <input id="ln" type="number" step="1" min="1" style="width:80px"></label>
      <label class="field">Var. of tries' Sharpe V <input id="lv" type="number" step="0.001" min="0" style="width:100px"></label>
      <label class="field">Skew γ₃ <input id="ls" type="number" step="0.1" value="0" style="width:70px"></label>
      <label class="field">Kurtosis γ₄ <input id="lk" type="number" step="0.1" value="3" style="width:70px"></label>
    </div>
    <div class="out" id="lout" aria-live="polite"></div>
    <p class="small-note" style="margin:8px 0 0">Daily returns assumed (T = 252 × years). The records do not store skew and kurtosis, so they default to a normal distribution (0 and 3); negative skew and fat tails lower every number. For the cross-market preset, V is the real variance of the 17 versions' Sharpe ratios (${num(ccV, 4)}).</p>`;
  const set = (p) => { $('#lsr', el).value = p.sr.toFixed(2); $('#ly', el).value = p.y.toFixed(1); $('#ln', el).value = p.n; $('#lv', el).value = p.v.toFixed(4); calc(); };
  const calc = () => {
    const SRa = Number($('#lsr', el).value), Y = Math.max(0.1, Number($('#ly', el).value)), N = Math.max(1, Math.round(Number($('#ln', el).value))), V = Math.max(0, Number($('#lv', el).value));
    const g3 = Number($('#ls', el).value), g4 = Number($('#lk', el).value);
    const T = Y * 252, sr = SRa / Math.sqrt(252), den = Math.sqrt(Math.max(1e-9, 1 - g3 * sr + ((g4 - 1) / 4) * sr * sr));
    const psr0 = normCdf((sr * Math.sqrt(T - 1)) / den);
    const srStarA = Math.sqrt(V) * expMax(N), srStar = srStarA / Math.sqrt(252);
    const dsr = normCdf(((sr - srStar) * Math.sqrt(T - 1)) / den);
    const t = SRa * Math.sqrt(Y), p = 2 * (1 - normCdf(t)), pN = Math.min(1, N * p);
    const cut = pN >= 1 ? 0 : Math.min(SRa, Math.max(0, normInv(1 - pN / 2)) / Math.sqrt(Y));
    const minTRL = sr > 0 ? (1 + (1 - g3 * sr + ((g4 - 1) / 4) * sr * sr) * (normInv(0.95) / sr) ** 2) / 252 : Infinity;
    const minBTL = SRa > 0 ? (expMax(N) / SRa) ** 2 : Infinity;
    const yrs = (x) => (Number.isFinite(x) ? `${num(x, 1)} yrs` : 'never');
    $('#lout', el).innerHTML = [['PSR vs 0', pct(psr0, 1)], [`Luck hurdle SR*ₙ (annual)`, num(srStarA)], ['Deflated Sharpe', pct(dsr, 1)], [`Haircut Sharpe (N = ${N})`, num(cut)], ['Min. track record', yrs(minTRL)], ['Min. backtest length', yrs(minBTL)]]
      .map(([l, v]) => `<div><b>${v}</b><span>${l}</span></div>`).join('');
  };
  $('#lp', el).addEventListener('change', (e) => set(presets.find((p) => p.id === e.target.value)));
  el.addEventListener('input', (e) => { if (e.target.tagName === 'INPUT') calc(); });
  set(presets[0]);
}

function bootstrapLab(el) {
  el.innerHTML = `<div class="ctl"><label class="field">Annual Sharpe <input id="bsr" type="number" step="0.05" value="${num(rec.crosscheck?.results?.champion?.sharpe ?? 0.5)}" style="width:90px"></label><label class="field">Years <input id="by" type="number" step="0.5" min="0.5" value="${num(yearsOf(rec.crosscheck?.span) || 10, 1)}" style="width:80px"></label></div><div class="out" id="bout"></div>
    <p class="small-note" style="margin:8px 0 0">Analytic 95% interval for a Sharpe ratio under i.i.d. normal returns (Lo 2002), which the block bootstrap generalises to streaky, fat-tailed returns. Defaults: the champion's real cross-market Sharpe and span.</p>`;
  const calc = () => { const SRa = Number($('#bsr', el).value), Y = Math.max(0.5, Number($('#by', el).value)); const se = Math.sqrt((1 + (SRa * SRa) / 504) / Y); $('#bout', el).innerHTML = [['Standard error', num(se)], ['95% interval', `${num(SRa - 1.96 * se)} to ${num(SRa + 1.96 * se)}`], ['Years for ±0.2', `${num((1.96 / 0.2) ** 2 * (1 + SRa * SRa / 504), 0)} yrs`]].map(([l, v]) => `<div><b>${v}</b><span>${l}</span></div>`).join(''); };
  el.addEventListener('input', calc); calc();
}

async function marketLab(el, kind) {
  const ms = await marketStatus();
  if (!ms.connected) { el.innerHTML = unavailable(kind === 'es' ? 'This example measures VaR and expected shortfall on SPY\'s real daily returns.' : kind === 'kalman' ? 'This example runs the Kalman, linear-trend and Yang–Zhang estimators on SPY\'s real prices.' : 'This example decomposes the champion\'s current book into risk contributions using real covariances.'); return; }
  el.innerHTML = '<div class="skel" style="height:160px"></div>';
  if (kind === 'risk') return riskLab(el);
  const d = await bars('SPY', '5Y', 'all');
  if (!d?.bars?.length || d.demo) { el.innerHTML = unavailable('The data provider returned no bars.'); return; }
  const B = d.bars, c = B.map((b) => b.c), r = c.slice(1).map((x, i) => x / c[i] - 1);
  const asOf = String(B.at(-1).t).slice(0, 10);
  if (kind === 'es') {
    el.innerHTML = `<div class="ctl"><label class="field">Confidence α <input id="ea" type="range" min="90" max="99.5" step="0.5" value="97.5" style="width:220px"></label><output id="eav" class="num">97.5%</output></div><div class="out" id="eout"></div><div id="ehist"></div><p class="small-note">SPY daily returns, ${esc(String(B[0].t).slice(0, 10))} to ${esc(asOf)}, ${r.length} days (${esc(d.provenance?.provider || 'provider')}).</p>`;
    const calc = () => {
      const a = Number($('#ea', el).value) / 100; $('#eav', el).textContent = `${(a * 100).toFixed(1)}%`;
      const s = r.slice().sort((x, y) => x - y), k = Math.max(1, Math.floor((1 - a) * s.length)), varA = -s[k - 1], es = -s.slice(0, k).reduce((x, y) => x + y, 0) / k;
      const sd = Math.sqrt(r.reduce((x, y) => x + y * y, 0) / r.length), zN = normInv(a), esN = (sd * Math.exp(-zN * zN / 2)) / (Math.sqrt(2 * Math.PI) * (1 - a));
      $('#eout', el).innerHTML = [['VaR (1 day)', pct(varA, 2)], ['Expected shortfall', pct(es, 2)], ['ES if returns were normal', pct(esN, 2)], ['Fat-tail ratio', num(es / esN)]].map(([l, v]) => `<div><b>${v}</b><span>${l}</span></div>`).join('');
      const bins = 60, lo = s[0], hi = s.at(-1), h = new Array(bins).fill(0); for (const x of r) h[Math.min(bins - 1, Math.floor(((x - lo) / (hi - lo)) * bins))]++;
      const mx = Math.max(...h), W = 600, H = 110;
      $('#ehist', el).innerHTML = `<svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;margin-top:8px" role="img" aria-label="Histogram of daily returns with the VaR threshold">${h.map((n, i) => { const x0 = lo + (i / bins) * (hi - lo); return `<rect x="${(i / bins) * W}" y="${H - (n / mx) * (H - 6)}" width="${W / bins - 1}" height="${(n / mx) * (H - 6)}" fill="${x0 < -varA ? 'var(--neg)' : 'var(--line2)'}"/>`; }).join('')}<line x1="${((-varA - lo) / (hi - lo)) * W}" x2="${((-varA - lo) / (hi - lo)) * W}" y1="0" y2="${H}" stroke="var(--warn)" stroke-dasharray="3 3"/></svg>`;
    };
    el.addEventListener('input', calc); calc();
  } else {
    const k = kalmanTrend(c), lt = linearTrend(c), yz = yangZhangVol(B, 60);
    const tail = (a) => a.slice(-504);
    el.innerHTML = `<div class="grid g3">
      <div><h4>SPY close</h4>${lineSvg([{ values: tail(c) }], { h: 120, ariaLabel: 'SPY close' })}</div>
      <div><h4>Kalman forecast ŝ/√r and linear-trend t-stat</h4>${lineSvg([{ values: tail(k), color: 'var(--blue)' }, { values: tail(lt).map((x) => (x == null ? null : x / 4)), color: 'var(--cyan)', dash: true }], { h: 120, zero: 0, ariaLabel: 'Trend signals' })}<div class="legend"><span><i style="background:var(--blue)"></i>Kalman</span><span><i style="background:var(--cyan)"></i>Linear t / 4</span></div></div>
      <div><h4>Yang–Zhang volatility (60d)</h4>${lineSvg([{ values: tail(yz), color: 'var(--warn)' }], { h: 120, fmtY: (v) => pct(v, 0), ariaLabel: 'Yang-Zhang volatility' })}</div></div>
      <p class="small-note">Last two years to ${esc(asOf)}, computed in your browser by the same functions the strategies use (<code>quant31.js</code>). Each value uses only data up to that day.</p>`;
  }
}

async function riskLab(el) {
  const w = rec.paper?.entries?.at(-1)?.books?.champion?.weights;
  if (!w) { el.innerHTML = '<p class="muted">No champion weights in the published record.</p>'; return; }
  const ids = Object.keys(w).filter((k) => w[k] !== 0);
  const data = await Promise.all(ids.map((s) => bars(s, '1Y', 'all')));
  if (data.some((d) => !d?.bars?.length || d.demo)) { el.innerHTML = unavailable('Some held assets returned no data.'); return; }
  const rets = data.map((d) => { const m = new Map(); d.bars.forEach((b, i) => { if (i) m.set(String(b.t).slice(0, 10), b.c / d.bars[i - 1].c - 1); }); return m; });
  const days = [...rets[0].keys()].filter((k) => rets.every((m) => m.has(k)));
  const X = rets.map((m) => days.map((d) => m.get(d))), mu = X.map((x) => x.reduce((a, b) => a + b, 0) / x.length);
  const S = X.map((xi, i) => X.map((xj, j) => xi.reduce((a, v, t) => a + (v - mu[i]) * (xj[t] - mu[j]), 0) / (days.length - 1) * 252));
  const wv = ids.map((k) => w[k]), Sw = S.map((row) => row.reduce((a, v, j) => a + v * wv[j], 0)), varP = wv.reduce((a, v, i) => a + v * Sw[i], 0), sp = Math.sqrt(varP);
  const rc = wv.map((v, i) => (v * Sw[i]) / sp).map((x, i) => ({ id: ids[i], w: wv[i], rc: x, share: x / sp })).sort((a, b) => b.share - a.share);
  el.innerHTML = `<div class="out"><div><b>${pct(sp, 1)}</b><span>Ex-ante volatility of the current book</span></div><div><b>${pct(1 - wv.reduce((a, b) => a + b, 0), 0)}</b><span>Cash (uninvested)</span></div><div><b>${days.length}</b><span>Days in the covariance</span></div></div>
    <div class="tablewrap" style="margin-top:8px;max-height:260px"><table class="cardtable"><thead><tr><th scope="col">Asset</th><th class="n" scope="col">Weight</th><th class="n" scope="col">Risk contribution</th><th class="n" scope="col">Share of risk</th><th scope="col"></th></tr></thead><tbody>${rc.map((x) => `<tr><td>${esc(x.id)}</td><td class="n">${pct(x.w, 1)}</td><td class="n">${pct(x.rc, 2)}</td><td class="n">${pct(x.share, 1)}</td><td style="width:30%"><div class="bar"><i style="width:${Math.max(0, x.share * 100).toFixed(1)}%"></i></div></td></tr>`).join('')}</tbody></table></div>
    <p class="small-note">Weights from the paper record (${esc(rec.paper.entries.at(-1).date)}); covariance from the last year of daily returns. Risk contributions sum to the portfolio volatility.</p>`;
}

for (const el of $$('[data-lab]')) {
  const k = el.dataset.lab;
  if (k.startsWith('ref:')) { const host = $(`[data-lab="${k.slice(4)}"]`)?.closest('.eqc'); el.innerHTML = `<p class="small-note" style="margin:0">Interactive example: <a href="#${host?.id}">${esc(host?.querySelector('h3')?.textContent || 'above')}</a> computes this on real records.</p>`; continue; }
  if (k === 'records-ratios') ratiosLab(el);
  else if (k === 'luck') luckLab(el);
  else if (k === 'bootstrap') bootstrapLab(el);
  else if (k === 'es') marketLab(el, 'es');
  else if (k === 'kalman') marketLab(el, 'kalman');
  else if (k === 'risk-contrib') marketLab(el, 'risk');
}
if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
window.__pageReady = true;
