/* Fortnite Hub core: DOM helper, local storage, the fortnite-api.com client, wishlist/locker, item dialog, toasts.
   Everything you save stays in this browser (localStorage). Plain script, so the page also works opened from disk. */
(function () {
  'use strict';
  const L = window.FNLogic;
  const API = 'https://fortnite-api.com';
  const PREFIX = 'fnhub:';

  /** h('div', { class, text, onclick, style: {..}, dataset: {..}, ...attrs }, ...children). Never parses HTML. */
  function h(tag, attrs, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'text') el.textContent = v;
      else if (k === 'style') for (const [sk, sv] of Object.entries(v)) { if (sk.startsWith('--')) el.style.setProperty(sk, sv); else el.style[sk] = sv; }
      else if (k === 'dataset') Object.assign(el.dataset, v);
      else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
      else if (v === true) el.setAttribute(k, '');
      else el.setAttribute(k, String(v));
    }
    for (const c of kids.flat(Infinity)) if (c != null && c !== false) el.append(c instanceof Node ? c : document.createTextNode(String(c)));
    return el;
  }

  /** el.replaceChildren(), but skipping null/false (the DOM would print them as text). */
  function put(el, ...kids) {
    el.replaceChildren(...kids.flat(Infinity).filter((k) => k != null && k !== false));
    return el;
  }

  /** An <img> that hides itself if the picture can't load (only https URLs are ever used). */
  function img(src, alt, cls) {
    const url = L.safeUrl(src);
    const el = h('img', { class: cls, alt: alt || '', loading: 'lazy', decoding: 'async', referrerpolicy: 'no-referrer' });
    if (url) el.src = url; else el.hidden = true;
    el.addEventListener('error', () => { el.hidden = true; });
    return el;
  }

  const store = {
    get(key, fallback) {
      try { const v = localStorage.getItem(PREFIX + key); return v == null ? fallback : JSON.parse(v); } catch { return fallback; }
    },
    set(key, value) {
      try { localStorage.setItem(PREFIX + key, JSON.stringify(value)); return true; } catch { toast('Your browser storage is full, so this change was not saved.'); return false; }
    },
    remove(key) { try { localStorage.removeItem(PREFIX + key); } catch { /* private mode */ } },
    keys() { try { return Object.keys(localStorage).filter((k) => k.startsWith(PREFIX)).map((k) => k.slice(PREFIX.length)); } catch { return []; } },
  };

  class ApiError extends Error { constructor(msg, status) { super(msg); this.status = status; } }

  /** Fetch JSON from one of the hub's data services. Each one words its errors differently:
      fortnite-api.com { status, error }, CitoAPI { success: false, error: { code, message } }, api-fortnite.com { error }.
      Throws ApiError with the service's own message; resolves to { body, headers }. */
  async function request(url, opts = {}) {
    const service = opts.service || 'the server';
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), opts.timeout || 20000);
    let res;
    try {
      res = await fetch(url, { method: opts.method || 'GET', headers: opts.headers || {}, body: opts.body, signal: ctrl.signal, referrerPolicy: 'no-referrer' });
    } catch (e) {
      throw new ApiError(e && e.name === 'AbortError' ? `${service} took too long to answer.` : `Could not reach ${service}. Check your connection and try again.`, 0);
    } finally { clearTimeout(timer); }
    let body = null;
    try { body = await res.json(); } catch { /* not JSON */ }
    const err = body && typeof body === 'object' ? body.error : null;
    const bodyStatus = body && typeof body.status === 'number' ? body.status : err && typeof err.status === 'number' ? err.status : 0;
    if (!res.ok || bodyStatus >= 400 || (body && body.success === false)) {
      const status = bodyStatus >= 400 ? bodyStatus : res.status;
      const msg = typeof err === 'string' ? err : err && typeof err.message === 'string' ? err.message : body && typeof body.message === 'string' ? body.message : '';
      const e = new ApiError(msg || `${service} answered ${status}.`, status);
      e.code = err && typeof err.code === 'string' ? err.code : '';
      throw e;
    }
    return { body, headers: res.headers };
  }

  /** GET a fortnite-api.com path (key only for player stats). */
  async function api(path, opts = {}) {
    return (await request(API + path, { headers: opts.key ? { Authorization: opts.key } : {}, service: 'fortnite-api.com', timeout: opts.timeout })).body;
  }

  /** GET a CitoAPI path, remembering how many requests are left this month (CitoAPI sends it with every answer). */
  async function cito(path, key) {
    const r = await request('https://api.citoapi.com/api/v1' + path, { headers: { 'x-api-key': key }, service: 'CitoAPI', timeout: 30000 });
    const left = Number(r.headers.get('x-ratelimit-monthly-remaining')), limit = Number(r.headers.get('x-ratelimit-monthly-limit'));
    if (r.headers.get('x-ratelimit-monthly-remaining') != null && Number.isFinite(left)) store.set('citoQuota', { left, limit: Number.isFinite(limit) ? limit : null, at: Date.now() });
    return r.body;
  }

  /** Call api-fortnite.com (a different service from fortnite-api.com) with its own key. */
  async function apiFn(path, key, opts = {}) {
    return (await request('https://prod.api-fortnite.com' + path, { method: opts.method, body: opts.body, headers: { 'x-api-key': key }, service: 'api-fortnite.com', timeout: opts.timeout || 20000 })).body;
  }

  /** Fresh-enough cached value, else load and keep it. If loading fails, an older copy is better than nothing. */
  const memo = new Map();
  async function cached(key, ttlMs, loader) {
    const now = Date.now();
    const hit = memo.get(key) || store.get('cache:' + key, null);
    if (hit && now - hit.at < ttlMs) return hit.value;
    if (memo.has(key + ':p')) return memo.get(key + ':p');
    const p = (async () => {
      try {
        const value = await loader();
        const rec = { at: Date.now(), value };
        memo.set(key, rec);
        store.set('cache:' + key, rec);
        return value;
      } catch (e) {
        if (hit) Object.assign(e, { staleValue: hit.value, staleAt: hit.at });
        throw e;
      } finally { memo.delete(key + ':p'); }
    })();
    memo.set(key + ':p', p);
    return p;
  }

  /** Same as cached(), but on failure hand back the stale copy (and say so) when there is one. */
  async function load(key, ttlMs, loader) {
    try { return { value: await cached(key, ttlMs, loader), stale: false }; } catch (e) {
      if (e.staleValue !== undefined) return { value: e.staleValue, stale: true, error: e };
      throw e;
    }
  }

  function clearCache() { memo.clear(); for (const k of store.keys()) if (k.startsWith('cache:')) store.remove(k); }

  /* ---------- Shared data ---------- */

  function loadShop(force) {
    if (force) { memo.delete('shop'); store.remove('cache:shop'); }
    // A new shop arrives at 00:00 UTC, so never keep a copy across a reset.
    const ttl = Math.min(15 * 60 * 1000, L.msToReset(Date.now()));
    return load('shop', ttl, async () => L.normalizeShop(await api('/v2/shop?language=en'))).then((r) => {
      if (r.value && r.value.date && r.value.date.slice(0, 10) < new Date().toISOString().slice(0, 10) && !r.stale) {
        // The API still serves yesterday's shop for a few minutes after the reset: refresh soon.
        memo.delete('shop'); store.remove('cache:shop');
      }
      return r;
    });
  }

  const loadNews = () => load('news', 30 * 60 * 1000, async () => L.normalizeNews(await api('/v2/news/br?language=en')));

  /** The game version (from the AES endpoint, which changes with each update). */
  const loadVersion = () => load('version', 6 * 3600 * 1000, async () => L.gameVersion(await api('/v2/aes')));

  const loadMap = () => load('map', 6 * 3600 * 1000, async () => {
    const r = await api('/v1/map?language=en');
    const d = r.data || {};
    return { blank: L.safeUrl(d.images && d.images.blank), pois: L.safeUrl(d.images && d.images.pois), names: L.poiNames(d), places: L.mapPlaces(d) };
  });

  /* ---------- Wishlist and locker (shared by the shop and item search) ---------- */

  const lists = { wish: store.get('wish', {}), owned: store.get('owned', {}) };
  const listeners = new Map();
  const on = (ev, fn) => { if (!listeners.has(ev)) listeners.set(ev, new Set()); listeners.get(ev).add(fn); };
  const emit = (ev, data) => { for (const fn of listeners.get(ev) || []) fn(data); };

  const ids = (name) => new Set(Object.keys(lists[name]));
  const has = (name, id) => Object.prototype.hasOwnProperty.call(lists[name], id);
  function toggle(name, item) {
    if (has(name, item.id)) delete lists[name][item.id];
    else lists[name][item.id] = L.cleanSaved(item);
    store.set(name, lists[name]);
    emit('lists', { name, id: item.id });
    return has(name, item.id);
  }

  /** ♡ and ✓ buttons for one item; they stay in step everywhere the item is shown. */
  function saveButtons(item, small) {
    const mk = (name, onLabel, offLabel, glyph) => {
      const b = h('button', { type: 'button', class: `save-btn ${name}${small ? ' small' : ''}`, dataset: { list: name, item: item.id } });
      const paint = () => {
        const on = has(name, item.id);
        b.setAttribute('aria-pressed', String(on));
        b.title = on ? onLabel : offLabel;
        b.setAttribute('aria-label', `${on ? onLabel : offLabel}: ${item.name}`);
        b.textContent = small ? glyph : `${glyph} ${on ? onLabel : offLabel}`;
      };
      paint();
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        const nowOn = toggle(name, item);
        toast(nowOn ? `${item.name} ${name === 'wish' ? 'added to your wishlist' : 'marked as owned'}` : `${item.name} removed from your ${name === 'wish' ? 'wishlist' : 'locker'}`);
      });
      b._paint = paint;
      return b;
    };
    return [mk('wish', 'On wishlist', 'Add to wishlist', '♡'), mk('owned', 'Owned', 'I own this', '✓')];
  }
  on('lists', () => document.querySelectorAll('.save-btn').forEach((b) => b._paint && b._paint()));

  /* ---------- Formatting ---------- */

  const nf = new Intl.NumberFormat();
  const fmt = (v, digits) => (v == null || !Number.isFinite(v) ? '—' : digits != null ? v.toFixed(digits) : nf.format(v));
  const fmtDate = (iso) => {
    const t = Date.parse(iso);
    return Number.isFinite(t) ? new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : '';
  };
  function price(n, regular, vbuck) {
    const wrap = h('span', { class: 'price' }, img(vbuck || 'https://fortnite-api.com/images/vbuck.png', 'V-Bucks', 'vbuck'), h('b', { text: fmt(n) }));
    if (regular && regular > n) wrap.append(h('s', {}, h('span', { class: 'sr', text: 'was ' }), fmt(regular)));
    return wrap;
  }

  /* ---------- Toasts and dialogs ---------- */

  let toastTimer;
  function toast(msg) {
    const t = document.getElementById('toast');
    if (!t) return;
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), 2600);
  }

  function openDialog(dlg) {
    if (typeof dlg.showModal === 'function') dlg.showModal(); else dlg.setAttribute('open', '');
  }
  document.addEventListener('click', (e) => {
    const close = e.target.closest('[data-close]');
    if (close) { const d = close.closest('dialog'); if (d) d.close(); }
    // Click on the dimmed backdrop closes a dialog.
    if (e.target.tagName === 'DIALOG' && e.target.open) {
      const r = e.target.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) e.target.close();
    }
  });

  /** The item / offer detail dialog. offer is optional (an item from item search has none). */
  function openItem(item, offer, vbuck) {
    const dlg = document.getElementById('itemDialog');
    const body = dlg.querySelector('.dlg-body');
    put(body);
    const items = offer ? offer.items : [item];
    const now = Date.now();
    const head = h('div', { class: 'detail-head', style: { '--c1': (offer && offer.bg[0]) || item.color, '--c2': (offer && offer.bg[1]) || '#141821' } },
      img((offer && offer.image) || item.image, '', 'detail-art'),
      h('div', { class: 'detail-meta' },
        h('h2', { id: 'itemTitle', text: offer ? offer.name : item.name }),
        h('p', { class: 'muted', text: offer ? `${offer.type}${offer.items.length > 1 ? ` · ${offer.items.length} items` : ''} · ${offer.section}` : `${item.type}${item.rarity ? ' · ' + item.rarity : ''}` }),
        offer ? price(offer.price, offer.regular, vbuck) : null,
        offer && offer.banner ? h('p', { class: 'banner-text', text: offer.banner }) : null,
        offer ? h('p', { class: 'muted', text: [L.leavesIn(offer.outDate, now), offer.isNew ? 'New today' : ''].filter(Boolean).join(' · ') }) : null));
    body.append(head);
    const list = h('ul', { class: 'detail-items' });
    for (const it of items) {
      const seen = L.shopSeen(it.history, now);
      list.append(h('li', { class: 'detail-item', style: { '--rc': it.color } },
        img(it.icon || it.image, '', 'detail-icon'),
        h('div', { class: 'detail-text' },
          h('b', { text: it.name }),
          h('span', { class: 'muted', text: [it.type, it.rarity].filter(Boolean).join(' · ') }),
          it.desc ? h('span', { text: it.desc }) : null,
          it.set ? h('span', { class: 'muted', text: `Set: ${it.set}` }) : null,
          it.intro ? h('span', { class: 'muted', text: it.intro }) : null,
          seen ? h('span', { class: 'muted', text: `Last in the shop ${seen.days === 0 ? 'today' : seen.days === 1 ? 'yesterday' : seen.days + ' days ago'} · seen ${seen.count} time${seen.count === 1 ? '' : 's'}` }) : null,
          it.video ? h('a', { href: `https://www.youtube.com/watch?v=${encodeURIComponent(it.video)}`, target: '_blank', rel: 'noopener noreferrer', text: 'Watch the showcase video ↗' }) : null),
        h('div', { class: 'detail-actions' }, saveButtons(it, false))));
    }
    body.append(list);
    openDialog(dlg);
  }

  window.Hub = {
    L, h, put, img, store, api, cito, apiFn, request, ApiError, cached, load, clearCache, loadShop, loadNews, loadMap, loadVersion,
    lists, ids, has, toggle, saveButtons, on, emit, fmt, fmtDate, price, toast, openDialog, openItem,
    views: {},
  };
})();
