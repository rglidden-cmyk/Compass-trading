import { sma, equity, newReplay, replayStep, replayTrade, replayReport, replayLessons, replayPrice } from '../core.js';
import { clearCharts, svgLine, makeChart, addCandles, describeChart, etTime, C } from './charts.js';
import { api, bars } from './data.js';
import { PANELS } from './panels/registry.js';
import { SCENARIOS } from '../scenarios.js';
import { randomTradingDay, replayDateProblem } from '../calendar.js';
import { track } from './practice.js';
import { toast } from './shell.js';
import { MYSTERY_POOL, S, live, save } from './state.js';
import { $, esc, money, num, pct, signed, term } from './util.js';

// ------------------------------------------------------------------ Replay: practice on the past
live.stepReplay = (...a) => stepReplay(...a); // lets the global arrow-key handler step without importing this module up front

PANELS.REPLAY = async function REPLAY(body, sym) {
  stopReplayTimer();
  live.rp = null;
  const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
  const hist = (S.replays || []).slice(-10).reverse();
  body.innerHTML = `<div class="replay-setup">
    <p>Go back to a past date, see only what traders saw then, and step forward one candle at a time. Trade with a separate practice account, then compare yourself with simply buying and holding.</p>
    <form class="stack" data-setup>
      <div class="row"><label>Stock <input name="sym" value="${esc(sym)}" style="width:100px" /></label>
        <label class="row"><input type="checkbox" name="mystery" /> Mystery stock (hides the name, dates and price level, so hindsight can't help)</label></div>
      <div class="row"><label>Replay <select name="kind"><option value="daily">Daily candles (weeks to months)</option><option value="day">One past day (5-minute candles)</option></select></label></div>
      <div class="row"><label>Start date <input type="date" name="date" max="${yesterday}" /></label><span class="muted">Leave blank for a random date</span></div>
      <div class="row"><button class="primary">Start replay</button><span class="muted" data-err aria-live="polite"></span></div>
    </form>
    ${hist.length ? `<h4 style="margin:14px 0 4px">Your recent practice</h4><table><tr><th>When</th><th style="text-align:left">Stock</th><th>You</th><th>Buy &amp; hold</th><th>Worst drop</th><th>Trades</th></tr>
      ${hist.map((h) => `<tr><td>${new Date(h.at).toLocaleDateString()}</td><td style="text-align:left">${esc(h.label)}</td><td>${pct(h.ret)}</td><td>${pct(h.bh)}</td><td class="mono">${h.dd.toFixed(1)}%</td><td class="mono">${h.trades}</td></tr>`).join('')}</table>
      <p class="muted" style="font-size:12px">Beat buy-and-hold in ${hist.filter((h) => h.ret > h.bh).length} of your last ${hist.length} sessions.</p>` : ''}
  </div>`;
  const form = $('[data-setup]', body);
  addScenarioPicker(form);
  form.onsubmit = async (e) => {
    e.preventDefault();
    const fd = new FormData(form);
    const err = $('[data-err]', form);
    const problem = fd.get('date') ? replayDateProblem(String(fd.get('date'))) : null;
    if (problem) {
      // A closed day: name the holiday and offer the next open day in one click.
      err.innerHTML = `<span class="warn">${esc(problem.message)}</span> <button type="button" data-use-next>Use ${problem.next}</button>`;
      $('[data-use-next]', err).onclick = () => { form.date.value = problem.next; err.textContent = ''; form.requestSubmit(); };
      return;
    }
    err.textContent = 'Loading history…';
    try {
      const rp = await startReplay({
        sym: String(fd.get('sym') || '').trim().toUpperCase(),
        mystery: fd.get('mystery') === 'on',
        kind: fd.get('kind'),
        date: fd.get('date'),
      });
      // Credit a famous scenario only if the learner kept its stock, kind and start date.
      const s = SCENARIOS.find((x) => x.id === form.querySelector('[data-scen]')?.value);
      if (s && !rp.mystery && rp.kind === 'daily' && rp.sym === s.sym && fd.get('date') === s.start) rp.scenario = s.id;
      live.rp = rp;
      renderReplaySession(body, rp);
    } catch (ex) { err.textContent = ex.message; }
  };
};

/** A random NYSE trading day in the last `yearsBack` years (never a weekend or holiday, never today). */
export function randomPastTradingDay(yearsBack = 2) {
  const day = (ms) => new Date(Date.now() - ms).toISOString().slice(0, 10);
  return randomTradingDay(Math.random, day(yearsBack * 365 * 86400000), day(2 * 86400000));
}

