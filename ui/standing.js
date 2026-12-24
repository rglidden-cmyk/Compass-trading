// "Where it stands", the first thing on Overview: what the published tests say about the champion so far, in a few plain
// sentences. Every sentence is chosen by the records themselves, so it changes with them and can't claim more than they
// show (test/ui-modules.test.js turns the records around and checks that the words turn too).
import { byId, statusOf, MIN_PAPER_DAYS } from './catalog.js';

const p0 = (x) => `${(x * 100).toFixed(0)}%`, p1 = (x) => `${(x * 100).toFixed(1)}%`, n2 = (x) => x.toFixed(2);
const TITLE = { verified: 'Verified on its live record.', promising: 'Promising, but not proven.', rejected: 'It has not held up.', unavailable: 'Its live record did not load.' };

/** { title, lead, points: [{ tone, label, head, text, href, link }] }; `points` holds only what the records can support. */
export function whereItStands(rec) {
  const st = statusOf(byId.champion, { paper: rec.paper }), points = [], cc = rec.crosscheck, b = rec.backcast;
  const c = b?.results?.portfolio, m = b?.results?.['60/40'];
  if (c && m) {
    const years = `${b.span.slice(0, 4)} to ${b.span.slice(-10, -6)}`, calmer = c.maxDD < m.maxDD, d = b.leadVs6040, ahead = !!d && d.diff > 0 && d.p < 0.05;
    points.push({ tone: calmer ? 'pos' : 'neg', label: calmer ? 'Held up' : 'Did not', head: calmer ? 'Smaller falls' : 'No smaller falls', href: '/evidence.html#backcast', link: 'The backcast',
      text: `From ${years}, its deepest fall was ${p0(c.maxDD)}. A plain 60/40 mix of stocks and bonds fell ${p0(m.maxDD)}.` });
    points.push({ tone: ahead ? 'pos' : 'neg', label: ahead ? 'Held up' : 'Did not', head: ahead ? 'More return for its risk' : 'No clear edge for its risk', href: '/evidence.html#backcast', link: 'The numbers',
      text: `Over the same years its Sharpe ratio was ${n2(c.sharpe)}, against ${n2(m.sharpe)} for 60/40, ${ahead ? 'more than luck explains' : 'a gap luck could explain'}. It earned ${p1(c.cagr)} a year; 60/40 earned ${p1(m.cagr)}.` });
  }
  if (rec.paper) {
    const n = st.days || 0;
    points.push({ tone: n >= MIN_PAPER_DAYS ? st.tone : 'info', label: n >= MIN_PAPER_DAYS ? 'Judged' : 'Still open', head: 'The live paper record', href: '/evidence.html#paper', link: 'The record',
      text: n >= MIN_PAPER_DAYS ? `${n} trading days booked since ${rec.paper.started}. The checker's verdict on them: ${st.label}.` : `${n} of the ${MIN_PAPER_DAYS} trading days needed for a first verdict are booked. Nobody can tune a strategy to days that have not happened yet.` });
  }
  const all = Object.values(cc?.results || {}), over = all.filter((r) => r.verdict === 'Likely overfit').length;
  const lead = !all.length ? '' : over === all.length ? `On ${cc.funds} funds it had never seen, Compass's own checker called all ${all.length} versions "Likely overfit".`
    : over ? `On ${cc.funds} funds it had never seen, Compass's own checker called ${over} of ${all.length} versions "Likely overfit".` : `On ${cc.funds} funds it had never seen, none of ${all.length} versions was called "Likely overfit".`;
  return { title: points.length || all.length ? TITLE[st.key] || 'Not proven yet.' : 'The test records could not be loaded.', lead: points.length || all.length ? lead : 'Reload the page to try again.', points };
}
