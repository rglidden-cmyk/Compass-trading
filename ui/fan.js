// The picture beside the headline: 40 made-up strategies with no edge at all, and the one that did best by luck.
// They stand side by side, worst to best, as one stretch of lit water. A lantern sails along the lucky one and lights the
// water near it; it goes where the pointer goes. "Draw 40 more" draws new ones and "Pause" stops the swell. A 2D canvas,
// no libraries, at most 30 pictures a second, and none at all while it is off screen, paused or motion is turned off.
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
// Every colour the water can have: 24 heights, 12 strengths of light, 6 of lantern glow.
const H = 24, L = 12, G = 6, SEA = [];
for (let h = 0; h < H; h++) for (let l = 0; l < L; l++) for (let g = 0; g < G; g++) {
  const t = h / (H - 1), k = 0.34 + 0.9 * (l / (L - 1)), w = (g / (G - 1)) * 0.8, up = (a, b, c) => (t < 0.55 ? a + (b - a) * (t / 0.55) : b + (c - b) * ((t - 0.55) / 0.45));
  const mix = (v, lamp) => Math.round(Math.min(255, v * k * (1 - w) + lamp * w));
  SEA.push(`rgb(${mix(up(6, 18, 96), 255)},${mix(up(20, 84, 214), 178)},${mix(up(62, 200, 255), 84)})`);
}
const step = (v, n) => Math.max(0, Math.min(n - 1, Math.round(v * (n - 1))));
const ease = (t) => 1 - (1 - t) ** 3;