export async function startReplay({ sym, mystery, kind, date }) {
  if (mystery) sym = MYSTERY_POOL[Math.floor(Math.random() * MYSTERY_POOL.length)];
  if (!/^[A-Z][A-Z.\-]{0,9}$/.test(sym)) throw new Error('Enter a ticker like AAPL, or tick Mystery stock.');
  let bars;
  let idx;
  let demo;
  let day = null;
  if (kind === 'day') {
    for (let tries = 0; tries < 6; tries++) {
      day = date && tries === 0 ? date : randomPastTradingDay();
      const d = await api(`market?fn=bars&symbol=${sym}&day=${day}`, 7 * 86400000, true); // past sessions never change
      if (d.bars.length >= 30) { bars = d.bars; demo = d.demo; break; }
      if (date) throw new Error(`No regular-session data for ${sym} on ${date} (weekend, holiday or before the data starts). Try another day.`);
    }
    if (!bars) throw new Error('Could not find a trading day with data. Try again.');
    idx = 6; // the first 30 minutes are visible
  } else {
    const d = await bars_(sym, 'MAX');
    bars = d.bars; demo = d.demo;
    if (bars.length < 200) throw new Error(`Not enough history for ${sym}.`);
    if (date) {
      idx = bars.findIndex((b) => b.t.slice(0, 10) >= date);
      if (idx < 60 || idx > bars.length - 20) throw new Error('Pick a date with at least 3 months of history before it and 20 trading days after it.');
    } else {
      idx = 120 + Math.floor(Math.random() * (bars.length - 120 - 60));
    }
    // Only the replay window is needed: 250 bars of context plus up to 250 bars ahead.
    const from = Math.max(0, idx - 250);
    bars = bars.slice(from, Math.min(bars.length, idx + 250));
    idx -= from;
  }
  if (mystery) {
    // Rescale prices so the level doesn't give the stock away. Returns are unchanged.
    const f = 100 / bars[idx].c;
    bars = bars.map((b) => ({ ...b, o: +(b.o * f).toFixed(2), h: +(b.h * f).toFixed(2), l: +(b.l * f).toFixed(2), c: +(b.c * f).toFixed(2) }));
  }
  return { r: newReplay(bars, idx, 100000), sym, mystery, kind, day, demo, timer: null, markers: [], series: null };
}
export const bars_ = (sym, range) => bars(sym, range);

export function replayTime(rp, b) { return rp.kind === 'day' ? Math.floor(Date.parse(b.t) / 1000) : b.t.slice(0, 10); }

export function replayWhen(rp) {
  const r = rp.r;
  const b = r.bars[r.i];
  const n = r.i - r.startIdx;
  if (rp.kind === 'day') {
    const tm = new Date(b.t).toLocaleTimeString('en-US', { timeZone: 'America/New_York', hour: 'numeric', minute: '2-digit' }) + ' ET';
    return rp.mystery ? `Mystery day · ${tm}` : `${rp.day} · ${tm}`;
  }
  return rp.mystery ? `Day ${n} of practice` : `${b.t.slice(0, 10)} · day ${n}`;
}

