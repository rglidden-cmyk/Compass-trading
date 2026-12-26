// The Evidence: every one-shot test and the forward paper record, read from the published research records.
import { mountShell } from './shell.js';
import { $, $$, esc, num, snum, pct, spct, records, sortable, touchFirst, reduced } from './fmt.js';
import { perfTable, tableRoles, hbars, lineSvg, badge, paperLagNotice, animAttr, foldBtn, wireFolds } from './render.js';
import { bookedDays } from '../paper-book.js';
import { byId as CAT, statusOf, MIN_PAPER_DAYS, PROMOTION } from './catalog.js';
import { answers } from './answers.js';
import { healthCheck, HEALTH_RULE } from '../health.js';
import { positions, glide, swap } from './motion.js';

mountShell('evidence');
const rec = await records();
const yr = (d) => { const t = Date.parse(d); return 1970 + t / (365.2425 * 864e5); };

// ---------- timeline ----------
// Drawn at the width inside the card's padding, so one unit of the drawing is one pixel and its text keeps its size:
// on a phone each row's name sits above its bar and the key under the chart replaces the labels that no longer fit
// inside the bars. The key and the note below it are in evidence.html, and the chart's place is held at its height
// until it is drawn (verify.css: 158 px, or 192 px below 608 px), so nothing below it moves.
let tlNarrow = null;
const tlWidth = () => { const h = $('#timeline'), s = getComputedStyle(h); return h.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight); };
function timeline() {
  const host = $('#timeline .tl-chart') || $('#timeline'), cw = tlWidth() || 1200, narrow = cw < 608; // the second: a page from before the key moved into it
  tlNarrow = narrow;
  const W = Math.max(240, Math.round(cw)), x0 = 1995, x1 = 2028, L = narrow ? 0 : 150, R = W - 4;
  const X = (y) => L + ((y - x0) / (x1 - x0)) * (R - L);
  const bt = rec.backcast?.span?.split(' → ') || ['1996-01-26', '2018-10-31'];
  const cc = rec.crosscheck?.span?.split(' → ') || ['1999-03-31', '2026-12-03'];
  const fwd = rec.paper?.started || '2026-12-03', end = rec.paper?.entries?.at(-1)?.date || fwd;
  const trainStart = '2018-11-01', split = yr(trainStart) + 0.7 * (yr(fwd) - yr(trainStart));
  const ROW = narrow ? 50 : 38, TOP = narrow ? 20 : 22, BH = narrow ? 18 : 24, H = TOP + ROW * 3 + 22;
  const fits = (label, w) => label.length * 6.3 + 12 < w;
  // k orders the entrance: the two run-once tests sweep in together, then training, the holdout and the paper record.
  const band = (row, a, b, fill, label, dash, k) => {
    const x = X(a), w = Math.max(3, X(b) - X(a)), y = TOP + row * ROW;
    const t = label && fits(label, w) ? `<text class="ch-label" style="--i:${k}" x="${x + 6}" y="${y + BH / 2 + 4}" font-size="11" fill="${fill === 'var(--pos)' ? '#06140F' : 'var(--text)'}" font-family="var(--sans)">${esc(label)}</text>` : '';
    return `<rect class="ch-bar" style="--i:${k}" x="${x}" y="${y}" width="${w}" height="${BH}" rx="2" fill="${fill}" ${dash ? 'stroke="var(--line2)" stroke-dasharray="4 3"' : ''}/>${t}`;
  };
  // On a phone the years and the row names are a size larger: there is room, and they are read at arm's length.
  const ticks = []; for (let y = 1996; y <= 2026; y += narrow ? 10 : 5) ticks.push(`<line x1="${X(y)}" x2="${X(y)}" y1="${TOP - 8}" y2="${H - 18}" stroke="var(--grid)"/><text x="${X(y)}" y="${H - 4}" font-size="11" fill="var(--muted)" text-anchor="${narrow && y === 1996 ? 'start' : 'middle'}" font-family="var(--mono)">${y}</text>`);
  const rows = ['Research universe', 'Cross-market funds', 'Forward record'].map((t, i) => narrow
    ? `<text x="0" y="${TOP + i * ROW - 6}" font-size="12" fill="var(--muted)" font-family="var(--sans)">${t}</text>`
    : `<text x="0" y="${TOP + i * ROW + BH / 2 + 4}" font-size="11" fill="var(--muted)" font-family="var(--sans)">${t}</text>`).join('');
  const funds = rec.crosscheck?.funds ?? 25;
  host.innerHTML = `<svg ${animAttr(host.querySelector('svg'))} viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="Timeline of the tests: backcast 1996 to 2018, training from late 2018, holdout from about 2024, cross-market 1999 to 2026 on different funds, forward paper record from December 2026." style="width:100%;height:auto;display:block;overflow:visible">
    ${ticks.join('')}
    ${rows}
    ${band(0, yr(bt[0]), yr(bt[1]), 'var(--raised2)', 'Backcast (run once)', true, 0)}
    ${band(0, yr(trainStart), split, 'rgba(149,160,177,.25)', 'Training 70%', false, 5)}
    ${band(0, split, yr(fwd), 'rgba(159,215,255,.45)', 'Holdout', false, 9)}
    ${band(1, yr(cc[0]), yr(cc[1]), 'var(--raised2)', narrow ? `Cross-market, ${funds} funds (run once)` : `Cross-market check, ${funds} never-used funds (run once)`, true, 1)}
    ${band(2, yr(fwd), Math.max(yr(end), yr(fwd) + 0.25), 'var(--pos)', 'Paper →', false, 12)}
  </svg>`;
  const since = $('#tlFwd'); if (since) since.textContent = fwd;
}
let tlT = 0; addEventListener('resize', () => { clearTimeout(tlT); tlT = setTimeout(() => { const w = tlWidth(); if ((w < 608) !== tlNarrow || Math.abs(w - (Number($('#timeline svg')?.getAttribute('width')) || 0)) > 40) timeline(); }, 150); });

// ---------- sections ----------
// On a phone the two longest tests show their answer and most useful rows first; the rest is one tap away. A part marked
// data-f is hidden there until a button with the same name is tapped (verify.css). Wider screens and paper show it all.
const sec = (id, era, title, sub, body) => `<section class="section ev-block ${era === 'fwd' ? 'fwd' : ''}" id="${id}" aria-labelledby="${id}-h">
  <div class="section-h"><div><span class="era ${era}">${era === 'fwd' ? 'Forward' : 'Historical'}</span> <h2 id="${id}-h" style="display:inline;margin-left:8px">${title}</h2></div><p>${sub}</p></div>${body}</section>`;

