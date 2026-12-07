// Runs every Playwright suite (test/ui_*.py) against a temporary server that stops when the run ends.
// Usage: npm run test:ui [-- name-filter]
// Needs Python with Playwright (or uv) and Chrome; set CHROME to Chrome's path if it isn't /usr/bin/google-chrome.
import http from 'node:http';
import { spawn, spawnSync } from 'node:child_process';
import { readdirSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHandler, loadRoutes } from '../server.js';

const here = fileURLToPath(new URL('.', import.meta.url));
const filter = process.argv[2] || '';
const suites = readdirSync(here).filter((f) => /^ui_.*\.py$/.test(f) && f.includes(filter)).sort();
const out = mkdtempSync(join(tmpdir(), 'compass-shots-'));
const hasUv = spawnSync('uv', ['--version']).status === 0;

/** Run a suite without blocking this process, so the in-process server keeps answering. */
function run(cmd, args) {
  return new Promise((resolve) => {
    const p = spawn(cmd, args, { env: process.env });
    let stdout = '', stderr = '';
    p.stdout.on('data', (d) => { stdout += d; });
    p.stderr.on('data', (d) => { stderr += d; });
    const timer = setTimeout(() => p.kill(), 10 * 60 * 1000);
    p.on('close', (status) => { clearTimeout(timer); resolve({ status, stdout, stderr }); });
    p.on('error', (e) => { clearTimeout(timer); resolve({ status: 1, stdout, stderr: String(e) }); });
  });
}

// A throwaway signing key for this temporary server only, so the certificate pages can be tested; a real one is kept.
process.env.VERIFY_SIGNING_SECRET ||= 'ui-test-only-not-a-real-key';
const server = http.createServer(createHandler(await loadRoutes()));
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}`;
const results = [];
try {
  for (const s of suites) {
    const args = [join(here, s), base, out];
    const cmd = hasUv ? 'uv' : 'python3';
    const full = hasUv ? ['run', '--with', 'playwright', 'python', ...args] : args;
    const t0 = Date.now();
    const r = await run(cmd, full);
    const ok = r.status === 0 && !/FAILED|Traceback/.test(r.stdout + r.stderr);
    const last = (r.stdout.trim().split('\n').at(-1) || '').trim();
    const why = ok ? last : ((r.stderr || r.stdout).trim().split('\n').filter((l) => /Error|assert/i.test(l)).slice(-2).join(' | ') || last);
    results.push({ s, ok, secs: Math.round((Date.now() - t0) / 1000), why });
    console.log(`${ok ? 'PASS' : 'FAIL'}  ${s.padEnd(18)} ${String(results.at(-1).secs).padStart(4)}s  ${why.slice(0, 160)}`);
    if (!ok) console.log(`----- ${s} output (last 40 lines) -----\n${(r.stdout + '\n' + r.stderr).trim().split('\n').slice(-40).join('\n')}\n-----`);
  }
} finally {
  server.close();
}
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed} of ${results.length} browser suites passed. Screenshots: ${out}`);
process.exit(failed ? 1 : 0);