export function renderReplaySession(body, rp) {
  const r = rp.r;
  rp.body = body;
  body.innerHTML = `<div class="replay">
    <div class="rp-main">
      <div class="row"><b class="mono" style="font-size:16px">${rp.mystery ? 'Mystery stock' : esc(rp.sym)}</b><span class="muted" data-when></span>${rp.demo ? '<span class="badge demo">DEMO DATA</span>' : ''}
        <span class="muted" style="margin-left:auto" data-prog></span></div>
      <div class="rp-chart" data-rchart></div>
      <div class="row rp-ctrl"><button class="primary" data-rp-next>Next ▶</button><button data-rp-play>Play</button>
        <select data-rp-speed aria-label="Speed"><option value="1">1 candle/sec</option><option value="3" selected>3/sec</option><option value="8">8/sec</option></select>
        <button data-rp-skip>+10</button><button data-rp-finish>Finish &amp; score</button>
        <span class="muted" style="font-size:12px">Keys: <kbd>→</kbd> next · <kbd>Shift</kbd>+<kbd>→</kbd> +10</span></div>
    </div>
    <div class="rp-side stack">
      <div class="card" data-racct></div>
      <form class="card stack" data-rtrade>
        <div class="row"><label>Shares <input name="qty" type="number" min="0" step="any" style="width:90px" /></label>
          <label>${term('stop', 'Stop')} $<input name="stop" type="number" step="0.01" style="width:90px" placeholder="optional" /></label></div>
        <div class="muted" style="font-size:12px" data-size></div>
        <div class="row"><button class="buy" data-act="buy">Buy at this close</button><button class="sell" data-act="sell">Sell all</button></div>
        <div class="msgs" data-rmsg aria-live="polite"></div>
      </form>
      <div class="card" data-rnote><b>How to practice</b><p class="muted" style="margin:6px 0 0">Before each step, decide: would I enter, stay, or exit here, and why? Write the reason in one line. Hindsight is the enemy; this screen hides it.</p></div>
    </div>
  </div>`;
  drawReplayChart(rp, $('[data-rchart]', body));
  updateReplaySide(body, rp);

  body.onclick = (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.hasAttribute('data-rp-next')) { e.preventDefault(); stepReplay(body, rp, 1); }
    if (b.hasAttribute('data-rp-skip')) { e.preventDefault(); stepReplay(body, rp, 10); }
    if (b.hasAttribute('data-rp-finish')) { e.preventDefault(); finishReplay(body, rp); }
    if (b.hasAttribute('data-rp-play')) {
      e.preventDefault();
      if (rp.timer) { stopReplayTimer(); b.textContent = 'Play'; return; }
      const speed = Number($('[data-rp-speed]', body).value);
      b.textContent = 'Pause';
      rp.timer = setInterval(() => { stepReplay(body, rp, 1); if (rp.r.done) { stopReplayTimer(); } }, 1000 / speed);
    }
    if (b.dataset.act) {
      e.preventDefault();
      const form = $('[data-rtrade]', body);
      const fd = new FormData(form);
      const held = r.acct.positions.X?.qty || 0;
      const req = b.dataset.act === 'buy'
        ? { side: 'buy', qty: Number(fd.get('qty')), type: 'market', stop: fd.get('stop') ? Number(fd.get('stop')) : null }
        : { side: 'sell', qty: held, type: 'market' };
      const res = replayTrade(r, req, S.risk);
      $('[data-rmsg]', body).innerHTML = res.errors.map((x) => `<div class="err">✕ ${esc(x.replace(/\bX\b/g, 'this stock'))}</div>`).join('')
        + res.warnings.map((x) => `<div class="wrn">! ${esc(x)}</div>`).join('');
      addReplayMarkers(rp, res.fills);
      updateReplaySide(body, rp);
    }
  };
  const form = $('[data-rtrade]', body);
  form.oninput = () => {
    const fd = new FormData(form);
    const stop = Number(fd.get('stop'));
    const px = replayPrice(r);
    const eq = equity(r.acct, { X: px });
    $('[data-size]', body).innerHTML = stop > 0 && stop < px
      ? `Sizing for 1% risk: about <b>${Math.floor((eq * (S.risk.riskPerTradePct / 100)) / (px - stop))}</b> shares (loses ~${money(eq * S.risk.riskPerTradePct / 100, 0)} if the stop is hit).`
      : 'Add a stop to see how many shares keep your risk at 1%.';
  };
  form.oninput();
  form.onsubmit = (e) => e.preventDefault();
}

/** Text alternative for the replay chart: only the candles already shown, and no dates or name in Mystery mode. */
export function describeReplay(rp, el) {
  const r = rp.r;
  const when = rp.kind === 'day' ? (rp.mystery ? (b) => etTime(b).replace(/^.*?, /, '') : etTime)
    : rp.mystery ? (_, k) => `day ${k - r.startIdx}` : undefined;
  describeChart(el, r.bars.slice(0, r.i + 1), { name: `${rp.mystery ? 'Mystery stock' : rp.sym} price so far`, when });
}

