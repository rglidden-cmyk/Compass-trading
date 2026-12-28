// "What it checks", as something to try: four made-up records, each with one slider. The numbers are not typed in: they
// come from the same functions that judge a visitor's file (stats.js, verify.js). Everything here is simulated and says so.
// demo() is pure, so the tests can check what the page claims; mountChecks() draws it.
import { deflatedSharpe, rng } from '../stats.js';
import { costRoom, dataFlags } from '../verify.js';
import { longestLosing } from '../trades.js';
import { businessDays } from './verify-samples.js';

const DAYS = 756, YEAR = 252, ORDERS = 200, TRADED = 100; // three years; orders tried; times a year the account is traded
export const TRIES = [1, 2, 5, 10, 20, 40, 80, 150, 300, 600, 1000];
const once = (make) => { let v; return () => (v ??= make()); };
const normals = (n, rand) => Array.from({ length: n }, () => Math.sqrt(-2 * Math.log(1 - rand())) * Math.cos(2 * Math.PI * rand()));
const avg = (r) => r.reduce((a, x) => a + x, 0) / r.length;
const sharpe = (r) => { const m = avg(r), s = Math.sqrt(r.reduce((a, x) => a + (x - m) ** 2, 0) / (r.length - 1)); return s > 0 ? (m / s) * Math.sqrt(YEAR) : 0; };
const cost = (bps) => `${(bps / 100).toFixed(2)}%`;
const curve = (r) => { let v = 1; return [1, ...r.map((x) => (v *= 1 + x))]; };
const fall = (c) => { let top = 0, worst = 0; for (const v of c) { top = Math.max(top, v); worst = Math.max(worst, 1 - v / top); } return worst; };
const pct = (x, d = 0) => `${(x * 100).toFixed(d).replace('-', '−')}%`, num = (x) => x.toFixed(2).replace('-', '−');

// No skill at all: every one of these is a fair coin, so any gain is luck.
const coins = once(() => { const rand = rng(19); return Array.from({ length: TRIES.at(-1) }, () => { const r = normals(DAYS, rand).map((x) => x * 0.01); return { r, s: sharpe(r) }; }); });
const market = once(() => { const rand = rng(5); return { day: normals(DAYS, rand).map((x) => x * 0.012), guess: normals(DAYS, rand).map(Math.sign), luck: Array.from({ length: DAYS }, rand), dates: businessDays(DAYS) }; });
// 15% a year before costs, exactly, so the arithmetic on the page can be followed by hand.
const steady = once(() => { const r = normals(DAYS, rng(8)).map((x) => x * 0.008), m = avg(r); return r.map((x) => x - m + 0.15 / YEAR); });
const orders = once(() => {
  const rand = rng(3), r = steady();
  return Array.from({ length: ORDERS }, () => { const a = [...r]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } const c = curve(a); return { r: a, c, dd: fall(c) }; }).sort((a, b) => a.dd - b.dd);
});

/** The slider of each check: its question, its range, where it starts and how a position reads aloud. */
export const CHECKS = {
  luck: { ask: 'Versions tried', max: TRIES.length - 1, start: 5, read: (v) => `${TRIES[v].toLocaleString('en-US')}` },
  mistakes: { ask: 'Days it saw tomorrow’s price', max: 25, start: 10, read: (v) => `${v * 2}%` },
  costs: { ask: 'Cost of each trade', max: 30, start: 6, read: (v) => cost(v) },
  runs: { ask: 'Luck of the order', max: ORDERS - 1, start: 150, read: (v) => (v < 0.25 * ORDERS ? 'kind' : v < 0.75 * ORDERS ? 'usual' : v < 0.95 * ORDERS ? 'unkind' : 'cruel') },
};

