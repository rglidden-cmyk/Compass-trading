// Writes home.css: the rules of verify.css that the public pages can use, and nothing else. verify.css also styles the
// older research pages, so the home page used to wait for about ten times the CSS it needs.
// A rule stays when every class and id in one of its selectors is a word somewhere in those pages or their scripts, so a
// class that only a script adds is kept, as is any that starts like one a script puts together (`t-${tone}`). Run `npm run home-css` after changing verify.css; a test fails if it is stale.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const read = (p) => readFileSync(join(root, p), 'utf8');
export const HOME_PAGES = ['index.html', 'privacy.html', 'terms.html', 'report.html', 'quantconnect.html'];

/** Every word in the pages and in each script they load, followed through static imports. */
function words() {
  const seen = new Set(), out = new Set(), starts = new Set();
  const visit = (abs) => {
    if (seen.has(abs)) return; seen.add(abs);
    const text = readFileSync(abs, 'utf8');
    for (const w of text.match(/[A-Za-z_][\w-]*/g) || []) out.add(w);
    for (const m of text.matchAll(/([A-Za-z_][\w-]*)\$\{/g)) if (m[1].endsWith('-')) starts.add(m[1]);
    for (const m of text.matchAll(/(?:from|import)\s*\(?\s*'(\.[^']+\.js)'/g)) visit(resolve(dirname(abs), m[1]));
    if (abs.endsWith('.html')) for (const m of text.matchAll(/<script[^>]*src="(\/[^"]+)"/g)) visit(join(root, m[1]));
  };
  HOME_PAGES.forEach((p) => visit(join(root, p)));
  return { has: (x) => out.has(x) || [...starts].some((s) => x.startsWith(s)) };
}

/** Splits at `sep` outside brackets and strings. */
function split(s, sep) {
  const out = []; let depth = 0, quote = '', from = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (quote) { if (c === '\\') i++; else if (c === quote) quote = ''; } else if (c === '"' || c === "'") quote = c;
    else if (c === '(' || c === '[') depth++; else if (c === ')' || c === ']') depth--;
    else if (c === sep && !depth) { out.push(s.slice(from, i)); from = i + 1; }
  }
  return [...out, s.slice(from)];
}

/** The top-level blocks of a style sheet without comments: [{ head, body }], body null for a statement such as @import. */
function blocks(css) {
  const out = []; let i = 0, from = 0;
  while (i < css.length) {
    const c = css[i];
    if (c === '"' || c === "'") { for (i++; css[i] !== c; i++) if (css[i] === '\\') i++; } else if (c === ';') { out.push({ head: css.slice(from, i).trim(), body: null }); from = i + 1; } else if (c === '{') {
      const head = css.slice(from, i).trim(), start = i + 1;
      for (let depth = 1; depth;) { i++; const d = css[i]; if (d === undefined) throw new Error(`unclosed block: ${head}`); if (d === '"' || d === "'") { for (i++; css[i] !== d; i++) if (css[i] === '\\') i++; } else if (d === '{') depth++; else if (d === '}') depth--; }
      out.push({ head, body: css.slice(start, i).trim() }); from = i + 1;
    }
    i++;
  }
  return out;
}

/** Can the selector match? What is inside :is(), :where(), :not() and :has() is not judged, so a doubtful rule is kept. */
function usable(selector, known) {
  let s = selector.replace(/"[^"]*"|'[^']*'/g, '""'), was;
  do { was = s; s = s.replace(/\([^()]*\)/g, ''); } while (s !== was);
  return (s.replace(/\[[^\]]*\]/g, '').match(/[.#][A-Za-z_][\w-]*/g) || []).every((x) => known.has(x.slice(1)));
}

export function homeCss() {
  const known = words(), css = read('verify.css').replace(/\/\*[\s\S]*?\*\//g, '');
  const keep = (list) => list.flatMap(({ head, body }) => {
    if (body === null) return head ? [`${head};`] : [];
    if (/^@(media|supports|layer|container)\b/.test(head)) { const inner = keep(blocks(body)); return inner.length ? [`${head} {\n${inner.join('\n')}\n}`] : []; }
    if (head.startsWith('@')) return [`${head} { ${body} }`];
    const live = split(head, ',').map((x) => x.trim()).filter((x) => usable(x, known));
    return live.length ? [`${live.join(', ')} { ${body.replace(/\s*\n\s*/g, ' ')} }`] : [];
  });
  let out = keep(blocks(css)).join('\n');
  // Animations nobody names any more go too.
  out = out.split('\n').join('\n').replace(/@keyframes ([\w-]+) \{[\s\S]*?\}\s*\}\n?/g, (all, name) => (out.split(new RegExp(`(?<![\\w-])${name}(?![\\w-])`)).length > 2 ? all : ''));
  return `/* Made by scripts/home-css.mjs from verify.css. Do not edit: change verify.css and run npm run home-css. */\n${out}\n`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const out = homeCss(); writeFileSync(join(root, 'home.css'), out);
  console.log(`home.css: ${out.length.toLocaleString('en-US')} bytes, from ${read('verify.css').length.toLocaleString('en-US')}`);
}
