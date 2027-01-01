// Backtesting workspace: any catalog version, on real daily bars, with the research engine (portfolio-trend.js) in
// a worker. In-sample and out-of-sample are always reported separately; every run shows how to reproduce it.
import { mountShell, addCommands } from './shell.js';
import { $, $$, esc, num, pct, spct, records, marketStatus, getJSON, download, toast, scrub, touchFirst, reduced } from './fmt.js';
import { STRATEGIES, byId, engineOptions, describeSettings } from './catalog.js';
import { concentration } from '../verify.js';
import { drawdownRange, triesRoom } from '../stats.js';
import { concentrationHtml, drawdownHtml, triesHtml } from './robust.js';
import { texts, rollAll, flashChanged, morphLine, riseIn } from './motion.js';

mountShell('backtest');
const params = new URLSearchParams(location.search);
// On a phone the form shows the version and the Run button; the other settings open on request. A link that carries
// settings opens them, so nothing is changed out of sight: before the wait below, so the page never moves for it.
const openMore = (open) => { $('#btMore').classList.toggle('open', open); $('#btMoreBtn').setAttribute('aria-expanded', String(open)); };
$('#btMoreBtn').addEventListener('click', () => openMore($('#btMoreBtn').getAttribute('aria-expanded') !== 'true'));
if (['capital', 'bench', 'cost', 'slip', 'exec'].some((k) => params.has(k))) openMore(true);
// The version and its settings come from the catalog, not from the records, so they are drawn before the wait. Their list
// is the last thing in the form: it is longer for some versions, and above the Run button it pushed the button down.
const runnable = STRATEGIES.filter((s) => s.role !== 'benchmark');
$('#vSel').innerHTML = runnable.map((s) => `<option value="${s.id}"${s.id === 'carry' ? ' disabled' : ''}>${esc(s.name)}${s.id === 'carry' ? ' (needs Tiingo dividends)' : ''}</option>`).join('');
$('#vSel').value = byId[params.get('v')] && params.get('v') !== 'carry' ? params.get('v') : 'champion';
// The main settings of the chosen version, and any other it changes, in the same words as the Strategies page.
const FIXED = ['Target volatility, whole portfolio', 'Most in one fund', 'Most invested in total', 'Trades every', 'Changes it skips', 'Idle cash earns'];
let funds = 25; // the research universe; its own record has the last word once it loads
function showFixed() {
  const rows = describeSettings(byId[$('#vSel').value]).filter((r) => FIXED.includes(r.label) || r.differs);
  $('#fixed').innerHTML = [...rows.map((r) => [r.label, r.value, r.differs]), ['Universe', `${funds} ETFs`]].map(([k, v, own]) => `<dt>${esc(k)}</dt><dd${own ? ' class="own"' : ''}>${esc(v)}</dd>`).join('');
}
showFixed();
const [rec, ms] = await Promise.all([records(), marketStatus()]);
funds = rec.universe?.symbols?.length ?? funds;
// Without market data the empty state (in backtest.html) leads with what was published on real prices for the version
// picked, so a simulated run is never the only thing to look at. With data, it just asks for a run.
if (ms.connected) {
  const box = $('.bt-empty'); box.style.minHeight = `${box.offsetHeight}px`; // the text gets shorter: nothing below moves
  $('.bt-empty-in').innerHTML = `<strong>Pick a version, then run</strong><p>The backtest runs in your browser on daily bars for the ${rec.universe?.symbols?.length ?? 25}-ETF research universe from this server's data provider. The two periods are always reported separately.</p><button type="button" class="btn primary" id="emptyRun">Run backtest <span aria-hidden="true">›</span></button>`;
} else {
  $('.bt-empty').classList.add('pub');
  $('#runBtn').textContent = 'Run on simulated prices';
}
/** The published results for a version, from the same records as the Evidence page. A test it was not part of says so. */
function showPublished() {
  const t = $('#btPub'); if (!t) return;
  const id = $('#vSel').value, h = rec.portfolio?.holdout, b = rec.backcast?.results, c = rec.crosscheck;
  const years = (span) => span ? `, ${span.slice(0, 4)}–${span.slice(-10, -6)}` : '';
  const tests = [
    ['Holdout', { champion: h?.portfolio, aggressive: h?.aggressive }[id], h?.['60/40'], '60/40, same dates'],
    [`Backcast${years(rec.backcast?.span)}`, id === 'champion' ? b?.portfolio : null, b?.['60/40'], '60/40, same dates'],
    [c ? `Cross-market, ${c.funds} other funds` : 'Cross-market', c?.results?.[id], c?.equalWeight, 'Equal weight, same funds'],
  ];
  const fig = (m) => (m ? `<td class="n">${num(m.sharpe)}</td><td class="n">−${pct(m.maxDD)}</td>` : '<td class="n" colspan="2">Not in this test</td>');
  const verdict = c?.results?.[id]?.verdict;
  t.innerHTML = `<caption>${esc(byId[id].name)}</caption><thead><tr><th scope="col">Published test</th><th class="n" scope="col">Sharpe</th><th class="n" scope="col">Worst fall</th></tr></thead>${tests.map(([name, me, vs, vsName]) => `<tbody><tr><th scope="row">${esc(name)}</th>${fig(me)}</tr><tr class="vs"><th scope="row">${vsName}</th>${fig(vs)}</tr></tbody>`).join('')}${verdict ? `<tfoot><tr><td colspan="3">Cross-market verdict, all ${c.tries} tries counted: <b>${esc(verdict)}</b></td></tr></tfoot>` : '<tfoot><tr><td colspan="3">No cross-market verdict for this version.</td></tr></tfoot>'}`;
}
const RUN_LABEL = $('#runBtn').textContent; // while a run is going the button says "Running…" (short, so it never widens the form)
$('.bt-empty')?.classList.add('is-set'); // its text depends on the data source: shown once known, so it never jumps
$('#btStatus').innerHTML = `<span class="dot ${ms.connected ? 'on' : 'off'}"></span>${ms.connected ? `Real data · ${esc(ms.provider)}` : 'No live prices · runs use simulated ones'}`;
addCommands(runnable.filter((s) => s.id !== 'carry').map((s) => ({ group: 'Run', label: `Run ${s.name} now`, hint: 'Backtest', run: () => { $('#vSel').value = s.id; showFixed(); showPublished(); $('#cfg').requestSubmit(); } })));

