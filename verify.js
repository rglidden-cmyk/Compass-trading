// Compass Verify: the strategy-verification engine for firms that fund, list or promote traders.
// Input: a strategy's periodic returns (from a CSV or JSON) plus what the submitter claims about it.
// Output: one structured, deterministic VERIFICATION REPORT: a verdict, a 0–100 skill score with a documented
// formula, the evidence behind it, and data-quality / look-ahead flags.
// Builds on validate.js (evidence report), stats.js (PSR, DSR, bootstrap, Reality Check, PBO).
// Pure: no DOM, no network, no clock. The same inputs always give the same report (and report id).
//
// "Verified" never means "will make money": it means the returns provided pass the statistical checks below.
// Compass verifies the data it is given. It does not see the code, and it cannot confirm the returns came from real
// trading unless the strategy is forward-tracked (see track.js).
import { evidenceReport, parseReturnsCsv, periodicity, splitCsv } from './validate.js';
import { everyDay, tradeStats } from './trades.js';
import { pbo, haircutSharpe, challengeSim, challengeSizes, drawdownRange, triesRoom, passByLuck, normInv, normCdf } from './stats.js';

export const ENGINE_VERSION = 'verify-1.0';

export const VERDICTS = {
  verified: { label: 'Verified', tone: 'good', blurb: 'Ahead after tuning stopped, by more than luck would explain, even counting every version you tried.' },
  promising: { label: 'Promising', tone: 'ok', blurb: 'Ahead after tuning stopped, but not yet by enough to call it proven.' },
  unproven: { label: 'Unproven', tone: 'neutral', blurb: 'Not enough evidence either way. It could be skill and it could be luck.' },
  overfit: { label: 'Likely overfit', tone: 'bad', blurb: 'This looks like a lucky pick from many tries, not a real edge.' },
  data: { label: 'Data problem', tone: 'bad', blurb: 'Something is wrong with these returns. Until it is fixed, no verdict means anything.' },
  under: { label: 'Underperforming', tone: 'bad', blurb: 'After tuning stopped, it did worse than the benchmark.' },
};

/** Falling away is weaker evidence than failing the luck check: said when it stands alone (measured in docs/VERIFY_METHOD.md). */
const DECAY_ALONE = 'A real edge can do this too. In our simulations, up to about 1 in 6 fell this much by chance. Results it has never seen would settle it.';
/** The sentence under "Likely overfit" names what was found. "Many tries" is only said of someone who had them. */
const overfitBlurb = (trials, luck) => (!luck ? 'It did well at first, then the edge mostly faded. Rules fitted to the past often do this.' : trials < 10 ? 'This looks like a lucky pick, not a real edge.' : VERDICTS.overfit.blurb);

/**
 * The score adds up clues; the verdict goes by what happened after tuning stopped. A high score beside a verdict that is
 * not good reads as a contradiction, so the answer says which of the two counts.
 */
const HIGH = 60;
export function overScore(key, score, blurb) {
  if (!(score >= HIGH)) return blurb;
  if (key === 'unproven') return `Not enough evidence either way, even with a score of ${score}.`;
  return key === 'under' || key === 'overfit' ? `${blurb.replace(' Rules fitted to the past often do this.', '')} That outweighs the score.` : blurb;
}

/** Default pass thresholds a firm can override (batch screening). */
export const DEFAULT_THRESHOLDS = { minYears: 2, minScore: 60, minDsr: 0.8, maxDrawdown: 0.35, maxPbo: 0.4 };

/** 32-bit FNV-1a over a string, hex. Small, deterministic, identical in Node and browsers. Not a security hash. */
export function fnv1a(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16).padStart(8, '0');
}

/**
 * Report id: engine version + a hash of the dates, returns, claims and, when given, the benchmark and the other versions:
 * each can change the verdict. A report without them keeps the id it always had.
 */
export function reportId(dates, r, meta, { benchmark, variants = [] } = {}) {
  const round = (a) => a.map((x) => Math.round(x * 1e10) / 1e10);
  const body = JSON.stringify({ v: ENGINE_VERSION, d: dates, r: round(r), m: meta, b: benchmark ? round(benchmark) : undefined, o: variants.length ? variants.map(round) : undefined });
  return `cv-${fnv1a(body)}${fnv1a(body.split('').reverse().join(''))}`;
}

const mean = (x) => x.reduce((s, v) => s + v, 0) / (x.length || 1);
const sd = (x) => { const m = mean(x); return Math.sqrt(x.reduce((s, v) => s + (v - m) ** 2, 0) / Math.max(1, x.length - 1)); };
const clip = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
/**
 * Market-conditions breakdown: is the edge just market exposure, or just calm markets?
 * - Up vs down months (needs a benchmark): calendar-month returns grouped by the benchmark's sign; up/down capture =
 *   strategy's average month ÷ benchmark's average month in each group.
 * - Calm vs turbulent: each period is labelled by the trailing 63-period volatility (benchmark's if given, else the
 *   strategy's own) against the full-sample median of that volatility; annualised Sharpe of the strategy in each half.
 *   Each period's volatility uses only earlier data; the median cut-off uses the whole sample (descriptive only).
 */
/**
 * Descriptive statistics for screening tables (whole period): total compounded return, annualised Sortino ratio
 * (downside deviation below 0) and the period profit factor (sum of gains / sum of losses across periods).
 * Additive only: no existing number or verdict depends on them.
 */
export function descriptive(r, ppy) {
  let eq = 1, gain = 0, loss = 0, down = 0, m = 0;
  for (const x of r) { eq *= 1 + x; m += x; if (x > 0) gain += x; else { loss -= x; down += x * x; } }
  m /= r.length || 1;
  const dd = Math.sqrt(down / (r.length || 1));
  return { totalReturn: eq - 1, sortino: dd > 0 ? (m / dd) * Math.sqrt(ppy) : null, profitFactor: loss > 0 ? gain / loss : null };
}

export function marketConditions(dates, r, b, ppy = 252) {
  const out = {};
  if (b && b.length === r.length) {
    const months = new Map();
    for (let i = 0; i < r.length; i++) {
      const k = String(dates[i]).slice(0, 7), m = months.get(k) || { s: 1, b: 1 };
      m.s *= 1 + r[i]; m.b *= 1 + (b[i] || 0); months.set(k, m);
    }
    const ms = [...months.values()].map((m) => ({ s: m.s - 1, b: m.b - 1 }));
    const avg = (xs) => (xs.length ? xs.reduce((a, x) => a + x, 0) / xs.length : null);
    const up = ms.filter((m) => m.b > 0), dn = ms.filter((m) => m.b < 0);
    if (up.length >= 6 && dn.length >= 6) {
      const su = avg(up.map((m) => m.s)), bu = avg(up.map((m) => m.b)), sd = avg(dn.map((m) => m.s)), bd = avg(dn.map((m) => m.b));
      out.months = { up: { n: up.length, strategy: su, benchmark: bu, capture: su / bu }, down: { n: dn.length, strategy: sd, benchmark: bd, capture: sd / bd } };
    }
  }
  if (ppy >= 52 && r.length >= 200) {
    const src = b && b.length === r.length ? b : r, L = Math.min(63, Math.floor(ppy / 4));
    const vol = new Array(r.length).fill(null);
    for (let i = L; i < r.length; i++) { let m = 0; for (let k = i - L; k < i; k++) m += src[k]; m /= L; let q = 0; for (let k = i - L; k < i; k++) q += (src[k] - m) ** 2; vol[i] = Math.sqrt(q / (L - 1)); }
    const vs = vol.filter((v) => v != null).sort((a, x) => a - x), med = vs[vs.length >> 1];
    const sh = (xs) => { if (xs.length < 30) return null; const m = xs.reduce((a, x) => a + x, 0) / xs.length; const s = Math.sqrt(xs.reduce((a, x) => a + (x - m) ** 2, 0) / (xs.length - 1)); return s > 0 ? (m / s) * Math.sqrt(ppy) : null; };
    const calm = [], wild = [];
    for (let i = 0; i < r.length; i++) if (vol[i] != null) (vol[i] <= med ? calm : wild).push(r[i]);
    out.volatility = { source: src === b ? 'benchmark' : 'strategy', calm: { n: calm.length, sharpe: sh(calm) }, turbulent: { n: wild.length, sharpe: sh(wild) } };
  }
  return out;
}

