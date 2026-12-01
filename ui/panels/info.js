// HELP and ASK: small panels that must open instantly, so they load with the app .
import { CODES } from '../../core.js';
import { ask, bars } from '../data.js';
import { run } from '../nav.js';
import { PANELS } from './registry.js';
import { S, live, save } from '../state.js';
import { $, esc, money, num, skeleton } from '../util.js';
import { equity } from '../../core.js';

Object.assign(PANELS, {
  async HELP(body) {
    body.innerHTML = `<p>Type <span class="mono">TICKER CODE</span> (for example <span class="mono">AAPL GP</span>), plain English (<span class="mono">tesla news</span>), a trade (<span class="mono">buy 5 msft</span>) or a question ending in <span class="mono">?</span>.</p>
      <table><tr><th>Code</th><th style="text-align:left">What it opens</th><th style="text-align:left">Also try typing</th></tr>
      ${Object.entries(CODES).map(([c, d]) => `<tr class="click" data-run="${c}"><td class="mono" style="color:var(--accent)">${c}</td><td style="text-align:left">${esc(d.name)}</td><td style="text-align:left" class="muted">${esc(d.aliases.slice(0, 2).join(', '))}</td></tr>`).join('')}</table>
      <p class="muted" style="font-size:12px">Keys: <kbd>/</kbd> command line · <kbd>?</kbd> lesson for the focused panel · <kbd>Alt</kbd>+<kbd>1/2/3</kbd> switch modes · hover dotted words for Explain.</p>`;
    body.onclick = (e) => { const t = e.target.closest('[data-run]'); if (t) run(t.dataset.run); };
  },

  async ASK(body, sym, opt = {}) {
    const remaining = Math.max(0, (live.status.askDailyLimit || 10) - (S.ask.date === new Date().toISOString().slice(0, 10) ? S.ask.n : 0));
    body.innerHTML = `<div data-counsel>${skeleton(`Scoring ${esc(sym)}…`, 6)}</div>
      <form class="row" data-ask style="margin-top:10px"><input name="q" aria-label="Ask the trading counsel" placeholder="Ask about ${esc(sym)}: entry, stop, sizing, which signals agree…" style="flex:1" value="${esc(opt.text || '')}" /><button class="primary">Ask</button></form>
      <p class="muted" style="font-size:12px">${live.status.ask ? `${remaining} questions left today.` : 'Questions need the AI switched on for this site; the quant read above works without it.'} Answers use the same numbers as the read above. Paper trading only; a model, not a forecast.</p>
      <div data-out class="stack"></div>`;
    const out = $('[data-out]', body);
    const go = async (q) => {
      if (!q) return;
      out.innerHTML = '<p class="muted">Thinking…</p>';
      const d = await ask(q, sym);
      if (d.error) { out.innerHTML = `<p class="warn">${esc(d.error)}</p>`; return; }
      if (/why|move/i.test(q)) { S.missions.why = true; save(); }
      const g = d.grounded || {};
      const used = [g.counsel && `the quant read (${g.counsel.bars || 'daily'} bars${g.demo ? ', DEMO' : ''})`, g.quote && `latest ${esc(sym)} quote`, g.news?.length && `${g.news.length} recent headlines`].filter(Boolean);
      const src = used.length ? `<p class="muted" style="font-size:12px">Sources used: ${used.join(', ')}.</p>` : '';
      out.innerHTML = `<div class="answer">${esc(d.answer)}</div>${src}`;
    };
    $('[data-ask]', body).onsubmit = (e) => { e.preventDefault(); go(e.target.q.value.trim()); };
    if (opt.text && opt.auto) go(opt.text);
    renderCounsel($('[data-counsel]', body), sym);
  },
});

const FACTOR_NAMES = { trend: 'Trend', momentum: 'Momentum', strategies: 'Strategy poll', meanReversion: 'Mean reversion', volatility: 'Volatility regime' };
const sgn = (x, d = 0) => `${x > 0 ? '+' : x < 0 ? '−' : ''}${Math.abs(x).toFixed(d)}`;
const cls = (x) => (x > 0 ? 'up' : x < 0 ? 'down' : '');

