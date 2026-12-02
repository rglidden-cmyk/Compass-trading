// EXP: the research log (every Strategy Lab and Portfolio Lab run, comparable, exportable and re-runnable) and the
// counsel monitor (logged counsel reads scored against what happened 20 trading days later).
import { reproduces, compare, scoreCalls, importExperiments } from '../experiments.js';
import { track } from './telemetry.js';
import { runBacktestJob } from './btworker.js';
import { researchBars } from './data.js';
import { experiments, clearExperiments, replaceExperiments, recordExperiment, backtestArgs, portfolioArgs, calls, clearCalls } from './expstore.js';
import { PANELS } from './panels/registry.js';
import { $, esc, skeleton } from './util.js';

const sg = (x, d = 1) => (x == null || !Number.isFinite(x) ? '—' : `${x > 0 ? '+' : x < 0 ? '−' : ''}${Math.abs(x).toFixed(d)}`);
const cls = (x) => (x > 0 ? 'up' : x < 0 ? 'down' : '');
const when = (ms) => new Date(ms).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
const what = (e) => (e.kind === 'evidence' ? `your returns · ${e.config.trials} trial(s)${e.config.holdout ? ` · holdout ${e.config.holdout}` : ''}${e.config.benchmark ? ` · vs ${e.config.benchmark}` : ''}` : e.kind === 'backtest' ? `${e.config.strategy}${Object.keys(e.config.params || {}).length ? ` (${Object.entries(e.config.params).map(([k, v]) => `${k} ${typeof v === 'object' ? '…' : v}`).join(', ')})` : ''}` : `${e.config.select} · ${e.config.weighting} · top ${e.config.topK} · every ${e.config.rebalance}d`);

PANELS.EXP = async function EXP(body, sym, opt = {}) {
  const tab = opt.tab || 'runs';
  body.innerHTML = `<div class="row" role="tablist" style="margin-bottom:10px"><button role="tab" aria-selected="${tab === 'runs'}" class="${tab === 'runs' ? 'primary' : ''}" data-tab="runs">Experiments</button><button role="tab" aria-selected="${tab === 'calls'}" class="${tab === 'calls' ? 'primary' : ''}" data-tab="calls">Counsel monitor</button></div><div data-exp></div>`;
  body.querySelectorAll('[data-tab]').forEach((b) => { b.onclick = () => PANELS.EXP(body, sym, { tab: b.dataset.tab }); });
  const box = $('[data-exp]', body);
  if (tab === 'calls') return renderCalls(box, body, sym);
  return renderRuns(box, body, sym);
};

