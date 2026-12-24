// Overview: the command center. Everything shown comes from this server's market data (when configured) or the
// published research records; any metric without enough observations says so instead of showing a number.
import { mountShell } from './shell.js';
import { $, $$, esc, num, pct, spct, price, records, marketStatus, getJSON, bars } from './fmt.js';
import { byId as CAT, statusOf } from './catalog.js';
import { badge, paperLagNotice } from './render.js';
import { marker, texts, rollAll } from './motion.js';
import { healthCheck } from '../health.js';
import { whereItStands } from './standing.js';

mountShell('overview');
// Lay the metric tiles out before the records arrive, so the grid already has its final shape and nothing below it jumps.
$('#perf').innerHTML = ['Cumulative return', 'Annualised return', 'Sharpe ratio', 'Sortino ratio', 'Maximum drawdown', 'Annualised volatility', 'Calmar ratio', 'Current exposure']
  .map((l) => `<div class="metric is-loading" aria-hidden="true"><div class="m-l">${l}</div><div class="m-v na">&nbsp;</div><i class="m-meter"><b style="width:0"></b></i><div class="m-s">&nbsp;</div></div>`).join('');
// Never leave the lower cards hidden: show them after 4s even if the records fail to load (the stylesheet does the same).
setTimeout(() => $('#main').classList.remove('waiting'), 4000);
const [rec, ms] = await Promise.all([records(), marketStatus()]);

export const ASSET_CLASS = {
  SPY: 'US equity', QQQ: 'US equity', IWM: 'US equity', EFA: 'International equity', EEM: 'Emerging equity',
  IEF: 'Treasuries', TLT: 'Treasuries', TIP: 'Inflation-linked', LQD: 'Credit', HYG: 'Credit', GLD: 'Gold', DBC: 'Commodities', UUP: 'US dollar',
  VNQ: 'Real estate', XLRE: 'Real estate', XLE: 'US sectors', XLB: 'US sectors', XLC: 'US sectors', XLF: 'US sectors', XLI: 'US sectors', XLK: 'US sectors', XLP: 'US sectors', XLU: 'US sectors', XLV: 'US sectors', XLY: 'US sectors',
};
const SECTOR = { XLE: 'Energy', XLB: 'Materials', XLC: 'Communication', XLF: 'Financials', XLI: 'Industrials', XLK: 'Technology', XLP: 'Consumer staples', XLU: 'Utilities', XLV: 'Health care', XLY: 'Consumer discretionary', XLRE: 'Real estate' };
const NAMES = { SPY: 'S&P 500', QQQ: 'Nasdaq 100', IWM: 'Russell 2000', TLT: '20+ yr Treasuries', GLD: 'Gold', EFA: 'Developed ex-US', EEM: 'Emerging markets', IEF: '7–10 yr Treasuries', DBC: 'Commodities', UUP: 'US dollar' };

// ---------- market overview ----------
async function quotes() {
  const list = ['SPY', 'QQQ', 'IWM', 'TLT', 'GLD', 'EFA', 'EEM', 'IEF', 'DBC', 'UUP'];
  let snaps = {};
  if (ms.connected) { const q = await getJSON(`/api/market?fn=snapshots&symbols=${list.join(',')}`); if (q && !q.demo) for (const s of q.snapshots) snaps[s.symbol] = s; }
  $('#mktNote').textContent = ms.connected ? `Latest available prices from ${ms.provider}. Daily change is against the previous close.` : 'Ten reference funds. Explained below.';
  if (!ms.connected) {
    // One honest panel instead of ten empty tiles: what would be here, and how to switch it on.
    $('#quotes').classList.add('off');
    $('#quotes').innerHTML = `<div class="q-off"><div class="q-off-dial" aria-hidden="true"><svg viewBox="0 0 48 48"><circle cx="24" cy="24" r="21"/><path class="n" d="M24 8 27 24h-6Z"/><path class="s" d="M24 40 21 24h6Z"/></svg></div>
      <div><h3>No live prices on this site</h3><p>Compass never invents prices. Run it on your own machine with a data key in <code>.env</code> (Alpaca or Tiingo) and these markets fill in. Everything above comes from the published records.</p>
      <ul class="q-off-l">${list.map((x) => `<li title="${esc(NAMES[x] || '')}"><b>${x}</b><span class="visually-hidden"> ${esc(NAMES[x] || '')}</span></li>`).join('')}</ul></div></div>`;
    return;
  }
  $('#quotes').innerHTML = list.map((s) => {
    const q = snaps[s], ch = q?.price && q.prevClose ? q.price / q.prevClose - 1 : null;
    return `<div class="quote"><div class="q-s">${s}<span class="dot ${q ? 'on' : 'off'}" title="${q ? `Source: ${esc(ms.provider)}` : 'No data'}"></span></div>
      <div class="small-note" style="margin:0">${esc(NAMES[s] || '')}</div>
      <div class="q-p">${q?.price ? price(q.price) : '<span class="faint">—</span>'}</div>
      <div class="q-c ${ch > 0 ? 'pos' : ch < 0 ? 'neg' : 'muted'}">${ch == null ? 'no data' : `${ch > 0 ? '▲' : ch < 0 ? '▼' : ''} ${spct(ch, 2)}`}</div>
      <div class="q-t">${q ? `prev ${price(q.prevClose)} · ${esc(String(q.time || '').slice(0, 16).replace('T', ' '))}${q.time ? ' UTC' : ''}` : 'not connected'}</div></div>`;
  }).join('');
}

