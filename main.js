// Compass Terminal - single browser entry point. Plain ES modules, no build step.
import { GLOSSARY } from './core.js';
import { initCmdline } from './ui/cmdline.js';
import { refreshLive } from './ui/live.js';
import { closeModal, lesson, openCode } from './ui/nav.js';
import { toast, initShell } from './ui/shell.js';
import { initTheme } from './ui/theme.js';
import { initAlerts } from './ui/alerts.js';
import { initTour } from './ui/tour.js';
import { initKeyboard } from './ui/keyboard.js';
import { S, live, save, resetAccount } from './ui/state.js';
import { $, esc } from './ui/util.js';
import { renderView, terminalKeys } from './ui/views.js';
import { track, setDataSource, visitSource } from './ui/telemetry.js';
import { openFeedback } from './ui/feedback.js';
import './ui/panels/market.js';
import './ui/panels/trading.js';
import './ui/panels/info.js';
// Replay and Strategy Lab load on first use (see ui/panels/registry.js).

async function boot() {
  initKeyboard();
  initTheme();
  initShell();
  try {
    const st = await (await fetch('/api/status')).json();
    live.status = st;
  } catch { /* offline: stay in demo */ }
  setDataSource(live.status.marketData);
  track('app_open', { mode: S.mode, ...visitSource() });
  const badge = $('#dataBadge');
  const foot = $('[data-foot-src]');
  if (foot) foot.textContent = live.status.marketData === 'alpaca'
    ? 'Prices and news: Alpaca (IEX feed, real-time from one exchange). Financials: SEC EDGAR.'
    : 'Prices: simulated demo data. Financials: SEC EDGAR.';
  if (live.status.marketData === 'alpaca') { badge.textContent = 'LIVE DATA · IEX'; badge.className = 'badge live'; }
  else {
    badge.textContent = 'DEMO DATA'; badge.className = 'badge demo';
    const b = $('#banner');
    b.textContent = 'Prices, charts and news are simulated (DEMO). The site owner can switch on free real market data by adding Alpaca keys. Company financials are real (SEC EDGAR).';
    b.classList.remove('hidden');
  }

  document.querySelectorAll('.modes button').forEach((b) => { b.onclick = () => { S.mode = b.dataset.mode; save(); renderView(); }; });
  // Phones: badges and display toggles live behind the header menu button.
  const menuBtn = $('.menu-btn');
  menuBtn.onclick = () => { const open = $('.top').classList.toggle('menu-open'); menuBtn.setAttribute('aria-expanded', String(open)); };
  const cmd = initCmdline();

  document.addEventListener('keydown', (e) => {
    const typing = /INPUT|SELECT|TEXTAREA/.test(document.activeElement?.tagName);
    if (e.key === 'Escape') closeModal();
    if (typing) return;
    if (e.key === 'ArrowRight' && live.rp?.body && !$('#modal').classList.contains('hidden') && !live.rp.finished) {
      e.preventDefault();
      live.stepReplay?.(live.rp.body, live.rp, e.shiftKey ? 10 : 1); // set by ui/replay.js once a replay is open
      return;
    }
    if (terminalKeys(e)) return;
    if (e.key === '/') { e.preventDefault(); cmd.focus(); }
    if (e.key === '?') {
      e.preventDefault();
      const code = S.mode === 'terminal' ? S.slots[S.focus] : S.mode === 'chart' ? 'GP' : 'DES';
      lesson(code);
    }
    if (e.altKey && ['1', '2', '3'].includes(e.key)) { S.mode = ['simple', 'chart', 'terminal'][Number(e.key) - 1]; save(); renderView(); }
  });

  // Explain tooltips (hover on desktop, tap on touch)
  const tip = $('#tip');
  const showTip = (el) => {
    const k = el.dataset.term;
    const text = GLOSSARY[k] || (k === 'rsi' ? 'Relative Strength Index: momentum from 0 to 100. Above 70 is often called overbought, below 30 oversold. It is a clue, not a signal.' : '');
    if (!text) return;
    tip.innerHTML = `<b>Explain · ${esc(el.textContent)}</b>${esc(text)}`;
    tip.classList.remove('hidden');
    el.setAttribute('aria-describedby', 'tip');
    const r = el.getBoundingClientRect();
    tip.style.left = Math.min(r.left, window.innerWidth - 320) + 'px';
    tip.style.top = (r.bottom + 6 + 120 > window.innerHeight ? r.top - tip.offsetHeight - 6 : r.bottom + 6) + 'px';
  };
  document.addEventListener('mouseover', (e) => { const t = e.target.closest('.term'); if (t) showTip(t); else tip.classList.add('hidden'); });
  document.addEventListener('click', (e) => { const t = e.target.closest('.term'); if (t) { e.preventDefault(); showTip(t); } });
  // Keyboard users get the same Explain text when a term takes focus.
  document.addEventListener('focusin', (e) => { const t = e.target.closest?.('.term'); if (t) showTip(t); else tip.classList.add('hidden'); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') tip.classList.add('hidden'); });

  $('#modal .close').onclick = closeModal;
  $('#modal').onclick = (e) => { if (e.target.id === 'modal') closeModal(); };
  $('#feedbackLink').onclick = (e) => { e.preventDefault(); openFeedback(); };
  $('#resetLink').onclick = (e) => {
    e.preventDefault();
    if (confirm('Reset your paper account, journal and missions?')) { resetAccount(); renderView(); toast('Paper account reset to $100,000.'); }
  };

  renderView();
  // Shared evidence summary links: /#evid=<summary>. Only the summary is in the link, never anyone's returns.
  const shared = location.hash.match(/^#evid=([A-Za-z0-9_-]{10,6000})$/);
  if (shared) openCode('EVID', S.symbol, { shared: shared[1] });
  refreshLive();
  setInterval(refreshLive, 30000);
  initAlerts();
  initTour();
}

boot();
