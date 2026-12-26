// The unseen part of a record against luck: strategies with no edge that start where tuning stopped and move as much as this
// one did. It is the part the verdict judges, and there is one of them for each version tried. Pure and seeded: the same
// record always meets the same ones. They are simulated, and the page says so.
import { rng } from '../stats.js';

export const FEWEST = 40, MOST = 200;

/**
 * r: the returns after tuning stopped; bench: the benchmark's on the same days, or null; tries: versions tried.
 * Each rival draws its days from this record's own, with the average taken out (and the benchmark's put in, when there is
 * one). Gives { count, higher, paths }: paths are growth from 1, `points` steps each, on the days listed in `at`.
 */
export function race(r, bench = null, tries = 1, points = 60) {
  const n = r?.length || 0; if (n < 20 || !r.every(Number.isFinite)) return null;
  const mean = (x) => x.reduce((a, b) => a + b, 0) / x.length, own = mean(r), base = bench?.length === n && bench.every(Number.isFinite) ? mean(bench) : 0;
  if (!r.some((x) => x !== r[0])) return null;
  const pool = r.map((x) => x - own + base), rand = rng(29), count = Math.max(FEWEST, Math.min(MOST, Math.round(tries) || 1));
  const at = [...new Set(Array.from({ length: Math.min(points, n) + 1 }, (_, k) => Math.round((k * n) / Math.min(points, n))))];
  const end = r.reduce((v, x) => v * (1 + x), 1), paths = []; let higher = 0;
  for (let j = 0; j < count; j++) {
    const path = [1]; let v = 1, k = 1;
    for (let i = 1; i <= n; i++) { v *= Math.max(0, 1 + pool[Math.floor(rand() * n)]); if (i === at[k]) { path.push(v); k++; } }
    if (v > end) higher++;
    paths.push(path);
  }
  return { count, higher, at, paths };
}

/** What the picture shows, in words. */
export function raceSays({ count, higher }, tries = 1, benchmark = false) {
  const each = tries >= FEWEST && tries <= MOST ? ', one for each version you tried' : '', who = `strategies with no edge${benchmark ? ' over the benchmark' : ''}`;
  return { result: higher === count ? `All ${count} ${who} ended higher.` : higher ? `${higher} of ${count} ${who} ended higher.` : `None of ${count} ${who} ended higher.`, what: `They are the faint lines, as jumpy as yours${each}.` };
}
