// Landing page: the cinematic layer. A night chart lit by a drifting beam, headings that surface, the passage chart,
// the "lucky pick" film with a scrubber, a pinned exploding stack, a typing terminal, live engine cards (real engine,
// simulated samples), our own published results and a research marquee. Every loop pauses off-screen and when the tab
// is hidden, and everything is still and readable with reduced motion (OS setting or the site's own "Reduce motion").
import { mountShell, tilt } from './shell.js';
import { $, $$, esc, num, pct, records, toast } from './fmt.js';
import { sampleCsv, sampleBatch } from './verify-samples.js';
import { parseReturnsCsv } from '../validate.js';
import { challengeSizes, haircutSharpe } from '../stats.js';
import { mountEras } from './eras.js';
import { answers } from './answers.js';

mountShell('', { full: true });
const calm = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || document.documentElement.classList.contains('calm');
const fine = window.matchMedia?.('(pointer: fine)').matches ?? false;
mountEras(() => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || document.documentElement.classList.contains('calm'));
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const lerp = (a, b, k) => a + (b - a) * k;
const ease = (t) => 1 - (1 - t) ** 3;
const vh = () => window.innerHeight || 800;
// Start-up runs in pieces: each await lets the browser draw and take input before the next part of the page is built.
const breathe = () => (window.scheduler?.yield ? window.scheduler.yield() : new Promise((r) => setTimeout(r)));
/** Run cb while el is on screen; cb(true/false) on changes. */
const onView = (el, cb, opts = {}) => {
  if (!('IntersectionObserver' in window)) { cb(true); return; }
  new IntersectionObserver(([e]) => cb(e.isIntersecting), opts).observe(el);
};
/** Progress through a tall pinned section: 0 when its top reaches the viewport top, 1 when its bottom reaches the bottom. */
const pinProgress = (el) => { const r = el.getBoundingClientRect(); return clamp(-r.top / Math.max(1, r.height - vh())); };
/** Progress of an element passing through the viewport: 0 entering at the bottom, 1 leaving at the top. */
const viewProgress = (el) => { const r = el.getBoundingClientRect(); return clamp((vh() - r.top) / (r.height + vh())); };
/**
 * Text in an SVG is sized in the drawing's own units, so a drawing shown smaller than it was drawn shrinks its words
 * too (the passage chart is drawn 1000 wide and shown 360 wide on a phone). Each drawing passed here gets --k, its
 * shown width over its drawn width, and verify.css sizes its labels by it so they stay readable at every width.
 */
const sizeVar = 'ResizeObserver' in window ? new ResizeObserver((es) => es.forEach((e) => {
  const vb = e.target.viewBox?.baseVal; if (vb?.width && e.contentRect.width) e.target.style.setProperty('--k', (e.contentRect.width / vb.width).toFixed(4));
})) : null;
const trackSize = (...svgs) => svgs.forEach((s) => s && sizeVar?.observe(s));

// ---------- 1. night chart: depth contours and soundings, lit by a slow, pointer-seeking glow ----------
// The chart is drawn once per size into an offscreen canvas, as on a nautical chart: a faint graticule, depth contours
// traced from a fixed relief (marching squares on a 12 px grid) and soundings in fathoms. Each frame shows the whole
// chart faintly and lights it where a pool of light and a long, slowly swaying beam fall, about 30 times a second.
// The light drifts at the same speed on a 60, 120 or 144 Hz screen, and stands still with reduced motion.
function field(cv) {
  const ctx = cv.getContext('2d');
  const chart = document.createElement('canvas'), mask = document.createElement('canvas'), lit = document.createElement('canvas');
  const cc = chart.getContext('2d'), mc = mask.getContext('2d'), lc = lit.getContext('2d');
  let w = 0, h = 0, dpr = 1, t = 0, raf = 0, last = 0, drawn = 0, visible = true, px = null, py = null, cx = null, cy = null;
  const host = cv.parentElement;
  host.addEventListener('pointermove', (e) => { const r = cv.getBoundingClientRect(); px = e.clientX - r.left; py = e.clientY - r.top; });
  host.addEventListener('pointerleave', () => { px = py = null; });
  // A fixed relief, so the chart is the same on every visit: shoals and deeps on a gentle swell (low is shallow).
  const hash = (i, j) => { let x = Math.imul(i * 374761393 + j * 668265263, 1274126177); x = Math.imul(x ^ (x >>> 13), 1274126177); return ((x ^ (x >>> 16)) >>> 0) / 4294967296; };
  const bumps = Array.from({ length: 9 }, (_, k) => ({ u: hash(k, 1), v: hash(k, 2), s: 0.08 + 0.16 * hash(k, 3), a: (hash(k, 4) < 0.6 ? -1 : 1) * (0.35 + 0.65 * hash(k, 5)) }));
  const depth = (u, v) => { let z = 0.5 + 0.08 * Math.sin(u * 7.1 + 1.3) * Math.cos(v * 5.3 - 0.7); for (const b of bumps) { const du = u - b.u, dv = (v - b.v) * 1.35; z += b.a * 0.22 * Math.exp(-(du * du + dv * dv) / (2 * b.s * b.s)); } return z; };
  // Marching squares: which edges a contour crosses in a cell, by its corners above the level (top-left 8, top-right
  // 4, bottom-right 2, bottom-left 1). Edges: 0 top, 1 right, 2 bottom, 3 left; saddles get two segments.
  const CASES = [[], [3, 2], [2, 1], [3, 1], [0, 1], [3, 0, 2, 1], [0, 2], [3, 0], [3, 0], [0, 2], [3, 2, 0, 1], [0, 1], [3, 1], [2, 1], [3, 2], []];
  const draw = () => {
    for (const c of [chart, mask, lit]) { c.width = cv.width; c.height = cv.height; }
    cc.setTransform(dpr, 0, 0, dpr, 0, 0);
    cc.strokeStyle = 'rgb(150,205,255)'; cc.fillStyle = 'rgb(175,218,255)'; cc.lineCap = 'round';
    cc.globalAlpha = 0.3; cc.lineWidth = 0.6; cc.beginPath();
    for (let x = 80; x < w; x += 160) { cc.moveTo(x, 0); cc.lineTo(x, h); }
    for (let y = 80; y < h; y += 160) { cc.moveTo(0, y); cc.lineTo(w, y); }
    cc.stroke();
    const g = 12, nx = Math.ceil(w / g) + 1, ny = Math.ceil(h / g) + 1, Z = new Float32Array(nx * ny);
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) Z[j * nx + i] = depth((i * g) / Math.max(1, w), (j * g) / Math.max(1, h));
    [0.2, 0.28, 0.36, 0.44, 0.52, 0.6, 0.68, 0.76].forEach((L, li) => {
      cc.globalAlpha = li % 2 ? 0.5 : 0.9; cc.lineWidth = li ? 0.9 : 1.4; cc.beginPath();
      for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
        const a = Z[j * nx + i], b = Z[j * nx + i + 1], c = Z[(j + 1) * nx + i + 1], d = Z[(j + 1) * nx + i];
        const k = (a > L ? 8 : 0) | (b > L ? 4 : 0) | (c > L ? 2 : 0) | (d > L ? 1 : 0), e = CASES[k];
        if (!e.length) continue;
        const x = i * g, y = j * g, f = (p, q) => (L - p) / (q - p);
        const at = [[x + g * f(a, b), y], [x + g, y + g * f(b, c)], [x + g * f(d, c), y + g], [x, y + g * f(a, d)]];
        for (let s = 0; s < e.length; s += 2) { cc.moveTo(at[e[s]][0], at[e[s]][1]); cc.lineTo(at[e[s + 1]][0], at[e[s + 1]][1]); }
      }
      cc.stroke();
    });
    // Soundings on a loose, staggered grid; the shallowest ground stays bare, as dry land would.
    cc.globalAlpha = 0.55; cc.font = '10px "Geist Mono", ui-monospace, monospace'; cc.textAlign = 'center';
    for (let r = 0, y = 46; y < h; r++, y += 66) for (let q = 0, x = 30 + (r % 2) * 33; x < w; q++, x += 66) {
      const sx = x + (hash(q, r + 99) - 0.5) * 22, sy = y + (hash(r, q + 77) - 0.5) * 18, z = depth(sx / Math.max(1, w), sy / Math.max(1, h));
      if (z > 0.22) cc.fillText(String(Math.round((z - 0.22) * 60) + 1), sx, sy);
    }
    cc.globalAlpha = 1;
  };
  const size = () => {
    dpr = Math.min(2, devicePixelRatio || 1); w = cv.clientWidth; h = cv.clientHeight;
    cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); draw();
  };
  const paint = () => {
    const ax = w * (0.56 + 0.06 * Math.sin(t / 260)), ay = h * (0.58 + 0.06 * Math.cos(t / 320));
    cx = cx == null ? ax : lerp(cx, px == null ? ax : ax + (px - ax) * 0.3, 0.05); cy = cy == null ? ay : lerp(cy, py == null ? ay : ay + (py - ay) * 0.3, 0.05);
    const R = Math.max(w, h) * 0.5, th = -0.5 + 0.06 * Math.sin(t / 400);
    // The light: a pool around the glow point and a long beam through it.
    mc.setTransform(1, 0, 0, 1, 0, 0); mc.globalCompositeOperation = 'source-over'; mc.clearRect(0, 0, mask.width, mask.height);
    mc.setTransform(dpr, 0, 0, dpr, 0, 0);
    let gr = mc.createRadialGradient(cx, cy, 0, cx, cy, R * 0.75); gr.addColorStop(0, '#000'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    mc.fillStyle = gr; mc.fillRect(0, 0, w, h);
    mc.globalCompositeOperation = 'lighter'; mc.translate(cx, cy); mc.rotate(th); mc.scale(1, 0.16);
    gr = mc.createRadialGradient(0, 0, 0, 0, 0, R * 1.7); gr.addColorStop(0, 'rgba(0,0,0,.9)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    mc.fillStyle = gr; mc.fillRect(-R * 1.7, -R * 1.7, R * 3.4, R * 3.4);
    // The lit chart is the chart kept only where the light falls; under it, the whole chart, faint.
    lc.globalCompositeOperation = 'source-over'; lc.clearRect(0, 0, lit.width, lit.height); lc.drawImage(chart, 0, 0);
    lc.globalCompositeOperation = 'destination-in'; lc.drawImage(mask, 0, 0);
    ctx.clearRect(0, 0, cv.width, cv.height);
    ctx.globalAlpha = 0.16; ctx.drawImage(chart, 0, 0);
    ctx.globalAlpha = 1; ctx.drawImage(lit, 0, 0);
  };
  const frame = (now) => {
    raf = 0;
    const moving = !calm() && visible && !document.hidden;
    if (moving && last) t += Math.min(4, (now - last) / (1000 / 60)); // t counts 60 Hz frames, whatever the screen's rate
    last = moving ? now : 0;
    if (!moving || !drawn || now - drawn >= 28) { drawn = moving ? now : 0; paint(); }
    if (moving) raf = requestAnimationFrame(frame);
  };
  const kick = () => { if (!raf) raf = requestAnimationFrame(frame); };
  size(); frame(performance.now());
  // The soundings are set in the site's mono face: draw the chart again once it has loaded.
  document.fonts?.ready.then(() => { draw(); drawn = 0; kick(); });
  let rt = 0; addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => { size(); drawn = 0; kick(); }, 120); });
  onView(cv, (v) => { visible = v; if (v) kick(); });
  document.addEventListener('visibilitychange', kick);
  document.addEventListener('compass:settings', kick);
}

// ---------- headings surface: each word comes up out of a blur, in turn (the real text stays the accessible name) ----------
// Words are wrapped in plain inline spans inside their own parent, so accents such as <em> keep their style, and only
// their opacity and blur change. Nothing moves a line or the page. The real text returns once the last word is up.
function surface(el) {
  if (!el) return;
  const text = el.textContent, html = el.innerHTML; el.setAttribute('aria-label', text);
  if (calm()) return;
  const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), nodes = [];
  while (walk.nextNode()) nodes.push(walk.currentNode);
  let n = 0;
  nodes.forEach((node) => {
    const frag = document.createDocumentFragment();
    node.textContent.split(/(\s+)/).forEach((part) => {
      if (!part) return;
      if (!part.trim()) { frag.append(part); return; }
      const sp = document.createElement('span'); sp.className = 'mx-surf'; sp.style.setProperty('--i', n++); sp.setAttribute('aria-hidden', 'true'); sp.textContent = part; frag.append(sp);
    });
    node.replaceWith(frag);
  });
  setTimeout(() => { el.innerHTML = html; }, 1000 + n * 75);
}