/**
 * Does the profit rest on a handful of days? Drops the best 1, 5 and 10 active periods (counts them as flat) and
 * reports what is left, plus how many of the best periods it takes to erase the whole gain.
 * Every record looks worse without its best days, so each count is compared with `even`: the count for evenly spread
 * (normal) returns with the same number of active periods, average and volatility. Well below that means the profit
 * leans on rare big wins. Descriptive only: no verdict or score depends on it.
 */
export function concentration(r, ppy = 252) {
  const active = r.filter((x) => x !== 0);
  if (active.length < 100 || r.some((x) => x <= -1)) return null;
  const count = (xs) => { // best periods needed to erase the compounded gain; null when there is no gain
    const logs = xs.map((x) => Math.log1p(x)).sort((a, b) => b - a);
    let left = logs.reduce((a, x) => a + x, 0), k = 0;
    if (left <= 0) return null;
    while (left > 0 && k < logs.length) left -= logs[k++];
    return k;
  };
  const order = r.map((x, i) => [x, i]).sort((a, b) => b[0] - a[0] || a[1] - b[1]);
  const total = (xs) => xs.reduce((a, x) => a * (1 + x), 1) - 1;
  const rows = [0, 1, 5, 10].map((drop) => {
    const cut = new Set(order.slice(0, drop).map((o) => o[1]));
    const xs = r.map((x, i) => (cut.has(i) ? 0 : x)), s = sd(xs);
    return { drop, totalReturn: total(xs), sharpe: s > 0 ? (mean(xs) / s) * Math.sqrt(ppy) : null };
  });
  const m = mean(active), s = sd(active), n = active.length;
  const toErase = count(r);
  const even = toErase == null ? null : count(active.map((_, i) => Math.max(-0.99, m + s * normInv((i + 0.5) / n))));
  return { active: n, rows, toErase, even, concentrated: toErase != null && even != null && toErase < 0.6 * even };
}

/** Challenge rules from user input, clamped to sane ranges (fractions, not percent). */
export function sanitizeChallenge(c = {}) {
  const f = (v, lo, hi, d) => { const x = Number(v); return Number.isFinite(x) && x > lo && x <= hi ? x : d; };
  return { target: f(c?.target, 0, 1, 0.10), maxDaily: f(c?.maxDaily, 0, 1, 0.05), maxLoss: f(c?.maxLoss, 0, 1, 0.10), days: Math.round(f(c?.days, 0, 500, 30)),
    drawdown: c?.drawdown === 'trailing' ? 'trailing' : 'static', consistency: c?.consistency == null || c.consistency === '' ? null : f(c.consistency, 0, 1, null) };
}
const sharpe = (x, ppy) => { const s = sd(x); return s > 0 ? (mean(x) / s) * Math.sqrt(ppy) : 0; };

/**
 * Rows that are not in the file at all. A deleted losing period hides as much as a blank one, and needs no blank cell.
 * Weekly and monthly data have no holidays, so every absent week or month counts. Daily data has holidays, so only the
 * share of absent Monday-to-Friday days can tell; a week that runs Sunday to Thursday is left alone. A record that runs
 * seven days a week has no holidays either, so there every absent day counts.
 */
export function missingPeriods(dates, name) {
  const day = dates.map((d) => Date.parse(d) / 864e5);
  let missing = 0;
  if (name === 'daily') {
    if (everyDay(dates)) { missing = day.at(-1) - day[0] + 1 - day.length; return { missing, share: missing / (missing + day.length) }; }
    const weekday = (t) => (((t + 4) % 7) + 7) % 7; // 0 = Sunday
    if (day.filter((t) => weekday(t) === 0).length > 0.1 * day.length) return null;
    let expected = 0;
    for (let t = day[0]; t <= day.at(-1); t++) if (weekday(t) >= 1 && weekday(t) <= 5) expected++;
    missing = expected - day.filter((t) => weekday(t) >= 1 && weekday(t) <= 5).length;
    return { missing, share: missing / (expected || 1), unusual: unusualAbsences(day) / (expected || 1) };
  }
  const month = (d) => Number(d.slice(0, 4)) * 12 + Number(d.slice(5, 7));
  for (let i = 1; i < dates.length; i++) {
    const gap = day[i] - day[i - 1];
    if (name === 'weekly' && gap > 10) missing += Math.round(gap / 7) - 1;
    if (name === 'monthly' && gap > 45) missing += month(dates[i]) - month(dates[i - 1]) - 1;
  }
  return { missing, share: missing / (dates.length + missing || 1) };
}

/**
 * Absent weekdays that a holiday calendar does not explain. A closure of three or more weekdays in a row is a holiday
 * week. A single day or a pair is a yearly holiday when the same date (a day either side if it fell on a weekend) or the
 * same weekday of the month (second Monday, last Monday) is absent in at least 60% of the other years the record covers.
 * day: dates as whole days since 1970, oldest first.
 */
function unusualAbsences(day) {
  const first = day[0], last = day.at(-1), have = new Set(day), gone = new Set(), short = [];
  let run = [];
  const close = () => { if (run.length < 3) short.push(...run); run = []; };
  for (let t = first; t <= last; t++) {
    const w = (((t + 4) % 7) + 7) % 7;
    if (w === 0 || w === 6) continue;
    if (have.has(t)) close(); else { gone.add(t); run.push(t); }
  }
  close();
  const parts = (t) => { const d = new Date(t * 864e5); return { y: d.getUTCFullYear(), m: d.getUTCMonth(), d: d.getUTCDate(), w: d.getUTCDay() }; };
  const on = (y, m, d) => Date.UTC(y, m, d) / 864e5;
  const y0 = parts(first).y, y1 = parts(last).y;
  return short.filter((t) => {
    const { y, m, d, w } = parts(t), nth = Math.ceil(d / 7), isLast = parts(t + 7).m !== m;
    let seen = 0, hit = 0;
    for (let other = y0; other <= y1; other++) {
      const same = on(other, m, d);
      if (other === y || same < first - 1 || same > last + 1) continue;
      seen++;
      const sw = parts(same).w, start = on(other, m, 1), end = on(other, m + 1, 0);
      const nthDay = start + ((w - parts(start).w + 7) % 7) + (nth - 1) * 7, lastDay = end - ((parts(end).w - w + 7) % 7);
      if (gone.has(same) || (sw === 6 && gone.has(same - 1)) || (sw === 0 && gone.has(same + 1)) || gone.has(nthDay) || (isLast && gone.has(lastDay))) hit++;
    }
    return !(seen && hit >= 0.6 * seen);
  }).length;
}

/**
 * Do the losses stop short? Deleting a record's worst days leaves a hard floor: the worst loss left is barely worse than
 * an ordinary bad day, while the best gains still stretch out as usual. `down` and `up` are how far the worst and best
 * periods reach from the middle one, as a multiple of the 1-in-20 bad and good periods (about 1.9 each for normal
 * returns). A stop-loss that fills at one exact level repeats that figure many times and is not counted.
 */
export function lossFloor(r) {
  const s = r.filter((x) => x !== 0).sort((a, b) => a - b), n = s.length;
  if (n < 400) return false;
  const q = (p) => { const h = (n - 1) * p, i = Math.floor(h); return s[i] + (h - i) * ((s[i + 1] ?? s[i]) - s[i]); };
  const mid = q(0.5), bad = mid - q(0.05), good = q(0.95) - mid;
  if (!(bad > 0 && good > 0)) return false;
  if (s.filter((x) => x - s[0] < 1e-9).length >= Math.max(3, 0.01 * n)) return false;
  const down = (mid - s[0]) / bad, up = (s[n - 1] - mid) / good;
  return down < 1.5 && up > 1.15 * down;
}

