// Runs before a page is first drawn: a plain (not module) script in the head of every page, right after verify.css.
//
// 1. Applies this browser's own settings (Reduce motion, Compact) before the first frame, so with Reduce motion on
//    nothing animates while the page's module is still loading. ui/shell.js applies them again and changes them later.
// 2. Makes the fade between pages dependable. Chrome decides whether a page joins the fade from the styles that are in
//    place when the parser reaches <body>, and checks that when the page is first shown. A plain script waits for the
//    style sheets above it, so the parser waits here until verify.css, with its @view-transition rule, has loaded.
//    Before this script existed, a page whose module arrived after its first frame (a slow connection) was shown with
//    no fade, and the browser logged an error for it.
// 3. With reduced motion or Reduce motion, skips the fade on both sides. When the browser drops a fade anyway (a key
//    pressed before the new page's first frame, for one) it rejects a promise no script was given; the page is
//    unaffected, so that rejection is kept out of the console.
// 4. On the home page, keeps the last button pressed or file dropped while the page's module is still loading, and does
//    it once the module says it is ready. Before, a press did nothing and a dropped file opened in place of the page.
(() => {
  const root = document.documentElement;
  try {
    const s = JSON.parse(localStorage.getItem('compass-settings-v1') || '{}');
    root.classList.toggle('calm', !!s.calm);
    root.classList.toggle('dense', !!s.dense);
  } catch { /* storage blocked: the defaults hold */ }
  const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches || root.classList.contains('calm');
  addEventListener('pageswap', (e) => { if (e.viewTransition && still()) e.viewTransition.skipTransition(); });
  addEventListener('pagereveal', (e) => { if (e.viewTransition && still()) e.viewTransition.skipTransition(); });
  addEventListener('unhandledrejection', (e) => {
    const r = e.reason;
    if ((r?.name === 'InvalidStateError' || r?.name === 'AbortError') && String(r.message).startsWith('Transition was')) e.preventDefault();
  });

  const waiting = () => !window.__verifyReady && document.body?.classList.contains('one');
  let kept = null;
  addEventListener('click', (e) => {
    const b = waiting() && e.target.closest?.('main button'); if (!b) return;
    e.preventDefault(); e.stopImmediatePropagation(); kept = () => b.click();
  }, true);
  addEventListener('dragover', (e) => { if (waiting()) e.preventDefault(); });
  addEventListener('drop', (e) => {
    if (!waiting()) return;
    e.preventDefault();
    const files = [...(e.dataTransfer?.files || [])], at = e.target.closest?.('.drop') || document.getElementById('drop1');
    if (files.length) kept = () => {
      const data = new DataTransfer(); files.forEach((f) => data.items.add(f));
      at.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: data }));
    };
  });
  addEventListener('compass-ready', () => { const go = kept; kept = null; go?.(); }, { once: true });
})();
