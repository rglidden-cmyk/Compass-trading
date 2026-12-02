import { track } from './telemetry.js';

// First-run tour: four steps with a spotlight ring, shown once. ?notour skips it (tests use this).
const TOUR = 'compass-tour-v1';
const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k) || 'null') ?? d; } catch { return d; } };
const store = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* blocked */ } };

const STEPS = [
  { sel: '#cmd', title: 'One box for everything', text: 'Type a ticker and a code like AAPL GP, plain English like "tesla news", or a question ending in "?". Press / to jump here any time.' },
  { sel: '.modes', title: 'Three ways to see the market', text: 'Simple is the friendly home. Chart gives you a big chart. Terminal is the six-panel pro view. Same data, your choice.' },
  { sel: '[data-evid]', title: 'Is your backtest real?', text: 'Already backtest in Python, QuantConnect or a spreadsheet? Drop in your daily returns and get an honest verdict: the holdout, a confidence interval, a Deflated Sharpe for every version you tried, and a Reality Check. Your file never leaves this browser.' },
  { sel: '.badge.paper', title: 'All paper money', text: 'You start with $100,000 of simulated cash. Replay the past, backtest strategies in Strategy Lab, and get a quant read on any stock from the trading counsel (ASK). Nothing here is real money or advice.' },
];

function tour(i = 0) {
  document.querySelector('.tour')?.remove();
  const step = STEPS[i];
  const target = step && document.querySelector(step.sel);
  if (step && !target) return tour(i + 1); // e.g. the evidence card only exists in Simple mode
  if (i === STEPS.length) track('tour_done');
  if (!step || !target) { store(TOUR, true); document.querySelector('.tour-ring')?.remove(); return; }
  const r = target.getBoundingClientRect();
  let ring = document.querySelector('.tour-ring');
  if (!ring) { ring = document.createElement('div'); ring.className = 'tour-ring'; document.body.appendChild(ring); }
  Object.assign(ring.style, { top: r.top - 4 + 'px', left: r.left - 4 + 'px', width: r.width + 8 + 'px', height: r.height + 8 + 'px' });
  const box = document.createElement('div');
  box.className = 'tour';
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-label', 'Quick tour');
  box.innerHTML = `<div class="muted" style="font-size:11px">${i + 1} of ${STEPS.length}</div><b>${step.title}</b><p>${step.text}</p>
    <div class="row"><button class="primary" data-tnext>${i === STEPS.length - 1 ? 'Start practicing' : 'Next'}</button><button class="link" data-tskip>Skip tour</button></div>`;
  document.body.appendChild(box);
  const left = Math.min(Math.max(8, r.left), window.innerWidth - 340);
  Object.assign(box.style, { top: r.bottom + 12 + 'px', left: left + 'px' });
  box.querySelector('[data-tnext]').onclick = () => tour(i + 1);
  box.querySelector('[data-tskip]').onclick = () => tour(99);
  box.querySelector('[data-tnext]').focus();
}

export function initTour() {
  if (!load(TOUR, false) && !/[?&]notour\b/.test(location.search)) setTimeout(() => tour(0), 700);
}