// ---------- 2. the compass tile: brushed metal, engraved emblem, real thickness ----------
/** The engraved emblem: every cut gets an inner shadow on its top-left wall and a highlight on its bottom-right wall. */
function emblem(id) {
  return `<svg viewBox="0 0 200 200" aria-hidden="true" focusable="false"><defs>
    <linearGradient id="cf${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#8b8e96"/><stop offset="1" stop-color="#c9cbd1"/></linearGradient>
    <linearGradient id="cd${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#5f626a"/><stop offset="1" stop-color="#8f929a"/></linearGradient>
    <radialGradient id="cp${id}" cx=".36" cy=".34" r=".75"><stop offset="0" stop-color="#ffffff"/><stop offset=".55" stop-color="#cfd1d6"/><stop offset="1" stop-color="#777a82"/></radialGradient>
    <filter id="ce${id}" x="-6%" y="-6%" width="112%" height="112%" color-interpolation-filters="sRGB">
      <feOffset in="SourceAlpha" dx="1.8" dy="1.8" result="o1"/><feComposite in="SourceAlpha" in2="o1" operator="out" result="tl"/>
      <feGaussianBlur in="tl" stdDeviation=".8" result="tlb"/><feFlood flood-color="#17181c" flood-opacity=".92"/><feComposite in2="tlb" operator="in"/><feComposite in2="SourceAlpha" operator="in" result="sh"/>
      <feOffset in="SourceAlpha" dx="-1.2" dy="-1.2" result="o2"/><feComposite in="SourceAlpha" in2="o2" operator="out" result="br"/>
      <feGaussianBlur in="br" stdDeviation=".55" result="brb"/><feFlood flood-color="#ffffff" flood-opacity=".95"/><feComposite in2="brb" operator="in"/><feComposite in2="SourceAlpha" operator="in" result="hl"/>
      <feOffset in="SourceAlpha" dx=".9" dy=".9" result="o3"/><feComposite in="o3" in2="SourceAlpha" operator="out" result="lip"/>
      <feFlood flood-color="#ffffff" flood-opacity=".55"/><feComposite in2="lip" operator="in" result="lipc"/>
      <feMerge><feMergeNode in="SourceGraphic"/><feMergeNode in="sh"/><feMergeNode in="hl"/><feMergeNode in="lipc"/></feMerge>
    </filter>
    <filter id="cs${id}" x="-50%" y="-50%" width="200%" height="200%"><feDropShadow dx=".8" dy="1.4" stdDeviation="1.1" flood-color="#000" flood-opacity=".55"/></filter>
  </defs>
  <g filter="url(#ce${id})">
    <circle cx="100" cy="100" r="76" fill="none" stroke="url(#cf${id})" stroke-width="9"/>
    <path d="M100 13v9M100 178v9M13 100h9M178 100h9" stroke="url(#cf${id})" stroke-width="4" stroke-linecap="round"/>
    <path d="M100 30 113 100 100 170 87 100Z" fill="url(#cf${id})"/>
    <path d="M100 30 113 100 100 170Z" fill="url(#cd${id})"/>
    <path d="M46 100 100 91 154 100 100 109Z" fill="url(#cf${id})"/>
    <path d="M46 100 100 109 154 100Z" fill="url(#cd${id})"/>
  </g>
  <g filter="url(#cs${id})"><circle cx="100" cy="100" r="9" fill="url(#cp${id})"/><circle cx="100" cy="100" r="3.2" fill="#6d7078"/></g></svg>`;
}
function buildTile(host, id, slices = 12) {
  const t = parseFloat(getComputedStyle(host).getPropertyValue('--t')) || 14;
  const sl = Array.from({ length: slices }, (_, i) => `<i class="cmp-slice${i === slices - 1 ? ' back' : ''}" style="--z:${(((i + 1) * t) / slices).toFixed(2)}"></i>`).join('');
  host.innerHTML = `${sl}<div class="cmp-face">${emblem(id)}<i class="cmp-spec"></i><i class="cmp-spec hard"></i></div>`;
}
/** Light position on the metal follows the tile's turn: the highlight slides the opposite way to the rotation. */
const light = (el, rx, ry) => { el.style.setProperty('--lx', `${(42 - ry * 1.15).toFixed(1)}%`); el.style.setProperty('--ly', `${(30 + rx * 1.1).toFixed(1)}%`); };

// ---------- 2. the chart room: an engraved night chart of the backtest passage; scrolling plots the course ----------
// Illustration, not data: the islands are the traps the checks look for, the course is the order Compass checks them in.
function chartMotion() {
  const sec = $('#tileSec'), fig = $('#chart'), svg = $('#chartSvg');
  let seed = 23; const r = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const INK = '#EADFC8', f1 = (v) => v.toFixed(1);
  const isles = [
    { x: 330, y: 170, r: 66, n: 'Overfit Reef', lx: 330, ly: 178 },
    { x: 650, y: 455, r: 54, n: 'Look-ahead Shoals', lx: 650, ly: 462 },
    { x: 830, y: 250, r: 46, n: 'Survivorship Bank', lx: 830, ly: 256 },
    { x: 420, y: 545, r: 44, n: 'Lucky Isle', lx: 420, ly: 551 },
  ];
  const blob = (c, rad, wob) => {
    const pts = Array.from({ length: 14 }, (_, k) => { const a = (k / 14) * Math.PI * 2, q = rad * (1 + wob[k]); return [c.x + Math.cos(a) * q * 1.25, c.y + Math.sin(a) * q * 0.85]; });
    const m = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    let d = `M${pts.map((p, k) => m(p, pts[(k + 1) % 14])).at(-1).map(f1).join(' ')}`;
    pts.forEach((p, k) => { const e = m(p, pts[(k + 1) % 14]); d += `Q${f1(p[0])} ${f1(p[1])} ${f1(e[0])} ${f1(e[1])}`; });
    return d + 'Z';
  };
  let s = `<defs><radialGradient id="chV" cx=".5" cy=".5" r=".75"><stop offset=".55" stop-color="#0a1c2c"/><stop offset="1" stop-color="#040b13"/></radialGradient>
    <pattern id="chH" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(35)"><path d="M0 0V6" stroke="${INK}" stroke-opacity=".22" stroke-width="1"/></pattern></defs>
    <rect width="1000" height="620" fill="url(#chV)"/>`;
  for (let x = 100; x < 1000; x += 100) s += `<path d="M${x} 22V598" stroke="${INK}" stroke-opacity=".06"/>`;
  for (let y = 100; y < 620; y += 100) s += `<path d="M22 ${y}H978" stroke="${INK}" stroke-opacity=".06"/>`;
  // Neatline with the alternating scale bars every chart has.
  s += `<rect x="14" y="14" width="972" height="592" fill="none" stroke="${INK}" stroke-opacity=".55"/><rect x="22" y="22" width="956" height="576" fill="none" stroke="${INK}" stroke-opacity=".3"/>`;
  for (let x = 22, k = 0; x < 978; x += 24, k++) if (k % 2) s += `<rect x="${x}" y="14" width="24" height="8" fill="${INK}" fill-opacity=".4"/><rect x="${x}" y="598" width="24" height="8" fill="${INK}" fill-opacity=".4"/>`;
  for (let y = 22, k = 0; y < 598; y += 24, k++) if (k % 2) s += `<rect x="14" y="${y}" width="8" height="${Math.min(24, 598 - y)}" fill="${INK}" fill-opacity=".4"/><rect x="978" y="${y}" width="8" height="${Math.min(24, 598 - y)}" fill="${INK}" fill-opacity=".4"/>`;
  // Soundings: depth figures scattered over open water.
  for (let k = 0; k < 70; k++) {
    const x = 40 + r() * 920, y = 40 + r() * 540, v = String(4 + Math.floor(r() * 46));
    if (isles.some((i) => Math.hypot((x - i.x) / 1.25, y - i.y) < i.r + 46) || Math.hypot(x - 150, y - 150) < 125 || (x > 690 && y < 140)) continue;
    s += `<text x="${f1(x)}" y="${f1(y)}" class="snd">${v}</text>`;
  }
  // Islands with depth contours; the hazards Compass checks for.
  isles.forEach((i) => {
    const wob = Array.from({ length: 14 }, () => (r() - 0.5) * 0.36);
    s += `<path d="${blob(i, i.r + 34, wob)}" fill="none" stroke="${INK}" stroke-opacity=".16" stroke-dasharray="2 5"/>`;
    s += `<path d="${blob(i, i.r + 17, wob)}" fill="none" stroke="${INK}" stroke-opacity=".28"/>`;
    s += `<path d="${blob(i, i.r, wob)}" fill="#0f2333" stroke="${INK}" stroke-opacity=".75" stroke-width="1.3"/><path d="${blob(i, i.r, wob)}" fill="url(#chH)"/>`;
    s += `<text x="${i.lx}" y="${i.ly}" class="isl">${i.n}</text>`;
  });
  // A 32-point rose, engraved.
  const R = (cx, cy) => {
    let g = `<g class="rose" transform="translate(${cx} ${cy})"><circle r="104" fill="none" stroke="${INK}" stroke-opacity=".5"/><circle r="96" fill="none" stroke="${INK}" stroke-opacity=".3"/><circle r="58" fill="none" stroke="${INK}" stroke-opacity=".25"/>`;
    for (let d = 0; d < 360; d += 5) { const a = (d * Math.PI) / 180, l = d % 45 === 0 ? 12 : d % 15 === 0 ? 8 : 4; g += `<path d="M${f1(Math.sin(a) * 104)} ${f1(-Math.cos(a) * 104)}L${f1(Math.sin(a) * (104 - l))} ${f1(-Math.cos(a) * (104 - l))}" stroke="${INK}" stroke-opacity=".6"/>`; }
    for (let k = 0; k < 32; k++) {
      const a = (k / 32) * Math.PI * 2, len = k % 8 === 0 ? 92 : k % 4 === 0 ? 70 : k % 2 === 0 ? 52 : 38, w = k % 8 === 0 ? 11 : k % 4 === 0 ? 8 : 4;
      const tip = [Math.sin(a) * len, -Math.cos(a) * len], l = [Math.sin(a - Math.PI / 2) * w, -Math.cos(a - Math.PI / 2) * w], rr = [-l[0], -l[1]];
      g += `<path d="M0 0L${f1(l[0])} ${f1(l[1])}L${f1(tip[0])} ${f1(tip[1])}Z" fill="${INK}" fill-opacity="${k % 8 === 0 ? '.85' : '.5'}"/><path d="M0 0L${f1(rr[0])} ${f1(rr[1])}L${f1(tip[0])} ${f1(tip[1])}Z" fill="#071624" stroke="${INK}" stroke-opacity=".7" stroke-width=".8"/>`;
    }
    g += `<text y="-108" class="rn">N</text><path id="chNeedle" d="M0 -84V0" stroke="#FF9367" stroke-width="2.4" stroke-linecap="round"/><circle r="4" fill="#FF9367"/></g>`;
    return g;
  };
  s += R(150, 150);
  // The cartouche: the chart's title block.
  // It grows about its top-right corner on smaller screens (verify.css); "Illustration, not to scale" is the figure's
  // caption, under the map, where it can be read at any width.
  s += `<g class="cart"><g transform="translate(710 40)"><rect width="250" height="72" fill="#071624" stroke="${INK}" stroke-opacity=".6"/><rect x="5" y="5" width="240" height="62" fill="none" stroke="${INK}" stroke-opacity=".3"/>
    <text x="125" y="32" class="ct1">The Backtest Passage</text><text x="125" y="54" class="ct2">hazards charted from the research</text></g></g>`;
  // The course, the waypoints and the vessel.
  const D = 'M70 560C170 470 250 360 390 318S600 290 700 340S840 420 912 470';
  s += `<path d="${D}" fill="none" stroke="${INK}" stroke-opacity=".3" stroke-dasharray="3 6"/><path id="chCourse" d="${D}" fill="none" stroke="#FF9367" stroke-width="2.2" stroke-linecap="round"/>`;
  s += `<g id="chWps"></g><g class="lh" transform="translate(912 470)"><g clip-path="url(#chC)"><path class="beam" d="M0 0L86 -24A90 90 0 0 1 86 24Z" fill="url(#chB)"/></g><circle r="7" fill="#071624" stroke="${INK}"/><circle r="3" fill="#FFE7B8"/></g>`;
  s = s.replace('</defs>', `<linearGradient id="chB"><stop offset="0" stop-color="#FFE7B8" stop-opacity=".55"/><stop offset="1" stop-color="#FFE7B8" stop-opacity="0"/></linearGradient><clipPath id="chC"><rect x="-890" y="-448" width="956" height="576"/></clipPath></defs>`);
  s += `<text x="70" y="590" class="wp0">Your backtest</text><g id="chShip"><path d="M10 0L-7 -6L-4 0L-7 6Z" fill="#fff"/></g>`;
  svg.innerHTML = s;
  trackSize(svg);
  const course = $('#chCourse'), ship = $('#chShip'), needle = $('#chNeedle'), wps = $('#chWps'), L = course.getTotalLength();
  course.style.strokeDasharray = `${L} ${L}`;
  const WP = [[0.2, 'Data checked'], [0.46, 'Look-ahead cleared'], [0.72, 'Luck counted'], [1, 'Verdict']];
  wps.innerHTML = WP.map(([t, n], k) => { const p = course.getPointAtLength(t * L); return `<g class="wp" transform="translate(${f1(p.x)} ${f1(p.y)})"><g class="wpm"><circle r="9" fill="#071624" stroke="${INK}"/><text y="4" class="wpn">${k + 1}</text></g><g class="wpt"><text x="${k === 3 ? -16 : 14}" y="${k % 2 ? 26 : -14}" class="wpl${k === 3 ? ' end' : ''}">${n}</text></g></g>`; }).join('');
  // Keep the soundings off the course line and its labels.
  const near = Array.from({ length: 80 }, (_, k) => course.getPointAtLength((k / 79) * L));
  $$('.snd', svg).forEach((t) => { const x = +t.getAttribute('x'), y = +t.getAttribute('y'); if (near.some((q) => Math.hypot(q.x - x, q.y - y) < 40)) t.style.display = 'none'; });
  const wpEls = $$('.wp', wps);
  let cur = 0, lean = { x: 0, y: 0 }, raf = 0, visible = false;
  if (fine) sec.addEventListener('pointermove', (e) => { lean = { x: e.clientX / innerWidth - 0.5, y: e.clientY / innerHeight - 0.5 }; kick(); });
  sec.addEventListener('pointerleave', () => { lean = { x: 0, y: 0 }; kick(); });
  const goal = () => (calm() ? 1 : clamp(pinProgress(sec) * 1.15));
  const frame = () => {
    raf = 0;
    const g = goal(), d = g - cur; cur = calm() ? g : cur + d * 0.1;
    const at = Math.max(0.001, cur) * L, p = course.getPointAtLength(at), q = course.getPointAtLength(Math.min(L, at + 2)), b = course.getPointAtLength(Math.max(0, at - 2));
    const ang = (Math.atan2(q.y - b.y, q.x - b.x) * 180) / Math.PI;
    course.style.strokeDashoffset = f1(L - at);
    ship.setAttribute('transform', `translate(${f1(p.x)} ${f1(p.y)}) rotate(${f1(ang)})`);
    needle.setAttribute('transform', `rotate(${f1(ang + 90)})`);
    wpEls.forEach((w, k) => w.classList.toggle('on', cur >= WP[k][0] - 0.01));
    fig.style.transform = calm() ? '' : `rotateX(${f1(16 - cur * 14 - lean.y * 6)}deg) rotateY(${f1(lean.x * 8)}deg) scale(${(0.94 + cur * 0.06).toFixed(3)})`;
    if (Math.abs(d) > 0.0005 && visible && !document.hidden) raf = requestAnimationFrame(frame);
  };
  const kick = () => { if (!raf && visible) raf = requestAnimationFrame(frame); };
  cur = goal(); visible = true; frame(); visible = false;
  onView(sec, (v) => { visible = v; kick(); });
  addEventListener('scroll', kick, { passive: true });
  document.addEventListener('compass:settings', () => { visible = true; frame(); });
}

