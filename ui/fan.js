// The picture beside the headline: 40 made-up strategies with no edge at all, and the one that did best by luck.
// They stand side by side, worst to best, as one stretch of lit water. A lantern sails along the lucky one and lights the
// water near it; it goes where the pointer goes, and the water ripples where it is touched. "Draw 40 more" draws new ones and "Pause" stops the swell.
// ui/sea.js paints it on the graphics chip; where there is none, a plain 2D canvas does. No libraries, at most 30 pictures a second, and none at all while it is off screen, paused or motion is turned off.
import { seaPainter } from './sea.js';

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
// Every colour the water can have: 24 heights, 20 strengths of light, 6 of lantern glow.
const H = 24, L = 20, G = 6, SEA = [];
for (let h = 0; h < H; h++) for (let l = 0; l < L; l++) for (let g = 0; g < G; g++) {
  const t = h / (H - 1), k = 0.34 + 0.9 * (l / (L - 1)), w = (g / (G - 1)) * 0.8, up = (a, b, c) => (t < 0.55 ? a + (b - a) * (t / 0.55) : b + (c - b) * ((t - 0.55) / 0.45));
  const mix = (v, lamp) => Math.round(Math.min(255, v * k * (1 - w) + lamp * w));
  SEA.push(`rgb(${mix(up(6, 18, 96), 255)},${mix(up(20, 84, 214), 178)},${mix(up(62, 200, 255), 84)})`);
}
const step = (v, n) => Math.max(0, Math.min(n - 1, Math.round(v * (n - 1))));
const ease = (t) => 1 - (1 - t) ** 3;
const DEEP = 2.5, LENS = 3; // how far back the water goes, and how close the eye is
const SOFT = [1, 0.7, 0.5]; // a device that cannot keep up gets a softer picture, not a jerky one

