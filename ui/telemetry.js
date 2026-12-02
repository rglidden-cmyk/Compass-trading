// Anonymous, first-party product analytics (see productmetrics.js for the rules and docs/startup/PRODUCT_METRICS.md).
// - A random id is made in this browser; nothing identifies the person.
// - Nothing is sent when Do Not Track / Global Privacy Control is on, or after the visitor opts out.
// - Events go only to this site's own /api/event. Failures are ignored: analytics never breaks the app.
import { EVENTS, refBucket } from '../productmetrics.js';

const ID_KEY = 'compass.anonId';
const OPT_KEY = 'compass.analyticsOff';
let dataSource = null;
/** Called once /api/status is known, so events can say whether they ran on demo or live data. */
export function setDataSource(src) { dataSource = src === 'alpaca' ? 'alpaca' : 'demo'; }

function storage() { try { return window.localStorage; } catch { return null; } }

export function analyticsBlocked() {
  if (typeof navigator !== 'undefined' && (navigator.doNotTrack === '1' || navigator.globalPrivacyControl === true)) return 'browser';
  return storage()?.getItem(OPT_KEY) === '1' ? 'optout' : null;
}

export function setAnalytics(on) {
  const s = storage();
  if (!s) return;
  if (on) s.removeItem(OPT_KEY); else { s.setItem(OPT_KEY, '1'); s.removeItem(ID_KEY); }
}

export function anonId() {
  const s = storage();
  let id = s?.getItem(ID_KEY);
  if (!id || !/^[a-z0-9]{16,40}$/.test(id)) {
    const bytes = new Uint8Array(12);
    crypto.getRandomValues(bytes);
    id = Array.from(bytes, (b) => b.toString(36).padStart(2, '0')).join('').slice(0, 24);
    s?.setItem(ID_KEY, id);
  }
  return id;
}

/** Where this visit came from: a ?src= campaign slug and a referrer bucket (never the full referrer URL). */
export function visitSource() {
  try {
    const src = new URLSearchParams(location.search).get('src');
    let host = '';
    try { host = document.referrer ? new URL(document.referrer).hostname : ''; } catch { /* bad referrer */ }
    return { ...(src && /^[a-z0-9-]{1,24}$/.test(src) ? { src } : {}), ref: refBucket(host, location.hostname) };
  } catch { return {}; }
}

/** Record a product event. Unknown names are dropped here as well as on the server. */
export function track(name, props = {}) {
  try {
    if (!Object.hasOwn(EVENTS, name) || analyticsBlocked() || typeof fetch !== 'function') return;
    if (EVENTS[name].includes('data') && dataSource && !props.data) props = { ...props, data: dataSource };
    fetch('/api/event', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ id: anonId(), name, props }),
      // No keepalive: Chromium never reports keepalive requests as finished to DevTools, which stalls
      // "network idle" waits in tests. Losing an event fired as the tab closes is acceptable.
    }).then((r) => r.text()).catch(() => {}); // read the reply so the request completes cleanly
  } catch { /* never let analytics break the app */ }
}

/** Send in-app feedback. Resolves true when the server stored it. */
export async function sendFeedback({ rating, kind, text, code, contact }) {
  const body = { type: 'feedback', rating, kind, text, code, contact };
  if (!analyticsBlocked()) body.id = anonId();
  const r = await fetch('/api/event', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  if (r.ok) track('feedback_sent', { rating });
  return r.ok;
}
