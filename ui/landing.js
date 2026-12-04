// Landing page: animated character field, scramble-in headline, the "lucky pick" illustration and real results.
import { mountShell } from './shell.js';
import { $, num, pct, records, toast } from './fmt.js';

mountShell('');
const calm = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || document.documentElement.classList.contains('calm');
const GLYPHS = '0123456789%$#+-=<>/\\()[]*~:.;';
const pick = () => GLYPHS[(Math.random() * GLYPHS.length) | 0];

// ---------- character field: a grid of characters lit by a slow-moving glow ----------
function field(cv) {
  const ctx = cv.getContext('2d'); let w = 0, h = 0, cells = [], t = 0, raf = 0, visible = true;
  const S = 15;
  const size = () => {
    const dpr = Math.min(2, devicePixelRatio || 1); w = cv.clientWidth; h = cv.clientHeight;
    cv.width = w * dpr; cv.height = h * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    cells = []; for (let y = S; y < h; y += S) for (let x = S / 2; x < w; x += S) cells.push({ x, y, c: pick(), r: Math.random() });
  };
  const draw = () => {
    ctx.clearRect(0, 0, w, h); ctx.font = '11px "IBM Plex Mono", monospace'; ctx.textAlign = 'center';
    const gx = w * (0.72 + 0.06 * Math.sin(t / 240)), gy = h * (0.58 + 0.08 * Math.cos(t / 300)), R = Math.max(w, h) * 0.55;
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
const prog = (el) => { const r = el.getBoundingClientRect(), vh = innerHeight; return Math.max(0, Math.min(1, (vh - r.top) / (r.height + vh))); };
let ticking = false;
const onScroll = () => {
  ticking = false;
  if (calm()) { tile.style.transform = ''; stack.style.setProperty('--gap', '70px'); return; }
  const p = prog(tileSec);
  tile.style.transform = `rotateX(${(0.5 - p) * 50}deg) rotateY(${(p - 0.5) * 70}deg) scale(${0.82 + Math.sin(p * Math.PI) * 0.28})`;
  const q = prog(how);
  stack.style.setProperty("--gap", `${30 + Math.min(1, Math.max(0, (q - 0.1) / 0.4)) * 95}px`);
};
addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(onScroll); } }, { passive: true });
onScroll();
if ('IntersectionObserver' in window) {
  const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { scramble(e.target); io.unobserve(e.target); } }), { threshold: 0.6 });
  document.querySelectorAll('[data-scramble-on-view]').forEach((h) => io.observe(h));
}

// ---------- FAQ ----------
document.querySelectorAll('.mx-show').forEach((b) => b.addEventListener('click', () => { const open = b.getAttribute('aria-expanded') !== 'true'; b.setAttribute('aria-expanded', String(open)); document.getElementById(b.getAttribute('aria-controls')).hidden = !open; b.innerHTML = open ? 'Hide answer <span aria-hidden="true">−</span>' : 'Show answer <span aria-hidden="true">+</span>'; }));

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