/**
 * Days on which an account balance moved so far that money was probably paid in or taken out: more than 5%, and more than
 * 10 times a strong day (the 95th percentile of its moves). No three-year stretch of ten US funds and stocks, crashes
 * included, has such a day. Gives their places. Smaller payments can't be told from results.
 */
export function moneyMoves(r) {
  const a = r.filter((x) => x !== 0).map(Math.abs).sort((x, y) => x - y);
  if (a.length < 60) return [];
  const limit = Math.max(0.05, 10 * a[Math.floor(0.95 * (a.length - 1))]);
  return r.flatMap((x, i) => (Math.abs(x) > limit ? [i] : []));
}

/**
 * Data-quality and look-ahead flags that statistics alone would miss.
 * level 'critical' forces the "Data problem" verdict; 'warning' lowers the score.
 * opts.prices: optional aligned daily returns of the instrument traded (same dates), for the look-ahead check.
 * opts.benchmark: the benchmark's returns, checked for wrong units. opts.balances: the file held account balances,
 * where a missing row loses nothing because the change carries over to the next one. opts.rows: how many rows were combined
 * into these days, when the file had several a day; opts.blanks then counts rows, not days.
 */
export function dataFlags(dates, r, opts = {}) {
  const flags = [];
  const per = periodicity(dates);
  const ppy = per?.ppy ?? 252;
  const daily = per?.name === 'daily';
  // 0. Results from days that have not come. A week or month is often dated by its last day, so those may run a little ahead.
  if (opts.today && Date.parse(dates.at(-1)) - Date.parse(opts.today) > (daily ? 2 : 31) * 864e5) {
    const ahead = dates.filter((d) => d > opts.today).length;
    flags.push({ id: 'future', level: 'critical', text: `${ahead === dates.length ? 'All' : `${ahead} of`} ${dates.length} returns ${ahead === 1 ? 'is' : 'are'} dated after today, the last on ${dates.at(-1)}. Nobody has those results yet. Check the years, and whether day and month were swapped.` });
  }
  // 1. Impossible or extreme single-period returns.
  const extreme = r.filter((x) => Math.abs(x) > (daily ? 0.5 : 1)).length, top = r.reduce((k, x, i) => (Math.abs(x) > Math.abs(r[k]) ? i : k), 0);
  if (extreme) flags.push({ id: 'extreme', level: 'critical', text: `${extreme} return${extreme === 1 ? '' : 's'} of more than ${daily ? 50 : 100}% in a single period, the largest ${(r[top] * 100).toFixed(1)}% on ${dates[top]}. ${r[top] < -1 ? 'Nothing can lose more than 100%. ' : ''}Either the file has errors, or it is in percent where decimals are expected.` });
  // 1b. Money paid into or out of an account, which a balance shows as a gain or a loss.
  const moved = opts.balances ? moneyMoves(r) : [];
  if (moved.length) {
    const at = moved.reduce((a, i) => (Math.abs(r[i]) > Math.abs(r[a]) ? i : a)), one = moved.length === 1;
    flags.push({ id: 'money-moved', level: 'warning', text: `The balance ${r[at] > 0 ? 'rose' : 'fell'} ${(Math.abs(r[at]) * 100).toFixed(1)}% on ${dates[at]}${one ? '' : ` and moved as unusually on ${moved.length - 1} other date${moved.length === 2 ? '' : 's'}`}, more than 10 times a strong day. If money was paid in or taken out, it was counted as a gain or a loss.` });
  }
  // 2. Suspiciously high Sharpe for the frequency: usually look-ahead, stale prices or a bug.
  const s = sharpe(r, ppy);
  if (s > 4) flags.push({ id: 'sharpe-too-high', level: 'critical', text: `A Sharpe of ${s.toFixed(1)} (return for the risk taken) is far above what real strategies achieve. Look for prices used before they were known, failed companies left out, or a bug in the backtest.` });
  else if (s > 2.5) flags.push({ id: 'sharpe-high', level: 'warning', text: `A Sharpe of ${s.toFixed(1)} (return for the risk taken) is unusually high. Before trusting it, make sure no price was used before it was known.` });
  // 3. Too-good hit rate: almost never losing is a classic sign of peeking at the answer.
  // A month adds up many days, so a good record honestly wins far more months than days: a yearly Sharpe of 2 wins about
  // 55% of days but 72% of months, and over 80% happens. For monthly records the share also has to be higher than its
  // own average and swings explain (peeking turns losses into gains, which lifts the share above that), or above 90%.
  const active = r.filter((x) => x !== 0);
  if (active.length >= 50) {
    const win = active.filter((x) => x > 0).length / active.length, unit = { daily: 'days', weekly: 'weeks', monthly: 'months' }[per?.name] ?? 'periods';
    // 3b. "Picking up pennies": many small wins, rare large losses (martingale, grid, averaging down, short options).
    // A high win rate with strongly negative skew is a tail-risk profile, not look-ahead: say that instead.
    const g = active.filter((x) => x > 0), l = active.filter((x) => x < 0);
    const am = mean(active), asd = sd(active);
    const skew = asd > 0 ? active.reduce((a, x) => a + ((x - am) / asd) ** 3, 0) / active.length : 0;
    const ratio = g.length && l.length ? -mean(l) / mean(g) : 0, worst = l.length ? -Math.min(...l) : 0;
    const explained = (by) => per?.name === 'monthly' && win <= 0.9 && asd > 0 && win - normCdf(am / asd) <= by;
    if (win > 0.6 && skew < -1 && ratio > 2.5) {
      flags.push({ id: 'pennies', level: 'warning', text: `${Math.round(win * 100)}% of periods are gains, but the average loss is ${ratio.toFixed(1)} times the average gain. Small steady wins until one large loss is the pattern of martingale, grid and option-selling systems. The worst single period lost ${(worst * 100).toFixed(1)}%. The Sharpe hides this risk, so plan for the worst loss, not the usual swings.` });
    } else if (win > 0.8 && !explained(0.05)) flags.push({ id: 'win-rate', level: 'critical', text: `${Math.round(win * 100)}% of the ${unit} that moved are gains. ${per?.name === 'monthly' ? 'That is more than its average and its swings explain.' : 'Real strategies rarely pass 65%.'} It probably uses prices before they were known, or the prices are wrong.` });
    else if (win > 0.68 && !explained(0.04)) flags.push({ id: 'win-rate-high', level: 'warning', text: `${Math.round(win * 100)}% of the ${unit} that moved are gains, which is unusually high.` });
  }
  // 4. Smoothed returns: strong positive autocorrelation suggests stale marks or smoothing, which flatters Sharpe.
  if (r.length >= 60) {
    const m = mean(r); let num = 0, den = 0;
    for (let i = 1; i < r.length; i++) num += (r[i] - m) * (r[i - 1] - m);
    for (const x of r) den += (x - m) ** 2;
    const ac = den > 0 ? num / den : 0;
    if (ac > 0.4) flags.push({ id: 'autocorr', level: 'warning', text: `Each return is unusually like the one before it (${ac.toFixed(2)}, where 0 is normal and 1 is identical). That usually means old or smoothed prices, so the Sharpe is probably too high.` });
  }
  // 4b. Drawdown too shallow for its own returns: shuffle the same returns 200 times (seeded) and compare the worst
  // drawdown. Real paths land in the middle of that range; a path calmer than 99% of its own shuffles suggests
  // smoothed marks, hidden losses or a path that was picked after the fact (cf. Magdon-Ismail et al. 2004).
  if (r.length >= 250) {
    const dd = (x) => { let eq = 1, pk = 1, m = 0; for (const v of x) { eq *= 1 + v; if (eq > pk) pk = eq; m = Math.max(m, 1 - eq / pk); } return m; };
    const obs = dd(r);
    let a = 2463534242 >>> 0; const rand = () => { a ^= a << 13; a >>>= 0; a ^= a >> 17; a ^= a << 5; a >>>= 0; return a / 4294967296; };
    const x = r.slice(); let below = 0; const B = 200;
    for (let b = 0; b < B; b++) {
      for (let i = x.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); const tmp = x[i]; x[i] = x[j]; x[j] = tmp; }
      if (dd(x) <= obs) below++;
    }
    if (obs > 0 && below / B < 0.01) flags.push({ id: 'drawdown-shallow', level: 'warning', text: `The biggest fall (${(obs * 100).toFixed(1)}%) is smaller than in 99% of random reorderings of the same returns. Real results are rarely this smooth. Check for smoothed prices, hidden losses, or a result picked afterwards.` });
  }
  // 5. Calendar gaps: missing stretches of data hide drawdowns.
  if (daily) {
    let gaps = 0;
    for (let i = 1; i < dates.length; i++) if ((Date.parse(dates[i]) - Date.parse(dates[i - 1])) / 864e5 > 10) gaps++;
    const where = longestGap(dates);
    if (gaps) flags.push({ id: 'gaps', level: 'warning', text: `${gaps === 1 ? `Nothing between ${where}, a gap of more than 10 days.` : `${gaps} gaps of more than 10 days, the longest between ${where}.`} Missing periods can hide losses.` });
  }
  // 5b. Whole rows that are absent. The blank dates counted below are already known, so they are not counted twice.
  const absent = per && !opts.balances ? missingPeriods(dates, per.name) : null;
  const lost = absent ? absent.missing - (opts.rows ? 0 : opts.blanks || 0) : 0;
  if (lost > 0) {
    const share = lost / (dates.length + lost), seven = ppy === 365, unit = daily ? 'day' : per.name.replace('ly', '');
    if (daily && !seven && share > 0.1) flags.push({ id: 'missing-rows', level: 'critical', text: `${lost} weekdays have no row, far more than market holidays explain; missing days can hide losses. Include every trading day, with 0 for a day with no change.` });
    // Between 3% and 5% it could still be honest (a stop-loss, on a market whose holidays move), so that only warns.
    else if (daily && absent.unusual > 0.03 && lossFloor(r)) {
      const sure = absent.unusual > 0.05;
      flags.push({ id: 'missing-rows', level: sure ? 'critical' : 'warning', text: `${lost} weekdays have no row, many of them not yearly holidays, and the worst losses stop short${sure ? ' in a way real results rarely do. Losing days may have been removed.' : '. A stop-loss and moving holidays can explain that; so can losing days left out.'} Include every trading day, with 0 for a day with no change.` });
    }
    else if (!daily || seven) flags.push({ id: 'missing-rows', level: share > 0.01 ? 'critical' : 'warning', text: `${lost} ${unit}${lost === 1 ? ' has' : 's have'} no row and ${lost === 1 ? 'was' : 'were'} never counted; missing periods can hide losses. Include every ${unit}${seven ? ', weekends too' : ''}, with 0 when nothing changed.${daily || opts.blanks ? '' : ` The longest gap is between ${longestGap(dates)}.`}` });
  }
  // 5c. A benchmark in the wrong units makes any strategy look far behind it.
  const limit = daily ? 0.5 : 1, wild = (opts.benchmark || []).filter((x) => Math.abs(x) > limit).length;
  if (wild) flags.push({ id: 'benchmark-units', level: 'critical', text: `The benchmark moved more than ${limit * 100}% in ${wild} single period${wild === 1 ? '' : 's'}. Either it has errors, or it is in percent where decimals are expected.` });
  // 6. Dates with no figure: nobody can tell a flat day from a bad one left out, so more than a few make the file unusable.
  if (opts.blanks > 0) {
    const n = opts.blanks, many = n > 0.01 * ((opts.rows || r.length) + n), one = n === 1;
    flags.push({ id: 'blanks', level: many ? 'critical' : 'warning', text: `${n} ${opts.rows ? 'row' : 'date'}${one ? ' has' : 's have'} no figure for the strategy or its benchmark and ${one ? 'was' : 'were'} left out; missing periods can hide losses. Write 0 for a day with no change, and fill in the rest.` });
  }
  // 7. Look-ahead against the traded instrument's own prices: a daily strategy's sign should not match the same
  //    day's price move far more often than chance allows.
  if (opts.prices && opts.prices.length === r.length) {
    let agree = 0, n = 0;
    for (let i = 0; i < r.length; i++) {
      const a = r[i], b = opts.prices[i];
      if (a === 0 || b === 0 || !Number.isFinite(b)) continue;
      n++; if (Math.sign(a) === Math.sign(b)) agree++;
    }
    if (n >= 50) {
      const share = agree / n;
      // For a long-or-flat strategy, agreement is 100% by construction; the check only applies if it also shorts.
      const shorts = r.some((x, i) => x !== 0 && opts.prices[i] !== 0 && Math.sign(x) !== Math.sign(opts.prices[i]));
      if (shorts && share > 0.75) flags.push({ id: 'same-day', level: 'critical', text: `The strategy is on the right side of the same day's move ${Math.round(share * 100)}% of the time, short trades included. It appears to know each day's move in advance.` });
    }
  }
  return flags;
}

