// Deterministic sample data for Compass Verify. Every sample is SIMULATED and labelled as such in the UI.
// honest: a benchmark plus a steady, modest edge. overfit: the best of 40 no-skill versions, with the other 39
// included as variant columns. peek: a strategy that knows each day's direction (look-ahead). martingale: small
// wins almost every day and occasional large losses (grid / averaging-down bot).
export function lcg(seed = 1) {
  let a = seed >>> 0;
  return () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 4294967296; };
}
export function gauss(r) {
  const u = Math.max(1e-12, r()), v = r();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}
export function businessDays(n, start = Date.UTC(2014, 0, 2)) {
  const out = []; let t = start;
  while (out.length < n) { const d = new Date(t); if (d.getUTCDay() % 6) out.push(d.toISOString().slice(0, 10)); t += 864e5; }
  return out;
}
const series = (n, seed, mu, vol) => { const r = lcg(seed); return Array.from({ length: n }, () => mu + vol * gauss(r)); };
const f = (x) => x.toFixed(6);

export function sampleCsv(kind, n = 2520) {
  const D = businessDays(n);
  const bench = series(n, 99, 0.0003, 0.011);
  if (kind === 'overfit') {
    const vars = Array.from({ length: 40 }, (_, k) => series(n, 300 + k, 0.0002, 0.01));
    const cut = Math.floor(n * 0.7), sum = (x) => x.slice(0, cut).reduce((s, v) => s + v, 0);
    vars.sort((a, b) => sum(b) - sum(a));
    const head = ['date', 'strategy', 'benchmark', ...vars.slice(1).map((_, i) => `version_${i + 2}`)].join(',');
    return { csv: [head, ...D.map((d, i) => [d, f(vars[0][i]), f(bench[i]), ...vars.slice(1).map((v) => f(v[i]))].join(','))].join('\n'), meta: { name: 'Best of 40 tries (simulated)', trials: 40, holdoutStart: D[cut], turnoverPerYear: 12 } };
  }
  if (kind === 'peek') {
    const px = series(n, 7, 0.0003, 0.012);
    return { csv: ['date,strategy,benchmark', ...D.map((d, i) => `${d},${f(Math.abs(px[i]) * 0.8)},${f(bench[i])}`)].join('\n'), meta: { name: 'Peeks at the future (simulated)', trials: 1, turnoverPerYear: 120 } };
  }
  if (kind === 'martingale') {
    const g = lcg(77), r = Array.from({ length: n }, () => (g() < 0.9 ? 0.0022 + 0.0008 * g() : -0.008 - 0.024 * g()));
    return { csv: ['date,strategy,benchmark', ...D.map((d, i) => `${d},${f(r[i])},${f(bench[i])}`)].join('\n'), meta: { name: 'Martingale bot (simulated)', trials: 1, turnoverPerYear: 250 } };
  }
  const edge = series(n, 1, 0.0006, 0.004).map((x, i) => x + bench[i]);
  return { csv: ['date,strategy,benchmark', ...D.map((d, i) => `${d},${f(edge[i])},${f(bench[i])}`)].join('\n'), meta: { name: 'Steady edge (simulated)', trials: 3, holdoutStart: D[Math.floor(n * 0.7)], turnoverPerYear: 4 } };
}

/** 30 simulated "applicants" for the batch screen: a few real edges, many lucky ones, two with data problems,
 * one martingale-style bot. */
export function sampleBatch(n = 1260) {
  const D = businessDays(n);
  const bench = series(n, 99, 0.0003, 0.011);
  const items = [];
  for (let k = 0; k < 30; k++) {
    let r;
    if (k < 4) r = series(n, 1000 + k, 0.0004 + 0.0001 * k, 0.004).map((x, i) => x + bench[i]);
    else if (k === 28) { const px = series(n, 2000, 0.0003, 0.012); r = px.map((x) => Math.abs(x) * 0.7); }
    else if (k === 29) { r = series(n, 2001, 0.0004, 0.01); r[200] = 2.5; }
    else if (k === 27) { const g = lcg(2002); r = Array.from({ length: n }, () => (g() < 0.9 ? 0.0022 + 0.0008 * g() : -0.008 - 0.024 * g())); }
    else r = series(n, 1500 + k, 0.0003, 0.008 + 0.0002 * k).map((x, i) => x + 0.5 * bench[i]);
    items.push({ id: `applicant-${String(k + 1).padStart(2, '0')}`, csv: ['date,strategy,benchmark', ...D.map((d, i) => `${d},${f(r[i])},${f(bench[i])}`)].join('\n') });
  }
  // Shuffle deterministically so the good ones aren't simply first.
  const rnd = lcg(42);
  for (let i = items.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [items[i], items[j]] = [items[j], items[i]]; }
  return items;
}
