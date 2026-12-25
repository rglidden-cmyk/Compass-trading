// The picture beside the headline: 40 made-up strategies with no edge at all, and the one that did best by luck.
// The strategies stand side by side, worst to best, as one surface you can turn with the pointer. The button draws 40
// new ones. Everything is a 2D canvas: no libraries. It rests when off screen, and nothing moves for long by itself.
export const TRIES = 40, STEPS = 56;

export function seeded(seed) { // mulberry32: the same seed always gives the same picture
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** Every walk is a sum of fair steps, so the average gain is zero by design. Sorted from worst to best. */
export function walks(random = Math.random) {
  const normal = () => Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random());
  return Array.from({ length: TRIES }, () => { let v = 0; return [0, ...Array.from({ length: STEPS }, () => (v += normal()))]; })
    .sort((a, b) => a.at(-1) - b.at(-1));
}

const flat = (all) => { const k = 1 / (2.4 * Math.sqrt(STEPS)); return Float32Array.from(all.flat(), (v) => v * k); };
const ease = (t) => 1 - (1 - t) ** 3;

export function mountFan(el, say) {
  const cv = el?.querySelector('canvas'), btn = el?.querySelector('button'), text = el?.querySelector('.fan-say'), c = cv?.getContext('2d');
  if (!c) return;
  const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.classList.contains('calm');
  const N = STEPS + 1, px = new Float32Array(TRIES * N), py = new Float32Array(TRIES * N);
  let to = flat(walks()), from = new Float32Array(to.length), y = to.slice();
  let w = 0, h = 0, t0 = performance.now(), grown = false, morph = null, raf = 0, seen = true, drawn = 1;
  let yaw = -0.62, pitch = 0.42, aimYaw = yaw, aimPitch = pitch;

  function draw(grow) {
    const dpr = Math.min(2, devicePixelRatio || 1);
    c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, w, h);
    const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch), size = Math.min(w * 0.43, h * 0.86), ox = w * 0.5, oy = h * 0.56;
    for (let i = 0, k = 0; i < TRIES; i++) for (let j = 0; j < N; j++, k++) {
      const x = (j / STEPS - 0.5) * 2, z = (i / (TRIES - 1) - 0.5) * 1.5, v = y[k] * 0.66;
      const X = x * cy - z * sy, Z = x * sy + z * cy, Y = v * cp - Z * sp, D = 3.4 / (3.4 + Z * cp + v * sp);
      px[k] = ox + X * D * size; py[k] = oy - Y * D * size;
    }
    const tip = TRIES * N - 1, fit = Math.min(1, (w - 34 - ox) / Math.max(1, px[tip] - ox), (oy - 34) / Math.max(1, oy - py[tip])); // the winner's tip always stays in the picture
    if (fit < 1) for (let k = 0; k < px.length; k++) { px[k] = ox + (px[k] - ox) * fit; py[k] = oy + (py[k] - oy) * fit; }
    cv.dataset.tip = `${Math.round(px[tip])},${Math.round(py[tip])}`;
    const last = grow * STEPS, whole = Math.floor(last), part = last - whole;
    const trace = (i) => {
      const o = i * N; c.beginPath(); c.moveTo(px[o], py[o]);
      for (let j = 1; j <= whole; j++) c.lineTo(px[o + j], py[o + j]);
      if (part > 0 && whole < STEPS) c.lineTo(px[o + whole] + (px[o + whole + 1] - px[o + whole]) * part, py[o + whole] + (py[o + whole + 1] - py[o + whole]) * part);
    };
    c.lineJoin = 'round'; c.lineCap = 'round'; c.lineWidth = 1;
    c.strokeStyle = 'rgba(120,170,220,.13)'; c.beginPath(); // threads across the strategies turn 40 lines into one surface
    for (let j = 2; j <= whole; j += 2) { c.moveTo(px[j], py[j]); for (let i = 1; i < TRIES; i++) c.lineTo(px[i * N + j], py[i * N + j]); }
    c.stroke();
    for (let i = 0; i < TRIES - 1; i++) {
      const q = i / (TRIES - 1);
      c.strokeStyle = `rgba(${Math.round(96 + 70 * q)},${Math.round(124 + 84 * q)},${Math.round(168 + 82 * q)},${(0.2 + 0.42 * q * q).toFixed(3)})`; trace(i); c.stroke();
    }
    // The lucky one glows, and carries a light at its tip.
    const b = TRIES - 1, e = b * N + Math.min(whole, STEPS);
    for (const [lw, a] of [[16, 0.07], [8, 0.14], [3, 1]]) { c.lineWidth = lw; c.strokeStyle = a === 1 ? '#D9F0FF' : `rgba(110,190,255,${a})`; trace(b); c.stroke(); }
    const g = c.createRadialGradient(px[e], py[e], 0, px[e], py[e], 26); g.addColorStop(0, 'rgba(217,240,255,.95)'); g.addColorStop(0.18, 'rgba(150,212,255,.5)'); g.addColorStop(1, 'rgba(110,190,255,0)');
    c.fillStyle = g; c.fillRect(px[e] - 26, py[e] - 26, 52, 52);
  }

  function frame(now) {
    raf = 0;
    const grow = grown ? 1 : Math.min(1, Math.max(0, (now - t0) / 1900));
    if (morph) { const m = Math.min(1, (now - morph) / 900), k = ease(m); for (let i = 0; i < y.length; i++) y[i] = from[i] + (to[i] - from[i]) * k; if (m === 1) morph = null; }
    yaw += (aimYaw - yaw) * 0.07; pitch += (aimPitch - pitch) * 0.07;
    draw(ease(grow)); if (grow === 1) grown = true;
    if (!grown || morph || Math.abs(aimYaw - yaw) + Math.abs(aimPitch - pitch) > 0.0008) loop();
  }
  const loop = () => { if (!raf && seen && !document.hidden) raf = requestAnimationFrame(frame); };
  const rest = () => { grown = true; morph = null; y.set(to); yaw = aimYaw; pitch = aimPitch; draw(1); };
  const go = () => (still() ? rest() : loop());

  new ResizeObserver(() => { const r = cv.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1); if (!r.width) return; w = r.width; h = r.height; cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); still() ? rest() : draw(grown ? 1 : 0); loop(); }).observe(cv);
  new IntersectionObserver(([x]) => { seen = x.isIntersecting; if (seen) go(); }).observe(cv);
  document.addEventListener('visibilitychange', go);
  if (!still()) { yaw = -1.05; pitch = 0.2; } // it turns into place while the lines grow
  addEventListener('pointermove', (e) => {
    if (!seen || still() || e.pointerType === 'touch') return;
    aimYaw = -0.62 + (e.clientX / innerWidth - 0.5) * 0.7; aimPitch = 0.42 + (e.clientY / innerHeight - 0.5) * 0.4; loop();
  }, { passive: true });
  btn.hidden = false;
  btn.addEventListener('click', () => {
    from = y.slice(); to = flat(walks()); morph = performance.now(); drawn++;
    text.textContent = `Drawn ${drawn} times. One gets lucky every time.`; say?.(text.textContent);
    go();
  });
  go();
}