/**
 * Sharpe after extra trading costs, when turnover is known.
 * turnoverPerYear: account traded per year (e.g. 5 = five times the account). bps: cost per side.
 */
export function costSensitivity(r, ppy, turnoverPerYear, bpsList = [0, 5, 10, 20]) {
  if (turnoverPerYear == null || !(turnoverPerYear >= 0)) return null; // unknown is not zero (null >= 0 is true)
  return bpsList.map((bps) => {
    const drag = (turnoverPerYear * bps) / 1e4 / ppy;
    const adj = r.map((x) => x - drag);
    return { bps, sharpe: sharpe(adj, ppy), annualReturn: mean(adj) * ppy };
  });
}

/**
 * How much trading cost could the return take before it is gone? Works without knowing the turnover: for a few trading
 * speeds (bought plus sold per year, ÷ account) it gives the cost per side, in bps, that would erase the average yearly return.
 * With the turnover given, `bps` is the figure for this strategy. null when there is no return to erase.
 */
export function costRoom(r, ppy, turnoverPerYear = null, speeds = [2, 12, 52, 252]) {
  const annual = mean(r) * ppy;
  if (!(annual > 0)) return null;
  const at = (turnover) => (annual / turnover) * 1e4;
  return { annualReturn: annual, bps: turnoverPerYear > 0 ? at(turnoverPerYear) : null, speeds: speeds.map((turnover) => ({ turnover, bps: at(turnover) })) };
}

/**
 * Skill score 0–100 (documented formula, also in docs/VERIFY_METHOD.md):
 *   40 × Deflated Sharpe (0–1)
 * + 20 × clip(out-of-sample Sharpe ÷ 1.0, 0, 1)
 * + 15 × share of complete calendar years beating the benchmark (7.5 if fewer than 3 complete years)
 * + 15 × (1 − PBO) (7.5 when no variants were supplied)
 * + 10 × clip(years of data ÷ minimum backtest length, 0, 1)
 * − 15 per critical data flag − 5 per warning, then clipped to 0–100; any critical flag also caps the score at 25,
 *   because statistics computed on broken data mean nothing.
 */
export function skillScore({ dsr, oosSharpe, robustShare, pboValue, haveYears, minYears, flags }) {
  const parts = {
    dsr: 40 * clip(Number.isFinite(dsr) ? dsr : 0, 0, 1),
    oosSharpe: 20 * clip((oosSharpe || 0) / 1, 0, 1),
    years: robustShare == null ? 7.5 : 15 * robustShare,
    pbo: pboValue == null ? 7.5 : 15 * (1 - pboValue),
    length: 10 * (Number.isFinite(minYears) && minYears > 0 ? clip(haveYears / minYears, 0, 1) : (minYears === 0 ? 1 : 0)),
  };
  const penalty = flags.reduce((s, f) => s + (f.level === 'critical' ? 15 : 5), 0);
  const raw = Object.values(parts).reduce((a, b) => a + b, 0) - penalty;
  const cap = flags.some((f) => f.level === 'critical') ? 25 : 100;
  return { score: Math.round(clip(raw, 0, cap)), parts, penalty };
}