export function mountFan(el, say) {
  const cv = el?.querySelector('canvas'), [btn, hold] = el?.querySelectorAll('button') ?? [], text = el?.querySelector('.fan-say'), c = cv?.getContext('2d');
  if (!c) return;
  const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.classList.contains('calm');
  const N = STEPS + 1, px = new Float32Array(TRIES * N), py = new Float32Array(TRIES * N);
  let to = flat(walks()), from = new Float32Array(to.length), y = to.slice();
  let paused = false, time = 0, seenAt = 0, lamp = 1, sail = 0, aimLamp = null, w = 0, h = 0, t0 = performance.now(), grown = false, morph = null, raf = 0, seen = true, drawn = 1;
  let yaw = 0.42, pitch = 0.4, aimYaw = yaw, aimPitch = pitch;

  function draw(grow) {
    if (!w || !h) return; // not laid out yet: the size observer draws it as soon as it is
    const dpr = Math.min(2, devicePixelRatio || 1);
    c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, w, h);
    const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch), size = Math.min(w * 0.52, h * 0.8), ox = w * 0.5, oy = h * 0.6;
    for (let i = 0, k = 0; i < TRIES; i++) for (let j = 0; j < N; j++, k++) { // the best strategy stands in front
      const x = (j / STEPS - 0.5) * 2, z = (0.5 - i / (TRIES - 1)) * 1.7, v = y[k] * 0.78 + (0.03 * Math.sin(j * 0.34 + i * 0.22 - time * 1.1) + 0.016 * Math.sin(j * 0.19 - i * 0.41 + time * 0.7)) * Math.min(1, j / 6);
      const X = x * cy - z * sy, Z = x * sy + z * cy, Y = v * cp + Z * sp, D = 3.2 / (3.2 + Z * cp - v * sp);
      px[k] = ox + X * D * size; py[k] = oy - Y * D * size;
    }
    // The whole surface always fits: made smaller when it is too tall or the winner's tip would leave, then moved into place.
    const tip = TRIES * N - 1; let lo = Infinity, hi = -Infinity;
    for (let k = 0; k < py.length; k++) { if (py[k] < lo) lo = py[k]; if (py[k] > hi) hi = py[k]; }
    const top = Math.max(33, Math.min(64, w * 0.09) * 0.85); // room for the lantern's glow
    const fit = Math.min(1, (w - 34 - ox) / Math.max(1, px[tip] - ox), (h - 12 - top) / (hi - lo)), up = Math.min(0, h - 12 - (oy + (hi - oy) * fit)), down = Math.max(0, top - (oy + (lo - oy) * fit + up));
    for (let k = 0; k < px.length; k++) { px[k] = ox + (px[k] - ox) * fit; py[k] = oy + (py[k] - oy) * fit + up + down; }
    if (w > h * 1.5) { // on a phone or tablet the picture is wide and low: spread the water from edge to edge
      const left = Math.min(...px), right = px[tip], k0 = Math.min(2, (w - 30) / (right - left));
      for (let k = 0; k < px.length; k++) px[k] = w - 30 + (px[k] - right) * k0;
    }
    cv.dataset.tip = `${Math.round(px[tip])},${Math.round(py[tip])}`;
    const last = grow * STEPS, whole = Math.floor(last), part = last - whole;
    const trace = (i) => {
      const o = i * N; c.beginPath(); c.moveTo(px[o], py[o]);
      for (let j = 1; j <= whole; j++) c.lineTo(px[o + j], py[o + j]);
      if (part > 0 && whole < STEPS) c.lineTo(px[o + whole] + (px[o + whole + 1] - px[o + whole]) * part, py[o + whole] + (py[o + whole + 1] - py[o + whole]) * part);
    };
    c.lineJoin = 'round'; c.lineCap = 'round'; c.lineWidth = 1;
    // Back to front, each strip of water by its height, how it faces the light, and how near the lantern is.
    const at = Math.min(last, lamp * STEPS);
    for (let i = 0; i < TRIES - 1; i++) {
      const o = i * N, n = o + N, q = i / (TRIES - 1), near = Math.max(0, 1 - (TRIES - 2 - i) / 15);
      for (let j = 0; j < whole; j++) {
        const a1 = y[o + j], b1 = y[n + j], a2 = y[o + j + 1], b2 = y[n + j + 1], t = 0.4 + (a1 + b2) * 0.4;
        const light = 0.42 + (a2 + b2 - a1 - b1) * 1.5 + (a1 + a2 - b1 - b2) * 0.5 + q * 0.16, far = Math.abs(j + 0.5 - at) / 11, glow = near * near * Math.max(0, 1 - far) ** 1.6;
        c.fillStyle = c.strokeStyle = SEA[(step(t, H) * L + step(light, L)) * G + step(glow, G)];
        c.beginPath(); c.moveTo(px[o + j], py[o + j]); c.lineTo(px[o + j + 1], py[o + j + 1]); c.lineTo(px[n + j + 1], py[n + j + 1]); c.lineTo(px[n + j], py[n + j]); c.closePath(); c.fill(); c.stroke();
      }
      c.strokeStyle = `rgba(${Math.round(90 + 90 * q)},${Math.round(170 + 60 * q)},255,${(0.1 + 0.32 * q).toFixed(3)})`; trace(i); c.stroke();
    }
    // Under the winner, the light falls away into the dark.
    const f = (TRIES - 1) * N, drop = h * 0.2;
    for (let j = 0; j < whole; j++) {
      const g = c.createLinearGradient(0, Math.min(py[f + j], py[f + j + 1]), 0, Math.max(py[f + j], py[f + j + 1]) + drop), s = 0.1 + 0.34 * Math.max(0, 1 - Math.abs(j + 0.5 - at) / 13) ** 1.5;
      g.addColorStop(0, `rgba(255,182,84,${s.toFixed(3)})`); g.addColorStop(1, 'rgba(255,182,84,0)'); c.fillStyle = g;
      const x1 = Math.round(px[f + j] * dpr) / dpr, x2 = Math.round(px[f + j + 1] * dpr) / dpr; // on whole pixels, so no seams show
      c.beginPath(); c.moveTo(x1, py[f + j]); c.lineTo(x2, py[f + j + 1]); c.lineTo(x2, py[f + j + 1] + drop); c.lineTo(x1, py[f + j] + drop); c.fill();
    }
    // The lucky one glows, and carries a light at its tip.
    const b = TRIES - 1, j0 = Math.min(STEPS - 1, Math.floor(at)), r = at - j0, e = b * N + j0, lx = px[e] + (px[e + 1] - px[e]) * r, ly = py[e] + (py[e + 1] - py[e]) * r, R = Math.min(64, w * 0.09);
    for (const [lw, a] of [[18, 0.09], [9, 0.2], [3.5, 1]]) { c.lineWidth = lw; c.strokeStyle = a === 1 ? '#FFD28A' : `rgba(255,176,72,${a})`; trace(b); c.stroke(); }
    const g = c.createRadialGradient(lx, ly, 0, lx, ly, R); g.addColorStop(0, 'rgba(255,250,236,1)'); g.addColorStop(0.07, 'rgba(255,240,206,1)'); g.addColorStop(0.16, 'rgba(255,198,110,.55)'); g.addColorStop(0.5, 'rgba(255,176,72,.14)'); g.addColorStop(1, 'rgba(255,176,72,0)');
    c.fillStyle = g; c.fillRect(lx - R, ly - R, 2 * R, 2 * R);
  }

  function frame(now) {
    raf = 0;
    if (still()) return rest(); // also when the setting changes while it moves
    if (now - seenAt < 30) return loop(); // 30 a second is enough for water
    const dt = Math.min(0.1, (now - seenAt) / 1000); seenAt = now;
    const grow = grown ? 1 : Math.min(1, Math.max(0, (now - t0) / 2200));
    if (morph) { const m = Math.min(1, (now - morph) / 1000), k = ease(m); for (let i = 0; i < y.length; i++) y[i] = from[i] + (to[i] - from[i]) * k; if (m === 1) morph = null; }
    yaw += (aimYaw - yaw) * 0.12; pitch += (aimPitch - pitch) * 0.12;
    if (!paused) time += dt;
    if (grown && !paused) lamp += aimLamp == null ? 0 : (aimLamp - lamp) * 0.14;
    if (grown && !paused && aimLamp == null) { sail += dt / 9; lamp += (0.5 + 0.5 * Math.cos(sail * Math.PI) - lamp) * 0.08; } // out and back in 18 seconds
    if (grow === 1) grown = true;
    draw(ease(grow));
    if (!paused || !grown || morph || Math.abs(aimYaw - yaw) + Math.abs(aimPitch - pitch) > 0.0008) loop();
  }
  const loop = () => { if (!raf && seen && !document.hidden) raf = requestAnimationFrame(frame); };
  const rest = () => { grown = true; lamp = 1; morph = null; y.set(to); yaw = aimYaw; pitch = aimPitch; draw(1); };
  const go = () => (still() ? rest() : loop());

  new ResizeObserver(() => { const r = cv.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1); if (!r.width) return; w = r.width; h = r.height; cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); still() ? rest() : draw(grown ? 1 : 0); loop(); }).observe(cv);
  new IntersectionObserver(([x]) => { seen = x.isIntersecting; if (seen) go(); }).observe(cv);
  document.addEventListener('visibilitychange', go);
  if (!still()) { yaw = 0.95; pitch = 0.16; } // it turns into place while the lines grow
  addEventListener('pointermove', (e) => {
    if (!seen || still() || paused || e.pointerType === 'touch') return;
    aimYaw = 0.42 + (e.clientX / innerWidth - 0.5) * 0.4; aimPitch = 0.4 + (e.clientY / innerHeight - 0.5) * 0.3;
    const r = cv.getBoundingClientRect(), x = e.clientX - r.left, f = (TRIES - 1) * N, on = e.clientY > r.top && e.clientY < r.bottom && x > px[f];
    aimLamp = on ? Math.max(0, Math.min(1, (x - px[f]) / Math.max(1, px[f + STEPS] - px[f]))) : null; loop();
  }, { passive: true });
  if (hold) {
    hold.hidden = still();
    hold.addEventListener('click', () => { paused = !paused; aimYaw = yaw; aimPitch = pitch; hold.textContent = paused ? 'Play' : 'Pause'; loop(); });
  }
  btn.hidden = false;
  btn.addEventListener('click', () => {
    from = y.slice(); to = flat(walks()); morph = performance.now(); drawn++;
    text.textContent = `Drawn ${drawn} times. One gets lucky every time.`; say?.(text.textContent);
    go();
  });
  go();
}
