// Shell: toasts, the market strip under the header, the status bar with the New York session clock, and modal focus handling.
import { marketSession } from '../calendar.js';
import { $ } from './util.js';
import { live } from './state.js';

export function toast(msg, ms = 3200) {
  const t = $('#toast');
  t.innerHTML = msg;
  t.classList.remove('hidden');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => t.classList.add('hidden'), ms);
}

const STRIP = [['SPY', 'S&P 500'], ['QQQ', 'Nasdaq 100'], ['DIA', 'Dow 30'], ['IWM', 'Russell 2000'], ['TLT', '20Y+ Treasuries'], ['GLD', 'Gold'], ['XLE', 'Energy'], ['XLK', 'Tech']];
const fmt = (x) => (x == null ? '—' : x.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }));

function buildStrip() {
  const header = document.querySelector('.top');
  if (!header || document.querySelector('.strip')) return;
  const strip = document.createElement('div');
  strip.className = 'strip';
  strip.setAttribute('aria-label', 'Market overview');
  strip.innerHTML = STRIP.map(([s, n]) => `<button type="button" class="strip-item" data-strip="${s}" title="${n}: open chart"><b>${s}</b><span data-px>—</span><span data-ch></span></button>`).join('');
  header.after(strip);
  const pin = () => { strip.style.top = header.offsetHeight + 'px'; };
  pin();
  window.addEventListener('resize', pin);
  strip.onclick = (e) => {
    const b = e.target.closest('[data-strip]');
    const cmd = document.getElementById('cmd');
    const form = document.getElementById('cmdForm');
    if (!b || !cmd || !form) return;
    cmd.value = `${b.dataset.strip} GP`;
    form.requestSubmit();
  };
}

async function refreshStrip() {
  const strip = document.querySelector('.strip');
  if (!strip) return;
  try {
    const r = await fetch('/api/market?fn=snapshots&symbols=' + STRIP.map((x) => x[0]).join(','));
    const d = await r.json();
    for (const s of d.snapshots || []) {
      const el = strip.querySelector(`[data-strip="${s.symbol}"]`);
      if (!el) continue;
      const ch = s.prevClose ? (s.price / s.prevClose - 1) * 100 : null;
      el.querySelector('[data-px]').textContent = fmt(s.price);
      const c = el.querySelector('[data-ch]');
      c.textContent = ch == null ? '' : `${ch >= 0 ? '+' : '−'}${Math.abs(ch).toFixed(2)}%`;
      c.className = ch == null ? '' : ch >= 0 ? 'pos' : 'neg';
    }
  } catch { /* strip stays as it was */ }
}

function buildStatus() {
  if (document.querySelector('.statusbar')) return;
  const bar = document.createElement('div');
  bar.className = 'statusbar';
  bar.innerHTML = '<span class="sb-session"><i class="dot"></i><span data-sess></span></span><span class="mono" data-clock></span><span data-src></span><span class="sb-right"><kbd>/</kbd> command <kbd>?</kbd> lesson <kbd>Alt</kbd>+<kbd>1-3</kbd> modes</span>';
  document.body.appendChild(bar);
  document.body.classList.add('has-statusbar');
}
function tickStatus() {
  const bar = document.querySelector('.statusbar');
  if (!bar) return;
  const s = marketSession();
  bar.dataset.state = s.state;
  bar.querySelector('[data-sess]').textContent = s.label;
  bar.querySelector('[data-clock]').textContent = s.clock;
  bar.querySelector('[data-src]').textContent = live.status.marketData === 'alpaca' ? 'Live data · IEX' : 'Demo data · simulated prices';
}

/** Focus moves into the modal, Tab stays inside, and focus returns to where it was when it closes. */
function trapFocus() {
  const modal = document.getElementById('modal');
  if (!modal) return;
  let last = null;
  new MutationObserver(() => {
    const open = !modal.classList.contains('hidden');
    if (open && !modal.dataset.trap) {
      modal.dataset.trap = '1';
      last = document.activeElement;
      setTimeout(() => modal.querySelector('.close')?.focus(), 0);
    } else if (!open && modal.dataset.trap) {
      delete modal.dataset.trap;
      if (last && document.contains(last)) last.focus();
    }
  }).observe(modal, { attributes: true, attributeFilter: ['class'] });
  modal.addEventListener('keydown', (e) => {
    if (e.key !== 'Tab') return;
    const f = [...modal.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')].filter((x) => !x.disabled && x.offsetParent);
    if (!f.length) return;
    if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f.at(-1).focus(); }
    else if (!e.shiftKey && document.activeElement === f.at(-1)) { e.preventDefault(); f[0].focus(); }
  });
  modal.querySelector('.modal-card')?.setAttribute('aria-labelledby', 'modalTitle');
  document.getElementById('toast')?.setAttribute('aria-live', 'polite');
}

export function initShell() {
  buildStrip();
  buildStatus();
  tickStatus();
  refreshStrip();
  trapFocus();
  setInterval(tickStatus, 1000);
  setInterval(refreshStrip, 30000);
}

/** Call after /api/status arrives so the status bar names the right data source. */
export const refreshStatus = tickStatus;
