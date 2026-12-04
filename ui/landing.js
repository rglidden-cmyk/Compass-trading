// Landing page: the interactive luck correction, live facts from the research records, real results, a math preview
// and the strategy laboratory.
import { mountShell, reveal } from './shell.js';
import { $, esc, num, pct, records, cssVar, reduced } from './fmt.js';
import { normCdf, normInv, haircutSharpe } from '../stats.js';
import { perfTable, hbars, labTable } from './render.js';
import { byId as EQ } from './equations.js';
import { byId as CAT } from './catalog.js';

mountShell('');

// ---------- the luck correction ----------
const G = 0.5772156649;
const nFrom = (v) => Math.max(1, Math.round(10 ** ((Number(v) * 3) / 100)));
/** Expected maximum of N standard normals (Bailey & López de Prado 2014). */
const expMax = (N) => (N <= 1 ? 0 : (1 - G) * normInv(1 - 1 / N) + G * normInv(1 - 1 / (N * Math.E)));
const phi = (x) => Math.exp(-x * x / 2) / Math.sqrt(2 * Math.PI);

function drawDeflator() {
  const cv = $('#deflate'); if (!cv) return;
  const N = nFrom($('#nTries').value), sr = Number($('#srRep').value) / 100, Y = Number($('#yrs').value);
  const se = 1 / Math.sqrt(Y); // standard error of an annual Sharpe estimate under no edge (normal approximation)
  const luck = se * expMax(N), cut = haircutSharpe(sr, Y, N).sharpe;
  $('#nOut').textContent = N; $('#srOut').textContent = sr.toFixed(2); $('#yOut').textContent = Y; $('#capN').textContent = N;
  $('#rRep').textContent = sr.toFixed(2); $('#rLuck').textContent = luck.toFixed(2); $('#rCut').textContent = cut.toFixed(2);
  $('#rCut').className = `num ${cut < sr * 0.5 ? 'neg' : ''}`;

  const dpr = Math.min(2, window.devicePixelRatio || 1), w = cv.clientWidth || 520, h = cv.clientHeight || 250;
  if (cv.width !== Math.round(w * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
  const c = cv.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, w, h);
  const blue = cssVar('--blue', '#4D8DFF'), muted = cssVar('--muted', '#95A0B1'), grid = cssVar('--grid', '#1A2029'), text = cssVar('--text', '#F1F4F8'), neg = cssVar('--neg', '#F06464'), pos = cssVar('--pos', '#20C997');
  const lo = -2.2, hi = 2.6, L = 8, R = w - 8, T = 22, B = h - 22;
  const X = (v) => L + ((v - lo) / (hi - lo)) * (R - L);
  // densities (in Sharpe units)
  const one = (s) => phi(s / se) / se;
  const best = (s) => (N * phi(s / se) * normCdf(s / se) ** (N - 1)) / se;
  let peak = 0; for (let s = lo; s <= hi; s += 0.01) peak = Math.max(peak, one(s), best(s));
  const Yp = (d) => B - (d / peak) * (B - T - 8);
  c.strokeStyle = grid; c.lineWidth = 1; c.font = '10px "IBM Plex Mono", monospace'; c.fillStyle = muted; c.textAlign = 'center';
  for (let s = -2; s <= 2.5; s += 0.5) { c.beginPath(); c.moveTo(X(s), T); c.lineTo(X(s), B); c.stroke(); c.fillText(s.toFixed(1), X(s), h - 6); }
  c.beginPath(); c.moveTo(L, B); c.lineTo(R, B); c.stroke();
  const curve = (f, stroke, fill) => {
    c.beginPath(); c.moveTo(X(lo), B);
    for (let s = lo; s <= hi; s += 0.01) c.lineTo(X(s), Yp(f(s)));
    c.lineTo(X(hi), B); c.closePath(); c.fillStyle = fill; c.fill();
    c.beginPath(); for (let s = lo; s <= hi; s += 0.01) c[s === lo ? 'moveTo' : 'lineTo'](X(s), Yp(f(s))); c.strokeStyle = stroke; c.lineWidth = 1.6; c.stroke();
  };
  curve(one, muted, 'rgba(149,160,177,.10)');
  if (N > 1) curve(best, blue, 'rgba(77,141,255,.16)');
  const mark = (v, color, label, row) => {
    const x = Math.max(L, Math.min(R, X(v)));
    c.strokeStyle = color; c.setLineDash([4, 3]); c.lineWidth = 1.4; c.beginPath(); c.moveTo(x, T); c.lineTo(x, B); c.stroke(); c.setLineDash([]);
    c.font = '600 11px "Plus Jakarta Sans", sans-serif'; const tw = c.measureText(label).width, right = x > w * 0.62;
    const tx = right ? x - 6 - tw : x + 6, ty = T + 4 + row * 17;
    c.fillStyle = 'rgba(14,17,23,.92)'; c.fillRect(tx - 3, ty - 11, tw + 6, 15);
    c.fillStyle = color; c.textAlign = 'left'; c.fillText(label, tx, ty);
  };
  if (N > 1) mark(luck, blue, `luck ${luck.toFixed(2)}`, 2);
  mark(cut, cut < sr * 0.5 ? neg : pos, `after ${cut.toFixed(2)}`, 1);
  mark(sr, text, `reported ${sr.toFixed(2)}`, 0);
  c.fillStyle = muted; c.textAlign = 'right'; c.font = '10px "IBM Plex Mono", monospace'; c.fillText('annual Sharpe', R, T - 8);
}
for (const id of ['nTries', 'srRep', 'yrs']) $(`#${id}`).addEventListener('input', drawDeflator);
window.addEventListener('resize', drawDeflator);
drawDeflator();

// ---------- facts, results, previews ----------
const rec = await records();
const facts = [
  [rec.portfolio || rec.backcast || rec.crosscheck ? String([rec.portfolio, rec.backcast, rec.crosscheck].filter(Boolean).length) : '—', 'holdout · backcast · cross-market'],
  [rec.crosscheck ? String(rec.crosscheck.tries) : '—', 'in the cross-market check'],
  [rec.zoo ? `${rec.zoo.passed} of ${rec.zoo.tries}` : '—', 'famous rules after the correction'],
  [rec.paper?.started || '—', `${Object.keys(rec.paper?.books || {}).length || '—'} books, hash-chained`],
];
const fEl = $('#facts');
fEl.innerHTML = [['One-shot tests on real data'], ['Versions counted in the luck correction'], ['Textbook strategies that pass'], ['Forward paper record since']]
  .map(([l], i) => `<div class="metric"><div class="m-l">${l}</div><div class="m-v">${esc(facts[i][0])}</div><div class="m-s">${esc(facts[i][1])}</div></div>`).join('');

const res = $('#results'); const cards = [];
if (rec.backcast) {
  const b = rec.backcast.results;
  cards.push(`<div class="card"><div class="card-h"><h3>Backcast, ${esc(rec.backcast.span.slice(0, 4))}–${esc(rec.backcast.span.slice(-10, -6))}</h3><div class="tools"><span class="era hist">Historical</span></div></div>
    <div class="card-b flush">${perfTable([['Compass champion', b.portfolio, true], ['60/40', b['60/40']], ['Equal weight', b['equal weight']], ['SPY', b.SPY]], { first: 'Through 2000–02 and 2008' })}</div>
    <div class="verdict-line"><b>Strength:</b> worst drawdown ${pct(b.portfolio.maxDD)} against ${pct(b['60/40'].maxDD)} for 60/40 and ${pct(b.SPY.maxDD)} for SPY. <b>Weakness:</b> Sharpe ${num(b.portfolio.sharpe)} vs ${num(b['60/40'].sharpe)} for 60/40, a difference that could be luck, with lower returns.</div></div>`);
}
if (rec.crosscheck) {
  const cc = rec.crosscheck, items = Object.entries(cc.results).sort((a, b) => b[1].sharpe - a[1].sharpe).map(([id, m]) => ({ id, label: CAT[id]?.name || id, value: m.sharpe, tone: id === 'champion' ? 'hl' : '' }));
  cards.push(`<div class="card"><div class="card-h"><h3>Cross-market check: ${cc.tries} versions, ${cc.funds} never-used funds</h3><div class="tools"><span class="era hist">Historical</span></div></div>
    <div class="card-b">${hbars(items, { refLine: { value: cc.equalWeight.sharpe, label: `Equal weight ${num(cc.equalWeight.sharpe)}` }, ariaLabel: 'Sharpe ratio of each version on the cross-market universe' })}
    <div class="legend" style="margin-top:10px"><span><i style="background:var(--blue)"></i>Champion</span><span><i style="background:var(--line2)"></i>Challengers</span><span><i style="border-left:2px dashed var(--muted);width:0;height:10px;border-radius:0"></i>Equal weight ${num(cc.equalWeight.sharpe)}</span></div></div>
    <div class="verdict-line"><b>Reading:</b> champion ${num(cc.results.champion.sharpe)} vs equal weight ${num(cc.equalWeight.sharpe)}, with a worst drawdown of ${pct(cc.results.champion.maxDD)} against ${pct(cc.equalWeight.maxDD)}. After correcting for ${cc.tries} tries, no version is proven.</div></div>`);
}
res.innerHTML = cards.join('') || '<div class="card"><div class="unavail"><strong>Research records unavailable</strong><p>The published records could not be loaded.</p></div></div>';

$('#mathPreview').innerHTML = ['dsr', 'haircut', 'pbo'].map((id) => { const e = EQ[id]; return `<article class="eqc"><header><h3>${esc(e.title)}</h3><span class="ref">${esc(e.cite)}</span></header><div class="eq-formula">${e.mathml}<p class="muted" style="font-size:.8125rem;margin:0">${esc(e.plain)}</p></div></article>`; }).join('');
$('#labPreview').innerHTML = labTable(rec);
reveal();
if (!reduced()) document.documentElement.dataset.ready = '1';
window.__landingReady = true;
