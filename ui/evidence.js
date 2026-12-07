// The Evidence: every one-shot test and the forward paper record, read from the published research records.
import { mountShell } from './shell.js';
import { $, $$, esc, num, snum, pct, spct, records, sortable } from './fmt.js';
import { perfTable, hbars, lineSvg, badge, paperLagNotice } from './render.js';
import { byId as CAT, statusOf, MIN_PAPER_DAYS, PROMOTION } from './catalog.js';

mountShell('evidence');
const rec = await records();
const yr = (d) => { const t = Date.parse(d); return 1970 + t / (365.2425 * 864e5); };

// ---------- timeline ----------
// Drawn at the card's real width, so text stays readable: on a phone each row's name sits above its bar and a
// legend replaces the labels that no longer fit inside the bars.
let tlNarrow = null;
function timeline() {
  const host = $('#timeline'), cw = host.clientWidth || 1200, narrow = cw < 640;
  tlNarrow = narrow;
  const W = Math.max(300, Math.round(cw)), x0 = 1995, x1 = 2028, L = narrow ? 0 : 150, R = W - 4;
  const X = (y) => L + ((y - x0) / (x1 - x0)) * (R - L);
  const bt = rec.backcast?.span?.split(' → ') || ['1996-01-26', '2018-10-31'];
  const cc = rec.crosscheck?.span?.split(' → ') || ['1999-03-31', '2026-12-03'];
  const fwd = rec.paper?.started || '2026-12-03', end = rec.paper?.entries?.at(-1)?.date || fwd;
  const trainStart = '2018-11-01', split = yr(trainStart) + 0.7 * (yr(fwd) - yr(trainStart));
  const ROW = narrow ? 50 : 38, TOP = narrow ? 20 : 22, BH = narrow ? 18 : 24, H = TOP + ROW * 3 + 22;
  const fits = (label, w) => label.length * 6.3 + 12 < w;
  const band = (row, a, b, fill, label, dash) => {
    const x = X(a), w = Math.max(3, X(b) - X(a)), y = TOP + row * ROW;
    const t = label && fits(label, w) ? `<text x="${x + 6}" y="${y + BH / 2 + 4}" font-size="11" fill="${fill === 'var(--pos)' ? '#06140F' : 'var(--text)'}" font-family="var(--sans)">${esc(label)}</text>` : '';
    return `<rect x="${x}" y="${y}" width="${w}" height="${BH}" rx="2" fill="${fill}" ${dash ? 'stroke="var(--line2)" stroke-dasharray="4 3"' : ''}/>${t}`;
  };
  const ticks = []; for (let y = 1996; y <= 2026; y += narrow ? 10 : 5) ticks.push(`<line x1="${X(y)}" x2="${X(y)}" y1="${TOP - 8}" y2="${H - 18}" stroke="var(--grid)"/><text x="${X(y)}" y="${H - 4}" font-size="10" fill="var(--muted)" text-anchor="${narrow && y === 1996 ? 'start' : 'middle'}" font-family="var(--mono)">${y}</text>`);
  const rows = ['Research universe', 'Cross-market funds', 'Forward record'].map((t, i) => narrow
    ? `<text x="0" y="${TOP + i * ROW - 6}" font-size="11" fill="var(--muted)" font-family="var(--sans)">${t}</text>`
    : `<text x="0" y="${TOP + i * ROW + BH / 2 + 4}" font-size="11" fill="var(--muted)" font-family="var(--sans)">${t}</text>`).join('');
  const funds = rec.crosscheck?.funds ?? 25;
  const legend = narrow ? `<ul class="tl-key"><li><i class="k-run"></i>Run once</li><li><i class="k-train"></i>Training 70%</li><li><i class="k-hold"></i>Holdout</li><li><i class="k-paper"></i>Paper record</li></ul>` : '';
  host.innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="Timeline of the tests: backcast 1996 to 2018, training from late 2018, holdout from about 2024, cross-market 1999 to 2026 on different funds, forward paper record from December 2026." style="width:100%;height:auto;display:block;overflow:visible">
    ${ticks.join('')}
    ${rows}
    ${band(0, yr(bt[0]), yr(bt[1]), 'var(--raised2)', 'Backcast (run once)', true)}
    ${band(0, yr(trainStart), split, 'rgba(149,160,177,.25)', 'Training 70%')}
    ${band(0, split, yr(fwd), 'rgba(159,215,255,.45)', 'Holdout')}
    ${band(1, yr(cc[0]), yr(cc[1]), 'var(--raised2)', narrow ? `Cross-market, ${funds} funds (run once)` : `Cross-market check, ${funds} never-used funds (run once)`, true)}
    ${band(2, yr(fwd), Math.max(yr(end), yr(fwd) + 0.25), 'var(--pos)', 'Paper →')}
  </svg>${legend}
  <p class="small-note" style="margin:8px 0 0">Training starts at the backcast cut-off (1 Nov 2018); the 70/30 split point is approximate on this axis. Settings were chosen only in the training segment. The forward record began ${esc(fwd)} and grows by one trading day at a time.</p>`;
}
let tlT = 0; addEventListener('resize', () => { clearTimeout(tlT); tlT = setTimeout(() => { const w = $('#timeline').clientWidth; if ((w < 640) !== tlNarrow || Math.abs(w - (Number($('#timeline svg')?.getAttribute('width')) || 0)) > 40) timeline(); }, 150); });

// ---------- sections ----------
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
    `<div class="card" style="margin-bottom:16px"><div class="card-b grid g2">${uni(rec.universe, 'Research universe: settings were chosen here')}${uni(rec.crossUniverse, 'Cross-market universe: never used for anything else')}</div></div>
    <div class="grid g-main"><div class="card"><div class="card-h"><h3>Sharpe ratio by version</h3><div class="tools"><span class="small-note">Click a bar for details</span></div></div><div class="card-b">${hbars(res.slice().sort((a, b) => b.sharpe - a.sharpe).map((m) => ({ id: m.id, label: m.name, value: m.sharpe, tone: m.id === 'champion' ? 'hl' : '' })), { refLine: { value: r.equalWeight.sharpe, label: 'Equal weight' }, interactive: true, ariaLabel: 'Cross-market Sharpe by version' })}
    <div class="legend" style="margin-top:10px"><span><i style="background:var(--blue)"></i>Champion</span><span><i style="background:var(--line2)"></i>Challengers and ablations</span><span><i style="border-left:2px dashed var(--muted);width:0;height:10px;border-radius:0"></i>Equal weight of the ${r.funds} funds: ${num(r.equalWeight.sharpe)}</span></div></div></div>
    <div class="card" id="ccDetail" aria-live="polite"></div></div>
    <div class="tablewrap" style="margin-top:16px"><table class="cardtable" id="ccTable"><thead><tr><th data-sort="name" scope="col">Version</th><th class="n" data-sort="sharpe" scope="col">Sharpe</th><th class="n" data-sort="cagr" scope="col">Return / yr</th><th class="n" data-sort="vol" scope="col">Volatility</th><th class="n" data-sort="maxDD" scope="col">Worst drawdown</th><th class="n" data-sort="haircutSharpe" scope="col">After ${r.tries} tries</th><th class="n" data-sort="score" scope="col">Score</th><th scope="col">Compass verdict</th></tr></thead><tbody></tbody>
    <tfoot><tr class="me"><td>Equal weight (reference)</td><td class="n">${num(r.equalWeight.sharpe)}</td><td class="n">${pct(r.equalWeight.cagr)}</td><td class="n">${pct(r.equalWeight.vol)}</td><td class="n">−${pct(r.equalWeight.maxDD)}</td><td class="n">—</td><td class="n">—</td><td></td></tr></tfoot></table></div>
    <div class="notice" style="margin-top:12px"><p><b>Reading.</b> The champion (${num(r.results.champion.sharpe)}) is slightly ahead of equal weight (${num(r.equalWeight.sharpe)}) with a much smaller worst drawdown (${pct(r.results.champion.maxDD)} vs ${pct(r.equalWeight.maxDD)}), but a lower return. T-bill cash scored highest (${num(r.results['tbill-cash']?.sharpe)}). Every version's verdict is "Likely overfit" once all ${r.tries} tries are counted: the luck-adjusted Sharpe of the best is ${num(Math.max(...res.map((x) => x.haircutSharpe)))}. Nothing is proven, and no version is promoted on this result.</p></div>`);
}

