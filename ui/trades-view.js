// The "Your trades" part of a report made from a trade log: the cost each trade could carry, the few that matter most,
// and the losing streak to expect. Figures come from trades.js; nothing here changes the verdict.
const whole = (x) => x.toLocaleString('en-US');
/** An amount in the file's own currency (which it may not name): cents when small, whole numbers when large. */
export const money = (x) => {
  const a = Math.abs(x), dp = a >= 1000 ? 0 : 2;
  return `${x < 0 && Number(a.toFixed(dp)) ? '−' : ''}${a.toLocaleString('en-US', { minimumFractionDigits: dp, maximumFractionDigits: dp })}`;
};
const short = (x) => { const a = Math.abs(x); return `${x < 0 ? '−' : x > 0 ? '+' : ''}${a >= 1e6 ? `${+(a / 1e6).toFixed(1)}M` : a >= 1e4 ? `${+(a / 1e3).toFixed(1)}k` : whole(+a.toFixed(2))}`; };
const pc = (x) => `${Math.round(x * 100)}%`;
const trades = (n) => `${whole(n)} ${n === 1 ? 'trade' : 'trades'}`;

function facts(t) {
  const out = [];
  if (t.toErase != null) {
    const kept = t.best.profit > 0 ? `leaves ${money(t.best.profit)} of the ${money(t.total)} profit` : `turns the ${money(t.total)} profit into a ${money(Math.abs(t.best.profit))} loss`;
    out.push(['The few that matter', `Taking away the best ${trades(t.best.count)} ${kept}. ${t.toErase === 1 ? 'One trade holds' : `The best ${whole(t.toErase)} hold`} all of it.`]);
  }
  if (t.needWinRate != null) out.push(['How often it wins', `${pc(t.winRate)} of trades made money. With an average win of ${money(t.avgWin)} and an average loss of ${money(t.avgLoss)}, it needs about ${pc(t.needWinRate)} to break even.`]);
  if (t.streak.actual) out.push(['Losing streaks', `The longest was ${trades(t.streak.actual)} in a row. In other orders of the same trades it was usually around ${whole(t.streak.median)}, and 1 in 20 ran to ${whole(t.streak.high)} or more. Be ready for that before you size a trade.`]);
  return out;
}
const lead = (t) => (t.total > 0
  ? `Each trade kept <b class="num">${money(t.perTrade)}</b> on average. That much extra cost per trade would erase the whole profit.`
  : `The average trade ${t.total < 0 ? `lost <b class="num">${money(Math.abs(t.perTrade))}</b>` : 'broke even'}, so there is no room for any extra cost.`);

/** How many trades ended where. Losses and wins sit either side of a zero line, so colour is not the only sign. */
function barsHtml(t) {
  const { step, from, counts, beyondLow, beyondHigh } = t.bars, W = 440, H = 126, base = 118, top = 16, w = W / counts.length, max = Math.max(...counts), zero = Math.round(-from / step);
  const range = (i) => { const a = from + i * step, b = a + step; return i === 0 && beyondLow ? `${short(b)} or worse` : i === counts.length - 1 && beyondHigh ? `${short(a)} or better` : `${short(a)} to ${short(b)}`; };
  const bars = counts.map((c, i) => {
    const h = c ? Math.max(2, (c / max) * (base - top)) : 0;
    return `<g data-tip="${range(i)}: ${trades(c)}"><rect class="tv-hit" x="${(i * w).toFixed(1)}" y="0" width="${w.toFixed(1)}" height="${base}"/>${c ? `<rect class="${i < zero ? 'tv-loss' : 'tv-win'}" x="${(i * w + 1).toFixed(1)}" y="${(base - h).toFixed(1)}" width="${Math.max(1, w - 2).toFixed(1)}" height="${h.toFixed(1)}" rx="1.5"/>` : ''}</g>`;
  }).join('');
  const zx = (zero * w).toFixed(1), end = from + counts.length * step;
  return `<figure class="tv-fig"><figcaption>How the trades ended</figcaption>
    <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${whole(t.n)} trades by result: from ${short(from)}${beyondLow ? ' or worse' : ''} to ${short(end)}${beyondHigh ? ' or better' : ''}. ${pc(t.winRate)} made money.">
      ${bars}<line class="tv-base" x1="0" x2="${W}" y1="${base}" y2="${base}"/><line class="tv-zero" x1="${zx}" x2="${zx}" y1="4" y2="${base + 5}"/></svg>
    <p class="tv-ends" aria-hidden="true"><span>${short(from)}${beyondLow ? ' or worse' : ''}</span><span>${short(end)}${beyondHigh ? ' or better' : ''}</span></p></figure>`;
}

/** What a cost the reader types would leave, in one sentence. */
export function spendRoom(cost, n, total) {
  if (!(cost >= 0)) return '';
  const left = total - cost * n;
  return left > 0 ? `Leaves ${money(left)} of ${money(total)} (${pc(left / total)}).` : `Erases the profit: a ${money(Math.abs(left))} loss over ${trades(n)}.`;
}

/** `fold` is an optional button: everything after the opening sentence then waits behind it. */
export function tradesHtml(t, fold = '') {
  return `<section class="trades" aria-label="Your trades"><h3>Your trades</h3>
    <p class="tv-lead">${lead(t)}</p>${fold}${fold ? '<div class="rep-part">' : ''}
    <div class="tv-grid"><div>
      ${t.costs ? `<table><thead><tr><th>Extra cost per trade</th><th class="n">Profit left</th><th class="n">Sharpe</th></tr></thead><tbody>${t.costs.map((c, i) => `<tr><td>${i ? money(c.perTrade) : 'None (as given)'}</td><td class="n">${money(c.profit)}</td><td class="n">${c.sharpe == null ? '—' : c.sharpe.toFixed(2)}</td></tr>`).join('')}</tbody></table>
      <div class="tv-try"><label for="tvCost">Your own cost per trade</label><input id="tvCost" type="number" min="0" step="any" inputmode="decimal" data-n="${t.n}" data-total="${t.total}" /><output for="tvCost" aria-live="polite">Commission and slippage, in and out.</output></div>` : ''}
    </div>${t.bars ? barsHtml(t) : ''}</div>
    <dl class="tv-facts">${facts(t).map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>
    <p class="muted small-note">Amounts are in your file's currency, after any costs it lists. This part does not change the score.</p>${fold ? '</div>' : ''}</section>`;
}
export function tradesMarkdown(t) {
  return ['## Your trades', `- ${lead(t).replace(/<[^>]+>/g, '')}`, ...facts(t).map(([k, v]) => `- ${k}: ${v}`)];
}