/** What a check shows at slider position v: { big, unit, tone, call, say, line, crowd, cut }. */
export function demo(id, v) {
  if (id === 'luck') {
    const n = TRIES[v], all = coins().slice(0, n), best = all.reduce((a, x) => (x.s > a.s ? x : a)), { dsr } = deflatedSharpe(best.r, n), ok = dsr >= 0.95;
    return { big: num(best.s), unit: 'best Sharpe', tone: ok ? 'good' : 'bad', call: `Luck check ${pct(Math.floor(dsr * 100) / 100)}, needs 95%`,
      say: n === 1 ? 'One strategy with no skill at all: a coin flip every day. Now try more of them.' : `The best of ${n.toLocaleString('en-US')} coin flips. None has any skill, but the winner looks better the more you try. Compass counts every try.`,
      line: curve(best.r), crowd: all.filter((x) => x !== best).slice(0, 90).map((x) => curve(x.r)) };
  }
  if (id === 'mistakes') {
    const m = market(), p = v / CHECKS.mistakes.max / 2, r = m.day.map((x, i) => (m.luck[i] < p ? Math.abs(x) : x * m.guess[i]) * 0.8);
    const flags = dataFlags(m.dates, r), stop = flags.some((f) => f.level === 'critical');
    return { big: num(sharpe(r)), unit: 'Sharpe', tone: stop ? 'bad' : flags.length ? 'warn' : 'neutral', call: stop ? 'Stopped: data problem' : flags.length ? 'Warning: check for look-ahead' : 'Nothing suspicious yet',
      say: v === 0 ? 'It guesses every day, so it goes nowhere. Now let it peek at a few of tomorrow’s prices.' : `It peeks on ${v * 2}% of days and guesses the rest. ${stop ? 'Results this good are a bug, so Compass gives no verdict on them.' : flags.length ? 'Compass asks you to check before you trust it.' : 'A small leak can hide, so check your code too.'}`,
      line: curve(r), crowd: [curve(m.day.map((x, i) => x * m.guess[i] * 0.8))] };
  }
  if (id === 'costs') {
    const r = steady(), gone = costRoom(r, YEAR, TRADED).bps, net = r.map((x) => x - (TRADED * v) / 1e4 / YEAR), left = avg(net) * YEAR;
    return { big: pct(Math.abs(left) < 5e-4 ? 0 : left, 1), unit: 'a year after costs', tone: left > 0.05 ? 'good' : left > 5e-4 ? 'warn' : 'bad', call: `Profit gone at ${cost(gone)} a trade`,
      say: `It makes 15% a year and trades the whole account ${TRADED} times. ${v ? `At ${cost(v)} a trade, costs take ${pct((TRADED * v) / 1e4)} of the account a year.` : 'Trading is never free, so add a cost.'}`,
      line: curve(net), crowd: [curve(r)] };
  }
  const o = orders(), x = o[v], bad = o[Math.floor(0.95 * ORDERS)].dd;
  return { big: `−${pct(x.dd)}`, unit: 'worst fall', tone: x.dd > bad ? 'bad' : v >= 0.5 * ORDERS ? 'warn' : 'neutral', call: `1 in 20 falls past ${pct(bad)}`,
    say: `The same days in another order. The profit is the same, but this time it falls ${pct(x.dd)} on the way, with ${longestLosing(x.r)} losing days in a row.`,
    line: x.c, crowd: o.filter((_, i) => i % 5 === 0).map((y) => y.c), under: true };
}

const W = 640, H = 260, POINTS = 126;
const thin = (c) => Array.from({ length: POINTS + 1 }, (_, i) => c[Math.round((i / POINTS) * (c.length - 1))]);

/** Paths for one picture, on a log scale so that equal gains look equal. The scale holds everything that is drawn. */
export function paths({ line, crowd, under }) {
  const all = [line, ...crowd].map((c) => thin(c).map(Math.log)), lo = Math.min(...all.map((c) => Math.min(...c))), hi = Math.max(...all.map((c) => Math.max(...c)));
  const y = (v) => (14 + (1 - (v - lo) / (hi - lo || 1)) * (H - 28)).toFixed(1), x = (i) => ((i / POINTS) * W).toFixed(1);
  const d = (c) => c.map((v, i) => `${i ? 'L' : 'M'}${x(i)} ${y(v)}`).join('');
  let top = -Infinity; const peaks = all[0].map((v) => (top = Math.max(top, v)));
  // Under water: the area between the line and its highest point so far. Otherwise the area below the line.
  const area = under ? `${d(all[0])}${peaks.map((v, i) => `L${x(i)} ${y(v)}`).reverse().join('')}Z` : `${d(all[0])}L${W} ${H}L0 ${H}Z`;
  return { line: d(all[0]), crowd: all.slice(1).map(d).join(''), area, end: Number(y(all[0].at(-1))) / H };
}

