// Macro regime from FRED series. Pure: no network, no DOM (api/macro.js fetches; this classifies).
// Series (FRED ids): DGS10 and DGS2 (10- and 2-year Treasury yields, %), CPIAUCSL (CPI index, monthly),
// UNRATE (unemployment rate, %), FEDFUNDS (effective fed funds rate, %).
// Every label states the rule and the values behind it. Observations are dated by the period they describe; FRED
// publishes CPI and unemployment a few weeks after month end, so "latest" here can lag the market by a month.

export const SERIES = { DGS10: '10-year Treasury yield', DGS2: '2-year Treasury yield', CPIAUCSL: 'CPI (all urban consumers)', UNRATE: 'Unemployment rate', FEDFUNDS: 'Fed funds rate' };

/** Clean FRED observations ([{ date, value: '4.21' | '.' }]) into [{ date, v }], dropping missing values. */
export const clean = (obs) => (obs || []).map((o) => ({ date: o.date, v: Number(o.value) })).filter((o) => Number.isFinite(o.v));

/** Value at or before `date` (last observation not after it). */
function at(series, date) {
  let out = null;
  for (const o of series) { if (o.date <= date) out = o; else break; }
  return out;
}
const minusMonths = (date, m) => { const d = new Date(`${date}T00:00:00Z`); d.setUTCMonth(d.getUTCMonth() - m); return d.toISOString().slice(0, 10); };

/**
 * data: { DGS10: [{date, v}], DGS2, CPIAUCSL, UNRATE, FEDFUNDS } sorted by date. Returns labels with evidence, or
 * { available: false } when nothing usable was given.
 */
export function macroRegime(data) {
  const out = { available: false, labels: [], evidence: [], asOf: {} };
  const last = (k) => data[k]?.at(-1) || null;
  // Yield curve: 10y − 2y.
  const y10 = last('DGS10'), y2 = last('DGS2');
  if (y10 && y2) {
    const spread = y10.v - y2.v;
    out.available = true; out.asOf.curve = y10.date;
    out.curve = { spread, inverted: spread < 0 };
    out.labels.push(spread < 0 ? 'Inverted yield curve' : spread < 0.5 ? 'Flat yield curve' : 'Normal yield curve');
    out.evidence.push(`10-year ${y10.v.toFixed(2)}% − 2-year ${y2.v.toFixed(2)}% = ${spread >= 0 ? '+' : ''}${spread.toFixed(2)} pp (inverted below 0, flat below 0.5)`);
    const ago = at(data.DGS10, minusMonths(y10.date, 6));
    if (ago) {
      const ch = y10.v - ago.v;
      out.rates = { change6m: ch, direction: ch > 0.25 ? 'rising' : ch < -0.25 ? 'falling' : 'stable' };
      out.labels.push(ch > 0.25 ? 'Rising rates' : ch < -0.25 ? 'Falling rates' : 'Stable rates');
      out.evidence.push(`10-year yield ${ch >= 0 ? '+' : ''}${ch.toFixed(2)} pp over 6 months (rising/falling beyond ±0.25 pp)`);
    }
  }
  // Inflation: CPI year over year, and its direction versus 6 months earlier.
  const cpi = data.CPIAUCSL;
  if (cpi && cpi.length >= 19) {
    const now = cpi.at(-1), yrAgo = at(cpi, minusMonths(now.date, 12));
    const prev = at(cpi, minusMonths(now.date, 6)), prevYrAgo = prev && at(cpi, minusMonths(prev.date, 12));
    if (yrAgo && prevYrAgo) {
      const yoy = now.v / yrAgo.v - 1, yoyPrev = prev.v / prevYrAgo.v - 1;
      out.available = true; out.asOf.inflation = now.date;
      out.inflation = { yoy, yoyPrev, trend: yoy > yoyPrev + 0.003 ? 'rising' : yoy < yoyPrev - 0.003 ? 'falling' : 'steady' };
      out.labels.push(yoy < 0 ? 'Deflation' : yoy > 0.04 ? 'High inflation' : yoy > 0.025 ? 'Above-target inflation' : 'Inflation near target');
      if (out.inflation.trend !== 'steady') out.labels.push(out.inflation.trend === 'rising' ? 'Inflation rising' : 'Inflation easing');
      out.evidence.push(`CPI ${(yoy * 100).toFixed(1)}% over 12 months to ${now.date}, vs ${(yoyPrev * 100).toFixed(1)}% six months earlier (target about 2%)`);
    }
  }
  // Labour market: Sahm-rule style signal (3-month average unemployment ≥ 0.5 pp above its 12-month low).
  const un = data.UNRATE;
  if (un && un.length >= 15) {
    const avg3 = (i) => (un[i].v + un[i - 1].v + un[i - 2].v) / 3;
    const n = un.length - 1;
    let low = Infinity;
    for (let i = n - 12; i < n; i++) if (i >= 2) low = Math.min(low, avg3(i));
    const gap = avg3(n) - low;
    out.available = true; out.asOf.unemployment = un[n].date;
    out.labour = { rate: un[n].v, sahmGap: gap, signal: gap >= 0.5 };
    if (gap >= 0.5) out.labels.push('Labour market weakening (Sahm-rule signal)');
    out.evidence.push(`Unemployment ${un[n].v.toFixed(1)}%; 3-month average ${gap >= 0 ? '+' : ''}${gap.toFixed(2)} pp vs its 12-month low (signal at 0.5)`);
  }
  const ff = last('FEDFUNDS');
  if (ff) { out.policyRate = ff.v; out.evidence.push(`Fed funds rate ${ff.v.toFixed(2)}% (${ff.date})`); out.asOf.policy = ff.date; }
  return out;
}