const optsFor = (id, costBps) => ({ ...engineOptions(id, { aggressiveVolTarget: rec.portfolio?.aggressiveVolTarget }), costBps });
$('#vSel').addEventListener('change', () => { showFixed(); showPublished(); }); showFixed(); showPublished();

// ---------- settings: kept in the address, and compared with the run on screen ----------
const SETTINGS = { v: 'Version', capital: 'Starting capital', bench: 'Benchmark', cost: 'Cost per trade (bps)', slip: 'Extra slippage (bps)', exec: 'Execution' };
const field = (k) => $('#cfg').elements[k];
const settings = () => Object.fromEntries(Object.keys(SETTINGS).map((k) => [k, field(k).value]));
const DEFAULTS = { ...settings(), v: 'champion' };
const shown = (k, value) => (field(k).tagName === 'SELECT' ? [...field(k).options].find((o) => o.value === value)?.textContent ?? value : value === '' ? '0' : value);
const differences = (a, b) => Object.keys(SETTINGS).filter((k) => a[k] !== b[k]).map((k) => `${SETTINGS[k]}: ${shown(k, a[k])} → ${shown(k, b[k])}`);
// A link can carry settings. A value the form would not accept is ignored, never guessed at. Running stays a click.
for (const k of Object.keys(SETTINGS)) {
  if (k === 'v' || !params.has(k)) continue;
  const el = field(k); el.value = params.get(k);
  if (el.value === '' || !el.checkValidity()) el.value = DEFAULTS[k];
}
/** The address of these settings: only what differs from the defaults, so an ordinary run keeps a short link. */
function linkTo(s) {
  const q = new URLSearchParams(Object.entries(s).filter(([k, v]) => v !== DEFAULTS[k])).toString();
  return `${location.pathname}${q ? `?${q}` : ''}`;
}
let onScreen = null; // the settings of the results on the page
/** Results answer to the settings they were run with. When the form says something else, say so beside them. */
function markStale() {
  const el = $('#btStale'); if (!el || !onScreen) return;
  const d = differences(onScreen, settings());
  el.hidden = !d.length;
  if (d.length) el.querySelector('p').innerHTML = `<b>Settings changed since this run.</b> ${esc(d.join(', '))}. The results below still use the old ones.`;
}
$('#cfg').addEventListener('input', markStale);
$('#cfg').addEventListener('change', () => { markStale(); if ($('#btStale')?.hidden === false) $('#btLive').textContent = 'Settings changed. The results still use the old ones until you run again.'; });

// ---------- worker ----------
let worker = null, seq = 0; const waiting = new Map();
function run(msg) {
  if (!worker) { worker = new Worker(new URL('./backtest.worker.js', import.meta.url), { type: 'module' }); worker.onmessage = (e) => { const w = waiting.get(e.data.id); waiting.delete(e.data.id); e.data.ok ? w.resolve(e.data.out) : w.reject(new Error(e.data.error)); }; worker.onerror = () => { const dead = [...waiting.values()]; waiting.clear(); worker = null; dead.forEach((w) => w.reject(new Error('The calculation engine could not start in this browser.'))); }; }
  return new Promise((resolve, reject) => { const id = ++seq; waiting.set(id, { resolve, reject }); worker.postMessage({ id, ...msg }); });
}

// ---------- math helpers ----------
const rets = (c) => c.slice(1).map((v, i) => v / c[i] - 1);
function stats(c) {
  const r = rets(c); if (r.length < 2) return null;
  const n = r.length, m = r.reduce((a, b) => a + b, 0) / n, sd = Math.sqrt(r.reduce((a, b) => a + (b - m) ** 2, 0) / (n - 1)), dd2 = Math.sqrt(r.reduce((a, b) => a + Math.min(0, b) ** 2, 0) / n);
  let peak = c[0], mdd = 0; for (const v of c) { peak = Math.max(peak, v); mdd = Math.max(mdd, 1 - v / peak); }
  const cagr = (c.at(-1) / c[0]) ** (252 / n) - 1;
  return { n, total: c.at(-1) / c[0] - 1, cagr, vol: sd * Math.sqrt(252), sharpe: sd > 0 ? (m / sd) * Math.sqrt(252) : null, sortino: dd2 > 0 ? (m / dd2) * Math.sqrt(252) : null, maxDD: mdd, calmar: mdd > 0 ? cagr / mdd : null };
}
const rolling = (r, n, f) => r.map((_, i) => (i + 1 < n ? null : f(r.slice(i + 1 - n, i + 1))));
const sharpeOf = (x) => { const m = x.reduce((a, b) => a + b, 0) / x.length, sd = Math.sqrt(x.reduce((a, b) => a + (b - m) ** 2, 0) / (x.length - 1)); return sd > 0 ? (m / sd) * Math.sqrt(252) : null; };
const volOf = (x) => { const m = x.reduce((a, b) => a + b, 0) / x.length; return Math.sqrt(x.reduce((a, b) => a + (b - m) ** 2, 0) / (x.length - 1) * 252); };

