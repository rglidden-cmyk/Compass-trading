import { CODES, equity, ensureDay, WEEK1 } from '../core.js';
import { renderCounsel } from './panels/info.js';
import { analyticsHtml, drawEquityCurve } from './analytics.js';
import { clearCharts, svgLine, describeChart } from './charts.js';
import { cache, quotes, bars, news, chg, ask } from './data.js';
import { lesson, openCode, setSymbol, run } from './nav.js';
import { rerender } from './panels/common.js';
import { PANELS } from './panels/registry.js';
import { toast } from './shell.js';
import { WORKSPACES, S, live, load, save } from './state.js';
import { $, esc, mdLite, money, num, big, pct, signed, term, skeleton } from './util.js';
import { normalize, applyPreset, swap, setPanel, addPanel, removePanel, toggleSpan, gridCss, saveWorkspace, deleteWorkspace, PRESETS, ROW_HEIGHTS, MAX_PANELS } from '../layout.js';

// Terminal workspace state lives in S.layout / S.slots / S.spans; layout.js does the logic.
const getWs = () => normalize({ layout: S.layout, slots: S.slots, spans: S.spans }, CODES);
function setWs(ws, focus = S.focus) {
  S.layout = ws.layout; S.slots = [...ws.slots]; S.spans = ws.spans.map((x) => ({ ...x }));
  S.focus = Math.max(0, Math.min(focus, ws.slots.length - 1));
  save(); renderView();
}
const PICKABLE = () => Object.entries(CODES).filter(([k]) => PANELS[k] && !['HELP', 'REPLAY', 'BT', 'PLAB'].includes(k));

// ------------------------------------------------------------------ panel shells & views
export function panelShell(code, sym, idx) {
  const d = CODES[code];
  const el = document.createElement('section');
  el.className = 'panel' + (idx === S.focus && S.mode === 'terminal' ? ' focus' : '');
  el.dataset.code = code;
  const label = `${code}: ${d.symbol ? sym + ' ' : ''}${d.name}`;
  el.setAttribute('role', 'region');
  el.setAttribute('aria-label', label);
  const tools = idx != null && S.mode === 'terminal' ? `<span class="ptools"><button data-pmove="-1" title="Move left" aria-label="Move ${esc(d.name)} left">◀</button><button data-pmove="1" title="Move right" aria-label="Move ${esc(d.name)} right">▶</button><button data-pspan="w" title="Wider / narrower" aria-label="Make ${esc(d.name)} wider or narrower">↔</button><button data-pspan="h" title="Taller / shorter" aria-label="Make ${esc(d.name)} taller or shorter">↕</button><button data-pswap title="Change function" aria-label="Change the function in this panel">⇄</button><button data-premove title="Remove panel" aria-label="Remove ${esc(d.name)} panel">✕</button></span>` : '';
  el.innerHTML = `<div class="phead"${tools ? ' draggable="true"' : ''}><span class="code">${code}</span><span class="title">${d.symbol ? esc(sym) + ' · ' : ''}${esc(d.name)}</span>${tools}
    <button data-lesson title="30-second lesson" aria-label="30-second lesson: ${esc(d.name)}">?</button><button data-refresh title="Refresh" aria-label="Refresh ${esc(d.name)}">↻</button></div><div class="pbody" tabindex="0" aria-label="${esc(label)}"></div>`;
  const body = $('.pbody', el);
  $('[data-lesson]', el).onclick = (e) => { e.stopPropagation(); lesson(code); };
  $('[data-refresh]', el).onclick = (e) => { e.stopPropagation(); cache.clear(); rerender(body, code, sym); };
  if (idx != null) {
    const focusPanel = () => { if (S.focus === idx) return; S.focus = idx; save(); document.querySelectorAll('.grid .panel').forEach((p, i) => p.classList.toggle('focus', i === idx)); };
    el.querySelector('.phead').onclick = focusPanel;
    el.addEventListener('focusin', focusPanel); // keyboard users focus a panel by tabbing into it
    if (tools) wirePanelTools(el, idx);
  }
  return { el, body };
}

