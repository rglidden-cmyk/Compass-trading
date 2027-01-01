// Compass Verify page: check one strategy, screen many, track forward, and the outcome-cloud hero.
// Everything runs in the browser (a module worker when available). Files never leave the page unless the user asks
// for a signed badge, which sends the same returns to this site's own /api/verify (nothing is stored there).
import { fromCode } from './code.js';
import { bare, bareSheet, EVERY, monthTable, oneTable, tidyFile, undated, withNotes } from './bare.js';
import { race, raceSays } from './race.js';
import { sampleCsv, sampleBatch } from './verify-samples.js';
import { register, sameStrategy, append, band, checkChain, mergeRecord, readRecord, tradesToLive, wrongPace } from '../track.js';
import { publicSummary, screen, luckyPasses, DEFAULT_THRESHOLDS } from '../verify.js';
import { certify, canSign } from './certify.js';
import { isTradeLog, parseReturnsCsv, periodicity, shortfall, tradesToReturnsCsv } from '../validate.js';
import { leanResult } from '../lean.js';
import { asPercents, fromTables, tidy, tidyColumns, tidyMany, withoutRepeats } from './tidy.js';
import { htmlRows, unpack, workbookSheets } from './report-file.js';
import { mountPlain } from './plain.js';
import { mountFan } from './fan.js';
import { mountChecks } from './try-checks.js';
import { bestSize } from '../stats.js';
import { scrub, touchFirst, reduced, longDay, luckPct, plainDays, plainProblem } from './fmt.js';
import { concentrationHtml, drawdownHtml, triesHtml, unitOf } from './robust.js';
import { tradesHtml, spendRoom } from './trades-view.js';
import { batchCsv, markdown, shareText, bpsText } from './summary.js';
import { roll, riseIn, positions, glide, EASE_OUT } from './motion.js';

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const pct = (x, d = 1) => (Number.isFinite(x) ? `${(x * 100).toFixed(d)}%` : '—');
const num = (x, d = 2) => (Number.isFinite(x) ? x.toFixed(d) : '—');
const today = () => new Date().toISOString().slice(0, 10);

