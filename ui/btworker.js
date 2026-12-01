// Client for backtest.worker.js. Falls back to running on the main thread if workers aren't available.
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
  const w = getWorker();
  if (!w) { const { runJob } = await import('../backtest.worker.js'); return runJob(job); }
  const id = ++seq;
  return new Promise((resolve, reject) => { waiting.set(id, { resolve, reject }); w.postMessage({ id, job }); });
}