export function drawReplayChart(rp, el) {
  describeReplay(rp, el);
  const r = rp.r;
  const shown = r.bars.slice(0, r.i + 1);
  const LWC = window.LightweightCharts;
  if (!LWC) { rp.series = null; svgLine(el, shown.map((b) => b.c)); return; }
  const blank = () => '';
  const chart = makeChart(el, {
    autoSize: true,
    layout: { background: { color: 'transparent' }, textColor: '#8b96a5' },
    grid: { vertLines: { color: '#1a212b' }, horzLines: { color: '#1a212b' } },
    rightPriceScale: { borderColor: '#252d38' },
    timeScale: { borderColor: '#252d38', timeVisible: rp.kind === 'day', secondsVisible: false, ...(rp.mystery && rp.kind !== 'day' ? { tickMarkFormatter: blank } : {}) },
    localization: rp.mystery && rp.kind !== 'day' ? { timeFormatter: blank } : {},
    crosshair: { mode: 0 },
  });
  const candles = addCandles(chart);
  const vol = chart.addHistogramSeries({ priceFormat: { type: 'volume' }, priceScaleId: 'vol' });
  chart.priceScale('vol').applyOptions({ scaleMargins: { top: 0.82, bottom: 0 } });
  const s20 = chart.addLineSeries({ color: '#4ea1ff', lineWidth: 1, priceLineVisible: false, lastValueVisible: false });
  const s50 = chart.addLineSeries({ color: C().accent, lineWidth: 1, priceLineVisible: false, lastValueVisible: false });
  const t = (b) => replayTime(rp, b);
  candles.setData(shown.map((b) => ({ time: t(b), open: b.o, high: b.h, low: b.l, close: b.c })));
  vol.setData(shown.map((b) => ({ time: t(b), value: b.v, color: b.c >= b.o ? C().upA : C().downA })));
  const closes = r.bars.map((b) => b.c);
  rp.sma = { 20: sma(closes, 20), 50: sma(closes, 50) };
  s20.setData(shown.map((b, k) => (rp.sma[20][k] == null ? null : { time: t(b), value: rp.sma[20][k] })).filter(Boolean));
  s50.setData(shown.map((b, k) => (rp.sma[50][k] == null ? null : { time: t(b), value: rp.sma[50][k] })).filter(Boolean));
  candles.setMarkers(rp.markers);
  chart.timeScale().fitContent();
  rp.series = { chart, candles, vol, s20, s50 };

}

export function addReplayMarkers(rp, fills) {
  if (!fills.length) return;
  const b = rp.r.bars[rp.r.i];
  for (const f of fills) {
    rp.markers.push(f.side === 'buy'
      ? { time: replayTime(rp, b), position: 'belowBar', color: C().up, shape: 'arrowUp', text: 'Buy' }
      : { time: replayTime(rp, b), position: 'aboveBar', color: f.orderType === 'stop' ? '#d29922' : C().down, shape: 'arrowDown', text: f.orderType === 'stop' ? 'Stop' : 'Sell' });
  }
  if (rp.series) rp.series.candles.setMarkers(rp.markers);
}

export function stepReplay(body, rp, n) {
  const r = rp.r;
  for (let k = 0; k < n && !r.done; k++) {
    const fills = replayStep(r);
    const b = r.bars[r.i];
    if (rp.series) {
      const t = replayTime(rp, b);
      rp.series.candles.update({ time: t, open: b.o, high: b.h, low: b.l, close: b.c });
      rp.series.vol.update({ time: t, value: b.v, color: b.c >= b.o ? C().upA : C().downA });
      if (rp.sma[20][r.i] != null) rp.series.s20.update({ time: t, value: rp.sma[20][r.i] });
      if (rp.sma[50][r.i] != null) rp.series.s50.update({ time: t, value: rp.sma[50][r.i] });
    }
    addReplayMarkers(rp, fills);
    if (fills.length) toast(fills.map((f) => `${f.orderType === 'stop' ? 'Stop hit' : 'Filled'}: ${f.side} ${num(f.qty, 0)} at ${money(f.price)}`).join('<br>'));
  }
  if (!rp.series) svgLine($('[data-rchart]', body), r.bars.slice(0, r.i + 1).map((b) => b.c));
  describeReplay(rp, $('[data-rchart]', body));
  updateReplaySide(body, rp);
  if (r.done) finishReplay(body, rp);
}

export function updateReplaySide(body, rp) {
  const r = rp.r;
  const px = replayPrice(r);
  const eq = equity(r.acct, { X: px });
  const pos = r.acct.positions.X;
  const bh = (px / r.bars[r.startIdx].c - 1) * 100;
  $('[data-when]', body).textContent = replayWhen(rp);
  const n = r.i - r.startIdx;
  $('[data-prog]', body).textContent = `${n} candle${n === 1 ? '' : 's'} in · ${r.bars.length - 1 - r.i} left`;
  $('[data-racct]', body).innerHTML = `<div class="kv"><div>Price</div><div>${money(px)}</div>
    <div>Practice account</div><div>${money(eq)}</div><div>Your return</div><div>${pct((eq / 100000 - 1) * 100)}</div>
    <div>If you'd just held</div><div>${pct(bh)}</div>
    <div>Position</div><div>${pos ? `${num(pos.qty, 0)} sh @ ${money(pos.avg)}` : 'none'}</div>
    <div>${term('unrealized', 'Open P&L')}</div><div>${pos ? signed((px - pos.avg) * pos.qty) : '—'}</div>
    <div>Protective stop</div><div>${r.acct.orders.filter((o) => o.type === 'stop').map((o) => money(o.stop)).join(', ') || '—'}</div></div>`;
  $('[data-rp-next]', body).disabled = r.done;
}

