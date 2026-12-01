import { CODES } from '../core.js';
import { run } from './nav.js';
import { $, esc } from './util.js';

// ------------------------------------------------------------------ command line UI
export const ALL = Object.entries(CODES).flatMap(([c, d]) => [[c, d.name], ...d.aliases.map((a) => [a, `${c} · ${d.name}`])]);
let selIdx = -1;
export function hideSuggest() { $('#suggest').classList.add('hidden'); selIdx = -1; }
export function showSuggest(v) {
  const box = $('#suggest');
  const last = v.trim().split(/\s+/).pop().toLowerCase();
  if (!last) return hideSuggest();
  const hits = ALL.filter(([k]) => k.toLowerCase().startsWith(last)).slice(0, 6);
  if (!hits.length) return hideSuggest();
  box.innerHTML = hits.map(([k, d], i) => `<div data-i="${i}" data-k="${esc(k)}"><b>${esc(k)}</b><span class="muted">${esc(d)}</span></div>`).join('');
  box.classList.remove('hidden');
  box.onmousedown = (e) => {
    const t = e.target.closest('[data-k]');
    if (!t) return;
    e.preventDefault();
    const parts = $('#cmd').value.trim().split(/\s+/);
    parts[parts.length - 1] = t.dataset.k;
    run(parts.join(' '));
  };
}

/** Wire the header command line: suggestions, arrow keys, Enter. Returns the input. */
export function initCmdline() {
  const cmd = $('#cmd');
  $('#cmdForm').onsubmit = (e) => {
    e.preventDefault();
    const sel = $('#suggest .sel');
    if (sel) { const parts = cmd.value.trim().split(/\s+/); parts[parts.length - 1] = sel.dataset.k; return run(parts.join(' ')); }
    run(cmd.value);
  };
  cmd.oninput = () => showSuggest(cmd.value);
  cmd.onblur = () => setTimeout(hideSuggest, 150);
  cmd.onkeydown = (e) => {
    const items = [...document.querySelectorAll('#suggest [data-i]')];
    if (!items.length || $('#suggest').classList.contains('hidden')) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      selIdx = (selIdx + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
      items.forEach((x, i) => x.classList.toggle('sel', i === selIdx));
    }
    if (e.key === 'Escape') hideSuggest();
  };
  return cmd;
}
