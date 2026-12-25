// "Where it stands": what the published tests say so far, in a few plain sentences. It opens Overview (the champion) and
// each page on Strategies (that version). Where a test is also on Evidence, the sentence is the one answers.js writes for
// it, so the pages can't describe one test in two ways. Every sentence is chosen by the records themselves, so it changes
// with them and can't claim more than they show (test/ui-modules.test.js turns the records around and checks the words).
import { byId, statusOf, MIN_PAPER_DAYS, CHAMPION_ID } from './catalog.js';
import { answers } from './answers.js';

const p1 = (x) => `${(x * 100).toFixed(1)}%`, n2 = (x) => x.toFixed(2);
const TITLE = { verified: 'Verified on its live record.', promising: 'Promising, but not proven.', rejected: 'It has not held up.', unavailable: 'Its live record did not load.' };
const MISSING = 'The test records could not be loaded.';

/** { title, lead, points: [{ tone, label, head, text, href, link }] }; `points` holds only what the records can support. */
export function whereItStands(rec) {
  const st = statusOf(byId[CHAMPION_ID], { paper: rec.paper }), A = answers(rec), points = [], cc = rec.crosscheck, b = rec.backcast;
  const c = b?.results?.portfolio, m = b?.results?.['60/40'];
  if (A.backcast) {
    const years = `${b.span.slice(0, 4)} to ${b.span.slice(-10, -6)}`, calmer = c.maxDD < m.maxDD, d = b.leadVs6040, sure = d?.p < 0.05, ahead = sure && d.diff > 0;
    points.push({ tone: calmer ? 'pos' : 'neg', label: calmer ? 'Held up' : 'Did not', head: calmer ? 'Smaller falls' : 'No smaller falls', href: '/evidence.html#backcast', link: 'The backcast',
      text: `From ${years}, ${A.backcast.falls[0].toLowerCase()}${A.backcast.falls.slice(1)}` });
    points.push({ tone: ahead ? 'pos' : 'neg', label: ahead ? 'Held up' : 'Did not', head: ahead ? 'More return for its risk' : sure && d.diff < 0 ? 'Less return for its risk' : 'No clear edge for its risk', href: '/evidence.html#backcast', link: 'The numbers',
      text: `${A.backcast.risk} Sharpe ratio ${n2(c.sharpe)}, 60/40 ${n2(m.sharpe)}. It earned ${p1(c.cagr)} a year; 60/40 earned ${p1(m.cagr)}.` });
  }
  if (A.paper) {
    const judged = (st.days || 0) >= MIN_PAPER_DAYS;
    points.push({ tone: judged ? st.tone : 'info', label: judged ? 'Judged' : 'Still open', head: 'The live paper record', href: '/evidence.html#paper', link: 'The record',
      text: judged ? A.paper.text : `${A.paper.text} Nobody can tune a strategy to days that have not happened yet.` });
  }
  const all = Object.values(cc?.results || {}), over = all.filter((r) => r.verdict === 'Likely overfit').length;
  const lead = A.crosscheck ? `On ${cc.funds} funds it had never seen: ${A.crosscheck.text}${over ? ` Compass's own checker called ${over === all.length ? `all ${over}` : `${over} of ${all.length}`} "Likely overfit".` : ''}` : '';
  const any = points.length || lead;
  return { title: any ? TITLE[st.key] || 'Not proven yet.' : MISSING, lead: any ? lead : 'Reload the page to try again.', points };
}

/** The top of one version's page on Strategies: { title, lines }. */
export function versionStands(s, rec) {
  if (s.role === 'benchmark') return { title: 'A yardstick, not a strategy.', lines: ['It holds fixed shares, and the versions are compared with it. It is not being tested itself.'] };
  const st = statusOf(s, { paper: rec.paper });
  if (s.id === CHAMPION_ID) {
    const w = whereItStands(rec);
    return { title: w.title, lines: [w.lead, answers(rec).paper?.text || st.why].filter(Boolean) };
  }
  const cc = rec.crosscheck, m = cc?.results?.[s.id];
  const other = !cc ? 'The check on other funds could not be loaded.'
    : m ? `On ${cc.funds} funds it had never seen, Compass's own checker called this version "${m.verdict}". Its Sharpe ratio there was ${n2(m.sharpe)}; equal weight's was ${n2(cc.equalWeight.sharpe)}.`
      : 'It has not been through the check on other funds.';
  const live = st.key === 'insufficient' && st.days < MIN_PAPER_DAYS ? `Too early to say from its live record: ${st.days} of the ${MIN_PAPER_DAYS} trading days needed for a first verdict are booked.` : st.why;
  return { title: TITLE[st.key] || 'Not proven yet.', lines: [other, live] };
}