// ---------- 3. the lucky pick: 40 random walks with no edge; the best is chosen, then meets new data ----------
function film(cv, scrub, out) {
  const N = 40, T = 260, cut = 170;
  let seed = 11; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const gauss = () => { let u = 0, v = 0; while (!u) u = rnd(); while (!v) v = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
  const paths = Array.from({ length: N }, () => { let x = 0; return Array.from({ length: T }, (_, i) => (i ? (x += gauss() * 0.018) : 0)); });
  const best = paths.reduce((b, p, i) => (p[cut] > paths[b][cut] ? i : b), 0);
  const after = paths[(best + 7) % N]; // after the pick the same strategy keeps its zero edge: its later path is just more noise
  const flat = paths.flat(), lo = Math.min(...flat), hi = Math.max(...flat);
  const ctx = cv.getContext('2d');
  // The 39 grey walks never change, and stroking them every frame was most of the film's cost. They are drawn once, in
  // full, on a layer the canvas's size, and each frame copies that layer up to the "now" line.
  const layer = document.createElement('canvas'), lc = layer.getContext('2d');
  let pos = calm() ? T - 1 : 0, raf = 0, last = 0, visible = false, paused = false, hold = 0, day = -1;
  const draw = () => {
    const dpr = Math.min(2, devicePixelRatio || 1), w = cv.clientWidth, h = cv.clientHeight, W = Math.round(w * dpr), H = Math.round(h * dpr);
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, w, h);
    const X = (i) => 36 + (i / (T - 1)) * (w - 72), Y = (v) => h - 44 - ((v - lo) / (hi - lo)) * (h - 104);
    if (layer.width !== W || layer.height !== H) {
      layer.width = W; layer.height = H;
      lc.setTransform(dpr, 0, 0, dpr, 0, 0); lc.strokeStyle = 'rgba(170,175,200,.16)'; lc.lineWidth = 1;
      paths.forEach((p, k) => { if (k === best) return; lc.beginPath(); for (let i = 0; i <= cut; i++) lc[i ? 'lineTo' : 'moveTo'](X(i), Y(p[i])); lc.stroke(); });
    }
    const shown = Math.round(pos) + 1;
    ctx.font = '11px "Geist Mono", ui-monospace, monospace'; ctx.textAlign = 'center';
    // where the backtest ends and the luckiest is picked
    ctx.strokeStyle = 'rgba(255,255,255,.14)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(X(cut), 44); ctx.lineTo(X(cut), h - 30); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.fillText('PICKED', X(cut), h - 14);
    const upto = shown > cut + 1 ? W : Math.min(W, Math.ceil(X(shown - 1) * dpr));
    if (shown > 1) ctx.drawImage(layer, 0, 0, upto, H, 0, 0, upto / dpr, h);
    const b = paths[best];
    ctx.beginPath(); for (let i = 0; i < Math.min(shown, cut + 1); i++) ctx[i ? 'lineTo' : 'moveTo'](X(i), Y(b[i]));
    ctx.strokeStyle = '#B5E0FF'; ctx.lineWidth = 2; ctx.shadowColor = 'rgba(130,203,255,.9)'; ctx.shadowBlur = 14; ctx.stroke(); ctx.shadowBlur = 0;
    if (shown > cut + 1) {
      ctx.beginPath(); for (let i = cut; i < shown; i++) ctx[i === cut ? 'moveTo' : 'lineTo'](X(i), Y(b[cut] + after[i] - after[cut]));
      ctx.strokeStyle = '#F87171'; ctx.lineWidth = 2; ctx.stroke();
    }
    // the moving "now" line
    const nx = X(shown - 1);
    ctx.strokeStyle = 'rgba(255,147,103,.75)'; ctx.setLineDash([4, 5]); ctx.beginPath(); ctx.moveTo(nx, 44); ctx.lineTo(nx, h - 30); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = '#FF9367'; ctx.fillText('NOW', clamp(nx, 30, w - 30), 38);
    ctx.font = '12px "Geist Mono", ui-monospace, monospace'; ctx.fillStyle = 'rgba(255,255,255,.85)';
    ctx.fillText(shown > cut + 1 ? 'NEW DATA: THE EDGE WAS LUCK' : 'IN THE BACKTEST: LOOKS LIKE SKILL', w / 2, 20);
    if (Math.round(pos) !== day) {
      day = Math.round(pos);
      scrub.value = String(day);
      out.textContent = `Day ${day}`;
      scrub.setAttribute('aria-valuetext', `Day ${day} of ${T - 1}, ${day > cut ? 'after the pick: new data' : 'inside the backtest'}`);
    }
  };
  // 1.3 days per 60 Hz frame (about 80 a second), measured in time, so the film runs at one speed on any screen.
  const tick = (now) => {
    raf = 0;
    if (calm() || paused || !visible || document.hidden) { last = 0; draw(); return; }
    const k = last ? Math.min(4, (now - last) / (1000 / 60)) : 1; last = now;
    if (pos >= T - 1) { if (!hold) hold = performance.now(); if (performance.now() - hold > 2600) { pos = 0; hold = 0; } }
    else pos = Math.min(T - 1, pos + 1.3 * k);
    draw(); raf = requestAnimationFrame(tick);
  };
  const kick = () => { cancelAnimationFrame(raf); last = 0; raf = requestAnimationFrame(tick); };
  onView(cv, (v) => { visible = v; kick(); }, { threshold: 0.25 });
  let rt = 0; addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(draw, 100); });
  scrub.addEventListener('input', () => { pos = Number(scrub.value); hold = 0; if (!paused) api.setPaused(true); draw(); });
  document.addEventListener('compass:settings', () => { if (calm()) { pos = T - 1; } kick(); });
  draw();
  const api = {
    paused: () => paused,
    setPaused(p) { paused = p; if (!p && pos >= T - 1) pos = 0; onToggle?.(p); kick(); },
  };
  let onToggle = null; api.onToggle = (f) => { onToggle = f; };
  return api;
}

// ---------- count-up numbers (the final value is the accessible text; width is fixed so nothing shifts) ----------
const NUM_RE = /[−-]?\d+(?:\.\d+)?/g;
function countUp(el, text, dur = 1400) {
  el.innerHTML = `<span class="sr">${esc(text)}</span><span aria-hidden="true">${esc(text)}</span>`;
  const vis = el.lastChild;
  if (calm()) return;
  vis.style.minWidth = `${vis.getBoundingClientRect().width}px`;
  const parts = []; let last = 0;
  text.replace(NUM_RE, (m, at) => { parts.push(text.slice(last, at)); const neg = /^[−-]/.test(m); const v = Math.abs(parseFloat(m.replace('−', '-'))); const d = (m.split('.')[1] || '').length; parts.push({ v, d, neg }); last = at + m.length; return m; });
  parts.push(text.slice(last));
  const t0 = performance.now();
  const step = (now) => {
    const k = ease(clamp((now - t0) / dur));
    vis.textContent = parts.map((p) => (typeof p === 'string' ? p : `${p.neg ? '−' : ''}${(p.v * k).toFixed(p.d)}`)).join('');
    if (k < 1) requestAnimationFrame(step); else vis.textContent = text;
  };
  vis.textContent = parts.map((p) => (typeof p === 'string' ? p : `${p.neg ? '−' : ''}${(0).toFixed(p.d)}`)).join('');
  requestAnimationFrame(step);
}
/** Tween a number shown in el from its current value to `to`. */
function tween(el, to, fmt, dur = 420) {
  const from = Number(el.dataset.v ?? to); el.dataset.v = String(to);
  if (calm() || from === to) { el.textContent = fmt(to); return; }
  const t0 = performance.now();
  const step = (now) => { const k = ease(clamp((now - t0) / dur)); el.textContent = fmt(lerp(from, to, k)); if (k < 1 && el.dataset.v === String(to)) requestAnimationFrame(step); };
  requestAnimationFrame(step);
}

// ---------- boot the hero, tile and film ----------
// The strip of eras (above) and the headline go first; anything that only draws inside a box of set size comes after.
surface($('[data-surface]'));
// Set before the first pause: set after a frame has been drawn, it counted as a shift of the hero.
// Hero parallax and the reading-progress line share one scroll handler.
const heroIn = $('#heroIn'), fieldCv = $('#field'), bar = $('#progress');
let sTick = false;
const onScroll = () => {
  sTick = false;
  const y = scrollY, max = document.documentElement.scrollHeight - vh();
  bar.style.transform = `scaleX(${clamp(max > 0 ? y / max : 0).toFixed(4)})`;
  if (calm() || y > vh() * 1.2) { if (calm()) { heroIn.style.transform = fieldCv.style.transform = ''; } return; }
  fieldCv.style.transform = `translate3d(0, ${(y * 0.45).toFixed(1)}px, 0)`;
  // Parallax and fade only where the hero fits on one screen (side by side); stacked, the report card must stay readable.
  const wide = window.innerWidth > 1080;
  heroIn.style.transform = wide ? `translate3d(0, ${(y * 0.18).toFixed(1)}px, 0)` : '';
  heroIn.style.opacity = wide ? String(clamp(1 - y / (vh() * 0.9), 0.1, 1)) : '';
};
addEventListener('scroll', () => { if (!sTick) { sTick = true; requestAnimationFrame(onScroll); } }, { passive: true });
onScroll();
await breathe();
field($('#field'));
await breathe();
chartMotion();
await breathe();
{ const ld = $('#logDate'); if (ld) ld.textContent = new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }); }
const filmCtl = film($('#film'), $('#filmScrub'), $('#filmDay'));
const filmBtn = $('#filmToggle');
const setFilmBtn = (p) => { filmBtn.setAttribute('aria-pressed', String(p)); filmBtn.innerHTML = p ? 'Play <span aria-hidden="true">▶</span>' : 'Pause <span aria-hidden="true">❚❚</span>'; };
filmCtl.onToggle(setFilmBtn);
filmBtn.addEventListener('click', () => filmCtl.setPaused(!filmCtl.paused()));
const copy = async (text) => { try { await navigator.clipboard.writeText(text); toast('Copied.'); } catch { toast('Select the text to copy it.'); } };
$('#copyCmd').addEventListener('click', () => copy('npm start'));