function holdout() {
  const r = rec.portfolio; if (!r) return '';
  const h = r.holdout;
  return sec('holdout', 'hist', 'Holdout: the last 30% of dates', `Run ${esc(r.date)} · config ${esc(r.configId)} · ${r.forced ? 'forced rerun' : 'first and only run'}`,
    `<div class="grid g-main"><div class="card"><div class="card-b flush">${perfTable([['Compass champion', h.portfolio, true], ['Aggressive (≤2× gross)', h.aggressive], ['60/40', h['60/40']], ['Equal weight', h['equal weight']], ['SPY', h.SPY]], { first: 'Holdout period' })}</div>
    <div class="verdict-line"><b>Reading:</b> best risk-adjusted return (Sharpe ${num(h.portfolio.sharpe)}) and smallest drawdown (${pct(h.portfolio.maxDD)}) of the five, not the highest raw return. One period of about two years cannot rule out luck.</div></div>
    <div class="card"><div class="card-h"><h3>Sharpe ratio</h3></div><div class="card-b">${hbars([['Compass champion', h.portfolio, 'hl'], ['Equal weight', h['equal weight']], ['Aggressive', h.aggressive], ['60/40', h['60/40']], ['SPY', h.SPY]].map(([l, m, t]) => ({ id: l, label: l, value: m.sharpe, tone: t })), { ariaLabel: 'Holdout Sharpe ratios' })}
    <div class="card-h" style="padding:0;margin-top:16px;border:0;min-height:28px"><h3>Worst drawdown</h3></div>${hbars([['Compass champion', h.portfolio, 'hl'], ['Equal weight', h['equal weight']], ['Aggressive', h.aggressive], ['60/40', h['60/40']], ['SPY', h.SPY]].map(([l, m, t]) => ({ id: l, label: l, value: m.maxDD, tone: t || 'neg' })), { fmt: (v) => `−${pct(v, 0)}`, ariaLabel: 'Holdout drawdowns' })}</div></div></div>`);
}

function backcast() {
  const r = rec.backcast; if (!r) return '';
  const b = r.results;
  return sec('backcast', 'hist', `Backcast ${esc(r.span.slice(0, 4))}–${esc(r.span.slice(-10, -6))}`, `${r.symbols} ETFs · ${esc(r.span)} · run ${esc(r.date)} · the years before any training data`,
    `<div class="grid g-main"><div class="card"><div class="card-b flush">${perfTable([['Compass champion', b.portfolio, true], ['60/40', b['60/40']], ['Equal weight', b['equal weight']], ['SPY', b.SPY]], { first: 'Including 2000–02 and 2008' })}</div>
    <div class="verdict-line"><b>Crash protection held:</b> the worst drawdown was ${pct(b.portfolio.maxDD)}, against ${pct(b['60/40'].maxDD)} for 60/40, ${pct(b['equal weight'].maxDD)} for equal weight and ${pct(b.SPY.maxDD)} for SPY.<br><b>No established risk-adjusted advantage:</b> Sharpe ${num(b.portfolio.sharpe)} against ${num(b['60/40'].sharpe)} for 60/40${r.leadVs6040 ? ` (difference ${num(r.leadVs6040.diff, 3)}, p = ${num(r.leadVs6040.p)}: could be luck)` : ''} and ${num(b['equal weight'].sharpe)} for equal weight, with lower returns (${pct(b.portfolio.cagr)} a year). It ran below its risk target with idle cash earning 0%, which is why the T-bill cash challenger exists.</div></div>
    <div class="card"><div class="card-h"><h3>Worst drawdown</h3></div><div class="card-b">${hbars([['Compass champion', b.portfolio, 'hl'], ['Equal weight', b['equal weight']], ['60/40', b['60/40']], ['SPY', b.SPY]].map(([l, m, t]) => ({ id: l, label: l, value: m.maxDD, tone: t || 'neg' })), { fmt: (v) => `−${pct(v, 0)}`, ariaLabel: 'Backcast drawdowns' })}
    <div class="card-h" style="padding:0;margin-top:16px;border:0;min-height:28px"><h3>Sharpe ratio</h3></div>${hbars([['Compass champion', b.portfolio, 'hl'], ['Equal weight', b['equal weight']], ['60/40', b['60/40']], ['SPY', b.SPY]].map(([l, m, t]) => ({ id: l, label: l, value: m.sharpe, tone: t })), { ariaLabel: 'Backcast Sharpe ratios' })}</div></div></div>`);
}

