// The "luck vs skill" outcome cloud: many block-bootstrap resamples of one strategy's history, each summarised as
// (annual return, annual volatility, max drawdown), plus the actual history. Shows that a single backtest is one
// draw from a wide range of outcomes. Pure and seeded: the same input gives the same cloud. Units are fractions.
const PPY = 252;

function lcg(seed) { let a = seed >>> 0; return () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 4294967296; }; }

export function summarise(r, ppy = PPY) {
  let eq = 1, peak = 1, dd = 0, s = 0, q = 0;
  for (const x of r) { eq *= 1 + x; if (eq > peak) peak = eq; dd = Math.max(dd, 1 - eq / peak); s += x; q += x * x; }
  const n = r.length, m = s / n, v = Math.max(0, q / n - m * m);
  return { ret: eq ** (ppy / n) - 1, vol: Math.sqrt(v * ppy), dd };
}

/**
 * r: strategy returns; bench: optional benchmark returns (same length). Returns { points, actual, axes } where each
 * point is { ret, vol, dd, beats } and `beats` says whether that resample beat the benchmark resampled on the
 * same days.
 */
export function outcomeCloud(r, bench = null, { count = 700, block = 20, seed = 5 } = {}) {
  const n = r.length;
  if (n < 60) return { points: [], actual: null, axes: null };
  const rnd = lcg(seed), points = [];
  for (let k = 0; k < count; k++) {
    const a = new Array(n), b = bench ? new Array(n) : null;
    let i = Math.floor(rnd() * n);
    for (let t = 0; t < n; t++) {
      a[t] = r[i]; if (b) b[t] = bench[i];
      i = rnd() < 1 / block ? Math.floor(rnd() * n) : (i + 1) % n;
    }
    const s = summarise(a);
    s.beats = b ? s.ret > summarise(b).ret : s.ret > 0;
    points.push(s);
  }
  const actual = summarise(r);
  actual.beats = bench ? actual.ret > summarise(bench).ret : actual.ret > 0;
  const ext = (k) => { const v = points.map((p) => p[k]).concat(actual[k]); return [Math.min(...v), Math.max(...v)]; };
  return { points, actual, axes: { ret: ext('ret'), vol: ext('vol'), dd: ext('dd') }, share: points.filter((p) => p.beats).length / points.length };
}