await breathe();
// ---------- 4. the verdict dial: an engraved instrument; the needle travels the scale as the section scrolls ----------
(() => {
  const svg = $('#dialSvg'), sec = $('#dial'); if (!svg) return;
  const INK = '#EADFC8', cx = 220, cy = 250, R = 190, f1 = (v) => v.toFixed(1);
  const pt = (deg, r) => { const a = ((deg - 90) * Math.PI) / 180; return [cx + Math.cos(a) * r, cy + Math.sin(a) * r]; };
  const arc = (a0, a1, r) => { const [x0, y0] = pt(a0, r), [x1, y1] = pt(a1, r); return `M${f1(x0)} ${f1(y0)}A${r} ${r} 0 0 1 ${f1(x1)} ${f1(y1)}`; };
  // Four zones across -80°…80°, the verdicts Compass can give.
  const Z = [[-80, -40, 'Likely overfit', '#FF6B5B'], [-40, 0, 'Unproven', '#FFB86B'], [0, 40, 'Promising', '#9FD7FF'], [40, 80, 'Verified', '#27C93F']];
  let g = `<path d="${arc(-86, 86, R + 14)}" fill="none" stroke="${INK}" stroke-opacity=".35"/><path d="${arc(-86, 86, R - 46)}" fill="none" stroke="${INK}" stroke-opacity=".18"/>`;
  Z.forEach(([a, b, , c]) => { g += `<path d="${arc(a + 0.8, b - 0.8, R - 14)}" fill="none" stroke="${c}" stroke-width="10" stroke-opacity=".55"/>`; });
  for (let d = -80; d <= 80; d += 2) { const l = d % 20 === 0 ? 16 : d % 10 === 0 ? 10 : 5, [x0, y0] = pt(d, R + 4), [x1, y1] = pt(d, R + 4 - l); g += `<path d="M${f1(x0)} ${f1(y0)}L${f1(x1)} ${f1(y1)}" stroke="${INK}" stroke-opacity="${d % 20 === 0 ? '.8' : '.4'}"/>`; }
  Z.forEach(([a, b, n]) => { const [x, y] = pt((a + b) / 2, R - 40); g += `<text x="${f1(x)}" y="${f1(y)}" class="dz">${n}</text>`; });
  g += `<text x="${cx}" y="${cy + 52}" class="dt">THE VERDICT</text><text x="4" y="${cy + 6}" class="ds l">luck</text><text x="436" y="${cy + 6}" class="ds r">skill</text>`;
  g += `<g id="dialNeedle"><path d="M${cx} ${cy - R + 6}L${cx + 5} ${cy}L${cx - 5} ${cy}Z" fill="#FF9367"/><path d="M${cx} ${cy + 26}L${cx + 5} ${cy}L${cx - 5} ${cy}Z" fill="${INK}" fill-opacity=".6"/></g><circle cx="${cx}" cy="${cy}" r="9" fill="#0b0b0e" stroke="${INK}"/><circle cx="${cx}" cy="${cy}" r="3" fill="${INK}"/>`;
  svg.innerHTML = g;
  trackSize(svg);
  const nd = $('#dialNeedle');
  let cur = -80, raf = 0, vis = false;
  // Down the page the needle sweeps from "likely overfit" toward "verified", with a little instrument wobble.
  const goal = () => (calm() ? 52 : -80 + clamp(viewProgress(sec) * 1.6 - 0.2) * 132);
  const frame = () => { raf = 0; const gl = goal(), d = gl - cur; cur = calm() ? gl : cur + d * 0.08; nd.setAttribute('transform', `rotate(${f1(cur + Math.sin(performance.now() / 700) * (calm() ? 0 : 0.6))} ${cx} ${cy})`); if (vis && !document.hidden && !calm()) raf = requestAnimationFrame(frame); };
  onView(sec, (v) => { vis = v; if (v && !raf) raf = requestAnimationFrame(frame); });
  frame();
})();

await breathe();
// ---------- 5. the stack: four machined plates (file, scanner, 40 tries, verdict), pinned explode, connectors ----------
(() => {
  let seed = 7; const r = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const gs = () => Math.sqrt(-2 * Math.log(Math.max(1e-9, r()))) * Math.cos(2 * Math.PI * r());
  // Layer 2: a scanner over 14 × 14 days of returns. Most cells are ordinary; three are flagged (a spike, a gap and a
  // day that matches the market's own move), the kinds of problem the data checks look for. Illustration.
  const N = 14, S = 300 / N; let scan = '<rect width="300" height="300" fill="#07121b"/>';
  const flagged = { 31: 'spike', 96: 'gap', 158: 'same-day' };
  for (let i = 0; i < N * N; i++) {
    const x = (i % N) * S, y = Math.floor(i / N) * S, v = gs();
    if (flagged[i] === 'gap') { scan += `<rect x="${(x + 2).toFixed(1)}" y="${(y + 2).toFixed(1)}" width="${(S - 4).toFixed(1)}" height="${(S - 4).toFixed(1)}" rx="2" fill="none" stroke="#FF9367" stroke-dasharray="3 2"/>`; continue; }
    const a = Math.min(0.85, 0.12 + Math.abs(v) * 0.28), c = v >= 0 ? '120,199,255' : '255,147,103';
    scan += `<rect x="${(x + 2).toFixed(1)}" y="${(y + 2).toFixed(1)}" width="${(S - 4).toFixed(1)}" height="${(S - 4).toFixed(1)}" rx="2" fill="rgba(${c},${(flagged[i] ? 0.95 : a).toFixed(2)})"/>`;
    if (flagged[i]) scan += `<rect x="${(x - 1).toFixed(1)}" y="${(y - 1).toFixed(1)}" width="${(S + 2).toFixed(1)}" height="${(S + 2).toFixed(1)}" rx="4" fill="none" stroke="#FF6B5B" stroke-width="2" class="flag"/>`;
  }
  $('#scanSvg').innerHTML = scan;
  // Layer 3: forty versions of a strategy with no edge at all. The luckiest is lit; the dashed line is where its
  // result lands once all forty tries are counted. Illustration.
  const paths = [];
  for (let k = 0; k < 40; k++) { let y = 0; const p = [0]; for (let t = 1; t <= 60; t++) { y += gs() * 4; p.push(y); } paths.push(p); }
  const best = paths.reduce((b, p, i) => (p.at(-1) > paths[b].at(-1) ? i : b), 0);
  const lo = Math.min(...paths.flat()), hi = Math.max(...paths.flat()), Y = (v) => (270 - ((v - lo) / (hi - lo)) * 240).toFixed(1);
  let fan = '<rect width="300" height="300" fill="#060a10"/>';
  for (let i = 30; i < 300; i += 30) fan += `<path d="M${i} 0V300M0 ${i}H300" stroke="rgba(120,199,255,.08)"/>`;
  paths.forEach((p, i) => { if (i === best) return; fan += `<path d="${p.map((v, t) => `${t ? 'L' : 'M'}${(15 + t * 4.5).toFixed(1)} ${Y(v)}`).join('')}" fill="none" stroke="rgba(120,199,255,.28)" stroke-width="1"/>`; });
  const bp = paths[best];
  fan += `<path d="${bp.map((v, t) => `${t ? 'L' : 'M'}${(15 + t * 4.5).toFixed(1)} ${Y(v)}`).join('')}" fill="none" stroke="#fff" stroke-width="2.4" class="best"/>`;
  fan += `<circle cx="285" cy="${Y(bp.at(-1))}" r="4.5" fill="#fff"/><path d="M285 ${(+Y(bp.at(-1)) + 8).toFixed(1)}V${(+Y(0) - 8).toFixed(1)}" stroke="#FF9367" stroke-width="1.6" stroke-dasharray="4 3"/><path d="M15 ${Y(0)}H285" stroke="#FF9367" stroke-width="1.2" stroke-dasharray="2 4"/><circle cx="285" cy="${Y(0)}" r="4" fill="#FF9367"/>`;
  $('#fanSvg').innerHTML = fan;
  // Thickness: every plate gets machined side slices under its face.
  $$('#stack .slab:not(.s4)').forEach((el) => { for (let k = 1; k <= 7; k++) { const i = document.createElement('i'); i.className = 'ed'; i.style.transform = `translateZ(${(-k * 1.6).toFixed(1)}px)`; el.append(i); } });
})();
const stack = $('#stack'), how = $('#howSec'), slabTile = $('#slabTile'), wires = $('#wires'), howIn = $('.mx-how-body');
buildTile(slabTile, 'b', 10);
const stackState = { gap: 8, lx: 0, ly: 0 }; let stackLean = { x: 0, y: 0 }, sraf = 0, howVisible = false, hotKey = null, lastStackKey = '', howStage = -1;
const pinned = () => getComputedStyle($('.mx-how-stick')).position === 'sticky';
const drawWires = () => {
  if (getComputedStyle(wires).display === 'none') return;
  const base = howIn.getBoundingClientRect();
  wires.setAttribute('viewBox', `0 0 ${base.width.toFixed(0)} ${base.height.toFixed(0)}`);
  wires.innerHTML = $$('#layers li').map((li) => {
    const s = $(`.slab[data-k="${li.dataset.k}"]`, stack).getBoundingClientRect(), c = li.getBoundingClientRect();
    const left = c.left + c.width / 2 < s.left + s.width / 2; // cards sit on both sides of the stack
    const x1 = (left ? s.left + s.width * 0.18 : s.right - s.width * 0.18) - base.left, y1 = s.top + s.height / 2 - base.top, x2 = (left ? c.right + 4 : c.left - 4) - base.left, y2 = c.top + Math.min(40, c.height / 2) - base.top, mx = (x1 + x2) / 2;
    return `<path class="${li.dataset.k === hotKey ? 'hot' : ''}" d="M${x1.toFixed(1)} ${y1.toFixed(1)} C${mx.toFixed(1)} ${y1.toFixed(1)} ${mx.toFixed(1)} ${y2.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}"/><circle cx="${x1.toFixed(1)}" cy="${y1.toFixed(1)}" r="2.5"/><circle cx="${x2.toFixed(1)}" cy="${y2.toFixed(1)}" r="2.5"/>`;
  }).join('');
};
const stackFrame = () => {
  sraf = 0;
  const still = calm();
  const raw = pinned() ? clamp(pinProgress(how) / 0.7) : clamp((viewProgress(how) - 0.15) / 0.4);
  const p = still ? 1 : ease(raw);
  const goal = { gap: 8 + p * 32, lx: still ? 0 : stackLean.x, ly: still ? 0 : stackLean.y };
  // Results fill in from the bottom layer up as the stack opens (all at once with reduced motion).
  const stage = still ? 4 : Math.min(4, Math.floor(raw * 4.6));
  if (stage !== howStage) { howStage = stage; $$('#layers li').forEach((li) => li.classList.toggle('done', Number(li.dataset.k.slice(1)) <= stage)); }
  let moving = false;
  for (const k of Object.keys(goal)) { const d = goal[k] - stackState[k]; stackState[k] += still ? d : d * 0.1; if (Math.abs(d) > 0.01) moving = true; }
  const key = `${stackState.gap.toFixed(2)}|${stackState.lx.toFixed(3)}|${stackState.ly.toFixed(3)}`;
  if (key !== lastStackKey) { // only touch styles and wires when something actually moved
    lastStackKey = key;
    stack.style.setProperty('--gap', `${stackState.gap.toFixed(2)}px`);
    stack.style.setProperty('--rz', `${(-42 + stackState.lx * 22).toFixed(2)}deg`);
    stack.style.setProperty('--rx', `${(58 - stackState.ly * 14).toFixed(2)}deg`);
    light(slabTile, 20 - stackState.ly * 14, -20 + stackState.lx * 30);
    drawWires();
  }
  if (!still && moving && howVisible && !document.hidden) sraf = requestAnimationFrame(stackFrame);
};
const kickStack = () => { if (!sraf) sraf = requestAnimationFrame(stackFrame); };
onView(how, (v) => { howVisible = v; if (v) kickStack(); });
addEventListener('scroll', () => { if (howVisible) kickStack(); }, { passive: true });
addEventListener('resize', () => { lastStackKey = ''; kickStack(); });
document.addEventListener('compass:settings', () => { lastStackKey = ''; kickStack(); });
if (fine) {
  how.addEventListener('pointermove', (e) => { const r = stack.getBoundingClientRect(); stackLean = { x: clamp((e.clientX - r.left) / r.width - 0.5, -0.6, 0.6), y: clamp((e.clientY - r.top) / r.height - 0.5, -0.6, 0.6) }; kickStack(); });
  how.addEventListener('pointerleave', () => { stackLean = { x: 0, y: 0 }; kickStack(); });
}
stackFrame();
// Keep the connector lines attached while a slab glides in or out (its lift is a CSS transition).
let wireUntil = 0, wraf = 0;
const followWires = () => {
  wireUntil = performance.now() + 420;
  if (!wraf) { const step = () => { drawWires(); wraf = performance.now() < wireUntil ? requestAnimationFrame(step) : 0; }; wraf = requestAnimationFrame(step); }
};
// Hover or focus a layer card to lift its slab out of the stack and dim the rest (and the other way round).
const hot = (k) => {
  hotKey = k;
  $$('.slab', stack).forEach((x) => x.classList.toggle('hot', !!k && x.dataset.k === k)); stack.classList.toggle('focus', !!k);
  $$('#layers li').forEach((li) => li.classList.toggle('hot', !!k && li.dataset.k === k)); $('#layers').classList.toggle('focus', !!k);
  followWires();
};
$$('#layers li').forEach((li) => { li.tabIndex = 0; ['pointerenter', 'focus'].forEach((ev) => li.addEventListener(ev, () => hot(li.dataset.k))); ['pointerleave', 'blur'].forEach((ev) => li.addEventListener(ev, () => hot(null))); });
// Pointing at the stack: the slabs themselves ignore the pointer (a lifted slab would slide out from under it and
// drop the hover, then fall back and catch it again: a flicker). Instead, pick the slab nearest the pointer using
// where the slabs sit before anything is lifted, and only switch when another slab is clearly closer.
let rest = null;
const measureRest = () => {
  const lifted = $$('.slab.hot', stack); lifted.forEach((x) => x.classList.remove('hot'));
  rest = $$('.slab', stack).map((el) => { const r = el.getBoundingClientRect(); return { k: el.dataset.k, cy: r.top + r.height / 2, l: r.left, r: r.right, t: r.top, b: r.bottom }; });
  lifted.forEach((x) => x.classList.add('hot'));
};
stack.addEventListener('pointerenter', () => { if (!hotKey) measureRest(); });
const pointAt = (e) => {
  if (!rest) measureRest();
  const inside = rest.some((o) => e.clientX >= o.l && e.clientX <= o.r && e.clientY >= o.t - 30 && e.clientY <= o.b);
  if (!inside) { if (hotKey) hot(null); return; }
  const dist = (o) => Math.abs(e.clientY - o.cy);
  const best = rest.reduce((a, o) => (dist(o) < dist(a) ? o : a));
  const cur = rest.find((o) => o.k === hotKey);
  if (best.k !== hotKey && (!cur || dist(cur) - dist(best) > 10)) hot(best.k);
};
stack.addEventListener('pointermove', pointAt);
stack.addEventListener('pointerdown', (e) => { rest = null; if (!hotKey) measureRest(); pointAt(e); });
stack.addEventListener('pointerleave', () => { hot(null); rest = null; });
addEventListener('scroll', () => { rest = null; }, { passive: true });