// Drawn at the card's real width: on a phone each rule's name sits above its line, so nothing shrinks to unreadable.
let zooNarrow = null;
function zooSvg(avail) {
  const z = rec.zoo, narrow = avail < 560; zooNarrow = narrow;
  const rows = z.rows.slice().sort((a, b) => b.sharpe - a.sharpe);
  const W = narrow ? Math.round(avail) : 760, rowH = narrow ? 42 : 24, top = narrow ? 28 : 16, H = rows.length * rowH + top + 18;
  const L = narrow ? 6 : 220, R = W - (narrow ? 92 : 60), max = Math.max(...rows.map((r) => r.sharpe)) * 1.08;
  const X = (v) => L + (v / max) * (R - L);
  return `<svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;display:block" role="group" aria-label="Reported Sharpe versus Sharpe after the luck correction for each textbook strategy">
    ${[0, 0.25, 0.5, 0.75, 1].filter((t) => t <= max).map((t) => `<line x1="${X(t)}" x2="${X(t)}" y1="6" y2="${H - 22}" stroke="var(--grid)"/><text x="${X(t)}" y="${H - 6}" text-anchor="middle" font-size="10" fill="var(--muted)" font-family="var(--mono)">${t.toFixed(2)}</text>`).join('')}
    ${rows.map((r, i) => { const y = top + i * rowH; return `<g class="zrow" data-i="${z.rows.indexOf(r)}" tabindex="0" role="button" aria-label="${esc(r.name)} ${num(r.sharpe)} → ${num(r.cut)}" style="cursor:pointer">
      <rect x="0" y="${y - (narrow ? 26 : 11)}" width="${W}" height="${rowH - 2}" rx="4" fill="transparent" class="zhit"/>
      <text x="${narrow ? L : L - 12}" y="${narrow ? y - 9 : y + 4}" text-anchor="${narrow ? 'start' : 'end'}" font-size="12" fill="var(--text2)" font-family="var(--sans)">${esc(r.name)}</text>
      <line x1="${X(r.cut)}" x2="${X(r.sharpe)}" y1="${y}" y2="${y}" stroke="var(--line2)" stroke-width="2"/>
      <circle cx="${X(r.sharpe)}" cy="${y}" r="5" fill="var(--neu)"/><circle cx="${X(r.cut)}" cy="${y}" r="5" fill="var(--blue)"/>
      <text x="${X(r.sharpe) + 10}" y="${y + 4}" font-size="11" fill="var(--muted)" font-family="var(--mono)">${num(r.sharpe)} → ${num(r.cut)}</text></g>`; }).join('')}
  </svg>`;
}
const zooAvail = () => { const cb = $('#zoo .card-b'); return Math.max(260, cb ? cb.clientWidth - 32 : ($('#sections')?.clientWidth || 900) - 56); };
function zoo() {
  const z = rec.zoo; if (!z) return '';
  const svg = zooSvg(zooAvail());
  return sec('zoo', 'hist', `Strategy zoo: ${z.tries} textbook rules, ${z.passed} pass`, `${esc(z.data)} · ${z.costBps} bps costs · run ${esc(z.date)} with <code>${esc(z.command)}</code>`,
    `<div class="grid g-main"><div class="card"><div class="card-h"><h3>Sharpe as reported → after correcting for ${z.tries} tries</h3><div class="tools"><div class="legend"><span><i style="background:var(--neu);border-radius:50%"></i>Reported</span><span><i style="background:var(--blue);border-radius:50%"></i>Luck-adjusted</span></div></div></div><div class="card-b">${svg}</div></div>
    <div class="card" id="zooDetail" aria-live="polite"></div></div>
    <p class="small-note" style="margin-top:8px">${esc(z.note || '')} ${esc(z.reference ? `Reference: ${z.reference}.` : '')}</p>`);
}

