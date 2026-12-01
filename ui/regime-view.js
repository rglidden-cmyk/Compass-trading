// REGIME: the market regime engine's view of SPY, with breadth across the sector ETFs.
import { UNIVERSES } from '../benchmarks.js';
import { runBacktestJob } from './btworker.js';
import { researchBars, api } from './data.js';
import { PANELS } from './panels/registry.js';
import { esc, skeleton } from './util.js';

const COLORS = { Bull: 'var(--up)', Bear: 'var(--down)', Sideways: 'var(--line2)' };
const pc = (x, d = 0) => (x == null ? '—' : `${(x * 100).toFixed(d)}%`);
const sg = (x, d = 1) => (x == null ? '—' : `${x > 0 ? '+' : x < 0 ? '−' : ''}${Math.abs(x * 100).toFixed(d)}%`);

/** Regime report for SPY with sector breadth (cached per page). */
export async function marketRegime() {
  const [spy, ...uni] = await Promise.all([researchBars('SPY', 'MAX'), ...UNIVERSES.sectors.syms.map((s) => researchBars(s, '5Y').catch(() => null))]);
  const [r, macro] = await Promise.all([
    runBacktestJob({ type: 'regime', bars: spy.bars, universe: uni.filter(Boolean).map((d) => d.bars) }),
    api('macro', 3600000).catch(() => ({ available: false, reason: 'Macro service unreachable.' })),
  ]);
  return r ? { ...r, demo: spy.demo, macroData: macro } : null;
}

PANELS.REGIME = async function REGIME(body) {
  body.innerHTML = skeleton('Classifying the market…', 6);
  let r;
  try { r = await marketRegime(); } catch (e) { body.innerHTML = `<p class="warn">${esc(e.message)}</p>`; return; }
  if (!body.isConnected) return;
  if (!r) { body.innerHTML = '<p class="muted">Not enough SPY history to classify the market.</p>'; return; }
  const n = r.now, h = r.history;
  const total = r.timeline.reduce((a, x) => a + x.days, 0);
  body.innerHTML = `<div class="counsel">
    <div class="c-hero"><div class="c-verdict"><div class="c-stance ${n.trend === 'Bull' ? 'up' : n.trend === 'Bear' ? 'down' : ''}">${esc(n.label)}</div>
      <p>Confidence ${pc(n.confidence)} · SPY at the close of ${esc(n.date)}${r.demo ? ' · <span class="warn">DEMO data</span>' : ''}</p></div></div>
    <div class="chips">
      <div class="chip ${n.trend === 'Bull' ? 'up' : n.trend === 'Bear' ? 'down' : ''}"><span>Trend</span><b>${esc(n.trend)}${n.strongTrend ? ' (strong)' : ''}</b></div>
      <div class="chip ${n.volatility === 'High volatility' ? 'down' : ''}"><span>Volatility</span><b>${esc(n.volatility.replace(' volatility', ''))}</b></div>
      <div class="chip ${n.stress ? 'down' : ''}"><span>Stress</span><b>${n.stress ? 'Yes' : 'No'}</b></div>
      <div class="chip"><span>Transitional</span><b>${n.transitional ? 'Yes' : 'No'}</b></div>
      ${r.breadth ? `<div class="chip ${r.breadth.above200 > 0.6 ? 'up' : r.breadth.above200 < 0.4 ? 'down' : ''}"><span>Sectors above 200-day</span><b>${pc(r.breadth.above200)}</b></div>` : ''}
      ${r.macroData?.available ? r.macroData.labels.map((l) => `<div class="chip"><span>Macro</span><b>${esc(l)}</b></div>`).join('') : '<div class="chip"><span>Macro (rates, inflation)</span><b>n/a</b></div>'}
    </div>
    ${r.macroData?.available ? `<section><h4>Macro evidence (${esc(r.macroData.source)})</h4><ul class="ev-why">${r.macroData.evidence.map((e) => `<li>${esc(e)}</li>`).join('')}</ul>${r.macroData.errors?.length ? `<p class="warn" style="font-size:12px">Some series failed: ${esc(r.macroData.errors.join('; '))}</p>` : ''}</section>` : `<p class="muted" style="font-size:12px;margin:0">Macro regimes: ${esc(r.macroData?.reason || 'unavailable')}</p>`}
    <section><h4>Evidence</h4><ul class="ev-why">${n.evidence.map((e) => `<li>${esc(e)}</li>`).join('')}</ul></section>
    <section><h4>Regime history (trend label, SPY)</h4>
      <div class="regime-strip" role="img" aria-label="Trend regimes from ${esc(r.timeline[0].from)} to ${esc(r.timeline.at(-1).to)}">${r.timeline.map((x) => `<span title="${esc(x.trend)}: ${esc(x.from)} → ${esc(x.to)}" style="flex:${x.days};background:${COLORS[x.trend]}"></span>`).join('')}</div>
      <div class="row muted" style="font-size:11.5px;justify-content:space-between"><span>${esc(r.timeline[0].from)}</span><span><i class="key" style="background:var(--up)"></i> Bull <i class="key" style="background:var(--line2)"></i> Sideways <i class="key" style="background:var(--down)"></i> Bear · ${r.timeline.length} changes in ${total} days</span><span>${esc(r.timeline.at(-1).to)}</span></div></section>
    <section><h4>How SPY behaved under this label before</h4>
      ${h.avgFwd == null ? `<p class="muted">${esc(h.note)}</p>` : `<div class="tiles stats"><div class="tile"><span>Past days with this label</span><b>${h.n}</b></div><div class="tile"><span>Average next ${h.h} days</span><b class="${h.avgFwd > 0 ? 'up' : 'down'}">${sg(h.avgFwd)}</b></div><div class="tile"><span>Higher ${h.h} days later</span><b>${pc(h.hit)}</b></div><div class="tile"><span>Volatility in this state</span><b>${pc(h.vol)}</b></div></div><p class="muted" style="font-size:12px;margin:4px 0 0">${esc(h.note)}</p>`}</section>
    <ul class="c-warn">${r.limitations.filter((l) => !(r.macroData?.available && /FRED/.test(l))).map((l) => `<li>${esc(l)}</li>`).join('')}</ul>
  </div>`;
};
