// Web Worker for Compass Verify: runs verification, batch screening and the outcome cloud off the main thread.
import { checkFile, verify, verifyBatch } from './verify.js';
import { outcomeCloud } from './cloud.js';

self.onmessage = (e) => {
  const { id, job } = e.data || {};
  try {
    let out;
    if (job.type === 'file') out = checkFile(job.input, job.meta);
    else if (job.type === 'verify') out = verify(job.input, job.meta); // ui/landing.js wants the report alone
    else if (job.type === 'batch') out = verifyBatch(job.items, job.thresholds);
    else if (job.type === 'cloud') out = outcomeCloud(job.r, job.bench, job.opts);
    else throw new Error(`Unknown job ${job.type}`);
    self.postMessage({ id, ok: true, out });
  } catch (err) {
    self.postMessage({ id, ok: false, error: String(err?.message || err) });
  }
};