await breathe();
// ---------- 6. three steps: tabs over a typing terminal ----------
const STEPS = [
  { t: 'bash', cmd: ['git clone https://github.com/rglidden-cmyk/Compass-trading', 'cd Compass-trading', 'npm install'], out: [["Cloning into 'Compass-trading'...", 'o'], ['found 0 vulnerabilities', 'ok']] },
  { t: 'bash', cmd: ['npm start'], out: [['> node server.js', 'o'], ['Compass on http://localhost:3000', 'ok']] },
  { t: 'browser', cmd: ['open http://localhost:3000/screen.html'], out: [['Drop your backtest or trade log', 'o'], ['→ verdict, score and reasons in seconds', 'ok']] },
];
const tabs = $$('.mx-tabs [role=tab]'), term = $('#termBody');
let typing = 0, stepIdx = 0, termSeen = false;
const line = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const fullTerm = (st) => [...st.cmd.map((c) => `<span class="p">$</span> ${line(c)}`), ...st.out.map(([o, c]) => `<span class="${c}">${line(o)}</span>`)].join('\n');
const typeStep = (st) => {
  const run = ++typing;
  if (calm() || !termSeen) { term.innerHTML = fullTerm(st); return; }
  const done = []; let li = 0, ci = 0;
  const step = () => {
    if (run !== typing) return;
    if (li < st.cmd.length) {
      const c = st.cmd[li]; ci = Math.min(c.length, ci + 1 + (Math.random() < 0.3 ? 1 : 0));
      term.innerHTML = [...done, `<span class="p">$</span> ${line(c.slice(0, ci))}<span class="mx-caret"></span>`].join('\n');
      if (ci >= c.length) { done.push(`<span class="p">$</span> ${line(c)}`); li++; ci = 0; setTimeout(step, 280); } else setTimeout(step, 24 + Math.random() * 30);
    } else {
      const k = li - st.cmd.length;
      if (k < st.out.length) { const [o, c] = st.out[k]; done.push(`<span class="${c}">${line(o)}</span>`); li++; term.innerHTML = done.join('\n'); setTimeout(step, 260); }
      else term.innerHTML = done.join('\n');
    }
  };
  step();
};
const showStep = (i, focus) => {
  stepIdx = i;
  tabs.forEach((b, j) => { b.setAttribute('aria-selected', String(i === j)); b.tabIndex = i === j ? 0 : -1; });
  $$('#stepCards li').forEach((li, j) => li.classList.toggle('on', i === j));
  $('#sp').setAttribute('aria-labelledby', `st-${i}`); $('#termTitle').textContent = STEPS[i].t;
  $('#termText').textContent = [...STEPS[i].cmd.map((c) => `$ ${c}`), ...STEPS[i].out.map(([o]) => o)].join('. ');
  typeStep(STEPS[i]);
  if (focus) tabs[i].focus();
};
tabs.forEach((b, i) => { b.addEventListener('click', () => showStep(i)); b.addEventListener('keydown', (e) => { if (e.key === 'ArrowRight') showStep((i + 1) % 3, true); if (e.key === 'ArrowLeft') showStep((i + 2) % 3, true); if (e.key === 'Home') showStep(0, true); if (e.key === 'End') showStep(2, true); }); });
$$('#stepCards li').forEach((li) => li.addEventListener('click', () => showStep(Number(li.dataset.i))));
$('#copyTerm').addEventListener('click', () => copy(STEPS[stepIdx].cmd.join('\n')));
// Hold the terminal at the height of its longest step at this width (the clone address wraps on a phone), so typing
// or switching steps never pushes the step cards below it.
const fitTerm = () => {
  const keep = term.innerHTML; term.style.minHeight = '';
  const floor = parseFloat(getComputedStyle(term).minHeight) || 0; term.style.minHeight = '0px';
  const tallest = Math.max(floor, ...STEPS.map((st) => { term.innerHTML = `${fullTerm(st)}<span class="mx-caret"></span>`; return term.offsetHeight; }));
  term.innerHTML = keep; term.style.minHeight = `${Math.ceil(tallest)}px`;
};
fitTerm();
document.fonts?.ready.then(fitTerm);
let ft = 0; addEventListener('resize', () => { clearTimeout(ft); ft = setTimeout(fitTerm, 120); });
showStep(0);
onView($('#sp'), (v) => { if (v && !termSeen) { termSeen = true; showStep(stepIdx); } }, { threshold: 0.5 });

await breathe();
// ---------- accordions: one open at a time, animated height (closed answers are hidden from everyone) ----------
function accordion(buttons, { rowOf, label, onOpen } = {}) {
  const set = (b, open) => { b.setAttribute('aria-expanded', String(open)); rowOf(b).classList.toggle('open', open); label?.(b, open); };
  buttons.forEach((b) => b.addEventListener('click', () => {
    const open = b.getAttribute('aria-expanded') !== 'true';
    buttons.forEach((x) => set(x, false));
    if (open) { set(b, true); onOpen?.(b); }
  }));
}
// 8. who it's for: the illustration on the right changes with the open item.
const ART = {
  prop: () => { const rows = [['A-07', 0.82, 1], ['A-12', 0.64, 1], ['A-03', 0.91, 0], ['A-19', 0.48, 1], ['A-22', 0.73, 0], ['A-05', 0.37, 1]];
    return rows.map(([n, w, ok], i) => `<g class="in" style="animation-delay:${i * 90}ms"><text x="60" y="${92 + i * 46}" class="l12" fill="#828288" font-family="Geist Mono" font-size="12">${n}</text><rect x="110" y="${80 + i * 46}" width="230" height="14" rx="2" fill="rgba(255,255,255,.06)"/><rect x="110" y="${80 + i * 46}" width="${(230 * w).toFixed(0)}" height="14" rx="2" fill="${ok ? '#9FD7FF' : 'rgba(248,113,113,.7)'}"/><text x="360" y="${92 + i * 46}" class="l13" fill="${ok ? '#2FD27A' : '#F87171'}" font-family="Geist Mono" font-size="13">${ok ? '✓' : '✗'}</text></g>`).join(''); },
  market: () => `<g class="in"><rect x="70" y="70" width="300" height="220" rx="14" fill="#0d0e12" stroke="rgba(255,255,255,.14)"/><text x="96" y="108" fill="#fff" font-family="Geist" font-size="16">Listing: trend strategy</text><path class="draw" d="M96 240 L130 226 L160 232 L196 204 L230 210 L262 184 L296 190 L340 160" fill="none" stroke="#9FD7FF" stroke-width="2.5"/><rect class="pulse" x="96" y="124" width="160" height="26" rx="4" fill="rgba(159,215,255,.14)" stroke="#9FD7FF"/><text x="108" y="142" class="l11" fill="#C8E8FF" font-family="Geist Mono" font-size="11" letter-spacing="1.5">SIGNED VERDICT</text></g>`,
  copy: () => { const f = [[340, 90], [360, 160], [350, 230], [330, 300]]; return `<g class="in"><circle cx="110" cy="195" r="26" fill="#131418" stroke="#9FD7FF" stroke-width="2"/><text x="110" y="200" class="l11" text-anchor="middle" fill="#fff" font-family="Geist Mono" font-size="11">LEAD</text>${f.map(([x, y], i) => `<path class="draw" style="animation-delay:${i * 120}ms" d="M136 195 C230 195 240 ${y} ${x - 16} ${y}" fill="none" stroke="rgba(159,215,255,.5)" stroke-dasharray="4 5"/><circle cx="${x}" cy="${y}" r="14" fill="#0d0e12" stroke="rgba(255,255,255,.3)"/>`).join('')}<path class="pulse" d="M110 112 l20 34 h-40z" fill="rgba(232,180,91,.15)" stroke="#E8B45B" stroke-width="1.5"/><text x="110" y="141" class="l14" text-anchor="middle" fill="#E8B45B" font-family="Geist Mono" font-size="14">!</text><text x="110" y="270" class="l11" text-anchor="middle" fill="#a1a1aa" font-family="Geist Mono" font-size="11" letter-spacing="1.5">MARTINGALE FLAG</text></g>`; },
  community: () => [[70, 80, 'Posted a backtest'], [150, 170, 'Best of how many tries?'], [90, 260, 'Checked: luck-corrected']].map(([x, y, t], i) => `<g class="in" style="animation-delay:${i * 160}ms"><rect x="${x}" y="${y}" width="250" height="58" rx="14" fill="${i === 2 ? 'rgba(159,215,255,.14)' : '#131418'}" stroke="${i === 2 ? '#9FD7FF' : 'rgba(255,255,255,.14)'}"/><text x="${x + 20}" y="${y + 34}" fill="${i === 2 ? '#fff' : '#d4d4d8'}" font-family="Geist" font-size="15">${t}</text></g>`).join(''),
  students: () => `<g class="in"><text x="80" y="120" class="l11" fill="#a1a1aa" font-family="Geist Mono" font-size="11" letter-spacing="1.5">REPORTED</text><rect x="80" y="132" width="280" height="22" rx="3" fill="#9FD7FF"/><text x="80" y="210" class="l11" fill="#a1a1aa" font-family="Geist Mono" font-size="11" letter-spacing="1.5">AFTER EVERY TRY IS COUNTED</text><rect x="80" y="222" width="280" height="22" rx="3" fill="rgba(255,255,255,.06)"/><rect class="shrink" x="80" y="222" width="280" height="22" rx="3" fill="#5CBBFF"><animate attributeName="width" from="280" to="96" dur="1.6s" fill="freeze" calcMode="spline" keySplines=".16 1 .3 1"/></rect></g>`,
  own: () => `<g class="in"><path class="draw" d="M60 280 L100 262 L140 268 L180 236 L220 244 L250 214 L290 226 L330 230 L380 238" fill="none" stroke="#9FD7FF" stroke-width="2.5"/><path d="M250 60 V320" stroke="#FF9367" stroke-dasharray="4 5"/><text x="258" y="80" class="l11" fill="#FF9367" font-family="Geist Mono" font-size="11" letter-spacing="1.5">HOLDOUT</text><rect class="pulse" x="70" y="80" width="120" height="34" rx="4" fill="rgba(255,255,255,.04)" stroke="rgba(255,255,255,.3)"/><text x="130" y="102" class="l12" text-anchor="middle" fill="#fff" font-family="Geist Mono" font-size="12">VERDICT ?</text></g>`,
};
const art = $('#accArt');
// In a box under 400px wide, or one that would draw the whole picture at under 0.82 of its size, the picture is framed
// tighter (its empty margin cropped, room kept at the foot for the caption), and --k tells the CSS how much the box
// shrinks it: its small words (.l11/.l12/.l13) grow back to 11.5px on screen, up to 14 drawn units. Drawn whole at 440
// wide, a 360px phone showed them at 6px; at 0.82 and below even 14 units come out under 11.5px (10px at 480 wide).
const fitArt = () => {
  const s = art.querySelector('svg'), w = art.clientWidth, h = art.clientHeight; if (!s || !w || !h) return;
  const vb = w < 400 || Math.min(w / 440, h / 400) < 11.5 / 14 ? [22, 40, 388, 330] : [0, 0, 440, 400];
  s.setAttribute('viewBox', vb.join(' ')); s.style.setProperty('--k', Math.min(w / vb[2], h / vb[3]).toFixed(4));
};
const showArt = (k) => {
  art.innerHTML = `<svg viewBox="0 0 440 400" preserveAspectRatio="xMidYMid meet">${ART[k]()}</svg><span class="cap">Illustration</span>`;
  fitArt();
  if (calm()) { $$('animate', art).forEach((x) => x.remove()); $$('.shrink', art).forEach((x) => x.setAttribute('width', '96')); }
};
if ('ResizeObserver' in window) new ResizeObserver(fitArt).observe(art);
accordion($$('.mx-ai-row > button'), { rowOf: (b) => b.parentElement, label: (b, o) => { b.querySelector('.pl').textContent = o ? '−' : '+'; }, onOpen: (b) => showArt(b.dataset.art) });
showArt('prop');
// 12. FAQ
accordion($$('.mx-show'), { rowOf: (b) => b.closest('.mx-fq'), label: (b, o) => { b.innerHTML = `<span class="mx-show-t">${o ? 'Hide' : 'Show'} answer</span> <span aria-hidden="true">${o ? '−' : '+'}</span>`; } });