// ---------- synchronized time-series charts ----------
const charts = [];
/** Width inside the host's padding: a chart is drawn at the size it is shown, so its labels are never squeezed. */
const innerWidthOf = (host) => { const c = getComputedStyle(host); return Math.round(host.clientWidth - parseFloat(c.paddingLeft) - parseFloat(c.paddingRight)); };
let drawn = []; // [host, options, width] of each chart on the page, to draw again when its width changes (a turned phone)
function tsChart(host, opt) { drawn.push([host, opt, innerWidthOf(host)]); drawTs(host, opt); }
let resizeTimer;
window.addEventListener('resize', () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(() => {
  if (!drawn.some(([h, , w]) => h.isConnected && innerWidthOf(h) > 0 && Math.abs(innerWidthOf(h) - w) > 1)) return;
  charts.length = 0;
  drawn = drawn.map(([h, o]) => { drawTs(h, { ...o, still: true }); return [h, o, innerWidthOf(h)]; });
}, 150); });
function drawTs(host, { dates, series, split = null, fmtY = (v) => num(v), log = false, zero = null, area = null, h = 200, label, still = false }) {
  const W = Math.max(240, innerWidthOf(host) || 900), R = W - 10, T = 10, B = h - 22;
  const vals = series.flatMap((s) => s.values).filter((v) => v != null && Number.isFinite(v));
  let lo = Math.min(...vals, zero ?? Infinity), hi = Math.max(...vals, zero ?? -Infinity);
  const f = (v) => (log ? Math.log(v) : v); lo = f(lo); hi = f(hi); const pad = (hi - lo) * 0.06 || 1; lo -= pad; hi += pad;
  const ticks = [0, 0.5, 1].map((k) => lo + k * (hi - lo)), tickText = (t) => fmtY(log ? Math.exp(t) : t);
  const L = Math.max(56, Math.ceil(Math.max(...ticks.map((t) => String(tickText(t)).length)) * 6.7) + 8); // room for the longest label
  const n = dates.length, X = (i) => L + (i / Math.max(1, n - 1)) * (R - L), Y = (v) => B - ((f(v) - lo) / (hi - lo)) * (B - T);
  const yrs = []; let ly = null; dates.forEach((d, i) => { const y = d.slice(0, 4); if (y !== ly) { if (ly) yrs.push([i, y]); ly = y; } });
  const tight = split != null && R - X(split) < 104; // a phone: the full words would run off the chart
  const pathOf = (vals2) => { let p = '', on = false; vals2.forEach((v, i) => { if (v == null || !Number.isFinite(v)) { on = false; return; } p += `${on ? 'L' : 'M'}${X(i).toFixed(1)} ${Y(v).toFixed(1)}`; on = true; }); return p; };
  host.innerHTML = `<div style="position:relative"><div class="chart-legend xl"></div><svg viewBox="0 0 ${W} ${h}" style="width:100%;height:auto;display:block" role="img" aria-label="${esc(label)}" data-anim${still ? '="done"' : ''}>
    ${split != null ? `<rect x="${X(split)}" y="${T}" width="${R - X(split)}" height="${B - T}" fill="rgba(159,215,255,.06)"/><line x1="${X(split)}" x2="${X(split)}" y1="${T}" y2="${B}" stroke="var(--blue)" stroke-dasharray="4 3"/>` : ''}
    ${ticks.map((t) => `<line x1="${L}" x2="${R}" y1="${B - ((t - lo) / (hi - lo)) * (B - T)}" y2="${B - ((t - lo) / (hi - lo)) * (B - T)}" stroke="var(--grid)"/><text x="${L - 6}" y="${B - ((t - lo) / (hi - lo)) * (B - T) + 3}" font-size="11" text-anchor="end" fill="var(--muted)" font-family="var(--mono)">${esc(tickText(t))}</text>`).join('')}
    ${zero != null ? `<line x1="${L}" x2="${R}" y1="${Y(zero)}" y2="${Y(zero)}" stroke="var(--line2)"/>` : ''}
    ${yrs.filter((_, i) => i % Math.max(1, Math.ceil(yrs.length / ((R - L) / 48))) === 0).map(([i, y]) => `<text x="${Math.min(X(i), W - 16)}" y="${h - 6}" font-size="11" text-anchor="middle" fill="var(--muted)" font-family="var(--mono)">${y}</text>`).join('')}
    ${area ? (() => { const tail = ` L${X(n - 1)} ${Y(0)} L${X(0)} ${Y(0)} Z`; return `<path class="ch-area" d="${pathOf(area.values)}${tail}" data-tail="${tail}" fill="${area.fill}"/>`; })() : ''}
    ${series.map((s) => `<path class="ch-line" d="${pathOf(s.values)}" fill="none" stroke="${s.color}" stroke-width="${s.width || 1.5}" ${s.dash ? 'stroke-dasharray="4 3"' : ''} vector-effect="non-scaling-stroke"/>`).join('')}
    ${split != null ? `<text x="${X(split) + 6}" y="${T + 13}" font-size="11" fill="var(--blue)" font-family="var(--mono)" paint-order="stroke" stroke="var(--surface)" stroke-width="4" stroke-linejoin="round">${tight ? 'OUT' : 'OUT-OF-SAMPLE'}</text><text x="${X(split) - 6}" y="${T + 13}" font-size="11" fill="var(--muted)" text-anchor="end" font-family="var(--mono)" paint-order="stroke" stroke="var(--surface)" stroke-width="4" stroke-linejoin="round">${tight ? 'IN' : 'IN-SAMPLE'}</text>` : ''}
    <line class="xh" x1="0" x2="0" y1="${T}" y2="${B}" stroke="rgba(241,244,248,.4)" stroke-dasharray="3 3" visibility="hidden"/>
  </svg></div>`;
  const svg = host.querySelector('svg'), xh = host.querySelector('.xh'), lg = host.querySelector('.xl');
  const showAt = (i) => {
    if (i == null) { xh.setAttribute('visibility', 'hidden'); lg.innerHTML = series.map((s) => `<span><i class="sw" style="background:${s.color}"></i>${esc(s.label)} <b>${fmtY(s.values.at(-1))}</b></span>`).join(''); return; }
    xh.setAttribute('x1', X(i)); xh.setAttribute('x2', X(i)); xh.setAttribute('visibility', 'visible');
    lg.innerHTML = `<span><b>${esc(dates[i])}</b></span>${series.map((s) => `<span><i class="sw" style="background:${s.color}"></i>${esc(s.label)} <b>${s.values[i] == null ? '—' : fmtY(s.values[i])}</b></span>`).join('')}`;
  };
  const c = { dates, showAt }; charts.push(c); showAt(null);
  // Every chart shows the date under the pointer (or the finger: see scrub in fmt.js); off the charts, the last values.
  scrub(svg, (cx) => { const r = svg.getBoundingClientRect(); const x = ((cx - r.left) / r.width) * W; const i = Math.max(0, Math.min(n - 1, Math.round(((x - L) / (R - L)) * (n - 1)))); const d = dates[i]; for (const o of charts) o.showAt(o.dates.indexOf(d) >= 0 ? o.dates.indexOf(d) : null); }, () => charts.forEach((o) => o.showAt(null)));
}

