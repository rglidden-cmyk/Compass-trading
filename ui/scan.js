// SCAN: the trading counsel on a whole list of stocks, ranked. Loaded on first use; the maths runs in the worker.
import { equity } from '../core.js';
import { runBacktestJob } from './btworker.js';
import { researchBars as bars } from './data.js';
import { PANELS } from './panels/registry.js';
import { S, live } from './state.js';
import { $, esc, money, num, skeleton } from './util.js';

const sgn = (x, d = 0) => (x == null ? '—' : `${x > 0 ? '+' : x < 0 ? '−' : ''}${Math.abs(x).toFixed(d)}`);
const cls = (x) => (x > 0 ? 'up' : x < 0 ? 'down' : '');
const FACT = [['trend', 'Trend'], ['momentum', 'Mom.'], ['ml', 'ML'], ['strategies', 'Poll'], ['volatility', 'Vol.'], ['meanReversion', 'Rev.']];

function spark(closes) {
  if (!closes || closes.length < 2) return '';
  const lo = Math.min(...closes), hi = Math.max(...closes), w = 90, h = 24;
  const pts = closes.map((c, i) => `${((i / (closes.length - 1)) * w).toFixed(1)},${(h - 2 - ((c - lo) / (hi - lo || 1)) * (h - 4)).toFixed(1)}`).join(' ');
  return `<svg class="scan-spark" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" aria-hidden="true"><polyline fill="none" stroke="${closes.at(-1) >= closes[0] ? 'var(--up)' : 'var(--down)'}" stroke-width="1.5" points="${pts}" vector-effect="non-scaling-stroke"/></svg>`;
}

/** A score bar from −100 to +100, centred on zero. */
const scoreBar = (v) => `<span class="dbar" aria-hidden="true"><i class="${v >= 0 ? 'pos' : 'neg'}" style="${v >= 0 ? 'left:50%' : `left:${50 + v / 2}%`};width:${Math.abs(v) / 2}%"></i></span>`;

