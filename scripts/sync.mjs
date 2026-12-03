#!/usr/bin/env node
// Safely bring this folder up to date with GitHub (origin/main), without losing anything.
//   npm run sync          -> back up local commits and changed/new files, then match GitHub exactly
//   npm run sync -- --dry -> only show what would happen
// What it does:
//  1. Fetches GitHub.
//  2. If you have commits GitHub doesn't, saves them on a branch named backup/<date-time>.
//  3. If you have changed or new (untracked, not git-ignored) files, saves them with `git stash -u`
//     (restore with `git stash list` / `git stash apply`).
//  4. Resets the folder to origin/main.
// Git-ignored files (.env with your keys, node_modules, logs) are never touched.
import { execFileSync } from 'node:child_process';

const dry = process.argv.includes('--dry');
const git = (...a) => execFileSync('git', a, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const run = (...a) => { console.log(`> git ${a.join(' ')}`); if (!dry) console.log(git(...a) || ''); };

try { git('rev-parse', '--is-inside-work-tree'); } catch { console.error('Not a git folder. Open PowerShell in your compass-trading folder first.'); process.exit(2); }
// Finish or cancel anything half-done (an interrupted merge or rebase) so the reset is clean.
for (const [file, cmd] of [['MERGE_HEAD', ['merge', '--abort']], ['rebase-merge', ['rebase', '--abort']], ['rebase-apply', ['rebase', '--abort']]]) {
  try { git('rev-parse', '--verify', '-q', file); console.log(`Cancelling an unfinished ${cmd[0]}.`); run(...cmd); } catch { /* none */ }
}
run('fetch', 'origin');
const branch = git('rev-parse', '--abbrev-ref', 'HEAD');
const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');
const ahead = Number(git('rev-list', '--count', 'origin/main..HEAD') || 0);
if (ahead > 0) {
  console.log(`You have ${ahead} commit(s) that aren't on GitHub. Saving them on branch backup/${stamp}.`);
  run('branch', `backup/${stamp}`);
}
const dirty = git('status', '--porcelain');
if (dirty) {
  console.log(`Saving ${dirty.split('\n').length} changed or new file(s) in the stash ("sync ${stamp}").`);
  run('stash', 'push', '--include-untracked', '-m', `sync ${stamp}`);
}
if (branch !== 'main') run('checkout', 'main');
run('reset', '--hard', 'origin/main');
console.log(dry ? '\nDry run: nothing changed.' : `\nUp to date with GitHub (${git('log', '-1', '--format=%h %s')}).`);
if (ahead > 0) console.log(`Your old commits: git log backup/${stamp}`);
if (dirty) console.log('Your old files: git stash list   (restore one with: git stash apply stash@{0})');
console.log('Your .env and keys were not touched.');