function crosscheck() {
  const r = rec.crosscheck; if (!r) return '';
  const res = Object.entries(r.results).map(([id, m]) => ({ id, name: CAT[id]?.name || id, ...m }));
  const uni = (u, title) => `<div><h4 style="margin-bottom:6px">${title} <span class="muted">(${u?.symbols?.length ?? 0})</span></h4><div style="display:flex;flex-wrap:wrap;gap:4px">${(u?.symbols || []).map((s) => `<span class="badge">${esc(s)}</span>`).join('')}</div></div>`;
  return sec('crosscheck', 'hist', `Cross-market check: ${r.tries} versions, ${r.funds} never-used funds`, `${esc(r.span)} · universe fixed ${esc(r.universeAsOf)} before anything ran · run ${esc(r.date)}`,
    `<div class="notice" style="margin-bottom:16px"><p><b>Reading.</b> The champion (${num(r.results.champion.sharpe)}) is slightly ahead of equal weight (${num(r.equalWeight.sharpe)}) with a much smaller worst drawdown (${pct(r.results.champion.maxDD)} vs ${pct(r.equalWeight.maxDD)}), but a lower return. T-bill cash scored highest (${num(r.results['tbill-cash']?.sharpe)}). Every version's verdict is "Likely overfit" once all ${r.tries} tries are counted: the luck-adjusted Sharpe of the best is ${num(Math.max(...res.map((x) => x.haircutSharpe)))}. Nothing is proven, and no version is promoted on this result.</p></div>
    ${foldBtn('funds', `Which funds: ${rec.universe?.symbols?.length ?? 0} used, ${r.funds} never used`, 'Hide the fund lists')}
    <div class="card" data-f="funds" style="margin-bottom:16px"><div class="card-b grid g2">${uni(rec.universe, 'Research universe: settings were chosen here')}${uni(rec.crossUniverse, 'Cross-market universe: never used for anything else')}</div></div>
    <div class="grid g-main"><div class="card"><div class="card-h"><h3>Sharpe ratio by version</h3><div class="tools"><span class="small-note">${touchFirst() ? 'Tap' : 'Click'} a bar for details</span></div></div><div class="card-b">${hbars(res.slice().sort((a, b) => b.sharpe - a.sharpe).map((m) => ({ id: m.id, label: m.name, value: m.sharpe, tone: m.id === 'champion' ? 'hl' : '' })), { refLine: { value: r.equalWeight.sharpe, label: 'Equal weight' }, interactive: true, ariaLabel: 'Cross-market Sharpe by version' })}
    <div class="legend" style="margin-top:10px"><span><i style="background:var(--blue)"></i>Champion</span><span><i style="background:var(--line2)"></i>Challengers and ablations</span><span><i style="border-left:2px dashed var(--muted);width:0;height:10px;border-radius:0"></i>Equal weight of the ${r.funds} funds: ${num(r.equalWeight.sharpe)}</span></div>${foldBtn('rows', `Show all ${res.length} versions`, 'Show fewer versions')}</div></div>
    <div class="card" id="ccDetail" data-f="detail" aria-live="polite"></div></div>
    ${tableRoles(`<div class="tablewrap fit-b" style="margin-top:16px"><table class="cardtable fit wide fit-6" id="ccTable"><thead><tr><th data-sort="name" scope="col">Version</th><th class="n" data-sort="sharpe" scope="col">Sharpe</th><th class="n" data-sort="cagr" scope="col">Return / yr</th><th class="n" data-sort="vol" scope="col">Volatility</th><th class="n" data-sort="maxDD" scope="col">Worst drawdown</th><th class="n" data-sort="haircutSharpe" scope="col">After ${r.tries} tries</th><th class="n" data-sort="score" scope="col">Score</th><th scope="col">Compass verdict</th></tr></thead><tbody></tbody>
    <tfoot><tr class="me"><td>Equal weight (reference)</td><td class="n">${num(r.equalWeight.sharpe)}</td><td class="n">${pct(r.equalWeight.cagr)}</td><td class="n">${pct(r.equalWeight.vol)}</td><td class="n">−${pct(r.equalWeight.maxDD)}</td><td class="n">—</td><td class="n">—</td><td></td></tr></tfoot></table></div>`)}
    ${foldBtn('rows', `Show all ${res.length} versions`, 'Show fewer versions')}`);
}

// Drawn at the card's real width: on a phone each rule's name sits above its line, so nothing shrinks to unreadable.
let zooNarrow = null;
function zooSvg(avail) {
  const z = rec.zoo, narrow = avail < 560; zooNarrow = narrow;
  const rows = z.rows.slice().sort((a, b) => b.sharpe - a.sharpe);
  const W = Math.round(Math.min(avail, 760)), rowH = narrow ? 42 : 24, top = narrow ? 28 : 16, H = rows.length * rowH + top + 18;
  const L = narrow ? 6 : 220, R = W - (narrow ? 92 : 60), max = Math.max(...rows.map((r) => r.sharpe)) * 1.08;
  const X = (v) => L + (v / max) * (R - L);
  return `<svg ${animAttr($('#zoo .card-b svg'))} viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;display:block" role="group" aria-label="Reported Sharpe versus Sharpe after the luck correction for each textbook strategy">
    ${[0, 0.25, 0.5, 0.75, 1].filter((t) => t <= max).map((t) => `<line x1="${X(t)}" x2="${X(t)}" y1="6" y2="${H - 22}" stroke="var(--grid)"/><text x="${X(t)}" y="${H - 6}" text-anchor="middle" font-size="11" fill="var(--muted)" font-family="var(--mono)">${t.toFixed(2)}</text>`).join('')}
    ${rows.map((r, i) => { const y = top + i * rowH; return `<g class="zrow" data-i="${z.rows.indexOf(r)}" tabindex="0" role="button" aria-label="${esc(r.name)} ${num(r.sharpe)} → ${num(r.cut)}" style="cursor:pointer;--i:${i}">
      <rect x="0" y="${y - (narrow ? 26 : 11)}" width="${W}" height="${rowH - 2}" rx="4" fill="transparent" class="zhit"/>
      <text x="${narrow ? L : L - 12}" y="${narrow ? y - 9 : y + 4}" text-anchor="${narrow ? 'start' : 'end'}" font-size="12" fill="var(--text2)" font-family="var(--sans)">${esc(r.name)}</text>
      <line class="ch-bar ch-r ch-follow" x1="${X(r.cut)}" x2="${X(r.sharpe)}" y1="${y}" y2="${y}" stroke="var(--line2)" stroke-width="2"/>
      <circle class="ch-dot" cx="${X(r.sharpe)}" cy="${y}" r="5" fill="var(--neu)"/><circle class="ch-slide" style="--dx:${(X(r.sharpe) - X(r.cut)).toFixed(1)}px" cx="${X(r.cut)}" cy="${y}" r="5" fill="var(--blue)"/>
      <text class="ch-label" x="${X(r.sharpe) + 10}" y="${y + 4}" font-size="11" fill="var(--muted)" font-family="var(--mono)">${num(r.sharpe)} → ${num(r.cut)}</text></g>`; }).join('')}
  </svg>`;
}
const zooAvail = () => { const cb = $('#zoo .card-b'); return Math.max(260, cb ? cb.clientWidth - 32 : ($('#sections')?.clientWidth || 900) - 56); };
function zoo() {
  const z = rec.zoo; if (!z?.rows?.length) return '';
  const svg = zooSvg(zooAvail());
  return sec('zoo', 'hist', `Strategy zoo: ${z.tries} textbook rules, ${z.passed} pass`, `${esc(z.data)} · ${z.costBps} bps costs · run ${esc(z.date)} with <code>${esc(z.command)}</code>`,
    `<div class="grid g-main"><div class="card"><div class="card-h"><h3>Sharpe as reported → after correcting for ${z.tries} tries</h3><div class="tools"><div class="legend"><span><i style="background:var(--neu);border-radius:50%"></i>Reported</span><span><i style="background:var(--blue);border-radius:50%"></i>Luck-adjusted</span></div></div></div><div class="card-b">${svg}</div></div>
    <div class="card" id="zooDetail" aria-live="polite"></div></div>
    <p class="small-note" style="margin-top:8px">${esc(z.note || '')} ${esc(z.reference ? `Reference: ${z.reference}.` : '')}</p>`);
}

