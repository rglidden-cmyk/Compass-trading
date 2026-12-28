// Two robustness sections shared by Screening reports and Backtest results: what is left without the best days
// (concentration in verify.js) and how deep the worst fall could have been (drawdownRange in stats.js). HTML only.
const pct = (x, d = 1) => (Number.isFinite(x) ? `${(x * 100).toFixed(d)}%` : '—');
const num = (x, d = 2) => (Number.isFinite(x) ? x.toFixed(d) : '—');

/** day, week or month: what one result in the record covers. */
export const unitOf = (frequency) => ({ weekly: 'week', monthly: 'month' })[frequency] ?? 'day';

/** What is left without the best days, weeks or months (`frequency`). `tail` ends the note (Screening adds that the score does not change). */
export function concentrationHtml(c, tail = '', frequency = 'daily') {
  const unit = unitOf(frequency), days = (n) => `${n.toLocaleString('en-US')} ${n === 1 ? unit : `${unit}s`}`, sign = (x) => `${x > 0 ? '+' : ''}${(x * 100).toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`;
  const note = c.toErase == null ? 'There is no overall gain here to take apart.'
    : `Losing its best ${days(c.toErase)} of ${c.active.toLocaleString('en-US')} would erase the whole gain. ${c.even == null ? '' : `Evenly spread returns with the same average and volatility would take about ${c.even.toLocaleString('en-US')}. `}${c.concentrated ? '<strong>The profit leans on a few big wins:</strong> check what happened on those dates, and whether you would really have been in the trade.' : 'The profit is not unusually dependent on a few big wins.'}`;
  return `<div class="costs conc"><h3>Without its best ${unit}s</h3><table><thead><tr><th>Best ${unit}s removed</th><th class="n">Total return</th><th class="n">Sharpe</th></tr></thead>
    <tbody>${c.rows.map((x) => `<tr><td>${x.drop ? `Best ${x.drop}` : 'None (as given)'}</td><td class="n">${sign(x.totalReturn)}</td><td class="n">${num(x.sharpe)}</td></tr>`).join('')}</tbody></table>
    <p class="muted small-note">${note} Every record looks worse without its best ${unit}s${tail}.</p></div>`;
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
/**
 * How many versions could have been tried before luck explains the result (triesRoom in stats.js): one scale from a single
 * try upwards, split where luck becomes a real possibility and where luck alone would do as well. `tried` places the
 * reader's own count on it; `of` says which returns were used.
 */
export function triesHtml(t, { tried = null, of = 'these returns' } = {}) {
  const f = (n) => Math.round(n).toLocaleString('en-US'), v = (n) => `${f(n)} version${n === 1 ? '' : 's'}`;
  const top = Math.min(t.cap, Math.max(1000, 10 ** Math.ceil(Math.log10(Math.max(t.coinFlip, tried || 1) * 1.5))));
  const at = (n) => Math.min(100, Math.max(0, (Math.log10(Math.max(1, n)) / Math.log10(top)) * 100)), css = (n) => `${at(n).toFixed(1)}%`;
  const a = t.convincing ? at(t.convincing + 1) : 0, b = at(t.coinFlip + 1), ticks = []; for (let n = 1; n <= top; n *= 10) ticks.push(n);
  const endless = t.coinFlip >= t.cap;
  const lead = t.convincing >= t.cap ? `Unlikely to be luck even after ${f(t.cap)} tries.` : t.convincing > 1 ? `Unlikely to be luck for up to <b>${v(t.convincing)}</b> tried.` : t.convincing ? 'Unlikely to be luck only if this was the <b>one version</b> you tried.' : 'It could be luck even as the only version ever tried.';
  const luck = endless ? '' : ` From <b>${v(t.coinFlip + 1)}</b>, luck alone would do as well.`;
  const zone = tried == null ? '' : tried <= t.convincing ? 'luck is unlikely' : tried <= t.coinFlip ? 'it could be luck' : 'luck does as well';
  const mine = tried == null ? '' : `You entered ${f(tried)}: ${zone}. `;
  return `<div class="costs tries"><h3>How many tries this can survive</h3><div class="tries-box">
    <p class="tries-lead">${lead}${luck}</p>
    <div class="tries-track" role="img" aria-label="Scale from 1 to ${f(top)} versions tried. ${`${lead}${luck}`.replace(/<[^>]+>/g, '')}${mine ? ` ${mine.trim()}` : ''}"><i class="z-ok" style="width:${a.toFixed(1)}%"></i><i class="z-mid" style="left:${a.toFixed(1)}%;width:${(b - a).toFixed(1)}%"></i><i class="z-luck" style="left:${b.toFixed(1)}%"></i>${tried == null ? '' : `<b style="left:${css(tried)}"></b>`}</div>
    <div class="tries-ticks" aria-hidden="true">${ticks.map((n) => `<span style="left:${css(n)}">${n >= 1e6 ? '1m' : n >= 1000 ? `${n / 1000}k` : n}</span>`).join('')}</div>
    <ul class="tries-key">${a > 0 ? '<li><i class="z-ok"></i>Unlikely to be luck</li>' : ''}${b > a ? '<li><i class="z-mid"></i>Could be luck</li>' : ''}${endless ? '' : '<li><i class="z-luck"></i>Luck does as well</li>'}${tried == null ? '' : '<li><b></b>What you entered</li>'}</ul></div>
    <p class="muted small-note">${mine}Count every setting, rule and market you tested, including the ones you dropped. Versions that are nearly the same count for less. This is about luck only, not about beating a benchmark. Worked out from ${of}.</p></div>`;
}