// ---------- run ----------
/**
 * SIMULATED daily closes, made in this browser when the site has no market data (as on the public deployment).
 * A seeded random walk per symbol on weekdays since 2008: the same every time, and describing nothing real.
 */
function simBars(symbol) {
  let h = 2166136261; for (const ch of symbol) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  let a = h >>> 0; const rand = () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const gauss = () => Math.sqrt(-2 * Math.log(1 - rand())) * Math.cos(2 * Math.PI * rand());
  const vol = 0.006 + ((h >>> 3) % 14) / 1000, drift = 0.0001 + ((h >>> 7) % 5) / 20000;
  const out = []; let x = Math.log(20 + ((h >>> 11) % 300)); const end = Date.now();
  for (let t = Date.UTC(2008, 0, 2); t <= end; t += 864e5) {
    const wd = new Date(t).getUTCDay(); if (wd === 0 || wd === 6) continue;
    x += drift - vol * vol / 2 + vol * gauss();
    out.push({ t: new Date(t).toISOString(), c: +Math.exp(x).toFixed(4) });
  }
  return out;
}

async function fetchAll(symbols, simulated) {
  if (simulated) return { series: Object.fromEntries(symbols.map((s) => [s, simBars(s)])), demo: true, provider: 'SIMULATED (generated in this browser)' };
  const out = {}; let demo = false, provider = null;
  await Promise.all(symbols.map(async (s) => { const d = await getJSON(`/api/market?fn=bars&symbol=${s}&range=MAX&adj=all`); if (d?.bars?.length) { out[s] = d.bars; demo = demo || d.demo; provider = d.provenance?.provider || provider; } }));
  return { series: out, demo, provider };
}