// ---------- the backtest's shortcuts (experiment A-003) ----------
// Drawn at the card's real width, like the zoo: on a phone each variant's name sits above its line.
const SC_NAMES = { 'as-tested': 'As tested', drift: 'Real holdings', 'next-day': 'Trades the next day', realistic: 'Both together', 'realistic-10': 'Both, at 10 bps costs', 'realistic-20': 'Both, at 20 bps costs', 'realistic-tbills': 'Both, idle cash in T-bills' };
const scName = (v) => SC_NAMES[v.id] || v.id;
// Rounded half away from zero first, as the experiment log rounds (toFixed alone turns a stored 0.045 into 0.04).
const d2 = (x) => { const r = Math.sign(x) * Math.round(Math.abs(x) * 100) / 100; return r === 0 ? '0.00' : snum(r); };
let scNarrow = null;
function scSvg(avail) {
  const rows = rec.shortcuts.variants.filter((v) => v.vsAsTested), narrow = avail < 560; scNarrow = narrow;
  const W = Math.round(Math.min(avail, 760)), rowH = narrow ? 46 : 32, top = narrow ? 40 : 30, H = rows.length * rowH + top + 20;
  const L = narrow ? 8 : 210, R = W - (narrow ? 14 : 64);
  const lo = Math.min(-0.15, ...rows.map((r) => r.vsAsTested.min)) - 0.01, hi = Math.max(0.05, ...rows.map((r) => r.vsAsTested.max)) + 0.01;
  const X = (v) => L + ((v - lo) / (hi - lo)) * (R - L);
  const ticks = [-0.15, -0.1, -0.05, 0, 0.05].filter((t) => t >= lo && t <= hi);
  return `<svg ${animAttr($('#shortcuts .card-b svg'))} viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" style="width:100%;height:auto;display:block;overflow:visible" role="img" aria-label="Change in the champion's Sharpe ratio from the version every test measured, averaged over 21 rebalance calendars, with the lowest and highest calendar: ${rows.map((r) => `${scName(r)} ${d2(r.vsAsTested.mean)}, ${d2(r.vsAsTested.min)} to ${d2(r.vsAsTested.max)}`).join('; ')}.">
    ${ticks.map((t) => `<line x1="${X(t)}" x2="${X(t)}" y1="${top - 14}" y2="${H - 22}" stroke="${t === 0 ? 'var(--muted)' : 'var(--grid)'}" ${t === 0 ? 'stroke-dasharray="4 3"' : ''}/><text x="${X(t)}" y="${H - 6}" text-anchor="middle" font-size="11" fill="var(--muted)" font-family="var(--mono)">${t === 0 ? '0' : snum(t)}</text>`).join('')}
    <text x="${X(0)}" y="${top - 18}" text-anchor="middle" font-size="11" fill="var(--muted)" font-family="var(--sans)">As tested</text>
    ${rows.map((r, i) => { const y = top + i * rowH + (narrow ? 14 : 8), m = r.vsAsTested; const o = X(m.max) - X(m.min) > 0.5 ? ((X(m.mean) - X(m.min)) / (X(m.max) - X(m.min))) * 100 : 50; return `<g style="--i:${i}"><title>${esc(`${scName(r)}: ${d2(m.mean)} on average; ${d2(m.min)} to ${d2(m.max)} across the 21 calendars`)}</title>
      <text x="${narrow ? L : L - 14}" y="${narrow ? y - 13 : y + 4}" text-anchor="${narrow ? 'start' : 'end'}" font-size="12" fill="var(--text2)" font-family="var(--sans)">${esc(scName(r))}</text>
      <line class="ch-bar ch-after" style="--o:${o.toFixed(1)}%" x1="${X(m.min)}" x2="${X(m.max)}" y1="${y}" y2="${y}" stroke="var(--line2)" stroke-width="3" stroke-linecap="round"/>
      <circle class="ch-slide" style="--dx:${(X(0) - X(m.mean)).toFixed(1)}px" cx="${X(m.mean)}" cy="${y}" r="5.5" fill="var(--blue)" stroke="var(--raised)" stroke-width="2"/>
      <text class="ch-label" x="${narrow ? R : Math.max(X(m.max), X(0)) + 10}" y="${narrow ? y - 13 : y + 4}" text-anchor="${narrow ? 'end' : 'start'}" font-size="11" fill="var(--text2)" font-family="var(--mono)">${d2(m.mean)}</text></g>`; }).join('')}
  </svg>`;
}
const scAvail = () => { const cb = $('#shortcuts .card-b'); return Math.max(260, cb ? cb.clientWidth - 32 : ($('#sections')?.clientWidth || 900) - 56); };
function shortcuts() {
  const z = rec.shortcuts; if (!z?.variants?.length) return '';
  const by = Object.fromEntries(z.variants.map((v) => [v.id, v])), a = by['as-tested'], real = by.realistic, c20 = by['realistic-20'];
  if (!a || !real || !c20) return '';
  const met = z.expectations?.filter((e) => e.met).length ?? 0;
  return sec('shortcuts', 'hist', 'Shortcuts: does the backtest flatter itself?', `Experiment A-003 · ${esc(z.funds)} funds, training years ${esc(z.span)} · every version on all ${esc(z.calendars)} rebalance calendars · run ${esc(z.date)}`,
    `<p class="ev-lede">Every test so far held each fund at a fixed share of the book between rebalances and traded at the same close it decided on, paying 5 basis points a trade. A real account's holdings move with prices, and its orders go in the next day. This test ran the champion both ways, on all ${esc(z.calendars)} possible rebalance calendars so calendar luck cancels out.</p>
    <div class="grid g-main"><div class="card"><div class="card-h"><h3>Change in Sharpe from the version every test measured</h3><div class="tools"><div class="legend"><span><i style="background:var(--blue);border-radius:50%"></i>Average of ${esc(z.calendars)} calendars</span><span><i style="background:var(--line2);height:3px"></i>Lowest to highest</span></div></div></div><div class="card-b">${scSvg(scAvail())}</div></div>
    <div class="card"><div class="card-h"><h3>What it shows</h3><div class="tools"><span class="badge pos">${met} of ${z.expectations?.length ?? 4} predictions met</span></div></div><div class="card-b"><dl class="kv"><dt>Sharpe as tested</dt><dd>${num(a.sharpe.mean)}</dd><dt>Real holdings, next-day trades</dt><dd>${num(real.sharpe.mean)}</dd><dt>Return a year, as tested</dt><dd>${pct(a.cagr.mean)}</dd><dt>Return a year, real holdings</dt><dd>${pct(real.cagr.mean)}</dd><dt>With costs of 20 bps</dt><dd>${num(c20.sharpe.mean)}</dd><dt>Trades a year</dt><dd>${num(a.turnover.mean, 1)}× the book</dd></dl>
    <p class="small-note" style="margin:12px 0 0">Sharpe and return are averages over the ${esc(z.calendars)} calendars. Calendar luck alone moves a single calendar's Sharpe by up to 0.17 (A-001).</p></div></div></div>
    ${tableRoles(`<div class="tablewrap fit-b" style="margin-top:16px"><table class="cardtable fit wide fit-6" id="scTable"><thead><tr><th scope="col">Version</th><th class="n" scope="col">Sharpe, its own calendar</th><th class="n" scope="col">Average of ${esc(z.calendars)}</th><th class="n" scope="col">vs as tested</th><th class="n" scope="col">Lowest to highest</th><th class="n" scope="col">Return / yr</th><th class="n" scope="col">Worst drawdown</th></tr></thead><tbody>
    ${z.variants.map((v) => `<tr${v.id === 'as-tested' ? ' class="me"' : ''}><td>${esc(scName(v))}</td><td class="n">${num(v.sharpe.cal0)}</td><td class="n">${num(v.sharpe.mean)}</td><td class="n">${v.vsAsTested ? d2(v.vsAsTested.mean) : '—'}</td><td class="n">${v.vsAsTested ? `${d2(v.vsAsTested.min)} to ${d2(v.vsAsTested.max)}` : '—'}</td><td class="n">${pct(v.cagr.mean)}</td><td class="n">−${pct(v.maxDD.mean)}</td></tr>`).join('')}
    </tbody></table></div>`)}
    <p class="small-note" style="margin-top:8px">Return and worst drawdown are averages over the ${esc(z.calendars)} calendars. On the champion's own calendar the worst drawdown was ${pct(a.maxDD.cal0)}.</p>
    <div class="notice" style="margin-top:12px"><p><b>Reading.</b> The shortcuts flatter the champion very little: with real holdings and next-day trading together its average Sharpe is ${num(real.sharpe.mean)} against ${num(a.sharpe.mean)}, a gap far smaller than calendar luck. Trading costs matter more: at 20 basis points a trade instead of 5, the Sharpe falls to ${num(c20.sharpe.mean)}. Earning T-bill interest on idle cash, which every test leaves out, about cancels the shortcuts that flatter. Training-era data only, with no holdout years. The predictions and what would follow from each result were published before it ran, and nothing was changed or chosen because of it.</p></div>`);
}

