// test/helpers/synthetic.js — deterministic synthetic price series for mechanism tests.
// None of these are evidence about real markets; they check that code does what it says.

export function lcg(seed = 1) {
  let a = seed >>> 0;
  return () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 4294967296; };
}

export function gauss(r) {
  const u = Math.max(1e-12, r()), v = r();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

function toBars(closes, start = Date.UTC(2010, 0, 4)) {
  return closes.map((c, i) => {
    const o = i ? closes[i - 1] : c;
    const t = new Date(start + i * 86400000).toISOString();
    return { t, o, h: Math.max(o, c) * 1.002, l: Math.min(o, c) * 0.998, c, v: 1e6 };
  });
}

/** Random walk with drift: no rule should earn more than the drift after costs. */
export function randomWalk(n = 2000, { seed = 1, drift = 0.0003, vol = 0.012 } = {}) {
  const r = lcg(seed); let px = 100; const c = [];
  for (let i = 0; i < n; i++) { px *= Math.exp(drift + vol * gauss(r)); c.push(px); }
  return toBars(c);
}

/** Slow sine-wave trend plus noise: trend rules must profit. */
export function trending(n = 2000, { seed = 2, period = 500, amp = 0.35, vol = 0.006 } = {}) {
  const r = lcg(seed); let x = 0; const c = [];
  for (let i = 0; i < n; i++) { x += vol * gauss(r); c.push(100 * Math.exp(amp * Math.sin((2 * Math.PI * i) / period) + x)); }
  return toBars(c);
}

/** AR(1) mean reversion around a flat level: reversal rules must profit, trend rules shouldn't. */
export function meanReverting(n = 2000, { seed = 3, phi = 0.9, vol = 0.01 } = {}) {
  const r = lcg(seed); let x = 0; const c = [];
  for (let i = 0; i < n; i++) { x = phi * x + vol * gauss(r); c.push(100 * Math.exp(x)); }
  return toBars(c);
}

/** Regime switch: calm uptrend, then a volatile crash, then recovery. Risk overlays should cut the crash. */
export function regimeSwitch(n = 1500, { seed = 4 } = {}) {
  const r = lcg(seed); let px = 100; const c = [];
  for (let i = 0; i < n; i++) {
    const crash = i > n * 0.5 && i < n * 0.6;
    const mu = crash ? -0.004 : 0.0006, sd = crash ? 0.03 : 0.008;
    px *= Math.exp(mu + sd * gauss(r)); c.push(px);
  }
  return toBars(c);
}
