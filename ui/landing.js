// Landing page: animated character field, scramble-in headline, the "lucky pick" illustration and real results.
import { mountShell } from './shell.js';
import { $, $$, esc, num, pct, records, toast } from './fmt.js';
import { sampleCsv, sampleBatch } from './verify-samples.js';
import { parseReturnsCsv } from '../validate.js';
import { challengeSizes, haircutSharpe } from '../stats.js';

mountShell('');
const calm = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || document.documentElement.classList.contains('calm');
const GLYPHS = '0123456789%$#+-=<>/\\()[]*~:.;';
const pick = () => GLYPHS[(Math.random() * GLYPHS.length) | 0];

// ---------- character field: a grid of characters lit by a slow-moving glow ----------
function field(cv) {
  const ctx = cv.getContext('2d'); let w = 0, h = 0, cells = [], t = 0, raf = 0, visible = true, px = null, py = null, cx = null, cy = null;
  const S = 15;
  cv.parentElement.addEventListener('pointermove', (e) => { const r = cv.getBoundingClientRect(); px = e.clientX - r.left; py = e.clientY - r.top; });
  cv.parentElement.addEventListener('pointerleave', () => { px = py = null; });
  const size = () => {
    const dpr = Math.min(2, devicePixelRatio || 1); w = cv.clientWidth; h = cv.clientHeight;
    cv.width = w * dpr; cv.height = h * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    cells = []; for (let y = S; y < h; y += S) for (let x = S / 2; x < w; x += S) cells.push({ x, y, c: pick(), r: Math.random() });
  };
  const draw = () => {
    ctx.clearRect(0, 0, w, h); ctx.font = '11px "IBM Plex Mono", monospace'; ctx.textAlign = 'center';
    const ax = w * (0.72 + 0.06 * Math.sin(t / 240)), ay = h * (0.58 + 0.08 * Math.cos(t / 300));
    cx = cx == null ? ax : cx + ((px ?? ax) - cx) * 0.06; cy = cy == null ? ay : cy + ((py ?? ay) - cy) * 0.06;
    const gx = cx, gy = cy, R = Math.max(w, h) * 0.5;
    for (const p of cells) {
      const d = Math.hypot(p.x - gx, (p.y - gy) * 1.3) / R, g = Math.max(0, 1 - d);
      if (g < 0.04) continue;
      if (Math.random() < 0.004 * g) p.c = pick();
      const a = g * g * (0.35 + 0.65 * p.r) * 0.9;
      ctx.fillStyle = `rgba(${(150 + 80 * g) | 0}, ${(140 + 60 * g) | 0}, 255, ${a.toFixed(3)})`;
      ctx.fillText(p.c, p.x, p.y);
    }
    t++;
    if (!calm() && visible && !document.hidden) raf = requestAnimationFrame(draw);
  };
  size(); draw();
  addEventListener('resize', () => { size(); cancelAnimationFrame(raf); draw(); });
  if ('IntersectionObserver' in window) new IntersectionObserver(([e]) => { visible = e.isIntersecting; cancelAnimationFrame(raf); if (visible) draw(); }).observe(cv);
  document.addEventListener('visibilitychange', () => { cancelAnimationFrame(raf); if (!document.hidden) draw(); });
}

// ---------- scramble-in text (the real text is the accessible name throughout) ----------
function scramble(el) {
  const text = el.textContent; el.setAttribute('aria-label', text);
  if (calm()) return;
  const spans = [...text].map((ch) => { const s = document.createElement('span'); s.textContent = ch === ' ' ? ' ' : pick(); s.dataset.ch = ch; s.setAttribute('aria-hidden', 'true'); if (ch !== ' ') s.className = 'mx-scr'; return s; });
  el.textContent = ''; spans.forEach((s) => el.append(s));
  const start = performance.now(), dur = 1200;
  const step = (now) => {
    const k = (now - start) / dur; let done = true;
    spans.forEach((s, i) => { if (s.dataset.ch === ' ') return; const at = (i / spans.length) * 0.8; if (k > at + 0.2) { s.textContent = s.dataset.ch; s.className = ''; } else { done = false; if (Math.random() < 0.5) s.textContent = pick(); } });
    if (!done) requestAnimationFrame(step); else el.textContent = text;
  };
  requestAnimationFrame(step);
}

