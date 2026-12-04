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
  const ctx = cv.getContext('2d'); let frame = 9999, raf = 0, visible = false, timer = 0;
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
    if (!calm() && visible && shown < T) raf = requestAnimationFrame(draw);
    else if (!calm() && visible) { clearTimeout(timer); timer = setTimeout(() => { frame = 0; if (visible) draw(); }, 2800); }
  };
  if ('IntersectionObserver' in window) new IntersectionObserver(([e]) => { visible = e.isIntersecting; cancelAnimationFrame(raf); if (visible) { frame = 0; draw(); } }, { threshold: 0.3 }).observe(cv);
  addEventListener('resize', () => { if (!visible || calm()) draw(); });
  draw();
}

field($('#field'));
scramble($('[data-scramble]'));
film($('#film'));
$('#copyCmd').addEventListener('click', async () => { try { await navigator.clipboard.writeText($('#cmd').textContent); toast('Copied.'); } catch { toast('Select the command to copy it.'); } });

// ---------- results from the published records ----------
const rec = await records();
const st = [];
if (rec.backcast) { const b = rec.backcast.results; st.push([`−${pct(b.portfolio.maxDD, 0)}`, 'Worst drop, 1996–2018', `vs −${pct(b['60/40'].maxDD, 0)} for 60/40 and −${pct(b.SPY.maxDD, 0)} for SPY.`]); }
if (rec.portfolio) { const h = rec.portfolio.holdout; st.push([num(h.portfolio.sharpe), 'Sharpe on the holdout', `vs ${num(h['equal weight'].sharpe)} for equal weight. One period only.`]); }
if (rec.crosscheck) { const c = rec.crosscheck; st.push([num(c.results.champion.sharpe), `Sharpe on ${c.funds} never-used funds`, `vs ${num(c.equalWeight.sharpe)} for equal weight. Not proven after ${c.tries} tries.`]); }
if (rec.zoo) st.push([`${rec.zoo.passed}/${rec.zoo.tries}`, 'Textbook strategies that pass', 'Famous rules, judged honestly.']);
$('#stats').innerHTML = st.map(([v, l, s]) => `<div class="mx-stat"><b>${v}</b><span>${l}</span><small>${s}</small></div>`).join('');
if (rec.crosscheck) $('#live').innerHTML = `<span>Tested on</span> <b>${rec.crosscheck.funds + (rec.universe?.symbols?.length || 0)} ETFs</b> <b>${rec.crosscheck.tries} versions</b> <b>1996–2026</b>`;
window.__landingReady = true;