// ---------- new ideas tried on the training years (experiments A-007 to A-012) ----------
const IDEAS = {
  'cluster-fix': ['Fixed grouping', 'Repair a flaw in how similar funds are grouped.', 'It never came up with these funds, so nothing changed.'],
  'vol-buffer': ['Buffer by jumpiness', 'Skip bigger changes in jumpy funds, smaller ones in quiet funds.', 'A better Sharpe, but it was meant to trade less and traded more. The rule fixed beforehand said drop it.'],
  'dd-brake': ['Loss brake', 'Cut the whole book after a 10% fall of its own.', 'Almost no difference, but it met its rule, so unseen days will judge it.'],
  'eigen-parity': ['Eigenrisk parity', 'From physics: clean the noise out of how funds move together, then spread risk evenly over the independent movements left.', 'The same Sharpe with a deeper worst drop and more trading.'],
  'qubo-select': ['Quantum-style selection', 'Hold only half the funds, picked by the yes-or-no puzzle that quantum computers are given. Solved here on an ordinary computer.', 'Worse on almost every calendar: fewer funds means less spreading of risk.'],
  'cut-only': ['Cut-only overlay', 'Let the risk control shrink the book, never enlarge it.', 'Much smaller drops, but a lower return and too small a gain in Sharpe to pass.'],
};
const p1 = (x) => pct(Math.round(x * 1000 + 1e-6) / 1000); // rounded half up, as the experiment log rounds
function ideas() {
  const rows = [[rec.challengers, 'champion'], [rec.quantum, 'equal-partial']].flatMap(([r, base]) => {
    const b = r?.variants?.find((v) => v.id === base); if (!b) return [];
    return r.variants.filter((v) => v.vs === base && IDEAS[v.id]).map((v) => ({ v, b, n: r.calendars, kept: Object.entries(r.decisions).some(([, x]) => x.id === v.id && x.register) || (r === rec.challengers && v.id === 'dd-brake' && r.decisions['A-009']?.register) }));
  });
  if (!rows.length) return '';
  const kept = rows.filter((r) => r.kept).length, r0 = rec.quantum || rec.challengers;
  return sec('ideas', 'hist', `New ideas: ${rows.length} tried, ${kept} kept for the forward record`, `Experiments A-007 to A-012 · training years ${esc(r0.span)} · average of ${esc(r0.calendars)} rebalance calendars · run ${esc(r0.date)}`,
    `<p class="ev-lede">Each idea, and the rule for keeping it, was written down before it ran, and each ran once. Two come from quantum and physics research on portfolios. They need no quantum computer: with ${esc(r0.funds)} funds an ordinary one solves the same puzzle.</p>
    ${tableRoles(`<div class="tablewrap fit-b"><table class="cardtable fit wide fit-6" id="ideasTable"><thead><tr><th scope="col">Idea</th><th class="n" scope="col">Sharpe</th><th class="n" scope="col">Better on</th><th class="n" scope="col">Return / yr</th><th class="n" scope="col">Worst drawdown</th><th scope="col">Outcome</th></tr></thead><tbody>
    ${rows.map(({ v, b, n, kept: k }) => `<tr><td style="white-space:normal;min-width:200px"><b>${esc(IDEAS[v.id][0])}</b><br><span class="muted">${esc(IDEAS[v.id][1])} ${esc(IDEAS[v.id][2])}</span></td><td class="n">${num(v.sharpe.mean)} vs ${num(b.sharpe.mean)}</td><td class="n">${esc(v.betterOn)} of ${esc(n)}</td><td class="n">${p1(v.cagr.mean)} vs ${p1(b.cagr.mean)}</td><td class="n">−${pct(v.maxDD.mean, 2)} vs −${pct(b.maxDD.mean, 2)}</td><td><span class="badge${k ? ' pos' : ''}">${k ? 'Kept for testing' : 'Dropped'}</span></td></tr>`).join('')}
    </tbody></table></div>`)}
    <div class="notice" style="margin-top:12px"><p><b>Reading.</b> No idea here is shown to be better. The second number in each pair is what the idea was compared with: the champion for the first three, and for the last three the best version found on these years so far (${esc(CAT['equal-partial'].name)}). "Kept" only means it is followed on days nobody has seen. Dropped ideas still count as tries, which raises the bar for every version.</p></div>`);
}

