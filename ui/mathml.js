// Tiny MathML builders. Browsers render MathML natively (no fonts or libraries to download, nothing that breaks the
// strict Content-Security-Policy). Each helper returns a MathML string; `math()` wraps a formula for display.
// Text passed in is escaped, so formulas can't inject markup.
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const isNode = (x) => typeof x === 'string' && x.startsWith('<');
const wrap = (x) => (isNode(x) ? x : /^[0-9.]+$/.test(String(x)) ? `<mn>${esc(x)}</mn>` : `<mi>${esc(x)}</mi>`);

export const mi = (x, normal = false) => `<mi${normal ? ' mathvariant="normal"' : ''}>${esc(x)}</mi>`;
export const mn = (x) => `<mn>${esc(x)}</mn>`;
export const mo = (x, attrs = '') => `<mo${attrs ? ` ${attrs}` : ''}>${esc(x)}</mo>`;
export const mt = (x) => `<mtext>${esc(x)}</mtext>`;
export const row = (...xs) => `<mrow>${xs.map(wrap).join('')}</mrow>`;
export const frac = (a, b) => `<mfrac>${row(a)}${row(b)}</mfrac>`;
export const sub = (a, b) => `<msub>${wrap(a)}${wrap(b)}</msub>`;
export const sup = (a, b) => `<msup>${wrap(a)}${wrap(b)}</msup>`;
export const subsup = (a, b, c) => `<msubsup>${wrap(a)}${wrap(b)}${wrap(c)}</msubsup>`;
export const sqrt = (...xs) => `<msqrt>${xs.map(wrap).join('')}</msqrt>`;
export const hat = (x) => `<mover accent="true">${wrap(x)}<mo>^</mo></mover>`;
export const bar = (x) => `<mover accent="true">${wrap(x)}<mo>‾</mo></mover>`;
export const tilde = (x) => `<mover accent="true">${wrap(x)}<mo>~</mo></mover>`;
export const paren = (...xs) => `<mrow><mo>(</mo>${xs.map(wrap).join('')}<mo>)</mo></mrow>`;
export const brack = (...xs) => `<mrow><mo>[</mo>${xs.map(wrap).join('')}<mo>]</mo></mrow>`;
export const abs = (...xs) => `<mrow><mo>|</mo>${xs.map(wrap).join('')}<mo>|</mo></mrow>`;
export const under = (a, b) => `<munder>${wrap(a)}${wrap(b)}</munder>`;
export const sum = (lo, hi) => (hi ? `<munderover><mo>∑</mo>${wrap(lo)}${wrap(hi)}</munderover>` : `<munder><mo>∑</mo>${wrap(lo)}</munder>`);
export const sp = (w = '0.6em') => `<mspace width="${w}"/>`;
export const fn = (name) => `<mi mathvariant="normal">${esc(name)}</mi>`;

/** A display formula with an accessible label. */
export function math(label, ...xs) {
  return `<math display="block" aria-label="${esc(label)}">${row(...xs)}</math>`;
}
/** An inline formula. */
export function imath(...xs) {
  return `<math>${row(...xs)}</math>`;
}

// Shared symbols.
export const SRhat = hat('SR');
export const Phi = mi('Φ', true);
export const sigma = (s) => (s == null ? mi('σ') : sub('σ', s));