// ---------- performance (forward paper record) ----------
const P = rec.paper, E = P?.entries || [];
// If the record file did not arrive, say so: empty tiles reading "Needs 1 day" would suggest nothing has been booked yet.
const NO_RECORD = '<b>The paper record could not be loaded.</b> The empty numbers above mean the file did not arrive, not that nothing has been booked. Reload the page to try again.';
const series = (id) => E.slice(1).map((e) => ({ d: e.date, r: e.books?.[id]?.ret ?? null })).filter((x) => x.r != null);
const champ = series('champion'), bench = series('60-40');
const MIN = { sharpe: 20, sortino: 20, vol: 20, ann: 60, calmar: 60, dd: 2, cum: 1 };
function stats(rs) {
  const n = rs.length; if (!n) return { n };
  let eq = 1, peak = 1, mdd = 0, m = 0, down = 0;
  for (const r of rs) { eq *= 1 + r; peak = Math.max(peak, eq); mdd = Math.max(mdd, 1 - eq / peak); m += r; if (r < 0) down += r * r; }
  m /= n; const sd = n > 1 ? Math.sqrt(rs.reduce((a, r) => a + (r - m) ** 2, 0) / (n - 1)) : 0, dd = Math.sqrt(down / n);
  const ann = eq ** (252 / n) - 1;
  return { n, cum: eq - 1, ann, vol: sd * Math.sqrt(252), sharpe: sd > 0 ? (m / sd) * Math.sqrt(252) : null, sortino: dd > 0 ? (m / dd) * Math.sqrt(252) : null, dd: mdd, calmar: mdd > 0 ? ann / mdd : null };
}
function sliceBy(rs, key) {
  if (key === 'MAX' || !rs.length) return rs;
  const last = new Date(rs.at(-1).d), from = new Date(last);
  if (key === 'YTD') from.setMonth(0, 0); else from.setMonth(from.getMonth() - ({ '1M': 1, '3M': 3, '6M': 6, '1Y': 12, '3Y': 36, '5Y': 60 }[key]));
  return rs.filter((x) => new Date(x.d) > from);
}
const holdout = rec.portfolio?.holdout?.portfolio;
const exposure = () => { const w = E.at(-1)?.books?.champion?.weights || {}; return Object.values(w).reduce((a, b) => a + Math.abs(b), 0); };
function perf(key) {
  const a = stats(sliceBy(champ, key).map((x) => x.r)), b = stats(sliceBy(bench, key).map((x) => x.r));
  const cell = (k, label, fmt, tip, ctx) => {
    const need = MIN[k], have = a.n || 0, ok = have >= need && a[k] != null;
    return `<div class="metric"><div class="m-l">${label} <button type="button" class="i-tip" data-tip="${esc(tip)}" aria-label="${esc(`i: how ${label.toLowerCase()} is calculated. ${tip}`)}">i</button></div>
      ${ok ? `<div class="m-v">${fmt(a[k])}</div>` : `<div class="m-v na">Needs ${need} day${need === 1 ? '' : 's'}</div><i class="m-meter" aria-hidden="true"><b style="width:${Math.min(100, (have / need) * 100).toFixed(1)}%"></b></i>`}
      <div class="m-s">${ok ? `60/40 <b>${b.n >= need && b[k] != null ? fmt(b[k]) : '—'}</b>` : `${have} of ${need} booked`}${ctx ? ` · ${ctx}` : ''}</div></div>`;
  };
  $('#perf').innerHTML = [
    cell('cum', 'Cumulative return', (v) => spct(v, 2), 'Total paper gain or loss of the champion over the period.'),
    cell('ann', 'Annualised return', (v) => spct(v, 1), 'The return expressed per year. Meaningless over a few days, so it waits for 60.', holdout ? `holdout ${pct(holdout.cagr)}` : ''),
    cell('sharpe', 'Sharpe ratio', (v) => num(v), 'Return per unit of risk. Higher is better; it needs a few weeks of data to mean anything.', holdout ? `holdout ${num(holdout.sharpe)}` : ''),
    cell('sortino', 'Sortino ratio', (v) => num(v), 'Like the Sharpe ratio, but only losing days count as risk.'),
    cell('dd', 'Maximum drawdown', (v) => `−${pct(v, 2)}`, 'Largest peak-to-trough fall of paper equity in the period.', holdout ? `holdout −${pct(holdout.maxDD)}` : ''),
    cell('vol', 'Annualised volatility', (v) => pct(v, 1), 'How much the value swings, per year. The champion aims for 10%.', holdout ? `holdout ${pct(holdout.vol)}` : ''),
    cell('calmar', 'Calmar ratio', (v) => num(v), 'Yearly return compared with the worst fall.'),
    `<div class="metric"><div class="m-l">Current exposure <button type="button" class="i-tip" data-tip="Sum of absolute weights in the latest paper book. The rest is uninvested cash." aria-label="i: how current exposure is calculated. Sum of absolute weights; the rest is cash.">i</button></div><div class="m-v">${E.length ? pct(exposure(), 0) : '—'}</div><div class="m-s">cash <b>${E.length ? pct(1 - exposure(), 0) : '—'}</b> · max 100%</div></div>`,
  ].join('');
  $('#perfNote').innerHTML = !P ? NO_RECORD : `Forward paper record since ${esc(P?.started || '—')}: ${champ.length} trading day${champ.length === 1 ? '' : 's'} booked. Metrics appear only once there are enough observations; "holdout" values are the one-shot out-of-sample test, for context.`;
}
const periods = ['1M', '3M', '6M', 'YTD', '1Y', '3Y', '5Y', 'MAX'];
$('#period').innerHTML = periods.map((k) => `<button type="button" data-k="${k}" aria-pressed="${k === 'MAX'}">${k}</button>`).join('');
marker($('#period'), '[aria-pressed="true"]');
// Switching the period slides the pill across and rolls each figure from its old value to its new one.
const metricKey = (el) => el.closest('.metric')?.querySelector('.m-l')?.textContent;
$('#period').addEventListener('click', (e) => {
  const b = e.target.closest('[data-k]'); if (!b || b.getAttribute('aria-pressed') === 'true') return;
  $$('#period button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
  marker($('#period'), '[aria-pressed="true"]');
  const v = texts($('#perf'), '.m-v', metricKey), s = texts($('#perf'), '.m-s b', metricKey);
  perf(b.dataset.k);
  rollAll($('#perf'), '.m-v', metricKey, v); rollAll($('#perf'), '.m-s b', metricKey, s);
});

// ---------- allocation ----------
const COLORS = ['#9FD7FF', '#FF9367', '#2FD27A', '#E8B45B', '#7DCFFF', '#F59ECF', '#7AA2F7', '#9ECE6A', '#FF9E64', '#73DACA', '#9AD0F7', '#E0AF68', '#7DCFFF', '#C0CAF5'];
let riskCache = null;
async function riskContrib(w) {
  if (riskCache) return riskCache;
  if (!ms.connected) return (riskCache = { error: 'This site has no live prices, so covariances (and risk contributions) cannot be computed.' });
  const ids = Object.keys(w); const data = await Promise.all(ids.map((s) => bars(s, '1Y', 'all')));
  if (data.some((d) => !d?.bars?.length || d.demo)) return (riskCache = { error: 'Some held assets returned no data.' });
  const rets = data.map((d) => { const m = new Map(); d.bars.forEach((b, i) => { if (i) m.set(String(b.t).slice(0, 10), b.c / d.bars[i - 1].c - 1); }); return m; });
  const days = [...rets[0].keys()].filter((k) => rets.every((m) => m.has(k)));
  const X = rets.map((m) => days.map((d) => m.get(d))), mu = X.map((x) => x.reduce((a, b) => a + b, 0) / x.length);
  const S = X.map((xi, i) => X.map((xj, j) => (xi.reduce((a, v, t) => a + (v - mu[i]) * (xj[t] - mu[j]), 0) / (days.length - 1)) * 252));
  const wv = ids.map((k) => w[k]), Sw = S.map((r) => r.reduce((a, v, j) => a + v * wv[j], 0)), sp = Math.sqrt(wv.reduce((a, v, i) => a + v * Sw[i], 0));
  const out = {}; ids.forEach((k, i) => { out[k] = { rc: (wv[i] * Sw[i]) / sp, share: (wv[i] * Sw[i]) / (sp * sp), ret: X[i].slice(-21).reduce((a, b) => (1 + a) * (1 + b) - 1, 0) }; });
  return (riskCache = { by: out, vol: sp, days: days.length });
}
function allocation() {
  const last = E.at(-1), w = last?.books?.champion?.weights;
  if (!w) { $('#alloc').innerHTML = '<div class="unavail"><strong>No allocation published</strong></div>'; return; }
  $('#allocAsOf').textContent = `paper book of ${last.date}`;
  const items = Object.entries(w).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
  const cash = Math.max(0, 1 - items.reduce((a, [, v]) => a + v, 0));
  const all = [...items.map(([k, v], i) => ({ k, v, color: COLORS[i % COLORS.length] })), ...(cash > 0.001 ? [{ k: 'Cash', v: cash, color: '#323B49' }] : [])];
  let a0 = -Math.PI / 2; const R = 80, r = 52, cx = 90, cy = 90;
  const arc = (a, b) => { const lg = b - a > Math.PI ? 1 : 0, p = (ang, rad) => `${(cx + rad * Math.cos(ang)).toFixed(2)} ${(cy + rad * Math.sin(ang)).toFixed(2)}`; return `M${p(a, R)} A${R} ${R} 0 ${lg} 1 ${p(b, R)} L${p(b, r)} A${r} ${r} 0 ${lg} 0 ${p(a, r)} Z`; };
  const paths = all.map((s, i) => { const a1 = a0 + s.v * Math.PI * 2 * 0.999; const d = arc(a0, a1); a0 = a1 + s.v * Math.PI * 2 * 0.001; return `<path class="ch-seg" style="--i:${i}" d="${d}" fill="${s.color}" data-k="${esc(s.k)}" tabindex="0" role="button" aria-label="${esc(s.k)} ${pct(s.v, 1)}"><title>${esc(s.k)} ${pct(s.v, 1)}</title></path>`; }).join('');
  $('#alloc').innerHTML = `<svg viewBox="0 0 180 180" role="group" aria-label="Champion allocation" data-anim>${paths}<text x="90" y="86" text-anchor="middle" font-size="18" fill="var(--text)" font-family="var(--mono)">${pct(1 - cash, 0)}</text><text x="90" y="105" text-anchor="middle" font-size="11" fill="var(--muted)">invested</text></svg>
    <div class="tablewrap alloc-rows"><table class="cardtable"><thead><tr><th scope="col">Asset</th><th scope="col">Class</th><th class="n" scope="col">Weight</th></tr></thead><tbody>${all.map((s) => `<tr data-k="${esc(s.k)}" tabindex="0"><td><i style="display:inline-block;width:9px;height:9px;border-radius:2px;background:${s.color};margin-right:8px"></i>${esc(s.k)}</td><td class="muted">${esc(s.k === 'Cash' ? 'Uninvested' : ASSET_CLASS[s.k] || '—')}${SECTOR[s.k] && SECTOR[s.k] !== ASSET_CLASS[s.k] ? ` · ${SECTOR[s.k]}` : ''}</td><td class="n">${pct(s.v, 1)}</td></tr>`).join('')}</tbody></table></div>`;
  const pick = async (k) => {
    $$('#alloc tr[data-k]').forEach((t) => t.classList.toggle('sel', t.dataset.k === k));
    const v = k === 'Cash' ? cash : w[k];
    $('#assetDetail').innerHTML = `<div class="card-h"><h3>${esc(k)}</h3><div class="tools"></div></div><div class="card-b"><div class="skel" style="height:120px"></div></div>`;
    const rc = k === 'Cash' ? null : await riskContrib(Object.fromEntries(items));
    $('#assetDetail').innerHTML = `<div class="card-h"><h3>${esc(k)}</h3><div class="tools"></div></div><div class="card-b">
      <dl class="kv"><dt>Weight</dt><dd>${pct(v, 2)}</dd><dt>Asset class</dt><dd>${esc(k === 'Cash' ? 'Uninvested cash (earns 0% in the champion)' : ASSET_CLASS[k] || '—')}</dd>${SECTOR[k] ? `<dt>Sector</dt><dd>${SECTOR[k]}</dd>` : ''}
      ${rc?.by?.[k] ? `<dt>Risk contribution</dt><dd>${pct(rc.by[k].rc, 2)}</dd><dt>Share of portfolio risk</dt><dd>${pct(rc.by[k].share, 1)}</dd><dt>Return contribution, 21d</dt><dd>${spct(rc.by[k].ret * v, 2)}</dd>` : ''}</dl>
      ${rc?.error ? `<p class="small-note" style="margin:12px 0 0">${esc(rc.error)}</p>` : rc?.vol ? `<p class="small-note" style="margin:12px 0 0">Ex-ante portfolio volatility ${pct(rc.vol, 1)}, from ${rc.days} days of real returns. Risk contributions add up to it.</p>` : ''}
      ${k === 'Cash' ? '<p class="small-note" style="margin:12px 0 0">The T-bill cash challenger tests earning T-bill interest on this share instead.</p>' : ''}</div>`;
  };
  $('#alloc').addEventListener('click', (e) => { const t = e.target.closest('[data-k]'); if (t) pick(t.dataset.k); });
  $('#alloc').addEventListener('keydown', (e) => { const t = e.target.closest('[data-k]'); if (t && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); pick(t.dataset.k); } });
  pick(items[0][0]);
  // exposure by class vs 60/40
  const cls = {}; for (const [k, v] of items) cls[ASSET_CLASS[k] || 'Other'] = (cls[ASSET_CLASS[k] || 'Other'] || 0) + v; cls.Cash = cash;
  const bm = { 'US equity': 0.6, Treasuries: 0.4 };
  const keys = [...new Set([...Object.keys(cls), ...Object.keys(bm)])].sort((a, b) => (cls[b] || 0) - (cls[a] || 0));
  $('#exposure').innerHTML = `<div class="hbars" data-anim>${keys.map((k, i) => `<div class="hb pair" style="--i:${i}"><span class="lbl">${esc(k)}</span><span class="track" aria-hidden="true" style="height:16px"><i class="ch-bar" style="width:${((cls[k] || 0) * 100).toFixed(1)}%;height:8px;top:0;background:var(--blue)"></i><i class="ch-bar" style="width:${((bm[k] || 0) * 100).toFixed(1)}%;height:6px;top:9px;background:var(--neu)"></i></span><span class="v">${pct(cls[k] || 0, 0)} <span class="muted">/ ${pct(bm[k] || 0, 0)}</span></span></div>`).join('')}</div>
    <p class="small-note" style="margin:10px 0 0">Champion paper book vs the 60/40 benchmark book. Sectors are the SPDR sector ETFs.</p>`;
}

