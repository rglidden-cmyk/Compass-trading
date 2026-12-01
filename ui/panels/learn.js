import { CODES } from '../../core.js';
import { COURSE, levelFor, weekDone, nextWeek, XP } from '../../training.js';
import { levelHtml, renderWeek } from '../academy.js';
import { news, ask } from '../data.js';
import { lesson, openCode, run } from '../nav.js';
import { PANELS } from './registry.js';
import { S, live, save } from '../state.js';
import { $, esc } from '../util.js';

Object.assign(PANELS, {
  async LEARN(body, sym, opt = {}) {
    const t = S.train;
    const lv = levelFor(t.xp);
    const nxt = nextWeek(t);
    if (!opt.full) {
      body.innerHTML = `${levelHtml(t)}
        <p style="margin:8px 0">${nxt == null ? 'You finished all 12 weeks. Keep sharp with drills.' : `Next: <b>Week ${nxt + 1}: ${esc(COURSE[nxt].title)}</b>`}</p>
        <div class="row"><button class="primary" data-open-academy>Open the academy</button><button data-open-drills>Skill drills</button></div>`;
      $('[data-open-academy]', body).onclick = () => openCode('LEARN', S.symbol, nxt == null ? {} : { week: nxt });
      $('[data-open-drills]', body).onclick = () => openCode('DRILL');
      return;
    }
    if (opt.week != null && COURSE[opt.week]) return renderWeek(body, opt.week);
    body.innerHTML = `${levelHtml(t)}
      <p class="muted" style="margin:10px 0">Each week: a short lesson, a 3-question quiz (pass with 2 of 3), and a practice task in the console. Quiz pass +${XP.quizPass} XP, perfect quiz +${XP.quizPerfect}, practice +${XP.practice}.</p>
      <div class="course">${COURSE.map((w, i) => {
        const st = t.weeks[i] || {};
        const done = weekDone(t, i);
        return `<div class="week card ${done ? 'done' : ''} ${i === nxt ? 'next' : ''}" data-week="${i}">
          <div class="muted" style="font-size:12px">Week ${i + 1}${i === nxt ? ' · up next' : ''}</div>
          <b>${esc(w.title)}</b>
          <div class="muted" style="font-size:12px;margin-top:4px">${esc(w.goal)}</div>
          <div style="margin-top:6px;font-size:12px">${st.passed ? `<span class="up">Quiz ${st.best}/3</span>` : '<span class="muted">Quiz not passed</span>'} · ${st.practiced ? '<span class="up">Practice done</span>' : '<span class="muted">Practice to do</span>'}</div>
        </div>`;
      }).join('')}</div>`;
    body.onclick = (e) => { const w = e.target.closest('[data-week]'); if (w) renderWeek(body, Number(w.dataset.week)); };
  },

  async HELP(body) {
    body.innerHTML = `<p>Type <span class="mono">TICKER CODE</span> (for example <span class="mono">AAPL GP</span>), plain English (<span class="mono">tesla news</span>), a trade (<span class="mono">buy 5 msft</span>) or a question ending in <span class="mono">?</span>.</p>
      <table><tr><th>Code</th><th style="text-align:left">What it opens</th><th style="text-align:left">Also try typing</th></tr>
      ${Object.entries(CODES).map(([c, d]) => `<tr class="click" data-run="${c}"><td class="mono" style="color:var(--accent)">${c}</td><td style="text-align:left">${esc(d.name)}</td><td style="text-align:left" class="muted">${esc(d.aliases.slice(0, 2).join(', '))}</td></tr>`).join('')}</table>
      <p class="muted" style="font-size:12px">Keys: <kbd>/</kbd> command line · <kbd>?</kbd> lesson for the focused panel · <kbd>Alt</kbd>+<kbd>1/2/3</kbd> switch modes · hover dotted words for Explain.</p>`;
    body.onclick = (e) => { const t = e.target.closest('[data-run]'); if (t) run(t.dataset.run); };
  },

  async ASK(body, sym, opt = {}) {
    const remaining = Math.max(0, (live.status.askDailyLimit || 10) - (S.ask.date === new Date().toISOString().slice(0, 10) ? S.ask.n : 0));
    body.innerHTML = `<form class="row" data-ask><input name="q" placeholder="Ask about ${esc(sym)} or any market idea…" style="flex:1" value="${esc(opt.text || '')}" /><button class="primary">Ask</button></form>
      <p class="muted" style="font-size:12px">${live.status.ask ? `${remaining} questions left today.` : 'ASK is not switched on for this site yet.'} ASK teaches and cites data; it never tells you what to buy.</p>
      <div data-out class="stack"></div>`;
    const out = $('[data-out]', body);
    const go = async (q) => {
      if (!q) return;
      out.innerHTML = '<p class="muted">Thinking…</p>';
      const d = await ask(q, sym);
      if (d.error) { out.innerHTML = `<p class="warn">${esc(d.error)}</p>`; return; }
      if (/why|move/i.test(q)) { S.missions.why = true; save(); }
      const src = d.grounded?.news?.length ? `<p class="muted" style="font-size:12px">Sources used: latest ${esc(sym)} quote${d.grounded.demo ? ' (DEMO)' : ''} and ${d.grounded.news.length} recent headlines. Open <span class="mono">${esc(sym)} N</span> to read them.</p>` : '';
      out.innerHTML = `<div class="answer">${esc(d.answer)}</div>${src}`;
    };
    $('[data-ask]', body).onsubmit = (e) => { e.preventDefault(); go(e.target.q.value.trim()); };
    if (opt.text && opt.auto) go(opt.text);
  },
});