function wirePanelTools(el, idx) {
  const stop = (fn) => (e) => { e.stopPropagation(); fn(e); };
  el.querySelectorAll('[data-pmove]').forEach((b) => { b.onclick = stop(() => { const j = idx + Number(b.dataset.pmove); setWs(swap(getWs(), idx, j), j); }); });
  el.querySelectorAll('[data-pspan]').forEach((b) => { b.onclick = stop(() => setWs(toggleSpan(getWs(), idx, b.dataset.pspan), idx)); });
  $('[data-premove]', el).onclick = stop(() => { try { setWs(removePanel(getWs(), idx), Math.max(0, idx - 1)); } catch (err) { toast(err.message); } });
  $('[data-pswap]', el).onclick = stop(() => {
    const head = $('.phead', el);
    if ($('select[data-pick]', head)) return;
    const sel = document.createElement('select');
    sel.dataset.pick = '';
    sel.setAttribute('aria-label', 'Function for this panel');
    sel.innerHTML = PICKABLE().map(([k, c]) => `<option value="${k}" ${k === S.slots[idx] ? 'selected' : ''}>${k} · ${esc(c.name)}</option>`).join('');
    sel.onclick = (e) => e.stopPropagation();
    sel.onchange = () => setWs(setPanel(getWs(), idx, sel.value, CODES), idx);
    sel.onblur = () => sel.remove();
    $('.title', head).after(sel);
    sel.focus();
  });
  // Drag a panel header onto another panel to swap them.
  const head = $('.phead', el);
  head.addEventListener('dragstart', (e) => { e.dataTransfer.setData('text/x-compass-slot', String(idx)); e.dataTransfer.effectAllowed = 'move'; });
  el.addEventListener('dragover', (e) => { if (e.dataTransfer.types.includes('text/x-compass-slot')) { e.preventDefault(); el.classList.add('drop'); } });
  el.addEventListener('dragleave', () => el.classList.remove('drop'));
  el.addEventListener('drop', (e) => {
    el.classList.remove('drop');
    const from = Number(e.dataTransfer.getData('text/x-compass-slot'));
    if (Number.isInteger(from) && from !== idx) { e.preventDefault(); setWs(swap(getWs(), from, idx), idx); }
  });
}

/**
 * Terminal keyboard: Alt+←/→ focuses the previous/next panel; Alt+Shift+←/→ moves the focused panel;
 * Alt+Shift+W / Alt+Shift+H makes it wider / taller (toggle). Returns true when it handled the key.
 */
export function terminalKeys(e) {
  if (S.mode !== 'terminal' || !e.altKey) return false;
  const n = S.slots.length;
  const dir = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;
  if (dir && !e.shiftKey) {
    e.preventDefault();
    const j = (S.focus + dir + n) % n;
    S.focus = j; save();
    document.querySelectorAll('.grid .panel').forEach((p, i) => p.classList.toggle('focus', i === j));
    document.querySelectorAll('.grid .panel')[j]?.querySelector('.pbody')?.focus();
    return true;
  }
  if (dir && e.shiftKey) { e.preventDefault(); const j = S.focus + dir; if (j >= 0 && j < n) setWs(swap(getWs(), S.focus, j), j); return true; }
  if (e.shiftKey && (e.code === 'KeyW' || e.code === 'KeyH')) { e.preventDefault(); setWs(toggleSpan(getWs(), S.focus, e.code === 'KeyW' ? 'w' : 'h'), S.focus); return true; }
  return false;
}

export function renderView() {
  clearCharts();
  document.querySelectorAll('.modes button').forEach((b) => { b.classList.toggle('active', b.dataset.mode === S.mode); b.setAttribute('aria-pressed', String(b.dataset.mode === S.mode)); });
  const view = $('#view');
  view.innerHTML = '';
  if (S.mode === 'terminal') renderTerminal(view);
  else if (S.mode === 'chart') renderChartMode(view);
  else renderSimple(view);
}