export function mountFan(el, say) {
  let cv = el?.querySelector('canvas'); const [btn, hold] = el?.querySelectorAll('button') ?? [], text = el?.querySelector('.fan-say'), sea = cv && seaPainter(cv, TRIES, STEPS + 1);
  if (!sea && cv) { const fresh = cv.cloneNode(); cv.replaceWith(fresh); cv = fresh; } // a canvas the chip failed on cannot be drawn on plainly
  const c = sea ? null : cv?.getContext('2d');
  if (!sea && !c) return;
  cv.dataset.paint = sea ? 'chip' : 'plain';
  const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.classList.contains('calm');
  const N = STEPS + 1, px = new Float32Array(TRIES * N), py = new Float32Array(TRIES * N), shape = new Float32Array(TRIES * N), high = new Float32Array(TRIES * N);
  const sky = seeded(11), stars = Array.from({ length: 130 }, () => [sky(), sky() ** 1.4, 0.4 + sky() * 1.1, sky() * 6.3]), sparks = Array.from({ length: 34 }, () => [0.12 + sky() * 0.88, 0.1 + sky() * 0.14, sky() * 6.3, sky()]), rings = [];
  let to = flat(walks()), from = new Float32Array(to.length), y = to.slice();
  let paused = false, time = 0, seenAt = 0, lamp = 1, sail = 0, aimLamp = null, w = 0, h = 0, t0 = performance.now(), grown = false, morph = null, raf = 0, seen = true, drawn = 1;
  let yaw = 0.42, pitch = 0.4, aimYaw = yaw, aimPitch = pitch, look = 0, ringAt = 0, ringX = 0, ringY = 0, slow = 0, late = 0, turn = 0, spin = 0, held = null;

  function draw(grow) {
    if (!w || !h) return; // not laid out yet: the size observer draws it as soon as it is
    const dpr = sharp();
    if (c) { c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, w, h); }
    if (c) for (const [sx, sy, r, p] of stars.slice(0, w / 9)) { // a night sky; the water hides whatever is behind it
      c.fillStyle = `rgba(214,232,255,${(0.5 + 0.3 * Math.sin(time * 0.9 + p)).toFixed(3)})`; c.beginPath(); c.arc(sx * w, (h > 400 ? 0 : 26) + sy * h * 0.62, r, 0, 7); c.fill();
    }
    const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch), size = Math.min(w * 0.52, h * 0.8), ox = w * 0.5, oy = h * 0.6;
    for (let i = 0, k = 0; i < TRIES; i++) for (let j = 0; j < N; j++, k++) { // the best strategy stands in front
      const x = (j / STEPS - 0.5) * 2, z = (0.5 - i / (TRIES - 1)) * DEEP;
      let lift = 0.03 * Math.sin(j * 0.34 + i * 0.22 - time * 1.1) + 0.016 * Math.sin(j * 0.19 - i * 0.41 + time * 0.7);
      for (const [ri, rj, t1, a] of rings) { const age = time - t1, d = Math.hypot(j - rj, (i - ri) * 1.15), off = d - age * 15; if (off > -9 && off < 4) lift += a * Math.exp(-age * 1.5 - off * off / 9) * Math.cos(off * 0.95); }
      const v = high[k] = y[k] * 0.78 + lift * Math.min(1, j / 6); shape[k] = y[k] + lift * 1.5;
      const X = x * cy - z * sy, Z = x * sy + z * cy, Y = v * cp + Z * sp, D = LENS / (LENS + Z * cp - v * sp);
      px[k] = ox + X * D * size; py[k] = oy - Y * D * size;
    }
    // The whole surface always fits: made smaller when it is too tall or the winner's tip would leave, then moved into place.
    const tip = TRIES * N - 1; let lo = Infinity, hi = -Infinity, far = px[tip]; // turned far round, another corner reaches further right than the tip
    for (let k = 0; k < py.length; k++) { if (py[k] < lo) lo = py[k]; if (py[k] > hi) hi = py[k]; if (px[k] > far) far = px[k]; }
    const foot = h > 400 ? 46 : 12, top = Math.max(33, Math.min(64, w * 0.09) * 0.85); // room for the lantern's glow
    const fit = Math.min(1, (w - 34 - ox) / Math.max(1, far - ox), (h - foot - top) / (hi - lo)), up = Math.min(0, h - foot - (oy + (hi - oy) * fit)), down = Math.max(0, top - (oy + (lo - oy) * fit + up));
    for (let k = 0; k < px.length; k++) { px[k] = ox + (px[k] - ox) * fit; py[k] = oy + (py[k] - oy) * fit + up + down; }
    let ax = fit, bx = ox - ox * fit;
    if (h > 400 || w > h * 1.5) { // the picture is wide and low: spread the water from edge to edge, or from behind the words
      const left = Math.min(...px), right = Math.max(...px), k0 = Math.min(2, (w - 30 - (h > 400 ? w * 0.5 - 50 : 0)) / (right - left));
      for (let k = 0; k < px.length; k++) px[k] = w - 30 + (px[k] - right) * k0;
      ax *= k0; bx = w - 30 + (bx - right) * k0;
    }
    cv.dataset.tip = `${Math.round(px[tip])},${Math.round(py[tip])}`;
    if (sea) {
      const f = (TRIES - 1) * N;
      return sea({ w, h, dpr, heights: high, yaw, pitch, size, deep: DEEP, lens: LENS, mid: [ox, oy], place: [ax, fit, bx, oy - oy * fit + up + down], time, last: grow * STEPS, lamp, front: { x: px.subarray(f), y: py.subarray(f) },
        stars: stars.slice(0, w / 9).flatMap(([sx, sy2, r, p]) => [sx * w, (h > 400 ? 0 : 26) + sy2 * h * 0.62, r * 4.4, 0.55 + 0.35 * Math.sin(time * 0.9 + p), 0, 0]),
        sparks: (x, y2, n) => sparks.flatMap(([a, speed, sway, p]) => { // they rise from the lucky line and go out
          const t = (time * speed + p) % 1, k = Math.floor(a * (n - 1)); return [x[k] + Math.sin(t * 5 + sway) * 9, y2[k] - t * h * 0.17, 3 + 3 * (1 - t), Math.sin(Math.PI * t) * 0.75 * grow, 1, 0]; }) });
    }
    const last = grow * STEPS, whole = Math.floor(last), part = last - whole;
    const trace = (i) => {
      const o = i * N; c.beginPath(); c.moveTo(px[o], py[o]);
      for (let j = 1; j <= whole; j++) c.lineTo(px[o + j], py[o + j]);
      if (part > 0 && whole < STEPS) c.lineTo(px[o + whole] + (px[o + whole + 1] - px[o + whole]) * part, py[o + whole] + (py[o + whole + 1] - py[o + whole]) * part);
    };
    c.lineJoin = 'round'; c.lineCap = 'round'; c.lineWidth = 1;
    // Neighbours of one colour are painted as one piece, a hair too wide so that no seam shows: far fewer pieces than one each.
    const patch = (o, n, a, b, tint) => {
      c.fillStyle = SEA[tint]; c.beginPath(); c.moveTo(px[o + a], py[o + a] - 0.5);
      for (let j = a + 1; j <= b; j++) c.lineTo(px[o + j] + (j === b ? 0.8 : 0), py[o + j] - 0.5);
      for (let j = b; j >= a; j--) c.lineTo(px[n + j] + (j === b ? 0.8 : 0), py[n + j] + 0.5);
      c.fill();
    };
    // Back to front, each strip of water by its height, how it faces the light, and how near the lantern is.
    const at = Math.min(last, lamp * STEPS);
    for (let i = 0; i < TRIES - 1; i++) {
      const o = i * N, n = o + N, q = i / (TRIES - 1), near = Math.max(0, 1 - (TRIES - 2 - i) / 15); let was = -1, start = 0;
      for (let j = 0; j < whole; j++) {
        const a1 = shape[o + j], b1 = shape[n + j], a2 = shape[o + j + 1], b2 = shape[n + j + 1], t = 0.4 + (a1 + b2) * 0.4;
        const light = 0.42 + (a2 + b2 - a1 - b1) * 1.5 + (a1 + a2 - b1 - b2) * 0.5 + q * 0.16, far = Math.abs(j + 0.5 - at) / 11, glow = near * near * Math.max(0, 1 - far) ** 1.6;
        const tint = (step(t, H) * L + step(light, L)) * G + step(glow, G);
        if (tint !== was) { if (was >= 0) patch(o, n, start, j, was); was = tint; start = j; }
      }
      if (was >= 0) patch(o, n, start, whole, was);
      c.strokeStyle = `rgba(${Math.round(90 + 90 * q)},${Math.round(170 + 60 * q)},255,${(0.1 + 0.32 * q).toFixed(3)})`; trace(i); c.stroke();
    }
    // Under the winner, the light falls away into the dark.
    const f = (TRIES - 1) * N, drop = h * 0.2;
    for (let j = 0; j < whole; j++) {
      const g = c.createLinearGradient(0, Math.min(py[f + j], py[f + j + 1]), 0, Math.max(py[f + j], py[f + j + 1]) + drop), s = 0.1 + 0.34 * Math.max(0, 1 - Math.abs(j + 0.5 - at) / 13) ** 1.5, soft = s * Math.min(1, (j + 0.5) / 5, (STEPS - j - 0.5) / 5); // and thins out at both ends
      g.addColorStop(0, `rgba(255,182,84,${soft.toFixed(3)})`); g.addColorStop(1, 'rgba(255,182,84,0)'); c.fillStyle = g;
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
    const gap = now - seenAt, dt = Math.min(0.1, gap / 1000); seenAt = now;
    if (gap < 1000 && slow < 2) { late = gap > 55 ? late + 1 : Math.max(0, late - 0.5); if (late > 8) { late = 0; slow++; size(); } }
    const grow = grown ? 1 : Math.min(1, Math.max(0, (now - t0) / 2200));
    if (morph) { const m = Math.min(1, (now - morph) / 1700), n = y.length; // a wave runs through and leaves the new strategies behind it
      for (let i = 0; i < n; i++) { const k = Math.max(0, Math.min(1, m * 1.9 - (i % N) / STEPS * 0.9)); y[i] = from[i] + (to[i] - from[i]) * ease(k) + 0.42 * Math.sin(Math.PI * k) * Math.min(1, (i % N) / 6); }
      if (m === 1) { morph = null; y.set(to); } }
    if (!paused) turn += dt;
    const want = aimYaw + spin + (grown ? 0.13 * Math.sin(turn * 0.32) : 0); // it turns slowly by itself
    if (!held && !paused) spin *= 0.992; // let go, and it finds its way back
    yaw += (want - yaw) * (held ? 0.3 : 0.12); pitch += (aimPitch + look - pitch) * 0.12;
    if (!paused) time += dt;
    while (rings.length && time - rings[0][2] > 3) rings.shift();
    if (grown && !paused) lamp += aimLamp == null ? 0 : (aimLamp - lamp) * 0.14;
    if (grown && !paused && aimLamp == null) { sail += dt / 9; lamp += (0.5 + 0.5 * Math.cos(sail * Math.PI) - lamp) * 0.08; } // out and back in 18 seconds
    if (grow === 1) grown = true;
    draw(ease(grow));
    if (!paused || !grown || morph || Math.abs(want - yaw) + Math.abs(aimPitch + look - pitch) > 0.0008) loop();
  }
  const sharp = () => Math.min(h > 400 ? 1.5 : 2, devicePixelRatio || 1) * SOFT[slow]; // the big picture needs fewer dots to look as sharp
  const loop = () => { if (!raf && seen && !document.hidden) raf = requestAnimationFrame(frame); };
  const rest = () => { grown = true; lamp = 1; morph = null; rings.length = 0; y.set(to); spin = 0; yaw = aimYaw; pitch = aimPitch; draw(1); };
  const go = () => (still() ? rest() : loop());

  const size = () => { const d = sharp(); cv.width = Math.round(w * d); cv.height = Math.round(h * d); cv.dataset.sharp = SOFT[slow]; };
  new ResizeObserver(() => { const r = cv.getBoundingClientRect(); if (!r.width) return; w = r.width; h = r.height; size(); still() ? rest() : draw(grown ? 1 : 0); loop(); }).observe(cv);
  new IntersectionObserver(([x]) => { seen = x.isIntersecting; if (seen) go(); }).observe(cv);
  document.addEventListener('visibilitychange', go);
  if (!still()) { yaw = 0.95; pitch = 0.16; } // it turns into place while the lines grow
  addEventListener('pointermove', (e) => {
    if (!seen || still() || paused || e.pointerType === 'touch') return;
    aimYaw = 0.42 + (e.clientX / innerWidth - 0.5) * 0.4; aimPitch = 0.4 + (e.clientY / innerHeight - 0.5) * 0.3;
    const r = cv.getBoundingClientRect(), x = e.clientX - r.left, f = (TRIES - 1) * N, on = e.clientY > r.top && e.clientY < r.bottom && x > px[f];
    aimLamp = on ? Math.max(0, Math.min(1, (x - px[f]) / Math.max(1, px[f + STEPS] - px[f]))) : null; loop();
  }, { passive: true });
  // The nearest bit of water to a touch, if the touch is on the water at all.
  const ripple = (e, a) => {
    const r = cv.getBoundingClientRect(), x = e.clientX - r.left, yy = e.clientY - r.top; let best = 900, at = -1;
    for (let k = 0; k < px.length; k++) { const d = (px[k] - x) ** 2 + (py[k] - yy) ** 2; if (d < best) { best = d; at = k; } }
    if (at < 0) return false;
    rings.push([Math.floor(at / N), at % N, time, a]); if (rings.length > 6) rings.shift();
    cv.dataset.ripples = Number(cv.dataset.ripples || 0) + 1; // for the test
    loop(); return true;
  };
  const can = (e) => seen && grown && !paused && !still() && !e.target.closest?.('.one-tool, a, button');
  addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch' || !can(e) || e.timeStamp - ringAt < 130 || Math.hypot(e.clientX - ringX, e.clientY - ringY) < 26) return;
    ringAt = e.timeStamp; ringX = e.clientX; ringY = e.clientY; ripple(e, 0.13);
  }, { passive: true });
  addEventListener('pointerdown', (e) => { // a touch makes a wave; keep hold and it turns with you
    if (!can(e) || !ripple(e, 0.34)) return;
    held = { id: e.pointerId, x: e.clientX, spin }; document.documentElement.classList.add('turning');
  }, { passive: true });
  addEventListener('pointermove', (e) => {
    if (held?.id !== e.pointerId) return;
    spin = Math.max(-1.15, Math.min(0.95, held.spin + (e.clientX - held.x) / Math.max(320, w * 0.42))); cv.dataset.spin = spin.toFixed(2); loop();
  }, { passive: true });
  for (const end of ['pointerup', 'pointercancel']) addEventListener(end, (e) => { if (held?.id === e.pointerId) { held = null; document.documentElement.classList.remove('turning'); } });
  addEventListener('scroll', () => { // scrolling down looks down on the water
    if (!seen || still() || paused) return;
    look = Math.max(0, Math.min(1, scrollY / 600)) * 0.42; loop();
  }, { passive: true });
  if (hold) {
    hold.hidden = still();
    hold.addEventListener('click', () => { paused = !paused; aimYaw = yaw - spin - 0.13 * Math.sin(turn * 0.32); aimPitch = pitch - look; hold.textContent = paused ? 'Play' : 'Pause'; loop(); });
  }
  btn.hidden = false;
  btn.addEventListener('click', () => {
    from = y.slice(); to = flat(walks()); morph = performance.now(); drawn++;
    text.textContent = `Draw ${drawn}: one got lucky again.`; say?.(text.textContent);
    go();
  });
  go();
}
