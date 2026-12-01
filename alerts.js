// Price alert rules. Pure: no DOM, safe to import in Node.
//
// v2 alert: { id, sym, kind: 'price' | 'pct', dir: 'above' | 'below' | 'either', value, rearm,
//             createdAt, firedAt?, firedPrice?, firedDay?, lastArmDate? }
//  - kind 'price': fires when the price reaches `value` (above: >=, below: <=). 'either' is not allowed.
//  - kind 'pct':   fires when the move from yesterday's close reaches `value` percent
//                  (above: up at least value%, below: down at least value%, either: either way).
//  - An alert fires once. With rearm, it arms again on a later day (firedDay < today).

export const SYMBOL_RE = /^[A-Z][A-Z.\-]{0,9}$/;

/** Beta 0.7 rule, kept for old callers. */
export function dueAlerts(alerts, prices) {
  return alerts.filter((a) => !a.done && prices[a.sym] > 0 && (a.dir === 'above' ? prices[a.sym] >= a.px : prices[a.sym] <= a.px));
}
export function validAlert(sym, dir, px) {
  return SYMBOL_RE.test(sym) && (dir === 'above' || dir === 'below') && Number(px) > 0;
}

/** Turn a beta 0.7 alert ({ id, sym, dir, px, done, at, hit }) into v2 without losing anything. Already-v2 alerts pass through. */
export function migrateAlert(a) {
  if (!a || typeof a !== 'object') return null;
  if (a.kind) return a;
  const out = { id: a.id, sym: a.sym, kind: 'price', dir: a.dir === 'below' ? 'below' : 'above', value: Number(a.px), rearm: false, createdAt: Number(a.id) || 0 };
  if (a.done) {
    out.firedAt = a.at || out.createdAt;
    if (a.hit != null) out.firedPrice = a.hit;
    out.firedDay = new Date(out.firedAt).toISOString().slice(0, 10);
  }
  return out;
}
export const migrateAlerts = (list) => (Array.isArray(list) ? list.map(migrateAlert).filter((a) => a && validAlertV2(a)) : []);

export function validAlertV2(a) {
  if (!a || !SYMBOL_RE.test(a.sym) || !(Number(a.value) > 0)) return false;
  if (a.kind === 'price') return a.dir === 'above' || a.dir === 'below';
  if (a.kind === 'pct') return (a.dir === 'above' || a.dir === 'below' || a.dir === 'either') && Number(a.value) < 100;
  return false;
}

/** True if the alert can fire today: never fired, or set to re-arm and last fired on an earlier day. */
export const isArmed = (a, today) => !a.firedAt || (a.rearm && (a.firedDay || '') < today);

/** Percent change from yesterday's close, or null. */
export const pctMove = (q) => (q && q.price > 0 && q.prevClose > 0 ? (q.price / q.prevClose - 1) * 100 : null);

/** Alerts that fire now. quotes: { SYM: { price, prevClose } }; today: 'YYYY-MM-DD' (New York). */
export function dueAlertsV2(alerts, quotes, today) {
  return (alerts || []).filter((a) => {
    if (!validAlertV2(a) || !isArmed(a, today)) return false;
    const q = quotes?.[a.sym];
    if (!(q?.price > 0)) return false;
    if (a.kind === 'price') return a.dir === 'above' ? q.price >= a.value : q.price <= a.value;
    const m = pctMove(q);
    if (m == null) return false;
    return a.dir === 'above' ? m >= a.value : a.dir === 'below' ? m <= -a.value : Math.abs(m) >= a.value;
  });
}

/** Mark the fired alerts. Returns a new list; nothing else changes. */
export function markFired(alerts, fired, quotes, now, today) {
  const ids = new Set(fired.map((a) => a.id));
  return alerts.map((a) => (ids.has(a.id) ? { ...a, firedAt: now, firedPrice: quotes[a.sym]?.price, firedDay: today, lastArmDate: a.rearm ? today : a.lastArmDate } : a));
}

/** Price levels to draw on a chart for one symbol's armed alerts. prevClose is needed for percent alerts. */
export function alertLevels(alerts, sym, today, prevClose) {
  const out = [];
  for (const a of alerts || []) {
    if (a.sym !== sym || !validAlertV2(a) || !isArmed(a, today)) continue;
    if (a.kind === 'price') { out.push({ id: a.id, price: a.value, dir: a.dir, label: `Alert ${a.dir === 'above' ? '≥' : '≤'} ${a.value.toFixed(2)}` }); continue; }
    if (!(prevClose > 0)) continue;
    const up = { id: a.id, price: +(prevClose * (1 + a.value / 100)).toFixed(2), dir: 'above', label: `Alert +${a.value}%` };
    const down = { id: a.id, price: +(prevClose * (1 - a.value / 100)).toFixed(2), dir: 'below', label: `Alert −${a.value}%` };
    if (a.dir !== 'below') out.push(up);
    if (a.dir !== 'above') out.push(down);
  }
  return out;
}

const fmt = (x) => '$' + Number(x).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
/** Plain-English description of an alert. */
export function describeAlert(a) {
  if (a.kind === 'pct') {
    const how = a.dir === 'above' ? `is up ${a.value}%` : a.dir === 'below' ? `is down ${a.value}%` : `moves ${a.value}% either way`;
    return `${a.sym} ${how} from yesterday's close`;
  }
  return `${a.sym} ${a.dir === 'above' ? 'rises to' : 'falls to'} ${fmt(a.value)}`;
}
/** What happened, for the toast when an alert fires. */
export function firedText(a, q) {
  const m = pctMove(q);
  const move = m == null ? '' : ` (${m >= 0 ? '+' : '−'}${Math.abs(m).toFixed(2)}% today)`;
  return a.kind === 'pct'
    ? `${a.sym} at ${fmt(q.price)}${move}: alert was ${describeAlert(a).replace(`${a.sym} `, '')}`
    : `${a.sym} ${a.dir === 'above' ? 'rose to' : 'fell to'} ${fmt(q.price)} (alert at ${fmt(a.value)})`;
}