PANELS.SCAN = async function SCAN(body, sym, opt = {}) {
  const list0 = (opt.list || S.scanList || S.watchlist).slice(0, 25);
  body.innerHTML = `<form class="row" data-scanform style="margin-bottom:8px"><label style="flex:1">Stocks <input name="list" value="${esc(list0.join(' '))}" style="width:100%" aria-describedby="scanhelp" /></label><button class="primary">Scan</button></form>
    <p class="muted" id="scanhelp" style="font-size:12px;margin:0 0 8px">Up to 25 tickers, separated by spaces. Defaults to your watchlist. Each stock gets the full counsel (5 years of bars, the ML ensemble and the 19-strategy poll), so a long list takes a few seconds.</p>
    <div data-scanout>${skeleton('Scanning…', 6)}</div>`;
  const out = $('[data-scanout]', body);
  $('[data-scanform]', body).onsubmit = (e) => {
    e.preventDefault();
    const list = String(new FormData(e.target).get('list')).toUpperCase().split(/[\s,]+/).filter((x) => /^[A-Z][A-Z.\-]{0,9}$/.test(x));
    S.scanList = [...new Set(list)].slice(0, 25);
    PANELS.SCAN(body, sym, { list: S.scanList });
  };
  const list = [...new Set(list0)];
  const fetched = await Promise.all(list.map((s) => bars(s, '5Y').then((d) => ({ s, bars: d.bars, demo: d.demo }), () => ({ s, err: true }))));
  const demo = fetched.some((x) => x.demo);
  let rows;
  try {
    rows = await runBacktestJob({ type: 'scan', list: fetched.map(({ s, bars: b, err }) => ({ s, bars: b, err })), opt: { account: equity(S.acct, live.prices), riskPct: S.risk.riskPerTradePct, maxPositionPct: S.risk.maxPositionPct } });
  } catch (e) { if (body.isConnected) out.innerHTML = `<p class="warn">${esc(e.message)}</p>`; return; }
  if (!body.isConnected) return;
  const ok = rows.filter((r) => !r.err).sort((a, b) => b.score - a.score);
  const bad = rows.filter((r) => r.err).map((r) => r.s);
  const longs = ok.filter((r) => r.stance.size > 0).length;
  const avg = ok.length ? ok.reduce((a, r) => a + r.score, 0) / ok.length : 0;
  out.innerHTML = `<div class="scan-sum">
      <div class="chip ${cls(avg)}"><span>Average score</span><b>${sgn(avg)}</b></div>
      <div class="chip up"><span>Long bias</span><b>${longs} of ${ok.length}</b></div>
      <div class="chip"><span>Top pick</span><b>${ok[0] ? esc(ok[0].s) : '—'}</b></div>
      ${demo ? '<span class="badge demo">DEMO DATA</span>' : ''}</div>
    <div class="scan-wrap"><table class="scan"><thead><tr><th style="text-align:left">#</th><th style="text-align:left">Stock</th><th>3 months</th><th>Score</th><th style="text-align:left">Stance</th>
      ${FACT.map(([, l]) => `<th>${l}</th>`).join('')}<th>ML odds</th><th>Regime</th><th>12-1 mom.</th><th>Vol.</th><th>Plan size</th></tr></thead><tbody>
    ${ok.map((r, k) => `<tr class="click" data-sym="${esc(r.s)}" tabindex="0" aria-label="Open the counsel for ${esc(r.s)}">
      <td style="text-align:left" class="muted">${k + 1}</td><td style="text-align:left"><b class="mono">${esc(r.s)}</b><div class="muted" style="font-size:11px">${money(r.price)}</div></td>
      <td>${spark(r.chart)}</td>
      <td><span class="scan-score"><b class="mono ${cls(r.score)}">${sgn(r.score)}</b>${scoreBar(r.score)}</span></td>
      <td style="text-align:left" class="${r.stance.size > 0 ? 'up' : r.score <= -20 ? 'down' : ''}">${esc(r.stance.label)}</td>
      ${FACT.map(([k]) => `<td class="mono ${cls(r.factors[k])}">${r.factors[k] == null ? '—' : sgn(r.factors[k] * 100)}</td>`).join('')}
      <td class="mono ${r.mlProb == null ? '' : r.mlProb > 0.55 ? 'up' : r.mlProb < 0.45 ? 'down' : ''}">${r.mlProb == null ? '—' : `${(r.mlProb * 100).toFixed(0)}%`}${r.mlSkill != null && r.mlSkill < 0.15 ? '<span class="muted" title="little proven skill on this stock">*</span>' : ''}</td>
      <td>${r.regime ? (r.regime.hot ? '<span class="down">Volatile</span>' : r.regime.regime === 'trend' ? (r.regime.trendLong ? '<span class="up">Trend ↑</span>' : 'Trend ↓') : 'Range') : '—'}</td>
      <td class="mono ${cls(r.mom)}">${sgn(r.mom, 1)}%</td><td class="mono">${r.vol == null ? '—' : r.vol.toFixed(0) + '%'}</td>
      <td class="mono">${r.shares ? num(r.shares, 0) : '—'}</td></tr>`).join('')}
    </tbody></table></div>
    ${bad.length ? `<p class="muted" style="font-size:12px">No data for ${bad.map(esc).join(', ')}.</p>` : ''}
    <p class="muted" style="font-size:12px">Factor columns are scores from −100 to +100. * = the ML model has shown little skill on that stock. Ranking by score is not a forecast: check each stock's track record in its counsel before acting.</p>`;
  const open = (s) => import('./nav.js').then((n) => n.openCode('ASK', s));
  out.querySelectorAll('tr[data-sym]').forEach((tr) => {
    tr.onclick = () => open(tr.dataset.sym);
    tr.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(tr.dataset.sym); } };
  });
};