await breathe();
// ---------- 10. research marquee: auto-scrolls, pauses on hover and focus, previous/next and a pause button ----------
(() => {
  const view = $('.mx-mq-view'), track = $('#mqTrack'), box = $('#marquee'), pauseBtn = $('#mqPause');
  const originals = $$('.mx-q', track);
  originals.forEach((f) => { const c = f.cloneNode(true); c.setAttribute('aria-hidden', 'true'); c.inert = true; track.append(c); });
  let pos = 0, goal = null, raf = 0, last = 0, visible = false, held = false, userPaused = false;
  const setW = () => originals.at(-1).offsetLeft + originals.at(-1).offsetWidth + 16 - originals[0].offsetLeft;
  const stepW = () => originals[0].offsetWidth + 16;
  // Speeds are per 60 Hz frame, scaled by the time since the last frame: 24 pixels a second on any screen.
  const frame = (now) => {
    raf = 0; const W = setW();
    const k = last ? Math.min(4, (now - last) / (1000 / 60)) : 1; last = now;
    if (goal != null) { pos += (goal - pos) * (1 - 0.88 ** k); if (Math.abs(goal - pos) < 0.5) { pos = goal; goal = null; } }
    else if (!calm() && !held && !userPaused) pos += 0.4 * k;
    if (pos >= W) { pos -= W; if (goal != null) goal -= W; }
    if (pos < 0) { pos += W; if (goal != null) goal += W; }
    track.style.transform = `translate3d(${(-pos).toFixed(1)}px,0,0)`;
    if (visible && !document.hidden && (goal != null || (!calm() && !held && !userPaused))) raf = requestAnimationFrame(frame);
    else last = 0;
  };
  const kick = () => { if (!raf) raf = requestAnimationFrame(frame); };
  const nudge = (d) => { const s = stepW(); goal = (Math.round((goal ?? pos) / s) + d) * s; kick(); };
  $('#mqPrev').addEventListener('click', () => nudge(-1)); $('#mqNext').addEventListener('click', () => nudge(1));
  pauseBtn.addEventListener('click', () => { userPaused = !userPaused; pauseBtn.setAttribute('aria-pressed', String(userPaused)); pauseBtn.innerHTML = userPaused ? 'Play <span aria-hidden="true">▶</span>' : 'Pause <span aria-hidden="true">❚❚</span>'; kick(); });
  view.addEventListener('pointerenter', () => { held = true; }); view.addEventListener('pointerleave', () => { held = false; kick(); });
  box.addEventListener('focusin', () => { held = true; }); box.addEventListener('focusout', () => { held = false; kick(); });
  view.addEventListener('keydown', (e) => { if (e.key === 'ArrowRight') nudge(1); if (e.key === 'ArrowLeft') nudge(-1); });
  onView(box, (v) => { visible = v; kick(); });
  document.addEventListener('visibilitychange', kick);
  window.__marquee = { pos: () => pos };
})();

await breathe();
// ---------- reveal once, headings surface in view, the closing glow rises ----------
// Items that come into view together arrive one after another, top to bottom and left to right (at most ~half a second apart).
function revealIn(es, obs) {
  const at = (e) => e.boundingClientRect, hit = es.filter((e) => e.isIntersecting).sort((p, q) => (Math.round(at(p).top / 8) - Math.round(at(q).top / 8)) || (at(p).left - at(q).left));
  hit.forEach((e, i) => {
    const el = e.target, d = Math.min(i, 6) * 90; obs.unobserve(el);
    if (d) { el.style.setProperty('--rv-d', `${d}ms`); setTimeout(() => el.style.removeProperty('--rv-d'), 1100 + d); }
    el.classList.add('in');
    if (el.matches('.mx-f, .mx-case')) rimRun(el, d);
  });
}

// A card's arrival: once it has nearly landed, a light runs once around its edge, clockwise from the top-left corner,
// its glow spilling onto the card face. Two small layers are added for the run (verify.css: .rim-run, .rim-glow) and
// removed after it; each frame only moves and fades them, so nothing is repainted. The light keeps one speed along
// the edge whatever the card's shape, in real time so it takes as long on any screen. One loop serves every card; a
// pointer that reaches a card first ends its run. Reveals, and so this, never run with reduced motion or calm.
const runs = new Set();
let runRaf = 0;
function rimRun(el, delay) {
  runs.add({ el, t0: performance.now() + delay + 380, dur: 1250, w: el.offsetWidth, h: el.offsetHeight, parts: null });
  if (!runRaf) runRaf = requestAnimationFrame(rimFrame);
}
function rimFrame(now) {
  runRaf = 0;
  for (const r of runs) {
    const { el, w, h } = r, u = (now - r.t0) / r.dur;
    if (u < 0) continue;
    if (u >= 1 || el.classList.contains('tilting') || calm()) { r.parts?.forEach((p) => p.remove()); runs.delete(r); continue; }
    if (!r.parts) {
      r.parts = ['rim-glow', 'rim-run'].map((c) => { const i = document.createElement('i'); i.className = c; i.setAttribute('aria-hidden', 'true'); i.append(document.createElement('b')); return i; });
      el.append(...r.parts);
    }
    const s = u < 0.5 ? 2 * u * u : 1 - 2 * (1 - u) * (1 - u); // eased in and out
    let d = s * 2 * (w + h), x = 0, y = 0;
    if (d < w) x = d;
    else if ((d -= w) < h) { x = w; y = d; }
    else if ((d -= h) < w) { x = w - d; y = h; }
    else y = h - (d - w);
    const o = Math.max(0, Math.min(1, u / 0.12, (1 - u) / 0.3)).toFixed(3), tf = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
    for (const p of r.parts) { p.style.opacity = o; p.firstChild.style.transform = tf; }
  }
  if (runs.size) runRaf = requestAnimationFrame(rimFrame);
}
window.__rims = () => runs.size;
if ('IntersectionObserver' in window && !calm()) {
  const io = new IntersectionObserver(revealIn, { rootMargin: '0px 0px -8% 0px' });
  $$('.rv, .mx-final').forEach((el) => io.observe(el));
  const so = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { surface(e.target); so.unobserve(e.target); } }), { threshold: 0.6 });
  $$('[data-surface-on-view]').forEach((h) => so.observe(h));
} else $$('.rv, .mx-final').forEach((el) => el.classList.add('in'));
tilt('.t3d, .mx-case, .mx-steps li');

// On a phone the engine cards are one row to swipe (verify.css, .mx-feats), not seven screens to scroll past. The arrows and
// the count do the same without a swipe.
{
  const deck = $('#deck'), cards = $$('#deck > .mx-f'), prev = $('#deckPrev'), next = $('#deckNext'), n = $('#deckN');
  const lead = () => parseFloat(getComputedStyle(deck).scrollPaddingLeft) || 0;
  const at = () => { // the card at the front, or the last one once the row can't go further
    if (deck.scrollLeft >= deck.scrollWidth - deck.clientWidth - 4) return cards.length - 1;
    const off = (c) => Math.abs(c.getBoundingClientRect().left - deck.getBoundingClientRect().left - lead());
    return cards.reduce((b, c, k) => (off(c) < off(cards[b]) ? k : b), 0);
  };
  const show = () => {
    if (deck.scrollWidth <= deck.clientWidth + 1) return;
    const k = at(); n.textContent = `${k + 1} of ${cards.length}`; prev.disabled = k === 0; next.disabled = k === cards.length - 1;
  };
  const go = (d) => {
    const c = cards[Math.max(0, Math.min(cards.length - 1, at() + d))];
    deck.scrollBy({ left: c.getBoundingClientRect().left - deck.getBoundingClientRect().left - lead(), behavior: calm() ? 'instant' : 'smooth' });
  };
  prev.addEventListener('click', () => go(-1)); next.addEventListener('click', () => go(1));
  let raf = 0;
  deck.addEventListener('scroll', () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; show(); }); }, { passive: true });
  window.addEventListener('resize', show); show();
}

