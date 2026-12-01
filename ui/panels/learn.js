// The Academy panel (LEARN). Loaded on first use.
import { COURSE, levelFor, weekDone, nextWeek, XP } from '../../training.js';
import { levelHtml, renderWeek } from '../academy.js';
import { openCode } from '../nav.js';
import { PANELS } from './registry.js';
import { S } from '../state.js';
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
});