export function renderTerminal(view) {
  S.missions.pro = true; save();
  live.linked = S.symbol;
  const bar = document.createElement('div');
  bar.className = 'ws-bar';
  const ws = getWs();
  S.layout = ws.layout; S.slots = [...ws.slots]; S.spans = ws.spans; if (S.focus >= ws.slots.length) S.focus = 0;
  const user = S.userWs || [];
  bar.innerHTML = `<label>Workspace <select data-ws><optgroup label="Built in">${Object.entries(WORKSPACES).map(([k, w]) => `<option value="${k}" ${k === S.workspace ? 'selected' : ''}>${w.name}</option>`).join('')}</optgroup>${user.length ? `<optgroup label="Saved">${user.map((w) => `<option value="${esc(w.id)}" ${w.id === S.workspace ? 'selected' : ''}>${esc(w.name)}</option>`).join('')}</optgroup>` : ''}</select></label>
    <label>Layout <select data-layout>${Object.entries(PRESETS).map(([k, p]) => `<option value="${k}" ${k === ws.layout ? 'selected' : ''}>${p.name}</option>`).join('')}</select></label>
    <label>Rows <select data-rowh>${Object.keys(ROW_HEIGHTS).map((k) => `<option value="${k}" ${k === (S.rowH || 'normal') ? 'selected' : ''}>${k}</option>`).join('')}</select></label>
    <button data-addpanel ${ws.slots.length >= MAX_PANELS ? 'disabled' : ''}>+ Panel</button>
    <form data-savews class="row" style="gap:4px"><input name="n" placeholder="Save layout as…" maxlength="40" style="width:140px" aria-label="Name for this workspace"><button type="submit">Save</button></form>
    ${user.some((w) => w.id === S.workspace) ? '<button data-delws>Delete saved</button>' : ''}
    <span class="muted">Focus a panel by clicking its header; commands load there. Drag headers to rearrange. Linked to <b class="mono">${esc(S.symbol)}</b>.</span>`;
  $('[data-ws]', bar).onchange = (e) => {
    const v = e.target.value;
    S.workspace = v;
    const saved = user.find((w) => w.id === v);
    setWs(saved ? normalize(saved, CODES) : normalize({ layout: '3x2', slots: [...WORKSPACES[v].slots] }, CODES), 0);
  };
  $('[data-layout]', bar).onchange = (e) => setWs(applyPreset(getWs(), e.target.value, CODES), 0);
  $('[data-rowh]', bar).onchange = (e) => { S.rowH = e.target.value; save(); renderView(); };
  $('[data-addpanel]', bar).onclick = () => { try { const next = addPanel(getWs(), 'W', CODES); setWs(next, next.slots.length - 1); } catch (err) { toast(err.message); } };
  $('[data-savews]', bar).onsubmit = (e) => {
    e.preventDefault();
    try { S.userWs = saveWorkspace(user, new FormData(e.target).get('n'), getWs(), CODES); S.workspace = S.userWs[0].id; save(); toast(`Saved "${S.userWs[0].name}".`); renderView(); } catch (err) { toast(err.message); }
  };
  const del = $('[data-delws]', bar);
  if (del) del.onclick = () => { S.userWs = deleteWorkspace(user, S.workspace); S.workspace = 'research'; save(); toast('Saved workspace deleted.'); renderView(); };
  view.appendChild(bar);
  const grid = document.createElement('div');
  grid.className = 'grid';
  const css = gridCss(ws, S.rowH);
  grid.style.gridTemplateColumns = css.columns;
  grid.style.gridAutoRows = css.autoRows;
  grid.style.gridAutoFlow = css.flow;
  view.appendChild(grid);
  ws.slots.forEach((code, i) => {
    const { el, body } = panelShell(code, S.symbol, i);
    el.style.gridColumn = css.cells[i].column;
    el.style.gridRow = css.cells[i].row;
    grid.appendChild(el);
    PANELS[code](body, S.symbol).catch((e) => { body.innerHTML = `<p class="muted">${esc(e.message)}</p>`; });
  });
  // Phones: panels become a swipeable stack; the dots show where you are and jump between panels.
  const dots = document.createElement('div');
  dots.className = 'panel-dots';
  dots.setAttribute('role', 'group');
  dots.setAttribute('aria-label', 'Panels');
  dots.innerHTML = S.slots.map((c, i) => `<button type="button" data-dot="${i}" aria-label="Panel ${i + 1} of ${S.slots.length}: ${esc(CODES[c].name)}"><i></i></button>`).join('');
  view.appendChild(dots);
  const mark = () => {
    const i = Math.round(grid.scrollLeft / (grid.clientWidth + 8));
    dots.querySelectorAll('[data-dot]').forEach((d, k) => d.setAttribute('aria-current', String(k === i)));
  };
  const smooth = matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
  // Scroll only the panel row, never the page.
  dots.onclick = (e) => { const d = e.target.closest('[data-dot]'); const p = d && grid.children[Number(d.dataset.dot)]; if (p) grid.scrollTo({ left: p.offsetLeft - grid.offsetLeft, behavior: smooth }); };
  grid.addEventListener('scroll', () => requestAnimationFrame(mark), { passive: true });
  mark();
}

