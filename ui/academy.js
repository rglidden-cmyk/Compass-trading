import { CODES } from '../core.js';
import { SCENARIOS } from '../scenarios.js';
import { COURSE, gradeQuiz, levelFor, recordQuiz, recordPractice, weekDone, XP } from '../training.js';
import { practiceRule } from '../practice.js';
import { lesson, openCode } from './nav.js';
import { PANELS } from './panels/registry.js';
import { toast } from './shell.js';
import { S, save } from './state.js';
import { $, esc } from './util.js';

// ------------------------------------------------------------------ Training: academy weeks, drills, XP
export function levelHtml(t) {
  const lv = levelFor(t.xp);
  const done = COURSE.filter((_, i) => weekDone(t, i)).length;
  return `<div class="lvl"><div><span class="lvl-badge">Lv ${lv.n}</span> <b>${esc(lv.name)}</b> <span class="muted">· ${t.xp} XP${lv.next ? ` · ${lv.next - t.xp} to next level` : ' · top level'}</span></div>
    <div class="bar" title="Progress to next level"><i style="width:${Math.round(lv.pct * 100)}%"></i></div>
    <div class="muted" style="font-size:12px">${done} of ${COURSE.length} weeks complete</div></div>`;
}

export function award(gain, why) {
  if (!gain) return;
  const before = levelFor(S.train.xp - gain);
  const after = levelFor(S.train.xp);
  save();
  updateXpBadge();
  toast(after.n > before.n ? `+${gain} XP · Level up! You are now <b>${esc(after.name)}</b>.` : `+${gain} XP · ${esc(why)}`);
}

export function updateXpBadge() {
  let b = $('#xpBadge');
  if (!b) {
    b = document.createElement('span');
    b.id = 'xpBadge';
    b.className = 'badge xp click';
    b.title = 'Your training level. Click to open the academy.';
    b.onclick = () => openCode('LEARN');
    $('.badges')?.prepend(b);
  }
  const lv = levelFor(S.train.xp);
  b.textContent = `Lv ${lv.n} · ${S.train.xp} XP`;
}

export function doPractice(p) {
  if (p.strategy) { S.btStrategy = p.strategy; save(); }
  if (p.drill) return openCode('DRILL', S.symbol, { drill: p.drill });
  openCode(p.code);
  if (p.scenario) {
    // extras.js adds the scenario picker as soon as the Replay form appears.
    let tries = 0;
    const iv = setInterval(() => {
      const sel = document.querySelector('[data-scen]');
      if (sel || ++tries > 40) {
        clearInterval(iv);
        if (sel) { sel.value = p.scenario; sel.dispatchEvent(new Event('change')); }
      }
    }, 50);
  }
}

export function renderWeek(body, i) {
  const w = COURSE[i];
  const st = S.train.weeks[i] || {};
  const scen = w.practice.scenario && SCENARIOS.find((s) => s.id === w.practice.scenario);
  body.onclick = null;
  body.innerHTML = `<div class="week-view">
    <div class="row" style="justify-content:space-between"><button data-back>← All weeks</button>
      <span class="muted">Week ${i + 1} of ${COURSE.length}</span>
      <span class="row">${i > 0 ? '<button data-prev>Previous</button>' : ''}${i < COURSE.length - 1 ? '<button data-nextw>Next week</button>' : ''}</span></div>
    <h2 style="margin:10px 0 2px">${esc(w.title)}</h2><p class="muted" style="margin:0 0 10px">Goal: ${esc(w.goal)}</p>
    <div class="lesson-grid">
      <div class="stack">${w.sections.map(([h, txt]) => `<div class="card"><h3>${esc(h)}</h3><p style="margin:0">${esc(txt)}</p></div>`).join('')}</div>
      <div class="stack">
        <form class="card quiz" data-quiz><h3>Check yourself ${st.passed ? `<span class="up" style="font-size:12px">· passed (best ${st.best}/3)</span>` : ''}</h3>
          ${w.quiz.map((q, k) => `<fieldset data-q="${k}"><legend>${k + 1}. ${esc(q.q)}</legend>
            ${q.o.map((o, j) => `<label class="opt"><input type="radio" name="q${k}" value="${j}" /> ${esc(o)}</label>`).join('')}
            <div class="why hidden"></div></fieldset>`).join('')}
          <div class="row"><button class="primary">Check answers</button><span data-qmsg></span></div>
        </form>
        <div class="card"><h3>Practice in the console ${st.practiced ? '<span class="up" style="font-size:12px">· done</span>' : ''}</h3>
          <p style="margin:0 0 8px">${esc(w.practice.text)}</p>
          ${scen ? `<p class="muted" style="font-size:12px;margin:0 0 8px">Loads the "${esc(scen.name)}" scenario.</p>` : ''}
          <p class="muted" style="font-size:12px;margin:0 0 8px" data-prule>${esc(practiceRule(i))}</p>
          <div class="row"><button class="primary" data-go>Open ${esc(CODES[w.practice.code].name)}</button>
          ${st.practiced ? '' : `<button data-did title="Use this if you practised somewhere the app can't see">Mark done manually (+${XP.practice} XP)</button>`}</div></div>
      </div>
    </div></div>`;
  $('[data-back]', body).onclick = () => PANELS.LEARN(body, S.symbol, { full: true });
  const pv = $('[data-prev]', body); if (pv) pv.onclick = () => renderWeek(body, i - 1);
  const nx = $('[data-nextw]', body); if (nx) nx.onclick = () => renderWeek(body, i + 1);
  $('[data-go]', body).onclick = () => doPractice(w.practice);
  const did = $('[data-did]', body);
  if (did) did.onclick = () => { award(recordPractice(S.train, i), `Week ${i + 1} practice done.`); renderWeek(body, i); };
  const form = $('[data-quiz]', body);
  form.onsubmit = (e) => {
    e.preventDefault();
    const fd = new FormData(form);
    const answers = w.quiz.map((_, k) => fd.get('q' + k));
    if (answers.some((a) => a == null)) { $('[data-qmsg]', form).innerHTML = '<span class="warn">Answer all three first.</span>'; return; }
    const res = gradeQuiz(i, answers);
    w.quiz.forEach((q, k) => {
      const fs = form.querySelector(`[data-q="${k}"]`);
      const ok = Number(answers[k]) === q.a;
      fs.classList.toggle('right', ok); fs.classList.toggle('wrong', !ok);
      const why = fs.querySelector('.why');
      why.innerHTML = `<b class="${ok ? 'up' : 'down'}">${ok ? 'Right.' : `Not quite: the answer is "${esc(q.o[q.a])}".`}</b> ${esc(q.why)}`;
      why.classList.remove('hidden');
    });
    const gain = recordQuiz(S.train, i, res);
    save();
    $('[data-qmsg]', form).innerHTML = res.passed ? `<span class="up">${res.right}/3: passed.</span>` : `<span class="warn">${res.right}/3. Read the explanations and try again.</span>`;
    award(gain, `Week ${i + 1} quiz ${res.right}/3.`);
  };
}