await breathe();
// ---------- 7. live engine cards (simulated samples, real engine in a Web Worker) ----------
let worker = null, wid = 0; const pend = new Map();
const job = (j) => { if (!worker) { worker = new Worker(new URL('../verify.worker.js', import.meta.url), { type: 'module' }); worker.onmessage = (e) => { const p = pend.get(e.data.id); pend.delete(e.data.id); e.data.ok ? p.res(e.data.out) : p.rej(new Error(e.data.error)); }; } return new Promise((res, rej) => { const id = ++wid; pend.set(id, { res, rej }); worker.postMessage({ id, job: j }); }); };
const TONE = { verified: '#2FD27A', promising: '#9FD7FF', unproven: '#8E8E98', under: '#E8B45B', overfit: '#F87171', data: '#FF9367' };
// Hero: a report card that runs the real engine on simulated samples and rotates through them.
const hv = $('#hv'), HV = ['honest', 'overfit', 'peek', 'martingale'], hvCache = {};
const FLAG = { data: ['extreme', 'money-moved', 'gaps', 'blanks', 'missing-rows', 'benchmark-units', 'benchmark-copy', 'autocorr', 'drawdown-shallow'], ahead: ['same-day', 'win-rate', 'sharpe-too-high', 'sharpe-high', 'win-rate-high'], tail: ['pennies'] };
let hvIdx = 0, hvPaused = false, hvHover = false, hvSeen = true, hvSeq = 0;
const curvePath = (r) => {
  const pts = []; let e = 0; const step = Math.max(1, Math.floor(r.length / 120));
  r.forEach((x, i) => { e += Math.log1p(x); if (i % step === 0 || i === r.length - 1) pts.push(e); });
  const lo = Math.min(...pts), hi = Math.max(...pts), sc = (v) => (66 - ((v - lo) / (hi - lo || 1)) * 60).toFixed(1);
  const line = pts.map((v, i) => `${i ? 'L' : 'M'}${((i / (pts.length - 1)) * 300).toFixed(1)} ${sc(v)}`).join('');
  return { line, area: `${line}L300 70L0 70Z` };
};
const hvShow = async (kind, user) => {
  const seq = ++hvSeq; hvIdx = HV.indexOf(kind);
  $$('#hvTabs button').forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.s === kind)));
  if (user) { hvPaused = true; $('#hvPause').setAttribute('aria-pressed', 'true'); }
  hv.classList.add('busy');
  try {
    if (!hvCache[kind]) {
      const sm = sampleCsv(kind);
      const r = await job({ type: 'verify', input: { csv: sm.csv }, meta: sm.meta });
      const p = parseReturnsCsv(sm.csv);
      hvCache[kind] = { r, sm, p, c: curvePath(p.strategy.r) };
    }
    if (seq !== hvSeq) return;
    const { r, sm, c } = hvCache[kind];
    const lvl = (list) => (r.flags || []).filter((f) => list.includes(f.id)).reduce((m, f) => (f.level === 'critical' || m === 'fail' ? 'fail' : 'warn'), 'pass');
    const key = r.ok ? r.verdict.key : 'data', score = r.ok ? r.score.score : 0;
    hv.style.setProperty('--tone', TONE[key] || '#8E8E98');
    $('#hvName').textContent = sm.meta.name.replace(' (simulated)', '');
    $('#hvVerdict').textContent = r.ok ? r.verdict.label : 'Data problem';
    $('#hvArc').style.strokeDashoffset = String(213.6 * (1 - score / 100));
    tween($('#hvScore'), score, (v) => String(Math.round(v)), 700);
    const rep = r.ok ? r.stats.reportedSharpe : 0, cut = r.ok ? r.stats.haircut?.sharpe ?? rep : 0;
    tween($('#hvRep'), rep, (v) => num(v), 600); tween($('#hvCut'), cut, (v) => num(v), 600);
    const n = r.meta?.trials ?? 1;
    $('#hvTriesL').textContent = `After ${n} ${n === 1 ? 'try' : 'tries'}`;
    $('#hvDD').textContent = r.ok ? `−${pct(r.stats.fullMaxDrawdown, 0)}` : '–';
    const [pa, pl] = $$('#hvCurve path'); pl.setAttribute('d', c.line); pa.setAttribute('d', c.area);
    const luckS = !r.ok || cut < rep * 0.5 ? 'fail' : cut < rep * 0.8 ? 'warn' : 'pass';
    const st = [r.ok ? lvl(FLAG.data) : 'fail', lvl(FLAG.ahead), luckS, lvl(FLAG.tail)];
    const word = { pass: 'passed', warn: 'warning', fail: 'failed' };
    $$('#hvChecks li').forEach((li, i) => { li.className = st[i]; li.dataset.s = word[st[i]]; });
    $$('#hvChecks .st').forEach((x, i) => { x.textContent = word[st[i]]; });
  } catch { $('#hvVerdict').textContent = 'Engine unavailable'; }
  if (seq === hvSeq) hv.classList.remove('busy');
};
$('#hvTabs').addEventListener('click', (e) => { const b = e.target.closest('[data-s]'); if (b) hvShow(b.dataset.s, true); });
$('#hvPause').addEventListener('click', (e) => { hvPaused = !hvPaused; e.currentTarget.setAttribute('aria-pressed', String(hvPaused)); e.currentTarget.setAttribute('aria-label', hvPaused ? 'Resume the example rotation' : 'Pause the example rotation'); });
hv.addEventListener('pointerenter', () => { hvHover = true; }); hv.addEventListener('pointerleave', () => { hvHover = false; });
hv.addEventListener('focusin', () => { hvHover = true; }); hv.addEventListener('focusout', () => { hvHover = false; });
if ('IntersectionObserver' in window) new IntersectionObserver((es) => { hvSeen = es.some((x) => x.isIntersecting); }).observe(hv);
setInterval(() => { if (!hvPaused && !hvHover && hvSeen && !document.hidden && !calm()) hvShow(HV[(hvIdx + 1) % HV.length]); }, 6500);
setTimeout(() => hvShow('honest'), 250);
$('#runBatch').addEventListener('click', async (e) => {
  const b = e.currentTarget; b.disabled = true; $('#speed').textContent = '…';
  b.innerHTML = 'Checking 30… <span aria-hidden="true">›</span>';
  // While the worker runs, hold the shape of the result: five placeholder rows and a sweeping bar.
  $('#topList').innerHTML = Array.from({ length: 5 }, (_, i) => `<li class="ph" aria-hidden="true" style="--d:${i * 90}ms"><span></span><b></b><span></span></li>`).join('');
  $('#vbar').innerHTML = '<i class="sweep"></i>';
  const t0 = performance.now();
  try {
    const res = await job({ type: 'batch', items: sampleBatch().map((it) => ({ ...it, meta: { trials: 10, ...(it.meta || {}) } })) });
    const secs = (performance.now() - t0) / 1000;
    $('#speed').dataset.v = '0'; tween($('#speed'), secs, (v) => `${v.toFixed(1)}s`, 700);
    const counts = {}; res.rows.forEach((r) => { counts[r.report.verdict.key] = (counts[r.report.verdict.key] || 0) + 1; });
    // Best verdict first, so the bar reads left to right in the same order as its key.
    $('#vbar').innerHTML = Object.keys(TONE).filter((k) => counts[k]).map((k) => `<i style="flex:${counts[k]};background:${TONE[k]}"></i>`).join('');
    $$('#vkey [data-k]').forEach((x) => { const n = counts[x.dataset.k] || 0; x.querySelector('b').textContent = n; x.classList.toggle('none', !n); });
    $('#topList').innerHTML = res.rows.slice(0, 5).map((r) => `<li><span>${esc(r.id)}</span><b style="color:${TONE[r.report.verdict.key]}">${esc(r.report.verdict.label)}</b><span>${r.report.score.score}</span></li>`).join('') + `<li class="sum"><span>${res.passed} of ${res.total} pass the default screening rules · <a href="/screen.html#batch">see the rules</a></span></li>`;
  } catch (err) { $('#speed').textContent = 'error'; toast(err.message); }
  b.disabled = false; b.innerHTML = 'Run again <span aria-hidden="true">›</span>';
});
const jsonHtml = (o) => esc(JSON.stringify(o, null, 2)).replace(/(&quot;[^&]*?&quot;)(\s*:)/g, '<span class="k">$1</span>$2').replace(/: (&quot;.*?&quot;)/g, ': <span class="s">$1</span>').replace(/: (-?[\d.]+)/g, ': <span class="n">$1</span>');
const showReport = async (kind) => {
  $$('#sampleSeg button').forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.s === kind)));
  $('#repJson').textContent = '…';
  const sm = sampleCsv(kind);
  try {
    const r = await job({ type: 'verify', input: { csv: sm.csv }, meta: sm.meta });
    const out = r.ok ? { verdict: r.verdict.label, score: r.score.score, sharpe: +num(r.stats.reportedSharpe), afterTries: +num(r.stats.haircut?.sharpe ?? 0), versionsTried: r.meta.trials, worstDrop: `${pct(r.stats.fullMaxDrawdown)}`, flags: r.flags.map((f) => f.id) } : { verdict: 'Data problem', reasons: r.reasons };
    $('#repJson').innerHTML = jsonHtml(out);
  } catch (err) { $('#repJson').textContent = err.message; }
};
$('#sampleSeg').addEventListener('click', (e) => { const b = e.target.closest('[data-s]'); if (b) showReport(b.dataset.s); });
const honestR = parseReturnsCsv(sampleCsv('honest').csv).strategy.r;
// The chart keeps its final shape from the start (four empty columns and the key), so the replays filling it in
// when it comes into view never push the cards below it down.
const chalCols = (n) => Array.from({ length: n }, () => '<div class="mx-cb"><div class="mx-cb-bars"><i class="p" style="transform:scaleY(0)"></i><i class="b" style="transform:scaleY(0)"></i></div><span>&nbsp;</span><small>&nbsp;</small></div>').join('') + '<div class="mx-cb-key"><span><i class="p"></i>Pass</span><span><i class="b"></i>Breach</span></div>';
$('#chalBars').innerHTML = chalCols(4);
const chal = () => {
  const target = Number($('#cTarget').value) / 100, maxLoss = Number($('#cLoss').value) / 100;
  $('#cTargetOut').textContent = `${Math.round(target * 100)}%`; $('#cLossOut').textContent = `${Math.round(maxLoss * 100)}%`;
  const z = challengeSizes(honestR, { target, maxLoss, maxDaily: 0.05, days: 30 });
  if ($$('#chalBars .mx-cb').length !== z.length) { $('#chalBars').innerHTML = chalCols(z.length); void $('#chalBars').offsetWidth; }
  $$('#chalBars .mx-cb').forEach((el, i) => {
    const x = z[i]; el.querySelector('.p').style.transform = `scaleY(${x.pass.toFixed(3)})`; el.querySelector('.b').style.transform = `scaleY(${x.breach.toFixed(3)})`;
    el.querySelector('span').textContent = `${x.size}×`;
    el.querySelector('small').textContent = `${pct(x.pass, 0)} / ${pct(x.breach, 0)}`;
  });
};
let ct = 0; ['cTarget', 'cLoss'].forEach((id) => $(`#${id}`).addEventListener('input', () => { clearTimeout(ct); ct = setTimeout(chal, 60); }));
const luck = () => {
  const n = Number($('#luckN').value), cut = haircutSharpe(1, 5, n).sharpe;
  $('#luckNOut').textContent = n; tween($('#luckVal'), cut, (v) => v.toFixed(2));
  $('#luckBar').style.transform = `scaleX(${clamp(cut).toFixed(3)})`; $('#luckBar').classList.toggle('low', cut < 0.5);
  luckMark(n, cut);
};
// The whole curve, from the same function the slider uses: x is versions tried (log scale), y is what is left.
const LX = (n) => 26 + (Math.log(n) / Math.log(200)) * 282, LY = (v) => 12 + (1 - clamp(v)) * 86;
const luckCurve = (() => {
  const pts = []; for (let n = 1; n <= 200; n = n < 10 ? n + 1 : Math.round(n * 1.12)) pts.push([n, haircutSharpe(1, 5, n).sharpe]);
  pts.push([200, haircutSharpe(1, 5, 200).sharpe]);
  const d = pts.map(([n, v], i) => `${i ? 'L' : 'M'}${LX(n).toFixed(1)} ${LY(v).toFixed(1)}`).join('');
  const ticks = [1, 10, 100, 200].map((n) => `<line x1="${LX(n).toFixed(1)}" x2="${LX(n).toFixed(1)}" y1="98" y2="102" class="tk"/><text x="${LX(n).toFixed(1)}" y="114" class="ax">${n}</text>`).join('');
  const grid = [1, 0.5, 0].map((v) => `<line x1="26" x2="308" y1="${LY(v)}" y2="${LY(v)}" class="gl"/><text x="20" y="${LY(v) + 3}" class="ax y">${v.toFixed(1)}</text>`).join('');
  const svg = $('#luckCurve');
  trackSize(svg);
  if (svg) svg.innerHTML = `${grid}${ticks}<path d="${d}L308 98L26 98Z" class="ar"/><path d="${d}" class="ln"/><line id="luckV" y1="12" y2="98" class="mk"/><circle id="luckDot" r="4.5" class="dt"/>`;
  return !!svg;
})();
function luckMark(n, cut) {
  if (!luckCurve) return;
  const x = LX(n).toFixed(1), y = LY(cut).toFixed(1);
  $('#luckV').setAttribute('x1', x); $('#luckV').setAttribute('x2', x);
  $('#luckDot').setAttribute('cx', x); $('#luckDot').setAttribute('cy', y);
}
$('#luckN').addEventListener('input', luck); luck();
// Hash chain: each line's hash covers the previous hash and the day's return.
const chain = [['2024-01-02', '+0.41%'], ['2024-01-03', '−0.17%'], ['2024-01-04', '+0.62%']];
let tampered = false;
const sha = async (t) => { try { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)); return [...new Uint8Array(b)].slice(0, 4).map((x) => x.toString(16).padStart(2, '0')).join(''); } catch { let h = 0; for (const c of t) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h.toString(16).padStart(8, '0'); } };
const drawChain = async () => {
  let prev = 'genesis', broken = false; const lines = [], sealed = [];
  for (const [d, r] of chain) { const h = await sha(prev + d + r); sealed.push(h); prev = h; }
  // The record stores the hashes made when each day was booked; tampering edits the data after sealing.
  const shown = chain.map((x, i) => (tampered && i === 1 ? [x[0], '+9.99%'] : x));
  prev = 'genesis';
  for (const [i, [d, r]] of shown.entries()) { const h = await sha(prev + d + r); const ok = h === sealed[i] && !broken; if (!ok) broken = true; lines.push(`<span class="${ok ? '' : 'bad'}">${d}  ${r.padStart(7)}  ${sealed[i]}  ${ok ? '<span class="ok">✓</span>' : '✗ broken'}</span>`); prev = sealed[i]; }
  $('#chain').innerHTML = lines.join('\n');
};
$('#chainAdd').addEventListener('click', () => { const last = chain.at(-1)[0], d = new Date(last); d.setDate(d.getDate() + (d.getDay() === 5 ? 3 : 1)); chain.push([d.toISOString().slice(0, 10), `${Math.random() < 0.5 ? '−' : '+'}${(Math.random() * 0.8).toFixed(2)}%`]); if (chain.length > 7) chain.splice(0, 1); drawChain(); });
$('#chainTamper').addEventListener('click', (e) => { tampered = !tampered; e.currentTarget.textContent = tampered ? 'Undo the edit' : 'Edit day 2'; drawChain(); });
drawChain();
// The cards fill themselves in as they come into view, and a screen reader should not read out what nobody asked for
// (scrolling past them made about sixty announcements). So each card's live regions start silent and speak from the
// first press, key or slider move inside that card.
$$('.mx-f [aria-live="polite"]').forEach((el) => { el.setAttribute('aria-live', 'off'); el.dataset.speak = ''; });
$$('.mx-f').forEach((card) => {
  const speak = () => card.querySelectorAll('[data-speak]').forEach((el) => el.setAttribute('aria-live', 'polite'));
  ['pointerdown', 'keydown', 'input'].forEach((t) => card.addEventListener(t, speak, { passive: true }));
});
// Defer the heavier engine cards until they come into view.
if ('IntersectionObserver' in window) { const io = new IntersectionObserver((es) => { if (es.some((x) => x.isIntersecting)) { io.disconnect(); chal(); showReport('honest'); } }, { rootMargin: '300px' }); io.observe($('#deck')); /* the row, not a card: on a phone most cards start off to the side */ const bo = new IntersectionObserver((es) => { if (es.some((x) => x.isIntersecting)) { bo.disconnect(); if (!$('#topList li.sum') && !$('#runBatch').disabled) $('#runBatch').click(); } }, { threshold: 0.4 }); bo.observe($('#runBatch').closest('article')); } else { chal(); showReport('honest'); }