/**
 * Why the verdict is what it is, in words a reader without statistics can follow; the statistics themselves are in the
 * report's tables. A figure that misses a limit is rounded down, so that it never reads as having met it. The Python
 * client says exactly the same (why_text).
 */
export function whyText({ key, critical = [], benchmark, declared, trials, dsr, pbo: overfit = null, decay, isSharpe, oosSharpe, score, years, excess, ci, share }) {
  const p1 = (x) => `${(x * 100).toFixed(1)}%`, near = (x) => `${Math.round(x * 100)}%`, down = (x) => `${Math.floor(x * 100)}%`;
  const tried = `${trials} version${trials === 1 ? '' : 's'} tried`, out = [];
  if (key === 'data') return critical.map((f) => f.text);
  if (key === 'overfit') {
    if (overfit > 0.5) out.push(`When the best version is picked on part of the data, it lands in the bottom half on the rest ${near(overfit)} of the time.`);
    if (trials >= 10 && dsr < 0.5 && oosSharpe > 0) out.push(`With ${tried}, luck alone could produce a result this good. It scores ${down(dsr)} on the luck check and needs 95%.`);
    if (decay && years >= 1) out.push(`Its Sharpe (return for the risk taken) fell from ${isSharpe.toFixed(2)} before tuning stopped to ${oosSharpe.toFixed(2)} after. That is typical of a rule fitted to the past.`);
    if (decay && trials >= 10 && dsr < 0.5 && !(oosSharpe > 0)) out.push(`With ${tried}, the best of them can look this good before tuning stops by luck alone.`);
    else if (decay && years >= 1 && out.length === 1) out.push(DECAY_ALONE);
    return out;
  }
  if (years < 1) { const m = Math.floor(years * 12); return [`${m ? `Only ${m} month${m === 1 ? '' : 's'}` : 'Less than a month'} of results after tuning stopped. It needs at least 12 months.`, ...(decay ? [`Its Sharpe (return for the risk taken) fell from ${isSharpe.toFixed(2)} before tuning stopped to ${oosSharpe.toFixed(2)} after. It could be a rule fitted to the past or a bad spell: this is too short to tell.`] : [])]; }
  if (benchmark && Math.max(Math.abs(ci.lo), Math.abs(ci.hi)) < 1e-9) return ['Its returns are the same as the benchmark’s, so there is no lead to judge.'];
  if (excess < (benchmark ? -0.0005 : 0)) return [benchmark ? `After tuning stopped, it made ${p1(-excess)} a year less than the benchmark.` : `After tuning stopped, it lost ${p1(-excess)} a year.`];
  if (key === 'under') return ['After tuning stopped, it fell further than the benchmark and made less for the risk taken.'];
  const what = benchmark ? 'lead over the benchmark' : 'return', range = `${p1(ci.lo)} to ${p1(ci.hi)}`;
  if (!(ci.lo > 0)) return [`The likely range for its ${what} is ${range} a year. That includes zero, so there may be no edge at all.`];
  out.push(`The likely range for its ${what} is ${range} a year, all of it above zero.`);
  out.push(dsr >= 0.95 ? `It passes the luck check, counting ${tried}.` : `It scores ${down(dsr)} on the luck check, counting ${tried}. It needs 95%.`);
  const did = benchmark ? 'beat the benchmark' : 'made money';
  out.push(share == null ? 'It has fewer than 3 full calendar years, so it cannot be checked year by year.' : share >= 0.7 ? `It ${did} in ${near(share)} of full calendar years.` : `It ${did} in only ${down(share)} of full calendar years. It needs 70%.`);
  if (key === 'promising') {
    if (overfit >= 0.3) out.push(`When the best version is picked on part of the data, it lands in the bottom half on the rest ${near(overfit)} of the time. “Verified” needs under 30%.`);
    if (dsr >= 0.95 && share >= 0.7 && score < 70) out.push(`Its skill score is ${score}. “Verified” needs 70.`);
    if (dsr >= 0.95 && share >= 0.7 && !declared) out.push('You have not said when you stopped tuning, so the newest results may not be truly unseen. “Verified” needs that date.');
  }
  return out;
}

/**
 * How much of a lead over the benchmark is only size? A strategy that holds twice the market beats it in good years without
 * any skill. { beta, alpha (a year, after allowing for beta), clear (alpha is above zero with 95% confidence, one side),
 * copy (it moves with the benchmark and adds nothing), exact (to the rounding of the file) }, or null when the benchmark never moves.
 */
export function marketSize(r, b, ppy) {
  const n = r.length, mr = mean(r), mb = mean(b); let sxx = 0, sxy = 0, syy = 0;
  for (let i = 0; i < n; i++) { const x = b[i] - mb, y = r[i] - mr; sxx += x * x; sxy += x * y; syy += y * y; }
  if (n < 3 || !(sxx > 0) || !(syy > 0)) return null;
  const beta = sxy / sxx, alpha = mr - beta * mb, se = Math.sqrt((Math.max(0, syy - beta * sxy) / (n - 2)) * (1 / n + (mb * mb) / sxx));
  const clear = alpha * ppy > 0.002 && alpha > 1.645 * se, corr = sxy / Math.sqrt(sxx * syy); // under 0.2% a year is rounding, or less than it costs to trade
  return { beta, alpha: alpha * ppy, clear, copy: !clear && beta > 0 && corr > 0.995, exact: corr > 0.9999 };
}
const times = (beta) => String(Number(beta.toFixed(2)));
/** Why a lead that is only size does not count, in words (size_text in the Python client). */
export function sizeText({ beta, alpha, copy, exact }) {
  if (copy) return Math.abs(beta - 1) < 0.005 ? `Its returns are ${exact ? '' : 'nearly '}the same as the benchmark’s, so there is no lead to judge.` : `It moves ${exact ? '' : 'almost '}exactly with the benchmark, ${times(beta)} times as much. That is ${beta > 1 ? 'more' : 'less'} money in the market, not skill.`;
  return `It moves ${times(beta)} times as much as the benchmark, which alone gives a lead in good years. ${alpha > 0.0005 ? `Allowing for that, its lead is ${(alpha * 100).toFixed(1)}% a year, too little to tell from luck.` : 'Allowing for that, it has no lead.'}`;
}

/** How long to wait, while waiting is something a person can do. After two years of it, other data is the quicker test. */
function waitFor(months) {
  if (months <= 24) return `Leave the rules as they are for about ${months} more month${months === 1 ? '' : 's'}. If the lead lasts, it will probably be statistically clear by then.`;
  const years = Math.round(months / 12);
  return `Test it, unchanged, on other markets. Waiting would take ${years > 30 ? 'more than 30' : `about ${years}`} years to settle it.`;
}
/** A strategy behind its benchmark may still have been meant to lower risk. Both records are here, so the answer is given, not asked for. */
function fallsText(mine, theirs) {
  const [a, b] = [mine, theirs].map((x) => `${(x * 100).toFixed(1)}%`), both = `its worst fall after tuning stopped was ${a}, against ${b} for the benchmark.`;
  return mine < theirs && a !== b ? `If it is meant to lower risk, it did: ${both}` : `It did not lower risk either: ${both}`;
}
/** Where the longest stretch without a row is, so that nobody has to search the file for it: "2021-12-31 and 2023-01-02". */
function longestGap(dates) {
  let at = 1, most = 0;
  for (let i = 1; i < dates.length; i++) { const d = Date.parse(dates[i]) - Date.parse(dates[i - 1]); if (d > most) { most = d; at = i; } }
  return `${dates[at - 1]} and ${dates[at]}`;
}
/**
 * What to do next, the step that matters most first: [{ id, text }]. The verdict decides where the list starts. Filling in
 * a form field does not rescue a result that looks lucky, so that is never offered as the first step for one.
 */
