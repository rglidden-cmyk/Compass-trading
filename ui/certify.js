// Asking the server to sign a report. The certificate must say what the report on screen says, so the exact returns the
// report was built from are sent rather than the file, and what comes back is compared before anyone is given the link.
// A trade log used to be sent as it was: the server never saw the starting balance typed in, assumed another, and signed
// a worst fall of 2.8% for a report that said 68%.
import { publicSummary } from '../verify.js';

const MOST = 20000; // returns the server reads
const TOO_BIG = 4e6; // characters; the host refuses a longer request before Compass sees it

/** What could be sent, best first: the returns alone, or the file where the report rests on more than the returns (other versions, dates or columns). */
export function requests(input, meta, report, series) {
  const about = { trials: meta.trials, holdoutStart: meta.holdoutStart, turnoverPerYear: meta.turnoverPerYear, live: meta.live };
  const numbers = series?.dates?.length && series.dates.length <= MOST
    && { ...about, name: report.meta.name, dates: series.dates, returns: series.returns, ...(series.bench ? { benchmark: series.bench } : {}) };
  const file = typeof input.csv === 'string' && input.csv.length < TOO_BIG && { ...about, name: meta.name, csv: input.csv };
  const plain = report.stats.pbo == null && !report.flags.length;
  return (plain ? [numbers, file] : [file, numbers]).filter(Boolean);
}

/** Does the signed answer say what the report says? Figures may differ in their last digit between two JavaScript engines. */
export function matches(report, answer) {
  const a = publicSummary(report); let b = null; try { b = publicSummary({ ok: true, ...answer }); } catch { /* not a report */ }
  const near = (x, y, d) => (x == null || y == null ? (x ?? null) === (y ?? null) : Math.abs(x - y) <= d);
  return !!a && !!b && ['id', 'verdict', 'from', 'to', 'trials', 'live', 'holdoutStart', 'holdoutDeclared'].every((k) => a[k] === b[k]) && a.flags.join() === b.flags.join()
    && near(a.score, b.score, 1) && near(a.maxDD, b.maxDD, 0.0011) && ['sharpe', 'haircutSharpe', 'oosSharpe', 'pbo'].every((k) => near(a[k], b[k], 0.011));
}

/**
 * Can this site sign at all? It is asked with a short made-up series, never a visitor's returns: without a signing key
 * pressing the button used to send the returns and then say no. True, false, or null when there was no clear answer.
 */
export async function canSign(post = fetch) {
  const dates = Array.from({ length: 90 }, (_, i) => new Date(Date.UTC(2020, 0, 6 + i)).toISOString().slice(0, 10)).filter((d) => new Date(d).getUTCDay() % 6);
  const made = { name: 'SIMULATED', dates, returns: dates.map((_, i) => (i % 2 ? 0.002 : -0.0015)) };
  try {
    const r = await post('/api/verify', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(made), signal: AbortSignal.timeout?.(8000) });
    if (r.status === 401) return false; // only for people with a key of their own
    const answer = await r.json();
    return r.ok && answer?.verdict ? !!answer.token : null;
  } catch { return null; }
}

/** Resolves to { token } or { why }: a sentence for the visitor. */
export async function certify(input, meta, report, series, post = fetch) {
  let why = 'The server read this file differently from your browser, so no certificate was made. The report here still stands.';
  for (const body of requests(input, meta, report, series)) {
    let r, answer = null;
    try {
      r = await post('/api/verify', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout?.(30000) });
      answer = await r.json();
    } catch { /* no answer, or not one from Compass */ }
    if (r?.status === 429) return { why: 'Compass is busy. Try again in a minute.' };
    if (!r || r.status >= 500 || (r.ok && !answer)) return { why: 'Compass could not be reached to sign this. Your report is safe here: try again in a moment.' };
    if (!r.ok || !matches(report, answer)) continue; // perhaps the other way of sending it
    return answer.token ? { token: answer.token } : { why: 'Certificates are not switched on for this site yet.' };
  }
  return { why };
}
