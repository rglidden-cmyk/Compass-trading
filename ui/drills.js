import { equity } from '../core.js';
import { levelFor, recordDrill, XP, rng, positionSize, sizingQuestion, checkSizing, expectancyQuestion, trendQuestion, DRILLS } from '../training.js';
import { levelHtml, updateXpBadge } from './academy.js';
import { bars } from './data.js';
import { track } from './practice.js';
import { openCode } from './nav.js';
import { PANELS } from './panels/registry.js';
import { MYSTERY_POOL, S, live, load, save } from './state.js';
import { $, esc, money } from './util.js';

/** Plain SVG candles with no price axis, so drills can't be solved by recognizing a price level. */
export function svgCandles(el, bs) {
  const w = 600, h = 240, pad = 8;
  const lo = Math.min(...bs.map((b) => b.l)), hi = Math.max(...bs.map((b) => b.h));
  const y = (v) => pad + (1 - (v - lo) / (hi - lo || 1)) * (h - 2 * pad);
  const cw = w / bs.length;
  el.innerHTML = `<svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" style="display:block;width:100%;height:100%">${bs.map((b, i) => {
    const x = i * cw + cw / 2;
    const col = b.c >= b.o ? 'var(--up)' : 'var(--down)';
    const top = y(Math.max(b.o, b.c)), bh = Math.max(1, Math.abs(y(b.o) - y(b.c)));
    return `<line x1="${x}" x2="${x}" y1="${y(b.h)}" y2="${y(b.l)}" stroke="${col}" stroke-width="1"/><rect x="${x - cw * 0.35}" y="${top}" width="${cw * 0.7}" height="${bh}" fill="${col}"/>`;
  }).join('')}</svg>`;
}

export const drillRng = rng((Date.now() ^ (Math.random() * 1e9)) >>> 0);
export const trendCache = {};