export function nextSteps({ key, flags = [], sufficiency: su = {}, declared, holdoutStart, trials = 1, live, benchmark, turnover, assumedAccount, perTrade, years = 1, lost, size }) {
  const out = [], add = (id, text) => out.push({ id, text }), bad = flags.filter((f) => f.level === 'critical').map((f) => f.id);
  if (key === 'data') {
    if (bad.includes('future')) add('dates', 'Correct the dates that have not come yet, then check it again.');
    if (bad.includes('blanks')) add('fill', 'Fill in the missing dates, then check it again. Write 0 only for days when nothing changed.');
    if (bad.includes('missing-rows')) add('rows', 'Export every period, the flat and losing ones too, then check it again.');
    if (bad.includes('extreme') || bad.includes('benchmark-units')) add('units', 'Check the units: 0.01, 1% and 1 are easy to mix up. Export the returns again if they are wrong.');
    if (bad.some((id) => ['sharpe-too-high', 'win-rate', 'same-day'].includes(id))) add('lookahead', 'Look for tomorrow\'s prices in today\'s decision. Make each trade wait until the bar after its signal, then run the backtest again.');
    if (!out.length) add('data', 'Fix the problem named above, then check it again.');
    add('ignore', 'Ignore the score until then. It describes the error, not the strategy.');
  } else if (key === 'overfit') {
    add('stop', 'Stop adjusting it on these dates. Each new version is one more try, and one more chance to be lucky.');
    add('unseen', 'Test it, unchanged, on data it has never seen: other markets, or earlier years.');
    add('simpler', 'If it fails there too, let it go. Start again with a simpler idea, and count every version from the first.');
  } else if ((key === 'under' && !benchmark) || (key === 'unproven' && lost)) {
    add('when', 'Find out when it started losing. One bad spell and a slow loss the whole time have different causes.');
  } else if (key === 'under') {
    add('compare', 'Compare it with simply holding the benchmark, which did better after tuning stopped.');
  } else if (key === 'unproven' && size?.copy) {
    const same = Math.abs(size.beta - 1) < 0.005;
    add('copy', same && size.exact ? 'Check the file. The strategy and the benchmark hold the same figures, so one of them may have been pasted twice.' : `Compare it with holding ${same ? '' : `${times(size.beta)} times `}the benchmark, which gives ${size.exact ? '' : 'nearly '}the same result without a strategy.`);
  } else if (key === 'unproven' && size) {
    add('size', `Compare it with ${times(size.beta)} times the benchmark, so that both take the same market risk.`);
  } else if (key === 'unproven' && years >= 1 && !(su.moreMonthsNeeded > 0)) {
    add('wait', 'Leave the rules as they are and collect more results. Changing them starts the count again.');
  }
  if (flags.some((f) => f.id === 'money-moved')) out.unshift({ id: 'money', text: 'Check whether money was paid in or taken out on the dates named above. If so, export returns instead of the balance, and check those.' });
  if (key !== 'data' && flags.some((f) => f.id === 'pennies')) out.unshift({ id: 'tail', text: 'Find out what one bad run costs. Many small gains can hide a rare loss that takes them all back, so test it through a crash.' });
  const open = key !== 'data' && key !== 'overfit';
  // Under a year after tuning stopped there is no verdict yet, and its size so far says little about how long proof would take.
  const toYear = 12 - Math.floor(years * 12);
  if (open && !size && !lost && years < 1) add('months', `Leave the rules as they are for about ${toYear} more month${toYear === 1 ? '' : 's'}. A verdict needs a full year of results after tuning stopped.`);
  else if (open && years >= 1 && !size && su.moreMonthsNeeded > 0) add('months', waitFor(su.moreMonthsNeeded));
  if (open && !size?.copy && !su.enough && Number.isFinite(su.minBacktestYears)) add('years', `Add earlier years if you have them. This Sharpe and number of tries need at least ${su.minBacktestYears.toFixed(1)} years; this has ${su.haveYears.toFixed(1)}.`);
  if (assumedAccount) add('account', `Enter the real account size. A starting balance of ${assumedAccount.toLocaleString('en-US')} was assumed, and every return, fall and challenge result depends on it.`);
  if (key === 'data') return out; // more details about a broken file would not change its verdict
  if (!declared) add('holdout', `Enter the date you stopped tuning. Without it, the last 30% (from ${holdoutStart}) was treated as unseen, which may not be true.`);
  if (trials <= 1) add('trials', 'Count every version you tried, dropped ones too. One is rarely true.');
  if (!benchmark) add('benchmark', 'Add a benchmark column, such as SPY\'s returns, so it is compared with something fair.');
  if (turnover == null && !perTrade) add('turnover', 'Enter the turnover per year, to see what trading costs would take.');
  if (open && key !== 'under' && !live && !lost && !size?.copy) add('track', 'Track it forward from today. Results that did not exist when you built it are the strongest evidence.');
  return out;
}

/**
 * Verify one strategy.
 * input: { csv } or { dates, returns, benchmark?, variants?: [{name, returns}] }
 * meta: { name, trials, holdoutStart, turnoverPerYear, live (bool: real or forward-tracked), symbol, prices,
 *         accountSize (trade logs only: starting balance used to turn profits into returns; default 100,000),
 *         undated (bool: the dates are stand-ins, so they are not compared with today) }
 */
export function verify(input, meta = {}) { return judge(input, meta); }

const readCsv = (csv, { accountSize }) => { const acct = Number(accountSize); return parseReturnsCsv(csv, { accountSize: Number.isFinite(acct) && acct > 0 && acct < 1e12 ? acct : undefined }); };

/**
 * A file's report together with what was read from it, so that a page need not read a long file again: `end` is its last date,
 * and `series` its dates, returns and benchmark. A date that tuning stopped on after `end` is set aside. Unreadable: no `end` or `series`.
 */
export function checkFile(input, meta = {}) {
  let read = null; try { read = readCsv(input.csv, meta); } catch { /* the report says why */ }
  const end = read?.dates.at(-1);
  const report = judge(input, end && meta.holdoutStart > end ? { ...meta, holdoutStart: undefined } : meta, read);
  return { report, end, series: read && { dates: read.dates, returns: read.strategy.r, bench: read.benchmark?.r } };
}