export function renderChartMode(view) {
  const wrap = document.createElement('div');
  wrap.className = 'chartmode';
  wrap.innerHTML = '<div class="main"></div><div class="side"></div>';
  view.appendChild(wrap);
  const main = panelShell('GP', S.symbol);
  main.el.style.height = '100%';
  $('.main', wrap).appendChild(main.el);
  PANELS.GP(main.body, S.symbol);
  for (const code of ['W', 'DES', 'TRADE']) {
    const p = panelShell(code, S.symbol);
    $('.side', wrap).appendChild(p.el);
    PANELS[code](p.body, S.symbol);
  }
}

export async function renderSimple(view) {
  const eq = equity(S.acct, live.prices);
  const day = ensureDay(S.acct, live.prices);
  const lessonI = Math.min(S.lessonIdx, WEEK1.length - 1);
  view.innerHTML = `<div class="simple">
    <div class="stack">
      <div class="card hero"><div class="muted">Paper portfolio</div><div class="big" data-eq>${money(eq)}</div><div data-day>${signed(eq - day.startEquity)} today</div></div>
      <div class="card"><input class="search" data-search placeholder="Search a company, e.g. apple or NVDA" />
        <div class="row" style="margin-top:8px">${S.watchlist.slice(0, 6).map((s) => `<span class="pill mono" data-sym="${s}">${s}</span>`).join('')}</div></div>
      <div class="card" data-stock></div>
      <div class="card"><h3>Your positions</h3><div data-pos></div></div>
      <div class="card" data-analytics><h3>How you're doing</h3>${analyticsHtml(true)}</div>
    </div>
    <div class="stack">
      <div class="card evid-card"><h3>Is your backtest real?</h3><p class="muted" style="margin:0 0 8px">Bring the daily returns from your own backtester (Python, QuantConnect, a spreadsheet). Compass checks the holdout, the bootstrap interval, the Deflated Sharpe for how many versions you tried, and the Reality Check. Analysed in your browser, never uploaded.</p>
        <div class="row"><button class="primary" data-evid>Run an evidence report</button><button data-bt>Or test a built-in strategy</button></div></div>
      <div class="card"><h3>Your research</h3><p class="muted" style="margin:0 0 8px">Every evidence report and backtest is saved with its settings and data fingerprint. Collect them into an investigation with your sources, notes and conclusion.</p>
        <div class="row"><button class="primary" data-inv>Investigations</button><button data-exp>Research log</button><button data-bt2>Strategy Lab</button><button data-sys>System monitor</button><button class="link" data-replay>Replay a past date</button></div></div>
      <div class="card"><h3>Trading counsel · <span class="mono">${esc(S.symbol)}</span></h3><div data-counsel><p class="muted" style="margin:0 0 8px">A quant score from −100 to +100 (trend, momentum, mean reversion, volatility and a 16-strategy poll), with a sized paper-trade plan.</p></div>
        <div class="row"><button class="primary" data-counsel-run>Score ${esc(S.symbol)}</button><button data-counsel-open>Ask the counsel</button><button data-scan>Rank my watchlist</button></div></div>
      <div class="card"><h3>Quick tip</h3><b>${esc(WEEK1[lessonI][0])}</b><p>${esc(WEEK1[lessonI][1])}</p>
        <div class="row"><button data-next>Next tip</button></div></div>
      <div class="card"><h3>Ask anything</h3><form class="row" data-ask><input name="q" placeholder="What is a P/E ratio?" style="flex:1" /><button class="primary">Ask</button></form><div data-askout style="margin-top:8px"></div></div>
    </div></div>`;
  $('[data-search]', view).onkeydown = (e) => { if (e.key === 'Enter') run(e.target.value); };
  view.querySelectorAll('[data-sym]').forEach((p) => { p.onclick = () => setSymbol(p.dataset.sym); });
  $('[data-next]', view).onclick = () => { S.lessonIdx = (lessonI + 1) % WEEK1.length; save(); renderView(); };
  $('[data-counsel-open]', view).onclick = () => openCode('ASK');
  $('[data-scan]', view).onclick = () => openCode('SCAN');
  // On request, so the first page load never pulls in the strategy engine.
  $('[data-counsel-run]', view).onclick = (e) => { e.currentTarget.remove(); renderCounsel($('[data-counsel]', view), S.symbol); };
  $('[data-replay]', view).onclick = () => openCode('REPLAY');
  $('[data-bt]', view).onclick = () => openCode('BT');
  $('[data-bt2]', view).onclick = () => openCode('BT');
  $('[data-evid]', view).onclick = () => openCode('EVID');
  $('[data-inv]', view).onclick = () => openCode('INV');
  $('[data-exp]', view).onclick = () => openCode('EXP');
  $('[data-sys]', view).onclick = () => openCode('SYS');
  $('[data-ask]', view).onsubmit = async (e) => {
    e.preventDefault();
    const q = e.target.q.value.trim();
    if (!q) return;
    const out = $('[data-askout]', view);
    out.innerHTML = '<p class="muted">Thinking…</p>';
    const d = await ask(q, S.symbol);
    out.innerHTML = d.error ? `<p class="warn">${esc(d.error)}</p>` : `<div class="answer">${mdLite(d.answer)}</div>`;
  };
  renderSimpleStock($('[data-stock]', view));
  renderSimplePositions($('[data-pos]', view));
  drawEquityCurve($('[data-analytics]', view));
}