/** The quant read: score, factors, strategy poll and a sized paper-trade plan for `sym`. */
export async function renderCounsel(box, sym) {
  let d, counsel;
  try { [d, { counsel }] = await Promise.all([bars(sym, '5Y'), import('../../counsel.js')]); } catch { box.innerHTML = '<p class="warn">Price history is unavailable right now, so there is no quant read.</p>'; return; }
  const eq = equity(S.acct, live.prices);
  const r = counsel(d.bars || [], { account: eq, riskPct: S.risk.riskPerTradePct, maxPositionPct: S.risk.maxPositionPct });
  if (!box.isConnected) return;
  if (!r) { box.innerHTML = `<p class="muted">Not enough price history for ${esc(sym)} to score it (needs 60 trading days).</p>`; return; }
  const p = r.plan;
  const rows = (r.poll?.rows || []).slice().sort((a, b) => (b.oosEdgePct ?? -1e9) - (a.oosEdgePct ?? -1e9));
  box.innerHTML = `<div class="counsel">
    <div class="counsel-head"><span class="counsel-score ${cls(r.score)}">${sgn(r.score)}</span><b>${esc(r.stance.label)}</b>
      <span class="muted" style="font-size:12px">${esc(sym)} · close ${esc(r.asOf.slice(0, 10))}${d.demo ? ' · DEMO data' : ''}</span></div>
    <div class="counsel-meter" role="img" aria-label="Score ${sgn(r.score)} on a scale from −100 to +100"><i style="left:calc(${(r.score + 100) / 2}% - 1px)"></i></div>
    ${Object.entries(r.factors).map(([k, f]) => `<div class="factor"><span>${FACTOR_NAMES[k]}</span><span class="mono ${cls(f.score)}">${sgn(f.score * 100)}</span><span class="why">${esc(f.text)}</span></div>`).join('')}
    ${r.composite ? `<div class="factor"><span>Compass Composite</span><span class="mono">${r.composite.score}/4</span><span class="why">Votes: ${esc(r.composite.text)}.</span></div>` : ''}
    ${p ? `<h4 style="margin:6px 0 0">Paper trade plan</h4>
      ${r.stance.size > 0 ? `<div class="kv"><div>Entry (last close)</div><div>${money(p.entry)}</div><div>Stop (2 × ATR)</div><div>${money(p.stop)} <span class="muted">(−${p.stopPct.toFixed(1)}%)</span></div>
        <div>Target (${p.rewardR}R)</div><div>${money(p.target)}</div><div>Size</div><div>${num(p.shares, 0)} shares · ${money(p.value, 0)}${p.capped ? ' (capped by max position)' : ''}</div>
        <div>Risk if stopped</div><div>${money(p.risk, 0)} (${p.riskPct}% of account)</div></div>
        <div class="row"><button class="primary" data-plan>Open order ticket with this plan</button></div>`
      : `<p class="muted" style="margin:4px 0">No long entry at this score: the model sizes to zero below +20. Stop and size if you trade it anyway: ${money(p.stop)} (2 × ATR), ${num(positionShares(p, eq), 0)} shares at ${S.risk.riskPerTradePct}% risk.</p>`}` : ''}
    ${r.warnings.length ? `<ul class="warn" style="margin:4px 0;padding-left:18px;font-size:12.5px">${r.warnings.map((w) => `<li>${esc(w)}</li>`).join('')}</ul>` : ''}
    ${rows.length ? `<details><summary>Strategy poll: ${r.poll.longCount} of ${r.poll.total} holding</summary>
      <table><tr><th style="text-align:left">Strategy</th><th>Now</th><th>vs buy &amp; hold</th><th>Newest 30%</th><th>Sharpe</th></tr>
      ${rows.map((x) => `<tr><td style="text-align:left">${esc(x.name)}</td><td>${x.long ? '<span class="up">In</span>' : '<span class="muted">Out</span>'}</td><td class="${cls(x.edgePct)}">${x.edgePct == null ? '—' : sgn(x.edgePct, 1) + '%'}</td><td class="${cls(x.oosEdgePct)}">${x.oosEdgePct == null ? '—' : sgn(x.oosEdgePct, 1) + '%'}</td><td>${x.sharpe == null ? '—' : x.sharpe.toFixed(2)}</td></tr>`).join('')}</table>
      <p class="muted" style="font-size:12px">Strategies that beat buy-and-hold on the newest 30% of the history get full weight in the poll; the rest get half.</p></details>` : ''}
  </div>`;
  const planBtn = $('[data-plan]', box);
  if (planBtn) planBtn.onclick = () => import('../nav.js').then((m) => m.openCode('TRADE', sym, { side: 'buy', qty: p.shares, stop: +p.stop.toFixed(2) }));
}

/** Shares at the full per-trade risk, ignoring the stance (shown when the model itself sizes to zero). */
function positionShares(p, account) {
  const per = p.entry - p.stop;
  if (!(per > 0)) return 0;
  return Math.min(Math.floor((account * S.risk.riskPerTradePct / 100) / per), Math.floor((account * S.risk.maxPositionPct / 100) / p.entry));
}
