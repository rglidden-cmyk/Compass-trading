// EVID: evidence report on returns from the user's own backtester. The file is read in the browser and analysed in
// the worker (validate.js); nothing is uploaded. Loaded on first use.
import { formatReport, reportSummary, encodeSummary, decodeSummary } from '../validate.js';
import { recordExperiment, evidenceArgs } from './expstore.js';
import { track } from './telemetry.js';
import { runBacktestJob } from './btworker.js';
import { PANELS } from './panels/registry.js';
import { S, save } from './state.js';
import { $, esc } from './util.js';

const sg = (x, d = 1) => (x == null || !Number.isFinite(x) ? '—' : `${x > 0 ? '+' : x < 0 ? '−' : ''}${Math.abs(x * 100).toFixed(d)}%`);
const p1 = (x, d = 1) => (x == null || !Number.isFinite(x) ? '—' : `${(x * 100).toFixed(d)}%`);
const n2 = (x) => (x == null || !Number.isFinite(x) ? '—' : x.toFixed(2));
const TONE = { robust: 'up', promising: 'up', competitive: '', under: 'down', insufficient: 'warn' };
const tile = (l, v, c = '') => `<div class="tile"><span>${l}</span><b class="${c}">${v}</b></div>`;

/** A labelled, simulated example so people can see a report before exporting their own returns. */
export function sampleCsv() {
  let s = 20240601;
  const rand = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2 ** 32; };
  const g = () => Math.sqrt(-2 * Math.log(rand() || 1e-9)) * Math.cos(2 * Math.PI * rand());
  const rows = ['date,strategy,benchmark,variant_fast'];
  const d = new Date(Date.UTC(2019, 0, 2));
  for (let n = 0; n < 1500;) {
    const w = d.getUTCDay();
    if (w > 0 && w < 6) {
      const b = 0.0004 + 0.011 * g();
      rows.push(`${d.toISOString().slice(0, 10)},${(0.8 * b + 0.0002 + 0.004 * g()).toFixed(6)},${b.toFixed(6)},${(0.9 * b + 0.006 * g()).toFixed(6)}`);
      n++;
    }
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return rows.join('\n');
}

function chart(c, start) {
  const w = 700, h = 200, lines = [{ name: 'Strategy', v: c.strategy, color: 'var(--accent)', wd: 2 }, { name: 'Benchmark', v: c.benchmark, color: 'var(--muted)', wd: 1.5, dash: true }];
  const all = lines.flatMap((l) => l.v), lo = Math.min(...all), hi = Math.max(...all), n = c.dates.length;
  const y = (v) => h - 8 - ((Math.log(v) - Math.log(lo)) / (Math.log(hi) - Math.log(lo) || 1)) * (h - 16);
  const x = (i) => ((i / (n - 1)) * w).toFixed(1);
  const step = Math.max(1, Math.floor(n / 700));
  const path = (v) => v.map((val, i) => (i % step === 0 || i === n - 1 ? `${x(i)},${y(val).toFixed(1)}` : null)).filter(Boolean).join(' ');
  return `<figure class="cchart"><svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" role="img" aria-label="Growth of 10,000: strategy ${sg(c.strategy.at(-1) / 10000 - 1)}, benchmark ${sg(c.benchmark.at(-1) / 10000 - 1)} (log scale). Holdout starts at the dashed line.">
    <line x1="${x(start)}" x2="${x(start)}" y1="0" y2="${h}" stroke="var(--warn)" stroke-dasharray="4 4" vector-effect="non-scaling-stroke"/>
    ${lines.map((l) => `<polyline fill="none" stroke="${l.color}" stroke-width="${l.wd}" ${l.dash ? 'stroke-dasharray="5 4"' : ''} points="${path(l.v)}" vector-effect="non-scaling-stroke"/>`).join('')}</svg>
    <figcaption>${lines.map((l) => `<span><i style="background:${l.color}"></i>${l.name} ${sg(l.v.at(-1) / 10000 - 1, 0)}</span>`).join('')}<span class="muted">${esc(c.dates[0])} → ${esc(c.dates.at(-1))} · log scale · dashed line = holdout start</span></figcaption></figure>`;
}

