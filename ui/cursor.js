// A small compass rides along with a mouse pointer: it trails a little behind, its needle swings toward the way
// you move and settles back to north when you stop, and it opens up over anything you can click. Buttons lean
// toward the pointer as it comes near. Decorative only (aria-hidden, no pointer events); never on touch screens
// and never with reduced motion (OS setting or the site's own "Reduce motion").
const CLICKABLE = 'a, button, input, select, textarea, summary, label, [role="button"], [tabindex="0"]';
const MAGNET = '.mx-btn, .mx-pill, .mx-copy';

export function mountCursor() {
  if (!window.matchMedia?.('(pointer: fine)').matches || document.querySelector('.cx')) return;
  const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.classList.contains('calm');
  const el = document.createElement('div');
  el.className = 'cx'; el.setAttribute('aria-hidden', 'true'); el.innerHTML = '<i></i>';
  document.body.append(el);

  let tx = -100, ty = -100, x = -100, y = -100, ang = 0, goalAng = 0, lastMove = 0, raf = 0, seen = false, magnet = null;
  const frame = (t) => {
    raf = 0;
    if (calm()) { el.classList.remove('on'); return; }
    x += (tx - x) * 0.24; y += (ty - y) * 0.24;
    if (t - lastMove > 260) goalAng = 0;
    let d = ((goalAng - ang + 540) % 360) - 180; ang += d * 0.12;
    el.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0)`;
    el.style.setProperty('--a', `${ang.toFixed(1)}deg`);
    if (Math.abs(tx - x) > 0.3 || Math.abs(ty - y) > 0.3 || Math.abs(d) > 0.3) raf = requestAnimationFrame(frame);
  };
  const kick = () => { if (!raf) raf = requestAnimationFrame(frame); };

  const release = () => { if (magnet) { magnet.style.translate = ''; magnet = null; } };
  window.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    const dx = e.clientX - tx, dy = e.clientY - ty;
    if (seen && Math.hypot(dx, dy) > 2) { goalAng = Math.atan2(dx, -dy) * 180 / Math.PI; lastMove = performance.now(); }
    if (!seen) { x = e.clientX; y = e.clientY; seen = true; }
    tx = e.clientX; ty = e.clientY;
    const t = e.target instanceof Element ? e.target : null;
    el.classList.toggle('big', !!t?.closest(CLICKABLE));
    el.classList.toggle('on', !calm());
    // Magnetic buttons: pull up to a few pixels toward the pointer while it is over them.
    const m = calm() ? null : t?.closest(MAGNET);
    if (m !== magnet) release();
    if (m) {
      magnet = m; const r = m.getBoundingClientRect();
      const mx = (e.clientX - (r.left + r.width / 2)) / (r.width / 2), my = (e.clientY - (r.top + r.height / 2)) / (r.height / 2);
      m.style.translate = `${(mx * 5).toFixed(1)}px ${(my * 4).toFixed(1)}px`;
    }
    kick();
  }, { passive: true });
  window.addEventListener('pointerdown', () => el.classList.add('press'));
  window.addEventListener('pointerup', () => el.classList.remove('press'));
  document.documentElement.addEventListener('pointerleave', () => { el.classList.remove('on'); release(); });
  document.addEventListener('compass:settings', () => { if (calm()) { el.classList.remove('on'); release(); } });
}