// ---------- the lucky pick: 40 random walks with no edge; the best is chosen, then meets new data ----------
function film(cv) {
  const N = 40, T = 260, cut = 170;
  let seed = 11; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const gauss = () => { let u = 0, v = 0; while (!u) u = rnd(); while (!v) v = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
  const paths = Array.from({ length: N }, () => { let x = 0; return Array.from({ length: T }, (_, i) => (i ? (x += gauss() * 0.018) : 0)); });
  const best = paths.reduce((b, p, i) => (p[cut] > paths[b][cut] ? i : b), 0);
  const flat = paths.flat(), lo = Math.min(...flat), hi = Math.max(...flat);
  const ctx = cv.getContext('2d'); let frame = 9999, raf = 0, visible = false, timer = 0, paused = false;
  const draw = () => {
    const dpr = Math.min(2, devicePixelRatio || 1), w = cv.clientWidth, h = cv.clientHeight;
    if (cv.width !== Math.round(w * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, w, h);
    const X = (i) => 36 + (i / (T - 1)) * (w - 72), Y = (v) => h - 44 - ((v - lo) / (hi - lo)) * (h - 96);
    const shown = calm() ? T : Math.min(T, Math.floor(frame * 1.4));
    ctx.strokeStyle = 'rgba(255,255,255,.18)'; ctx.setLineDash([4, 5]); ctx.beginPath(); ctx.moveTo(X(cut), 40); ctx.lineTo(X(cut), h - 30); ctx.stroke(); ctx.setLineDash([]);
    paths.forEach((p, k) => {
      if (k === best) return;
      ctx.beginPath(); for (let i = 0; i < Math.min(shown, cut + 1); i++) ctx[i ? 'lineTo' : 'moveTo'](X(i), Y(p[i]));
      ctx.strokeStyle = 'rgba(170,175,200,.16)'; ctx.lineWidth = 1; ctx.stroke();
    });
    const b = paths[best];
    ctx.beginPath(); for (let i = 0; i < Math.min(shown, cut + 1); i++) ctx[i ? 'lineTo' : 'moveTo'](X(i), Y(b[i]));
    ctx.strokeStyle = '#C3B5FF'; ctx.lineWidth = 2; ctx.shadowColor = 'rgba(160,130,255,.9)'; ctx.shadowBlur = 14; ctx.stroke(); ctx.shadowBlur = 0;
    if (shown > cut) {
      // After the line the same strategy keeps its zero edge: its later path is just more noise.
      ctx.beginPath(); for (let i = cut; i < shown; i++) ctx[i === cut ? 'moveTo' : 'lineTo'](X(i), Y(b[cut] + (paths[(best + 7) % N][i] - paths[(best + 7) % N][cut])));
      ctx.strokeStyle = '#F06464'; ctx.lineWidth = 2; ctx.stroke();
    }
    ctx.font = '12px "IBM Plex Mono", monospace'; ctx.textAlign = 'center'; ctx.fillStyle = 'rgba(255,255,255,.8)';
    ctx.fillText(shown > cut ? 'NEW DATA: THE EDGE WAS LUCK' : 'IN THE BACKTEST: LOOKS LIKE SKILL', w / 2, 28);
    frame++;
    if (!calm() && visible && !paused && shown < T) raf = requestAnimationFrame(draw);
    else if (!calm() && visible && !paused) { clearTimeout(timer); timer = setTimeout(() => { frame = 0; if (visible && !paused) draw(); }, 2800); }
  };
  if ('IntersectionObserver' in window) new IntersectionObserver(([e]) => { visible = e.isIntersecting; cancelAnimationFrame(raf); if (visible) { frame = 0; draw(); } }, { threshold: 0.3 }).observe(cv);
  addEventListener('resize', () => { if (!visible || calm() || paused) draw(); });
  draw();
  return { toggle() { paused = !paused; cancelAnimationFrame(raf); clearTimeout(timer); if (!paused) draw(); return paused; } };
}

field($('#field'));
scramble($('[data-scramble]'));
const filmCtl = film($('#film'));
$('#filmToggle').addEventListener('click', (e) => { const p = filmCtl.toggle(); e.currentTarget.setAttribute('aria-pressed', String(p)); e.currentTarget.innerHTML = p ? 'Play <span aria-hidden="true">▶</span>' : 'Pause <span aria-hidden="true">❚❚</span>'; });
const copy = async (text) => { try { await navigator.clipboard.writeText(text); toast('Copied.'); } catch { toast('Select the text to copy it.'); } };
$('#copyCmd').addEventListener('click', () => copy('npm start'));

// ---------- three steps: tabs with a terminal ----------
const STEPS = [
  { t: 'bash', cmd: 'git clone https://github.com/rglidden-cmyk/Compass-trading\ncd Compass-trading\nnpm install', out: '' },
  { t: 'bash', cmd: 'npm start', out: 'Compass Verify on http://localhost:3000' },
  { t: 'browser', cmd: 'open http://localhost:3000/screen.html', out: 'Drop a returns CSV or a trade log  →  verdict in seconds' },
];
const tabs = [...document.querySelectorAll('.mx-tabs [role=tab]')];
const showStep = (i, focus) => {
  tabs.forEach((b, j) => { b.setAttribute('aria-selected', String(i === j)); b.tabIndex = i === j ? 0 : -1; });
  $('#sp').setAttribute('aria-labelledby', `st-${i}`); $('#termTitle').textContent = STEPS[i].t;
  $('#termBody').innerHTML = STEPS[i].cmd.split('\n').map((l) => `<span class="p">$</span> ${l.replace(/&/g, '&amp;').replace(/</g, '&lt;')}`).join('\n') + (STEPS[i].out ? `\n<span class="o">${STEPS[i].out.replace(/</g, '&lt;')}</span>` : '');
  if (focus) tabs[i].focus();
};
tabs.forEach((b, i) => { b.addEventListener('click', () => showStep(i)); b.addEventListener('keydown', (e) => { if (e.key === 'ArrowRight') showStep((i + 1) % 3, true); if (e.key === 'ArrowLeft') showStep((i + 2) % 3, true); }); });
$('#copyTerm').addEventListener('click', () => copy(STEPS[tabs.findIndex((b) => b.getAttribute('aria-selected') === 'true')].cmd));
showStep(0);

// ---------- accordion: who it's for ----------
document.querySelectorAll('.mx-ai-row > button').forEach((b) => b.addEventListener('click', () => {
  const open = b.getAttribute('aria-expanded') !== 'true';
  document.querySelectorAll('.mx-ai-row > button').forEach((x) => { x.setAttribute('aria-expanded', 'false'); x.parentElement.classList.remove('open'); x.querySelector('.pl').textContent = '+'; document.getElementById(x.getAttribute('aria-controls')).hidden = true; });
  if (open) { b.setAttribute('aria-expanded', 'true'); b.parentElement.classList.add('open'); b.querySelector('.pl').textContent = '−'; document.getElementById(b.getAttribute('aria-controls')).hidden = false; }
}));

// ---------- 3D stack layers: a network and a grid of equity paths ----------
(() => {
  let seed = 3; const r = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const pts = Array.from({ length: 22 }, () => [20 + r() * 260, 20 + r() * 260]);
  let net = ''; pts.forEach((p, i) => pts.slice(i + 1).forEach((q) => { if (Math.hypot(p[0] - q[0], p[1] - q[1]) < 85) net += `<line x1="${p[0]}" y1="${p[1]}" x2="${q[0]}" y2="${q[1]}" stroke="#B9A6FF" stroke-opacity=".7" stroke-width="1.2"/>`; }));
  net += pts.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="4" fill="#E6DEFF"/>`).join('');
  $('#net').innerHTML = net;
  let maze = '<rect width="300" height="300" fill="#2a1d55"/>';
  for (let i = 0; i <= 300; i += 20) maze += `<path d="M${i} 0V300M0 ${i}H300" stroke="#6b55c8" stroke-opacity=".45"/>`;
  for (let k = 0; k < 9; k++) { let y = 150, d = `M0 ${y}`; for (let x = 10; x <= 300; x += 10) { y += (r() - 0.5) * 26; d += ` L${x} ${y.toFixed(1)}`; } maze += `<path d="${d}" fill="none" stroke="${k === 4 ? '#fff' : '#C9B8FF'}" stroke-width="${k === 4 ? 2.4 : 1.2}" stroke-opacity="${k === 4 ? 1 : 0.6}"/>`; }
  $('#maze').innerHTML = maze;
})();

// ---------- scroll-driven motion: silver tile turns, stack explodes, headings unscramble ----------
const tile = $('#tile'), tileSec = $('#tileSec'), stack = $('#stack'), how = $('#howSec');
let tileTilt = { x: 0, y: 0 }, stackTilt = { x: 0, y: 0 };
const prog = (el) => { const r = el.getBoundingClientRect(), vh = innerHeight; return Math.max(0, Math.min(1, (vh - r.top) / (r.height + vh))); };
let ticking = false;
const onScroll = () => {
  ticking = false;
  if (calm()) { tile.style.transform = ''; stack.style.setProperty('--gap', '120px'); return; }
  const p = prog(tileSec);
  tile.style.transform = `rotateX(${(0.5 - p) * 50 + tileTilt.y}deg) rotateY(${(p - 0.5) * 70 + tileTilt.x}deg) scale(${0.82 + Math.sin(p * Math.PI) * 0.28})`;
  const q = prog(how);
  stack.style.setProperty("--gap", `${40 + Math.min(1, Math.max(0, (q - 0.1) / 0.4)) * 80}px`);
};
addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(onScroll); } }, { passive: true });
onScroll();
if ('IntersectionObserver' in window) {
  const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { scramble(e.target); io.unobserve(e.target); } }), { threshold: 0.6 });
  document.querySelectorAll('[data-scramble-on-view]').forEach((h) => io.observe(h));
}

// ---------- FAQ ----------
document.querySelectorAll('.mx-show').forEach((b) => b.addEventListener('click', () => { const open = b.getAttribute('aria-expanded') !== 'true'; b.setAttribute('aria-expanded', String(open)); document.getElementById(b.getAttribute('aria-controls')).hidden = !open; b.innerHTML = open ? 'Hide answer <span aria-hidden="true">−</span>' : 'Show answer <span aria-hidden="true">+</span>'; }));

// ---------- pointer 3D: cards tilt and catch a spotlight; tile and stack follow the pointer ----------
const finePointer = window.matchMedia?.('(pointer: fine)').matches;
if (finePointer) {
  $$('.t3d, .mx-case, .mx-q, .mx-steps li, .mx-cc').forEach((el) => {
    el.classList.add('t3d');
    el.addEventListener('pointermove', (e) => { if (calm()) return; const r = el.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height; el.style.setProperty('--mx', `${x * 100}%`); el.style.setProperty('--my', `${y * 100}%`); el.style.transform = `perspective(900px) rotateX(${(0.5 - y) * 6}deg) rotateY(${(x - 0.5) * 8}deg) translateZ(4px)`; });
    el.addEventListener('pointerleave', () => { el.style.transform = ''; });
  });
}
$('#tileSec').addEventListener('pointermove', (e) => { tileTilt = { x: (e.clientX / innerWidth - 0.5) * 30, y: (e.clientY / innerHeight - 0.5) * -24 }; onScroll(); });
$('#howSec').addEventListener('pointermove', (e) => { const r = stack.getBoundingClientRect(); stackTilt = { x: ((e.clientX - r.left) / r.width - 0.5) * 24, y: ((e.clientY - r.top) / r.height - 0.5) * -16 }; stack.style.setProperty('--rz', `${-42 + stackTilt.x}deg`); stack.style.setProperty('--rx', `${58 + stackTilt.y}deg`); });
$('#howSec').addEventListener('pointerleave', () => { stack.style.setProperty('--rz', '-42deg'); stack.style.setProperty('--rx', '58deg'); });
// Hover or focus a layer card to lift its slab out of the stack (and the other way round).
const slabs = { c4: '.s4', c3: '.s3', c2: '.s2', c1: '.s1' };
const hot = (k) => { $$('.slab').forEach((x) => x.classList.toggle('hot', !!k && x.matches(slabs[k]))); stack.classList.toggle('focus', !!k); $$('.mx-call li').forEach((li) => li.classList.toggle('hot', !!k && li.classList.contains(k))); };
$$('.mx-call li').forEach((li) => { li.tabIndex = 0; const k = [...li.classList].find((c) => slabs[c]); li.addEventListener('pointerenter', () => hot(k)); li.addEventListener('focus', () => hot(k)); li.addEventListener('pointerleave', () => hot(null)); li.addEventListener('blur', () => hot(null)); });
Object.entries(slabs).forEach(([k, sel]) => { const el = $(sel); el.addEventListener('pointerenter', () => hot(k)); el.addEventListener('pointerleave', () => hot(null)); });

// ---------- live engine cards (simulated samples, real engine) ----------
let worker = null, wid = 0; const pend = new Map();
const job = (j) => { if (!worker) { worker = new Worker(new URL('../verify.worker.js', import.meta.url), { type: 'module' }); worker.onmessage = (e) => { const p = pend.get(e.data.id); pend.delete(e.data.id); e.data.ok ? p.res(e.data.out) : p.rej(new Error(e.data.error)); }; } return new Promise((res, rej) => { const id = ++wid; pend.set(id, { res, rej }); worker.postMessage({ id, job: j }); }); };
const TONE = { verified: '#20C997', promising: '#4D8DFF', unproven: '#8290A3', under: '#E8B45B', overfit: '#F06464', data: '#B9A6FF' };
$('#runBatch').addEventListener('click', async (e) => {
  const b = e.currentTarget; b.disabled = true; $('#speed').textContent = '…';
  const t0 = performance.now();
  try {
    const res = await job({ type: 'batch', items: sampleBatch().map((it) => ({ ...it, meta: { trials: 10, ...(it.meta || {}) } })) });
    const ms = performance.now() - t0;
    $('#speed').textContent = `${(ms / 1000).toFixed(1)}s`;
    const counts = {}; res.rows.forEach((r) => { counts[r.report.verdict.key] = (counts[r.report.verdict.key] || 0) + 1; });
    $('#vbar').innerHTML = Object.entries(counts).map(([k, n]) => `<i style="flex:${n};background:${TONE[k] || '#555'}" title="${k} ${n}"></i>`).join('');
    $('#topList').innerHTML = res.rows.slice(0, 5).map((r) => `<li><span>${esc(r.id)}</span><b style="color:${TONE[r.report.verdict.key]}">${esc(r.report.verdict.label)}</b><span>${r.report.score.score}</span></li>`).join('') + `<li class="sum"><span>${res.passed} of ${res.total} pass the default rules</span></li>`;
  } catch (err) { $('#speed').textContent = 'error'; toast(err.message); }
  b.disabled = false; b.innerHTML = 'Run again <span aria-hidden="true">›</span>';
});
const showReport = async (kind) => {
  $$('#sampleSeg button').forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.s === kind)));
  $('#repJson').textContent = '…';
  const sm = sampleCsv(kind);
  try {
    const r = await job({ type: 'verify', input: { csv: sm.csv }, meta: sm.meta });
    const out = r.ok ? { verdict: r.verdict.label, score: r.score.score, sharpe: +num(r.stats.reportedSharpe), afterTries: +num(r.stats.haircut?.sharpe ?? 0), versionsTried: r.meta.trials, worstDrop: `${pct(r.stats.fullMaxDrawdown)}`, flags: r.flags.map((f) => f.id) } : { verdict: 'Data problem', reasons: r.reasons };
    $('#repJson').textContent = JSON.stringify(out, null, 2);
  } catch (err) { $('#repJson').textContent = err.message; }
};
$('#sampleSeg').addEventListener('click', (e) => { const b = e.target.closest('[data-s]'); if (b) showReport(b.dataset.s); });
const honestR = parseReturnsCsv(sampleCsv('honest').csv).strategy.r;
const chal = () => {
  const target = Number($('#cTarget').value) / 100, maxLoss = Number($('#cLoss').value) / 100;
  $('#cTargetOut').textContent = `${Math.round(target * 100)}%`; $('#cLossOut').textContent = `${Math.round(maxLoss * 100)}%`;
  const z = challengeSizes(honestR, { target, maxLoss, maxDaily: 0.05, days: 30 });
  $('#chalBars').innerHTML = z.map((x) => `<div class="mx-cb"><div class="mx-cb-bars"><i class="p" style="height:${(x.pass * 100).toFixed(0)}%"></i><i class="b" style="height:${(x.breach * 100).toFixed(0)}%"></i></div><span>${x.size}×</span><small>${pct(x.pass, 0)} / ${pct(x.breach, 0)}</small></div>`).join('') + '<div class="mx-cb-key"><span><i class="p"></i>Pass</span><span><i class="b"></i>Breach</span></div>';
};
let ct = 0; ['cTarget', 'cLoss'].forEach((id) => $(`#${id}`).addEventListener('input', () => { clearTimeout(ct); ct = setTimeout(chal, 60); }));
const luck = () => { const n = Number($('#luckN').value), cut = haircutSharpe(1, 5, n).sharpe; $('#luckNOut').textContent = n; $('#luckVal').textContent = cut.toFixed(2); $('#luckBar').style.width = `${Math.max(0, cut) * 100}%`; $('#luckBar').classList.toggle('low', cut < 0.5); };
$('#luckN').addEventListener('input', luck); luck();
// Hash chain: each line's hash covers the previous hash and the day's return.
const chain = [['2024-01-02', '+0.41%'], ['2024-01-03', '−0.17%'], ['2024-01-04', '+0.62%']];
let tampered = false;
const sha = async (t) => { try { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)); return [...new Uint8Array(b)].slice(0, 4).map((x) => x.toString(16).padStart(2, '0')).join(''); } catch { let h = 0; for (const c of t) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h.toString(16).padStart(8, '0'); } };
const drawChain = async () => {
  let prev = 'genesis', lines = [], broken = false, sealed = [];
  for (const [i, [d, r]] of chain.entries()) { const h = await sha(prev + d + r); sealed.push(h); prev = h; }
  // The record stores the hashes made when each day was booked; tampering edits the data after sealing.
  const shown = chain.map((x, i) => (tampered && i === 1 ? [x[0], '+9.99%'] : x));
  prev = 'genesis';
  for (const [i, [d, r]] of shown.entries()) { const h = await sha(prev + d + r); const ok = h === sealed[i] && !broken; if (!ok) broken = true; lines.push(`<span class="${ok ? '' : 'bad'}">${d}  ${r.padStart(7)}  ${sealed[i]}  ${ok ? '✓' : '✗ broken'}</span>`); prev = sealed[i]; }
  $('#chain').innerHTML = lines.join('\n');
};
$('#chainAdd').addEventListener('click', () => { const last = chain.at(-1)[0], d = new Date(last); d.setDate(d.getDate() + (d.getDay() === 5 ? 3 : 1)); chain.push([d.toISOString().slice(0, 10), `${Math.random() < 0.5 ? '−' : '+'}${(Math.random() * 0.8).toFixed(2)}%`]); if (chain.length > 7) chain.splice(0, 1); drawChain(); });
$('#chainTamper').addEventListener('click', (e) => { tampered = !tampered; e.currentTarget.textContent = tampered ? 'Undo the edit' : 'Edit day 2'; drawChain(); });
drawChain();
// Defer the heavier engine cards until they come into view.
if ('IntersectionObserver' in window) { const io = new IntersectionObserver((es) => { if (es.some((x) => x.isIntersecting)) { io.disconnect(); chal(); showReport('honest'); } }, { rootMargin: '200px' }); io.observe($('#chalBars')); } else { chal(); showReport('honest'); }

// ---------- results from the published records ----------
const rec = await records();
const cases = [];
if (rec.portfolio) { const h = rec.portfolio.holdout; cases.push(['Holdout', num(h.portfolio.sharpe), 'Sharpe on the last 30% of dates', `Equal weight ${num(h['equal weight'].sharpe)}. One period only.`]); }
if (rec.backcast) { const b = rec.backcast.results; cases.push(['Backcast 1996–2018', `−${pct(b.portfolio.maxDD, 0)}`, 'Worst drop through 2000–02 and 2008', `60/40 −${pct(b['60/40'].maxDD, 0)}. No Sharpe edge (${num(b.portfolio.sharpe)} vs ${num(b['60/40'].sharpe)}).`]); }
if (rec.crosscheck) { const c = rec.crosscheck; cases.push(['Cross-market', num(c.results.champion.sharpe), `Sharpe on ${c.funds} never-used funds`, `Equal weight ${num(c.equalWeight.sharpe)}. Not proven after ${c.tries} tries.`]); }
$('#cases').innerHTML = cases.map(([t, v, l, s]) => `<article class="mx-case"><span class="mx-n">${t}</span><b>${v}</b><span class="l">${l}</span><small>${s}</small><a href="/evidence.html">Read the record ›</a></article>`).join('');
const bench = [];
if (rec.zoo) { bench.push(['Strategy zoo', `${rec.zoo.passed}/${rec.zoo.tries}`, 'famous trading rules survive the luck correction']); const top = rec.zoo.rows.slice().sort((a, b) => b.sharpe - a.sharpe)[0]; bench.push([top.name, `${num(top.sharpe)} → ${num(top.cut)}`, `Sharpe of the best textbook rule, before and after counting ${rec.zoo.tries} tries`]); }
$('#bench').innerHTML = bench.map(([t, v, l]) => `<article class="mx-case"><span class="mx-n">${t}</span><b>${v}</b><span class="l">${l}</span></article>`).join('');
if (rec.crosscheck) $('#live').innerHTML = `<span>Tested on</span> <b>${rec.crosscheck.funds + (rec.universe?.symbols?.length || 0)} ETFs</b> <b>${rec.crosscheck.tries} versions</b> <b>1996–2026</b>`;
window.__landingReady = true;