$('#cfg').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!e.target.checkValidity()) openMore(true);
  if ($('#runBtn').disabled) return; // one run at a time, however it was started
  const simulated = !ms.connected; // no market data here: run on SIMULATED prices, and say so everywhere
  const f = new FormData($('#cfg')), id = f.get('v'), costBps = Number(f.get('cost')) + Number(f.get('slip')), capital = Number(f.get('capital')) || 100000, bench = f.get('bench'), real = f.get('exec') === 'real';
  const symbols = rec.universe?.symbols || [], cashFund = byId[id].settings.cash; // versions whose idle cash earns T-bills
  const before = snapshot(), set = settings(), changed = before && onScreen ? differences(onScreen, set) : [];
  $('#runBtn').disabled = true; $('#runBtn').setAttribute('aria-busy', 'true'); $('#runBtn').textContent = 'Running…';
  // A second run keeps the last results on screen, dimmed, until the new ones replace them (no blank page between).
  if (before) { $('#out').classList.add('rerun'); $('#out').setAttribute('aria-busy', 'true'); }
  else $('#out').innerHTML = `<div class="card"><div class="card-b"><p class="muted">Loading ${symbols.length} instruments and running ${esc(byId[id].name)}…</p><div class="skel" style="height:300px"></div></div></div>`;
  const t0 = performance.now();
  // Screen readers are told when a run starts, ends or fails: the results appear in a part of the page they are not looking at.
  $('#btLive').textContent = `Running ${byId[id].name}${simulated ? ' on simulated prices' : ''}.`;
  try {
    const { series, demo, provider } = await fetchAll(cashFund ? [...symbols, cashFund] : symbols, simulated);
    const cash = cashFund ? series[cashFund] : null; if (cashFund) delete series[cashFund];
    if (cashFund && !cash?.length) throw new Error(`No prices for ${cashFund}, the T-bill fund this version holds its idle cash in.`);
    if (Object.keys(series).length < 5) throw new Error('Too few instruments returned data.');
    const missing = symbols.filter((s) => !series[s]), noBench = ({ SPY: ['SPY'], '60-40': ['SPY', 'IEF'] }[bench] || []).filter((s) => !series[s]);
    if (noBench.length) throw new Error(`No prices came back for ${noBench.join(' and ')}, which the benchmark needs. Try again, or choose another benchmark.`);
    // Real execution (experiment A-003): holdings drift with prices between trades, and each decision trades a day later.
    const opt = real ? { ...optsFor(id, costBps), drift: true, lag: 1 } : optsFor(id, costBps);
    const res = await run({ series, opt, bench, cash });
    await render({ id, res, opt, demo, provider, capital, bench, costBps, symbols: Object.keys(series), missing, ms: performance.now() - t0, set, changed }, before);
    onScreen = set; history.replaceState(null, '', linkTo(set)); markStale();
    // The toast already says the run finished (and when it was simulated); this adds where to find the results, so it is not read twice.
    $('#btLive').textContent = 'The results are below the form.';
  } catch (err) { $('#btLive').textContent = `The backtest could not run: ${err.message}`; $('#out').innerHTML = `<div class="card"><div class="unavail"><strong>The backtest could not run</strong><p>${esc(err.message)}</p><p class="small-note">Nothing was recorded. Check your connection, then try again; the numbers on this page are never filled in with made-up data.</p><button type="button" class="btn" id="btRetry">Try again</button></div></div>`; $('#btRetry')?.addEventListener('click', () => $('#cfg').requestSubmit()); $('#btRetry')?.focus(); }
  if ($('#out').classList.contains('rerun')) {
    $('#out').classList.remove('rerun'); $('#out').removeAttribute('aria-busy');
    if (!reduced()) [...$('#out').children].forEach((c) => c.animate?.([{ opacity: 0.45 }, { opacity: 1 }], { duration: 240, easing: 'ease-out' })); // back up from dimmed
  }
  if (!$('#out .metrics')) onScreen = null;
  $('#runBtn').disabled = false; $('#runBtn').removeAttribute('aria-busy'); $('#runBtn').textContent = RUN_LABEL;
  if ($('#out').getBoundingClientRect().top < 0 || $('#out').getBoundingClientRect().top > innerHeight * 0.6) $('#out').scrollIntoView({ behavior: reduced() ? 'auto' : 'smooth', block: 'start' });
});

// ---------- moving from one run to the next ----------
// What a run looked like, read just before the next one starts: each figure by its label, each cell of the segment
// table by row and column, and each chart line by chart. After the new run is drawn, the figures count from their
// old values to their new ones (changed cells glow briefly) and every line moves to its new shape (motion.js; all of
// it is instant under Reduce motion). The final text and paths are exactly what the new run produced.
const metricKey = (el) => el.closest('.metric')?.querySelector('.m-l')?.textContent;
const cellKey = (td) => `${td.parentElement.cells[0].textContent}|${td.cellIndex}`;
const lineKey = (p) => { const c = p.getAttribute('class'); return `${p.closest('[id]')?.id}|${c}|${[...p.parentNode.querySelectorAll(`.${c}`)].indexOf(p)}`; };
const lineOf = (p) => { const d = p.getAttribute('d') || '', t = p.dataset.tail || ''; return t && d.endsWith(t) ? d.slice(0, -t.length) : d; };
function snapshot() {
  const out = $('#out');
  if (!out.querySelector('.metrics')) return null;
  return {
    v: texts(out, '.metric .m-v', metricKey), s: texts(out, '.metric .m-s b', metricKey), cells: texts(out, '#segTable td.n', cellKey),
    lines: new Map([...out.querySelectorAll('.ch-line, .ch-area')].map((p) => [lineKey(p), lineOf(p)])),
  };
}
function settle(before) {
  const out = $('#out');
  flashChanged(out, '#segTable td.n', cellKey, before.cells); // before the rolls start, while each cell still shows its new value
  rollAll(out, '.metric .m-v', metricKey, before.v); rollAll(out, '.metric .m-s b', metricKey, before.s);
  rollAll(out, '#segTable td.n', cellKey, before.cells, { ms: 520 });
  out.querySelectorAll('.ch-line, .ch-area').forEach((p) => morphLine(p, before.lines.get(lineKey(p)), { tail: p.dataset.tail || '' }));
}

