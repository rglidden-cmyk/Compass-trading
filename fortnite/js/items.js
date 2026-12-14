/* Items: the newest cosmetics, search everything ever released, and keep your wishlist and locker. */
(function () {
  'use strict';
  const { put, L, h, img, store, fmt } = window.Hub;
  const LIMIT = 80;

  let root, body, tabsEl, results = [], note = '', tab = store.get('itemsTab', 'new');
  const f = { q: '', kind: 'all' };
  let searchTimer, seq = 0, searchIn, kindsIn;

  function card(it) {
    const seen = L.shopSeen(it.history, Date.now());
    return h('div', { class: 'card item-card', style: { '--rc': it.color } },
      h('button', { type: 'button', class: 'item-open', onclick: () => Hub.openItem(it), title: 'Details' },
        h('span', { class: 'item-art' }, img(it.icon || it.image, '')),
        h('span', { class: 'item-name', text: it.name }),
        h('span', { class: 'muted small', text: [it.type, it.rarity].filter(Boolean).join(' · ') }),
        seen ? h('span', { class: 'muted small', text: seen.days === 0 ? 'In the shop today' : `Last in shop ${seen.days}d ago` }) : it.history ? h('span', { class: 'muted small', text: 'Never sold in the shop' }) : null),
      h('div', { class: 'item-actions' }, Hub.saveButtons(it, true)));
  }

  function savedItems(name) {
    return Object.values(Hub.lists[name]).map((v) => ({ ...v, kind: 'other', rarity: '', icon: v.image, desc: '', set: '', intro: '', video: '', history: null }));
  }

  function grid(list, empty) {
    const shown = (tab === 'new' || tab === 'search') && f.kind !== 'all' ? list.filter((i) => i.kind === f.kind) : list;
    if (!shown.length) return h('p', { class: 'empty', text: empty });
    return h('div', {}, h('div', { class: 'cards' }, shown.slice(0, LIMIT).map(card)),
      shown.length > LIMIT ? h('p', { class: 'muted small', text: `Showing ${LIMIT} of ${fmt(shown.length)}. Search for a name to narrow it down.` }) : null);
  }

  function paint() {
    if (!body) return;
    tabsEl.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.tab === tab)));
    counts();
    searchIn.hidden = tab !== 'search';
    kindsIn.hidden = tab !== 'new' && tab !== 'search';
    kindsIn.parentElement.hidden = kindsIn.hidden;
    let content;
    if (tab === 'wish') {
      const shop = Hub.shopNow && Hub.shopNow();
      const inShop = shop ? L.wishlistInShop(shop.offers, Hub.ids('wish')) : null;
      content = h('div', {},
        inShop && inShop.items ? h('p', { class: 'hit-banner' }, `♥ ${inShop.items} of your wishlist ${inShop.items === 1 ? 'is' : 'are'} in today's shop for `, Hub.price(inShop.total), ' ', h('a', { href: '#shop', text: 'Go to the shop →' })) : null,
        grid(savedItems('wish'), 'Your wishlist is empty. Tap ♡ on anything in the shop or in search.'));
    } else if (tab === 'owned') {
      content = grid(savedItems('owned'), 'Your locker is empty. Tap ✓ on the items you own, and the shop will mark them for you.');
    } else {
      content = h('div', {}, note ? h('p', { class: 'muted', role: 'status', text: note }) : null,
        results === null ? h('div', { class: 'skeleton-tiles' }, Array.from({ length: 8 }, () => h('span', { class: 'skeleton' })))
          : grid(results, tab === 'search' && f.q.trim().length < 2 ? 'Type at least 2 letters to search.' : 'Nothing found.'));
    }
    put(body, content);
  }

  function counts() {
    tabsEl.querySelector('[data-tab=wish] .count').textContent = Object.keys(Hub.lists.wish).length;
    tabsEl.querySelector('[data-tab=owned] .count').textContent = Object.keys(Hub.lists.owned).length;
  }

  async function loadNew() {
    results = null; note = ''; paint();
    try {
      const r = await Hub.load('newCosmetics', 60 * 60 * 1000, async () => {
        const d = (await Hub.api('/v2/cosmetics/new?language=en')).data || {};
        const items = ((d.items && d.items.br) || []).map(L.brItem).filter(Boolean);
        return { items, date: d.date || '', build: d.build || '' };
      });
      results = r.value.items;
      note = `${fmt(results.length)} items added in the latest update${r.value.date ? ' (' + Hub.fmtDate(r.value.date) + ')' : ''}.`;
    } catch (e) { results = []; note = `Couldn't load new items. ${e.message}`; }
    if (tab === 'new') paint();
  }

  async function runSearch() {
    const q = f.q.trim();
    if (tab !== 'search') return;
    if (q.length < 2) { results = []; note = ''; paint(); return; }
    const my = ++seq;
    results = null; note = ''; paint();
    try {
      const r = await Hub.load('search:' + q.toLowerCase(), 60 * 60 * 1000, async () => {
        try {
          const d = await Hub.api(`/v2/cosmetics/br/search/all?name=${encodeURIComponent(q)}&matchMethod=contains&language=en`);
          return (Array.isArray(d.data) ? d.data : []).map(L.brItem).filter(Boolean);
        } catch (e) { if (e.status === 404) return []; throw e; }
      });
      if (my !== seq) return;
      results = r.value.sort((a, b) => (b.added || '').localeCompare(a.added || ''));
      note = results.length ? `${fmt(results.length)} result${results.length === 1 ? '' : 's'} for “${q}”, newest first.` : '';
    } catch (e) { if (my !== seq) return; results = []; note = `Search failed. ${e.message}`; }
    paint();
  }

  function setTab(t) {
    tab = t; store.set('itemsTab', t);
    if (t === 'new') loadNew();
    else if (t === 'search') { results = []; note = ''; if (f.q) runSearch(); else paint(); searchIn.focus({ preventScroll: true }); }
    else paint();
  }

  function mount(el) {
    root = el;
    const tb = (id, label, count) => h('button', { type: 'button', dataset: { tab: id }, onclick: () => setTab(id) }, label, count ? h('span', { class: 'count' }) : null);
    tabsEl = h('div', { class: 'seg big', role: 'group', 'aria-label': 'Items' }, tb('new', 'New this update'), tb('search', 'Search all'), tb('wish', '♥ Wishlist ', true), tb('owned', '✓ Locker ', true));
    body = h('div', {});
    searchIn = h('input', { type: 'search', id: 'itemSearch', placeholder: 'Search every cosmetic by name…', 'aria-label': 'Search cosmetics', oninput: (e) => { f.q = e.target.value; clearTimeout(searchTimer); searchTimer = setTimeout(runSearch, 400); } });
    kindsIn = h('select', { 'aria-label': 'Item type', onchange: (e) => { f.kind = e.target.value; paint(); } },
      h('option', { value: 'all', text: 'All types' }), L.KINDS.filter(([k]) => k !== 'bundle').map(([v, t]) => h('option', { value: v, text: t })));
    root.append(h('div', { class: 'view-head' }, h('div', {}, h('h1', { text: 'Items' }), h('p', { class: 'muted', text: 'Every cosmetic, your wishlist and the things you already own.' }))),
      tabsEl, h('div', { class: 'toolbar' }, searchIn, kindsIn), body);
    Hub.on('lists', () => { if (!root.hidden && (tab === 'wish' || tab === 'owned')) paint(); else counts(); });
    setTab(tab);
  }

  Hub.views.items = { title: 'Items', mount, show: () => paint() };
})();