// ---------- forward health checks (health.js, rule health-1) ----------
function healthCard(p) {
  const h = healthCheck(p);
  return `<div class="card" id="health" style="margin-top:16px"><div class="card-h"><h3>Is the champion behaving as its training years said?</h3><div class="tools"><span class="badge">Rule ${esc(h.rule)}</span></div></div><div class="card-b">
    <ul class="hchecks">${h.checks.map((c) => `<li><h4>${esc(c.title)}</h4><span class="badge ${esc(c.tone)}">${esc(c.status)}</span><p${c.tone === 'warn' || c.tone === 'neg' ? '' : ' data-f="checks"'}>${esc(c.text)}</p></li>`).join('')}</ul>
    ${foldBtn('checks', 'What each check measured', 'Hide the detail')}
    <p class="small-note" data-f="checks" style="margin:14px 0 0">The bands were fixed on ${esc(new Date(`${HEALTH_RULE.declared}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }))}, before the record booked a single return day, from the champion's training years (A-003). They describe the record; they never change a book.</p></div></div>`;
}

function paper() {
  const p = rec.paper; if (!p) return sec('paper', 'fwd', 'Forward paper record', 'Not available', '<div class="card"><div class="unavail"><strong>The paper record could not be loaded.</strong></div></div>');
  const E = p.entries || [], last = E.at(-1), days = bookedDays(E);
  const rows = Object.entries(p.books || {}).map(([id, def]) => {
    const eq = last?.books?.[id]?.equity;
    const s = CAT[id], st = s ? statusOf(s, { paper: p }) : { label: 'Benchmark', tone: 'neu', why: '' };
    return { id, def, n: bookedDays(E, id), eq, st, name: s?.name || id };
  });
  const bm = last?.books?.['60-40']?.equity;
  const line = (id) => E.map((e) => (e.books?.[id]?.equity ?? null));
  const chart = E.length > 2 ? lineSvg([{ values: line('champion').map((v) => (v == null ? null : v - 1)), color: 'var(--blue)', width: 2 }, { values: line('60-40').map((v) => (v == null ? null : v - 1)), color: 'var(--neu)', dash: true }], { zero: 0, fmtY: (v) => spct(v), ariaLabel: 'Forward paper equity: champion against 60/40' })
    : `<div class="unavail"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg><strong>${days} trading day${days === 1 ? '' : 's'} booked so far</strong><p>The equity chart appears after the first few trading days. Every weekday after the US close a GitHub Action books one new day for every version and commits it, chained to the day before.</p></div>`;
  return sec('paper', 'fwd', 'Forward paper record', `Since ${esc(p.started)} · ${days} trading day${days === 1 ? '' : 's'} · genesis <code>${esc(p.genesis)}</code> · paper only, no real orders`,
    `${paperLagNotice(p).replace('<div class="notice warn"', '<div class="notice warn" style="margin-bottom:12px"')}<div class="notice" style="margin-bottom:12px;border-left-color:var(--pos)"><p><b>This is the only evidence that cannot have been fitted.</b> <span data-f="how">Each day is booked after the close and committed to GitHub with a timestamp, with the backtest's own accounting, trading costs included. A book is judged by Compass Verify only after ${MIN_PAPER_DAYS} trading days, counting every version as a try. Until then the honest status is "Insufficient observations".</span></p>${foldBtn('how', 'How it is recorded', 'Hide')}</div>
    <div class="grid g-main ev-paper"><div class="card"><div class="card-h"><h3>Champion vs 60/40</h3><div class="tools"><span class="era fwd">Forward</span></div></div><div class="card-b">${chart}</div></div>
    <div class="card"><div class="card-h"><h3>Latest day</h3></div><div class="card-b"><dl class="kv"><dt>Date</dt><dd>${esc(last?.date || '—')}</dd>${last?.days > 1 ? `<dt>Covers</dt><dd>${last.days} trading days at once, so it is not counted as a day</dd>` : ''}<dt>Champion total</dt><dd>${spct((last?.books?.champion?.equity ?? 1) - 1, 2)}</dd><dt>60/40 total</dt><dd>${bm == null ? '—' : spct(bm - 1, 2)}</dd><dt>Books tracked</dt><dd>${rows.length}</dd><dt>Days to first verdict</dt><dd>${Math.max(0, MIN_PAPER_DAYS - days)}</dd><dt>Days to first promotion review</dt><dd>${Math.max(0, PROMOTION.reviewEvery - days)}</dd></dl></div></div></div>
    ${healthCard(p)}
    ${tableRoles(`<div class="tablewrap fit-b" style="margin-top:16px"><table class="cardtable fit wide fit-paper" id="paperTable"><thead><tr><th scope="col">Version</th><th scope="col">Description</th><th scope="col">Since</th><th class="n" scope="col">Days booked</th><th class="n" scope="col">Total</th><th class="n" scope="col">vs 60/40</th><th scope="col">Status</th></tr></thead><tbody>
    ${rows.map((r) => `<tr${r.id === 'champion' ? ' class="me"' : r.id === '60-40' ? '' : ' data-f="books"'}><td>${CAT[r.id] ? `<a href="/lab.html#${esc(r.id)}">${esc(r.name)}</a>` : esc(r.name)}</td><td class="muted" style="white-space:normal;min-width:220px">${esc(r.def.label)}</td><td class="mono">${esc(r.def.since || p.started)}</td><td class="n">${r.n}</td><td class="n">${r.eq == null ? '—' : spct(r.eq - 1, 2)}</td><td class="n">${r.eq == null || bm == null || r.id === '60-40' ? '—' : spct(r.eq - bm, 2)}</td><td>${badge(r.st)}</td></tr>`).join('')}
    </tbody></table></div>`)}
    ${foldBtn('books', `Show all ${rows.length} books`, 'Show fewer books')}
    <p class="small-note" style="margin-top:8px">Totals over a few days are noise, shown only so the record is complete. Challengers registered later join the record on their own start date.</p>
    ${foldBtn('rule', 'How a challenger could replace the champion', 'Hide the promotion rule')}
    <div class="notice" data-f="rule" style="margin-top:16px"><p><b>How a challenger could replace the champion.</b> The rule was fixed on ${esc(new Date(`${PROMOTION.declared}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }))}, before the record had a single forward day. Once a year (every ${PROMOTION.reviewEvery} booked trading days), each challenger is compared with the champion on the days both were running. It qualifies only if it did better by more than luck can explain, after counting every challenger and every yearly look, and its worst fall was no more than ${Math.round(PROMOTION.maxExtraDrawdown * 100)} points deeper. Each review reads only its own year, so checking again later can't change the answer. A small lead would take decades to prove, so not being promoted means not proven, not worse. The rule recommends; a person decides, and the decision is recorded. Benchmarks, the ablation, the borrowing version and the one that only adds interest on idle cash are never candidates.</p></div>`);
}