// ---------- 9 + 11. results from the published records; numbers count up when they scroll into view ----------
const rec = await records();
// Each card's result word and sentence come from ui/answers.js, as on Overview and Evidence, so they follow the records.
const found = answers(rec), say = (id) => found[id];
const cases = [];
if (rec.portfolio) { const h = rec.portfolio.holdout; cases.push(['Holdout', num(h.portfolio.sharpe), 'Sharpe on the last 30% of dates', say('holdout'), ['Sharpe, higher is better', [['Compass', h.portfolio.sharpe, num(h.portfolio.sharpe)], ['Equal weight', h['equal weight'].sharpe, num(h['equal weight'].sharpe)]]]]); }
if (rec.backcast) { const b = rec.backcast.results; cases.push([`Backcast ${rec.backcast.span.slice(0, 4)}–${rec.backcast.span.slice(-10, -6)}`, `−${pct(b.portfolio.maxDD, 0)}`, 'Worst drop through 2000–02 and 2008', say('backcast'), ['Worst drop, smaller is better', [['Compass', b.portfolio.maxDD, `−${pct(b.portfolio.maxDD, 0)}`], ['60/40', b['60/40'].maxDD, `−${pct(b['60/40'].maxDD, 0)}`]]]]); }
if (rec.crosscheck) { const c = rec.crosscheck; cases.push(['Cross-market', num(c.results.champion.sharpe), `Sharpe on ${c.funds} never-used funds`, say('crosscheck'), ['Sharpe, higher is better', [['Compass', c.results.champion.sharpe, num(c.results.champion.sharpe)], ['Equal weight', c.equalWeight.sharpe, num(c.equalWeight.sharpe)]]]]); }
const cmpBars = (cmp) => { if (!cmp) return ''; const [cap, rows] = cmp, mx = Math.max(...rows.map((r) => Math.abs(r[1]))) || 1;
  return `<div class="mx-cmp"><span class="cap">${esc(cap)}</span>${rows.map(([n, v, t], i) => `<div class="row${i ? '' : ' me'}"><span class="n">${esc(n)}</span><span class="tr"><i style="--w:${((Math.abs(v) / mx) * 100).toFixed(1)}%"></i></span><span class="t">${esc(t)}</span></div>`).join('')}</div>`; };
const verdict = (a, text = true) => (a ? `<span class="badge ${a.tone}">${esc(a.word)}</span>${text ? esc(a.text) : ''}` : '');
const card = ([t, v, l, a, cmp], link) => `<article class="mx-case rv"><span class="mx-n">${esc(t)}</span><b class="v" data-v="${esc(v)}">${esc(v)}</b><span class="l">${esc(l)}</span>${cmpBars(cmp)}${a ? `<small>${verdict(a, link)}</small>` : ''}${link ? '<a href="/evidence.html">Read the record ›</a>' : ''}</article>`;
$('#cases').innerHTML = cases.map((c) => card(c, true)).join('');
const bench = [];
if (rec.zoo?.rows?.length) { bench.push(['Strategy zoo', `${rec.zoo.passed}/${rec.zoo.tries}`, 'famous trading rules survive the luck correction', say('zoo')]); const top = rec.zoo.rows.slice().sort((a, b) => b.sharpe - a.sharpe)[0]; bench.push([top.name, `${num(top.sharpe)} → ${num(top.cut)}`, `Sharpe of the best textbook rule, before and after counting ${rec.zoo.tries} tries`]); const avg = (k) => rec.zoo.rows.reduce((x, r) => x + r[k], 0) / rec.zoo.rows.length; bench.push(['Average rule', `${num(avg('sharpe'))} → ${num(avg('cut'))}`, `Sharpe of the ${rec.zoo.rows.length} rules on average, before and after the luck correction`]); }
$('#bench').innerHTML = bench.map((c) => card(c, false)).join('');
// If the published records did not arrive, say so rather than leave the sections blank.
if (!cases.length && !bench.length) { const miss = '<p class="mx-miss">The published records could not be loaded. Reload the page to try again.</p>'; $('#cases').innerHTML = miss; $('#bench').innerHTML = ''; }
if (rec.zoo?.rows?.length) {
  const rows = rec.zoo.rows.slice().sort((a, b) => b.sharpe - a.sharpe), top = Math.max(0.5, Math.ceil(Math.max(...rows.map((r) => r.sharpe)) * 4) / 4), X = (v) => `${((Math.max(0, v) / top) * 100).toFixed(2)}%`;
  $('#zoo').innerHTML = rows.map((r, i) => `<li style="--d:${i * 70}"><span class="zn">${esc(r.name)}</span><span class="zt" style="--a:${X(r.cut)};--b:${X(r.sharpe)}"><i class="zl"></i><i class="zr"></i><i class="zc"></i></span><span class="zv"><span class="visually-hidden">Sharpe ${num(r.sharpe)} as reported, ${num(r.cut)} after counting ${rec.zoo.tries} tries</span><span aria-hidden="true">${num(r.sharpe)} <b>→ ${num(r.cut)}</b></span></span></li>`).join('');
  $('#zooAx').innerHTML = `<span></span><span class="ax">${Array.from({ length: Math.round(top / 0.25) + 1 }, (_, k) => `<i style="--x:${X(k * 0.25)}">${num(k * 0.25)}</i>`).join('')}</span><span></span>`;
  const zf = $('#zooFig');
  if ('IntersectionObserver' in window && !calm()) { const zo = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { zo.disconnect(); setTimeout(() => zf.classList.add('fall'), 350); } }, { threshold: 0.35 }); zo.observe(zf); } else zf.classList.add('fall');
}
const nums = $$('.mx-case .v');
if ('IntersectionObserver' in window && !calm()) {
  nums.forEach((el) => { el.dataset.final = el.dataset.v; });
  const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { countUp(e.target, e.target.dataset.final); io.unobserve(e.target); } }), { threshold: 0.6 });
  nums.forEach((el) => io.observe(el));
  const ro = new IntersectionObserver(revealIn, { rootMargin: '0px 0px -8% 0px' });
  $$('#cases .rv, #bench .rv, #zooFig').forEach((el) => ro.observe(el));
} else $$('#cases .rv, #bench .rv, #zooFig').forEach((el) => el.classList.add('in'));
tilt('.mx-case');
if (rec.crosscheck) {
  const etfs = rec.crosscheck.funds + (rec.universe?.symbols?.length || 0);
  const from = rec.backcast?.span?.slice(0, 4), to = [rec.portfolio?.date, rec.backcast?.date, rec.crosscheck?.date].filter(Boolean).sort().at(-1)?.slice(0, 4);
  $('#live').innerHTML = `<span>Tested on</span> <b>${etfs} ETFs</b><i aria-hidden="true"></i><b>${rec.crosscheck.tries} versions</b>${from && to ? `<i aria-hidden="true"></i><b>${from}–${to}</b>` : ''}`;
}
$$('.mx-label b[data-b] i').forEach((i) => { i.style.transform = `rotate(${i.parentElement.dataset.b}deg)`; });
await breathe();
// Final section: a compass rose (rings, bearings every 5°, cardinal rays) with a slow sweep.
(() => {
  const host = $('#rose'); if (!host) return;
  const C = 500;
  let g = '';
  for (let r = 90; r <= 450; r += 72) g += `<circle cx="${C}" cy="${C}" r="${r}" class="rg"/>`;
  for (let d = 0; d < 360; d += 5) {
    const a = (d * Math.PI) / 180, r1 = d % 45 === 0 ? 60 : d % 15 === 0 ? 420 : 436, r2 = 450;
    g += `<line x1="${(C + r1 * Math.sin(a)).toFixed(1)}" y1="${(C - r1 * Math.cos(a)).toFixed(1)}" x2="${(C + r2 * Math.sin(a)).toFixed(1)}" y2="${(C - r2 * Math.cos(a)).toFixed(1)}" class="${d % 45 === 0 ? 'ray' : 'tk'}"/>`;
  }
  ['N', 'E', 'S', 'W'].forEach((t, i) => { const a = (i * Math.PI) / 2; g += `<text x="${(C + 478 * Math.sin(a)).toFixed(1)}" y="${(C - 478 * Math.cos(a) + 6).toFixed(1)}">${t}</text>`; });
  host.innerHTML = `<svg viewBox="0 0 1000 1000">${g}</svg><i class="sweep"></i>`;
})();
// ---------- How it works, live: one simulated sample run through the four layers by the real engine ----------
// Each card gets the engine's actual finding for that layer; the slabs show the sample's own rows and returns, and
// the results fill in from the bottom layer up as the stack opens. Samples are SIMULATED and labelled so.
{
  const pick = $('#howPick'), res = [1, 2, 3, 4].map((i) => $(`#res${i}`));
  const stamp = (slab, cls) => { let b = $('.sb', slab); if (!b) { b = document.createElement('span'); slab.append(b); } b.className = `sb ${cls}`; b.setAttribute('aria-hidden', 'true'); return b; };
  const setRes = (el, st, html) => { el.className = `res ${st}`; el.querySelector('span').innerHTML = html; };
  const ALL_DATA = [...FLAG.data, ...FLAG.ahead, ...FLAG.tail];
  const short = (t) => { const x = String(t).split(/(?<=[.:;])\s/)[0]; return x.length > 96 ? `${x.slice(0, 94)}…` : x; };
  let howSeq = 0;
  const runHow = async (kind) => {
    const seq = ++howSeq;
    $$('button', pick).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.s === kind)));
    how.classList.add('busy');
    try {
      // The sample is parsed once and kept with the engine's result: parsing it again here cost a long frame mid-scroll.
      if (!hvCache[kind]) { const sm = sampleCsv(kind); const r = await job({ type: 'verify', input: { csv: sm.csv }, meta: sm.meta }); const p = parseReturnsCsv(sm.csv); hvCache[kind] = { r, sm, p, c: curvePath(p.strategy.r) }; }
      if (seq !== howSeq) return;
      const { r, sm, p } = hvCache[kind], m = r.meta || {};
      // Layer 1: the file itself.
      const rows = sm.csv.split('\n').slice(0, 7).map((l) => esc(l)).join('\n');
      $('.s1 pre').innerHTML = `${rows}\n<b>versions_tried: ${m.trials ?? 1}</b>\n<b>holdout_from: ${esc(m.holdoutStart || '—')}</b><span class="caret"></span>`;
      $('.s1 .file-h span').textContent = `${(sm.meta.name || 'sample').replace(' (simulated)', '').toLowerCase().replace(/[^a-z0-9]+/g, '_')}.csv`;
      setRes(res[0], 'pass', `${(m.returns ?? p.strategy.r.length).toLocaleString()} daily returns · ${esc(m.from || p.dates[0])} → ${esc(m.to || p.dates.at(-1))} · ${m.trials ?? 1} ${(m.trials ?? 1) === 1 ? 'version' : 'versions'} tried`);
      // Layer 2: the last 196 returns as a grid (blue up, orange down, brighter = bigger), and what the checks flagged.
      const tail = p.strategy.r.slice(-196), sd = Math.sqrt(tail.reduce((a, x) => a + x * x, 0) / tail.length) || 1, N = 14, S = 300 / N;
      let scan = '<rect width="300" height="300" fill="#07121b"/>';
      tail.forEach((v, i) => { const x = (i % N) * S, y = Math.floor(i / N) * S, a = Math.min(0.9, 0.12 + Math.abs(v / sd) * 0.3), c = v >= 0 ? '120,199,255' : '255,147,103'; scan += `<rect x="${(x + 2).toFixed(1)}" y="${(y + 2).toFixed(1)}" width="${(S - 4).toFixed(1)}" height="${(S - 4).toFixed(1)}" rx="2" fill="rgba(${c},${a.toFixed(2)})"/>`; });
      $('#scanSvg').innerHTML = scan;
      const fl = (r.flags || []).filter((f) => ALL_DATA.includes(f.id));
      const st2 = !r.ok || fl.some((f) => f.level === 'critical') ? 'fail' : fl.length ? 'warn' : 'pass';
      setRes(res[1], st2, !r.ok ? 'The file could not be read as returns.' : fl.length ? `${fl.length} ${fl.length === 1 ? 'problem' : 'problems'} found. ${esc(short(fl[0].text))}` : 'No data problems and no sign of look-ahead.');
      stamp($('.s2 .face'), st2).textContent = st2 === 'pass' ? 'Clean' : `${fl.length} flagged`;
      // Layer 3: the luck correction.
      const rep = r.ok ? r.stats.reportedSharpe : 0, cut = r.ok ? r.stats.haircut?.sharpe ?? rep : 0, n = m.trials ?? 1;
      const st3 = !r.ok || cut < rep * 0.5 ? 'fail' : cut < rep * 0.8 ? 'warn' : 'pass';
      setRes(res[2], st3, `Sharpe ${num(rep)} as reported → <b>${num(cut)}</b> after counting ${n} ${n === 1 ? 'try' : 'tries'}.`);
      stamp($('.s3 .face'), st3).textContent = `${num(rep)} → ${num(cut)}`;
      // Layer 4: the verdict.
      const key = r.ok ? r.verdict.key : 'data', st4 = key === 'verified' || key === 'promising' ? 'pass' : key === 'unproven' ? 'warn' : 'fail';
      setRes(res[3], st4, r.ok ? `<b>${esc(r.verdict.label)}</b> · skill score ${r.score.score} of 100.` : '<b>Data problem</b>: fix the file first.');
      stamp($('.s4'), st4).textContent = r.ok ? r.verdict.label : 'Data problem';
      lastStackKey = ''; kickStack();
    } catch {
      res.forEach((el) => setRes(el, 'warn', 'The engine could not run here.'));
    } finally { if (seq === howSeq) how.classList.remove('busy'); }
  };
  pick.addEventListener('click', (e) => { const b = e.target.closest('[data-s]'); if (b) runHow(b.dataset.s); });
  // The first run starts as the section comes near, not on page load.
  if ('IntersectionObserver' in window) { const o = new IntersectionObserver((es) => { if (es.some((x) => x.isIntersecting)) { o.disconnect(); runHow('overfit'); } }, { rootMargin: '400px 0px' }); o.observe(how); } else runHow('overfit');
}

window.__landingReady = true;