export function mountChecks(el, still = () => false) {
  if (!el) return;
  const $ = (q) => el.querySelector(q), tabs = [...el.querySelectorAll('[role=tab]')], stage = $('.tc-stage'), range = $('input'), at = {};
  let id = tabs[0].dataset.check, touched = false, frame = 0;
  const draw = (speak) => {
    const v = Number(range.value), c = CHECKS[id], x = demo(id, v), p = paths(x);
    at[id] = v; stage.dataset.tone = x.tone; stage.dataset.check = id;
    $('.tc-big b').textContent = x.big; $('.tc-big span').textContent = x.unit; $('.tc-call').textContent = x.call;
    $('.tc-ask span').textContent = c.ask; $('.tc-ask output').textContent = c.read(v); range.setAttribute('aria-valuetext', c.read(v));
    range.style.setProperty('--at', `${(v / c.max) * 100}%`);
    $('.tc-crowd').setAttribute('d', p.crowd); $('.tc-area').setAttribute('d', p.area); $('.tc-line').setAttribute('d', p.line); $('.tc-glow').setAttribute('d', p.line);
    $('.tc-dot').style.top = `${p.end * 100}%`;
    $('.tc-say').textContent = x.say;
    if (speak) $('.tc-live').textContent = `${x.big} ${x.unit}. ${x.call}.`;
  };
  const show = (tab, focus) => {
    id = tab.dataset.check; cancelAnimationFrame(frame);
    for (const t of tabs) { t.setAttribute('aria-selected', String(t === tab)); t.tabIndex = t === tab ? 0 : -1; }
    stage.setAttribute('aria-labelledby', tab.id); range.max = CHECKS[id].max; range.value = at[id] ?? CHECKS[id].start;
    draw(false); if (focus) tab.focus();
    if (!still()) { stage.classList.remove('in'); void stage.offsetWidth; stage.classList.add('in'); }
  };
  tabs.forEach((t, i) => {
    t.addEventListener('click', () => { touched = true; show(t); });
    t.addEventListener('keydown', (e) => {
      const to = { ArrowDown: i + 1, ArrowRight: i + 1, ArrowUp: i - 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 }[e.key];
      if (to == null) return;
      e.preventDefault(); touched = true; show(tabs[(to + tabs.length) % tabs.length], true);
    });
  });
  range.addEventListener('input', () => { touched = true; cancelAnimationFrame(frame); draw(false); });
  range.addEventListener('change', () => draw(true)); // read out once, when the slider is let go
  range.addEventListener('pointerdown', () => { touched = true; cancelAnimationFrame(frame); });
  // Nothing is worked out until the section is near. The first time it is seen the slider moves once, to show that it can.
  const near = new IntersectionObserver((seen) => { if (!seen.some((e) => e.isIntersecting)) return; near.disconnect(); show(tabs[0]); el.dataset.ready = '1'; seenNow.observe(stage); }, { rootMargin: '400px' });
  const seenNow = new IntersectionObserver((seen) => {
    if (!seen.some((e) => e.isIntersecting)) return;
    seenNow.disconnect(); if (touched || still()) return;
    const from = performance.now(), end = CHECKS.luck.start; let last = -1;
    const tick = (now) => { const v = Math.min(end, Math.floor(((now - from) / 1800) * (end + 1))); if (v !== last) { last = v; range.value = v; draw(false); } if (v < end) frame = requestAnimationFrame(tick); };
    frame = requestAnimationFrame(tick);
  }, { threshold: 0.6 });
  near.observe(el);
}