// ---------- the short answers, at the top ----------
// One line and one word for each test, worked out from the same records as the sections below, so they can't disagree.
function showAnswers() {
  const out = answers(rec);
  $$('#evAns li').forEach((li) => {
    const { text, word, tone } = out[li.dataset.test] || { text: 'This result could not be loaded.', word: 'Not available', tone: 'warn' }, tag = li.querySelector('.badge');
    li.querySelector('p').textContent = text; tag.textContent = word; if (tone) tag.classList.add(tone);
    if (!document.getElementById(li.dataset.test)) li.querySelector('a').removeAttribute('href');
  });
}

timeline();
$('#sections').innerHTML = [holdout(), backcast(), crosscheck(), zoo(), shortcuts(), ideas(), paper()].join('');
showAnswers();
// Now that the cards exist, redraw the zoo and shortcuts charts at their cards' real widths (up to the 760 they are
// drawn for), before the first paint, so neither is shown smaller than drawn with its words shrunk below 11px.
const drawnW = (svg) => svg.viewBox.baseVal.width;
const fits = (svg, a) => Math.abs(Math.min(a, 760) - drawnW(svg)) < 24;
for (const [id, draw, avail] of [['#zoo', zooSvg, zooAvail], ['#shortcuts', scSvg, scAvail]]) {
  const s0 = $(`${id} .card-b svg`); if (s0 && !fits(s0, avail())) s0.outerHTML = draw(avail());
}
// Section bar: a link for each test that was published; the one being read is marked as you scroll.
$$('#evToc a').forEach((a) => { if (!document.getElementById(a.dataset.id)) a.remove(); });
// Where the links run past the bar's edge (a phone, a tablet), that edge fades, so no name is cut off flat and it shows
// there is more to scroll to.
{ const row = $('#evToc .ev-toc-in'), edges = () => { const end = row.scrollWidth - row.clientWidth; row.classList.toggle('more-l', row.scrollLeft > 2); row.classList.toggle('more-r', row.scrollLeft < end - 2); };
  row.addEventListener('scroll', edges, { passive: true }); addEventListener('resize', edges); edges(); document.fonts?.ready.then(edges); }
if ('IntersectionObserver' in window) {
  const links = $$('#evToc a'), row = $('#evToc .ev-toc-in');
  // Marks the test being read. On a narrow screen the bar scrolls sideways, so its link is brought to the middle.
  const mark = (id) => {
    let cur = null;
    links.forEach((a) => { if (a.dataset.id === id) { a.setAttribute('aria-current', 'location'); cur = a; } else a.removeAttribute('aria-current'); });
    if (!cur || row.scrollWidth <= row.clientWidth) return;
    const left = row.scrollLeft + cur.getBoundingClientRect().left - row.getBoundingClientRect().left - (row.clientWidth - cur.offsetWidth) / 2;
    row.scrollTo({ left, behavior: reduced() ? 'auto' : 'smooth' }); // a jump with reduced motion or the Reduce motion switch
  };
  const spy = new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) mark(e.target.id); }, { rootMargin: '-30% 0px -65% 0px' });
  links.forEach((a) => spy.observe(document.getElementById(a.dataset.id)));
  // Out of the way while reading down; back as soon as you scroll up, which is when you want to jump.
  let lastY = scrollY; const bar = $('#evToc');
  addEventListener('scroll', () => { const y = scrollY, d = y - lastY; if (Math.abs(d) < 6) return; bar.classList.toggle('tuck', d > 0 && bar.getBoundingClientRect().top <= parseFloat(getComputedStyle(bar).top) + 1 && !bar.contains(document.activeElement)); lastY = y; }, { passive: true });
  // The last test can be too short to reach the marker line: at the bottom of the page it is the one being read.
  // Its link is brought into view as well (it was marked but could stay past the bar's edge on a phone).
  addEventListener('scroll', () => { const last = links.at(-1); if (innerHeight + scrollY >= document.documentElement.scrollHeight - 4 && !last.hasAttribute('aria-current')) mark(last.dataset.id); }, { passive: true });
}

