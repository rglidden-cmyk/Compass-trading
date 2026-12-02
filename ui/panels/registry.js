// Panel renderers by function code. Each panel module adds its own.
export const PANELS = {};

// The big tools load on first use, which keeps the first page load small.
// Each stub imports its module; the module replaces the stub with the real renderer.
const LAZY = {
  REPLAY: () => import('../replay.js'),
  BT: () => import('../strategy-lab.js'),
  SCAN: () => import('../scan.js'),
  PLAB: () => import('../portfolio-lab.js'),
  EXP: () => import('../experiments-view.js'),
  REGIME: () => import('../regime-view.js'),
  DATA: () => import('../data-center.js'),
  EVID: () => import('../evidence-view.js'),
  SYS: () => import('../system-view.js'),
  INV: () => import('../investigations-view.js'),
  REL: () => import('../graph-view.js'),
};
for (const [code, load] of Object.entries(LAZY)) {
  const stub = async function lazyPanel(body, ...args) {
    if (body && !body.innerHTML.trim()) body.innerHTML = '<p class="muted">Loading…</p>';
    await load();
    if (PANELS[code] === stub) throw new Error(`${code} did not register`);
    return PANELS[code](body, ...args);
  };
  PANELS[code] = stub;
}

/** Load a lazy tool's module ahead of time (used when we know it's about to open). */
export const preload = (code) => LAZY[code]?.();