function renderRuns(box, body, sym) {
  const list = experiments();
  const importer = `<label class="btn-like" style="font-size:12px">Import JSON <input type="file" accept=".json,application/json" data-import style="display:none"></label>`;
  const wireImport = () => {
    const inp = $('[data-import]', box);
    if (!inp) return;
    inp.onchange = async () => {
      const f = inp.files?.[0];
      if (!f) return;
      try {
        const r = importExperiments(experiments(), JSON.parse(await f.text()));
        replaceExperiments(r.list);
        renderRuns(box, body, sym);
        const m = $('[data-xmsg]', box);
        if (m) m.textContent = `Imported ${r.added}; ${r.duplicates} already here; ${r.skipped} skipped as invalid.`;
      } catch (e) { box.insertAdjacentHTML('afterbegin', `<p class="warn" style="font-size:12px">${esc(e.message)}</p>`); }
    };
  };
  if (!list.length) { box.innerHTML = `${importer}<p class="muted">No experiments yet. Every evidence report (<span class="mono">EVID</span>) and every run in Strategy Lab (<span class="mono">BT</span>) and Portfolio Lab (<span class="mono">PLAB</span>) is recorded here with its settings and data.</p>`; wireImport(); return; }
  box.innerHTML = `<div class="row" style="margin-bottom:8px"><button data-compare disabled>Compare 2 selected</button><button data-export>Export JSON</button>${importer}<button data-clear>Clear log</button><span class="muted" data-xmsg style="font-size:12px"></span></div>
    <div class="scan-wrap"><table class="scan"><thead><tr><th></th><th style="text-align:left">When</th><th style="text-align:left">Type</th><th style="text-align:left">On</th><th style="text-align:left">Rules</th><th>Data</th><th style="text-align:left">Evidence</th><th>Total</th><th>Bench</th><th>Sharpe</th><th>Worst drop</th><th>Unseen excess/yr</th><th>DSR</th><th></th></tr></thead><tbody>
    ${list.map((e, i) => `<tr><td><input type="checkbox" data-sel="${i}" aria-label="Select experiment ${i + 1}" /></td><td style="text-align:left">${when(e.at)}</td><td style="text-align:left">${e.kind === 'backtest' ? 'Strategy' : e.kind === 'evidence' ? 'Evidence' : 'Portfolio'}</td>
      <td style="text-align:left" class="mono">${esc(e.subject)}</td><td style="text-align:left">${esc(what(e))}</td>
      <td>${e.data.kind === 'simulated' ? '<span class="badge demo">SIM</span>' : e.data.kind === 'user-supplied' ? `<span class="badge" title="Fingerprint of your file: the same value means the same data">${esc(e.data.provider)}</span>` : `<span class="badge live">${esc(e.data.provider)}</span>`}</td>
      <td style="text-align:left">${esc(e.results.evidence)}</td><td class="${cls(e.results.totalPct)}">${sg(e.results.totalPct, 0)}%</td><td>${sg(e.results.bhTotalPct, 0)}%</td>
      <td>${e.results.sharpe?.toFixed(2) ?? '—'}</td><td>−${e.results.maxDDPct?.toFixed(0)}%</td><td class="${cls(e.results.oosExcessAnnual)}">${sg((e.results.oosExcessAnnual ?? 0) * 100)}%</td><td>${e.results.dsr == null ? '—' : `${(e.results.dsr * 100).toFixed(0)}%`}</td>
      <td>${e.kind === 'evidence' ? '<span class="muted" style="font-size:11px" title="Your returns are not stored. Run the file again in EVID; the same fingerprint means the same data.">re-run in EVID</span>' : `<button data-rerun="${i}">Re-run</button>`}</td></tr>`).join('')}</tbody></table></div>
    <div data-xout style="margin-top:10px"></div>
    <p class="muted" style="font-size:12px">Kept in this browser (last 200). Each record holds the exact settings, the data source and coverage, and the app version, so a re-run shows whether it reproduces. A different result on the same settings usually means the data changed (new bars, or keys added).</p>`;
  wireImport();
  const msg = $('[data-xmsg]', box), out = $('[data-xout]', box);
  const sel = () => [...box.querySelectorAll('[data-sel]:checked')].map((x) => list[Number(x.dataset.sel)]);
  box.querySelectorAll('[data-sel]').forEach((c) => { c.onchange = () => { $('[data-compare]', box).disabled = sel().length !== 2; }; });
  $('[data-compare]', box).onclick = () => {
    const [a, b] = sel();
    const c = compare(a, b);
    out.innerHTML = `<div class="card"><h3>Comparison</h3>${c.sameData ? '' : '<p class="warn">These ran on different data, so differences may come from the data, not the settings.</p>'}
      <table><tr><th style="text-align:left">Setting</th><th>A (${when(a.at)})</th><th>B (${when(b.at)})</th></tr>${c.config.length ? c.config.map((x) => `<tr><td style="text-align:left">${esc(x.key)}</td><td class="mono">${x.a === undefined ? '—' : esc(JSON.stringify(x.a))}</td><td class="mono">${x.b === undefined ? '—' : esc(JSON.stringify(x.b))}</td></tr>`).join('') : '<tr><td colspan="3" class="muted">Same settings.</td></tr>'}</table>
      <table style="margin-top:8px"><tr><th style="text-align:left">Result</th><th>A</th><th>B</th></tr>${c.results.map((x) => `<tr><td style="text-align:left">${esc(x.key)}</td><td class="mono">${typeof x.a === 'number' ? x.a.toFixed(3) : x.a == null ? '—' : esc(String(x.a))}</td><td class="mono">${typeof x.b === 'number' ? x.b.toFixed(3) : x.b == null ? '—' : esc(String(x.b))}</td></tr>`).join('')}</table></div>`;
  };
  $('[data-export]', box).onclick = () => {
    track('experiment_exported');
    const blob = new Blob([JSON.stringify({ exportedAt: new Date().toISOString(), experiments: list }, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = `compass-experiments-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  $('[data-clear]', box).onclick = () => { clearExperiments(); PANELS.EXP(body, sym, { tab: 'runs' }); };
  box.querySelectorAll('[data-rerun]').forEach((b) => {
    b.onclick = async () => {
      const orig = list[Number(b.dataset.rerun)];
      msg.textContent = 'Re-running…';
      try {
        let rec;
        if (orig.kind === 'backtest') {
          const c = orig.config;
          const d = await researchBars(orig.subject, c.range);
          const outJob = await runBacktestJob({ type: 'run', bars: d.bars, key: c.strategy, params: c.params, opt: c.opt, robustShare: c.robustShare });
          rec = recordExperiment(backtestArgs({ sym: orig.subject, key: c.strategy, params: c.params, range: c.range, opt: c.opt, robustShare: c.robustShare, d, out: outJob }));
        } else {
          const { runPortfolio } = await import('./portfolio-lab.js');
          const { syms, ...cfg } = orig.config;
          const { list: l, spy, r } = await runPortfolio(cfg, syms);
          rec = recordExperiment(portfolioArgs({ cfg, syms, subject: orig.subject, list: l, spy, r }));
        }
        const v = reproduces(orig, rec);
        track('experiment_reproduced');
        msg.innerHTML = `<span class="${v.ok ? 'up' : 'warn'}">${esc(v.why)}</span>`;
        setTimeout(() => { if (body.isConnected) PANELS.EXP(body, sym, { tab: 'runs' }).then(() => { const m = body.querySelector('[data-xmsg]'); if (m) m.innerHTML = `<span class="${v.ok ? 'up' : 'warn'}">${esc(v.why)}</span>`; }); }, 50);
      } catch (ex) { msg.textContent = ex.message; }
    };
  });
}

async function renderCalls(box, body, sym) {
  const all = calls();
  const includeSim = !!body.dataset.sim;
  const list = all.filter((c) => includeSim || !c.demo);
  box.innerHTML = `<label class="row" style="margin-bottom:8px"><input type="checkbox" data-sim ${includeSim ? 'checked' : ''}/> Include reads on simulated data (${all.filter((c) => c.demo).length})</label><div data-cout>${list.length ? skeleton('Scoring past counsel reads…', 5) : ''}</div>`;
  $('[data-sim]', box).onchange = (e) => { if (e.target.checked) body.dataset.sim = '1'; else delete body.dataset.sim; PANELS.EXP(body, sym, { tab: 'calls' }); };
  const out = $('[data-cout]', box);
  if (!list.length) { out.innerHTML = '<p class="muted">No counsel reads logged yet. Each time the counsel scores a stock (ASK, SCAN or Simple mode), the read is logged here; after 20 trading days it is scored against what actually happened.</p>'; return; }
  const syms = [...new Set(list.map((c) => c.sym))].slice(0, 40);
  const bars = Object.fromEntries((await Promise.all(syms.map((s) => researchBars(s, '1Y').then((d) => [s, d.bars], () => [s, null])))).filter(([, b]) => b));
  if (!box.isConnected) return;
  const sc = scoreCalls(list, bars);
  const s = sc.summary;
  const pct = (x, d = 0) => (x == null ? '—' : `${(x * 100).toFixed(d)}%`);
  out.innerHTML = `${sc.alerts.length ? `<ul class="c-warn">${sc.alerts.map((a) => `<li>${esc(a)}</li>`).join('')}</ul>` : ''}
    <div class="tiles stats" style="margin:8px 0">
      <div class="tile"><span>Reads logged</span><b>${list.length}</b></div><div class="tile"><span>Resolved (20 days on)</span><b>${s.n}</b></div><div class="tile"><span>Waiting</span><b>${sc.pending}</b></div>
      <div class="tile"><span>Long-bias hit rate</span><b>${pct(s.longHitRate)}</b></div><div class="tile"><span>Long-bias avg 20-day move</span><b class="${cls(s.longAvgFwd)}">${s.longAvgFwd == null ? '—' : `${sg(s.longAvgFwd * 100)}%`}</b></div>
      <div class="tile"><span>All reads avg move</span><b class="${cls(s.allAvgFwd)}">${s.allAvgFwd == null ? '—' : `${sg(s.allAvgFwd * 100)}%`}</b></div><div class="tile"><span>ML Brier score</span><b>${s.brier == null ? '—' : s.brier.toFixed(3)}</b></div>
    </div>
    ${s.n ? `<h4 class="sec-h">By stance</h4><table class="scan"><tr><th style="text-align:left">Stance</th><th>Reads</th><th>Went up</th><th>Avg 20-day move</th></tr>${Object.entries(s.byStance).map(([k, v]) => `<tr><td style="text-align:left">${esc(k)}</td><td>${v.n}</td><td>${pct(v.hit)}</td><td class="${cls(v.avgFwd)}">${sg(v.avgFwd * 100)}%</td></tr>`).join('')}</table>
      <h4 class="sec-h">ML calibration</h4><table class="scan"><tr><th style="text-align:left">Model said</th><th>Reads</th><th>Average said</th><th>Actually went up</th></tr>${s.bins.map((b) => `<tr><td style="text-align:left">${(b.lo * 100).toFixed(0)}–${(b.hi * 100).toFixed(0)}%</td><td>${b.n}</td><td>${pct(b.predicted)}</td><td>${pct(b.actual)}</td></tr>`).join('')}</table>` : '<p class="muted">Nothing resolved yet: reads need 20 trading days of later prices.</p>'}
    <p class="muted" style="font-size:12px">A read is one counsel score for one stock on one day (repeat reads that day replace it). Kept in this browser, last 500. The monitor flags poor calibration (Brier above 0.26), confidence drifting more than 10 points from what happened over the last 50 resolved reads, and long-bias reads losing money on average over 20+.</p>
    <details><summary>All reads (${list.length})</summary><div class="scan-wrap"><table class="scan"><tr><th style="text-align:left">Date</th><th style="text-align:left">Stock</th><th>Score</th><th style="text-align:left">Stance</th><th>ML odds</th><th>20 days later</th></tr>
      ${list.slice(0, 200).map((c) => { const r = sc.resolved.find((x) => x.sym === c.sym && x.date === c.date); return `<tr><td style="text-align:left">${esc(c.date)}${c.demo ? ' <span class="badge demo">SIM</span>' : ''}</td><td style="text-align:left" class="mono">${esc(c.sym)}</td><td class="${cls(c.score)}">${sg(c.score, 0)}</td><td style="text-align:left">${esc(c.stance)}</td><td>${pct(c.prob)}</td><td class="${r ? cls(r.fwd) : 'muted'}">${r ? `${sg(r.fwd * 100)}%` : 'waiting'}</td></tr>`; }).join('')}</table></div></details>
    <div class="row"><button data-clearcalls>Clear counsel log</button></div>`;
  $('[data-clearcalls]', out).onclick = () => { clearCalls(); PANELS.EXP(body, sym, { tab: 'calls' }); };
}
