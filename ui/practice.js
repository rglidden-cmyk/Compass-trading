// Records real learner actions and ticks Academy practice automatically.
import { COURSE, recordPractice } from '../training.js';
import { practiceEvents, practiceDone, newPracticeEvents } from '../practice.js';
import { award } from './academy.js';
import { S, save } from './state.js';

/** Feed one action into the practice reducer, then tick every week whose rule is now met. */
export function track(action) {
  S.practice ||= { events: newPracticeEvents() };
  S.practice.events = practiceEvents(S.practice.events, action);
  let ticked = false;
  COURSE.forEach((_, i) => {
    if (S.train.weeks[i]?.practiced || !practiceDone(i, S.practice.events)) return;
    award(recordPractice(S.train, i), `Week ${i + 1} practice done.`);
    ticked = true;
  });
  if (!ticked) save();
}

/** Count fills that carry a journal note. */
export function notedTrades() {
  const ids = new Set(S.acct.fills.map((f) => String(f.id)));
  return Object.entries(S.notes || {}).filter(([id, t]) => ids.has(String(id)) && String(t).trim()).length;
}
