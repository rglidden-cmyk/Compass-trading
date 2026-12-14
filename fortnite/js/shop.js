/* Item shop: today's shop from fortnite-api.com, grouped by section like in game, with your wishlist and locker. */
(function () {
  'use strict';
  const { put, L, h, img, store, fmt, price, toast } = window.Hub;
  const PER_SECTION = 12;

  let root, grid, status, shop = null, stale = false, expanded = new Set();
  const f = Object.assign({ q: '', kind: 'all', sort: 'shop', wishOnly: false, hideOwned: false, newOnly: false }, store.get('shopFilters', {}), { q: '' });

  function tile(o, vbuck) {
    const wished = L.isWished(o, Hub.ids('wish'));
    const owned = L.isOwned(o, Hub.ids('owned'));
    const t = h('button', {
      type: 'button', class: `tile${o.wide > 1 ? ' wide' : ''}${owned ? ' is-owned' : ''}`,
      style: { '--c1': o.bg[0], '--c2': o.bg[1], '--rc': o.color },
      onclick: () => Hub.openItem(o.items[0], o, vbuck),
    },
    img(o.image, '', 'tile-art'),
    h('span', { class: 'tile-flags' },
      o.isNew ? h('span', { class: 'flag new', text: 'New' }) : null,
      o.banner && !o.banner.includes('V-Bucks Off') ? h('span', { class: 'flag', text: o.banner }) : null,
      o.regular > o.price ? h('span', { class: 'flag deal', text: `−${fmt(o.regular - o.price)}` }) : null),
    h('span', { class: 'tile-marks' },
      wished ? h('span', { class: 'mark wish', title: 'On your wishlist' }, h('span', { 'aria-hidden': 'true', text: '♥' }), h('span', { class: 'sr', text: 'On your wishlist.' })) : null,
      owned ? h('span', { class: 'mark own', title: 'Owned' }, h('span', { 'aria-hidden': 'true', text: '✓' }), h('span', { class: 'sr', text: 'Owned.' })) : null),
    h('span', { class: 'tile-info' },
      h('span', { class: 'tile-name', text: o.name }),
      h('span', { class: 'tile-sub' }, h('span', { class: 'tile-type', text: o.type }), price(o.price, o.regular, vbuck))));
    return t;
  }

  function render() {
    if (!shop) return;
    const wish = Hub.ids('wish'), owned = Hub.ids('owned');
    const list = L.filterOffers(shop.offers, f, wish, owned);
    const hits = L.wishlistInShop(shop.offers, wish);
    const fresh = shop.offers.filter((o) => o.isNew).length;
    put(status,
      h('span', { text: `${fmt(shop.offers.length)} offers · ${fmt(fresh)} new today` }),
      h('span', { class: 'dot', 'aria-hidden': 'true', text: '·' }),
      h('span', {}, 'New shop in ', h('span', { dataset: { countdown: 'reset' }, text: L.fmtDuration(L.msToReset(Date.now())) })),
      hits.items ? h('span', { class: 'hit' }, `♥ ${hits.items} wishlist item${hits.items === 1 ? '' : 's'} in the shop · `, price(hits.total)) : null,
      stale ? h('span', { class: 'warn', text: 'Showing a saved copy: fortnite-api.com did not answer.' }) : null);

    put(grid);
    if (!list.length) {
      grid.append(h('p', { class: 'empty', text: f.wishOnly ? 'Nothing from your wishlist is in the shop today.' : 'No offers match these filters.' }));
      return;
    }
    const filtered = f.q || f.kind !== 'all' || f.wishOnly || f.hideOwned || f.newOnly;
    if (f.sort !== 'shop') {
      grid.append(h('div', { class: 'tiles' }, L.sortOffers(list, f.sort).map((o) => tile(o, shop.vbuck))));
      return;
    }
    for (const g of L.groupSections(list)) {
      const open = filtered || expanded.has(g.name) || g.offers.length <= PER_SECTION + 2;
      const shown = open ? g.offers : g.offers.slice(0, PER_SECTION);
      const sec = h('section', { class: 'shop-section', 'aria-label': g.name },
        h('h2', { class: 'kicker' }, g.name, h('span', { class: 'count', text: g.offers.length })),
        h('div', { class: 'tiles' }, shown.map((o) => tile(o, shop.vbuck))));
      if (!open) sec.append(h('button', { type: 'button', class: 'btn ghost more', text: `Show all ${g.offers.length}`, onclick: () => { expanded.add(g.name); render(); } }));
      grid.append(sec);
    }
  }

  function saveFilters() { store.set('shopFilters', { kind: f.kind, sort: f.sort, wishOnly: f.wishOnly, hideOwned: f.hideOwned, newOnly: f.newOnly }); }

  function mount(el) {
    root = el;
    const kinds = h('select', { id: 'shopKind', 'aria-label': 'Item type', onchange: (e) => { f.kind = e.target.value; saveFilters(); render(); } },
      h('option', { value: 'all', text: 'All types' }), L.KINDS.map(([v, label]) => h('option', { value: v, text: label })));
    kinds.value = f.kind;
    const sort = h('select', { id: 'shopSort', 'aria-label': 'Sort', onchange: (e) => { f.sort = e.target.value; saveFilters(); render(); } },
      [['shop', 'Shop order'], ['price-desc', 'Price: high to low'], ['price-asc', 'Price: low to high'], ['leaving', 'Leaving soonest'], ['name', 'Name A–Z']].map(([v, t]) => h('option', { value: v, text: t })));
    sort.value = f.sort;
    const chip = (key, label) => {
      const b = h('button', { type: 'button', class: 'chip', 'aria-pressed': String(f[key]), text: label, onclick: () => { f[key] = !f[key]; b.setAttribute('aria-pressed', String(f[key])); saveFilters(); render(); } });
      return b;
    };
    let qTimer;
    status = h('p', { class: 'shop-status', role: 'status' }, 'Loading today’s shop…');
    grid = h('div', { class: 'shop-grid' }, h('div', { class: 'skeleton-tiles' }, Array.from({ length: 12 }, () => h('span', { class: 'skeleton' }))));
    root.append(
      h('div', { class: 'view-head' },
        h('div', {}, h('h1', { text: 'Item Shop' }), status),
        h('button', { type: 'button', class: 'btn ghost', text: 'Refresh', onclick: () => refresh(true) })),
      h('div', { class: 'toolbar' },
        h('input', { type: 'search', id: 'shopSearch', placeholder: 'Search the shop…', 'aria-label': 'Search the shop', oninput: (e) => { clearTimeout(qTimer); qTimer = setTimeout(() => { f.q = e.target.value; render(); }, 120); } }),
        kinds, sort, chip('newOnly', 'New today'), chip('wishOnly', '♥ Wishlist'), chip('hideOwned', 'Hide owned')),
      grid);
    Hub.on('lists', () => { if (root && !root.hidden) render(); });
  }

  async function refresh(force) {
    try {
      const r = await Hub.loadShop(force);
      shop = r.value; stale = r.stale;
      render();
      if (force) toast('Shop updated');
    } catch (e) {
      put(grid, h('div', { class: 'error-box' }, h('p', { text: `Couldn't load the item shop. ${e.message}` }), h('button', { type: 'button', class: 'btn', text: 'Try again', onclick: () => refresh(true) })));
      status.textContent = 'The shop is not available right now.';
    }
  }

  Hub.views.shop = { title: 'Item Shop', mount, show: () => refresh(false), tile };
})();