// ---------- where it stands ----------
function standing() {
  const s = whereItStands(rec);
  $('#stand').innerHTML = `<div class="st-lead"><p class="st-k">Does it work?</p><p class="st-t">${esc(s.title)}</p><p class="st-s">${esc(s.lead)}</p></div>
    ${s.points.length ? `<ul class="st-l">${s.points.map((p) => `<li class="${p.tone}"><p class="st-k">${esc(p.label)}</p><h3>${esc(p.head)}</h3><p>${esc(p.text)}</p><a href="${p.href}">${esc(p.link)}</a></li>`).join('')}</ul>` : ''}`;
}

function glance() {
  const rows = [];
  if (rec.portfolio) rows.push(['Holdout', rec.portfolio.date, `Sharpe ${num(rec.portfolio.holdout.portfolio.sharpe)} vs ${num(rec.portfolio.holdout['equal weight'].sharpe)} for equal weight`, '<span class="badge info">Ahead, one period</span>', 'hist', '#holdout']);
  if (rec.backcast) rows.push(['Backcast 1996–2018', rec.backcast.date, `Worst fall ${pct(rec.backcast.results.portfolio.maxDD, 0)} vs ${pct(rec.backcast.results['60/40'].maxDD, 0)} for 60/40`, '<span class="badge warn">No Sharpe edge</span>', 'hist', '#backcast']);
  if (rec.crosscheck) rows.push(['Cross-market', rec.crosscheck.date, `Sharpe ${num(rec.crosscheck.results.champion.sharpe)} vs ${num(rec.crosscheck.equalWeight.sharpe)} for equal weight`, '<span class="badge warn">Not proven</span>', 'hist', '#crosscheck']);
  if (rec.zoo) rows.push(['Strategy zoo', rec.zoo.date, `${rec.zoo.passed} of ${rec.zoo.tries} pass`, '<span class="badge neg">0 survive</span>', 'hist', '#zoo']);
  const sc = rec.shortcuts?.variants, scA = sc?.find((v) => v.id === 'as-tested'), scR = sc?.find((v) => v.id === 'realistic');
  if (scA && scR) rows.push(['Backtest shortcuts', rec.shortcuts.date, `Sharpe ${num(scA.sharpe.mean)} → ${num(scR.sharpe.mean)}`, '<span class="badge info">Little effect</span>', 'hist', '#shortcuts']);
  const st = statusOf(CAT.champion, { paper: P });
  rows.push(['Forward paper record', E.at(-1)?.date || '—', `${champ.length} days booked`, badge(st), 'fwd', '#paper']);
  // Health checks (health.js): the worst status decides the badge; checks still waiting for days are counted apart.
  if (P) {
    const h = healthCheck(P), wait = h.checks.filter((c) => c.tone === 'info').length, ok = h.checks.filter((c) => c.tone === 'pos').length;
    const worst = h.checks.some((c) => c.tone === 'neg') ? ['neg', 'Out of range'] : h.checks.some((c) => c.tone === 'warn') ? ['warn', 'Unusual'] : wait ? ['info', 'Fine so far'] : ['pos', 'As designed'];
    rows.push(['Champion health', E.at(-1)?.date || '—', `${ok} of ${h.checks.length} as usual${wait ? `, ${wait} waiting` : ''}`, `<span class="badge ${worst[0]}">${worst[1]}</span>`, 'fwd', '#health']);
  }
  $('#glance').innerHTML = `<table class="cardtable"><thead><tr><th scope="col">Test</th><th scope="col">Run</th><th scope="col">Result</th><th scope="col">Reading</th></tr></thead><tbody>${rows.map(([t, d, r, b, era, h]) => `<tr><td><span class="era ${era}" style="margin-right:8px">${era === 'fwd' ? 'Fwd' : 'Hist'}</span><a href="/evidence.html${h}">${t}</a></td><td class="mono">${esc(d)}</td><td class="mono">${r}</td><td>${b}</td></tr>`).join('')}</tbody></table>`;
}

$('#asOf').innerHTML = `<span class="dot ${ms.connected ? 'on' : 'off'}"></span> ${ms.connected ? `Market data ${esc(ms.provider)} · paper record` : 'Paper record to'} ${esc(E.at(-1)?.date || '—')}`;
standing(); quotes(); perf('MAX'); allocation(); glance();
{ const lag = paperLagNotice(rec.paper); if (lag) $('#perfNote').insertAdjacentHTML('afterend', `<div id="paperLag" style="margin-top:12px">${lag}</div>`); }
// The cards below waited (hidden) for the record, so the note and any notice above them could not push them down.
$('#main').classList.remove('waiting');
window.__pageReady = true;
