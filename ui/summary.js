// A report in words, to take away: a few lines to paste into a message, or the whole report as Markdown.
import { num, pct, luckPct, longDay, plainDays } from './fmt.js';
import { unitOf } from './robust.js';
import { tradesMarkdown } from './trades-view.js';

const versions = (n) => `${n.toLocaleString('en-US')} version${n === 1 ? '' : 's'}`;

/**
 * The answer in a few lines. It says what the verdict rests on (the period and the number of versions), so it can't be
 * read as more than it is, and is marked when the returns are a simulated sample.
 */
export function shareText(rep, { simulated = false, url = '' } = {}) {
  const m = rep.meta, mark = /\s*\(simulated\)$/i, name = m.name.replace(mark, ''), made = simulated || mark.test(m.name), data = rep.verdict.key === 'data';
  return [`${name}${made ? ' (simulated example)' : ''}: ${rep.verdict.label}${data ? '' : `, skill score ${rep.score.score} of 100`}`, plainDays(rep.reasons[0] || rep.verdict.blurb),
    `${longDay(m.from)} to ${longDay(m.to)}, judged ${m.trials > 1 ? `as the best of ${versions(m.trials)}` : 'as the only version tried'}.`,
    `Checked with Compass${url ? `: ${url}` : ''}`].join('\n');
}

/** A cost per side in words, as the report and the saved summary both give it: small ones keep a decimal, so 0.4 is never "0". */
export const bpsText = (x) => (x >= 1000 ? 'over 1,000 bps' : `${x >= 10 ? Math.round(x) : x < 0.1 ? 'under 0.1' : x.toFixed(1)} bps`);

/** The whole report as Markdown, marked when the returns are a simulated sample, whatever name it was given. */
export function markdown(rep, { simulated = false } = {}) {
  const s = rep.stats, m = rep.meta, sound = rep.verdict.key !== 'data', mark = simulated && !/\(simulated\)$/i.test(m.name) ? ' (simulated)' : ''; // faulty returns: no odds, costs or replays
  return [`# Compass Verify: ${m.name}${mark}`, '', `**${rep.verdict.label}**${rep.verdict.key === 'data' ? '' : `, skill score **${rep.score.score}/100**`} (report \`${rep.id}\`, ${rep.engine})`, '', rep.verdict.blurb, '',
    `${longDay(m.from)} to ${longDay(m.to)}, ${m.returns.toLocaleString('en-US')} ${m.frequency} returns, ${versions(m.trials)} tried. ${m.holdoutDeclared ? `Tuning stopped on ${longDay(m.holdoutStart)}` : `No date given for when tuning stopped, so everything from ${longDay(m.holdoutStart)} was treated as unseen`}.`, '',
    '## Why', ...rep.reasons.map((x) => `- ${plainDays(x)}`), '', ...(rep.flags.length ? ['## Warnings', ...rep.flags.map((f) => `- ${f.level === 'critical' ? 'Problem' : 'Check'}: ${plainDays(f.text)}`), ''] : []),
    '## Key numbers', `- Sharpe (return for the risk taken), before and after tuning stopped: ${num(s.inSampleSharpe)}, ${num(s.oosSharpe)}`, ...(sound ? [`- ${m.benchmark ? 'Lead over the benchmark' : 'Return'} a year after tuning stopped: ${pct(s.excessAnnual)}${Number.isFinite(s.excessCI?.lo) ? ` (95% range: ${pct(s.excessCI.lo)} to ${pct(s.excessCI.hi)})` : ''}`, `- Luck check (Deflated Sharpe): ${luckPct(s.dsr)}, needs 95%`] : []), ...(s.pbo == null || !sound ? [] : [`- Chance the best version was overfitted (PBO): ${pct(s.pbo, 0)}`]), `- Worst fall from a high: ${pct(s.fullMaxDrawdown)}${s.benchMaxDrawdown == null ? '' : `, benchmark ${pct(s.benchMaxDrawdown)}`}`,
    ...(s.costRoom?.bps && sound ? [`- Cost per side that would erase the return: ${bpsText(s.costRoom.bps)}`] : []),
    ...(s.concentration?.toErase != null && sound ? [`- Without its best ${s.concentration.toErase} ${unitOf(m.frequency)}s of ${s.concentration.active}, the whole gain is gone${s.concentration.even == null ? '' : ` (evenly spread returns: about ${s.concentration.even})`}`] : []),
    ...(s.drawdowns && sound ? [`- Worst drawdown in ${s.drawdowns.replays} replays: middle ${pct(s.drawdowns.median)}, 9 in 10 between ${pct(s.drawdowns.low)} and ${pct(s.drawdowns.high)}`] : []), '',
    ...(s.trades ? [...tradesMarkdown(s.trades), ''] : []),
    '## What to do next', ...(rep.steps.length ? rep.steps.filter((x) => x.id !== 'ignore').map((x, i) => `${i + 1}. ${plainDays(x.text)}`) : ['Keep tracking it forward.']), '', `_${rep.disclaimer}_`, ''].join('\n');
}

/** Every reason a strategy failed the screen, in full. For a file that could not be read, what was wrong with it. */
export const failedText = ({ report, screen }) => (report.ok === false && report.errors?.length ? [`Could not be verified: ${report.errors.join(' ')}`] : screen.failed).join('; ');

/**
 * The screening table as a CSV a spreadsheet opens correctly: plain numbers (no thousands commas, which would push every later
 * column along), empty cells where there is no figure, and a mark that says the text is UTF-8. A name that starts like a
 * formula ("=1+2", "-2x gold") gets a leading apostrophe, so the spreadsheet shows it instead of working it out.
 */
export function batchCsv(rows, said = ({ report, screen }) => ({ verdict: report.verdict.label, score: report.ok === false ? '' : report.score.score, failed: failedText({ report, screen }) })) {
  const text = (x) => { const s = String(x ?? ''); return `"${(/^[=+\-@\t\r]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`; };
  const n = (x, d) => (typeof x === 'number' && Number.isFinite(x) ? x.toFixed(d) : '');
  const head = 'strategy,account_size,total_return,sharpe,sortino,max_drawdown,profit_factor,trades,luck_adjusted_sharpe,verdict,score,oos_sharpe,deflated_sharpe,challenge_pass,pass,failed_rules,report_id';
  return '\uFEFF' + [head, ...rows.map((row) => {
    const { id, report, screen } = row, v = said(row), s = report.stats || {}, ft = report.fromTrades;
    return [text(id), ft?.accountSize ?? '', n(s.totalReturn, 4), n(s.reportedSharpe, 3), n(s.sortino, 3), n(s.fullMaxDrawdown, 3), n(s.profitFactor, 3), ft?.trades ?? '',
      n(s.haircut?.sharpe, 3), v.verdict, v.score, n(s.oosSharpe, 3), n(s.dsr, 3), n(s.challenge?.pass, 3), screen.pass, text(v.failed), report.id || ''].join(',');
  })].join('\n');
}
