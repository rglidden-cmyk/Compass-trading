// Client for backtest.worker.js. Falls back to running on the main thread if workers aren't available.
import { track } from './telemetry.js';

// Which product event each finished job counts as (see productmetrics.js).
const JOB_EVENTS = { run: 'backtest_run', optimize: 'optimize_run', multi: 'multi_run', portfolio: 'portfolio_backtest_run', counsel: 'counsel_read', scan: 'scan_run', regime: 'regime_run', evidence: 'evidence_report_run' };
const trackJob = (job, out) => { if (job?.type === 'evidence' && !out?.ok) return; const n = JOB_EVENTS[job?.type]; if (n) track(n, job.key ? { strategy: job.key } : job.source ? { source: job.source } : {}); };

let worker = null;
let seq = 0;
const waiting = new Map();

function getWorker() {
  if (worker !== null) return worker;
  try {
    worker = new Worker(new URL('../backtest.worker.js', import.meta.url), { type: 'module' });
    worker.onmessage = (e) => {
      const w = waiting.get(e.data.id);
      if (!w) return;
      waiting.delete(e.data.id);
      if (e.data.ok) w.resolve(e.data.out); else w.reject(new Error(e.data.error));
    };
    worker.onerror = () => { for (const w of waiting.values()) w.reject(new Error('Backtest worker failed')); waiting.clear(); worker = false; };
  } catch { worker = false; }
  return worker;
}

/** Run a job ({ type: 'run' | 'multi', ... }) in the worker; same result shape either way. */
export async function runBacktestJob(job) {
  const out = await runJobRaw(job);
  trackJob(job, out);
  return out;
}

async function runJobRaw(job) {
  const w = getWorker();
  if (!w) { const { runJob } = await import('../backtest.worker.js'); return runJob(job); }
  const id = ++seq;
  return new Promise((resolve, reject) => { waiting.set(id, { resolve, reject }); w.postMessage({ id, job }); });
}