function toast(msg) {
  const t = $('#vtoast'); t.textContent = msg; t.hidden = false;
  clearTimeout(toast.t); toast.t = setTimeout(() => { t.hidden = true; }, Math.max(2600, 1200 + 55 * msg.length)); // long enough to read
}
function download(name, text, type = 'text/plain') {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

// ---------- worker client ----------
let worker = null, seq = 0;
const waiting = new Map();
function getWorker() {
  if (worker !== null) return worker;
  try {
    worker = new Worker(new URL('../verify.worker.js', import.meta.url), { type: 'module' });
    worker.onmessage = (e) => { const w = waiting.get(e.data.id); if (!w) return; waiting.delete(e.data.id); e.data.ok ? w.resolve(e.data.out) : w.reject(new Error(e.data.error)); };
    worker.onerror = () => { for (const w of waiting.values()) w.reject(new Error('Worker failed')); waiting.clear(); worker = false; };
  } catch { worker = false; }
  return worker;
}
async function run(job) {
  const w = getWorker();
  if (w) return new Promise((resolve, reject) => { const id = ++seq; waiting.set(id, { resolve, reject }); w.postMessage({ id, job }); });
  const v = await import('../verify.js');
  if (job.type === 'file') return v.checkFile(job.input, job.meta);
  if (job.type === 'batch') return v.verifyBatch(job.items, job.thresholds);
  const c = await import('../cloud.js'); return c.outcomeCloud(job.r, job.bench, job.opts);
}

// ---------- outcome cloud (3D projection on a 2D canvas; no libraries) ----------
const cloud = { data: null, angle: 0.6, raf: 0, last: 0, visible: true, drag: null };
function drawCloud() {
  const cv = $('#cloud'); if (!cv || !cloud.data?.points?.length) return;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = cv.clientWidth || 560, h = cv.clientHeight || 420;
  if (cv.width !== Math.round(w * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
  const ctx = cv.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, w, h);
  const css = getComputedStyle(document.documentElement);
  const good = css.getPropertyValue('--good').trim() || '#3ccf8e', bad = css.getPropertyValue('--bad').trim() || '#ff6b6b';
  const accent = css.getPropertyValue('--accent').trim() || '#ffad33', muted = css.getPropertyValue('--muted').trim() || '#9aa3b2';
  const { points, actual, axes } = cloud.data;
  const norm = (v, [lo, hi]) => (hi > lo ? ((v - lo) / (hi - lo)) * 2 - 1 : 0);
  const ca = Math.cos(cloud.angle), sa = Math.sin(cloud.angle), tilt = 0.42, ct = Math.cos(tilt), st = Math.sin(tilt);
  const proj = (p) => {
    const x = norm(p.vol, axes.vol), y = norm(p.ret, axes.ret), z = norm(p.dd, axes.dd);
    const xr = x * ca - z * sa, zr = x * sa + z * ca;
    const yr = y * ct - zr * st, zz = y * st + zr * ct;
    const s = 1 / (2.6 - zz * 0.6), k = Math.min(w, h) * 0.78;
    return { X: w / 2 + xr * k * s, Y: h / 2 - yr * k * s, depth: zz, s };
  };
  // Axes
  ctx.strokeStyle = muted; ctx.globalAlpha = 0.35; ctx.lineWidth = 1;
  for (const [a, b] of [[{ vol: axes.vol[0], ret: axes.ret[0], dd: axes.dd[0] }, { vol: axes.vol[1], ret: axes.ret[0], dd: axes.dd[0] }],
    [{ vol: axes.vol[0], ret: axes.ret[0], dd: axes.dd[0] }, { vol: axes.vol[0], ret: axes.ret[1], dd: axes.dd[0] }],
    [{ vol: axes.vol[0], ret: axes.ret[0], dd: axes.dd[0] }, { vol: axes.vol[0], ret: axes.ret[0], dd: axes.dd[1] }]]) {
    const A = proj(a), B = proj(b); ctx.beginPath(); ctx.moveTo(A.X, A.Y); ctx.lineTo(B.X, B.Y); ctx.stroke();
  }
  // Points, back to front
  const P = points.map((p) => ({ p, ...proj(p) })).sort((a, b) => a.depth - b.depth);
  for (const q of P) {
    ctx.globalAlpha = 0.25 + 0.5 * (q.depth + 1) / 2;
    ctx.fillStyle = q.p.beats ? good : bad;
    ctx.beginPath(); ctx.arc(q.X, q.Y, 1.6 + 2.2 * q.s, 0, Math.PI * 2); ctx.fill();
  }
  const A = proj(actual);
  ctx.globalAlpha = 1; ctx.fillStyle = accent; ctx.strokeStyle = accent;
  ctx.beginPath(); ctx.arc(A.X, A.Y, 6, 0, Math.PI * 2); ctx.fill();
  ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(A.X, A.Y, 11, 0, Math.PI * 2); ctx.stroke();
  ctx.font = '600 12px "Geist", sans-serif';
  // Labels go on top of the dots, each with a halo in the card colour so it stays readable wherever the cloud turns.
  const surface = css.getPropertyValue('--surface').trim() || '#0c0d10';
  const halo = (t, x, y) => { ctx.save(); ctx.globalAlpha = 0.92; ctx.lineJoin = 'round'; ctx.lineWidth = 4; ctx.strokeStyle = surface; ctx.strokeText(t, x, y); ctx.restore(); ctx.fillText(t, x, y); };
  halo('the backtest', A.X + 14, A.Y + 4);
  ctx.globalAlpha = 0.85; ctx.fillStyle = muted; ctx.font = '11px "Geist", sans-serif';
  const L = (p, t) => { const Q = proj(p); const tw = ctx.measureText(t).width; halo(t, Math.max(4, Math.min(w - tw - 4, Q.X + 4)), Math.max(12, Q.Y - 4)); };
  L({ vol: axes.vol[1], ret: axes.ret[0], dd: axes.dd[0] }, 'volatility'); L({ vol: axes.vol[0], ret: axes.ret[1], dd: axes.dd[0] }, 'annual return'); L({ vol: axes.vol[0], ret: axes.ret[0], dd: axes.dd[1] }, 'max drawdown');
  ctx.globalAlpha = 1; ctx.fillStyle = muted; ctx.font = '11px "Geist", sans-serif';
  halo(`${Math.round(cloud.data.share * 100)}% of resampled histories beat the benchmark`, 12, h - 12);
}
// The cloud turns 0.0035 radians per 60 Hz frame, scaled by the time since the last frame: one speed on any screen.
function loop(now) {
  cancelAnimationFrame(cloud.raf);
  if (!cloud.visible || document.hidden || reduced()) { cloud.last = 0; drawCloud(); return; }
  const k = cloud.last && now ? Math.min(4, (now - cloud.last) / (1000 / 60)) : 1; cloud.last = now || 0;
  if (!cloud.drag) cloud.angle += 0.0035 * k;
  drawCloud();
  cloud.raf = requestAnimationFrame(loop);
}
async function buildCloud(r, bench) {
  try { cloud.data = await run({ type: 'cloud', r, bench, opts: { count: 600 } }); loop(); } catch { /* the caption explains the idea without the picture */ }
}
function wireCloud() {
  const cv = $('#cloud'); if (!cv) return;
  if ('IntersectionObserver' in window) new IntersectionObserver(([e]) => { cloud.visible = e.isIntersecting; loop(); }).observe(cv);
  document.addEventListener('visibilitychange', loop);
  cv.tabIndex = 0;
  cv.addEventListener('keydown', (e) => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { cloud.angle += e.key === 'ArrowLeft' ? -0.15 : 0.15; drawCloud(); e.preventDefault(); } });
  cv.addEventListener('pointerdown', (e) => { cloud.drag = { x: e.clientX, a: cloud.angle }; cv.setPointerCapture(e.pointerId); });
  cv.addEventListener('pointermove', (e) => { if (cloud.drag) { cloud.angle = cloud.drag.a + (e.clientX - cloud.drag.x) * 0.01; drawCloud(); } });
  // A drag ends when the finger lifts, and also when the browser takes the gesture for a scroll (pointercancel): the
  // cloud used to wait for a lift that never came, and stopped turning for good.
  const endDrag = () => { cloud.drag = null; loop(); };
  cv.addEventListener('pointerup', endDrag); cv.addEventListener('pointercancel', endDrag);
  window.addEventListener('resize', drawCloud);
  const s = sampleCsv('honest');
  const p = parseReturnsCsv(s.csv);
  buildCloud(p.strategy.r, p.benchmark?.r);
}

// ---------- single check ----------
let last = null; // { input, meta, report, returns }
function readMetaForm() {
  const f = new FormData($('#metaForm'));
  const n = (k) => { const v = f.get(k); return v === '' || v == null ? undefined : Number(v); };
  const pc = (k) => { const v = n(k); return v == null ? undefined : v / 100; };
  return { name: f.get('name') || undefined, trials: n('trials'), holdoutStart: f.get('holdoutStart') || undefined, turnoverPerYear: n('turnoverPerYear'), accountSize: n('accountSize') ?? undefined, live: f.get('live') === 'on',
    challenge: { target: pc('cTarget'), maxDaily: pc('cDaily'), maxLoss: pc('cLoss'), days: n('cDays'), drawdown: f.get('cDrawdown') || 'static', consistency: pc('cConsistency') } };
}
function fillMetaForm(m) {
  const form = $('#metaForm');
  form.name.value = m.name || ''; form.trials.value = m.trials || 1; form.holdoutStart.value = m.holdoutStart || '';
  form.turnoverPerYear.value = m.turnoverPerYear ?? ''; form.live.checked = !!m.live;
}
// A sample fills the form with its own settings. What the form held before is kept, so that checking a real file next
// does not judge it by the sample's name, versions tried and turnover. Fields the reader has changed since stay.
let sampleForm = null; // { field: { sample, own } }
const formValues = () => Object.fromEntries([...$('#metaForm').elements].filter((e) => e.name).map((e) => [e.name, e.type === 'checkbox' ? e.checked : e.value]));
function fillFromSample(meta) {
  dropSample();
  const own = formValues(); fillMetaForm(meta); const now = formValues();
  sampleForm = Object.fromEntries(Object.keys(own).filter((k) => own[k] !== now[k]).map((k) => [k, { sample: now[k], own: own[k] }]));
}
function dropSample() {
  const form = $('#metaForm');
  for (const [k, v] of Object.entries(sampleForm || {})) {
    const el = form.elements[k];
    if (el.type === 'checkbox') { if (el.checked === v.sample) el.checked = v.own; } else if (el.value === v.sample) el.value = v.own;
  }
  sampleForm = null;
}
function conditionsHtml(c) {
  const p = (x) => (x == null ? '–' : `${x >= 0 ? '+' : ''}${(x * 100).toFixed(1)}%`), m = c.months, v = c.volatility;
  let note = '';
  if (m) {
    if (m.down.strategy < 0 && m.up.capture > 0.8 && m.down.capture > 0.8) note = 'It rises and falls with the market: much of the result may be market exposure, not skill.';
    else if (m.down.strategy >= 0) note = 'It made money on average even in months when the market fell.';
    else if (m.up.capture > m.down.capture) note = 'It kept more of the market\'s rises than its falls.';
  }
  if (v?.calm.sharpe != null && v.turbulent.sharpe != null && v.calm.sharpe > 0.5 && v.turbulent.sharpe < 0) note += `${note ? ' ' : ''}Its gains came in calm markets and reversed in turbulent ones.`;
  return `<div class="conditions"><h3>Market conditions</h3>
    ${m ? `<table><thead><tr><th>Average month</th><th class="n">Strategy</th><th class="n">Benchmark</th></tr></thead>
    <tbody>${[['rose', m.up], ['fell', m.down]].map(([w, x]) => `<tr><td>When the benchmark ${w} <span class="muted">(${x.n})</span></td><td class="n">${p(x.strategy)}</td><td class="n">${p(x.benchmark)}</td></tr>`).join('')}</tbody></table>` : ''}
    ${v ? `<table><thead><tr><th>Return for the risk taken</th><th class="n">Sharpe</th></tr></thead>
    <tbody>${[['calmer', v.calm], ['wilder', v.turbulent]].map(([w, x]) => `<tr><td>${v.source === 'benchmark' ? 'Benchmark' : 'Strategy'} ${w} than usual</td><td class="n">${num(x.sharpe)}</td></tr>`).join('')}</tbody></table>` : ''}
    ${note ? `<p class="muted small-note">${note}</p>` : ''}${!m ? '<p class="muted small-note">Add a benchmark column to see up- and down-market months.</p>' : ''}</div>`;
}
/** Each calendar year against the benchmark, as columns: what "Consistency across years" in the score is made of. */
function yearsHtml(years, benchmark) {
  if (!(years?.length >= 2)) return '';
  const vals = years.flatMap((y) => [y.ret, y.bench]), hi = Math.max(0, ...vals), lo = Math.min(0, ...vals), H = 84, span = hi - lo || 1;
  const px = (v) => (v / span) * H, zero = px(hi), s = (v) => { const t = (v * 100).toFixed(Math.abs(v) < 0.01 ? 1 : 0); return Number(t) ? `${v > 0 ? '+' : ''}${t}%` : '0%'; }, word = (d) => (Math.abs(d) < (benchmark ? 1e-9 : 0.0005) ? 'level' : benchmark ? (d > 0 ? 'ahead' : 'behind') : d > 0 ? 'made money' : 'lost money');
  const short = (v) => (v >= 10 ? `${Math.round(v / 10)}k%` : v >= 1 ? s(v).slice(1) : s(v)); // a bar on a phone has room for four characters
  const done = years.filter((y) => y.complete), won = done.filter((y) => y.ret > y.bench).length, part = years.length - done.length;
  return `<div class="yrs"><h3>Year by year</h3><ol style="--h:${H}px">${years.map((y) => {
    const up = y.ret >= 0, h = Math.max(1, Math.abs(px(y.ret))), end = up ? zero - h : zero + h, bm = zero - px(y.bench);
    // The figure sits past the bar's end; when the benchmark line would cross it there, it moves past the line too.
    const near = benchmark && (up ? bm > end - 21 && bm < end : bm < end + 21 && bm > end), at = near ? bm : end;
    return `<li class="${y.ret > y.bench ? 'won' : 'lost'}"><span class="visually-hidden">${esc(y.year)}${y.complete ? '' : ' (part year)'}: strategy ${s(y.ret)}${benchmark ? `, benchmark ${s(y.bench)}` : ''}, ${word(y.ret - y.bench)}.</span>
      <span class="y-plot" aria-hidden="true"><i class="y-bar" style="top:${(up ? zero - h : zero).toFixed(1)}px;height:${h.toFixed(1)}px"></i><i class="y-zero" style="top:${zero.toFixed(1)}px"></i>${benchmark ? `<i class="y-bm" style="top:${bm.toFixed(1)}px"></i>` : ''}<b style="top:${(up ? at - 18 : at + 3).toFixed(1)}px">${short(y.ret)}</b></span>
      <span class="y-yr" aria-hidden="true">${esc(y.year)}${y.complete ? '' : '*'}</span></li>`; }).join('')}</ol>
    <p class="muted small-note">${done.length ? `${benchmark ? 'Ahead of the benchmark' : 'It made money'} in <strong>${won} of ${done.length}</strong> complete year${done.length === 1 ? '' : 's'}. ` : ''}${benchmark ? 'Blue years were ahead, grey years were not.' : 'Blue years made money, grey years did not.'}${benchmark ? ' The line across each year is the benchmark.' : ''}${part ? ' * Part of a year: not counted.' : ''}</p></div>`;
}
/** Shown when the turnover is unknown: the cost per side that would erase the return, at a few trading speeds. */
function costRoomHtml(c) {
  const name = { 2: 'Twice a year', 12: 'Once a month', 52: 'Once a week', 252: 'Every day' };
  return `<div class="costs room"><h3>How much trading cost it could take</h3><table><thead><tr><th>Whole account bought or sold</th><th class="n">Cost per side that erases the return</th></tr></thead>
    <tbody>${c.speeds.map((x) => `<tr><td>${name[x.turnover]} <span class="muted">(${x.turnover}×)</span></td><td class="n">${bpsText(x.bps)}</td></tr>`).join('')}</tbody></table>
    <p class="muted small-note">The return given averages ${pct(c.annualReturn)} a year. 1 bps is 0.01% of each trade. If the returns already include costs, this is the room left on top. Enter the turnover above for this strategy's own figures.</p></div>`;
}
/** Why a record's length did not earn full marks: ten years scored 0 of 10 without a word when the unseen part lost money. */
const lengthNote = (s) => (s.minBacktestYears > 0 && Number.isFinite(s.minBacktestYears) ? `This Sharpe and number of tries need ${num(Math.ceil(s.minBacktestYears * 10) / 10, 1)} years.` : 'No length is enough, because it did not make money after tuning stopped.');
/** How long the unseen part is, and how long it would have to be for its lead to be clear: the same sum as under “What to do next”.
 *  The verdict asks for a year whatever the sum says, so no less is ever named here; and a time that falls short never rounds up to what it needs. */
function unseenYears(rep, broken) {
  const { holdoutPeriodsHave, holdoutPeriodsNeeded } = rep.evidence.sufficiency, ppy = rep.evidence.meta.periodsPerYear;
  const have = holdoutPeriodsHave / ppy, need = have < 1 || holdoutPeriodsNeeded != null ? Math.max(1, (holdoutPeriodsNeeded ?? 0) / ppy) : null;
  return num(need > have ? Math.floor(have * 10 + 1e-9) / 10 : have, 1) + (need == null || broken ? '' : `, needs ${num(need, 1)}`);
}
function challengeHtml(c, sizes, assumed = 0) {
  const R = c.rules, p = (x) => `${Math.round(x * 100)}%`;
  // The four shares are parts of one whole, so the last is what the rounded others leave.
  const rest = `${Math.max(0, 100 - [c.pass, c.breach, c.inconsistent || 0].reduce((t, x) => t + Math.round(x * 100), 0))}%`;
  const seg = (k, v, label) => (v > 0 ? `<i class="cs-${k}" style="width:${(v * 100).toFixed(1)}%" title="${label} ${k === 'time' ? rest : p(v)}"></i>` : '');
  return `<div class="challenge"><h3>Prop-firm challenge, replayed from these returns</h3>
    <p class="muted small-note">Rules: reach +${p(R.target)} within ${R.days} trading days, never lose ${p(R.maxDaily)} in a day or fall ${p(R.maxLoss)} below ${R.drawdown === 'trailing' ? 'the highest balance (trailing, locking at the start)' : 'the start'}${R.consistency ? `, and no day may make more than ${p(R.consistency)} of the profit` : ''}. ${c.samples.toLocaleString()} replays of the strategy's own returns, keeping streaks together. Change the rules above the report.${assumed ? ` The file gives no balance, so ${assumed.toLocaleString('en-US')} is assumed, and these odds depend on it.` : ''}</p>
    <div class="cbar" role="img" aria-label="Pass ${p(c.pass)}, breach ${p(c.breach)}, out of time ${rest}">${seg('pass', c.pass, 'Pass')}${seg('breach', c.breach, 'Breach')}${seg('cons', c.inconsistent, 'Failed consistency')}${seg('time', c.timeout, 'Out of time')}</div>
    <div class="clegend"><span><b class="cs-pass"></b>Pass <strong class="num">${p(c.pass)}</strong>${c.medianDaysToPass ? ` <span class="muted">(median ${c.medianDaysToPass} days)</span>` : ''}</span><span><b class="cs-breach"></b>Breach <strong class="num">${p(c.breach)}</strong>${c.dailyBreach > 0 ? ` <span class="muted">(${p(c.dailyBreach)} on the daily limit)</span>` : ''}</span>${c.inconsistent > 0 ? `<span><b class="cs-cons"></b>Failed consistency <strong class="num">${p(c.inconsistent)}</strong></span>` : ''}<span><b class="cs-time"></b>Out of time <strong class="num">${rest}</strong></span></div>
    ${sizes?.length ? `<table class="csizes"><thead><tr><th>Position size</th><th class="n">Pass</th><th class="n">Breach</th><th></th></tr></thead><tbody>${sizes.map((z) => `<tr${z.size === 1 ? ' class="me"' : ''}><td>${z.size}× ${z.size === 1 ? '<span class="muted">(as given)</span>' : ''}</td><td class="n">${p(z.pass)}</td><td class="n">${p(z.breach)}</td><td>${z === bestSize(sizes) ? '<span class="pill good">best balance</span>' : ''}</td></tr>`).join('')}</tbody></table><p class="muted small-note">${bestSize(sizes) ? '“Best balance” passes most often with breaches under 15%. A larger size always raises the risk of a breach.' : sizes.some((z) => z.pass >= 0.005) ? 'No size passes at least half of the replays with breaches under 15%, so none is marked as best.' : 'Almost no replay passes at any of these sizes, so none is marked as best.'}</p>` : ''}</div>`;
}
/** With a problem in the data the score describes the error, not the strategy, so it is not shown at all. */
const noScore = (rep) => rep.verdict.key === 'data';
function gauge(score, tone) {
  const r = 46, c = 2 * Math.PI * r, f = Math.max(0, Math.min(100, score)) / 100;
  const color = `var(--${tone === 'good' ? 'good' : tone === 'ok' ? 'ok' : tone === 'bad' ? 'bad' : 'neutral'})`;
  return `<svg class="gauge" viewBox="0 0 112 112" role="img" aria-label="Skill score ${score} out of 100"><circle cx="56" cy="56" r="${r}" fill="none" stroke="var(--line)" stroke-width="9"/><circle class="g-arc" cx="56" cy="56" r="${r}" fill="none" stroke="${color}" stroke-width="9" stroke-linecap="round" stroke-dasharray="${(c * f).toFixed(1)} ${c.toFixed(1)}" data-c="${c.toFixed(1)}" transform="rotate(-90 56 56)"/><text class="g-num" x="56" y="62" text-anchor="middle" font-size="26" font-weight="600" aria-hidden="true">${score}</text><text x="56" y="80" text-anchor="middle" class="g-cap">skill score</text></svg>`;
}
// On the one-page site a report opens on the answer: the verdict, why, what to do and the chart. Every other part waits
// behind a button that says what is in it (part), and is always there in print. The older pages show it all.
const ONE = document.body.classList.contains('one');
if (ONE && matchMedia('(hover: hover)').matches) for (const card of document.querySelectorAll('.ex')) { // the example cards lean towards the pointer
  card.addEventListener('pointermove', (e) => {
    const r = card.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height, set = (k, v) => card.style.setProperty(k, v);
    card.classList.add('lean'); set('--ry', `${((x - 0.5) * 13).toFixed(1)}deg`); set('--rx', `${((0.5 - y) * 11).toFixed(1)}deg`); set('--mx', `${(x * 100).toFixed()}%`); set('--my', `${(y * 100).toFixed()}%`);
  }, { passive: true });
  card.addEventListener('pointerleave', () => { card.classList.remove('lean'); card.style.setProperty('--rx', '0deg'); card.style.setProperty('--ry', '0deg'); });
}
if (ONE) mountFan($('.fan'), (t) => { $('#vSay').textContent = t; });
if (ONE) mountChecks($('.tc'), reduced);
const part = (name, label, html) => (ONE && html ? `${foldButton(name, label)}<div class="rep-part">${html}</div>` : html);
const triesLabel = (t) => `Luck: ${t.convincing > 1 ? `unlikely for up to ${t.convincing.toLocaleString('en-US')} versions tried` : t.convincing ? 'unlikely only if you tried one version' : 'possible even on a first try'}`;
/**
 * How many versions were tried decides how much luck to allow for, and only the person knows it. Asked here, under the
 * verdict it changes; the field under “Add details” is easy to miss, and leaving it alone counts as a single try.
 */
const TRIES = [[1, 'Only one'], [10, '10'], [50, '50'], [200, '200+']];
let triesSaid = false; // answered for the file on show
/** An example's report leads on to the visitor's own file, right under the answer. */
const ASK_OWN = '<div class="ask-own" role="group" aria-labelledby="askO"><b id="askO">Now, what about yours?</b><p>The same checks, in seconds. Your file never leaves your browser.</p><div class="actions"><button type="button" data-act="own" class="primary">Check your own file</button><button type="button" data-act="paste">Paste numbers</button></div></div>';
const askTries = (n) => `<div class="ask-tries" role="group" aria-labelledby="askT"><b id="askT">How many versions did you try?</b>
    <p>${n > 1 ? `Judged as the best of ${n.toLocaleString('en-US')}. More tries, more luck to rule out.` : triesSaid ? 'Judged as your only try.' : 'Judged as your only try so far. Count the ones you dropped too.'}</p>
    <div>${TRIES.map(([v, l]) => `<button type="button" class="chip" data-act="tries" data-n="${v}" aria-pressed="${v === n && (n > 1 || triesSaid)}">${l}</button>`).join('')}<button type="button" class="link" data-act="field" data-field="mTrials" aria-label="Other number">Other</button></div></div>`;
/**
 * A trade log gives profits in money, so every return, fall and challenge result depends on the balance it started from.
 * Most files don't say, and 100,000 is assumed. Asked here until the file or the person says.
 */
/** A balance in words: 128,906.8, or 0.004 for an account in bitcoin. */
const balanceText = (v) => v.toLocaleString('en-US', { maximumFractionDigits: v < 10 ? 8 : 2 });
const flagHtml = (f) => `<div class="flag ${f.level}"><strong>${f.level === 'critical' ? 'Problem' : 'Check'}:</strong> ${esc(plainDays(f.text))}</div>`;
const SIZES = [1000, 10000, 50000, 100000];
const askAccount = (size, given, gone, fall) => `<div class="ask-tries ask-size" role="group" aria-labelledby="askA"><b id="askA">What did the account start with?</b>
    <p>${gone ? `${balanceText(size)} is too small to have survived these losses.` : `${given ? `Judged on a starting balance of ${balanceText(size)}.` : `The file doesn't say, so ${balanceText(size)} is assumed.`}${fall > 0 ? ` On that balance, the worst fall was ${pct(fall)}.` : ' Every return depends on it.'}`}</p>
    <div>${SIZES.map((v) => `<button type="button" class="chip" data-act="size" data-n="${v}" aria-pressed="${given && v === size}">${v / 1000}k</button>`).join('')}<button type="button" class="link" data-act="field" data-field="mAccount" aria-label="Other size">Other</button></div></div>`;
/** Numbers without dates: how often they come is the one thing only the person knows. */
const askEvery = (every) => `<div class="ask-tries ask-every" role="group" aria-labelledby="askE"><b id="askE">What does each number cover?</b>
    <p>There were no dates, so each is counted as one ${EVERY[every]}.</p>
    <div>${Object.entries(EVERY).map(([k, l]) => `<button type="button" class="chip" data-act="every" data-n="${k}" aria-pressed="${k === every}">${l[0].toUpperCase()}${l.slice(1)}</button>`).join('')}</div></div>`;
/** The name an expert knows a figure by, small and after the plain words. */
const term = (t) => ` <small class="term">${t}</small>`;
function reportHtml(rep, { ask = false, size = '', sample = false } = {}) {
  if (!rep.ok) {
    return `<div class="verdict t-bad"><div class="unread"><div class="vlabel">Data problem</div><ul class="reasons">${rep.reasons.flatMap(plainProblem).map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div></div>${size}`;
  }
  const s = rep.stats, m = rep.meta, broken = noScore(rep);
  const why = rep.reasons.filter((x) => !rep.flags.some((f) => f.text === x)); // a problem is said once, in its own box
  const above = ['critical', 'warning'].flatMap((l) => rep.flags.filter((f) => f.level === l && (l === 'critical' || !why.length))); // what broke the file first; something to look into is one more reason, and stands with them
  const details = `${m.returns.toLocaleString('en-US')} ${esc(m.frequency)} returns · ${m.trials.toLocaleString('en-US')} version${m.trials === 1 ? '' : 's'} tried · ${m.holdoutDeclared ? 'tuning stopped on' : 'treated as unseen from'} ${esc(longDay(m.holdoutStart))}${m.live ? ' · live' : ''} · report <code>${esc(rep.id)}</code>`;
  // After an example the next thing to do is your own file. A strategy that failed is not offered for tracking first.
  const own = ONE && sample, failed = rep.verdict.tone === 'bad' || (rep.verdict.key === 'unproven' && ['when', 'copy'].includes(rep.steps[0]?.id)), lead = ONE && (own || failed);
  const track = own && failed ? '' : `<button type="button" data-act="register"${lead ? '' : ' class="primary"'}>Track this strategy forward</button>`;
  const haircut = s.haircut && s.reportedSharpe > 0 && m.trials > 1 ? `${Math.round(s.haircut.haircut * 100)}% haircut, Harvey &amp; Liu` : '';
  const tradenote = rep.fromTrades ? `<p class="tradenote">Read as a trade log: ${rep.fromTrades.trades.toLocaleString()} trades over ${rep.fromTrades.days.toLocaleString()} trading days${rep.fromTrades.closeColumn === 'Close time' && rep.fromTrades.profitColumn === 'Profit' ? '' : `, from the <code>${esc(rep.fromTrades.profitColumn)}</code> and <code>${esc(rep.fromTrades.closeColumn)}</code> columns`}${rep.fromTrades.costColumns.length && !rep.fromTrades.costNote ? `, with ${rep.fromTrades.costColumns.map((c) => `<code>${esc(c)}</code>`).join(' and ')} counted in` : ''}, on a ${balanceText(rep.fromTrades.accountSize)} starting balance${rep.fromTrades.assumedAccount ? ' <strong>(assumed: set your real account size)</strong>' : ''}.</p>` : '';
  const parts = [['Luck check', rep.score.parts.dsr, 40], ['Results after tuning stopped', rep.score.parts.oosSharpe, 20], ['Consistency across years', rep.score.parts.years, 15, s.robustShare == null && 'Half marks: it takes 3 full years to check.'], ['Not overfitted', rep.score.parts.pbo, 15, s.pbo == null && 'Half marks: add your other versions as columns to check.'], ['Length of the whole record', rep.score.parts.length, 10, rep.score.parts.length < 9.95 && lengthNote(s)]];
  return `
  <div class="verdict t-${rep.verdict.tone}">
    ${broken ? '' : gauge(rep.score.score, rep.verdict.tone)}
    <div${broken ? ' class="noscore"' : ''}>
      <div class="vlabel" data-verdict>${esc(rep.verdict.label)}</div>
      <p class="muted" style="margin:4px 0 0">${esc(rep.verdict.blurb)}</p>
      ${broken ? '' : s.haircut && s.reportedSharpe > 0 && m.trials > 1 ? `<p class="haircut"><span>Sharpe as reported <b class="num">${num(s.reportedSharpe)}</b></span><span aria-hidden="true">→</span><span>after correcting for ${m.trials} ${m.trials === 1 ? 'try' : 'tries'} <b class="num">${num(s.haircut.sharpe)}</b></span>${ONE ? '' : `<span class="muted">(${haircut})</span>`}</p>` : s.haircut && s.reportedSharpe > 0 && !ask ? `<p class="haircut"><span>Sharpe as reported <b class="num">${num(s.reportedSharpe)}</b></span><span class="muted">No luck correction yet: one version entered.</span></p>` : ''}
      <p class="muted" style="margin:8px 0 0;font-size:.85rem">${esc(m.name)} · <span class="day">${esc(longDay(m.from))}</span> to <span class="day">${esc(longDay(m.to))}</span>${ONE ? '' : ` · ${details}`}</p>
    </div>
  </div>
  ${ONE && sample ? ASK_OWN : ''}${size || ask ? `<div class="asks">${size}${ask ? askTries(m.trials) : ''}</div>` : ''}
  ${above.length ? `<div style="margin-top:16px">${above.map(flagHtml).join('')}</div>` : ''}
  <div class="cols why">
    ${ONE ? '' : tradenote}
    ${why.length ? `<div><h3>Why</h3><ul class="reasons">${why.map((x) => `<li>${esc(plainDays(x))}</li>`).join('')}</ul>${rep.flags.filter((f) => !above.includes(f)).map(flagHtml).join('')}</div>` : ''}
    ${stepsHtml(rep, ask, !!size, own)}
  </div>
  ${s.trades ? tradesHtml(s.trades, ONE ? foldButton('trades', 'Costs, wins and losing streaks') : '') : ''}
  ${s.tries && rep.verdict.key !== 'data' ? part('tries', triesLabel(s.tries), triesHtml(s.tries, { tried: s.trials, of: 'the returns after tuning stopped, like the verdict' })) : ''}
  ${foldButton('numbers', broken ? 'Key numbers and years' : 'Key numbers, score and years')}
  <div class="cols">
    <div><h3>Key numbers</h3><table><tbody>
      <tr><td>Return for the risk taken, before and after tuning stopped${term('Sharpe')}</td><td class="n">${num(s.inSampleSharpe)} → ${num(s.oosSharpe)}</td></tr>
      ${broken ? '' : `<tr><td>Return a year after tuning stopped${m.benchmark ? ', above the benchmark' : ''}${term('95% range')}</td><td class="n">${pct(s.excessAnnual)} <span class="nw">(${pct(s.excessCI?.lo)} to ${pct(s.excessCI?.hi)})</span></td></tr>
      <tr><td>Luck check, after ${s.trials} ${s.trials === 1 ? 'try' : 'tries'}${term('Deflated Sharpe')}</td><td class="n">${luckPct(s.dsr)}, needs 95%</td></tr>
      <tr><td>Chance the best version was overfitted${term('PBO')}</td><td class="n">${s.pbo == null ? 'not checked' : pct(s.pbo, 0)}</td></tr>`}
      <tr><td>Worst fall from a high</td><td class="n">${pct(s.fullMaxDrawdown)}${s.benchMaxDrawdown == null ? '' : `, <span class="nw">benchmark ${pct(s.benchMaxDrawdown)}</span>`}</td></tr>
      <tr><td>Years after tuning stopped</td><td class="n">${unseenYears(rep, broken)}</td></tr>
      <tr><td>Years of data</td><td class="n">${num(s.haveYears, 1)}${!Number.isFinite(s.minBacktestYears) || s.minBacktestYears < 0.05 ? '' : `, needs ${num(s.minBacktestYears, 1)}`}</td></tr>
      ${s.realityCheckP != null && !broken ? `<tr><td>How often luck alone would do as well as the best version${term('Reality Check')}</td><td class="n">${pct(s.realityCheckP)}</td></tr>` : ''}
      ${s.spaP != null && !broken ? `<tr><td>The same, not counting hopeless versions${term('Hansen SPA')}</td><td class="n">${pct(s.spaP)}</td></tr>` : ''}
      ${rep.evidence?.meta?.periodsPerYear === 365 ? '<tr><td>Days counted as a year (weekends are in this record)</td><td class="n">365</td></tr>' : ''}
    </tbody></table>${broken ? '<p class="muted small-note" data-left-out>The luck check, costs, replays and prop-firm odds are left out. Worked out from faulty returns, they would only describe the fault.</p>' : ''}</div>
    <div>${broken ? '' : `<h3>How the score is made</h3><table class="parts"><tbody>${parts.map(([l, v, max, note]) => `<tr><td>${l}${note ? `<small>${note}</small>` : ''}</td><td><div class="bar" aria-hidden="true"><i style="width:${Math.round((v / max) * 100)}%"></i></div></td><td class="n">${num(v, 1)} / ${max}</td></tr>`).join('')}
      ${rep.score.penalty ? `<tr><td>Problems in the data</td><td></td><td class="n">−${rep.score.penalty}</td></tr>` : ''}</tbody></table>`}
      ${yearsHtml(rep.evidence?.years, m.benchmark)}</div>
  </div>
  ${broken ? '' : `${foldButton('more', `Market, best ${unitOf(m.frequency)}s, falls and costs`)}
  <div class="pairs">
  ${s.conditions && (s.conditions.months || s.conditions.volatility) ? conditionsHtml(s.conditions) : ''}
  ${s.concentration ? concentrationHtml(s.concentration, ', so this does not change the score', m.frequency) : ''}
  ${s.drawdowns ? drawdownHtml(s.drawdowns) : ''}
  ${rep.costs ? `<div class="costs"><h3>Trading costs</h3><table><thead><tr><th>Cost per side</th><th class="n">Sharpe</th><th class="n">Return a year</th></tr></thead><tbody>${rep.costs.map((c) => `<tr><td>${c.bps} bps</td><td class="n">${num(c.sharpe)}</td><td class="n">${pct(c.annualReturn)}</td></tr>`).join('')}</tbody></table><p class="muted small-note">With the whole account traded ${num(m.turnoverPerYear, 1).replace(/\.0+$/, '')} times a year. 1 bps is 0.01% of each trade.${s.costRoom?.bps ? ` About ${Math.round(s.costRoom.bps).toLocaleString('en-US')} bps per side would erase the whole return.` : ''}</p></div>` : s.costRoom && !s.trades ? costRoomHtml(s.costRoom) : ''}
  </div>`}
  ${s.challenge && !broken ? `${foldButton('challenge', `Prop-firm challenge: ${Math.round(s.challenge.pass * 100)}% of replays pass`)}${challengeHtml(s.challenge, s.challengeSizes, rep.fromTrades?.assumedAccount ? rep.fromTrades.accountSize : 0)}` : ''}
  ${ONE ? part('checked', 'What was checked', `${tradenote}<p class="muted small-note">${details}${haircut ? ` · Sharpe corrected for luck: ${haircut}` : ''}</p>`) : ''}
  ${part('save', 'Save or share', `<div class="actions">
    <button type="button" data-act="json">Download JSON</button>
    <button type="button" data-act="md">Download summary (.md)</button>
    <button type="button" data-act="print">Print / save PDF</button>
    ${ONE ? '' : track}
    <button type="button" data-act="badge">Get a signed certificate</button>
  </div>`)}
  ${ONE ? `<div class="actions">${own ? '<button type="button" data-act="own" class="primary">Check your own file</button>' : ''}${track}<button type="button" data-act="copy">Copy the result</button></div>` : ''}
  <p class="muted" style="font-size:.85rem;margin-top:12px">${esc(rep.disclaimer)}</p>`;
}
// On a phone the long tables sit behind one button each, so the answer and what to do about it come first. Only the
// screen is folded (verify.css): a printed or saved report always has everything.
const openFolds = new Set();
const foldButton = (name, label) => `<button type="button" class="rfold${openFolds.has(name) ? ' shown' : ''}" data-rfold="${name}" aria-expanded="${openFolds.has(name)}">${esc(label)}</button>`;
/** More years than fit are scrolled sideways: the latest are the ones to see first. */
const latestYears = () => requestAnimationFrame(() => $$('.yrs ol').forEach((x) => { x.scrollLeft = x.scrollWidth; }));
function toggleFold(b) {
  const open = !openFolds.has(b.dataset.rfold);
  open ? openFolds.add(b.dataset.rfold) : openFolds.delete(b.dataset.rfold);
  if (open) latestYears();
  b.classList.toggle('shown', open); b.setAttribute('aria-expanded', String(open));
}
/** What to do next, in order (verify.js decides it from the verdict). A step about a field of the form leads to it. */
const STEP_GO = { holdout: ['mHoldout', 'Enter the date'], trials: ['mTrials', 'Enter the number'], turnover: ['mTurnover', 'Enter the turnover'], account: ['mAccount', 'Enter the size'] };
function stepsHtml(rep, ask, size, sample) {
  const go = (id) => (STEP_GO[id] ? `<button type="button" class="link" data-act="field" data-field="${STEP_GO[id][0]}">${STEP_GO[id][1]}</button>` : id === 'track' ? '<button type="button" class="link" data-act="register">Track it</button>' : '');
  const items = rep.steps.filter((x) => x.id !== 'ignore' && !(ask && x.id === 'trials') && !(size && x.id === 'account') && !(sample && STEP_GO[x.id])).map((x) => `<li><p>${esc(x.text).replace(/\d{4}-\d\d-\d\d/g, (d) => `<span class="day">${longDay(d)}</span>`)} ${go(x.id)}</p></li>`), few = ONE && items.length > 4 ? 3 : items.length;
  return `<div class="next"><h3>What to do next</h3><ol>${items.slice(0, few).join('') || '<li><p>Keep tracking it forward.</p></li>'}</ol>${few < items.length ? part('steps', `${items.length - few} more steps`, `<ol>${items.slice(few).join('')}</ol>`) : ''}</div>`;
}
/**
 * The verdict arrives in order (motion.js; nothing moves under Reduce motion): the report rises in, the score ring fills
 * while its number counts up, the verdict lands, the Sharpe after the luck correction counts down from the one
 * reported, and the parts of the score grow. Its live region is marked busy meanwhile, so a screen reader reads the
 * final report once instead of every passing number. Every value ends exactly as the report wrote it.
 */
function reveal(box) {
  if (!box || reduced() || typeof box.animate !== 'function') return;
  const host = box.closest('.result') || box; // busy until the figures settle
  clearTimeout(host.__busy); host.setAttribute('aria-busy', 'true'); host.__busy = setTimeout(() => host.removeAttribute('aria-busy'), 1800);
  riseIn(box, { ms: 420, stagger: 70, rise: 10 });
  const arc = box.querySelector('.gauge .g-arc');
  arc?.animate([{ strokeDasharray: `0 ${arc.dataset.c}` }, { strokeDasharray: arc.getAttribute('stroke-dasharray') }], { duration: 1100, delay: 140, easing: EASE_OUT, fill: 'backwards' });
  roll(box.querySelector('.gauge .g-num'), '0', { ms: 1100, delay: 140 });
  box.querySelector('[data-verdict]')?.animate([
    { opacity: 0, transform: 'scale(1.16)', filter: 'blur(3px)' },
    { opacity: 1, transform: 'scale(.985)', filter: 'blur(0)', offset: 0.65 },
    { opacity: 1, transform: 'none', filter: 'blur(0)' },
  ], { duration: 560, delay: 380, easing: 'cubic-bezier(.2,.7,.2,1)', fill: 'backwards' });
  const [reported, corrected] = box.querySelectorAll('.haircut b.num');
  if (reported && corrected) roll(corrected, reported.textContent, { ms: 950, delay: 640 });
  box.querySelectorAll('.parts .bar i').forEach((i, k) => i.animate([{ width: '0%' }, { width: i.style.width }], { duration: 700, delay: 560 + k * 80, easing: EASE_OUT, fill: 'backwards' }));
}
/** Redraws the batch table after a sort or a filter; each row glides from where it was (rows coming back fade in). */
function redrawBatch(fadeNew) {
  const key = (tr) => tr.dataset.id, before = positions($$('#result2 tbody tr[data-id]'), key);
  $('#result2 tbody').innerHTML = batchTbody(lastBatch);
  glide($$('#result2 tbody tr[data-id]'), key, before, { fadeNew });
}
/**
 * Growth of 1 and the drawdown below it, drawn from the returns that were checked (nothing added). The period after
 * the holdout start is shaded, so it shows whether the curve kept going once tuning stopped. Hover for values.
 */
const GL = 58, GR = 12; // room for the axis labels, left and right
/** Round axis values (…, 0%, +50%, +100%, …) covering lo to hi, about `want` of them. */
function niceTicks(lo, hi, want) {
  const raw = (hi - lo) / want, mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((k) => k * mag).find((s) => s >= raw), out = [];
  for (let k = Math.ceil(lo / step - 1e-9); k * step <= hi + 1e-9; k++) out.push(k * step);
  return { out, step };
}
/** Drawn at the width it is shown (no scaling), so its labels are the same readable size on a phone and a desktop. */
function growthHtml(dates, r, b, holdout, width = 900, declared = true) {
  if (!r?.length || r.length < 5) return '';
  const grow = (xs) => { let v = 1; return [1, ...xs.map((x) => (v *= 1 + (Number.isFinite(x) ? x : 0)))]; };
  const g = grow(r), gb = b?.length === r.length ? grow(b) : null;
  let peak = 1; const dd = g.map((v) => { peak = Math.max(peak, v); return v / peak - 1; });
  const d = [dates[0], ...dates];
  const W = Math.max(240, Math.round(width)), H = Math.round(Math.min(340, Math.max(210, W * 0.27))), HD = W < 520 ? 84 : 110, L = GL, R = GR, n = g.length;
  const all = [...g, ...(gb || [])]; let lo = Math.min(...all), hi = Math.max(...all); const pad = (hi - lo) * 0.08 || 0.05; lo -= pad; hi += pad;
  const minDD = Math.min(-0.01, ...dd);
  const X = (i) => L + (i / (n - 1)) * (W - L - R), Y = (v) => 10 + (1 - (v - lo) / (hi - lo)) * (H - 30), YD = (v) => H + (v / minDD) * (HD - 30);
  const line = (vals) => vals.map((v, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)} ${Y(v).toFixed(1)}`).join('');
  const hIdx = holdout ? d.findIndex((x) => x >= holdout) : -1;
  const { out: ticks, step: tStep } = niceTicks(lo - 1, hi - 1, W < 520 ? 3 : 5);
  const tick = (v) => { const x = v * 100; return `${x > 1e-9 ? '+' : ''}${Math.abs(x) < 1e-9 ? 0 : Math.abs(x) >= 10000 ? x.toLocaleString('en-US', { notation: 'compact', maximumFractionDigits: 1 }) : x.toLocaleString('en-US', { maximumFractionDigits: tStep < 0.01 ? 2 : tStep < 0.1 ? 1 : 0 })}%`; };
  const yrs = []; for (let i = 1; i < n; i++) if (String(d[i]).slice(0, 4) !== String(d[i - 1]).slice(0, 4)) yrs.push(i);
  const step = Math.max(1, Math.ceil(yrs.length / Math.max(2, Math.floor((W - L - R) / 72))));
  const fx = (v) => `${v >= 1 ? '+' : ''}${((v - 1) * 100).toFixed(1)}%`;
  return `<figure class="growth" data-n="${n}">
    <figcaption><b>Growth and drawdowns</b><span>${ONE ? `The strategy${gb ? ', the benchmark (dashed)' : ''} and, in red, how far it was below its peak.${hIdx > 0 ? (declared ? ' Shaded: after tuning stopped.' : ' Shaded: the last 30%, treated as unseen because no date was given.') : ''}` : `From the returns checked: the strategy${gb ? ', the benchmark (dashed)' : ''}, and how far below its peak it was each day.${hIdx > 0 ? ' Shaded: the holdout, after tuning stopped.' : ''}`} <i class="g-hint" aria-hidden="true">${growthHint(dates)}</i></span></figcaption>
    <svg viewBox="0 0 ${W} ${H + HD}" data-anim tabindex="0" role="slider" aria-valuemin="0" aria-valuemax="${n - 1}" aria-valuenow="${n - 1}" aria-valuetext="${esc(longDay(String(d[n - 1]).slice(0, 10)))}: strategy ${fx(g.at(-1))}" aria-label="Growth of the strategy over the period: ${fx(g.at(-1))} in total, worst drop ${(minDD * 100).toFixed(1)}%${hIdx > 0 ? `; treated as unseen from ${esc(longDay(holdout))}` : ''}.">
      ${hIdx > 0 ? `<rect x="${X(hIdx).toFixed(1)}" y="4" width="${(X(n - 1) - X(hIdx)).toFixed(1)}" height="${H + HD - 24}" class="g-hold"/><text x="${(X(hIdx) + (X(n - 1) - X(hIdx) < 60 ? -6 : 6)).toFixed(1)}" y="20" class="g-lbl"${X(n - 1) - X(hIdx) < 60 ? ' text-anchor="end"' : ''}>${ONE ? 'Unseen' : 'Holdout'}</text>` : ''}
      ${ticks.map((t) => `<line x1="${L}" x2="${W - R}" y1="${Y(t + 1).toFixed(1)}" y2="${Y(t + 1).toFixed(1)}" class="g-grid"/><text x="${L - 6}" y="${(Y(t + 1) + 4).toFixed(1)}" text-anchor="end" class="g-ax">${tick(t)}</text>`).join('')}
      <line x1="${L}" x2="${W - R}" y1="${Y(1).toFixed(1)}" y2="${Y(1).toFixed(1)}" class="g-one"/>
      ${yrs.filter((_, k) => k % step === 0).map((i) => `<text x="${Math.min(X(i), W - 16).toFixed(1)}" y="${H + HD - 2}" text-anchor="middle" class="g-ax">${String(d[i]).slice(0, 4)}</text>`).join('')}
      ${gb ? `<path d="${line(gb)}" class="g-bench ch-line"/>` : ''}
      ${ONE ? `<path d="${line(g)}L${X(n - 1).toFixed(1)} ${H - 20}L${L} ${H - 20}Z" class="g-under ch-area"/>` : ''}
      <path d="${line(g)}" class="g-line ch-line"/>
      <path d="M${X(0)} ${YD(0)}${dd.map((v, i) => `L${X(i).toFixed(1)} ${YD(v).toFixed(1)}`).join('')}L${X(n - 1)} ${YD(0)}Z" class="g-dd ch-area"/>
      <text x="${L - 6}" y="${(YD(minDD) + 4).toFixed(1)}" text-anchor="end" class="g-ax">${(minDD * 100).toFixed(0)}%</text>
      <line class="g-x" x1="0" x2="0" y1="4" y2="${H + HD - 20}" visibility="hidden"/>
      <circle class="g-dot" r="4" visibility="hidden"/>
    </svg>
    <p class="g-read" aria-hidden="true">${growthWhole(g.at(-1) - 1, gb && gb.at(-1) - 1, Math.min(0, ...dd))}</p>
  </figure>`;
}
// A laptop with a touch screen says both.
function growthHint(dates) {
  const gap = (Date.parse(dates.at(-1)) - Date.parse(dates[0])) / 864e5 / Math.max(1, dates.length - 1), unit = gap < 4 ? 'day' : gap < 20 ? 'week' : 'month';
  return `${touchFirst() ? 'Tap or slide' : window.matchMedia?.('(any-pointer: coarse)').matches ? 'Hover or tap' : 'Hover'} for any ${unit}.`;
}
const pct1 = (v) => `${v >= 0.0005 ? '+' : ''}${(Math.abs(v) < 0.0005 ? 0 : v * 100).toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`;
/** What stands under the chart until a day is picked: how the whole record ended. */
const growthWhole = (own, bench, fall) => `<b>Whole record</b><span>Strategy <b>${pct1(own)}</b></span>${bench == null ? '' : `<span>Benchmark <b>${pct1(bench)}</b></span>`}<span>Deepest fall <b>${pct1(fall)}</b></span>`;
function wireGrowth(host, dates, r, b) {
  const fig = host.querySelector('.growth'); if (!fig) return;
  const svg = fig.querySelector('svg'), x = fig.querySelector('.g-x'), dot = fig.querySelector('.g-dot'), read = fig.querySelector('.g-read');
  const n = Number(fig.dataset.n), d = [dates[0], ...dates];
  const g = [1]; r.forEach((v) => g.push(g.at(-1) * (1 + (Number.isFinite(v) ? v : 0))));
  const gb = b?.length === r.length ? (() => { const o = [1]; b.forEach((v) => o.push(o.at(-1) * (1 + (Number.isFinite(v) ? v : 0)))); return o; })() : null;
  let peak = 1; const dd = g.map((v) => { peak = Math.max(peak, v); return v / peak - 1; });
  const path = fig.querySelector('.g-line'); const vb = svg.viewBox.baseVal;
  let now = n - 1;
  const show = (clientX) => {
    const rc = svg.getBoundingClientRect(), px = ((clientX - rc.left) / rc.width) * vb.width;
    at(Math.round(((px - GL) / (vb.width - GL - GR)) * (n - 1)));
  };
  const at = (to) => {
    const i = now = Math.max(0, Math.min(n - 1, to));
    const xx = GL + (i / (n - 1)) * (vb.width - GL - GR);
    x.setAttribute('x1', xx); x.setAttribute('x2', xx); x.setAttribute('visibility', 'visible');
    // put the dot on the line, at the point the path itself drew
    const seg = path.getAttribute('d').split(/[ML]/).filter(Boolean)[i]; if (seg) { const [cx, cy] = seg.trim().split(' '); dot.setAttribute('cx', cx); dot.setAttribute('cy', cy); dot.setAttribute('visibility', 'visible'); }
    read.innerHTML = `<b>${esc(longDay(String(d[i]).slice(0, 10)))}</b><span>Strategy <b>${pct1(g[i] - 1)}</b></span>${gb ? `<span>Benchmark <b>${pct1(gb[i] - 1)}</b></span>` : ''}<span>Below peak <b>${pct1(dd[i])}</b></span>`;
    svg.setAttribute('aria-valuenow', i); svg.setAttribute('aria-valuetext', `${longDay(String(d[i]).slice(0, 10))}: strategy ${pct1(g[i] - 1)}${gb ? `, benchmark ${pct1(gb[i] - 1)}` : ''}, below peak ${pct1(dd[i])}`);
  };
  const clear = () => { x.setAttribute('visibility', 'hidden'); dot.setAttribute('visibility', 'hidden'); read.innerHTML = growthWhole(g.at(-1) - 1, gb && gb.at(-1) - 1, Math.min(...dd)); };
  scrub(svg, show, clear);
  // The same reading from the keyboard: arrows cross the chart in about a hundred steps, Page keys in ten, Home and End go to the ends.
  let keyed = false; const one = Math.max(1, Math.round(n / 100)), ten = Math.max(1, Math.round(n / 10));
  svg.addEventListener('focus', () => { if (svg.matches(':focus-visible')) { keyed = true; at(now); } });
  svg.addEventListener('blur', () => { if (keyed) clear(); keyed = false; });
  svg.addEventListener('keydown', (e) => {
    const to = { ArrowLeft: now - one, ArrowDown: now - one, ArrowRight: now + one, ArrowUp: now + one, PageDown: now - ten, PageUp: now + ten, Home: 0, End: n - 1 }[e.key];
    if (to == null || e.ctrlKey || e.metaKey || e.altKey) return;
    e.preventDefault(); keyed = true; at(to);
  });
}
/** Puts the growth chart under the verdict, and draws it again when the report's width changes (a turned phone). */
let growthResize = null;
/** The strategy's own growth along the foot of the answer: pale while it was being tuned, in the answer's colour once it met data it had not seen. */
function courseHtml(dates, r, holdout, declared, field = null) {
  if (!r?.length || r.length < 5) return '';
  let v = 1; const g = [1, ...r.map((x) => (v *= 1 + (Number.isFinite(x) ? x : 0)))], n = g.length, cut = holdout ? dates.findIndex((x) => x >= holdout) + 1 : 0;
  const every = Math.max(1, Math.ceil(n / 260)), pick = [...Array(n).keys()].filter((i) => i % every === 0 || i === n - 1 || i === cut);
  // Strategies with no edge leave from the same point, the balance on the last day of tuning.
  const from = cut - 1, runs = field && cut ? field.paths.map((p) => p.map((x) => x * g[from])) : [], all = [...g, ...runs.flat()];
  const lo = all.reduce((a, x) => Math.min(a, x), Infinity), hi = all.reduce((a, x) => Math.max(a, x), -Infinity), X = (i) => (i / (n - 1) * 1000).toFixed(1), V = (x) => (6 + (1 - (x - lo) / (hi - lo || 1)) * 74).toFixed(1), Y = (i) => V(g[i]);
  const rivals = runs.length ? `<path class="rival" d="${runs.map((p) => p.map((x, k) => `${k ? 'L' : 'M'}${X(from + field.at[k])} ${V(x)}`).join('')).join('')}"/>` : '';
  const path = (ks) => ks.map((i, k) => `${k ? 'L' : 'M'}${X(i)} ${Y(i)}`).join(''), under = (ks) => `${path(ks)}L${X(ks.at(-1))} 100L${X(ks[0])} 100Z`;
  const before = pick.filter((i) => i <= cut), after = pick.filter((i) => i >= cut), at = cut / (n - 1) * 100;
  // The words stand at the foot, or at the top when the line itself runs along the foot there.
  const beside = before.filter((i) => i >= cut * .4).map((i) => +Y(i)), top = at > 60 && Math.max(...beside) > 58 && Math.min(...beside) > 34;
  return `<div class="course" aria-hidden="true"><svg viewBox="0 0 1000 100" preserveAspectRatio="none">${cut ? `<path class="u was" d="${under(before)}"/><path class="was" d="${path(before)}"/>` : ''}<path class="u" d="${under(after)}"/>${rivals}<path d="${path(after)}"/></svg>${cut ? `<span class="${at > 60 ? 'l' : ''}${top ? ' t' : ''}" style="left:${at.toFixed(1)}%">${declared ? 'Tuning stopped' : 'Assumed end of tuning'}</span>` : ''}</div>`;
}
const PAPER = 700; // an A4 or Letter sheet inside its margins, in CSS pixels
let growthPaper = null;
function drawGrowth(out, dates, r, b, holdout, declared, tries = 0) {
  if (ONE) {
    const cut = tries && holdout ? dates.findIndex((x) => x >= holdout) : -1, bench = b?.length === r.length ? b.slice(cut) : null, field = cut >= 0 ? race(r.slice(cut), bench, tries) : null;
    out.querySelector('.verdict')?.insertAdjacentHTML('beforeend', courseHtml(dates, r, holdout, declared, field));
    if (field) { const s = raceSays(field); out.querySelector('.verdict > div')?.insertAdjacentHTML('beforeend', `<p class="race"><b>${s.result}</b> ${s.what} <span class="sim-stamp">SIMULATED</span></p>`); }
  }
  const inner = () => out.clientWidth - 34; // the figure's padding and border
  let w = inner();
  out.querySelector('.why')?.insertAdjacentHTML('afterend', growthHtml(dates, r, b, holdout, w, declared)); wireGrowth(out, dates, r, b);
  if (growthResize) window.removeEventListener('resize', growthResize);
  let timer;
  const fit = (now) => {
    const fig = out.querySelector('.growth');
    if (!fig || now <= 0 || Math.abs(now - w) < 2) return;
    w = now; fig.outerHTML = growthHtml(dates, r, b, holdout, w, declared); wireGrowth(out, dates, r, b);
  };
  growthResize = () => { clearTimeout(timer); timer = setTimeout(() => { if (titleWas === null) fit(inner()); }, 150); };
  // A chart drawn for a phone would be stretched to twice its size on paper, so it is drawn again at the sheet's width.
  growthPaper = (on) => { clearTimeout(timer); fit(on ? PAPER : inner()); };
  window.addEventListener('resize', growthResize);
}
/** One short line for screen readers: the whole report is too much to read out each time it changes. */
function say(msg) { const el = $('#vSay'); el.textContent = ''; setTimeout(() => { el.textContent = msg; }, 60); }
const SETTING = { name: 'Name', trials: 'Versions tried', holdoutStart: 'Stopped tuning on', turnoverPerYear: 'Turnover', accountSize: 'Account size', live: 'Live returns', challenge: 'Challenge rules', every: 'Each number covers one' };
/** What a changed setting did to the result, against the report shown just before it. Returns { what, moves: [[label, before, after]] }. */
function whatMoved(was, now, wasMeta, meta) {
  const changed = Object.keys(SETTING).filter((k) => JSON.stringify(wasMeta[k] || null) !== JSON.stringify(meta[k] || null));
  if (!changed.length || !was?.ok || !now.ok) return null;
  const show = (v, k0) => (k0 === 'accountSize' ? (v ? balanceText(Number(v)) : was.fromTrades ? '100,000 (assumed)' : 'not given') : k0 === 'live' ? (v ? 'on' : 'off') : v == null || v === '' ? 'not given' : typeof v === 'object' ? null : k0 === 'holdoutStart' ? longDay(v) : String(v));
  const what = changed.map((k) => { const a = show(wasMeta[k], k), b = show(meta[k], k); return a == null || b == null ? `${SETTING[k]} changed` : `${SETTING[k]}: ${a} → ${b}`; }).join(', ');
  const dd = (r) => (r.stats.challenge ? pct(r.stats.challenge.pass, 0) : '—');
  const moves = [['Verdict', was.verdict.label, now.verdict.label], ['Skill score', ...(noScore(was) || noScore(now) ? ['', ''] : [String(was.score.score), String(now.score.score)])], ['Luck-adjusted Sharpe', num(was.stats.haircut?.sharpe), num(now.stats.haircut?.sharpe)],
    ['Luck check', luckPct(was.stats.dsr), luckPct(now.stats.dsr)], ['Sharpe after tuning stopped', num(was.stats.oosSharpe), num(now.stats.oosSharpe)], ['Worst drawdown', pct(was.stats.fullMaxDrawdown), pct(now.stats.fullMaxDrawdown)], ['Challenge passed', dd(was), dd(now)]].filter(([, a, b]) => a !== b);
  return { what, moves };
}
const movedHtml = ({ what, moves }) => `<div class="rep-delta"><p><strong>${esc(what)}</strong>${moves.length ? '' : ' <span class="muted">The verdict and the main figures did not move.</span>'}</p>${moves.length ? `<dl>${moves.map(([l, a, b]) => `<div><dt>${l}</dt><dd><span class="was">${esc(a)}</span> <span aria-hidden="true">→</span><span class="visually-hidden">to</span> <b>${esc(b)}</b></dd></div>`).join('')}</dl>` : ''}</div>`;
// Print only the report, on white paper. A saved PDF is named after the strategy, and says when and where it was made.
let titleWas = null;
const printedAt = (what) => `Compass ${what}. Printed ${new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })} from ${location.host}`;
/** A ranking on paper: the table alone, with the rules it was judged by, since the form that holds them is not printed. */
function rankForPrint() {
  if (titleWas !== null) return;
  titleWas = document.title;
  document.title = `Compass ranking - ${lastBatch.rows.length} strategies`;
  const t = batchJob.set.thresholds, share = (x) => `${Math.round(x * 100)}%`;
  $('#result2').dataset.printed = `${printedAt('ranking')}${batchJob.sample ? '. SIMULATED sample strategies' : ''}\nRules: at least ${t.minYears} years, skill score ${t.minScore} and luck check ${share(t.minDsr)}; at most ${share(t.maxDrawdown)} drawdown and ${share(t.maxPbo)} overfitting. Versions tried: ${batchJob.set.trials} each.`;
  document.body.classList.add('print-rank');
}
function setForPrint(rep) {
  if (titleWas !== null) return;
  titleWas = document.title;
  document.title = `Compass check - ${(rep.meta.name || 'strategy').replace(/[\\/:*?"<>|]+/g, ' ').trim()}`;
  $('#result1').dataset.printed = printedAt('strategy check');
  document.body.classList.add('print-report');
  growthPaper?.(true);
}
addEventListener('afterprint', () => { if (titleWas === null) return; document.title = titleWas; titleWas = null; document.body.classList.remove('print-report', 'print-rank'); growthPaper?.(false); });
// The browser's own Print does the same once a report or a ranking is open. With both, the newer one is printed.
if (ONE) addEventListener('beforeprint', () => {
  if (lastBatch && $('#result2 table')?.offsetParent && !(last?.at > lastBatch.at)) return rankForPrint();
  if (last?.report?.ok && $('#result1 .verdict')) setForPrint(last.report);
});

// Too few returns is not a fault in the file: say how it was read, how far there is to go, and the ways to get there.
function shortHtml({ have, need, freq }, csv, dates) {
  const left = need - have, unit = { daily: 'trading day', weekly: 'week', monthly: 'month' }[freq], many = (n, u) => `${n} ${u}${n === 1 ? '' : 's'}`;
  const wait = `${many(left, unit)} to go${freq === 'daily' && left >= 5 ? ` (about ${many(Math.ceil(left / 5), 'week')})` : ''}`;
  const daily = freq !== 'daily' && (Date.parse(dates.at(-1)) - Date.parse(dates[0])) / 864e5 * 5 / 7 >= 60; // the same period, day by day, would do
  return `<div class="verdict t-neutral"><div class="short"><div class="vlabel">Not enough results yet</div>
    <p>Compass needs at least ${need} ${freq} returns. This file has ${have}.</p>
    <svg class="short-bar" viewBox="0 0 100 4" preserveAspectRatio="none" aria-hidden="true"><rect width="100" height="4"/><rect class="on" width="${(have / need * 100).toFixed(1)}" height="4"/></svg>
    <p class="muted">In your file: ${esc(readBack(csv).text)}</p></div></div>
  <div class="rep-help"><p><b>Ways to get there</b></p><ul>
    ${daily ? '<li><b>Export daily returns.</b> The same period, day by day, is enough for a report.</li>' : ''}
    <li><b>Test further back.</b> Run the same rules over earlier years, without changing them, and export again.</li>
    <li><b>Or wait.</b> If it is already running, there ${left === 1 ? 'is' : 'are'} ${wait}.</li></ul>
    <p>That is the least a report needs. A firm verdict takes at least a year of results after tuning stopped.</p>
    <div class="actions"><button type="button" class="primary" data-act="pick">Choose another file</button><button type="button" data-act="paste">Paste the numbers</button></div></div>`;
}
// A file that can't be checked ends with what would work and two ways to try again.
const helpHtml = () => `<div class="rep-help"><p><b>What Compass reads:</b> a date and that day's return on each line, a table of months and years, a plain list of returns, one row per closed trade with a close time and a profit, a QuantConnect result, or a trade list saved by TradingView or MetaTrader. CSV, Excel (.xlsx), OpenDocument (.ods), JSON and web page reports all work.</p>
  <pre>date,return\n2024-01-02,0.4%\n2024-01-03,-0.2%</pre>
  <div class="actions"><button type="button" class="primary" data-act="pick">Choose another file</button><button type="button" data-act="paste">Paste the numbers</button></div></div>`;
// A setting changed further up or down the page redraws a report that is out of sight. This says so, and leads there.
let jumpWatch = null;
function offerJump(moved) {
  const b = $('#repJump'), v = $('#result1 .verdict');
  jumpWatch?.disconnect(); b.hidden = true;
  if (!moved || !v || !('IntersectionObserver' in window)) return;
  const score = moved.moves.find(([l]) => l === 'Skill score');
  b.textContent = `Checked again: ${score ? `score ${score[1]} → ${score[2]}` : moved.moves.length ? 'the figures moved' : 'the verdict did not move'}. See the report`;
  // Once the report has been in view, the message has done its work.
  jumpWatch = new IntersectionObserver(([e], seen) => { b.hidden = e.isIntersecting; if (e.isIntersecting) seen.disconnect(); }, { rootMargin: '-80px 0px -40px 0px' });
  jumpWatch.observe(v);
}
let checkSeq = 0;
/** Says what is wrong with an answer right under it, or clears that. An answer that can't be used never costs the report. */
function fieldSays(el, text) {
  let p = el.parentElement.querySelector('.fld-bad');
  if (!text) { p?.remove(); el.removeAttribute('aria-invalid'); el.removeAttribute('aria-describedby'); return; }
  if (!p) { p = document.createElement('p'); p.className = 'fld-bad'; p.id = `bad-${el.name}`; p.setAttribute('role', 'alert'); el.after(p); }
  if (p.textContent !== text) p.textContent = text;
  el.setAttribute('aria-invalid', 'true'); el.setAttribute('aria-describedby', p.id);
}
function whatIsWrong(el) {
  const v = el.validity; if (v.valid) return '';
  if (v.rangeUnderflow) return `Enter ${el.min} or more.`;
  if (v.rangeOverflow) return `Enter ${el.max} or less.`;
  if (v.stepMismatch) return Number(el.step) === 1 ? 'Enter a whole number.' : 'Use fewer decimals.';
  return el.type === 'date' ? 'Enter a full date.' : 'Enter a number.';
}
const sayAll = (form, more = {}) => { for (const el of form.elements) if (el.name && el.type !== 'checkbox') fieldSays(el, whatIsWrong(el) || more[el.id]?.() || ''); };
/** The date tuning stopped can't come after the results end. It is set aside and said, and the record is still checked. */
function dateNotUsed(input, meta, end) {
  if (!meta.holdoutStart) return '';
  if (input.standIn) return 'These numbers came without dates, so the date you stopped tuning was not used.';
  return end && meta.holdoutStart > end ? `These results end on ${longDay(end)}, before the date you stopped tuning (${longDay(meta.holdoutStart)}), so that date was not used.` : '';
}
/** The four examples start without names. The first one picked is the visitor's guess: every card then says what it is. */
function unmask(card) {
  const all = card.parentElement, letter = (c) => c.querySelector('.ex-ask').textContent.slice(-1), name = letter(card), real = letter(all.querySelector('.good'));
  for (const x of all.children) { x.classList.toggle('on', x === card); x.setAttribute('aria-pressed', x === card); }
  if (all.classList.contains('told')) return;
  all.classList.add('told'); card.insertAdjacentHTML('beforeend', '<i class="ex-you">Your pick</i>');
  const fooled = { overfit: 'was only lucky', martingale: 'hides its big losses', peek: 'uses tomorrow’s prices' }[card.dataset.sample];
  $('#exLead .ex-q').textContent = fooled ? `Fooled. ${name} ${fooled}.` : `You spotted it. ${name} is the real one.`;
  $('#exLead .ex-hint span').textContent = fooled ? `The real edge was ${real}.` : 'The other three only look good.';
}
/** A visitor's own result must not stand under the words about their guess. */
function endGame() {
  for (const x of document.querySelectorAll('.ex')) { x.classList.remove('on'); x.removeAttribute('aria-pressed'); }
  const all = $('.exs.told'); if (!all) return;
  $('#exLead .ex-q').textContent = `The real edge was ${all.querySelector('.good .ex-ask').textContent.slice(-1)}.`;
  $('#exLead .ex-hint span').textContent = 'Press any of the four to see its report.';
}
async function check(input, meta, source, { stay = false, at = null } = {}) {
  let late = dateNotUsed(input, meta);
  // Stand-in dates are named as such wherever the record goes, and no real date can be set against them.
  if (input.standIn) meta = { ...meta, holdoutStart: undefined, name: `${(meta.name || 'Pasted returns').replace(/ \(stand-in dates\)$/, '')} (stand-in dates)` };
  if (input.account && !meta.accountSize) meta = { ...meta, accountSize: input.account }; // the balance the file itself gives
  if (!stay && !at) endGame();
  const out = $('#result1'), mine = ++checkSeq; out.classList.toggle('fresh', !stay);
  if (!stay) { offerJump(null); out.innerHTML = '<p class="muted">Checking…</p>'; }
  try {
    const { report: rep, end, series } = await run({ type: 'file', input, meta: input.standIn ? { ...meta, undated: true } : meta });
    if (mine !== checkSeq) return; // a newer check has started: its result is the one to show
    late ||= dateNotUsed(input, meta, end); if (late) meta = { ...meta, holdoutStart: undefined };
    if (source !== 'sample') fieldSays($('#mHoldout'), late);
    // No real date can be set against stand-in dates, so none is asked for.
    if (input.standIn && rep.ok) { const no = rep.steps.find((x) => x.id === 'holdout'); rep.steps = rep.steps.filter((x) => x !== no); rep.improve = rep.improve?.filter((x) => x !== no?.text); }
    const moved = stay && last ? whatMoved(last.report, rep, { ...last.meta, every: EVERY[last.input.standIn?.every] }, { ...meta, every: EVERY[input.standIn?.every] }) : null;
    const { dates = null, returns = null, bench = null } = series || {};
    // Asked about a trade log whose file gives no balance, and still asked when the size chosen could not have survived its losses.
    const sizes = ONE && source !== 'sample' && !input.account && !!(rep.fromTrades || (!rep.ok && meta.accountSize && last?.input === input && last.sizes));
    const same = last?.report?.ok && last.report.id === rep.id ? last : null, box = same && $('#certBox'); // the same report again keeps its certificate
    last = { input, meta, source, report: rep, returns, series, end, sizes, cert: same?.cert, at: performance.now() };
    if (!stay) triesSaid = false;
    // Not for a sample, which knows its own, nor when the file holds more versions than were entered.
    const ask = ONE && rep.ok && rep.verdict.key !== 'data' && source !== 'sample' && rep.meta.trials === (meta.trials || 1);
    const short = !rep.ok && !sizes && rep.reasons.length === 1 && rep.reasons[0].startsWith('Only ') && dates?.length ? shortfall(dates) : null;
    out.innerHTML = short ? shortHtml(short, input.csv, dates) : reportHtml(rep, { ask, sample: source === 'sample', size: (input.standIn && ONE ? askEvery(input.standIn.every) : '') + (sizes ? askAccount(rep.fromTrades?.accountSize ?? Number(meta.accountSize), !!meta.accountSize, !rep.ok, rep.stats?.fullMaxDrawdown) : '') });
    if (box) $('#result1 [data-act=badge]')?.closest('.actions').after(box);
    say(short ? `Not enough results yet: ${short.have} of ${short.need} ${short.freq} returns.` : !rep.ok ? 'This file could not be checked. The reasons are in the report.' : moved ? `${moved.what}. ${moved.moves.length ? moved.moves.map(([l, a, b]) => `${l} from ${a} to ${b}`).join(', ') : 'The verdict and the main figures did not move'}.` : `Report ready: ${rep.verdict.label}, skill score ${rep.score.score}.`);
    if (rep.ok && returns && dates?.length === returns.length) { drawGrowth(out, dates, returns, bench, rep.meta?.holdoutStart, rep.meta?.holdoutDeclared, rep.verdict.key === 'data' ? 0 : rep.meta?.trials || 1); }
    latestYears();
    if (moved) /* after the chart, so that it lands between the verdict and the chart */ (out.querySelector('.asks') || out.querySelector('.verdict')).insertAdjacentHTML('afterend', movedHtml(moved));
    const notes = [late, ...(input.notes || []), rep.fromTrades?.costNote, asideNote(rep.column, rep.ignored), marketNote(rep.column, rep.market), rep.running && `“${rep.column}” is a running total, so each period’s return was worked out from it.`, rep.factors && `“${rep.column}” was read as growth factors: 1.002 is a gain of 0.2%.`, rep.unit && `“${rep.column}” was read as ${rep.unit === 'bps' ? 'basis points: 25 is a gain of 0.25%' : 'log returns and turned into ordinary ones'}.`, hoursNote(rep.intraday)].filter(Boolean);
    if (notes.length) (out.querySelector('.rep-delta') || out.querySelector('.verdict')).insertAdjacentHTML('afterend', `<div class="rep-read"><b>How your data was read</b><ul>${notes.map((n) => `<li>${esc(n)}</li>`).join('')}</ul></div>`);
    if (!rep.ok && !sizes && !short) out.insertAdjacentHTML('beforeend', helpHtml());
    // Percents with nothing to say so are the commonest wrong unit: offer to read them that way, never do it unasked.
    const pc = rep.ok && !rep.fromTrades && rep.flags.some((f) => /^(extreme|benchmark-units)$/.test(f.id)) && asPercents(input.csv, rep.meta.frequency === 'daily');
    if (pc) (out.querySelector('.rep-read') || out.querySelector('.verdict')).insertAdjacentHTML('afterend', `<div class="rep-read rep-fix"><b>Are these percents?</b><p>A typical move in “${esc(pc.names[0])}” is ${num(pc.typical)}. Read as it stands, that is ${pct(pc.typical, 0)}. If you meant ${num(pc.typical)}%, there is no need to change the file.</p><button type="button" class="btn sm primary" data-act="percents">Yes, read them as percents</button></div>`);
    reveal(out);
    offerJump(moved);
    if (rep.ok && returns) { buildCloud(returns, bench); const tag = $('#cloudTag'); if (tag) tag.innerHTML = source === 'sample' ? 'Sample <span class="sim-stamp" style="height:16px">SIMULATED</span>' : esc(meta.name || 'Your file'); }
    if (!stay) (at || out).scrollIntoView({ behavior: reduced() ? 'auto' : 'smooth', block: 'start' });
  } catch (e) {
    if (mine !== checkSeq) return;
    say('This file could not be checked.');
    out.innerHTML = `<div class="flag">Could not check this file: ${esc(e.message)}</div>`;
  }
}
async function onReportAction(act) {
  if (!last?.report?.ok) return;
  const rep = last.report;
  const slug = (rep.meta.name || 'strategy').replace(/[^a-z0-9]+/gi, '-').toLowerCase();
  if (act === 'json') { const { evidence, ...rest } = rep; download(`compass-verify-${slug}.json`, JSON.stringify({ ...rest, years: evidence.years }, null, 2), 'application/json'); }
  if (act === 'md') { download(`compass-verify-${slug}.md`, markdown(rep, { simulated: last.source === 'sample' }), 'text/markdown'); }
  if (act === 'copy') {
    const text = shareText(rep, { simulated: last.source === 'sample', url: location.origin });
    if (await navigator.clipboard?.writeText(text).then(() => true, () => false)) return toast('Result copied. Paste it anywhere.');
    // Refused (no permission, or an old browser): show the words, selected, so they can still be taken.
    let box = $('#copyText');
    if (!box) { box = Object.assign(document.createElement('textarea'), { id: 'copyText', rows: 7, readOnly: true }); box.setAttribute('aria-label', 'The result, to copy'); $('#result1 [data-act=copy]').closest('.actions').after(box); }
    box.value = text; box.focus(); box.select(); return toast('Copying was blocked. The text is selected for you.');
  }
  if (act === 'print') {
    setForPrint(rep); window.print();
  }
  if (act === 'register') {
    if (!last.returns) return toast('Registering needs the original returns.');
    const rec = register(rep, last.returns, { name: rep.meta.name, today: today() });
    // The same strategy is tracked once: a second copy would split its live record in two, or replace it.
    const all = loadTracks(), had = Object.values(all).find((x) => sameStrategy(x, rec));
    if (had) toast(`Already tracked since ${had.registeredAt}. Its record is unchanged.`);
    else { all[rec.id] = rec; saveTracks(all); gone.delete(rec.id); renderTracks(); toast('Now tracking. Add new returns here as they happen.'); }
    if ($('#track').matches('details')) $('#track').open = true;
    $('#track').scrollIntoView({ behavior: reduced() ? 'auto' : 'smooth' });
  }
  if (act === 'badge') return sign();
  if (act === 'certlink' || act === 'certcode') {
    const { cert, badge } = last.cert, link = act === 'certlink';
    const ok = await navigator.clipboard?.writeText(link ? cert : `[![Compass Verify](${badge})](${cert})`).then(() => true, () => false) ?? false;
    toast(!ok ? 'Copying was blocked. Open the certificate and copy its address instead.' : link ? 'Link copied. Anyone who opens it can check the signature.' : 'Badge copied. Paste it into a README.');
  }
}
/** A certificate is a link to keep, so it stays under the buttons. A tab opened after the server's answer can be blocked without a word. */
async function sign() {
  const mine = last, btn = () => $('#result1 [data-act=badge]');
  // Settling a field redraws the same report, and the answer must outlive that: it is put wherever the button is now.
  const put = (html) => {
    let box = $('#certBox');
    if (!box) { box = Object.assign(document.createElement('div'), { id: 'certBox', className: 'rep-read' }); box.setAttribute('role', 'status'); btn().closest('.actions').after(box); }
    box.innerHTML = html;
  };
  if (mine.signing) return;
  mine.signing = true; btn().setAttribute('aria-disabled', 'true'); put('<p class="muted">Signing…</p>');
  const { token, why } = await canSign() === false ? { why: 'Certificates are not switched on for this site yet. Your returns were not sent.' } : await certify(mine.input, mine.meta, mine.report, mine.series);
  mine.signing = false; btn()?.removeAttribute('aria-disabled');
  if (last?.report.id !== mine.report.id || !btn()) return; // another file was checked meanwhile
  if (!token) { put(`<p>${esc(why)}</p>`); return; }
  last.cert = { cert: `${location.origin}/report.html?t=${encodeURIComponent(token)}`, badge: `${location.origin}/api/verify?badge=${token}` };
  put(`<b>Your certificate is ready</b><p>Anyone with the link sees the verdict and the main figures, not your returns.</p>
    <div class="actions"><a class="btn primary" href="${esc(last.cert.cert)}" target="_blank" rel="noopener">Open certificate</a><button type="button" data-act="certlink">Copy link</button><button type="button" data-act="certcode">Copy badge for a README</button></div>`);
}

// ---------- batch ----------
let lastBatch = null, sortKey = null;
function readThresholds() {
  const f = new FormData($('#thresholds'));
  // A rule left empty is switched off: no minimum, or no maximum.
  const n = (k, off) => { const s = f.get(k), v = Number(s); return s !== '' && Number.isFinite(v) ? v : off; };
  return {
    thresholds: { minYears: n('minYears', 0), minScore: n('minScore', 0), minDsr: n('minDsr', 0) / 100, maxDrawdown: n('maxDrawdown', 100) / 100, maxPbo: n('maxPbo', 100) / 100 },
    trials: Math.max(1, Math.floor(n('trials', 1))),
    accountSize: (() => { const v = Number(f.get('accountSize')); return Number.isFinite(v) && v > 0 ? v : undefined; })(),
  };
}
let batchFilter = '';
// A file with nothing in it to judge is not a strategy that failed: it has no score, and is counted on its own.
const unchecked = (r) => !r.report.ok, unscored = (r) => unchecked(r) || noScore(r.report), verdictOf = (r) => (unchecked(r) ? { label: 'Not checked', tone: '' } : r.report.verdict);
const VERDICT_ORDER = { verified: 0, promising: 1, unproven: 2, under: 3, overfit: 4, data: 5 };
function batchVal(r, k) {
  const s = r.report.stats || {}, ft = r.report.fromTrades;
  return ({ id: r.id, verdict: VERDICT_ORDER[r.report.verdict.key], score: unscored(r) ? 1 : -r.report.score.score, acct: -(ft?.accountSize ?? -1), total: -(s.totalReturn ?? -9), sharpe: -(s.reportedSharpe ?? -9), sortino: -(s.sortino ?? -9), dd: s.fullMaxDrawdown ?? 9, pf: -(s.profitFactor ?? -1), trades: -(ft?.trades ?? -1), cut: -(s.haircut?.sharpe ?? -9), oos: -(s.oosSharpe ?? -9), dsr: -(s.dsr ?? -9), chal: -(s.challenge?.pass ?? -1), pass: r.screen.pass ? 0 : 1 })[k];
}
function batchRows(res) {
  let rows = [...res.rows];
  const q = batchFilter.trim().toLowerCase();
  if (q) rows = rows.filter((r) => `${r.id} ${verdictOf(r).label} ${r.screen.pass ? 'pass' : `fail ${r.screen.failed.join(' ')}`}`.toLowerCase().includes(q));
  if (sortKey) rows.sort(sortKey);
  return rows;
}
/** Why a file could not be checked, short enough for its row. The whole of it is in the report the row opens. */
function whyNot(r) {
  const [text] = plainProblem(r.report.reasons[0] || 'Open to see why'), [lead] = text.split(/: |(?<=\.) /);
  return (lead.length > 14 ? lead : text).replace(/\.$/, '');
}
function batchTbody(res) {
  return batchRows(res).map((r) => {
    const rep = r.report, s = rep.stats || {}, ft = rep.fromTrades, v = verdictOf(r);
    // A phone has no room for the verdict column, so it is said beside the rules, unless the reason there already says it.
    const said = r.screen.failed[0] === v.label ? '' : `<span class="v-in">${esc(v.label)}</span>`;
    // Columns follow the ranking: verdict, score and your rules first, then the numbers behind them.
    return `<tr data-id="${esc(r.id)}" tabindex="0"><td>${esc(r.id)}${ft ? ` <span class="tag" title="Read as a trade log: ${ft.trades} trades on a ${balanceText(ft.accountSize)} balance${ft.assumedAccount ? ' (assumed)' : ''}">trade log${ft.assumedAccount ? ', assumed size' : ''}</span>` : ''}</td>
      <td class="c-v"><span class="pill ${v.tone}">${esc(v.label)}</span></td><td class="n">${unscored(r) ? '—' : rep.score.score}</td>
      <td>${said}${unchecked(r) ? `<span class="muted">${esc(whyNot(r))}</span>` : r.screen.pass ? '<span class="pass">✓ pass</span>' : `<span class="fail">✗ ${esc(r.screen.failed[0] || '')}${r.screen.failed.length > 1 ? `<span class="r-n"> +${r.screen.failed.length - 1} more</span><span class="r-all">, ${esc(r.screen.failed.slice(1).join(', '))}</span>` : ''}</span>`}</td>
      <td class="n c-r ${s.totalReturn > 0 ? 'pos' : s.totalReturn < 0 ? 'neg' : ''}">${s.totalReturn == null ? '—' : `${s.totalReturn > 0 ? '+' : ''}${Math.round(s.totalReturn * 100).toLocaleString('en-US').replace('-', '−')}%`}</td>
      <td class="n c-x">${num(s.reportedSharpe)}</td><td class="n c-x"><b>${num(s.haircut?.sharpe)}</b></td><td class="n c-x">${num(s.sortino)}</td><td class="n c-x">${s.fullMaxDrawdown == null ? '—' : `${s.fullMaxDrawdown < 0.005 ? '' : '−'}${pct(s.fullMaxDrawdown, 0)}`}</td><td class="n c-x">${num(s.profitFactor)}</td>
      <td class="n c-x">${s.challenge ? pct(s.challenge.pass, 0) : '–'}</td><td class="n c-x c-tl">${ft ? balanceText(ft.accountSize) : '—'}</td><td class="n c-x c-tl">${ft ? ft.trades.toLocaleString('en-US') : '—'}</td></tr>`;
  }).join('');
}
function batchHtml(res) {
  return `<p><span id="bSum">${summaryHtml(res)}</span> <span class="muted b-hint">${res.rows.every((x) => !x.report.ok) ? `${touchFirst() ? 'Tap' : 'Click'} a row to see why.` : `Ranked by verdict, then skill score. ${touchFirst() ? 'Tap' : 'Click'} a column to sort, a row for its full report.`}</span></p>
  ${ONE ? `<p id="bWhy" class="muted small-note">${whyFailed(res)}</p><p class="muted small-note"><span id="bTried">${triedText(res)}</span> <button type="button" class="link b-hint" data-bact="tries">Change the number</button></p>` : ''}
  <p id="bLuck" class="small-note"${luckHtml(res) ? '' : ' hidden'}>${luckHtml(res)}</p>
  <div class="tbl-tools"><input type="search" id="bFilter" placeholder="Filter by name or verdict" aria-label="Filter results" value="${esc(batchFilter)}" />${ONE ? '' : `<span class="muted small-note">Profit factor and Sortino use daily returns. Luck-adjusted Sharpe = Harvey &amp; Liu haircut for the versions tried.</span>`}<span style="margin-left:auto"></span>${ONE ? '<button type="button" class="btn sm" data-bact="cols" aria-pressed="false">All columns</button>' : ''}<button type="button" class="btn sm" data-bact="csv">Export results (.csv)</button></div>
  <div class="tablewrap tall"><table class="sortable batch${res.rows?.some((x) => x.report?.fromTrades) ? '' : ' no-trades'}${ONE ? ' lite' : ''}"><thead><tr><th data-sort="id">Strategy</th><th class="c-v" data-sort="verdict">Verdict</th><th class="n" data-sort="score">Score</th><th data-sort="pass">Your rules</th><th class="n c-r" data-sort="total">Total return</th><th class="n c-x" data-sort="sharpe">Sharpe</th><th class="n c-x" data-sort="cut" title="Sharpe after correcting for the versions tried">Luck-adj. Sharpe</th><th class="n c-x" data-sort="sortino">Sortino</th><th class="n c-x" data-sort="dd">Max DD</th><th class="n c-x" data-sort="pf">Profit factor</th><th class="n c-x" data-sort="chal" title="Share of replays that pass the default prop-firm challenge (10% target, 5% daily, 10% total loss, 30 days)">Challenge</th><th class="n c-x c-tl" data-sort="acct">Account</th><th class="n c-x c-tl" data-sort="trades">Trades</th></tr></thead><tbody>
  ${batchTbody(res)}
  </tbody></table></div>
  <details class="rd-gloss"><summary>What do these columns mean?</summary><dl>
    <dt>Verdict</dt><dd>Compass's plain call on the strategy: passes, promising, unproven, under-performing or likely overfit.</dd>
    <dt>Score</dt><dd>A 0 to 100 skill score. Higher means more of the result looks like skill rather than luck.</dd>
    <dt>Your rules</dt><dd>Whether the strategy met the limits you set above. "Likely overfit +2 more" means that rule and two others were not met.</dd>
    <dt>Luck-adj. Sharpe</dt><dd>Sharpe (return for the risk taken) after shrinking it for how many versions were tried (the Harvey and Liu method). Trying many versions makes a lucky one look good, so this number is the fairer one.</dd>
    <dt>Max DD</dt><dd>Maximum drawdown: the biggest fall from a high point to a later low.</dd>
    <dt>Profit factor</dt><dd>Total winnings divided by total losses, from daily returns. Above 1 means winners outweighed losers.</dd>
    <dt>Challenge</dt><dd>How often resampled histories of this strategy would have passed a typical prop-firm challenge. A simulation, not a promise.</dd>
  </dl></details>
  <div id="batchDetail"></div>`;
}
/** How many tries each strategy is judged by. The same file checked on its own starts at one, so its verdict there can differ. */
function triedText(res) {
  const n = batchJob.set.trials, more = res.rows.some((r) => r.report.ok && r.report.meta.trials > n);
  return `Each is judged as ${n === 1 ? 'the only version tried' : `the best of ${n.toLocaleString('en-US')} versions tried`}.${more ? ' Files that hold more versions are judged by their own number.' : ''}`;
}
/** One line on why the rest failed: how many stopped at each rule, counting the first rule each one missed. */
function whyFailed(res) {
  const n = new Map(); for (const r of res.rows) if (!r.screen.pass && !unchecked(r)) n.set(r.screen.failed[0], (n.get(r.screen.failed[0]) || 0) + 1);
  return n.size ? `Main reasons for failing: ${[...n].sort((a, b) => b[1] - a[1]).map(([k, c]) => `${esc(k[0].toLowerCase() + k.slice(1))} (${c})`).join(', ')}.` : '';
}
/** Screening many at once is itself a search: how many would clear the luck check with no edge at all. */
function luckHtml(res) {
  const { thresholds: t } = batchJob.set, n = Math.round(luckyPasses(res.rows, t));
  if (!(t.minDsr > 0)) return '<strong>The luck check is off</strong>, so strategies with no edge at all can pass.';
  return n < 1 ? '' : `<strong>By luck alone, about ${n} of ${res.total} would clear your luck check</strong> with no edge at all.${res.passed && res.passed <= n ? ' No more than that pass here, so these passes prove little.' : ''} Raise “Min luck check %” to let fewer through.`;
}
function tally(res, was = null) {
  const bad = res.rows.filter(unchecked).length, n = res.total - bad;
  if (!n) return [bad === 1 ? 'This file could not be checked.' : 'None of these files could be checked.'];
  return [`${res.passed}`, ` of ${n} ${n === 1 ? 'strategy passes' : 'strategies pass'} your rules`, was != null && was !== res.passed ? `(was ${was})` : '', bad ? `${bad} file${bad === 1 ? '' : 's'} could not be checked.` : ''];
}
const summaryHtml = (res, was = null) => { const [lead, of, before, bad] = tally(res, was); return `<strong>${lead}</strong>${of ? `${of}${before && ` <span class="rep-was">${before}</span>`}.${bad && ` ${bad}`}` : ''}`; };
const summaryText = (res, was = null) => { const [lead, of, before, bad] = tally(res, was); return of ? `${lead}${of}${before && ` ${before}`}.${bad && ` ${bad}`}` : lead; };
let batchJob = null, batchSeq = 0; // the strategies on screen, so that changed rules can judge them again
/** Judge the batch on screen again, in place: the sort, the filter and the open report stay as they are. */
function showAgain(rows) {
  const was = lastBatch.passed, open = $('#result2 tr.sel')?.dataset.id;
  lastBatch = { ...lastBatch, rows, passed: rows.filter((r) => r.screen.pass).length };
  redrawBatch(false);
  if (open) {
    [...$$('#result2 tr[data-id]')].find((tr) => tr.dataset.id === open)?.classList.add('sel');
    if ($('#batchDetail').childElementCount) openRow(open, false);
  }
  $('#bSum').innerHTML = summaryHtml(lastBatch, was); if ($('#bWhy')) { $('#bWhy').innerHTML = whyFailed(lastBatch); $('#bTried').textContent = triedText(lastBatch); }
  $('#bLuck').innerHTML = luckHtml(lastBatch); $('#bLuck').hidden = !$('#bLuck').innerHTML;
  say(summaryText(lastBatch, was));
}
function openRow(id, animate = true) {
  const row = lastBatch.rows.find((r) => r.id === id); if (!row) return;
  $('#batchDetail').innerHTML = `<div class="batch-head"><h3 tabindex="-1">${esc(row.id)}</h3><span><button type="button" class="btn sm" data-bact="full">Open the full check</button> <button type="button" class="btn sm" data-bact="list">Back to the list</button></span></div>${reportHtml(row.report)}`;
  // Saving, tracking and the form's fields belong to the full check: here their buttons would do nothing.
  $$('#batchDetail [data-rfold="save"]').forEach((b) => { b.nextElementSibling?.remove(); b.remove(); });
  $$('#batchDetail .actions, #batchDetail [data-act]').forEach((x) => x.remove());
  if (!animate) return;
  // The report opens below the whole table, off screen on most displays: bring it into view and say which one it is.
  const h = $('#batchDetail h3'); h.scrollIntoView({ block: 'start', behavior: reduced() ? 'auto' : 'smooth' }); h.focus({ preventScroll: true });
  reveal($('#batchDetail'));
}
/** Checks one strategy of the batch on its own, with the versions and account size it was screened with. */
function openFull(id) {
  const it = batchJob?.items.find((x) => x.id === id); if (!it) return;
  const { trials, accountSize } = batchJob.set, account = accountSize || it.meta?.accountSize;
  // Filled in as a sample's settings are, so the next file of your own gets your own settings back.
  fillFromSample({ name: batchJob.sample ? `${id} (simulated)` : id, trials: it.meta?.trials || trials });
  check({ ...(it.standIn ? undated(it.standIn.list) : { csv: it.csv }), ...(account ? { account } : {}) }, readMetaForm(), batchJob.sample ? 'sample' : 'file');
}
const verifyItems = (items, { thresholds, trials, accountSize }) => run({ type: 'batch', items: items.map((it) => ({ ...it, meta: { trials, ...(it.meta || {}), ...(accountSize ? { accountSize } : {}) } })), thresholds });
async function onRules() {
  if (!batchJob || !$('#thresholds').checkValidity()) return;
  const now = readThresholds(), sameData = now.trials === batchJob.set.trials && now.accountSize === batchJob.set.accountSize;
  // Still working on the first screen, or a setting that changes the figures themselves: check every strategy again.
  if (!lastBatch || !sameData) {
    if (!lastBatch) return screenMany(batchJob.items, batchJob.sample);
    const mine = ++batchSeq; batchJob.set = now;
    $('#bSum').textContent = `Checking ${batchJob.items.length} strategies again…`;
    try { const res = await verifyItems(batchJob.items, now); if (mine === batchSeq) showAgain(res.rows); }
    catch (e) { if (mine === batchSeq) $('#bSum').innerHTML = `<span class="fail">Could not check these again: ${esc(e.message)}</span>`; }
    return;
  }
  if (JSON.stringify(now.thresholds) === JSON.stringify(batchJob.set.thresholds)) return;
  batchJob.set = now;
  showAgain(lastBatch.rows.map((r) => ({ ...r, screen: screen(r.report, now.thresholds) })));
}
async function screenMany(items, sample = false) {
  const out = $('#result2'), set = readThresholds(), mine = ++batchSeq;
  batchJob = { items, set, sample }; lastBatch = null;
  out.innerHTML = `<p class="muted">Screening ${items.length} strategies…</p>`;
  const t0 = performance.now();
  try {
    const res = await verifyItems(items, set);
    if (mine !== batchSeq) return false;
    lastBatch = { ...res, at: performance.now() }; sortKey = null;
    out.innerHTML = batchHtml(lastBatch);
    out.dataset.ms = String(Math.round(performance.now() - t0));
    say(summaryText(res));
    return true;
  } catch (e) { if (mine === batchSeq) { out.innerHTML = `<div class="flag">Could not screen these files: ${esc(e.message)}</div>`; say('These files could not be screened.'); } }
}
const BATCH_MAX = 200;
const bareName = (n) => n.replace(/\.(csv|tsv|txt|json|jsonl|ndjson|xlsx|html?|xlsx\.html?)$/i, '');
let dropped = null; // the files on screen, kept so that a file's columns can be read the other way
/** `as` says, by file, whether its columns are 'many' strategies or versions of 'one'; without it the names decide. */
function filesToItems({ files, as }) {
  const items = [], reads = new Map(), names = new Set(), choices = [];
  // Rows are found by name, so a name used in two files is numbered: alpha, alpha (2).
  const add = (id, csv, account, standIn) => { let name = id; for (let k = 2; names.has(name); k++) name = `${id} (${k})`; names.add(name); items.push({ id: name, csv, ...(account || standIn ? { meta: { ...(account ? { accountSize: account } : {}), ...(standIn ? { undated: true } : {}) } } : {}), ...(standIn ? { standIn } : {}) }); };
  files.forEach(({ name, text, notes = [], account }, i) => {
    const whole = oneTable(text), cols = whole ? null : tidyColumns(text), how = cols && (as.get(i) || (cols.versions ? 'one' : 'many'));
    if (cols) choices.push({ i, name, names: cols.names, how });
    const many = how === 'many' ? cols : cols || whole ? null : tidyMany(text), one = many ? null : tidyFile(text);
    if (many) many.items.forEach((x) => add(x.id, x.csv)); else add(`${bareName(name)}${one.standIn ? ' (stand-in dates)' : ''}`, one.csv ?? text, account ?? one.account, one.standIn);
    for (const n of [...notes, ...((many || one).notes || [])]) reads.set(n, [...(reads.get(n) || []), name]);
  });
  const { items: own, repeated } = withoutRepeats(items);
  return { items: own.slice(0, BATCH_MAX), over: Math.max(0, own.length - BATCH_MAX), reads, choices, repeated };
}
/** Screen the dropped files, then say above the ranking what was left out, how the rest was read and what was assumed. */
async function screenDropped() {
  const { skipped, files } = dropped, { items, over, reads, choices, repeated } = filesToItems(dropped), out = $('#result2');
  if (!await screenMany(items)) return;
  const flag = (s) => `<div class="flag" style="margin:0 0 12px">${s}</div>`;
  out.insertAdjacentHTML('afterbegin',
    // Files that could not be read are named above the results, with what to do; the rest are screened as usual.
    (skipped.length ? flag(`Left out ${skipped.length} file${skipped.length === 1 ? '' : 's'} that could not be read: <ul class="reasons">${skipped.map((x) => `<li>${esc(x.what)}</li>`).join('')}</ul>${esc([...new Set(skipped.map((x) => x.how))].join(' '))}`) : '')
    + (repeated.length ? flag(`Left out ${repeated.length === 1 ? 'a strategy' : `${repeated.length} strategies`} with exactly the same results as another, so that ${repeated.length === 1 ? 'it doesn’t' : 'they don’t'} count twice: ${repeated.slice(0, 5).map(([a, b]) => `${esc(a)} (same as ${esc(b)})`).join(', ')}${repeated.length > 5 ? ` and ${repeated.length - 5} more` : ''}.`) : '')
    + (over ? flag(`Compass checks ${BATCH_MAX} strategies at a time. The first ${BATCH_MAX} are below; ${over} more ${over === 1 ? 'was' : 'were'} left out. Drop the rest as a separate file.`) : '')
    + choices.map(choiceHtml).join('') + readsHtml(reads, files.length));
}
/** A table with several return columns can mean two things, and the overfitting test only runs on versions. */
function choiceHtml({ i, name, names, how }) {
  const list = names.length > 4 ? `${names.slice(0, 3).join(', ')} and ${names.length - 3} more` : names.join(', ');
  const b = (v, s) => `<button type="button" data-cols="${i}:${v}" aria-pressed="${how === v}">${s}</button>`;
  return `<div class="colask"><p><strong>${esc(name)}</strong> has ${names.length} return columns: ${esc(list)}.</p>
    <div class="seg" role="group" aria-label="What the columns of ${esc(name)} are">${b('many', 'Different strategies')}${b('one', 'Versions of one strategy')}</div>
    <p class="muted">${how === 'many' ? 'Each column is ranked on its own. If you tried them all as versions of one idea, choose the other, so they are tested for overfitting together.' : `Only “${esc(names[0])}” is ranked. The others are used to test whether the best version was picked by luck.`}</p></div>`;
}
/** What the reader did to the files, above the ranking: a wrong date order would change every row below it. */
function readsHtml(reads, files) {
  if (!reads.size) return '';
  const where = (n) => (files === 1 ? '' : n.length === files ? ' (all files)' : n.length > 3 ? ` (${n.length} files)` : ` (${n.map(esc).join(', ')})`);
  return `<div class="rep-read"><b>How your ${files === 1 ? 'file was' : 'files were'} read</b><ul>${[...reads].map(([n, f]) => `<li>${esc(n)}${where(f)}</li>`).join('')}</ul></div>`;
}

// ---------- tracking (browser storage; records can be exported) ----------
const TKEY = 'compass-verify-tracks-v1';
// Every record, when the browser refused to store them (blocked, private or full): they stay on this page, which says so.
let unsaved = null;
function loadTracks() { if (unsaved) return unsaved; try { return JSON.parse(localStorage.getItem(TKEY)) || {}; } catch { return {}; } }
function saveTracks(all) { try { localStorage.setItem(TKEY, JSON.stringify(all)); unsaved = null; } catch { unsaved = all; } }
const signed = (v) => { const x = Math.abs(v * 100).toFixed(1); return `${x === '0.0' ? '' : v < 0 ? '−' : '+'}${x}%`; };
/** What one row of a record is called: a day, a week, or whatever its spacing makes it. */
const periodWord = (ppy) => (ppy > 200 ? 'day' : ppy > 40 && ppy < 60 ? 'week' : ppy === 12 ? 'month' : 'period');
/** Live results against what the backtest made likely, with the figures at the right-hand edge and the dates below. */
function bandHtml(b, rec) {
  if (!b.path.length) return '';
  const W = 600, H = 132, pts = [{ lo: 0, hi: 0, cum: 0 }, ...b.path], xs = pts.map((_, i) => (i / (pts.length - 1)) * W); // everything starts from nothing gained
  const all = pts.flatMap((p) => [p.lo, p.hi, p.cum]), lo = Math.min(...all), hi = Math.max(...all);
  const y = (v) => 8 + (1 - (v - lo) / (hi - lo || 1)) * (H - 16), at = (k, i) => `${xs[i].toFixed(1)},${y(pts[i][k]).toFixed(1)}`, along = (k) => pts.map((_, i) => at(k, i));
  const end = b.path.at(-1);
  // Labels sit level with what they name, and move apart when they would touch.
  const tags = [['hi', end.hi], ['now', end.cum], ['lo', end.lo]].map(([k, v]) => ({ k, v, y: y(v) })).sort((p, q) => p.y - q.y);
  for (let i = 1; i < tags.length; i++) tags[i].y = Math.max(tags[i].y, tags[i - 1].y + 17);
  const over = tags.at(-1).y - (H - 8); if (over > 0) for (let i = tags.length - 1, top = H - 8; i >= 0; i--, top -= 17) tags[i].y = Math.min(tags[i].y, top);
  return `<figure class="tband"><div class="tb-plot"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Live results added up: ${signed(end.cum)}. The backtest made ${signed(end.lo)} to ${signed(end.hi)} likely by now." data-anim><path class="ch-area" d="M${along('hi').join('L')}L${along('lo').reverse().join('L')}Z"/><line x1="0" x2="${W}" y1="${y(0).toFixed(1)}" y2="${y(0).toFixed(1)}"/><path class="ch-line" d="M${along('cum').join('L')}"/></svg>
    <div class="tb-ends" aria-hidden="true">${tags.map((t) => `<span class="${t.k}" style="top:${t.y.toFixed(0)}px">${signed(t.v)}</span>`).join('')}</div></div>
    <figcaption><span>${esc(longDay(rec.registeredAt))}</span><span class="tb-key"><span><i class="live"></i>Live results, added up</span> <span><i class="likely"></i>Likely range</span></span><span>${esc(longDay(end.date))}</span></figcaption></figure>`;
}
/** How rare a shortfall is, in words. Past 1 in 100 the exact figure would claim more than daily returns can support. */
const rare = (p) => (p < 0.01 ? 'Fewer than 1 in 100 strategies as good as the backtest would be this low by bad luck.' : `About 1 in ${p > 0.04 ? 20 : Math.round(1 / p / 10) * 10} strategies as good as the backtest would be this low by bad luck.`);
/** Where a tracked strategy stands, in words: what happened, against what was likely, and what to do about it. */
function trackSays(b, rec) {
  const word = periodWord(rec.periodsPerYear), n = (k) => `${k.toLocaleString('en-US')} ${word}${k === 1 ? '' : 's'}`, end = b.path.at(-1);
  const sofar = `After ${n(b.n)}, its results add up to ${signed(end.cum)}. The backtest made ${signed(end.lo)} to ${signed(end.hi)} likely by now.`;
  // Inside the range is not the same as proven: until the total is clear of luck, a strategy with no edge fits it as well.
  if (b.status === 'inside' && !b.beatsLuck) return ['Too close to call', `${sofar} A strategy with no edge could be here too. ${!b.clearAfter ? 'Keep adding results before relying on it.' : b.clearAfter > b.n ? `At the backtest’s pace, it takes about ${n(b.clearAfter)} in all to tell them apart.` : 'At the backtest’s pace, it would be clear of luck by now. Keep adding results before relying on it.'}`];
  return {
    'too-early': ['Too early to judge', `${sofar} Compass gives its answer after ${n(20)}: ${20 - b.n} to go.${b.lowOdds < 0.001 ? ' It is already far below that range, so check now for costs, missed trades or late prices.' : ''}`],
    inside: ['Keeping up with its backtest', `${sofar} That is also more than a strategy with no edge would usually make. Keep adding results: the longer it holds, the more it proves.`],
    above: ['Ahead of its backtest', `${sofar} A good stretch can be luck too, so change nothing and keep adding.`],
    below: ['Falling short of its backtest', `${sofar} Look first for costs, missed trades or late prices the backtest left out. If there are none, the edge is probably smaller than it looked. ${rare(b.lowOdds)}`],
  }[b.status];
}
// Removed records stay here until the page is left: a chained record cannot be typed in again, so removing one can be undone.
const gone = new Map();
function renderTracks() {
  const el = $('#trackList'); const all = Object.values(loadTracks());
  const undo = [...gone.values()].map((r) => `<div class="trackgone" data-gone="${esc(r.id)}"><span>Removed <strong>${esc(r.name)}</strong>${r.rows.length ? ` and its ${r.rows.length} live ${periodWord(r.periodsPerYear)}${r.rows.length === 1 ? '' : 's'}` : ''}. You can undo this until you leave the page.</span> <button type="button" class="btn sm" data-tundo>Undo<span class="visually-hidden"> removing ${esc(r.name)}</span></button></div>`).join('');
  const atRisk = unsaved && all.length ? '<div class="trackgone" role="alert" data-unsaved><span><strong>This browser is not keeping your records.</strong> Its storage is blocked or full, so closing this page loses the latest changes. Choose “Save a copy” first, and restore it next time.</span></div>' : '';
  // The browser may clear its storage, and another computer never had it: a saved copy can be brought back.
  const keep = `<div class="track-keep"><p>${atRisk ? 'Saved a record before?' : all.length ? 'Records stay in this browser, which can clear them. Save a copy now and then.' : 'Saved a record before?'}</p><div class="actions"><label class="abtn">Restore a saved record<input type="file" accept=".json,application/json" data-trestore class="sr" /></label></div></div>`;
  if (!all.length) { el.innerHTML = undo + '<div class="empty"><svg viewBox="0 0 120 40" aria-hidden="true"><path d="M4 30 L24 26 L40 28 L58 18 L74 20 L92 10" class="e-line"/><path d="M92 10 L116 4" class="e-dash"/><circle cx="92" cy="10" r="3" class="e-dot"/></svg><p><strong>Nothing tracked yet.</strong></p><p class="muted">Check a strategy above, then choose "Track this strategy forward". Every new result is chained to the last, so the record can\'t be quietly rewritten.</p><p><a class="btn sm ghost" href="#check">Check a strategy <span aria-hidden="true">↑</span></a></p></div>' + keep; return; }
  el.innerHTML = atRisk + undo + all.map((rec) => {
    const b = band(rec), said = b.n ? trackSays(b, rec) : null;
    const status = said ? `<div class="tsaid ${b.status === 'inside' && !b.beatsLuck ? 'close' : b.status}"><h3>${said[0]}</h3><p>${said[1]}</p></div>${bandHtml(b, rec)}
      <p class="muted tb-more">Sharpe (return for the risk taken): ${num(b.liveSharpe).replace('-', '−')} live, ${num(b.expectedSharpe).replace('-', '−')} in the unseen part of the backtest.</p>`
      : `<p style="margin:6px 0">Nothing added yet. Add each ${periodWord(rec.periodsPerYear)}’s return as it happens. After 20 ${periodWord(rec.periodsPerYear)}s, Compass says whether the strategy is keeping up with the unseen part of its backtest, which had a Sharpe (return for the risk taken) of ${num(b.expectedSharpe).replace('-', '−')}.</p>`;
    return `<div class="trackcard" data-track="${esc(rec.id)}">
      <div style="display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap"><strong>${esc(rec.name)}</strong><span class="muted">Since ${esc(longDay(rec.registeredAt))} · ${esc(rec.report?.label || '')} ${rec.report?.label === 'Data problem' ? '' : rec.report?.score ?? ''} · ${b.chainOk ? '<span class="pass nw">record intact ✓</span>' : '<span class="fail nw">record was changed ✗</span>'}</span></div>
      ${status}
      <div class="actions">
        <label class="abtn primary">Add new returns<input type="file" accept=".csv,.tsv,.txt,.xlsx,.ods,.htm,.html,.json,.jsonl,.zip,.gz" data-append class="sr" /></label>
        <button type="button" data-tpaste aria-expanded="false">Paste returns</button>
        <button type="button" data-texport>Save a copy</button>
        <button type="button" data-tdelete>Remove</button>
      </div>
      <div class="paste trackpaste" hidden>
        <label for="tp-${esc(rec.id)}">Paste ${rec.balance ? 'your new closed trades, or ' : ''}a date and a return on each line, for ${esc(rec.name)}</label>
        <textarea id="tp-${esc(rec.id)}" rows="4" wrap="off" spellcheck="false" autocomplete="off" autocapitalize="off" placeholder="${today()}   0.4%"></textarea>
        <p class="paste-read bad" role="status" hidden></p>
        <div class="paste-go"><button type="button" class="btn sm primary" data-tread>Read these returns</button></div>
      </div></div>`;
  }).join('') + keep;
}
/** A file that was refused says why where it was given, and stays until it is closed: a passing message is easily missed. */
function refuse(host, title, why) {
  host.querySelector('.trackask')?.remove(); $('#vtoast').hidden = true; // an older message would cover this one
  host.insertAdjacentHTML('beforeend', `<div class="trackask rep-read refused" tabindex="-1" role="group" aria-label="${title}"><b>${title}</b><p>${esc(why)}</p><div class="actions"><button type="button" data-tclose>Close</button></div></div>`);
  const box = host.querySelector('.trackask'); box.scrollIntoView({ behavior: reduced() ? 'auto' : 'smooth', block: 'nearest' }); box.focus({ preventScroll: true }); say(`${title} ${why}`);
}
async function onTrackAction(e) {
  if (e.target.closest('[data-tclose]')) { const host = e.target.closest('.trackask').parentElement; e.target.closest('.trackask').remove(); return host.querySelector('[data-append], [data-trestore]')?.focus(); }
  if (e.target.closest('[data-tundo]')) {
    const id = e.target.closest('[data-gone]').dataset.gone, rec = gone.get(id), all = loadTracks();
    all[id] = rec; gone.delete(id); saveTracks(all); renderTracks();
    document.querySelector(`[data-track="${CSS.escape(id)}"] [data-texport]`)?.focus();
    return toast(`${rec.name} is back, with its whole record.`);
  }
  const card = e.target.closest('[data-track]'); if (!card) return;
  const all = loadTracks(); const rec = all[card.dataset.track]; if (!rec) return;
  if (e.target.closest('[data-tpaste]')) {
    const box = card.querySelector('.trackpaste'); box.hidden = !box.hidden;
    e.target.closest('[data-tpaste]').setAttribute('aria-expanded', String(!box.hidden));
    if (!box.hidden) box.querySelector('textarea').focus();
    return;
  }
  if (e.target.closest('[data-tread]')) {
    const said = card.querySelector('.trackpaste .paste-read'), got = readLive(card.querySelector('textarea').value, rec);
    said.hidden = !got.error; said.textContent = got.error || '';
    // Two columns with no names are what the box asks for: nothing to report about that.
    if (got.error) card.querySelector('.trackask')?.remove(); else askLive(card, rec, { ...got, notes: got.notes.filter(worthSaying) });
    return;
  }
  if (e.target.closest('[data-tadd], [data-tcancel]')) {
    if (e.target.closest('[data-tadd]')) addLive(rec.id, toAdd.get(rec.id)?.rows || [], toAdd.get(rec.id)?.balance); else { toAdd.delete(rec.id); card.querySelector('.trackask').remove(); }
    return document.querySelector(`[data-track="${CSS.escape(rec.id)}"] [data-append]`)?.focus();
  }
  if (e.target.matches('[data-texport]')) download(`compass-record-${(rec.name || '').replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase() || 'strategy'}.json`, JSON.stringify(rec, null, 2), 'application/json');
  if (e.target.matches('[data-tdelete]')) { delete all[rec.id]; gone.set(rec.id, rec); $('#vtoast').hidden = true; saveTracks(all); renderTracks(); document.querySelector(`[data-gone="${CSS.escape(rec.id)}"] [data-tundo]`)?.focus(); }
}
/** Puts a saved copy back, unless what is here already is as good or better. */
function restore(text) {
  const { record, error } = readRecord(text);
  if (error) { const box = $('#track'); if (box.matches('details')) box.open = true; return refuse(document.querySelector('.track-keep'), 'Nothing was restored.', error); }
  document.querySelector('.track-keep .trackask')?.remove();
  const all = loadTracks(), { record: kept, state } = mergeRecord(all[record.id], record), n = `${record.rows.length} live result${record.rows.length === 1 ? '' : 's'}`;
  if (state === 'new' || state === 'longer') { all[record.id] = kept; gone.delete(record.id); saveTracks(all); }
  renderTracks();
  const box = $('#track'); if (box.matches('details')) box.open = true;
  const card = document.querySelector(`[data-track="${CSS.escape(record.id)}"]`); card.tabIndex = -1; card.scrollIntoView({ behavior: reduced() ? 'auto' : 'smooth', block: 'center' }); card.focus({ preventScroll: true });
  toast({ new: `${record.name} is back, with ${n}.`, longer: `${record.name} now has the saved copy’s ${n}.`, same: 'This copy and the record here are the same.', older: 'The record here has newer results, so it was kept.', split: 'The record here has different results, so it was kept. To use the copy, remove this one first.' }[state]);
}
async function onTrackFile(e) {
  if (e.target.matches('[data-trestore]')) { const f = e.target.files?.[0]; e.target.value = ''; if (f) restore(f.size > 20e6 ? '' : await f.text()); return; }
  if (!e.target.matches('[data-append]')) return;
  const card = e.target.closest('[data-track]'); const all = loadTracks(); const rec = all[card.dataset.track];
  const file = e.target.files?.[0]; if (!file || !rec) return;
  e.target.value = ''; // so the same file, put right, can be chosen again
  const { files, notes: found, bad } = await opened([file]); if (bad.length) return refuse(card, 'Nothing was added.', `${bad[0].what} ${bad[0].how}`);
  if (files.length > 1) return refuse(card, 'Nothing was added.', `“${file.name}” holds ${files.length} files. Add the one with this strategy’s new returns.`);
  const { text, notes = [], account, error } = await readText(files[0]); if (error) return refuse(card, 'Nothing was added.', `${error.what} ${error.how}`);
  const got = readLive(text, rec, account); if (got.error) return refuse(card, 'Nothing was added.', got.error);
  got.notes.unshift(...found, ...notes);
  // A chained row can't be corrected later. When the file had to be interpreted, say how, and add it only on a yes.
  // Nor when nothing in it counts: a passing message is easily missed, and the reason is worth reading.
  if (!got.notes.length && !got.need && append(rec, got.rows).added) return addLive(rec.id, got.rows);
  askLive(card, rec, got);
}
/** A mistyped year can't be taken back once it is chained, and would shut out every later result. A day's grace covers time zones. */
function fromFuture(dates) {
  const limit = new Date(Date.parse(`${today()}T00:00Z`) + 864e5).toISOString().slice(0, 10), late = dates.filter((d) => d > limit).sort();
  return late.length ? `${late.length === 1 ? 'One result is' : `${late.length.toLocaleString('en-US')} results are`} dated after today, from ${longDay(late[0])}. Check the year, then add them again.` : '';
}
/** Why results at another pace than the backtest's can't be added, and what to do instead. */
function paceSays(rec, rows) {
  const p = wrongPace(rec, rows), word = periodWord(rec.periodsPerYear), each = { day: 'daily', week: 'weekly', month: 'monthly' }[word]; if (!p) return '';
  return p.slow ? `This strategy was checked on ${each} returns, but these are ${p.slow} or more days apart. Add its ${each} returns. If you only have these, check the strategy on returns like them and track that.`
    : `This strategy was checked on ${each} returns, but ${longDay(p.fast[0])} and ${longDay(p.fast[1])} are too close together. Add one result for each ${word}.`;
}
/** Live returns from a file's or a box's text: { rows, notes } or { error }. One new day on its own is enough. */
function readLive(text, rec, account) {
  const t = tidy(text); if (t.error) return { error: `${t.error.what} ${t.error.how}` };
  if (isTradeLog(t.csv)) return liveTrades(t, rec, account);
  // The checker wants two rows or more. A single day is read beside a copy of itself, and only the real one is kept.
  const lines = t.csv.split('\n').filter((l) => l.trim()), one = lines.length === 2 && /^"?\d{4}-\d\d-\d\d"?,/.test(lines[1]);
  if (one) lines.push(lines[1].replace(/\d{4}-\d\d-\d\d/, (d) => new Date(Date.parse(`${d}T00:00Z`) + 864e5).toISOString().slice(0, 10)));
  let p; try { p = parseReturnsCsv(one ? lines.join('\n') : t.csv); } catch (err) { return { error: err.message }; }
  if (one && p.strategy.kind === 'equity') return { error: 'One balance is not a return. Add the day’s return, or two days of balances.' };
  const rows = p.dates.map((d, i) => ({ date: d, r: p.strategy.r[i] })).slice(0, one ? 1 : undefined);
  const late = fromFuture(rows.map((r) => r.date)); if (late) return { error: late };
  const pace = paceSays(rec, rows); if (pace) return { error: pace };
  if (p.blanks) t.notes.push(blankNote(p));
  // Balances give one return fewer than there are days: say so when the day without one is new to the record.
  const first = p.strategy.kind === 'equity' ? lines.map((l) => l.match(/^"?(\d{4}-\d\d-\d\d)/)?.[1]).filter(Boolean).sort()[0] : '';
  if (first > lastDay(rec)) t.notes.push(`${longDay(first)} is only the starting point, so it has no return of its own. If you have an earlier figure, cancel and include it.`);
  return { rows, notes: t.notes };
}
const lastDay = (rec) => rec.rows.at(-1)?.date ?? rec.lastDate;
/** Closed trades for a tracked strategy, on the balance its record has reached. A record without one asks for it (need). */
function liveTrades(t, rec, account) {
  const lines = t.csv.split('\n').filter((l) => l.trim()), one = lines.length === 2; if (one) lines.push(lines[1]); // the reader wants two trades or more
  let list, x; try { x = tradesToReturnsCsv(lines.join('\n'), { accountSize: 1e15 }); list = x.list.slice(0, one ? 1 : undefined); } catch (err) { return { error: err.message }; }
  const late = fromFuture(list.map((t) => t.d)); if (late) return { error: late };
  // How much of a running total was made on its first day can't be told without the total before it, and a wrong day can't be taken back.
  if (x.runningFrom > lastDay(rec)) return { error: `“${x.profitColumn}” is a running total, and this one starts on ${longDay(x.runningFrom)}, after the last recorded day. Include the total from ${longDay(lastDay(rec))} or before, so the first new profit can be worked out.` };
  if (!rec.balance) return { list, notes: t.notes, need: true, account, rows: [] };
  return onBalance(rec, list, rec.balance, t.notes);
}
function onBalance(rec, list, balance, notes) {
  const x = tradesToLive(rec, list, balance), money = balanceText, n = (k, w) => `${k.toLocaleString('en-US')} ${w}${k === 1 ? '' : 's'}`;
  if (x.wiped) return { error: `These trades lose more than the ${money(balance)} in the account, on ${longDay(x.wiped)}. Check that they belong to this strategy.` };
  if (!x.rows.length) return { error: 'There is no trade here from after the last recorded day.' };
  const pace = paceSays(rec, x.rows); if (pace) return { error: pace };
  return { rows: x.rows, balance: x.to, notes: [...notes, `Read as closed trades: the balance goes from ${money(x.from)} to ${money(x.to)}.`,
    ...(x.quiet ? [`${n(x.quiet, rec.periodsPerYear === 365 ? 'day' : 'weekday')} without a trade before the first one here ${x.quiet === 1 ? 'counts' : 'count'} as 0%. If trades are missing, cancel and add them all in one file.`] : []),
    ...(x.old ? [`${n(x.old, 'trade')} from before then ${x.old === 1 ? 'is' : 'are'} left out.`] : [])] };
}
/** Why results are left out: a record only counts what came after it began. */
function tooEarly(rec, skipped, added) {
  const who = !added ? (skipped === 1 ? 'this result is' : 'all of these are') : `${skipped.toLocaleString('en-US')} ${skipped === 1 ? 'is' : 'are'}`, then = added ? ' and will be skipped' : '';
  if (rec.rows.length) return `This record already runs to ${longDay(rec.rows.at(-1).date)}, and ${who} from that day or earlier${then}.`;
  const began = rec.registeredAt > rec.lastDate;
  return `${began ? 'This record began on' : 'The backtest ran to'} ${longDay(began ? rec.registeredAt : rec.lastDate)}, and ${who} from that day or earlier${then}. Only later results count, because earlier ones could have been seen while the strategy was built.`;
}
/** Shows what was read, and what would be skipped, before anything joins the chain. */
function askLive(card, rec, { rows, notes, balance, need, list, account }) {
  if (need) {
    card.querySelector('.trackask')?.remove();
    card.insertAdjacentHTML('beforeend', `<form class="trackask rep-read" novalidate><label for="tb-${esc(rec.id)}"><b>What was the balance before the first new trade?</b></label><p>These are trades in money. This record has no balance yet, and needs one to turn them into returns.</p><input id="tb-${esc(rec.id)}" type="number" min="0" step="any" inputmode="decimal" value="${account || ''}" /><p class="paste-read bad" role="status" hidden></p><div class="actions"><button type="submit" class="primary">Use this balance</button><button type="button" data-tcancel>Cancel</button></div></form>`);
    const form = card.querySelector('.trackask'), box = form.querySelector('input'); box.focus();
    form.addEventListener('submit', (e) => {
      e.preventDefault(); const v = Number(box.value), got = v > 0 && v < 1e12 ? onBalance(rec, list, v, notes) : { error: 'Enter a balance above zero.' }, said = form.querySelector('.paste-read');
      said.hidden = !got.error; said.textContent = got.error || ''; if (got.error) box.focus(); else askLive(card, rec, got);
    });
    return;
  }
  const day = (d) => new Date(`${d}T00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
  const { added, skipped } = append(rec, rows), dates = rows.map((r) => r.date).sort();
  const named = balance ? rows.filter((r) => r.r) : rows; // of trades, the days that had one
  const shown = named.slice(0, 3).map((r) => `${day(r.date)}: ${r.r > 0 ? '+' : ''}${pct(r.r, 2)}`).join(', ');
  const all = [...(shown && added ? [`${shown}${named.length > 3 ? ` and ${named.length - 3} more` : ''}.`] : []), ...notes, ...(skipped ? [tooEarly(rec, skipped, added)] : [])];
  toAdd.set(rec.id, { rows, balance }); card.querySelector('.trackask')?.remove();
  card.insertAdjacentHTML('beforeend', `<div class="trackask rep-read" tabindex="-1" role="group" aria-label="Check before adding"><b>${rows.length} period${rows.length === 1 ? '' : 's'}, ${day(dates[0])}${rows.length === 1 ? '' : ` to ${day(dates.at(-1))}`}. ${added ? 'Is that right?' : 'Nothing new to add.'}</b><ul>${all.map((n) => `<li>${esc(n)}</li>`).join('')}</ul>${added ? "<p>Added results can't be changed later.</p>" : ''}<div class="actions">${added ? '<button type="button" class="primary" data-tadd>Add to the record</button>' : ''}<button type="button" data-tcancel>${added ? 'Cancel' : 'Close'}</button></div></div>`);
  card.querySelector('.trackask').focus();
}
const toAdd = new Map(); // live returns read from a file, until they are agreed to
function addLive(id, rows, balance) {
  const all = loadTracks(), rec = all[id]; if (!rec) return;
  const { record, added, skipped } = append(rec, rows);
  if (!checkChain(record)) return toast('This record was changed outside Compass, so nothing was added.');
  if (added && balance) record.balance = balance; // where the next trades start from
  all[id] = record; toAdd.delete(id); saveTracks(all); renderTracks();
  toast(`Added ${added} new ${periodWord(rec.periodsPerYear)}${added === 1 ? '' : 's'}${skipped ? `; skipped ${skipped} dated on or before the last one recorded` : ''}.`);
}

// ---------- reading a file ----------
// Files are read from their bytes, so the usual ways spreadsheets and trading platforms save text all work: UTF-8
// (with or without a byte-order mark), UTF-16 (Excel's "Unicode text" and some platform exports) and the older
// Windows-1252 (a "£" or "€" that isn't UTF-8). Excel workbooks and reports saved as web pages are opened too
// (report-file.js). Anything else that isn't text, such as a PDF, gets a plain reason and what to do instead.
const CSV_HOW = 'Compass reads dates with daily returns, or one row per closed trade with a close time and a profit.';
/** { text, notes?, account? } or { error: { what, how } }. */
/**
 * Files as they were before they were packed: a ZIP or gzip file gives what is inside it. When only one file in a ZIP holds results,
 * that is the one, and `notes` says so; when several do, all of them are given. `bad` says which could not be opened, and why.
 */
async function opened(list) {
  const files = [], notes = [], bad = [];
  for (const f of list) {
    const got = f.size > 60e6 ? null : await unpack(new Uint8Array(await f.arrayBuffer()), f.name); if (!got) { files.push(f); continue; }
    if (got.error) {
      bad.push({ what: `“${f.name}” ${{ locked: 'is locked with a password.', large: 'is too large once unpacked.', damaged: 'could not be unpacked. It may be damaged.', tar: 'is a packed folder (.tar.gz).', empty: 'is a ZIP file with nothing inside that Compass reads.' }[got.error]}`,
        how: got.error === 'empty' ? CSV_HOW : got.error === 'large' ? 'Export a shorter period, or only the list of trades.' : 'Unpack it on your device, and drop the file inside.' });
      continue;
    }
    const inside = got.files.map((x) => new File([x.bytes], x.name)), good = [];
    if (inside.length > 1) for (const x of inside) {
      try { const r = await readText(x), t = r.error ? r : tidyFile(r.text); if (!t.error && (t.standIn || parseReturnsCsv(t.csv))) good.push(x); } catch { /* no results in it */ }
    }
    if (inside.length > 1 && good.length === 1) { const n = inside.length - 1; notes.push(`“${good[0].name}” was read from “${f.name}”. Compass found no results in ${n === 1 ? 'the other file' : `the ${n} other files`} there.`); files.push(good[0]); } else files.push(...inside);
  }
  return { files, notes, bad };
}
async function readText(file) {
  const b = new Uint8Array(await file.arrayBuffer()), name = `“${file.name}”`;
  const starts = (...sig) => sig.every((x, i) => b[i] === x);
  const fail = (what, how) => ({ error: { what: `${name} ${what}`, how: `${CSV_HOW} ${how}` } });
  const exportCsv = 'Export your returns or trade history as CSV and drop that file.';
  if (b.length > 60e6) return fail('is larger than 60 MB.', 'Export a shorter period, or only the list of trades.');
  if (starts(0x50, 0x4B, 0x03, 0x04) || starts(0x50, 0x4B, 0x05, 0x06)) {
    let sheets; try { sheets = await workbookSheets(b); } catch (e) { return e.message === 'locked' ? fail('is locked with a password.', 'Save it without the password, and drop that file.') : fail('is a workbook that could not be opened. It may be damaged, or too large.', 'Save the sheet as CSV (comma-separated) and drop that file.'); }
    if (!sheets) return /\.(odt|numbers|xlsb|docx|pptx)$/i.test(file.name) ? fail('is a kind of document Compass can’t open.', 'Save the table as an Excel workbook (.xlsx) or as CSV, and drop that file.') : fail('is a packed file that could not be opened, and not an Excel workbook.', 'Unzip it, and drop the file inside.');
    return fromTables(sheets) || bareSheet(sheets) || fail('is a workbook, but none of its sheets has a column of dates with figures beside it, or a list of closed trades.', 'Drop the workbook that holds them.');
  }
  if (starts(0xD0, 0xCF, 0x11, 0xE0, 0xA1, 0xB1, 0x1A, 0xE1)) return /\.xlsx$/i.test(file.name) ? fail('is locked with a password.', 'Save it without the password, and drop that file.') : fail('is an older Office file, such as an Excel 97–2003 workbook (.xls), not text.', 'Save the sheet as CSV (comma-separated) and drop that file.');
  if (starts(0x25, 0x50, 0x44, 0x46)) return fail('is a PDF, not text.', exportCsv);
  if (starts(0x89, 0x50, 0x4E, 0x47) || starts(0xFF, 0xD8, 0xFF) || starts(0x47, 0x49, 0x46, 0x38)) return fail('is a picture, not text.', exportCsv);
  let enc = 'utf-8';
  if (starts(0xFF, 0xFE)) enc = 'utf-16le';
  else if (starts(0xFE, 0xFF)) enc = 'utf-16be';
  else {
    // UTF-16 without a byte-order mark: in plain text, every other byte is zero. Any other zero byte means binary.
    const n = Math.min(b.length, 4096); let ev = 0, od = 0;
    for (let i = 0; i < n; i++) if (b[i] === 0) { if (i % 2) od++; else ev++; }
    if (n >= 8 && od > n * 0.3 && ev < n * 0.02) enc = 'utf-16le';
    else if (n >= 8 && ev > n * 0.3 && od < n * 0.02) enc = 'utf-16be';
    else if (ev + od) return fail('is not a text file.', exportCsv);
  }
  let text;
  if (enc !== 'utf-8') text = new TextDecoder(enc).decode(b);
  else { try { text = new TextDecoder('utf-8', { fatal: true }).decode(b); } catch { text = new TextDecoder('windows-1252').decode(b).replace(/^\u00EF\u00BB\u00BF/, ''); } }
  if (/^\s*<(!doctype|html|\?xml|head|body|table)\b/i.test(text)) return fromTables([htmlRows(text)]) || monthTable(htmlRows(text)) || fail('is a web page without a list of closed trades or a table of monthly returns that Compass can read.', 'In MetaTrader, set the language to English and save the report with its table of deals, or export the trades as CSV.');
  if (/^\s*\{/.test(text)) { const q = leanResult(text), c = q.error && fromCode(text); return c ? c : q.error ? { error: { what: `${name}: ${q.error.what}`, how: q.error.how } } : { text: q.csv, notes: q.notes }; }
  return fromCode(text) || { text };
}
/** Show why a file could not be read, in the same box as any other data problem. */
function unreadable(out, { what, how }) {
  out.innerHTML = reportHtml({ ok: false, reasons: [what, how] }) + (out.id === 'result1' ? helpHtml() : '');
  if (out.id === 'result1') offerJump(null);
  out.scrollIntoView({ behavior: reduced() ? 'auto' : 'smooth', block: 'start' });
}

// ---------- wiring ----------
function wireDrop(zone, input, picker, onFiles) {
  zone.addEventListener('click', (e) => { if (e.target === zone || e.target.closest('p')) input.click(); });
  picker.addEventListener('click', (e) => { e.stopPropagation(); input.click(); });
  input.addEventListener('change', () => { if (input.files?.length) onFiles([...input.files]); input.value = ''; });
  zone.addEventListener('dragover', (e) => { e.preventDefault(); zone.classList.add('over'); });
  zone.addEventListener('dragleave', () => zone.classList.remove('over'));
  zone.addEventListener('drop', (e) => { e.preventDefault(); zone.classList.remove('over'); const f = [...(e.dataTransfer?.files || [])]; if (f.length) onFiles(f); });
}
// Beside a sentence that already gives the count, the unit and the dates, these two add nothing; the report keeps them.
const worthSaying = (n) => !/^There was no row of column names|^“strategy” was read as percents/.test(n);
// Pasting: the same check without a file. The box says how the cells were read before anything is checked, so a wrong
// date order or a percent taken for a decimal is caught by the person who knows the numbers.
const asideNote = (column, names) => (names?.length ? `“${column}” was judged. ${names.map((n) => `“${n}”`).join(', ').replace(/, (?=[^,]*$)/, ' and ')} ${names.length === 1 ? 'was not used, and does not count as a version' : 'were not used, and do not count as versions'} you tried.` : '');
const hoursNote = (rows) => (rows ? `The file has several rows a day, so its ${rows.toLocaleString('en-US')} rows were combined into daily returns.` : '');
const marketNote = (column, name) => (name ? `“${column}” was judged. “${name}” was read as the market’s own returns, so it is the benchmark.` : '');
const blankNote = (p) => (p.blanks ? `${p.blanks} date${p.blanks === 1 ? ' has' : 's have'} no figure and will be left out.` : '');
function readBack(csv, when = true) {
  const p = parseReturnsCsv(csv), per = periodicity(p.dates), day = (d) => new Date(`${d}T00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
  const kind = { factors: 'read as growth factors (1.002 is a gain of 0.2%)', running: 'worked out from a running total', percent: 'read as percents', equity: 'an account balance, turned into returns', returns: 'read as decimals (0.01 is 1%)' }[p.strategy.running ? 'running' : p.strategy.factors ? 'factors' : p.strategy.kind];
  const lead = p.fromTrades ? `${p.fromTrades.trades} trades, turned into ${p.strategy.r.length} daily returns` : `${p.strategy.r.length} ${per ? `${per.name} ` : ''}returns, ${kind}`;
  return { kind: p.fromTrades ? 'trades' : p.strategy.kind, text: `${lead}.${when ? ` ${day(p.dates[0])} to ${day(p.dates.at(-1))}.` : ''}${p.benchmark ? ` Benchmark: ${p.benchmark.name}.` : ''}${p.variants.length ? ` ${p.variants.length} other version${p.variants.length === 1 ? '' : 's'}.` : ''}${p.intraday ? ` ${hoursNote(p.intraday)}` : ''}${p.ignored?.length ? ` ${asideNote(p.strategy.name, p.ignored)}` : ''}${p.market ? ` ${marketNote(p.strategy.name, p.market)}` : ''}${p.blanks ? ` ${blankNote(p)}` : ''}${p.fromTrades?.costNote ? ` ${p.fromTrades.costNote}` : ''}` };
}
function wirePaste() {
  const box = $('#pasteBox'), area = $('#pasteText'), btn = $('#paste1'), out = $('#pasteRead'), go = $('#pasteGo'), pc = $('#pastePct'), every = $('#pasteEvery');
  let ready = null, timer;
  const open = (on) => { box.hidden = !on; btn.setAttribute('aria-expanded', String(on)); if (on) area.focus(); };
  const read = () => {
    clearTimeout(timer); ready = null; out.className = 'paste-read';
    // A list of numbers without dates is given stand-in dates; what each number covers is the person's to say.
    const found = area.value.trim() ? bare(area.value) : null, text = found?.text ?? area.value, as = (percent) => (found?.error ? found : found?.list ? undated(found, every.value, percent) : withNotes(tidy(text, { percent }), found?.notes));
    const auto = area.value.trim() ? as(false) : null;
    let kind = null, msg = 'What was found appears here before you check it.';
    if (auto?.error) { msg = `${auto.error.what} ${auto.error.how}`; out.classList.add('bad'); } else if (auto) {
      try {
        kind = readBack(auto.csv).kind;
        const t = pc.checked && kind === 'returns' ? as(true) : auto, b = readBack(t.csv, !found?.list);
        ready = t; msg = [`Found ${b.text}`, ...t.notes.filter(worthSaying)].join(' '); out.classList.add('good');
      } catch (e) { msg = plainProblem(e.message).join(' '); out.classList.add('bad'); }
    }
    pc.closest('label').hidden = kind !== 'returns'; every.closest('label').hidden = !found?.list; go.disabled = !ready;
    if (out.textContent !== msg) out.textContent = msg;
  };
  const put = (text) => { area.value = text; pc.checked = false; open(true); read(); box.scrollIntoView({ behavior: reduced() ? 'auto' : 'smooth', block: 'nearest' }); };
  btn.addEventListener('click', (e) => { e.stopPropagation(); open(box.hidden); });
  area.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(read, 250); });
  pc.addEventListener('change', read); every.addEventListener('change', read);
  $('#pasteClear').addEventListener('click', () => { area.value = ''; pc.checked = false; read(); area.focus(); });
  go.addEventListener('click', () => {
    read(); if (!ready) return;
    dropSample(); const m = readMetaForm();
    check({ csv: ready.csv, notes: ready.notes, account: ready.account, standIn: ready.standIn }, { ...m, name: m.name || 'Pasted returns' }, 'file');
  });
  // Ctrl+V anywhere on the page, outside a field, does the same with a table that has been copied.
  document.addEventListener('paste', (e) => {
    if (e.target.closest?.('input, textarea, select, [contenteditable]') || document.querySelector('dialog[open]')) return;
    const text = e.clipboardData?.getData('text/plain') || '';
    if (/\S[\r\n]+\s*\S/.test(text)) { e.preventDefault(); put(text); }
  });
  read();
}
async function init() {
  const one = document.body.classList.contains('one'); // the one-page site; screen.html is the older, separate page
  if (one) mountPlain(); else (await import('./shell.js')).mountShell('screen');
  wireCloud();
  const checkFiles = async (list) => {
    const { files, notes: found, bad } = await opened(list);
    if (!files.length && bad.length === 1) { last = null; return unreadable($('#result1'), bad[0]); }
    if (files.length + bad.length > 1) return rankFiles(files, true, bad); // several files are several strategies: none is dropped without a word
    if (/\.json$/i.test(files[0].name) && files[0].size < 20e6) { const t = await files[0].text(); if (/"v":\s*"track-/.test(t.slice(0, 200))) return restore(t); } // a saved record, dropped where returns go
    const got = await readText(files[0]), { csv, notes, account, error, standIn } = got.error ? got : tidyFile(got.text);
    if (error) { last = null; return unreadable($('#result1'), error); }
    dropSample();
    const meta = { ...readMetaForm(), name: readMetaForm().name || bareName(files[0].name) };
    check({ csv, notes: [...found, ...(got.notes || []), ...notes], account: got.account ?? account, standIn }, meta, 'file');
  };
  wireDrop($('#drop1'), $('#file1'), $('#pick1'), checkFiles);
  // A file that misses the box is checked all the same: left alone, the browser would open it in place of the page.
  addEventListener('dragover', (e) => { if (e.dataTransfer?.types.includes('Files')) e.preventDefault(); });
  addEventListener('drop', (e) => {
    const f = [...(e.dataTransfer?.files || [])]; if (e.defaultPrevented || !f.length) return;
    e.preventDefault(); if (document.querySelector('dialog[open]')) return;
    if (f.length === 1 && !/\.json$/i.test(f[0].name)) document.getElementById('result1').scrollIntoView({ behavior: reduced() ? 'auto' : 'smooth', block: 'start' });
    checkFiles(f);
  });
  wirePaste();
  document.querySelectorAll('[data-sample]').forEach((b) => b.addEventListener('click', () => { if (b.matches('.ex')) unmask(b);
    const s = sampleCsv(b.dataset.sample); fillFromSample(s.meta); check({ csv: s.csv }, { ...s.meta, challenge: readMetaForm().challenge }, 'sample', { at: b.matches('.ex') ? $('#exLead') : null });
    if (b.closest('.catches')) document.getElementById('result1').scrollIntoView({ behavior: reduced() ? 'auto' : 'smooth', block: 'start' });
  }));
  $('#tryOwn')?.addEventListener('click', () => { $('#drop1').scrollIntoView({ behavior: reduced() ? 'auto' : 'smooth', block: 'center' }); $('#pick1').click(); });
  // Changing a setting checks the same returns again, in place: no need to choose the file a second time.
  $('#thresholds')?.addEventListener('change', () => sayAll($('#thresholds')));
  $('#metaForm').addEventListener('change', (e) => {
    if (e.target.id === 'mTrials') triesSaid = true;
    sayAll($('#metaForm'), { mHoldout: () => (last ? dateNotUsed(last.input, readMetaForm(), last.end) : '') });
    if (!last || !$('#metaForm').checkValidity()) return;
    const m = readMetaForm(); check(last.input, { ...m, name: m.name || last.meta.name }, last.source, { stay: true });
  });
  $('#repJump').addEventListener('click', () => { const v = $('#result1 .verdict'); v.tabIndex = -1; v.scrollIntoView({ block: 'center', behavior: reduced() ? 'auto' : 'smooth' }); v.focus({ preventScroll: true }); });
  $('#result1').addEventListener('input', (e) => {
    if (e.target.id !== 'tvCost') return;
    const v = e.target.value, { n, total } = e.target.dataset;
    e.target.nextElementSibling.textContent = v === '' ? 'Commission and slippage, in and out.' : spendRoom(Number(v), Number(n), Number(total));
  });
  $('#result1').addEventListener('click', (e) => { const fold = e.target.closest('[data-rfold]'); if (fold) return toggleFold(fold);
    const a = e.target.closest('[data-act]'); if (!a) return;
    if (a.dataset.act === 'own') { $('#drop1').scrollIntoView({ behavior: reduced() ? 'auto' : 'smooth', block: 'center' }); return $('#pick1').click(); }
    if (a.dataset.act === 'percents') {
      const { csv, names } = asPercents(last.input.csv, last.report.meta.frequency === 'daily');
      const said = `${names.map((n) => `“${n}”`).join(' and ')} ${names.length === 1 ? 'was' : 'were'} read as percents, as you asked.`;
      const s = last.input.standIn; return check({ ...last.input, ...(s ? { standIn: { ...s, percent: true } } : {}), csv, notes: [...(last.input.notes || []), said] }, last.meta, last.source).then(() => { const v = $('#result1 .verdict'); if (v) { v.tabIndex = -1; v.focus({ preventScroll: true }); } });
    }
    if (/^(tries|size|every)$/.test(a.dataset.act)) {
      const at = a.getBoundingClientRect().top, act = a.dataset.act, tries = act === 'tries', n = act === 'every' ? a.dataset.n : Number(a.dataset.n), s = last.input.standIn;
      if (tries) triesSaid = true;
      if (act !== 'every') $(tries ? '#mTrials' : '#mAccount').value = n;
      return check(act === 'every' ? { ...last.input, ...undated(s.list, n, s.percent) } : last.input, act === 'every' ? last.meta : { ...last.meta, [tries ? 'trials' : 'accountSize']: n }, last.source, { stay: true }).then(() => { // the answers stay under the pointer
        const b = $(`#result1 [data-act=${act}][data-n="${n}"]`); if (b) { scrollBy({ top: b.getBoundingClientRect().top - at, behavior: 'instant' }); b.focus({ preventScroll: true }); }
      });
    }
    if (a.dataset.act === 'pick') return $('#file1').click();
    if (a.dataset.act === 'paste') { if ($('#pasteBox').hidden) $('#paste1').click(); else $('#pasteText').focus(); return $('#pasteBox').scrollIntoView({ block: 'nearest', behavior: reduced() ? 'auto' : 'smooth' }); }
    if (a.dataset.act !== 'field') { onReportAction(a.dataset.act); return; }
    const f = $(`#${a.dataset.field}`); for (let d = f.closest('details'); d; d = d.parentElement.closest('details')) d.open = true; f.scrollIntoView({ block: 'center', behavior: reduced() ? 'auto' : 'smooth' }); f.focus({ preventScroll: true });
  });
  /** Rank several files. Dropped at the top, they open the ranking and bring it into view, wherever it is folded away. */
  const rankFiles = async (list, goTo = false, unopened = []) => {
    const out = $('#result2'), show = (block) => goTo && out.scrollIntoView({ behavior: reduced() ? 'auto' : 'smooth', block });
    if (goTo) { for (let d = out.closest('details'); d; d = d.parentElement.closest('details')) d.open = true; show('center'); }
    const { files, bad } = await opened(list);
    const read = await Promise.all(files.map(async (f) => ({ name: f.name, ...await readText(f) })));
    const skipped = [...unopened, ...bad, ...read.filter((x) => x.error).map((x) => x.error)], texts = read.filter((x) => !x.error);
    if (!texts.length) return unreadable(out, skipped.length === 1 ? skipped[0] : { what: skipped.map((x) => x.what).join(' '), how: skipped[0].how });
    dropped = { files: texts, skipped, as: new Map() };
    await screenDropped(); show('start');
  };
  wireDrop($('#drop2'), $('#file2'), $('#pick2'), (files) => rankFiles(files));
  $('#result2').addEventListener('click', async (e) => {
    const b = e.target.closest('[data-cols]'); if (!b || b.getAttribute('aria-pressed') === 'true') return;
    const [i, how] = b.dataset.cols.split(':'); dropped.as.set(Number(i), how);
    await screenDropped();
    $(`#result2 [data-cols="${i}:${how}"]`)?.focus();
  });
  $('#sampleBatch').addEventListener('click', () => screenMany(sampleBatch(), true));
  // The table always answers to the rules shown above it.
  $('#thresholds').addEventListener('change', onRules);
  $('#result2').addEventListener('click', (e) => {
    const th = e.target.closest('th[data-sort]');
    if (th && lastBatch) {
      const k = th.dataset.sort, dir = th.getAttribute('aria-sort') === 'ascending' ? -1 : 1;
      sortKey = (a, b) => { const x = batchVal(a, k), y = batchVal(b, k); return (x < y ? -1 : x > y ? 1 : 0) * dir; };
      redrawBatch(false);
      $$('#result2 th[data-sort]').forEach((h) => h.setAttribute('aria-sort', h === th ? (dir > 0 ? 'ascending' : 'descending') : 'none'));
      return;
    }
    const b = e.target.closest('[data-bact]');
    if (b?.dataset.bact === 'cols') { const lite = $('#result2 .batch').classList.toggle('lite'); b.setAttribute('aria-pressed', String(!lite)); return; }
    if (b?.dataset.bact === 'tries') { const f = $('#bTrials'); f.scrollIntoView({ block: 'center', behavior: reduced() ? 'auto' : 'smooth' }); f.focus({ preventScroll: true }); return f.select(); }
    if (b?.dataset.bact === 'full') return openFull($('#result2 tr.sel')?.dataset.id);
    if (b?.dataset.bact === 'list') { const tr = $('#result2 tr.sel') || $('#bFilter'); tr.scrollIntoView({ block: 'center', behavior: reduced() ? 'auto' : 'smooth' }); return tr.focus({ preventScroll: true }); }
    if (b && lastBatch) {
      download('compass-verify-screen.csv', batchCsv(lastBatch.rows, (r) => ({ verdict: verdictOf(r).label, score: unscored(r) ? '' : r.report.score.score, failed: unchecked(r) ? r.report.reasons.flatMap(plainProblem).join(' ') : r.screen.failed.join('; ') })), 'text/csv'); return;
    }
    const fold = e.target.closest('[data-rfold]'); if (fold) return toggleFold(fold);
    const tr = e.target.closest('tr[data-id]');
    if (tr && lastBatch) { $$('#result2 tr.sel').forEach((x) => x.classList.remove('sel')); tr.classList.add('sel'); openRow(tr.dataset.id); }
  });
  $('#result2').addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.matches('tr[data-id], th[data-sort]')) e.target.click(); });
  $('#result2').addEventListener('input', (e) => { if (e.target.id === 'bFilter' && lastBatch) { batchFilter = e.target.value; redrawBatch(true); } });
  $('#trackList').addEventListener('click', onTrackAction);
  $('#trackList').addEventListener('change', onTrackFile);
  renderTracks();
  loadOwnRecord();

  // quantconnect.html links here: its example goes through the same reader as a person's own file.
  const example = async () => {
    try {
      const res = await fetch('/examples/quantconnect-results.json'); if (!res.ok) throw new Error(String(res.status));
      const q = leanResult(await res.text()), meta = { name: 'QuantConnect example (simulated)', trials: 30 };
      fillFromSample(meta); await check({ csv: q.csv, notes: q.notes }, { ...meta, challenge: readMetaForm().challenge }, 'sample');
      $('#result1').scrollIntoView({ behavior: reduced() ? 'auto' : 'smooth', block: 'start' });
    } catch { toast('The example could not be loaded. Try again in a moment.'); }
  };
  const reach = () => {
    if (one && location.hash === '#quantconnect-example') return example();
    const at = one && document.getElementById(location.hash.slice(1)); if (!at) return;
    (at.matches('details') ? at : at.querySelector('details'))?.setAttribute('open', '');
    at.scrollIntoView({ block: 'start' });
  };
  window.addEventListener('hashchange', reach); reach();
  window.__verifyReady = true;
  dispatchEvent(new Event('compass-ready')); // ui/early.js: does what was pressed or dropped while this was loading
}
init();

export { DEFAULT_THRESHOLDS, publicSummary };

/** "We test ourselves": the real holdout result and the forward paper record, read from the published files. */
async function loadOwnRecord() {
  const el = document.getElementById('ownRecord'); if (!el) return;
  const get = async (u) => { try { const r = await fetch(u, { cache: 'no-cache' }); return r.ok ? r.json() : null; } catch { return null; } };
  const [hold, paper] = await Promise.all([get('/research/holdouts.json'), get('/research/paper.json')]);
  const run = hold?.runs?.find((r) => r.type === 'portfolio' && !r.forced);
  const pc = (x) => `${(x * 100).toFixed(1)}%`;
  let html = '';
  if (run) {
    const rows = [['Compass trend portfolio', run.holdout.portfolio, true], ['60/40', run.holdout['60/40']], ['Equal weight', run.holdout['equal weight']], ['SPY', run.holdout.SPY]].filter((x) => x[1]);
    html += `<div class="own-card"><h3>Holdout result <span class="tag">Real data · judged once · ${esc(run.date)}</span></h3>
      <table><thead><tr><th>Last 30% of dates</th><th class="n">Sharpe</th><th class="n">Return / yr</th><th class="n">Worst drop</th></tr></thead><tbody>
      ${rows.map(([n, m, me]) => `<tr${me ? ' class="me"' : ''}><td>${n}</td><td class="n">${m.sharpe.toFixed(2)}</td><td class="n">${pc(m.cagr)}</td><td class="n">${pc(m.maxDD)}</td></tr>`).join('')}
      </tbody></table>
      <p class="muted small-note">Best risk-adjusted return and smallest drawdown of the four, not the highest raw return. One period can't rule out luck, which is why the forward record matters.</p></div>`;
  }
  const back = hold?.runs?.find((r) => r.type === 'backcast' && !r.forced);
  if (back) {
    const rows = [['Compass trend portfolio', back.results.portfolio, true], ['60/40', back.results['60/40']], ['Equal weight', back.results['equal weight']], ['SPY', back.results.SPY]].filter((x) => x[1]);
    html += `<div class="own-card"><h3>Backcast ${esc(back.span.slice(0, 4))}–${esc(back.span.slice(-10, -6))} <span class="tag">Real data · never used to choose settings · run once</span></h3>
      <table><thead><tr><th>Earlier decades</th><th class="n">Sharpe</th><th class="n">Return / yr</th><th class="n">Worst drop</th></tr></thead><tbody>
      ${rows.map(([n, m, me]) => `<tr${me ? ' class="me"' : ''}><td>${n}</td><td class="n">${m.sharpe.toFixed(2)}</td><td class="n">${pc(m.cagr)}</td><td class="n">${pc(m.maxDD)}</td></tr>`).join('')}
      </tbody></table>
      <p class="muted small-note">Crash protection held through 2000–02 and 2008 (worst drop about a third of the others'), but there was no risk-adjusted edge: its Sharpe matched 60/40${back.leadVs6040 ? ` (p = ${back.leadVs6040.p.toFixed(2)}, could be luck)` : ''} and returns were lower. The holdout's result did not carry over to these years.</p></div>`;
  }
  const E = paper?.entries || [];
  if (E.length > 1) {
    const line = (id) => E.map((e) => e.books?.[id]?.equity ?? e.equity ?? 1);
    const me = line('champion'), bm = paper.books?.['60-40'] ? line('60-40') : null;
    const all = [...me, ...(bm || [])], lo = Math.min(...all), hi = Math.max(...all), W = 300, H = 90;
    const pts = (eq) => eq.map((v, i) => `${(i / (eq.length - 1)) * W},${H - 6 - ((v - lo) / (hi - lo || 1)) * (H - 12)}`).join(' ');
    html += `<div class="own-card"><h3>Forward paper record <span class="tag">since ${esc(paper.started)}</span></h3>
      <svg viewBox="0 0 ${W} ${H}" class="own-spark" aria-label="Paper equity curve of the champion${bm ? ' against 60/40' : ''}" role="img" preserveAspectRatio="none">${bm ? `<polyline class="bm" points="${pts(bm)}"/>` : ''}<polyline points="${pts(me)}"/></svg>
      <p class="own-big num">${pc(me.at(-1) - 1)}</p>
      <p class="muted small-note">${bm ? `60/40 over the same days: ${pc(bm.at(-1) - 1)}. ` : ''}${E.length - 1} trading days · ${Object.keys(paper.books || {}).length} books tracked side by side · each day chained to the last · paper only</p></div>`;
    // Leaderboard: every book's total since it joined. Too early to mean anything for the first months; said so.
    const lastE = E.at(-1), board = Object.entries(paper.books || {}).filter(([id]) => lastE.books?.[id]).map(([id, def]) => ({ id, label: def.label, eq: lastE.books[id].equity, since: def.since || paper.started, kind: def.kind }))
      .sort((a, b) => b.eq - a.eq);
    if (board.length > 2) html += `<div class="own-card own-board"><h3>All versions, side by side <span class="tag">${E.length - 1} days</span></h3>
      <table><thead><tr><th>Version</th><th>Since</th><th class="n">Total</th></tr></thead><tbody>${board.map((b) => `<tr${b.id === 'champion' ? ' class="me"' : ''}><td>${esc(b.id)}${b.kind === 'fixed' ? ' <span class="muted">(benchmark)</span>' : ''}</td><td>${esc(b.since)}</td><td class="n">${pc(b.eq - 1)}</td></tr>`).join('')}</tbody></table>
      <p class="muted small-note">Days, not years: rankings this early are mostly noise. Each version is judged by Compass Verify after 60+ days, counting every version as a try.</p></div>`;
  } else {
    html += `<div class="own-card"><h3>Forward paper record <span class="tag">starting</span></h3><p class="muted">The daily paper record begins after its first full trading day. The champion runs beside pre-registered challengers and benchmarks, and every day is committed to GitHub with a timestamp, so it can't be backfilled.</p></div>`;
  }
  el.innerHTML = html;
}