export function finishReplay(body, rp) {
  stopReplayTimer();
  if (rp.finished) return;
  rp.finished = true;
  const r = rp.r;
  r.done = true;
  const rep = replayReport(r);
  const startDay = r.bars[r.startIdx].t.slice(0, 10);
  const endDay = r.bars[r.i].t.slice(0, 10);
  const label = `${rp.mystery ? 'Mystery: ' : ''}${rp.sym} ${rp.kind === 'day' ? rp.day : `${startDay} → ${endDay}`}`;
  S.replays = [...(S.replays || []), { at: Date.now(), label, ret: rep.returnPct, bh: rep.buyHoldPct, dd: rep.maxDrawdownPct, trades: rep.trades }].slice(-30);
  S.missions.replay = true;
  save();
  if (rp.scenario) track({ type: 'replay', scenario: rp.scenario });
  $('[data-rnote]', body).innerHTML = `<b>Session report</b>
    ${rp.mystery ? `<p>The mystery stock was <b class="mono">${esc(rp.sym)}</b>, ${rp.kind === 'day' ? 'on ' + esc(rp.day) : `from ${startDay} to ${endDay}`}.</p>` : ''}
    <div class="kv"><div>Your return</div><div>${pct(rep.returnPct)}</div><div>Buy &amp; hold</div><div>${pct(rep.buyHoldPct)}</div>
    <div>Worst drop from peak</div><div>${rep.maxDrawdownPct.toFixed(1)}%</div><div>Trades</div><div>${rep.trades}</div>
    <div>${term('winrate', 'Win rate')}</div><div>${rep.closed ? (rep.winRate * 100).toFixed(0) + '%' : '—'}</div><div>Entries with a stop</div><div>${rep.trades ? (rep.stopsUsed * 100).toFixed(0) + '%' : '—'}</div></div>
    <ul>${replayLessons(rep).map((l) => `<li>${esc(l)}</li>`).join('')}</ul>
    <div class="row"><button class="primary" data-rp-again>New replay</button><button data-rp-same>Same stock, random date</button></div>`;
  $('[data-rp-again]', body).onclick = () => PANELS.REPLAY(body, S.symbol);
  $('[data-rp-same]', body).onclick = async () => {
    try { const n = await startReplay({ sym: rp.sym, mystery: false, kind: rp.kind, date: '' }); live.rp = n; clearCharts(body); renderReplaySession(body, n); } catch (e) { toast(esc(e.message)); }
  };
  updateReplaySide(body, rp);
}

export function stopReplayTimer() {
  if (live.rp?.timer) { clearInterval(live.rp.timer); live.rp.timer = null; }
}

/** Famous-scenario picker at the top of the Replay setup form. */
function addScenarioPicker(form) {
  const row = document.createElement('div');
  row.className = 'stack';
  row.innerHTML = `<div class="row"><label>Famous scenario <select data-scen>
      <option value="">None: I'll pick my own stock and date</option>
      ${SCENARIOS.map((s) => `<option value="${s.id}">${esc(s.name)} · ${s.sym}</option>`).join('')}
    </select></label></div><div class="muted" data-scen-desc style="font-size:13px"></div>`;
  form.prepend(row);
  const sel = row.querySelector('[data-scen]');
  sel.onchange = () => {
    const s = SCENARIOS.find((x) => x.id === sel.value);
    const out = row.querySelector('[data-scen-desc]');
    if (!s) { out.innerHTML = ''; return; }
    form.sym.value = s.sym;
    form.kind.value = 'daily';
    form.date.value = s.start;
    form.mystery.checked = false;
    out.innerHTML = `${esc(s.desc)}<br><b>Practice:</b> ${esc(s.practice)}`
      + (live.status.marketData !== 'alpaca' ? '<br><span class="warn">This site is in DEMO mode, so prices are simulated and won\'t match the real event. Add Alpaca keys to replay real history.</span>' : '');
  };
}
