import { track } from './telemetry.js';
import { CODES, parseCommand } from '../core.js';
import { clearCharts } from './charts.js';
import { hideSuggest } from './cmdline.js';
import { PANELS } from './panels/registry.js';
/** Stop a running replay's playback timer (kept here so closing a modal never loads the Replay module). */
const stopReplayTimer = () => { if (live.rp?.timer) { clearInterval(live.rp.timer); live.rp.timer = null; } };
import { toast } from './shell.js';
import { S, live, save } from './state.js';
import { $, esc } from './util.js';
import { panelShell, renderView } from './views.js';

// ------------------------------------------------------------------ navigation
export function openModal(title, render, wide = false, code = '') {
  clearCharts($('#modalBody'));
  $('#modal').dataset.code = code; // phones show the order ticket as a bottom sheet
  $('#modal .modal-card').classList.toggle('wide', wide);
  $('#modalTitle').innerHTML = title;
  $('#modal').classList.remove('hidden');
  const body = $('#modalBody');
  body.innerHTML = '';
  render(body);
}
export function closeModal() { stopReplayTimer(); live.rp = null; clearInterval(live.btTimer); live.btTimer = null; clearCharts($('#modalBody')); $('#modal').classList.add('hidden'); }
export function lesson(code) {
  const d = CODES[code];
  openModal(`<span class="mono" style="color:var(--accent)">${code}</span> · ${esc(d.name)}: 30-second lesson`, (b) => {
    b.innerHTML = `<p>${esc(d.lesson)}</p><p class="muted">For a quant read of the current stock, open <span class="mono">ASK</span>, the trading counsel.</p>`;
  });
}

export function openCode(code, sym = S.symbol, opt = {}) {
  track('panel_open', { code });
  if (CODES[code].symbol && sym) S.symbol = sym;
  save();
  if (code === 'REPLAY') {
    openModal('<span class="mono" style="color:var(--accent)">REPLAY</span> · Practice on the past', (b) => PANELS.REPLAY(b, S.symbol), true);
    return;
  }
  if (code === 'BT') {
    openModal('<span class="mono" style="color:var(--accent)">BT</span> · Strategy Lab: try past techniques and algorithms', (b) => PANELS.BT(b, S.symbol), true);
    return;
  }
  if (code === 'EXP' && (S.mode !== 'terminal' || opt.modal)) {
    openModal('<span class="mono" style="color:var(--accent)">EXP</span> · Research log: experiments and counsel monitor', (b) => PANELS.EXP(b, S.symbol, opt), true);
    return;
  }
  if (code === 'INV' && (S.mode !== 'terminal' || opt.modal)) {
    openModal('<span class="mono" style="color:var(--accent)">INV</span> · Investigations', (b) => PANELS.INV(b, S.symbol, opt), true);
    return;
  }
  if (code === 'SYS' && (S.mode !== 'terminal' || opt.modal)) {
    openModal('<span class="mono" style="color:var(--accent)">SYS</span> · System monitor', (b) => PANELS.SYS(b, S.symbol, opt), true);
    return;
  }
  if (code === 'EVID' && (S.mode !== 'terminal' || opt.modal)) {
    openModal('<span class="mono" style="color:var(--accent)">EVID</span> · Evidence report: an honest second opinion on your own backtest', (b) => PANELS.EVID(b, S.symbol, opt), true);
    return;
  }
  if (code === 'PLAB') {
    openModal('<span class="mono" style="color:var(--accent)">PLAB</span> · Portfolio Lab: backtest a whole basket against SPY', (b) => PANELS.PLAB(b, S.symbol, opt), true);
    return;
  }
  if (code === 'SCAN' && S.mode !== 'terminal') {
    openModal('<span class="mono" style="color:var(--accent)">SCAN</span> · Watchlist scan: the counsel on every stock, ranked', (b) => PANELS.SCAN(b, S.symbol, opt), true);
    return;
  }
  if (S.mode === 'terminal') {
    S.slots[S.focus] = code;
    save();
    const panel = document.querySelectorAll('.grid .panel')[S.focus];
    if (panel) {
      const fresh = panelShell(code, S.symbol, S.focus);
      clearCharts(panel);
      panel.replaceWith(fresh.el);
      PANELS[code](fresh.body, S.symbol, opt);
      relink(false);
      return;
    }
    renderView();
    return;
  }
  if (S.mode === 'chart' && (code === 'GP' || code === 'GIP')) { renderView(); return; }
  if (S.mode === 'simple' && code === 'DES') { renderView(); return; }
  openModal(`<span class="mono" style="color:var(--accent)">${code}</span> · ${CODES[code].symbol ? esc(S.symbol) + ' · ' : ''}${esc(CODES[code].name)}`, (b) => PANELS[code](b, S.symbol, opt), false, code);
}

export function relink(includeFocused = false) {
  // Linked panels: every symbol panel follows the current symbol. Skip work if nothing changed.
  if (!includeFocused && live.linked === S.symbol) return;
  live.linked = S.symbol;
  document.querySelectorAll('.grid .panel').forEach((p, i) => {
    const code = p.dataset.code;
    if ((!includeFocused && i === S.focus) || !CODES[code].symbol) return;
    const fresh = panelShell(code, S.symbol, i);
    clearCharts(p);
    p.replaceWith(fresh.el);
    PANELS[code](fresh.body, S.symbol);
  });
  const hint = document.querySelector('.ws-bar b.mono');
  if (hint) hint.textContent = S.symbol;
}

export function setSymbol(sym, code) {
  S.symbol = sym;
  save();
  if (S.mode === 'terminal') {
    if (code) return openCode(code, sym);
    relink(true);
    return;
  }
  if (!$('#modal').classList.contains('hidden')) closeModal();
  if (code && S.mode !== 'simple' && code !== 'GP' && code !== 'DES') return openCode(code, sym);
  renderView();
}

export function run(input) {
  const r = parseCommand(input, S.symbol, S.watchlist);
  $('#cmd').value = '';
  hideSuggest();
  if (r.error) { toast(esc(r.error)); return; }
  if (r.trade) { openCode('TRADE', r.symbol, { side: r.trade.side, qty: r.trade.qty }); return; }
  if (r.code === 'ASK' && r.question) { openCode('ASK', r.symbol, { text: r.text, auto: true }); return; }
  const typedCode = new RegExp(`\\b${r.code}\\b`).test(String(input).toUpperCase()) && String(input).includes(r.code);
  if (!typedCode && r.code !== 'DES') toast(`Tip: the code for this is <span class="mono" style="color:var(--accent)">${r.code}</span>, e.g. <span class="mono">${CODES[r.code].symbol ? esc(r.symbol) + ' ' : ''}${r.code}</span>`);
  openCode(r.code, r.symbol);
}