function judge(input, meta, read = null) {
  let parsed;
  if (read) parsed = read;
  else if (input.csv != null) {
    try { parsed = readCsv(input.csv, meta); } catch (e) { return failure([e.message || 'Could not read the CSV.'], meta); }
  } else {
    const dates = (input.dates || []).map(String);
    const num = (x) => (x == null || x === '' ? NaN : Number(x)); // no figure is not a 0% day
    const r = (input.returns || []).map(num);
    if (!dates.length || dates.length !== r.length) return failure(['dates and returns must be arrays of the same, non-zero length.'], meta);
    // Lists have no dates of their own, so one value too many or too few would set every figure beside the wrong day.
    const lists = [...(input.benchmark == null ? [] : [['The benchmark', input.benchmark]]), ...(input.variants || []).map((v, i) => [`Version “${v?.name || `variant ${i + 1}`}”`, v?.returns])];
    for (const [what, list] of lists) {
      if (!Array.isArray(list)) return failure([`${what} needs a list of returns, one for each date.`], meta);
      if (list.length !== dates.length) return failure([`${what} has ${list.length} returns for ${dates.length} dates. Send one for each date, in the same order.`], meta);
    }
    const odd = (input.variants || []).find((v) => v.returns.some((x) => Number.isNaN(Number(x))));
    if (odd) return failure([`Version “${odd.name || `variant ${input.variants.indexOf(odd) + 1}`}” has a return that is not a number.`], meta);
    parsed = {
      dates,
      strategy: { name: meta.name || 'strategy', r, kind: 'returns' },
      benchmark: input.benchmark ? { name: 'benchmark', r: input.benchmark.map(num) } : null,
      variants: (input.variants || []).map((v, i) => ({ name: v.name || `variant ${i + 1}`, r: v.returns.map(Number) })),
      factors: [],
    };
  }
  const { dates } = parsed;
  const r = parsed.strategy.r;
  const rep = evidenceReport(parsed, { trials: meta.trials, holdoutStart: meta.holdoutStart, seed: 11 });
  const cleanMeta = { name: meta.name || parsed.strategy.name, trials: rep.ok ? rep.meta.trials : Math.max(1, Number(meta.trials) || 1), holdoutStart: meta.holdoutStart || null, turnoverPerYear: meta.turnoverPerYear ?? null, live: !!meta.live, symbol: meta.symbol || null };
  const id = reportId(dates, r, cleanMeta, { benchmark: parsed.benchmark?.r, variants: parsed.variants?.map((v) => v.r) });
  if (!rep.ok) return { ...failure(rep.errors, meta), id };

  const flags = dataFlags(dates, r, { prices: meta.prices, blanks: parsed.blanks, rows: parsed.intraday, balances: parsed.strategy.kind === 'equity', benchmark: parsed.benchmark?.r, today: meta.undated ? null : new Date().toISOString().slice(0, 10) });
  const ppy = rep.meta.periodsPerYear;
  // PBO when variant columns exist: the strategy plus its variants as the candidate set.
  let pboRes = null;
  if (parsed.variants?.length) {
    const cols = [r, ...parsed.variants.map((v) => v.r)];
    const M = r.map((_, t) => cols.map((c) => c[t]));
    pboRes = pbo(M, { S: r.length >= 16 * 20 ? 16 : 8 });
  }
  const isRet = r.slice(0, r.length - rep.meta.oosReturns);
  const isSharpe = isRet.length > 20 ? sharpe(isRet, ppy) : null;
  const oosSharpe = rep.oos.sharpe;
  const score = skillScore({
    dsr: rep.stats.dsr, oosSharpe, robustShare: rep.robustShare, pboValue: pboRes?.pbo ?? null,
    haveYears: rep.sufficiency.haveYears, minYears: rep.sufficiency.minBacktestYears, flags,
  });

  // Verdict: data problems first, then overfitting signs, then the evidence ladder.
  const pboValue = pboRes?.pbo ?? null, trials = cleanMeta.trials, dsr = rep.stats.dsr, declared = rep.meta.holdoutDeclared;
  const critical = flags.filter((f) => f.level === 'critical');
  const decay = isSharpe != null && isSharpe > 1 && oosSharpe < 0.3 * isSharpe;
  // Over days or months a steady edge falls this far by chance up to 4 times in 10, so on its own it needs a year, as praise does.
  const faded = decay && rep.meta.oosReturns / ppy >= 1;
  const cut = r.length - rep.meta.oosReturns, market = parsed.benchmark ? marketSize(r.slice(cut), parsed.benchmark.r.slice(cut), ppy) : null;
  // Many tries explain a good result, not a loss: a record that lost money after tuning was never a lucky pick.
  const weak = trials >= 10 && dsr < 0.5;
  const rung = critical.length ? 'data'
    : pboValue > 0.5 || (weak && oosSharpe > 0) || faded ? 'overfit'
    : rep.evidence.key === 'under' ? 'under'
    : rep.evidence.key === 'robust' && dsr >= 0.95 && !(pboValue >= 0.3) && score.score >= 70 ? 'verified'
    : !weak && (rep.evidence.key === 'robust' || rep.evidence.key === 'promising') ? 'promising' : 'unproven';
  // A lead that comes from holding more of the market is not praised, however long it lasted.
  const size = market && (market.copy || (market.beta > 1.05 && !market.clear && (rung === 'verified' || rung === 'promising'))) ? market : null;
  const level = rung === 'under' && size?.copy && rep.stats.excessAnnual >= -0.0005; // more of the benchmark falls further, and that is all
  const key = size && (level || rung === 'verified' || rung === 'promising') ? 'unproven' : rung;
  const reasons = whyText({ key, critical, benchmark: !!parsed.benchmark, declared, trials, dsr, pbo: pboValue, decay, isSharpe, oosSharpe, score: score.score,
    years: rep.meta.oosReturns / ppy, excess: rep.stats.excessAnnual, ci: rep.stats.excessCI, share: rep.robustShare });

  if (key === 'under' && parsed.benchmark) reasons.push(fallsText(rep.oos.maxDD, rep.oos.benchMaxDD));
  if (size && key === 'unproven') reasons.splice(0, reasons.length, sizeText(size)); else if (size && key !== 'data') reasons.push(sizeText(size));

  // Too short to judge is one thing; a record that lost money has nothing yet to prove, and the report says that first.
  const total = parsed.benchmark ? 0 : r.reduce((g, x) => g * (1 + x), 1) - 1, lost = key === 'unproven' && total <= -0.0005;
  if (lost) reasons.unshift(`It lost ${(-total * 100).toFixed(1)}% over the whole record, so there is no edge here to prove.`);

  const steps = nextSteps({ key, lost, size, flags, sufficiency: rep.sufficiency, declared: rep.meta.holdoutDeclared, holdoutStart: rep.meta.holdoutStart, trials: cleanMeta.trials, live: cleanMeta.live, years: rep.meta.oosReturns / ppy,
    benchmark: !!parsed.benchmark, turnover: cleanMeta.turnoverPerYear, assumedAccount: parsed.fromTrades?.assumedAccount ? parsed.fromTrades.accountSize : null,
    perTrade: !meta.batch && parsed.trades?.length >= 10 }); // a trade log gets its cost room per trade instead

  const verdict = { key, ...VERDICTS[key], ...(key === 'under' && !parsed.benchmark ? { blurb: 'After tuning stopped, it lost money.' } : size && key === 'unproven' ? { blurb: size.copy ? `It moves ${size.exact ? '' : 'almost '}exactly with the benchmark, so there is no skill here to judge.` : 'Its lead comes from taking more market risk. That is not proof of skill.' } : lost ? { blurb: 'It lost money overall. There is no edge here to prove yet.' } : key === 'overfit' ? { blurb: overfitBlurb(trials, pboValue > 0.5 || (trials >= 10 && dsr < 0.5)) } : {}) };
  if (size && key === 'unproven') { if (score.score >= HIGH) verdict.blurb += ' That outweighs the score.'; } else if (!lost) verdict.blurb = overScore(key, score.score, verdict.blurb);

  return {
    ok: true, id, engine: ENGINE_VERSION, fromTrades: parsed.fromTrades || null, column: parsed.strategy.name, ignored: parsed.ignored || [], market: parsed.market || null, running: !!parsed.strategy.running, factors: !!parsed.strategy.factors, unit: parsed.strategy.unit || null, intraday: parsed.intraday ?? null,
    verdict, reasons, steps, improve: steps.map((x) => x.text), flags,
    score,
    meta: { ...cleanMeta, from: rep.meta.from, to: rep.meta.to, frequency: rep.meta.frequency, returns: rep.meta.returns, holdoutStart: rep.meta.holdoutStart, holdoutDeclared: rep.meta.holdoutDeclared, benchmark: rep.meta.benchmark },
    stats: {
      inSampleSharpe: isSharpe, oosSharpe, oosAnnualReturn: annualised(r.slice(r.length - rep.meta.oosReturns), ppy), oosMaxDrawdown: rep.oos.maxDD, fullMaxDrawdown: rep.full.maxDD, benchMaxDrawdown: parsed.benchmark ? rep.full.benchMaxDD : null,
      excessAnnual: rep.stats.excessAnnual, excessCI: rep.stats.excessCI, psr: rep.stats.psr, dsr: rep.stats.dsr, trials: rep.stats.trials,
      pbo: pboRes ? pboRes.pbo : null, robustShare: rep.robustShare,
      minBacktestYears: rep.sufficiency.minBacktestYears, haveYears: rep.sufficiency.haveYears,
      minTrackYears: rep.sufficiency.minTrackYears,
      // Prop-firm challenge: daily data only. Rules can be set with meta.challenge { target, maxDaily, maxLoss, days }.
      conditions: marketConditions(dates, r, parsed.benchmark?.r ?? null, ppy),
      concentration: concentration(r, ppy),
      trades: meta.batch || !parsed.trades ? null : tradeStats(parsed.trades, parsed.fromTrades.accountSize, ppy),
      costRoom: costRoom(r, ppy, cleanMeta.turnoverPerYear),
      tries: meta.batch ? null : triesRoom(r.slice(r.length - rep.meta.oosReturns)), // the unseen part, like dsr
      drawdowns: meta.batch ? null : drawdownRange(r),
      challenge: rep.meta.frequency === 'daily' ? challengeSim(r, sanitizeChallenge(meta.challenge)) : null,
      challengeSizes: rep.meta.frequency === 'daily' && !meta.batch ? challengeSizes(r, sanitizeChallenge(meta.challenge)) : null,
      reportedSharpe: sharpe(r, ppy), haircut: haircutSharpe(sharpe(r, ppy), r.length / ppy, cleanMeta.trials),
      realityCheckP: rep.realityCheck?.p ?? null,
      spaP: rep.realityCheck?.spa?.p ?? null,
      ...descriptive(r, ppy),
    },
    costs: costSensitivity(r, ppy, cleanMeta.turnoverPerYear),
    evidence: rep,
    disclaimer: 'Compass checked the returns it was given. It did not see the code and cannot confirm the returns came from real trading unless forward-tracked. Past results do not predict future results. Research and paper trading only; not investment advice.',
  };
}

