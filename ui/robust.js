// Two robustness sections shared by Screening reports and Backtest results: what is left without the best days
// (concentration in verify.js) and how deep the worst fall could have been (drawdownRange in stats.js). HTML only.
const pct = (x, d = 1) => (Number.isFinite(x) ? `${(x * 100).toFixed(d)}%` : '—');
const num = (x, d = 2) => (Number.isFinite(x) ? x.toFixed(d) : '—');

/** What is left without the best days. `tail` ends the note (Screening adds that the score does not change). */
export function concentrationHtml(c, tail = 'Every record looks worse without its best days.') {
  const days = (n) => `${n.toLocaleString('en-US')} ${n === 1 ? 'period' : 'periods'}`, sign = (x) => `${x > 0 ? '+' : ''}${pct(x)}`;
  const note = c.toErase == null ? 'There is no overall gain here to take apart.'
    : `Losing its best ${days(c.toErase)} of ${c.active.toLocaleString('en-US')} would erase the whole gain. Evenly spread returns with the same average and volatility would take about ${c.even.toLocaleString('en-US')}. ${c.concentrated ? '<strong>The profit leans on a few big wins:</strong> check what happened on those dates, and whether you would really have been in the trade.' : 'The profit is not unusually dependent on a few big wins.'}`;
  return `<div class="costs conc"><h3>Without its best days</h3><table><thead><tr><th>Best periods removed</th><th class="n">Total return</th><th class="n">Sharpe</th></tr></thead>
    <tbody>${c.rows.map((x) => `<tr><td>${x.drop ? `Best ${x.drop}` : 'None (as given)'}</td><td class="n">${sign(x.totalReturn)}</td><td class="n">${num(x.sharpe)}</td></tr>`).join('')}</tbody></table>
    <p class="muted small-note">${note} ${tail}</p></div>`;
}
/** The reported worst fall against the range the same returns could have produced in another order. */
export function drawdownHtml(d) {
  const top = Math.max(d.high, d.actual) * 1.12, at = (x) => `${((x / top) * 100).toFixed(1)}%`, p = (x) => pct(x);
  const share = Math.round(d.deeper * 100);
  const note = d.deeper > 0.5 ? `${share}% of the replays fell further than the record did: it had a kinder order than most. Plan for the deeper figure.`
    : `${share < 1 ? 'Under 1' : share}% of the replays fell further than the record did.`;
  return `<div class="costs ddr"><h3>How deep the worst fall could have been</h3>
    <div class="ddr-box"><div class="ddr-track" role="img" aria-label="Worst fall as reported ${p(d.actual)}. In replays, usually between ${p(d.low)} and ${p(d.high)}, with a middle value of ${p(d.median)}.">
      <i class="ddr-band" style="left:${at(d.low)};width:${(((d.high - d.low) / top) * 100).toFixed(1)}%"></i><i class="ddr-mid" style="left:${at(d.median)}"></i><i class="ddr-now" style="left:${at(d.actual)}"></i></div>
    <dl><div><dt><i class="k-now"></i>As reported</dt><dd>${p(d.actual)}</dd></div><div><dt><i class="k-mid"></i>Middle replay</dt><dd>${p(d.median)}</dd></div><div><dt><i class="k-band"></i>9 in 10 replays</dt><dd>${p(d.low)} to ${p(d.high)}</dd></div></dl></div>
    <p class="muted small-note">${note} ${d.replays} replays of these returns in a different order, keeping streaks together. A shock that is not in the record cannot show up here.</p></div>`;
}