function reportHtml(rep, sample) {
  if (!rep.ok) return `<section class="evidence"><p class="down"><b>Could not build a report.</b></p><ul>${rep.errors.map((e) => `<li>${esc(e)}</li>`).join('')}</ul>${rep.warnings.length ? `<ul class="muted">${rep.warnings.map((w) => `<li>${esc(w)}</li>`).join('')}</ul>` : ''}</section>`;
  const st = rep.stats, mt = rep.meta, f = rep.full, o = rep.oos, rc = rep.realityCheck;
  const startIdx = rep.curve.dates.indexOf(mt.holdoutStart);
  return `<section class="evidence ev-${rep.evidence.key}" data-evreport>
    <div class="ev-head"><span class="ev-label ${TONE[rep.evidence.key] || ''}" data-verdict>${esc(rep.evidence.label)}</span>
      <span class="muted">${esc(mt.strategy)} vs ${esc(mt.benchmark || 'cash')} · holdout from ${esc(mt.holdoutStart)} (${mt.holdoutDeclared ? 'declared' : 'last 30%, not declared'})</span>
      ${sample ? '<span class="badge demo">SAMPLE DATA: NOT EVIDENCE</span>' : ''}</div>
    <ul class="ev-why">${rep.evidence.why.map((w) => `<li>${esc(w)}</li>`).join('')}</ul>
    ${rep.warnings.length ? `<div class="ev-warn">${rep.warnings.map((w) => `<p class="warn" style="margin:2px 0;font-size:12px">⚠ ${esc(w)}</p>`).join('')}</div>` : ''}
    ${startIdx > 0 ? chart(rep.curve, startIdx) : ''}
    <h4>Holdout statistics (strategy minus ${esc(mt.benchmark || 'cash')}, daily)</h4>
    <div class="tiles stats">
      ${tile('Excess return / yr', sg(st.excessAnnual), st.excessAnnual > 0 ? 'up' : 'down')}
      ${tile('95% interval', `${sg(st.excessCI.lo)} to ${sg(st.excessCI.hi)}`)}
      ${tile('Newey-West t', n2(st.neweyWest.t), Math.abs(st.neweyWest.t) >= 2 ? (st.neweyWest.t > 0 ? 'up' : 'down') : '')}
      ${tile('Prob. Sharpe > 0', p1(st.psr, 0))}
      ${tile(`Deflated Sharpe (${st.trials} trial${st.trials === 1 ? '' : 's'})`, p1(st.dsr, 0), st.dsr >= 0.95 ? 'up' : '')}
      ${tile('Sharpe: strategy · benchmark', `${n2(o.sharpe)} · ${n2(benchSharpe(rep))}`)}
      ${tile('Worst drop: strategy · benchmark', `${sg(-o.maxDD, 0)} · ${sg(-o.benchMaxDD, 0)}`)}
      ${tile('Holdout length', `${mt.oosReturns} ${mt.frequency === 'daily' ? 'days' : mt.frequency === 'weekly' ? 'weeks' : 'months'}`)}
    </div>
    ${sufficiencyHtml(rep)}
    ${rep.factorModel ? factorHtml(rep.factorModel) : ''}
    <h4>Full period</h4>
    <div class="tiles stats">
      ${tile('Sharpe', n2(f.sharpe))}${tile('Volatility / yr', p1(f.vol, 0))}${tile('1-day VaR 95%', p1(f.var95, 2))}
      ${tile('Expected shortfall 95%', p1(f.es95, 2))}${tile('Worst drop', sg(-f.maxDD, 0))}${tile('Beta to benchmark', n2(f.beta))}
      ${tile('Information ratio', n2(f.informationRatio))}${tile('Up / down capture', `${n2(f.upsideCapture)} / ${n2(f.downsideCapture)}`)}
    </div>
    ${rc ? `<h4>White's Reality Check (${rc.K} variants)</h4><p data-rc>Best on the holdout: <b>${esc(rc.names[rc.best])}</b>, ${sg(rc.bestMeanAnnual)} a year over the benchmark. p = ${rc.p.toFixed(3)}: ${rc.p < 0.05 ? 'unlikely to be luck from trying all of them.' : 'could easily be luck from trying all of them.'}</p>` : ''}
    <h4>Calendar years</h4>
    <div class="scan-wrap"><table class="scan"><tr><th>Year</th><th>Strategy</th><th>Benchmark</th><th>Ahead?</th></tr>
      ${rep.years.map((yr) => `<tr${yr.complete ? '' : ' class="muted"'}><td class="mono">${esc(yr.year)}${yr.complete ? '' : ' (part)'}</td><td class="mono ${yr.ret >= 0 ? 'up' : 'down'}">${sg(yr.ret)}</td><td class="mono">${sg(yr.bench)}</td><td>${yr.ret > yr.bench ? '✓' : '—'}</td></tr>`).join('')}</table></div>
    <div class="row" style="gap:8px;margin-top:10px;flex-wrap:wrap"><button data-dltxt>Download report (.txt)</button><button data-dljson>Download JSON</button><button data-share>Copy share link (summary only)</button><span class="muted" data-sharemsg style="font-size:12px"></span></div>
    <p class="muted" style="font-size:12px;margin:6px 0 0" data-saved>${sample ? 'Sample runs are not saved to the research log.' : 'Saved to the research log (EXP) with a fingerprint of your file; the returns themselves are not stored.'}</p>
    <p class="muted" style="font-size:12px;margin:8px 0 0">Interval: stationary block bootstrap (400 resamples, 20-day blocks). Deflated Sharpe corrects for ${st.trials} trial(s) (Bailey &amp; López de Prado); it is only as honest as the trial count you enter. Historical analysis of the returns you supplied; Compass can't see how they were produced, so look-ahead or survivorship bias in your backtest will pass straight through. Not a forecast and not investment advice.</p>
  </section>`;
}

function sufficiencyHtml(rep) {
  const su = rep.sufficiency;
  if (!su) return '';
  const items = [];
  if (su.minBacktestYears > 0) items.push(`<li>${su.enough ? '✓' : '⚠'} Minimum backtest length for a holdout Sharpe of ${n2(rep.oos.sharpe)} after ${rep.stats.trials} trials: <b>${su.minBacktestYears.toFixed(1)} years</b>; you have ${su.haveYears.toFixed(1)}. ${su.enough ? '' : 'With this many versions tried, a result this size could be the luck of the best one.'}</li>`);
  if (su.moreMonthsNeeded != null) items.push(`<li>${su.moreMonthsNeeded === 0 ? '✓ The holdout is long enough for the excess return to reach t = 1.96 at its current size.' : `⚠ About <b>${su.moreMonthsNeeded} more months</b> of untouched or live data would be needed for the excess return to reach t = 1.96 at its current size.`}</li>`);
  return items.length ? `<h4>What it would take</h4><ul class="ev-why" data-suff>${items.join('')}</ul>` : '';
}

function factorHtml(f) {
  return `<h4>Factor-adjusted alpha (${f.factors.map(esc).join(', ')}${f.riskFree ? `, excess over ${esc(f.riskFree)}` : ''})</h4>
    <div class="tiles stats" data-factors>${tile('Alpha / yr', sg(f.alphaAnnual), Math.abs(f.alphaT) >= 2 ? (f.alphaAnnual > 0 ? 'up' : 'down') : '')}${tile('Alpha t-stat', n2(f.alphaT))}${tile('R²', n2(f.r2))}
    ${f.loadings.map((l) => tile(`${esc(l.factor)} loading`, `${n2(l.beta)} (t ${l.t.toFixed(1)})`)).join('')}</div>
    <p class="muted" style="font-size:12px;margin:4px 0 0">OLS on the full period with your factor columns; standard errors assume independent errors. A large raw excess return with little alpha means the result is mostly factor exposure you could buy cheaply.</p>`;
}

function sharedHtml(sum) {
  const lbl = { daily: 'daily', weekly: 'weekly', monthly: 'monthly' }[sum.frequency];
  return `<section class="evidence ev-${sum.key}" data-shared>
    <div class="ev-head"><span class="ev-label ${TONE[sum.key] || ''}" data-verdict>${esc(sum.label)}</span><span class="muted">shared summary · ${esc(sum.strategy || 'strategy')} vs ${esc(sum.benchmark || 'cash')} · ${esc(sum.from || '')} → ${esc(sum.to || '')} · ${sum.n ?? '—'} ${lbl} returns</span></div>
    <ul class="ev-why">${sum.why.map((w) => `<li>${esc(w)}</li>`).join('')}</ul>
    <div class="tiles stats">
      ${tile('Holdout excess / yr', sg(sum.excess), sum.excess > 0 ? 'up' : 'down')}${tile('95% interval', `${sg(sum.lo)} to ${sg(sum.hi)}`)}
      ${tile('Newey-West t', n2(sum.nwt))}${tile(`Deflated Sharpe (${sum.trials ?? '?'} trials)`, p1(sum.dsr, 0))}
      ${tile('Holdout Sharpe', n2(sum.sharpe))}${tile('Worst drop · benchmark', `${sg(-sum.dd, 0)} · ${sg(-sum.bdd, 0)}`)}
      ${sum.alpha != null ? tile('Factor alpha / yr', `${sg(sum.alpha)} (t ${n2(sum.alphaT)})`) : ''}${sum.rcp != null ? tile('Reality Check p', n2(sum.rcp)) : ''}
    </div>
    <p class="muted" style="font-size:12px">Holdout from ${esc(sum.holdout || '—')} (${sum.declared ? 'declared by the author' : 'last 30%, not declared'}). This link carries only the summary; Compass never saw the author's code and this page can't verify how the returns were produced.</p>
  </section>`;
}

function benchSharpe(rep) {
  // Sharpe of the benchmark over the holdout, from the curve (same definition as risk.js).
  const c = rep.curve.benchmark, i0 = rep.curve.dates.indexOf(rep.meta.holdoutStart);
  const r = c.slice(Math.max(0, i0)).slice(1).map((v, i) => v / c[Math.max(0, i0) + i] - 1);
  const m = r.reduce((a, b) => a + b, 0) / (r.length || 1);
  const s = Math.sqrt(r.reduce((a, b) => a + (b - m) ** 2, 0) / Math.max(1, r.length - 1));
  return s > 0 ? (m / s) * Math.sqrt(252) : 0;
}

function download(name, text, type) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a');
  a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const SNIPPETS = `# pandas (any backtester that gives you an equity or returns series)
rets = equity.pct_change().dropna()
pd.DataFrame({'strategy': rets, 'benchmark': spy.pct_change()}).dropna().to_csv('returns.csv', index_label='date')

# Backtrader: add the analyzer before cerebro.run()
cerebro.addanalyzer(bt.analyzers.TimeReturn, _name='tr', timeframe=bt.TimeFrame.Days)
r = cerebro.run()[0].analyzers.tr.get_analysis()
pd.Series(r, name='strategy').to_csv('returns.csv', index_label='date')

# vectorbt
pf.returns().rename('strategy').to_csv('returns.csv', index_label='date')

# QuantConnect research notebook (after a backtest)
eq = api.read_backtest(project_id, backtest_id).charts['Strategy Equity'].series['Equity'].values
pd.Series({v.time.date(): v.close for v in eq}, name='equity').to_csv('returns.csv', index_label='date')
# (an equity column is converted to returns automatically)`;

PANELS.EVID = async function EVID(body, sym, opt = {}) {
  S.evid ||= { trials: 1, holdout: '' };
  body.innerHTML = `<div class="evid">
    <div data-sharedout></div>
    <p style="margin-top:0">Already backtest in Python, QuantConnect, Backtrader or a spreadsheet? Export your strategy's <b>daily returns</b> and get an honest second opinion: is the edge real, or luck, overfitting from trying many versions, or just the benchmark?</p>
    <form data-evform>
      <div class="row" style="gap:10px;flex-wrap:wrap;align-items:flex-end">
        <label>CSV file <input type="file" name="file" accept=".csv,.txt,text/csv"></label>
        <label>Versions you tried <input type="number" name="trials" min="1" max="100000" step="1" value="${Number(S.evid.trials) || 1}" style="width:90px" title="Every parameter set, rule tweak or idea you tested before this one. It drives the Deflated Sharpe."></label>
        <label>First date you did NOT tune on <input type="date" name="holdout" value="${esc(S.evid.holdout || '')}"></label>
        <button class="primary" type="submit">Run evidence report</button>
        <button type="button" data-sample>Try a sample</button>
      </div>
      <details style="margin-top:8px"><summary>…or paste CSV text</summary><textarea name="text" rows="6" style="width:100%;box-sizing:border-box;margin-top:6px" placeholder="date,strategy,benchmark&#10;2021-01-04,0.0042,0.0031&#10;2021-01-05,-0.0010,0.0007"></textarea></details>
      <details class="muted" style="margin-top:6px;font-size:12px"><summary>File format</summary>
        <p>First column: dates (YYYY-MM-DD), one row per trading day. Next: your strategy's daily returns as decimals (0.012), as percent (name the column with "%"), or an equity curve (positive values; converted to returns). Optional: a column named <code>benchmark</code> (or SPY / market) with the benchmark's daily returns. Any other numeric columns are variants you also tried; they feed White's Reality Check.</p>
        <p>Optional factor columns named <code>Mkt-RF</code>, <code>SMB</code>, <code>HML</code>, <code>RMW</code>, <code>CMA</code>, <code>Mom</code> and <code>RF</code> (as in Ken French's data library, percent or decimals) add a factor-adjusted alpha. Weekly and monthly rows also work.</p>
        <p><b>Export snippets</b></p>
        <pre class="snip" data-snips>${esc(SNIPPETS)}</pre>
        <p>Command line: <code>npm run evidence -- returns.csv --trials 20 --holdout 2023-01-01</code></p>
      </details>
      <p class="muted" style="font-size:12px;margin:6px 0 0">Your file is analysed in this browser and is never uploaded.</p>
    </form>
    <div data-evout></div></div>`;
  const form = $('[data-evform]', body), out = $('[data-evout]', body);
  if (opt.shared) {
    const sum = decodeSummary(opt.shared);
    $('[data-sharedout]', body).innerHTML = sum ? `${sharedHtml(sum)}<p><b>Check your own backtest the same way:</b></p>` : '<p class="warn">That share link is damaged or out of date.</p>';
    if (sum) track('shared_view_open');
  }
  const run = async (text, source) => {
    const fd = new FormData(form);
    const trials = Math.max(1, Math.floor(Number(fd.get('trials')) || 1));
    const holdout = String(fd.get('holdout') || '');
    S.evid = { trials, holdout }; save();
    out.innerHTML = '<p class="muted">Running the evidence checks…</p>';
    let rep;
    try {
      rep = await runBacktestJob({ type: 'evidence', text, opt: { trials, holdoutStart: holdout || undefined }, source });
    } catch (e) {
      track('evidence_report_error', { source });
      out.innerHTML = `<section class="evidence"><p class="down"><b>Could not read that file.</b> ${esc(e.message)}</p></section>`;
      return;
    }
    out.innerHTML = reportHtml(rep, source === 'sample');
    if (!rep.ok) { track('evidence_report_error', { source }); return; }
    if (source !== 'sample') { recordExperiment(evidenceArgs(rep, text)); track('evidence_saved'); }
    $('[data-share]', out).onclick = async () => {
      const link = `${location.origin}/#evid=${encodeSummary(reportSummary(rep))}`;
      const m = $('[data-sharemsg]', out);
      try { await navigator.clipboard.writeText(link); m.textContent = 'Link copied. It carries the verdict and headline numbers only, never your returns.'; }
      catch { m.innerHTML = `Copy this link: <input readonly data-sharelink value="${esc(link)}" style="width:260px">`; const inp = $('[data-sharelink]', m); inp.onfocus = () => inp.select(); inp.focus(); }
      track('result_shared');
    };
    $('[data-dltxt]', out).onclick = () => download('compass-evidence-report.txt', formatReport(rep), 'text/plain');
    $('[data-dljson]', out).onclick = () => { const { curve, ...rest } = rep; download('compass-evidence-report.json', JSON.stringify(rest, (k, v) => (typeof v === 'number' && !Number.isFinite(v) ? null : v), 2), 'application/json'); };
  };
  form.onsubmit = async (e) => {
    e.preventDefault();
    const fd = new FormData(form);
    const file = fd.get('file');
    if (file && file.size) {
      if (file.size > 5 * 1024 * 1024) { out.innerHTML = '<p class="warn">That file is over 5 MB. Export daily returns only (date and a few columns).</p>'; return; }
      return run(await file.text(), 'file');
    }
    const text = String(fd.get('text') || '').trim();
    if (text) return run(text, 'paste');
    out.innerHTML = '<p class="warn">Choose a CSV file, paste CSV text, or try the sample.</p>';
  };
  $('[data-sample]', body).onclick = () => { $('textarea[name=text]', form).value = ''; run(sampleCsv(), 'sample'); };
};
