

// ------------------------------------------------------------------ utils
export const $ = (sel, el = document) => el.querySelector(sel);
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const money = (x, d = 2) => (x == null || isNaN(x) ? '—' : (x < 0 ? '-$' : '$') + Math.abs(x).toLocaleString(undefined, { minimumFractionDigits: d, maximumFractionDigits: d }));
export const num = (x, d = 2) => (x == null || isNaN(x) ? '—' : Number(x).toLocaleString(undefined, { minimumFractionDigits: d, maximumFractionDigits: d }));
export const big = (x) => {
  if (x == null || isNaN(x)) return '—';
  const a = Math.abs(x);
  const s = a >= 1e12 ? (a / 1e12).toFixed(2) + 'T' : a >= 1e9 ? (a / 1e9).toFixed(2) + 'B' : a >= 1e6 ? (a / 1e6).toFixed(2) + 'M' : a >= 1e3 ? (a / 1e3).toFixed(1) + 'K' : a.toFixed(0);
  return (x < 0 ? '-' : '') + s;
};
/** Leading sign for a change: "+", a true minus "−", or nothing for zero. Colour is never the only cue (WCAG 1.4.1). */
export const sign = (x) => (x > 0 ? '+' : x < 0 ? '−' : '');
const dir = (x) => (x > 0 ? 'up' : x < 0 ? 'down' : 'flat');
export const pct = (x) => (x == null || isNaN(x) ? '<span>—</span>' : `<span class="${dir(x)}">${sign(+x.toFixed(2))}${Math.abs(x).toFixed(2)}%</span>`);
export const signed = (x) => (x == null || isNaN(x) ? '—' : `<span class="${dir(x)}">${sign(+x.toFixed(2))}${money(Math.abs(x))}</span>`);
/** Placeholder lines shaped like the content that's loading. The label is read out to screen readers. */
export const skeleton = (label = 'Loading…', rows = 5) => `<div class="skel" role="status"><span class="sr-only">${label}</span>${
  Array.from({ length: rows }, (_, i) => `<i style="width:${[92, 64, 80, 48, 72, 56, 86][i % 7]}%"></i>`).join('')}</div>`;
export const term =(key, label) => `<span class="term" data-term="${key}">${label}</span>`;
export const ago = (iso) => {
  const m = Math.round((Date.now() - Date.parse(iso)) / 60000);
  return m < 60 ? `${m}m ago` : m < 1440 ? `${Math.round(m / 60)}h ago` : `${Math.round(m / 1440)}d ago`;
};

/**
 * Light markdown for AI answers: escapes everything first, then turns **bold**, `code`, "# heading" lines and
 * "- " / "* " bullets into safe markup. Only these fixed tags are produced, so model text can never inject HTML.
 * Newlines are kept (the .answer box uses white-space: pre-wrap).
 */
export function mdLite(text) {
  return String(text ?? '').split('\n').map((line) => {
    let s = esc(line);
    const h = s.match(/^\s{0,3}#{1,6}\s+(.*)$/);
    if (h) s = `<strong>${h[1]}</strong>`;
    s = s.replace(/^(\s*)[-*]\s+/, '$1• ');
    s = s.replace(/\*\*([^*]+?)\*\*/g, '<strong>$1</strong>');
    s = s.replace(/`([^`]+?)`/g, '<code>$1</code>');
    return s;
  }).join('\n');
}
