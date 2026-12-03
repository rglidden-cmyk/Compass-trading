// A 3D "probability surface" behind the hero, plus pointer-driven 3D tilt on cards. No libraries (strict CSP).
// The surface is a grid of points z = f(x, y, t): a bell of likely outcomes with a few drifting bumps (luck),
// drawn in perspective. It pauses off-screen and stays still for people who prefer reduced motion.
const reduce = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

export function startScene(canvas) {
  if (!canvas || !canvas.getContext) return;
  const ctx = canvas.getContext('2d');
  const css = getComputedStyle(document.documentElement);
  const accent = css.getPropertyValue('--accent').trim() || '#fb923c';
  const NX = 46, NY = 30;
  let w = 0, h = 0, dpr = 1, t0 = performance.now(), visible = true, raf = 0;
  let yaw = -0.55, pitch = 0.95, tyaw = yaw, tpitch = pitch;

  const resize = () => {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    w = canvas.clientWidth; h = canvas.clientHeight;
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
  };
  const height = (x, y, t) => {
    const bell = Math.exp(-(x * x + y * y) * 2.2) * 0.55;
    const b1 = Math.exp(-((x - 0.55 * Math.cos(t * 0.13)) ** 2 + (y - 0.45 * Math.sin(t * 0.11)) ** 2) * 9) * 0.22;
    const b2 = Math.exp(-((x + 0.5 * Math.sin(t * 0.09)) ** 2 + (y + 0.4 * Math.cos(t * 0.15)) ** 2) * 11) * 0.16;
    const ripple = Math.sin(x * 7 + t * 0.6) * Math.cos(y * 6 - t * 0.4) * 0.018;
    return bell + b1 + b2 + ripple;
  };
  const project = (x, y, z) => {
    const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
    const X = x * cy - y * sy, Y0 = x * sy + y * cy;
    const Y = Y0 * cp - z * sp, Z = Y0 * sp + z * cp;
    const d = 2.6, s = (Math.min(w, h * 1.6) * 0.95) / (d - Y);
    return [w * (w > 900 ? 0.74 : 0.6) + X * s, h * 0.56 - Z * s, Y];
  };

  const draw = (now) => {
    const t = reduce ? 4 : (now - t0) / 1000;
    yaw += (tyaw - yaw) * 0.04; pitch += (tpitch - pitch) * 0.04;
    if (!reduce) tyaw -= 0.0006;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, w, h);
    const P = [];
    for (let j = 0; j < NY; j++) {
      const row = [];
      for (let i = 0; i < NX; i++) {
        const x = (i / (NX - 1)) * 2 - 1, y = (j / (NY - 1)) * 2 - 1, z = height(x, y, t);
        row.push([...project(x, y, z), z]);
      }
      P.push(row);
    }
    ctx.lineWidth = 1;
    for (let j = 0; j < NY; j++) {
      ctx.beginPath();
      for (let i = 0; i < NX; i++) { const [X, Y] = P[j][i]; i ? ctx.lineTo(X, Y) : ctx.moveTo(X, Y); }
      const depth = (P[j][NX >> 1][2] + 1) / 2;
      ctx.strokeStyle = `rgba(245,245,244,${0.07 + 0.2 * (1 - depth)})`;
      ctx.stroke();
    }
    for (let i = 0; i < NX; i += 3) {
      ctx.beginPath();
      for (let j = 0; j < NY; j++) { const [X, Y] = P[j][i]; j ? ctx.lineTo(X, Y) : ctx.moveTo(X, Y); }
      ctx.strokeStyle = 'rgba(245,245,244,0.05)';
      ctx.stroke();
    }
    // Peaks glow in the accent colour: the outcomes luck makes look like skill.
    ctx.fillStyle = accent;
    for (let j = 0; j < NY; j += 1) for (let i = 0; i < NX; i += 1) {
      const p = P[j][i];
      if (p[3] > 0.2) { ctx.globalAlpha = Math.min(0.9, (p[3] - 0.2) * 2.4); ctx.beginPath(); ctx.arc(p[0], p[1], 1.4, 0, 6.283); ctx.fill(); }
    }
    ctx.globalAlpha = 1;
    if (!reduce && visible) raf = requestAnimationFrame(draw);
  };

  resize();
  window.addEventListener('resize', () => { resize(); if (reduce) draw(performance.now()); });
  window.addEventListener('pointermove', (e) => {
    tyaw = -0.55 + (e.clientX / window.innerWidth - 0.5) * 0.5;
    tpitch = 0.95 + (e.clientY / window.innerHeight - 0.5) * 0.25;
  }, { passive: true });
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([en]) => {
      const was = visible; visible = en.isIntersecting;
      if (visible && !was && !reduce) raf = requestAnimationFrame(draw);
      if (!visible) cancelAnimationFrame(raf);
    }).observe(canvas);
  }
  raf = requestAnimationFrame(draw);
}

/** Cards lean toward the pointer in 3D. Pointer devices only; skipped for reduced motion. */
export function tilt(selector, max = 7) {
  if (reduce || !(typeof matchMedia === 'function' && matchMedia('(hover: hover)').matches)) return;
  for (const el of document.querySelectorAll(selector)) {
    el.classList.add('tilt');
    el.addEventListener('pointermove', (e) => {
      const r = el.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
      el.style.setProperty('--rx', `${(-y * max).toFixed(2)}deg`); el.style.setProperty('--ry', `${(x * max).toFixed(2)}deg`);
      el.style.setProperty('--gx', `${((x + 0.5) * 100).toFixed(1)}%`); el.style.setProperty('--gy', `${((y + 0.5) * 100).toFixed(1)}%`);
    });
    el.addEventListener('pointerleave', () => { el.style.setProperty('--rx', '0deg'); el.style.setProperty('--ry', '0deg'); });
  }
}