function paper() {
  const p = rec.paper; if (!p) return sec('paper', 'fwd', 'Forward paper record', 'Not available', '<div class="card"><div class="unavail"><strong>The paper record could not be loaded.</strong></div></div>');
  const E = p.entries || [], last = E.at(-1), days = Math.max(0, E.length - 1);
  const rows = Object.entries(p.books || {}).map(([id, def]) => {
    const n = E.filter((e) => e.books?.[id]).length;
    const eq = last?.books?.[id]?.equity;
    const s = CAT[id], st = s ? statusOf(s, { paper: p }) : { label: 'Benchmark', tone: 'neu', why: '' };
    return { id, def, n: Math.max(0, n - 1), eq, st, name: s?.name || id };
  });
  const bm = last?.books?.['60-40']?.equity;
  const line = (id) => E.map((e) => (e.books?.[id]?.equity ?? null));
  const chart = E.length > 2 ? lineSvg([{ values: line('champion').map((v) => (v == null ? null : v - 1)), color: 'var(--blue)', width: 2 }, { values: line('60-40').map((v) => (v == null ? null : v - 1)), color: 'var(--neu)', dash: true }], { zero: 0, fmtY: (v) => spct(v), ariaLabel: 'Forward paper equity: champion against 60/40' })
    : `<div class="unavail"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg><strong>${days} trading day${days === 1 ? '' : 's'} booked so far</strong><p>The equity chart appears after the first few trading days. Every weekday after the US close a GitHub Action books one new day for every version and commits it, chained to the day before.</p></div>`;
  return sec('paper', 'fwd', 'Forward paper record', `Since ${esc(p.started)} · ${days} trading day${days === 1 ? '' : 's'} · genesis <code>${esc(p.genesis)}</code> · paper only, no real orders`,
    `${paperLagNotice(p).replace('<div class="notice warn"', '<div class="notice warn" style="margin-bottom:12px"')}<div class="notice" style="margin-bottom:12px;border-left-color:var(--pos)"><p><b>This is the only evidence that cannot have been fitted.</b> Each day is booked after the close and committed to GitHub with a timestamp; a book is judged by Compass Verify only after ${MIN_PAPER_DAYS} trading days, counting every version as a try. Until then the honest status is "Insufficient observations".</p></div>
    <div class="grid g-main"><div class="card"><div class="card-h"><h3>Champion vs 60/40</h3><div class="tools"><span class="era fwd">Forward</span></div></div><div class="card-b">${chart}</div></div>
    <div class="card"><div class="card-h"><h3>Latest day</h3></div><div class="card-b"><dl class="kv"><dt>Date</dt><dd>${esc(last?.date || '—')}</dd><dt>Champion total</dt><dd>${spct((last?.books?.champion?.equity ?? 1) - 1, 2)}</dd><dt>60/40 total</dt><dd>${bm == null ? '—' : spct(bm - 1, 2)}</dd><dt>Books tracked</dt><dd>${rows.length}</dd><dt>Days to first verdict</dt><dd>${Math.max(0, MIN_PAPER_DAYS - days)}</dd><dt>Days to first promotion review</dt><dd>${Math.max(0, PROMOTION.reviewEvery - days)}</dd></dl></div></div></div>
    <div class="tablewrap" style="margin-top:16px"><table class="cardtable"><thead><tr><th scope="col">Version</th><th scope="col">Description</th><th scope="col">Since</th><th class="n" scope="col">Observations</th><th class="n" scope="col">Total</th><th class="n" scope="col">vs 60/40</th><th scope="col">Status</th></tr></thead><tbody>
    ${rows.map((r) => `<tr${r.id === 'champion' ? ' class="me"' : ''}><td>${CAT[r.id] ? `<a href="/lab.html#${esc(r.id)}">${esc(r.name)}</a>` : esc(r.name)}</td><td class="muted" style="white-space:normal;min-width:220px">${esc(r.def.label)}</td><td class="mono">${esc(r.def.since || p.started)}</td><td class="n">${r.n}</td><td class="n">${r.eq == null ? '—' : spct(r.eq - 1, 2)}</td><td class="n">${r.eq == null || bm == null || r.id === '60-40' ? '—' : spct(r.eq - bm, 2)}</td><td>${badge(r.st)}</td></tr>`).join('')}
    </tbody></table></div>
    <p class="small-note" style="margin-top:8px">Totals over a few days are noise, shown only so the record is complete. Challengers registered later join the record on their own start date.</p>
    <div class="notice" style="margin-top:16px"><p><b>How a challenger could replace the champion.</b> The rule was fixed on ${esc(new Date(`${PROMOTION.declared}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }))}, before the record had a single forward day. Once a year (every ${PROMOTION.reviewEvery} booked trading days), each challenger is compared with the champion on the days both were running. It qualifies only if it did better by more than luck can explain, after counting every challenger and every yearly look, and its worst fall was no more than ${Math.round(PROMOTION.maxExtraDrawdown * 100)} points deeper. Each review reads only its own year, so checking again later can't change the answer. The rule recommends; a person decides, and the decision is recorded. Benchmarks, the ablation and the borrowing version are never candidates.</p></div>`);
}