async function render({ id, res, opt, demo, provider, capital, bench, costBps, symbols, missing, ms: took, set, changed }, before = null) {
  charts.length = 0; drawn = [];
  const s = res.start, dates = res.dates.slice(s).map((d) => String(d).slice(0, 10)), curve = res.curve.slice(s).map((v) => v / res.curve[s]);
  const bmap = new Map(res.bench.dates.map((d, i) => [String(d).slice(0, 10), res.bench.curve[i]])); let b0 = null;
  const bcurve = dates.map((d) => { const v = bmap.get(d); if (v != null && b0 == null) b0 = v; return v != null && b0 != null ? v / b0 : null; });
  const split = Math.floor(dates.length * 0.7);
  const seg = (c, a, b) => stats(c.slice(a, b).filter((v) => v != null));
  const S = { is: seg(curve, 0, split + 1), oos: seg(curve, split, dates.length), full: seg(curve, 0, dates.length) };
  const Bs = { is: seg(bcurve, 0, split + 1), oos: seg(bcurve, split, dates.length), full: seg(bcurve, 0, dates.length) };
  const r = rets(curve), dd = (() => { let p = 1; return curve.map((v) => { p = Math.max(p, v); return v / p - 1; }); })();
  const bdd = (() => { let p = 1; return bcurve.map((v) => { if (v == null) return null; p = Math.max(p, v); return v / p - 1; }); })();
  const W = res.weights.slice(s), gross = W.map((w) => (w ? Object.values(w).reduce((a, b) => a + Math.abs(b), 0) : null));
  // Rebalances: the trades the engine made after the first day (with real holdings the weights also move every day
  // with prices, so changes in weight are not trades).
  const reb = (res.trades || []).filter((x) => x.t > s).map((x) => { const i = x.t - s, ch = Object.entries(x.d); return { d: dates[i], n: ch.length, turn: ch.reduce((a, [, d]) => a + Math.abs(d), 0), gross: gross[i], top: ch.sort((p, q) => Math.abs(q[1]) - Math.abs(p[1])).slice(0, 3) }; });
  const totalTurn = reb.reduce((a, x) => a + x.turn, 0), years = dates.length / 252, costDrag = (totalTurn / years) * (costBps / 1e4);
  // monthly returns
  const months = new Map(); dates.forEach((d, i) => { if (!i) return; const k = d.slice(0, 7); months.set(k, (months.get(k) ?? 1) * (curve[i] / curve[i - 1])); });
  const yearsList = [...new Set([...months.keys()].map((k) => k.slice(0, 4)))];
  const annual = yearsList.map((y) => { let g = 1; for (const [k, v] of months) if (k.startsWith(y)) g *= v; return [y, g - 1]; });
  const name = byId[id].name, bname = bench === 'SPY' ? 'SPY' : bench === 'ew' ? 'Equal weight' : '60/40';
  const cfg = { version: id, engine: 'portfolio-trend.js trendPortfolio()', options: opt, benchmark: bname, universe: symbols.join(' '), ...(missing.length ? { noPrices: missing.join(' ') } : {}), firstDate: dates[0], lastDate: dates.at(-1), bars: dates.length, provider: demo ? (provider?.startsWith('SIMULATED') ? provider : 'SIMULATED (server sample)') : provider || ms.provider, split: '70/30 by date', startingCapital: capital };
  let hash = '—'; try { const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(cfg))); hash = [...new Uint8Array(buf)].map((x) => x.toString(16).padStart(2, '0')).join('').slice(0, 16); } catch { /* insecure context: no hash */ }
  const row = (label, k, fmt) => `<tr role="row"><td role="cell">${label}</td>${['is', 'oos', 'full'].map((p) => `<td class="n" role="cell">${S[p] ? fmt(S[p][k]) : '—'}</td><td class="n muted" role="cell">${Bs[p] ? fmt(Bs[p][k]) : '—'}</td>`).join('')}</tr>`;
  const money = (x) => (x == null ? '—' : x.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }));
  $('#out').innerHTML = `
    <div class="notice bt-stale" id="btStale" hidden><p></p><button type="button" class="btn sm primary" id="btAgain">Run again</button></div>
    ${demo ? `<div class="notice sim"><p><span class="sim-stamp">SIMULATED</span> This site has no market data, so these prices were generated in your browser. Every number below describes simulated data, not markets, and none of them says how ${esc(name)} did. Its <a href="/evidence.html#crosscheck">published results</a> used real prices.</p></div>` : ''}
    ${missing.length ? `<div class="notice" id="btMissing"><p><b>${missing.length} of ${missing.length + symbols.length} funds ${missing.length === 1 ? 'is' : 'are'} missing.</b> No prices came back for ${esc(missing.join(', '))}, so this run left ${missing.length === 1 ? 'it' : 'them'} out and is not the version as designed. Run it again to try for ${missing.length === 1 ? 'it' : 'them'}.</p></div>` : ''}
    ${opt.drift ? '<div class="notice"><p><b>Real execution.</b> Holdings move with their prices between trades, and each decision is traded at the next day\'s close. For the champion on all 21 rebalance calendars this cost about 0.02 in Sharpe (experiment A-003 on the <a href="/evidence.html#shortcuts">Evidence</a> page).</p></div>' : ''}
    <div class="notice"><p><b>Exploration, not evidence.</b> This run is not recorded and does not count as a try. The published, one-shot results are on the <a href="/evidence.html">Evidence</a> page; changing costs or versions here cannot change them.</p></div>
    <div id="btMoved"></div>
    <div class="metrics six">
      <div class="metric"><div class="m-l">Final value</div><div class="m-v">${money(capital * curve.at(-1))}</div><div class="m-s">from <b>${money(capital)}</b></div></div>
      <div class="metric"><div class="m-l">Out-of-sample Sharpe</div><div class="m-v">${num(S.oos?.sharpe)}</div><div class="m-s">${esc(bname)} <b>${num(Bs.oos?.sharpe)}</b></div></div>
      <div class="metric"><div class="m-l">Out-of-sample CAGR</div><div class="m-v">${spct(S.oos?.cagr)}</div><div class="m-s">${esc(bname)} <b>${spct(Bs.oos?.cagr)}</b></div></div>
      <div class="metric"><div class="m-l">Worst drawdown (full)</div><div class="m-v">−${pct(S.full?.maxDD)}</div><div class="m-s">${esc(bname)} <b>−${pct(Bs.full?.maxDD)}</b></div></div>
      <div class="metric"><div class="m-l">Turnover / year</div><div class="m-v">${num(totalTurn / years, 1)}×</div><div class="m-s">engine <b>${num(res.turnoverPerYear, 1)}×</b></div></div>
      <div class="metric"><div class="m-l">Cost drag / year</div><div class="m-v">${pct(costDrag, 2)}</div><div class="m-s">at <b>${num(costBps, 1)} bps</b></div></div>
    </div>
    <details class="rd-gloss" id="btGloss"><summary>Reading these numbers in plain words</summary><dl>
      <dt>Sharpe</dt><dd>Return for each unit of risk. Higher is better; above 1 is good, below 0.5 is weak.</dd>
      <dt>CAGR</dt><dd>Average yearly growth, as if the gain arrived smoothly each year.</dd>
      <dt>Worst drawdown</dt><dd>The biggest fall from a high point to a later low. It shows the worst stretch an investor sat through.</dd>
      <dt>Turnover / year</dt><dd>How much of the book is traded in a year. 6x means the whole book changed hands about six times.</dd>
      <dt>Cost drag / year</dt><dd>Yearly return lost to trading costs. 1 bps (basis point) is 0.01%.</dd>
      <dt>In-sample / out-of-sample</dt><dd>The first 70% of dates, where settings were chosen, and the last 30%, which they never saw. Trust the out-of-sample column more.</dd>
    </dl></details>
    <div class="card" id="segCard"><div class="card-h"><h2>Performance by segment</h2><div class="tools"><span class="split-steps"><span>In-sample</span><span>Out-of-sample</span><span class="muted">Cross-market: Evidence</span><span class="muted">Forward: paper record</span></span></div></div>
      <div class="card-b flush"><table class="cardtable" id="segTable" role="table"><thead role="rowgroup"><tr role="row"><th scope="col" role="columnheader"></th><th class="n" scope="col" role="columnheader">In-sample</th><th class="n" scope="col" role="columnheader">${esc(bname)}</th><th class="n" scope="col" role="columnheader">Out-of-sample</th><th class="n" scope="col" role="columnheader">${esc(bname)}</th><th class="n" scope="col" role="columnheader">Full period</th><th class="n" scope="col" role="columnheader">${esc(bname)}</th></tr></thead><tbody role="rowgroup">
      <tr class="seg-dates" role="row"><td class="muted" role="cell">Dates</td><td class="n mono" colspan="2" role="cell"><span>${esc(dates[0])}</span> → <span>${esc(dates[split])}</span></td><td class="n mono" colspan="2" role="cell"><span>${esc(dates[split])}</span> → <span>${esc(dates.at(-1))}</span></td><td class="n mono" colspan="2" role="cell">${S.full?.n ?? 0} days</td></tr>
      ${row('Total return', 'total', (v) => spct(v))}${row('CAGR', 'cagr', (v) => spct(v))}${row('Volatility', 'vol', (v) => pct(v))}${row('Sharpe', 'sharpe', (v) => num(v))}${row('Sortino', 'sortino', (v) => num(v))}${row('Max drawdown', 'maxDD', (v) => `−${pct(v)}`)}${row('Calmar', 'calmar', (v) => num(v))}
      </tbody></table></div></div>
    <div class="card"><div class="card-h"><h2>Equity curve (log scale)</h2><div class="tools"><span class="small-note">${touchFirst() ? 'Tap or slide along any chart' : 'Hover any chart'}: all charts follow</span></div></div><div class="card-b" id="cEq"></div></div>
    <div class="grid g2"><div class="card"><div class="card-h"><h3>Drawdown</h3></div><div class="card-b" id="cDd"></div></div><div class="card"><div class="card-h"><h3>Exposure (gross)</h3></div><div class="card-b" id="cExp"></div></div></div>
    <div class="grid g2"><div class="card"><div class="card-h"><h3>Rolling Sharpe (126 days)</h3></div><div class="card-b" id="cRs"></div></div><div class="card"><div class="card-h"><h3>Rolling volatility (63 days)</h3></div><div class="card-b" id="cRv"></div></div></div>
    ${robust(r)}
    <div class="card"><div class="card-h"><h2>Monthly returns</h2></div><div class="card-b flush"><div class="tablewrap" style="border:0;border-radius:0">${heatmap(months, yearsList, annual)}</div></div></div>
    <div class="card"><div class="card-h"><h2>Rebalance history</h2><div class="tools"><span class="small-note">${reb.length} rebalances · total turnover ${num(totalTurn, 1)}×</span><button type="button" class="btn sm" id="dlReb">Export CSV</button></div></div>
      <div class="tablewrap tall" style="border:0;border-radius:0"><table class="cardtable"><thead><tr><th scope="col">Date</th><th class="n" scope="col">Changes</th><th class="n" scope="col">Turnover</th><th class="n" scope="col">Gross after</th><th scope="col">Largest changes</th></tr></thead><tbody>${reb.slice().reverse().slice(0, 300).map((x) => `<tr><td class="mono">${x.d}</td><td class="n">${x.n}</td><td class="n">${pct(x.turn, 1)}</td><td class="n">${pct(x.gross, 0)}</td><td class="mono" style="font-size:.75rem">${x.top.map(([k, d]) => `<span class="${d > 0 ? 'pos' : 'neg'}">${k} ${d > 0 ? '+' : '−'}${Math.abs(d * 100).toFixed(1)}%</span>`).join(' · ')}</td></tr>`).join('')}</tbody></table></div></div>
    <div class="card"><div class="card-h"><h2>Reproducibility</h2><div class="tools"><span class="badge">config ${esc(hash)}</span><button type="button" class="btn sm" id="btLink">Copy link</button><button type="button" class="btn sm" id="dlCfg">Download config</button></div></div><div class="card-b">
      <pre class="code" tabindex="0">${esc(JSON.stringify(cfg, null, 2))}</pre>
      <p class="small-note" style="margin:8px 0 0">Same engine as <code>npm run portfolio</code> and the paper record. The published holdout used data up to its own run date; a backtest run later includes newer days, so its numbers can differ. Ran in ${num(took / 1000, 1)} s in your browser.</p></div></div>`;
  tsChart($('#cEq'), { still: !!before, dates, series: [{ values: curve.map((v) => v * capital), color: 'var(--blue)', label: name, width: 2 }, { values: bcurve.map((v) => (v == null ? null : v * capital)), color: 'var(--neu)', label: bname, dash: true }], split, log: true, fmtY: (v) => money(v), h: 260, label: `Equity of ${name} against ${bname}` });
  tsChart($('#cDd'), { still: !!before, dates, series: [{ values: dd, color: 'var(--neg)', label: name }, { values: bdd, color: 'var(--neu)', label: bname, dash: true }], area: { values: dd, fill: 'rgba(240,100,100,.15)' }, split, zero: 0, fmtY: (v) => pct(v, 0), label: 'Drawdown' });
  tsChart($('#cExp'), { still: !!before, dates, series: [{ values: gross, color: 'var(--cyan)', label: 'Gross exposure' }], split, zero: 0, fmtY: (v) => pct(v, 0), label: 'Gross exposure' });
  tsChart($('#cRs'), { still: !!before, dates, series: [{ values: [null, ...rolling(r, 126, sharpeOf)], color: 'var(--blue)', label: 'Sharpe 126d' }], split, zero: 0, fmtY: (v) => num(v, 1), label: 'Rolling Sharpe' });
  tsChart($('#cRv'), { still: !!before, dates, series: [{ values: [null, ...rolling(r, 63, volOf)], color: 'var(--warn)', label: 'Vol 63d' }, { values: dates.map(() => opt.volTarget), color: 'var(--muted)', label: 'Target', dash: true }], split, fmtY: (v) => pct(v, 0), label: 'Rolling volatility' });
  $('#dlCfg').addEventListener('click', () => download(`compass-backtest-${id}-${hash}.json`, JSON.stringify(cfg, null, 2), 'application/json'));
  $('#dlReb').addEventListener('click', () => download(`compass-rebalances-${id}.csv`, ['date,changes,turnover,gross_after', ...reb.map((x) => `${x.d},${x.n},${x.turn.toFixed(4)},${x.gross.toFixed(4)}`)].join('\n'), 'text/csv'));
  $('#btAgain').addEventListener('click', () => $('#cfg').requestSubmit());
  $('#btLink').addEventListener('click', async () => {
    const url = location.origin + linkTo(set), ok = await navigator.clipboard?.writeText(url).then(() => true, () => false) ?? false;
    toast(ok ? 'Link to these settings copied.' : 'The link could not be copied. The address of this page holds the same settings.');
  });
  if (before && changed.length) $('#btMoved').innerHTML = movedHtml(changed, before.v, texts($('#out'), '.metric .m-v', metricKey));
  // The first run's results rise into place; a re-run moves from the last results to the new ones instead.
  if (before) settle(before); else riseIn($('#out'), { stagger: 45 });
  toast(`${name}: backtest finished${demo ? ' on SIMULATED data' : ''}.`);
}

