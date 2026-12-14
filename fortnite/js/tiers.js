/* Tier lists: rank anything (weapons, drop spots, skins). Drag and drop, or tap an item then tap a row. */
(function () {
  'use strict';
  const { put, L, h, img, store, toast } = window.Hub;

  let root, body, lists = (store.get('tiers', []) || []).map(L.cleanTierList).filter(Boolean);
  let current = store.get('tierCurrent', '');
  let picked = null; // item id chosen by tap, waiting for a row
  let dragId = null;

  const save = () => { store.set('tiers', lists); store.set('tierCurrent', current); };
  const list = () => lists.find((l) => l.id === current) || lists[0] || null;

  /** Ready-made starting points, filled from your own hub. */
  const PRESETS = [
    ['blank', 'Blank list', () => []],
    ['spots', 'Your landing spots', () => {
      const names = new Set((Hub.games ? Hub.games() : []).map((g) => g.spot).filter(Boolean));
      const map = Hub.store.get('cache:map', null);
      if (names.size < 4 && map && map.value) for (const n of map.value.names.slice(0, 24)) names.add(n);
      return [...names].map((name) => ({ name }));
    }],
    ['wish', 'Your wishlist', () => Object.values(Hub.lists.wish).map((v) => ({ name: v.name, image: v.image }))],
    ['owned', 'Your locker', () => Object.values(Hub.lists.owned).map((v) => ({ name: v.name, image: v.image }))],
    ['shop', "Today's shop outfits", () => {
      const shop = Hub.shopNow && Hub.shopNow();
      return shop ? shop.offers.filter((o) => o.kind === 'outfit').map((o) => ({ name: o.name, image: o.items[0].icon || o.image })) : [];
    }],
  ];

  function createList(presetId) {
    const preset = PRESETS.find((p) => p[0] === presetId) || PRESETS[0];
    const items = preset[2]();
    const name = window.prompt('Name your tier list', presetId === 'blank' ? 'Weapons' : preset[1].replace(/^Your /, 'My ').replace("Today's", 'Shop'));
    if (name === null) return;
    const l = L.newTierList(name, items);
    lists.push(l); current = l.id; picked = null; save(); paint();
    toast(items.length ? `Tier list made with ${items.length} items to rank` : 'Tier list made: add items below');
  }

  function move(id, dest, before) {
    const l = list();
    if (!l || !l.items[id]) return;
    L.moveTierItem(l, id, dest, before);
    picked = null; save(); paint();
  }

  function chip(l, id) {
    const it = l.items[id];
    const c = h('button', {
      type: 'button', class: `tchip${picked === id ? ' picked' : ''}`, draggable: 'true', dataset: { id },
      'aria-pressed': String(picked === id), 'aria-label': `${it.name}${picked === id ? ', picked: choose a row to move it' : ''}`,
      onclick: (e) => { e.stopPropagation(); picked = picked === id ? null : id; paint(); },
    }, it.image ? img(it.image, '') : null, h('span', { text: it.name }));
    c.addEventListener('dragstart', (e) => { dragId = id; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', id); c.classList.add('dragging'); });
    c.addEventListener('dragend', () => { dragId = null; c.classList.remove('dragging'); });
    c.addEventListener('dragover', (e) => { if (dragId && dragId !== id) { e.preventDefault(); e.stopPropagation(); c.classList.add('before'); } });
    c.addEventListener('dragleave', () => c.classList.remove('before'));
    c.addEventListener('drop', (e) => {
      e.preventDefault(); e.stopPropagation(); c.classList.remove('before');
      const from = dragId || e.dataTransfer.getData('text/plain');
      const zone = c.closest('[data-dest]');
      if (from && zone) move(from, zone.dataset.dest === 'pool' ? 'pool' : Number(zone.dataset.dest), id);
    });
    return c;
  }

  function zone(l, dest, ids, label) {
    const z = h('div', { class: 'tzone', dataset: { dest: String(dest) } }, ids.map((id) => chip(l, id)),
      picked && !ids.includes(picked) ? h('button', { type: 'button', class: 'move-here', text: `Move here`, 'aria-label': `Move ${l.items[picked].name} to ${label}`, onclick: () => move(picked, dest) }) : null,
      !ids.length && !picked ? h('span', { class: 'tzone-empty', 'aria-hidden': 'true', text: dest === 'pool' ? 'Everything is ranked' : '' }) : null);
    z.addEventListener('dragover', (e) => { if (dragId) { e.preventDefault(); z.classList.add('over'); } });
    z.addEventListener('dragleave', (e) => { if (!z.contains(e.relatedTarget)) z.classList.remove('over'); });
    z.addEventListener('drop', (e) => {
      e.preventDefault(); z.classList.remove('over');
      const from = dragId || e.dataTransfer.getData('text/plain');
      if (from) move(from, dest);
    });
    return z;
  }

  function paint() {
    if (!body) return;
    const l = list();
    if (l) current = l.id;
    const presetSel = h('select', { 'aria-label': 'Start a new tier list from', onchange: (e) => { if (e.target.value) createList(e.target.value); e.target.value = ''; } },
      h('option', { value: '', text: '+ New tier list…' }), PRESETS.map(([v, t]) => h('option', { value: v, text: t })));
    const top = h('div', { class: 'toolbar' },
      lists.length ? h('select', { 'aria-label': 'Tier list', onchange: (e) => { current = e.target.value; picked = null; save(); paint(); } },
        lists.map((x) => h('option', { value: x.id, text: x.name, selected: x.id === current }))) : null,
      presetSel,
      h('span', { class: 'grow' }),
      l ? h('button', { type: 'button', class: 'btn ghost', text: 'Rename', onclick: () => { const n = window.prompt('Rename tier list', l.name); if (n && n.trim()) { l.name = n.trim().slice(0, 40); save(); paint(); } } }) : null,
      l ? h('button', { type: 'button', class: 'btn ghost', text: 'Unrank all', onclick: () => { if (window.confirm('Move every item back to Unranked?')) { L.resetTierList(l); save(); paint(); } } }) : null,
      l ? h('button', { type: 'button', class: 'btn ghost danger-text', text: 'Delete list', onclick: () => { if (window.confirm(`Delete "${l.name}"?`)) { lists = lists.filter((x) => x !== l); current = lists[0] ? lists[0].id : ''; save(); paint(); } } }) : null);

    if (!l) {
      put(body, top, h('div', { class: 'card empty-card' },
        h('h2', { text: 'Make your first tier list' }),
        h('p', { class: 'muted', text: 'Rank weapons, landing spots or skins from S to F. Start blank, or from your drop spots, wishlist, locker or today’s shop.' }),
        h('div', { class: 'preset-row' }, PRESETS.map(([v, t]) => h('button', { type: 'button', class: 'btn', text: t, onclick: () => createList(v) })))));
      return;
    }

    const addIn = h('input', { placeholder: 'Add an item (e.g. a weapon)…', 'aria-label': 'New item name', maxlength: 40 });
    put(body, top,
      picked ? h('p', { class: 'pick-hint', role: 'status' }, `Picked “${l.items[picked].name}”. Choose a row, or `,
        h('button', { type: 'button', class: 'linkish', text: 'remove it', onclick: () => { L.removeTierItem(l, picked); picked = null; save(); paint(); } }), '.') : h('p', { class: 'muted small', text: 'Drag items between rows, or tap an item and then tap “Move here”.' }),
      h('div', { class: 'tierboard', role: 'list', 'aria-label': l.name },
        l.tiers.map((t, i) => h('div', { class: 'trow', role: 'listitem' },
          h('div', { class: 'tlabel', style: { background: t.color }, text: t.label }),
          zone(l, i, t.items, `tier ${t.label}`)))),
      h('div', { class: 'pool' },
        h('h2', { class: 'kicker', text: `Unranked (${l.pool.length})` }),
        zone(l, 'pool', l.pool, 'Unranked'),
        h('form', { class: 'inline-form', onsubmit: (e) => { e.preventDefault(); const id = L.addTierItem(l, { name: addIn.value }); if (id) { addIn.value = ''; save(); paint(); body.querySelector('.pool input').focus(); } } },
          addIn, h('button', { type: 'submit', class: 'btn primary', text: 'Add' }))));
  }

  function mount(el) {
    root = el;
    body = h('div', {});
    root.append(h('div', { class: 'view-head' }, h('div', {}, h('h1', { text: 'Tier list' }), h('p', { class: 'muted', text: 'Your rankings, saved in this browser.' }))), body);
    root.addEventListener('keydown', (e) => { if (e.key === 'Escape' && picked) { picked = null; paint(); } });
    paint();
    Hub.on('data', () => { lists = (store.get('tiers', []) || []).map(L.cleanTierList).filter(Boolean); current = ''; paint(); });
  }

  Hub.views.tiers = { title: 'Tier list', mount, show: () => paint() };
})();