export async function renderSimpleStock(el) {
  const sym = S.symbol;
  S.missions.lookup = true; save();
  el.innerHTML = skeleton('Loading…', 6);
  let s;
  try { s = (await quotes([sym]))[sym]; } catch (e) { el.innerHTML = `<p class="muted">${esc(e.message)}</p>`; return; }
  if (!s) { el.innerHTML = `<p>No data for ${esc(sym)}.</p>`; return; }
  el.innerHTML = `<div class="row"><div><b class="mono" style="font-size:18px">${esc(sym)}</b><div class="big">${money(s.price)}</div>${pct(chg(s))} <span class="muted">${term('change', 'today')}</span></div>
    <div style="margin-left:auto" class="row"><button class="buy" data-side="buy">Buy</button><button class="sell" data-side="sell">Sell</button></div></div>
    <div class="chartbox" style="height:200px;margin-top:8px" data-spark></div>
    <div class="row" style="margin-top:8px"><button data-why>Why did it move?</button><button data-news>News</button><button data-watch>${S.watchlist.includes(sym) ? '★ Watching' : '☆ Watch'}</button>
      <button type="button" data-alert-sym="${esc(sym)}" data-alert-px="${s.price ?? ''}">Set alert</button>
      <button data-pro style="margin-left:auto">See the pro view →</button></div>
    <div class="kv" style="margin-top:10px"><div>${term('dayrange', 'Day range')}</div><div>${money(s.low)} – ${money(s.high)}</div><div>${term('volume', 'Volume')}</div><div>${big(s.volume)}</div></div>`;
  try { const d = await bars(sym, '6M'); svgLine($('[data-spark]', el), d.bars.map((b) => b.c)); describeChart($('[data-spark]', el), d.bars, { name: `${sym}, last 6 months`, table: false }); } catch { $('[data-spark]', el).innerHTML = ''; }
  el.onclick = (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.side) openCode('TRADE', sym, { side: b.dataset.side });
    if (b.hasAttribute('data-why')) openCode('ASK', sym, { text: `Why did ${sym} move today?`, auto: true });
    if (b.hasAttribute('data-news')) openCode('N', sym);
    if (b.hasAttribute('data-watch')) { S.watchlist = S.watchlist.includes(sym) ? S.watchlist.filter((x) => x !== sym) : [...S.watchlist, sym]; save(); renderView(); }
    if (b.hasAttribute('data-pro')) { S.mode = 'terminal'; S.workspace = 'research'; S.slots = [...WORKSPACES.research.slots]; save(); renderView(); toast('This is the Terminal view of the same stock. Codes like DES and GP open each panel.'); }
  };
}

export async function renderSimplePositions(el) {
  const syms = Object.keys(S.acct.positions);
  if (!syms.length) { el.innerHTML = '<p class="muted">No positions yet. You have $100,000 of paper money to practice with.</p>'; return; }
  try { await quotes(syms); } catch { /* fall back to cost */ }
  el.innerHTML = `<table>${syms.map((s) => { const p = S.acct.positions[s]; const px = live.prices[s] ?? p.avg; return `<tr class="click" data-sym="${s}"><td class="mono">${s}</td><td>${num(p.qty, 2)} sh</td><td class="mono">${money(px * p.qty)}</td><td>${signed((px - p.avg) * p.qty)}</td></tr>`; }).join('')}</table>`;
  el.onclick = (e) => { const t = e.target.closest('[data-sym]'); if (t) setSymbol(t.dataset.sym); };
}