PANELS.DRILL = async function DRILL(body, sym, opt = {}) {
  const active = opt.drill && DRILLS[opt.drill] ? opt.drill : (live.drill || 'sizing');
  live.drill = active;
  const stat = (k) => { const d = S.train.drills[k]; return d && d.n ? `${d.right}/${d.n} right · best streak ${d.best}` : 'Not tried yet'; };
  body.innerHTML = `${levelHtml(S.train)}
    <div class="tabs row" style="margin:12px 0">${Object.entries(DRILLS).map(([k, d]) => `<button data-tab="${k}" class="${k === active ? 'primary' : ''}">${esc(d.name)}</button>`).join('')}</div>
    <p class="muted" style="margin:0 0 4px">${esc(DRILLS[active].desc)}</p>
    ${active === 'calc' ? '' : `<p class="muted" style="font-size:12px;margin:0 0 10px">Your record: ${stat(active)} · +${XP.drillRight} XP per right answer</p>`}
    <div data-drill></div>`;
  body.querySelectorAll('[data-tab]').forEach((b) => { b.onclick = () => PANELS.DRILL(body, sym, { drill: b.dataset.tab }); });
  const box = $('[data-drill]', body);
  const answered = (k, ok, html) => {
    const gain = recordDrill(S.train, k, ok);
    save(); updateXpBadge();
    track({ type: 'drill', id: k, ok });
    const lv = levelFor(S.train.xp);
    box.querySelector('[data-res]').innerHTML = `<div class="card ${ok ? 'good' : 'bad'}" style="margin-top:10px"><b class="${ok ? 'up' : 'down'}">${ok ? `Right! +${gain} XP` : 'Not this time.'}</b> ${html}
      <div class="row" style="margin-top:8px"><button class="primary" data-again>Next question</button><span class="muted" style="font-size:12px">Streak: ${S.train.drills[k].streak} · Lv ${lv.n} ${esc(lv.name)}</span></div></div>`;
    box.querySelector('[data-again]').onclick = () => PANELS.DRILL(body, sym, { drill: k });
    box.querySelectorAll('[data-answer] button, [data-answer] input').forEach((x) => { x.disabled = true; });
    box.querySelector('[data-again]').focus();
  };

  if (active === 'sizing') {
    const q = sizingQuestion(drillRng);
    box.innerHTML = `<div class="card"><p style="margin-top:0">Account <b>${money(q.account, 0)}</b> · risk per trade <b>${q.riskPct}%</b> · entry <b>${money(q.entry)}</b> · stop <b>${money(q.stop)}</b></p>
      <form class="row" data-answer><label>How many shares? <input name="n" type="number" min="0" step="1" style="width:110px" autofocus /></label><button class="primary">Check</button></form>
      <p class="muted" style="font-size:12px;margin:8px 0 0">Shares = (account × risk %) ÷ (entry − stop), rounded down. Within 2% counts.</p></div><div data-res></div>`;
    const f = $('[data-answer]', box);
    f.onsubmit = (e) => {
      e.preventDefault();
      const a = q.answer;
      if (f.n.value === '') return;
      answered('sizing', checkSizing(q, f.n.value), `Risk = ${money(q.account)} × ${q.riskPct}% = <b>${money(q.account * q.riskPct / 100)}</b>. Stop distance = ${money(a.perShare)}. Shares = <b>${a.shares.toLocaleString()}</b>${a.capped ? ' (capped: you can\'t buy more than the account holds)' : ''}, worth ${money(a.value, 0)}.`);
    };
    f.n.focus();
  }

  if (active === 'expect') {
    const q = expectancyQuestion(drillRng);
    box.innerHTML = `<div class="card"><p style="margin-top:0">A strategy wins <b>${Math.round(q.winRate * 100)}%</b> of the time. Winners average <b>+${q.avgWin}R</b>, losers average <b>−1R</b>.</p>
      <div class="row" data-answer><button class="primary" data-a="pos">Makes money over time</button><button class="primary" data-a="neg">Loses money over time</button></div></div><div data-res></div>`;
    box.querySelectorAll('[data-a]').forEach((b) => {
      b.onclick = () => answered('expect', b.dataset.a === q.answer, `Expectancy = ${q.winRate} × ${q.avgWin} − ${(1 - q.winRate).toFixed(2)} × 1 = <b class="${q.e > 0 ? 'up' : 'down'}">${q.e > 0 ? '+' : ''}${q.e.toFixed(2)}R</b> per trade. ${q.winRate >= 0.6 && q.e < 0 ? 'A high win rate can still lose money when the wins are small.' : q.winRate <= 0.4 && q.e > 0 ? 'A low win rate is fine when the winners are big.' : ''}`);
    });
  }

  if (active === 'trend') {
    box.innerHTML = '<p class="muted">Loading a mystery chart…</p>';
    const sym2 = MYSTERY_POOL[Math.floor(drillRng() * MYSTERY_POOL.length)];
    let q;
    try {
      trendCache[sym2] ||= (await bars(sym2, 'MAX')).bars;
      q = trendQuestion(drillRng, trendCache[sym2]);
    } catch (ex) { box.innerHTML = `<p class="warn">Could not load history: ${esc(ex.message)}</p>`; return; }
    if (!q) { box.innerHTML = '<p class="warn">Not enough history for this drill right now. Try again.</p>'; return; }
    const names = { up: 'Uptrend', down: 'Downtrend', range: 'Range (no clear trend)' };
    box.innerHTML = `<div class="card"><div class="drill-chart" data-chart></div>
      <div class="row" data-answer style="margin-top:8px">${Object.entries(names).map(([k, v]) => `<button class="primary" data-a="${k}">${v}</button>`).join('')}</div>
      <p class="muted" style="font-size:12px;margin:8px 0 0">60 daily candles from a hidden stock and date. Prices are hidden so only the shape counts.</p></div><div data-res></div>`;
    svgCandles($('[data-chart]', box), q.window);
    const first = q.window[0].c, last = q.window.at(-1).c;
    box.querySelectorAll('[data-a]').forEach((b) => {
      b.onclick = () => answered('trend', b.dataset.a === q.label, `It was a <b>${names[q.label].toLowerCase()}</b>: ${((last / first - 1) * 100).toFixed(1)}% over 60 days. It was <b>${esc(sym2)}</b> ending ${q.window.at(-1).t.slice(0, 10)}. ${q.label === 'range' ? 'Ranges reward patience; trend tools whipsaw here.' : 'Look for the run of higher (or lower) highs and lows.'}`);
    });
  }

  if (active === 'calc') {
    const eq = equity(S.acct, live.prices);
    const px = live.prices[S.symbol];
    box.innerHTML = `<form class="card stack" data-calc>
      <div class="row"><label>Account <input name="account" type="number" value="${Math.round(eq)}" style="width:120px" /></label>
        <label>Risk % <input name="risk" type="number" step="0.1" value="${S.risk.riskPerTradePct}" style="width:70px" /></label></div>
      <div class="row"><label>Stock <input name="sym" value="${esc(S.symbol)}" style="width:80px" /></label>
        <label>Entry <input name="entry" type="number" step="0.01" value="${px ? px.toFixed(2) : ''}" style="width:100px" /></label>
        <label>Stop <input name="stop" type="number" step="0.01" value="${px ? (px * 0.95).toFixed(2) : ''}" style="width:100px" /></label></div>
      <div data-calcout class="answer"></div>
      <div class="row"><button type="button" class="primary" data-ticket>Open order ticket with this size</button></div>
      <p class="muted" style="font-size:12px;margin:0">Uses your RISK setting by default. Set the stop where your idea is proven wrong, not where the loss feels comfortable.</p></form>`;
    const f = $('[data-calc]', box);
    const calc = () => {
      const r = positionSize({ account: Number(f.account.value), riskPct: Number(f.risk.value), entry: Number(f.entry.value), stop: Number(f.stop.value) });
      const out = $('[data-calcout]', f);
      if (!r.shares) { out.innerHTML = '<span class="muted">Enter an entry and a stop below it.</span>'; return r; }
      out.innerHTML = `Buy <b>${r.shares.toLocaleString()} shares</b> (${money(r.value, 0)}, ${(r.value / Number(f.account.value) * 100).toFixed(1)}% of the account). If the stop is hit you lose about <b>${money(r.risk, 0)}</b>.${r.capped ? ' <span class="warn">Capped at what the account can buy.</span>' : ''}${r.value / Number(f.account.value) > S.risk.maxPositionPct / 100 ? ` <span class="warn">That is above your ${S.risk.maxPositionPct}% max position, so the order ticket will block it. Use a wider stop and smaller size, or skip the trade.</span>` : ''}`;
      return r;
    };
    f.oninput = calc; calc();
    $('[data-ticket]', f).onclick = () => {
      const r = calc();
      if (!r.shares) return;
      openCode('TRADE', String(f.sym.value).trim().toUpperCase() || S.symbol, { side: 'buy', qty: r.shares });
    };
  }
};