// cross-market interactions
const cc = rec.crosscheck;
if (cc) {
  const rows = Object.entries(cc.results).map(([id, m]) => ({ id, name: CAT[id]?.name || id, ...m }));
  const tbody = $('#ccTable tbody');
  const top = new Set(['champion', ...rows.slice().sort((a, b) => b.sharpe - a.sharpe).slice(0, 3).map((m) => m.id)]);
  $$('#crosscheck .hb.btnrow').forEach((b) => { if (!top.has(b.dataset.id)) b.dataset.f = 'rows'; });
  const opened = () => ($('#crosscheck [data-fold="rows"][aria-expanded="true"]') ? ' class="shown"' : '');
  const render = () => { tbody.innerHTML = tableRoles(rows.map((m) => `<tr data-row="${esc(m.id)}"${m.id === 'champion' ? ' class="me"' : ` data-f="rows"${opened()}`}><td>${esc(m.name)}</td><td class="n">${num(m.sharpe)}</td><td class="n">${pct(m.cagr)}</td><td class="n">${pct(m.vol)}</td><td class="n">−${pct(m.maxDD)}</td><td class="n">${num(m.haircutSharpe)}</td><td class="n">${m.score}</td><td><span class="pill ${m.verdict === 'Likely overfit' ? 'overfit' : 'neutral'}">${esc(m.verdict)}</span></td></tr>`).join('')); };
  rows.sort((a, b) => b.sharpe - a.sharpe); render();
  // Sorting moves each row from where it was to its new place, so the eye can follow a strategy up or down the table.
  const rowKey = (tr) => tr.dataset.row;
  sortable($('#ccTable'), rows, (r, k) => (k === 'name' ? r.name : -r[k] * (k === 'maxDD' || k === 'vol' ? -1 : 1)), () => {
    const before = positions($$('#ccTable tbody tr'), rowKey);
    render();
    glide($$('#ccTable tbody tr'), rowKey, before, { fadeNew: false });
  });
  let ccShown = null;
  const show = (id) => {
    const m = rows.find((r) => r.id === id), s = CAT[id];
    $$('#crosscheck .hb.btnrow').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.id === id)));
    if (id === ccShown) return;
    const first = ccShown == null; ccShown = id;
    swap($('#ccDetail'), () => { $('#ccDetail').innerHTML = `<div class="card-h"><h3>${esc(m.name)}</h3><div class="tools"><span class="pill ${m.verdict === 'Likely overfit' ? 'overfit' : 'neutral'}">${esc(m.verdict)}</span></div></div><div class="card-b"><p class="muted" style="font-size:.8125rem">${esc(s?.description || '')}</p>
      <dl class="kv"><dt>Sharpe</dt><dd>${num(m.sharpe)}</dd><dt>vs equal weight</dt><dd>${snum(m.sharpe - cc.equalWeight.sharpe)}</dd><dt>Luck-adjusted (${cc.tries} tries)</dt><dd>${num(m.haircutSharpe)}</dd><dt>Return / yr</dt><dd>${pct(m.cagr)}</dd><dt>Volatility</dt><dd>${pct(m.vol)}</dd><dt>Worst drawdown</dt><dd>−${pct(m.maxDD)}</dd><dt>Skill score</dt><dd>${m.score} / 100</dd></dl>
      ${s ? `<p class="ev-go" style="margin:12px 0 0"><a href="/lab.html#${esc(id)}">Research page →</a> · <a href="/backtest.html?v=${esc(id)}">Backtest →</a></p>` : ''}</div>`; }, { instant: first });
  };
  $('#crosscheck').addEventListener('click', (e) => {
    const id = e.target.closest('.hb.btnrow')?.dataset.id ?? e.target.closest('tr[data-row]')?.dataset.row;
    if (!id) return;
    $('#ccDetail').classList.add('shown'); show(id); // on a phone the card appears once a version is picked
  });
  show('champion');
}
// zoo interactions
if (rec.zoo?.rows?.length) {
  const z = rec.zoo;
  let zShown = null;
  const show = (i) => {
    const r = z.rows[i];
    $$('#zoo .zrow .zhit').forEach((h) => h.setAttribute('fill', 'transparent'));
    const g = $(`#zoo .zrow[data-i="${i}"] .zhit`); if (g) g.setAttribute('fill', 'rgba(159,215,255,.08)');
    // The same row again (a resize redraws the chart and re-marks it): the card below stays as it is.
    if (i === zShown) return;
    const first = zShown == null; zShown = i;
    swap($('#zooDetail'), () => { $('#zooDetail').innerHTML = `<div class="card-h"><h3>${esc(r.name)}</h3><div class="tools">${r.verdict ? `<span class="pill ${/overfit|Under/.test(r.verdict) ? 'overfit' : 'neutral'}">${esc(r.verdict)}</span>` : '<span class="badge">Not Verified or Promising</span>'}</div></div><div class="card-b">
      <dl class="kv"><dt>Sharpe as reported</dt><dd>${num(r.sharpe)}</dd><dt>After ${z.tries} tries</dt><dd>${num(r.cut)}</dd><dt>Haircut</dt><dd>${r.sharpe > 0 ? pct(1 - r.cut / r.sharpe, 0) : '—'}</dd>
      ${r.oos != null ? `<dt>Out-of-sample Sharpe</dt><dd>${num(r.oos)}</dd>` : ''}${r.maxDD != null ? `<dt>Worst drawdown</dt><dd>−${pct(r.maxDD)}</dd>` : ''}${r.score != null ? `<dt>Skill score</dt><dd>${r.score}</dd>` : ''}</dl>
      ${r.verdict == null ? '<p class="small-note" style="margin:12px 0 0">This run saved only the two Sharpe ratios. None of the rules earned "Verified" or "Promising". The next run of <code>npm run zoo</code> records the full report for each rule here.</p>' : ''}
      ${r.flags?.length ? `<p class="small-note">Flags: ${r.flags.map(esc).join(', ')}</p>` : ''}</div>`; }, { instant: first });
  };
  $('#zoo').addEventListener('click', (e) => { const g = e.target.closest('.zrow'); if (g) show(Number(g.dataset.i)); });
  $('#zoo').addEventListener('keydown', (e) => { const g = e.target.closest('.zrow'); if (g && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); show(Number(g.dataset.i)); } });
  show(z.rows.indexOf(z.rows.slice().sort((a, b) => b.sharpe - a.sharpe)[0]));
  let zT = 0; addEventListener('resize', () => { clearTimeout(zT); zT = setTimeout(() => {
    const a = zooAvail(), cur = $('#zoo .card-b svg'); if (!cur || ((a < 560) === zooNarrow && fits(cur, a))) return;
    const sel = $('#zoo .zrow .zhit[fill^="rgba"]')?.closest('.zrow')?.dataset.i;
    $('#zoo .card-b svg').outerHTML = zooSvg(a); if (sel != null) show(Number(sel));
  }, 150); });
}
// shortcuts chart: redrawn at the card's width when the layout changes between phone and wider screens
if (rec.shortcuts?.variants?.length) {
  let sT = 0; addEventListener('resize', () => { clearTimeout(sT); sT = setTimeout(() => {
    const svg = $('#shortcuts .card-b svg'), a = scAvail(); if (!svg) return;
    if ((a < 560) === scNarrow && fits(svg, a)) return;
    svg.outerHTML = scSvg(a);
  }, 150); });
}
wireFolds($('#sections'));
// A link to the plain-words guide (from the search palette) opens it as well as scrolling to it.
function toHash() { const el = location.hash && document.getElementById(location.hash.slice(1)); if (!el) return; if (el.tagName === 'DETAILS') el.open = true; el.scrollIntoView(); }
toHash();
addEventListener('hashchange', toHash);
window.__pageReady = true;

// A table wider than its card scrolls sideways: make it reachable and announced for keyboard and screen-reader users.
{ const fit = () => document.querySelectorAll('#sections .tablewrap').forEach((w) => { const wide = w.scrollWidth > w.clientWidth + 1; w.classList.toggle('scrolls', wide); if (wide) { w.tabIndex = 0; w.setAttribute('role', 'region'); w.setAttribute('aria-label', 'Table, scrolls sideways'); } else { w.removeAttribute('tabindex'); w.removeAttribute('role'); w.removeAttribute('aria-label'); } });
  addEventListener('resize', fit); document.fonts?.ready.then(fit); setTimeout(fit, 600); setTimeout(fit, 2000); }