timeline();
$('#sections').innerHTML = [holdout(), backcast(), crosscheck(), zoo(), paper()].join('');
// Section bar: a link for each test that was published; the one being read is marked as you scroll.
$$('#evToc a').forEach((a) => { if (!document.getElementById(a.dataset.id)) a.remove(); });
if ('IntersectionObserver' in window) {
  const links = $$('#evToc a');
  const spy = new IntersectionObserver((es) => {
    for (const e of es) {
      if (!e.isIntersecting) continue;
      links.forEach((a) => (a.dataset.id === e.target.id ? a.setAttribute('aria-current', 'location') : a.removeAttribute('aria-current')));
      // On a narrow screen the bar scrolls sideways: keep the current test's link in view.
      const bar = $('#evToc'), cur = bar.querySelector('[aria-current]');
      if (cur && bar.scrollWidth > bar.clientWidth) bar.scrollTo({ left: cur.offsetLeft - (bar.clientWidth - cur.offsetWidth) / 2, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    }
  }, { rootMargin: '-30% 0px -65% 0px' });
  links.forEach((a) => spy.observe(document.getElementById(a.dataset.id)));
  // Out of the way while reading down; back as soon as you scroll up, which is when you want to jump.
  let lastY = scrollY; const bar = $('#evToc');
  addEventListener('scroll', () => { const y = scrollY, d = y - lastY; if (Math.abs(d) < 6) return; bar.classList.toggle('tuck', d > 0 && bar.getBoundingClientRect().top <= parseFloat(getComputedStyle(bar).top) + 1 && !bar.contains(document.activeElement)); lastY = y; }, { passive: true });
  // The last test can be too short to reach the marker line: at the bottom of the page it is the one being read.
  addEventListener('scroll', () => { if (innerHeight + scrollY >= document.documentElement.scrollHeight - 4) links.forEach((a, i) => (i === links.length - 1 ? a.setAttribute('aria-current', 'location') : a.removeAttribute('aria-current'))); }, { passive: true });
}

// cross-market interactions
const cc = rec.crosscheck;
if (cc) {
  const rows = Object.entries(cc.results).map(([id, m]) => ({ id, name: CAT[id]?.name || id, ...m }));
  const tbody = $('#ccTable tbody');
  const render = () => { tbody.innerHTML = rows.map((m) => `<tr data-row="${esc(m.id)}"${m.id === 'champion' ? ' class="me"' : ''}><td>${esc(m.name)}</td><td class="n">${num(m.sharpe)}</td><td class="n">${pct(m.cagr)}</td><td class="n">${pct(m.vol)}</td><td class="n">−${pct(m.maxDD)}</td><td class="n">${num(m.haircutSharpe)}</td><td class="n">${m.score}</td><td><span class="pill ${m.verdict === 'Likely overfit' ? 'overfit' : 'neutral'}">${esc(m.verdict)}</span></td></tr>`).join(''); };
  rows.sort((a, b) => b.sharpe - a.sharpe); render();
  sortable($('#ccTable'), rows, (r, k) => (k === 'name' ? r.name : -r[k] * (k === 'maxDD' || k === 'vol' ? -1 : 1)), render);
  const show = (id) => {
    const m = rows.find((r) => r.id === id), s = CAT[id];
    $$('#crosscheck .hb.btnrow').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.id === id)));
    $('#ccDetail').innerHTML = `<div class="card-h"><h3>${esc(m.name)}</h3><div class="tools"><span class="pill ${m.verdict === 'Likely overfit' ? 'overfit' : 'neutral'}">${esc(m.verdict)}</span></div></div><div class="card-b"><p class="muted" style="font-size:.8125rem">${esc(s?.description || '')}</p>
      <dl class="kv"><dt>Sharpe</dt><dd>${num(m.sharpe)}</dd><dt>vs equal weight</dt><dd>${snum(m.sharpe - cc.equalWeight.sharpe)}</dd><dt>Luck-adjusted (${cc.tries} tries)</dt><dd>${num(m.haircutSharpe)}</dd><dt>Return / yr</dt><dd>${pct(m.cagr)}</dd><dt>Volatility</dt><dd>${pct(m.vol)}</dd><dt>Worst drawdown</dt><dd>−${pct(m.maxDD)}</dd><dt>Skill score</dt><dd>${m.score} / 100</dd></dl>
      ${s ? `<p style="margin:12px 0 0"><a href="/lab.html#${esc(id)}">Research page →</a> · <a href="/backtest.html?v=${esc(id)}">Backtest →</a></p>` : ''}</div>`;
  };
  $('#crosscheck').addEventListener('click', (e) => { const b = e.target.closest('.hb.btnrow'); if (b) show(b.dataset.id); const tr = e.target.closest('tr[data-row]'); if (tr) show(tr.dataset.row); });
  show('champion');
}
// zoo interactions
if (rec.zoo) {
  const z = rec.zoo;
  const show = (i) => {
    const r = z.rows[i];
    $$('#zoo .zrow .zhit').forEach((h) => h.setAttribute('fill', 'transparent'));
    const g = $(`#zoo .zrow[data-i="${i}"] .zhit`); if (g) g.setAttribute('fill', 'rgba(159,215,255,.08)');
    $('#zooDetail').innerHTML = `<div class="card-h"><h3>${esc(r.name)}</h3><div class="tools">${r.verdict ? `<span class="pill ${/overfit|Under/.test(r.verdict) ? 'overfit' : 'neutral'}">${esc(r.verdict)}</span>` : '<span class="badge">Not Verified or Promising</span>'}</div></div><div class="card-b">
      <dl class="kv"><dt>Sharpe as reported</dt><dd>${num(r.sharpe)}</dd><dt>After ${z.tries} tries</dt><dd>${num(r.cut)}</dd><dt>Haircut</dt><dd>${r.sharpe > 0 ? pct(1 - r.cut / r.sharpe, 0) : '—'}</dd>
      ${r.oos != null ? `<dt>Out-of-sample Sharpe</dt><dd>${num(r.oos)}</dd>` : ''}${r.maxDD != null ? `<dt>Worst drawdown</dt><dd>−${pct(r.maxDD)}</dd>` : ''}${r.score != null ? `<dt>Skill score</dt><dd>${r.score}</dd>` : ''}</dl>
      ${r.verdict == null ? '<p class="small-note" style="margin:12px 0 0">This run saved only the two Sharpe ratios. None of the rules earned "Verified" or "Promising". The next run of <code>npm run zoo</code> records the full report for each rule here.</p>' : ''}
      ${r.flags?.length ? `<p class="small-note">Flags: ${r.flags.map(esc).join(', ')}</p>` : ''}</div>`;
  };
  $('#zoo').addEventListener('click', (e) => { const g = e.target.closest('.zrow'); if (g) show(Number(g.dataset.i)); });
  $('#zoo').addEventListener('keydown', (e) => { const g = e.target.closest('.zrow'); if (g && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); show(Number(g.dataset.i)); } });
  show(z.rows.indexOf(z.rows.slice().sort((a, b) => b.sharpe - a.sharpe)[0]));
  let zT = 0; addEventListener('resize', () => { clearTimeout(zT); zT = setTimeout(() => {
    const a = zooAvail(); if ((a < 560) === zooNarrow && !(a < 560)) return;
    const sel = $('#zoo .zrow .zhit[fill^="rgba"]')?.closest('.zrow')?.dataset.i;
    $('#zoo .card-b svg').outerHTML = zooSvg(a); if (sel != null) show(Number(sel));
  }, 150); });
}
if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
window.__pageReady = true;