/** What the changed settings did to the headline figures: the last run's value, then this one's. */
function movedHtml(changed, was, now) {
  const moves = [...now].filter(([k, v]) => was.has(k) && was.get(k) !== v);
  return `<div class="rep-delta"><p><strong>${esc(changed.join(', '))}</strong>${moves.length ? '' : ' <span class="muted">The headline figures did not move.</span>'}</p>${moves.length ? `<dl>${moves.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd><span class="was">${esc(was.get(k))}</span> <span aria-hidden="true">→</span><span class="visually-hidden">to</span> <b>${esc(v)}</b></dd></div>`).join('')}</dl>` : ''}</div>`;
}
/** The same two robustness checks a Screening report runs, on this run's daily returns. */
function robust(r) {
  const c = concentration(r), d = drawdownRange(r), t = triesRoom(r);
  if (!c && !d) return '';
  return `<div class="card" id="btRobust"><div class="card-h"><h2>How fragile is this result?</h2></div><div class="card-b"><div class="pairs">${c ? concentrationHtml(c) : ''}${d ? drawdownHtml(d) : ''}${t ? triesHtml(t, { of: 'the whole run above' }) : ''}</div></div></div>`;
}
function heatmap(months, years, annual) {
  const M = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const cell = (v) => { if (v == null) return '<td></td>'; const x = v - 1, a = Math.min(1, Math.abs(x) / 0.05); return `<td class="n" style="background:${x >= 0 ? `rgba(32,201,151,${(0.08 + a * 0.45).toFixed(2)})` : `rgba(240,100,100,${(0.08 + a * 0.45).toFixed(2)})`};color:var(--text)">${x >= 0 ? '+' : '−'}${Math.abs(x * 100).toFixed(1)}</td>`; };
  return `<table class="cardtable heat"><thead><tr><th scope="col">Year</th>${M.map((m) => `<th class="n" scope="col">${m}</th>`).join('')}<th class="n" scope="col">Year %</th></tr></thead><tbody>${years.slice().reverse().map((y) => `<tr><td class="mono">${y}</td>${M.map((_, i) => cell(months.get(`${y}-${String(i + 1).padStart(2, '0')}`))).join('')}<td class="n"><b class="${annual.find((a) => a[0] === y)[1] >= 0 ? 'pos' : 'neg'}">${spct(annual.find((a) => a[0] === y)[1], 1)}</b></td></tr>`).join('')}</tbody></table>`;
}
window.__pageReady = true;

document.getElementById('emptyRun')?.addEventListener('click', () => document.getElementById('cfg').requestSubmit());
