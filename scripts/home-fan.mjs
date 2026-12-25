// Puts the picture beside the headline (ui/fan.js) into index.html, so it is there before any script runs.
// Run `node scripts/home-fan.mjs --write`; test/home-fan.test.js fails if the page is out of date.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { fanSvg } from '../ui/fan.js';

export const place = (html) => html.replace(/(<!-- fan -->)[\s\S]*?(<!-- \/fan -->)/, (_, a, b) => a + fanSvg() + b);

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const page = fileURLToPath(new URL('../index.html', import.meta.url)), next = place(readFileSync(page, 'utf8'));
  if (process.argv.includes('--write')) writeFileSync(page, next);
  console.log(`${fanSvg().length} bytes`);
}
