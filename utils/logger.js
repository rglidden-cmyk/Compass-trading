// Structured JSON line logging for Node.js environment.
// Logs to logs/ask.log for audit trails and debugging.
// No-op in the browser (client-side code must use console.log).
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const LOG_DIR = resolve(process.cwd(), 'logs');
const LOG_FILE = resolve(LOG_DIR, 'ask.log');

// Silently cursor at beginning of file (UTC).
function rotate() {
  try {
    if (existsSync(LOG_FILE) && LOG_FILE.endsWith('.log')) {
      const base = LOG_FILE.slice(0, -4);
      const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
      writeFileSync(`${base}-${timestamp}.log`, '');
    }
  } catch { /* ignore rotate errors — best-effort */ }
}

// Write a single JSON line atomically. Use append mode to avoid truncating.
export function info(msg, meta = {}) {
  if (process.env.NODE_ENV === 'production') return;
  try {
    if (!existsSync(LOG_DIR)) mkdirSync(LOG_DIR, { recursive: true });
    writeFileSync(LOG_FILE, JSON.stringify({
      level: 'INFO',
      message: msg,
      timestamp: new Date().toISOString(),
      ...meta,
    }, null, 2) + '\n', { flag: 'a' });
  } catch { /* silently ignore logger errors — logging is best-effort */ }
}

export function warn(msg, meta = {}) {
  if (process.env.NODE_ENV === 'production') return;
  try {
    if (!existsSync(LOG_DIR)) mkdirSync(LOG_DIR, { recursive: true });
    writeFileSync(LOG_FILE, JSON.stringify({
      level: 'WARN',
      message: msg,
      timestamp: new Date().toISOString(),
      ...meta,
    }, null, 2) + '\n', { flag: 'a' });
  } catch { }
}

export function error(msg, err = null) {
  if (process.env.NODE_ENV === 'production') return;
  try {
    if (!existsSync(LOG_DIR)) mkdirSync(LOG_DIR, { recursive: true });
    const meta = { stack: err?.stack ? err.stack.split('\n').slice(0, 5).join('\n') : undefined, cause: err?.cause };
    writeFileSync(LOG_FILE, JSON.stringify({
      level: 'ERROR',
      message: msg,
      timestamp: new Date().toISOString(),
      error: err?.message || String(err),
      ...meta,
    }, null, 2) + '\n', { flag: 'a' });
  } catch { }
}