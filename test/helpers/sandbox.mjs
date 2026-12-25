// Runs a script in a throwaway copy of the repository, with the data providers replaced by simulated prices, so a test
// can never write to research/ or reach the network.
import { cpSync, mkdtempSync, rmSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const REPO = fileURLToPath(new URL('../..', import.meta.url));
const SKIP = /^(\.git|\.claude|node_modules|\.env)([/\\]|$)/;

export function sandbox(t) {
  const dir = mkdtempSync(join(tmpdir(), 'compass-sandbox-'));
  cpSync(REPO, dir, { recursive: true, filter: (src) => !SKIP.test(relative(REPO, src)) });
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return {
    dir,
    read: (rel) => (existsSync(join(dir, rel)) ? readFileSync(join(dir, rel), 'utf8') : null),
    /** fake: what the stand-in providers do (see fake-providers.mjs). Keys are dummies and override any real ones. */
    run(script, args = [], { fake = {}, env = {} } = {}) {
      const r = spawnSync(process.execPath, ['--import', pathToFileURL(join(dir, 'test/helpers/fake-providers.mjs')).href, join(dir, script), ...args], {
        cwd: dir, encoding: 'utf8', timeout: 120_000,
        env: { ...process.env, ALPACA_KEY_ID: 'test-id', ALPACA_SECRET_KEY: 'test-secret', TIINGO_API_KEY: 'test-token', GITHUB_ACTIONS: '', GITHUB_STEP_SUMMARY: '', ...env, FAKE: JSON.stringify(fake) },
      });
      return { code: r.status, out: `${r.stdout}${r.stderr}` };
    },
  };
}
