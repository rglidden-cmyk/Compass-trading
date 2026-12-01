// Portfolio analytics UI: stat tiles, equity curve vs SPY, sector exposure. Used by PORT and Simple mode.
import { portfolioStats, sectorExposure, rebased } from '../analytics.js';
import { C, makeChart, describeChart } from './charts.js';
import { S, live } from './state.js';
import { esc, money, sign, term } from './util.js';

const pctTxt = (x, d = 2) => (x == null ? '—' : `${sign(+x.toFixed(d))}${Math.abs(x).toFixed(d)}%`);
const dirCls = (x) => (x == null ? '' : x > 0 ? 'up' : x < 0 ? 'down' : '');
const shortDate = (d) => new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });

/** Stat tiles, the curve container and sector bars. compact = Simple mode (fewer tiles, no sector bars when empty). */
export function analyticsHtml(compact = false) {
  const st = portfolioStats(S.equityLog, S.acct.fills);
  const sectors = sectorExposure(S.acct.positions, live.prices);
  const tile = (label, value, cls = '', sub = '') => `<div class="stat"><div class="stat-l">${label}</div><div class="stat-v ${cls}">${value}</div>${sub ? `<div class="stat-s muted">${sub}</div>` : ''}</div>`;
  const tiles = [
    tile(term('totalreturn', 'Total return'), pctTxt(st.totalPct), dirCls(st.totalPct), st.spyPct != null ? `SPY ${pctTxt(st.spyPct)}` : st.days ? `${st.days} day${st.days > 1 ? 's' : ''} recorded` : ''),
    tile(term('maxdd', 'Worst drop'), st.maxDDPct == null ? '—' : `${st.maxDDPct.toFixed(2)}%`, '', 'from a peak'),
    tile(term('bestday', 'Best day'), st.bestDay ? pctTxt(st.bestDay.pct) : '—', dirCls(st.bestDay?.pct), st.bestDay ? shortDate(st.bestDay.date) : 'needs 2 days'),
    tile(term('bestday', 'Worst day'), st.worstDay ? pctTxt(st.worstDay.pct) : '—', dirCls(st.worstDay?.pct), st.worstDay ? shortDate(st.worstDay.date) : 'needs 2 days'),
    tile(term('winrate', 'Win rate'), st.winRate == null ? '—' : `${(st.winRate * 100).toFixed(0)}%`, '', `${st.trades} closed trade${st.trades === 1 ? '' : 's'}`),
    tile(term('expectancyR', 'Expectancy'), st.expectancyR == null ? '—' : `${sign(+st.expectancyR.toFixed(2))}${Math.abs(st.expectancyR).toFixed(2)}R`, dirCls(st.expectancyR), st.rBasis === 'stop' ? 'from your stops' : st.rBasis === 'avgLoss' ? '1R = average loss' : 'needs a closed loss or a stop'),
  ];
  const shown = compact ? [tiles[0], tiles[1], tiles[5]] : tiles;
  const note = st.trades > 0 && st.trades < 20 ? '<p class="muted" style="font-size:12px;margin:6px 0 0">Fewer than 20 closed trades: these numbers are still mostly luck.</p>' : '';
  const curve = st.days >= 2
    ? `<div class="eq-legend muted"><span class="key key-acct"></span>Your account <span class="key key-spy"></span>SPY, both starting at 100 · ${term('vsspy', 'what this shows')}</div><div class="eq-chart" data-eqcurve></div>`
    : `<p class="muted" style="margin:8px 0">${st.days === 1 ? 'One day recorded so far. Your equity curve against SPY appears after your second day.' : 'Compass records your account value once a day while it is open. The curve against SPY starts tomorrow.'}</p>`;
  const bars = sectors.length
    ? `<h4 style="margin:12px 0 4px">${term('sectorexp', 'Sector exposure')}</h4><div class="sector-bars" role="list">${sectors.map((s) => `<div class="sbar" role="listitem" aria-label="${esc(s.sector)}: ${s.pct.toFixed(1)}%, ${money(s.value, 0)}"><span class="sbar-l">${esc(s.sector)}</span><span class="sbar-t"><i style="width:${s.pct.toFixed(1)}%"></i></span><span class="sbar-v mono">${s.pct.toFixed(1)}%</span></div>`).join('')}</div>`
    : compact ? '' : '<p class="muted" style="font-size:12px">Sector exposure appears when you hold positions.</p>';
  return `<div class="analytics"><div class="stat-grid">${shown.join('')}</div>${note}${curve}${bars}</div>`;
}

/** Draw the account vs SPY curve into [data-eqcurve] inside root, if present. */
export function drawEquityCurve(root) {
  const el = root.querySelector('[data-eqcurve]');
  if (!el) return;
  const pts = rebased(S.equityLog);
  const t = C();
  const acct = pts.map((p) => ({ t: p.date, c: p.account }));
  describeChart(el, acct, { name: 'Your account, rebased to 100 on the first day', fmt: (x) => x.toFixed(2), cell: (x) => x.toFixed(2), valueLabel: 'Account (start = 100)' });
  if (!window.LightweightCharts) {
    const all = pts.flatMap((p) => [p.account, p.spy].filter((v) => v != null));
    const lo = Math.min(...all), hi = Math.max(...all), w = 600, h = 160;
    const xy = (v, i) => `${(i / (pts.length - 1 || 1)) * w},${h - ((v - lo) / (hi - lo || 1)) * (h - 10) - 5}`;
    const line = (key) => pts.map((p, i) => (p[key] == null ? null : xy(p[key], i))).filter(Boolean).join(' ');
    el.innerHTML = `<svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" style="display:block;width:100%;height:100%">
      <polyline data-line="spy" fill="none" stroke="var(--muted)" stroke-width="1.5" stroke-dasharray="5 4" vector-effect="non-scaling-stroke" points="${line('spy')}"/>
      <polyline data-line="account" fill="none" stroke="var(--blue)" stroke-width="2" vector-effect="non-scaling-stroke" points="${line('account')}"/></svg>`;
    return;
  }
  const chart = makeChart(el, { autoSize: true, crosshair: { mode: 0 }, rightPriceScale: { scaleMargins: { top: 0.1, bottom: 0.1 } } });
  const spy = chart.addLineSeries({ color: t.text, lineWidth: 1, lineStyle: 2, priceLineVisible: false, lastValueVisible: false, title: 'SPY' });
  spy.setData(pts.filter((p) => p.spy != null).map((p) => ({ time: p.date, value: +p.spy.toFixed(2) })));
  const a = chart.addLineSeries({ color: t.blue, lineWidth: 2, priceLineVisible: false, title: 'You' });
  a.setData(pts.map((p) => ({ time: p.date, value: +p.account.toFixed(2) })));
  chart.timeScale().fitContent();
}
