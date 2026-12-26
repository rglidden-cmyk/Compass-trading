// What each published test found: a question, one plain line, the figures behind it and a word for the result. Evidence and
// Overview both read it, so they can't describe one test in two ways. Everything is chosen by the records themselves
// (test/ui-modules.test.js turns the records around and checks that the words turn too).
import { bookedDays } from '../paper-book.js';
import { byId, statusOf, MIN_PAPER_DAYS } from './catalog.js';

const p0 = (x) => `${(x * 100).toFixed(0)}%`, n2 = (x) => (Number.isFinite(x) ? x.toFixed(2) : 'not known');

/** The tests in reading order: [id, name, question]. evidence.html has the same words, so they are there before the script. */
export const TESTS = [
  ['holdout', 'Holdout', 'Did it work on dates it had never seen?'],
  ['backcast', 'Backcast', 'Would it have coped with 2000 and 2008?'],
  ['crosscheck', 'Cross-market', 'Does it work on other funds?'],
  ['zoo', 'Strategy zoo', 'Do textbook rules do any better?'],
  ['shortcuts', 'Shortcuts', 'Does the backtest flatter itself?'],
  ['paper', 'Paper record', 'Is it working now, day by day?'],
];

/** { id: { text, figures, word, tone, date } }, with only the tests whose records loaded. */
export function answers(rec) {
  const { portfolio: h, backcast: b, crosscheck: c, zoo: z, shortcuts: s, paper: p } = rec, out = {};
  const put = (id, date, word, tone, figures, text) => { out[id] = { text, figures, word, tone, date }; };
  if (h?.holdout) {
    const others = Object.entries(h.holdout).filter(([k, m]) => k !== 'portfolio' && Number.isFinite(m?.sharpe)).map(([, m]) => m.sharpe);
    const me = h.holdout.portfolio.sharpe, next = Math.max(...others), won = me > next;
    put('holdout', h.date, won ? 'Ahead, but short' : 'Not ahead', won ? 'info' : '', `Sharpe ${n2(me)}, ${won ? 'next best' : 'the best'} ${n2(next)}`,
      won ? `Ahead, over about two years: its Sharpe of ${n2(me)} beat the next best, ${n2(next)}.` : `It did not lead. Its Sharpe was ${n2(me)}; the best was ${n2(next)}.`);
  }
  if (b?.results) {
    const me = b.results.portfolio, o = b.results['60/40'], d = b.leadVs6040, luck = !(d?.p < 0.05), ahead = !luck && d.diff > 0, less = me.maxDD < o.maxDD;
    const falls = `${less ? 'It fell less' : 'It did not fall less'}: ${p0(me.maxDD)} at worst, against ${p0(o.maxDD)} for 60/40.`;
    const risk = luck ? 'Return for risk was about the same.' : `Return for risk was ${ahead ? 'better' : 'worse'} by more than luck.`;
    put('backcast', b.date, less ? (ahead ? 'Smaller falls' : 'Smaller falls only') : 'No smaller falls', less ? 'info' : 'neg', `Worst fall ${p0(me.maxDD)}, 60/40 ${p0(o.maxDD)}`,
      `${falls} ${risk}`);
    Object.assign(out.backcast, { falls, risk });
  }
  if (c?.results) {
    const v = Object.values(c.results), ok = v.filter((m) => /^(verified|promising)$/i.test(m.verdict)).length;
    put('crosscheck', c.date, ok ? 'Some pass' : 'Not proven', ok ? 'info' : 'neg', `${ok} of ${v.length} versions pass`,
      `${ok} of ${v.length} versions pass${ok === 1 ? 'es' : ''} once every try is counted. Sharpe: champion ${n2(c.results.champion?.sharpe)}, equal weight ${n2(c.equalWeight?.sharpe)}.`);
  }
  if (z?.rows?.length) {
    const top = z.rows.reduce((m, x) => (x.sharpe > m.sharpe ? x : m));
    put('zoo', z.date, z.passed ? 'Some pass' : 'None pass', z.passed ? 'info' : 'neg', `${z.passed} of ${z.tries} rules pass`,
      `${z.passed} of ${z.tries} pass once every try is counted. The best one's Sharpe falls from ${n2(top.sharpe)} to ${n2(top.cut)}.`);
  }
  const by = Object.fromEntries((s?.variants || []).map((v) => [v.id, v])), a = by['as-tested'], r = by.realistic;
  if (a && r) {
    const d = a.sharpe.mean - r.sharpe.mean, small = Math.abs(d) < 0.05;
    put('shortcuts', s.date, small ? 'Small effect' : 'Large effect', small ? 'pos' : 'warn', `Sharpe ${n2(a.sharpe.mean)}, ${n2(r.sharpe.mean)} with realistic trading`,
      `${small ? 'Barely' : d > 0 ? 'Yes' : 'No'}. Trading realistically moves the Sharpe from ${n2(a.sharpe.mean)} to ${n2(r.sharpe.mean)}.`);
  }
  if (p?.entries) {
    const days = bookedDays(p.entries), early = days < MIN_PAPER_DAYS, st = early ? null : statusOf(byId.champion, { paper: p });
    put('paper', p.entries.at(-1)?.date, early ? 'Too early' : st.label, early ? 'info' : st.tone, `${days} trading day${days === 1 ? '' : 's'} booked`,
      early ? `Too early to say: ${days} of the ${MIN_PAPER_DAYS} trading days needed for a first verdict are booked.` : `${days} trading days are booked. The checker's verdict on them: ${st.label}.`);
  }
  return out;
}
