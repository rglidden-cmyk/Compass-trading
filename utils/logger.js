// Structured JSON-lines logging for the Node server (one JSON object per line in logs/ask.log).
// Off in production (Vercel's file system is read-only; use its runtime logs there) and under `node --test`.
// Set COMPASS_LOG_FILE to log somewhere else, or COMPASS_LOG=0 to switch it off.
// Callers must not pass raw IP addresses or keys: pass hashed visitor ids instead.
import { appendFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

const file = () => resolve(process.env.COMPASS_LOG_FILE || resolve(process.cwd(), 'logs', 'ask.log'));
const enabled = () => process.env.NODE_ENV !== 'production' && process.env.COMPASS_LOG !== '0' && !process.env.NODE_TEST_CONTEXT;

function write(level, message, meta) {
  if (!enabled()) return;
  try {
    const f = file();
    mkdirSync(dirname(f), { recursive: true });
    appendFileSync(f, JSON.stringify({ level, message, timestamp: new Date().toISOString(), ...meta }) + '\n');
  } catch { /* logging is best effort */ }
}

export const info = (msg, meta = {}) => write('INFO', msg, meta);
export const warn = (msg, meta = {}) => write('WARN', msg, meta);
export function error(msg, err = null, meta = {}) {
  write('ERROR', msg, { ...meta, error: err?.message || (err == null ? undefined : String(err)), stack: err?.stack ? err.stack.split('\n').slice(0, 5).join('\n') : undefined });
}