function failure(errors, meta) {
  return { ok: false, verdict: { key: 'data', ...VERDICTS.data }, reasons: errors, errors, flags: [], score: { score: 0, parts: {}, penalty: 0 }, meta: { name: meta.name || 'strategy' } };
}

/** Does a report pass a firm's thresholds? Returns { pass, failed: [reasons] }. */
export function screen(report, t = DEFAULT_THRESHOLDS) {
  const failed = [];
  if (!report.ok) return { pass: false, failed: ['Could not be verified'] };
  if (report.verdict.key === 'data' || report.verdict.key === 'overfit') failed.push(report.verdict.label);
  if (report.stats.haveYears < t.minYears) failed.push(`Under ${t.minYears} years of data`);
  if (report.score.score < t.minScore) failed.push(`Skill score below ${t.minScore}`);
  if (!(report.stats.dsr >= t.minDsr)) failed.push(`Luck check below ${Math.round(t.minDsr * 100)}%`);
  if (report.stats.fullMaxDrawdown > t.maxDrawdown) failed.push(`Drawdown above ${Math.round(t.maxDrawdown * 100)}%`);
  if (report.stats.pbo != null && report.stats.pbo > t.maxPbo) failed.push(`Overfitting probability above ${Math.round(t.maxPbo * 100)}%`);
  return { pass: failed.length === 0, failed };
}

/**
 * Which column names the strategies in a table holding many of them, or -1. A column called "strategy" that holds numbers
 * is one strategy's returns (date,strategy,benchmark), not the names of many: split by it and every day would become a
 * "strategy" of its own. A column called strategy_id is taken at its word, so accounts numbered 101, 102 work.
 */
export function strategyColumn(head, rows) {
  const j = head.findIndex((h) => /^(strategy[_ ]?id|strategy|id|name|trader)$/i.test(h.trim()));
  if (j < 0 || /^strategy[_ ]?id$/i.test(head[j].trim())) return j;
  const ids = rows.slice(0, 200).map((r) => (r[j] || '').trim()).filter(Boolean);
  return ids.filter((v) => Number.isFinite(Number(v.replace(/%$/, '')))).length > ids.length / 2 ? -1 : j;
}

/**
 * Split one long CSV with a strategy_id column (date,strategy_id,return[,benchmark]) into per-strategy CSVs.
 * Returns [{ id, csv }]. Other CSV shapes should be verified one file at a time.
 */
export function splitBatchCsv(text) {
  const lines = String(text).replace(/\r/g, '').split('\n').filter((l) => l.trim());
  if (lines.length < 2) return [];
  // A quoted cell may hold commas (a comment, "1,234.50"): it stays one cell, and is quoted again on the way out.
  const cut = (l) => splitCsv(l, ','), join = (cells) => cells.filter((_, i) => i !== idCol).map((c) => (/[",]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c)).join(',');
  const head = cut(lines[0]), idCol = strategyColumn(head, lines.slice(1, 201).map(cut));
  if (idCol < 0) return [];
  const rest = join(head), groups = new Map();
  for (const line of lines.slice(1)) {
    const cells = cut(line);
    const id = (cells[idCol] || '').trim();
    if (!id) continue;
    if (!groups.has(id)) groups.set(id, []);
    groups.get(id).push(join(cells));
  }
  return [...groups].map(([id, rows]) => ({ id, csv: [rest, ...rows].join('\n') }));
}

/** How many rows of a batch would clear the luck check on average if none had an edge. */
export const luckyPasses = (rows, t) => rows.reduce((n, { report }) => n + (report.ok ? passByLuck(report.meta.trials, t.minDsr) : 0), 0);

/** Verify many strategies and rank them: verdict order, then skill score. items: [{ id, csv | dates+returns, meta }]. */
export function verifyBatch(items, thresholds = DEFAULT_THRESHOLDS) {
  const ORDER = { verified: 0, promising: 1, unproven: 2, under: 3, overfit: 4, data: 5 };
  const rows = items.map((it) => {
    const rep = verify(it.csv != null ? { csv: it.csv } : it, { ...(it.meta || {}), batch: true, name: it.meta?.name || it.id });
    return { id: it.id, report: rep, screen: screen(rep, thresholds) };
  });
  rows.sort((a, b) => (ORDER[a.report.verdict.key] - ORDER[b.report.verdict.key]) || (b.report.score.score - a.report.score.score));
  return { rows, passed: rows.filter((x) => x.screen.pass).length, total: rows.length, thresholds };
}

/** Compact public summary for share pages and badges (no return series). */
export function publicSummary(rep) {
  if (!rep.ok) return null;
  return {
    id: rep.id, engine: rep.engine, name: rep.meta.name, verdict: rep.verdict.key, label: rep.verdict.label, score: rep.score.score,
    from: rep.meta.from, to: rep.meta.to, frequency: rep.meta.frequency, trials: rep.meta.trials, live: rep.meta.live,
    oosSharpe: round(rep.stats.oosSharpe, 2), dsr: round(rep.stats.dsr, 3), pbo: rep.stats.pbo == null ? null : round(rep.stats.pbo, 2),
    maxDD: round(rep.stats.fullMaxDrawdown, 3), holdoutStart: rep.meta.holdoutStart, holdoutDeclared: rep.meta.holdoutDeclared,
    sharpe: round(rep.stats.reportedSharpe, 2), haircutSharpe: rep.stats.haircut ? round(rep.stats.haircut.sharpe, 2) : null,
    challengePass: rep.stats.challenge ? round(rep.stats.challenge.pass, 3) : null, challengeBreach: rep.stats.challenge ? round(rep.stats.challenge.breach, 3) : null,
    flags: (rep.flags || []).map((f) => f.id).slice(0, 8), issued: new Date().toISOString().slice(0, 10),
  };
}
const annualised = (x, ppy) => (x.length ? x.reduce((e, v) => e * (1 + v), 1) ** (ppy / x.length) - 1 : null);
const round = (x, d) => (Number.isFinite(x) ? Math.round(x * 10 ** d) / 10 ** d : null);

/** SVG badge "Compass Verify | Verified 82" for READMEs and listings. Text is escaped. */
export function badgeSvg(sum) {
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const color = { verified: '#1f9d55', promising: '#3b82f6', unproven: '#6b7280', under: '#b45309', overfit: '#dc2626', data: '#dc2626' }[sum?.verdict] || '#6b7280';
  const right = sum ? `${sum.label} ${sum.score}` : 'not verified';
  const lw = 104, rw = Math.max(70, 8 + right.length * 7);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${lw + rw}" height="20" role="img" aria-label="Compass Verify: ${esc(right)}"><title>Compass Verify: ${esc(right)}</title><rect width="${lw}" height="20" fill="#111827"/><rect x="${lw}" width="${rw}" height="20" fill="${color}"/><g fill="#fff" font-family="Verdana,DejaVu Sans,sans-serif" font-size="11"><text x="8" y="14">Compass Verify</text><text x="${lw + 6}" y="14">${esc(right)}</text></g></svg>`;
}
