// Keyboard access for elements that act like buttons but are rendered as rows, tiles, cards or pills,
// and for Explain terms. One place, so every template stays simple (WCAG 2.1.1).

const CLICKABLE = '.click:not(button):not(a), .tile, .week.card, .pill:not(button)';
const TERM = '.term';

function enhance(root) {
  if (!root?.querySelectorAll) return;
  const els = [...root.querySelectorAll(`${CLICKABLE}, ${TERM}`)];
  if (root.matches?.(`${CLICKABLE}, ${TERM}`)) els.push(root);
  for (const el of els) {
    if (el.closest('button, a, label, summary') && el.matches(TERM)) continue; // no focus stops nested inside a control
    if (!el.hasAttribute('tabindex')) el.tabIndex = 0;
    // Rows keep their table semantics; everything else announces as a button.
    if (el.matches(CLICKABLE) && el.tagName !== 'TR' && !el.hasAttribute('role')) el.setAttribute('role', 'button');
  }
}

export function initKeyboard() {
  enhance(document.body);
  new MutationObserver((ms) => { for (const m of ms) for (const n of m.addedNodes) if (n.nodeType === 1) enhance(n); })
    .observe(document.body, { childList: true, subtree: true });
  document.addEventListener('keydown', (e) => {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches?.(CLICKABLE)) { e.preventDefault(); e.target.click(); }
  });
}
