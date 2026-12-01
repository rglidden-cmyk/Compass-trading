// Price alert rules. Pure: no DOM, safe to import in Node.

/** Alerts that fire at these prices. An alert fires once, then is marked done. */
export function dueAlerts(alerts, prices) {
  return alerts.filter((a) => !a.done && prices[a.sym] > 0 && (a.dir === 'above' ? prices[a.sym] >= a.px : prices[a.sym] <= a.px));
}
export function validAlert(sym, dir, px) {
  return /^[A-Z][A-Z.\-]{0,9}$/.test(sym) && (dir === 'above' || dir === 'below') && Number(px) > 0;
}
