/* Fortnite Hub app: the tabs, the home page, news, settings and backups. Loaded last. */
(function () {
  'use strict';
  const { put, L, h, img, store, fmt, toast, load } = window.Hub;

  /* ---------- Settings ---------- */

  let settings = Object.assign({ name: '', apiKey: '', citoKey: '', afKey: '' }, store.get('settings', {}));
  Hub.settings = () => settings;
  Hub.openSettings = (focusId) => { buildSettings(); const el = focusId && document.getElementById(focusId); if (el) el.focus(); };
  Hub.saveSettings = (patch) => { settings = Object.assign({}, settings, patch); store.set('settings', settings); paintBrand(); Hub.emit('settings'); };
  const brandName = () => (settings.name ? `${settings.name}'s Hub` : 'My Fortnite Hub');
  function paintBrand() {
    const b = document.getElementById('brand');
    if (b) b.textContent = brandName();
    const v = VIEWS[current];
    document.title = v && current !== 'home' ? `${v.title} · ${brandName()}` : brandName();
  }

  /* ---------- Today's shop, shared with the other tabs ---------- */

  let lastShop = null;
  const baseLoadShop = Hub.loadShop;
  Hub.loadShop = (force) => baseLoadShop(force).then((r) => { lastShop = r.value; Hub.emit('shop', r.value); return r; });
  Hub.shopNow = () => lastShop || (store.get('cache:shop', null) || {}).value || null;

  /* ---------- Home ---------- */

  function card(title, link, ...kids) {
    return h('section', { class: 'card home-card', 'aria-label': title },
      h('div', { class: 'card-head' }, h('h2', { text: title }), link ? h('a', { href: link[0], class: 'more-link', text: link[1] }) : null), ...kids);
  }
  const stat = (label, value) => h('div', { class: 'stat' }, h('span', { class: 'stat-v', text: value }), h('span', { class: 'stat-l', text: label }));

  function homeShop(el) {
    const shop = Hub.shopNow();
    if (!shop) { put(el, h('p', { class: 'muted', text: 'Loading today’s shop…' })); return; }
    const wish = L.wishlistInShop(shop.offers, Hub.ids('wish'));
    const fresh = shop.offers.filter((o) => o.isNew).sort((a, b) => b.price - a.price);
    const pick = (wish.offers.length ? wish.offers : []).concat(fresh.filter((o) => !wish.offers.includes(o))).slice(0, 6);
    put(el,
      h('div', { class: 'stats-row' }, stat('offers today', fmt(shop.offers.length)), stat('new today', fmt(fresh.length)), stat('wishlist in shop', fmt(wish.items))),
      wish.items ? h('p', { class: 'hit-banner' }, `♥ Your wishlist is in the shop: ${wish.items} item${wish.items === 1 ? '' : 's'} for `, Hub.price(wish.total)) : null,
      pick.length ? h('div', { class: 'tiles mini' }, pick.map((o) => Hub.views.shop.tile(o, shop.vbuck))) : null);
  }

  function homeDrops() {
    const games = Hub.games ? Hub.games() : [];
    const sum = L.summarize(games);
    const week = L.summarize(L.filterGames(games, { days: 7 }, Date.now()));
    if (!games.length) return [h('p', { class: 'muted', text: 'Log your games on the drop map to see your best landing spots, win rate and average placement.' }), h('a', { class: 'btn primary', href: '#drops', text: 'Open the drop map' })];
    return [
      h('div', { class: 'stats-row' }, stat('games', fmt(sum.games)), stat('wins', fmt(sum.wins)), stat('avg. placement', '#' + sum.avgPlace), stat('avg. elims', fmt(sum.avgKills))),
      h('p', { class: 'muted', text: `${sum.bestSpot ? `Best spot: ${sum.bestSpot.spot} (avg #${sum.bestSpot.avgPlace} over ${sum.bestSpot.games} game${sum.bestSpot.games === 1 ? '' : 's'}). ` : ''}Last 7 days: ${week.games} game${week.games === 1 ? '' : 's'}, ${week.wins} win${week.wins === 1 ? '' : 's'}.` }),
    ];
  }

  function homeMe() {
    const me = Hub.views.stats.me();
    if (!me) return [h('p', { class: 'muted', text: 'Add yourself on the leaderboard to see your season here.' }), h('a', { class: 'btn', href: '#stats', text: 'Set up the leaderboard' })];
    const o = me.stats && me.stats.overall;
    if (!o) return [h('p', { class: 'muted', text: `${me.name}: open the leaderboard to load your stats.` })];
    return [h('p', { class: 'muted', text: `${me.stats.name || me.name}${me.stats.level != null ? ` · level ${me.stats.level}` : ''} · this season` }),
      h('div', { class: 'stats-row' }, stat('wins', fmt(o.wins)), stat('win rate', `${o.winRate.toFixed(1)}%`), stat('K/D', o.kd.toFixed(2)), stat('matches', fmt(o.matches)))];
  }

  function homeNews(el) {
    Hub.loadNews().then((r) => {
      const list = r.value.slice(0, 3);
      put(el, list.length ? h('ul', { class: 'news-mini' }, list.map((n) => h('li', {}, img(n.image, ''), h('div', {}, h('b', { text: n.title }), h('span', { class: 'muted small', text: n.body.slice(0, 110) + (n.body.length > 110 ? '…' : '') }))))) : h('p', { class: 'muted', text: 'No news right now.' }));
    }).catch((e) => put(el, h('p', { class: 'muted', text: `News is unavailable. ${e.message}` })));
  }

  /** "Fortnite v44.00 · updated Dec 5 · Season ends in 23d 4h" (the season needs an api-fortnite.com key). */
  const loadSeason = () => load('season', 12 * 3600 * 1000, async () => L.normalizeSeason(await Hub.apiFn('/api/v1/season', settings.afKey.trim())));
  function homeMeta(el) {
    let version = null, season = null;
    const draw = () => {
      const parts = [];
      if (version) parts.push(`Fortnite v${version.version}${version.updated ? ` · updated ${Hub.fmtDate(version.updated).replace(/,? \d{4}$/, '')}` : ''}`);
      if (season && Date.parse(season.end) > Date.now()) parts.push(`${season.number ? `Season ${season.number}` : 'This season'} ends in ${L.fmtDuration(Date.parse(season.end) - Date.now())}`);
      el.textContent = parts.join(' · ');
    };
    Hub.loadVersion().then((r) => { version = r.value; draw(); }).catch(() => {});
    if (settings.afKey.trim()) loadSeason().then((r) => { season = r.value; draw(); }).catch(() => {});
  }

  const home = {
    title: 'Home',
    mount(el) { this.el = el; },
    show() {
      const shopBox = h('div', {}), newsBox = h('div', {}, h('p', { class: 'muted', text: 'Loading news…' }));
      const metaBox = h('p', { class: 'muted small hero-meta' }), cupsBox = h('div', {});
      const today = new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });
      put(this.el,
        h('div', { class: 'hero' },
          h('div', {}, h('h1', { text: brandName() }), h('p', { class: 'muted', text: today }), metaBox),
          h('div', { class: 'reset-clock', 'aria-label': 'Time until the next item shop' }, h('span', { class: 'muted small', text: 'New shop in' }), h('b', { dataset: { countdown: 'reset' }, text: L.fmtDuration(L.msToReset(Date.now())) }))),
        h('div', { class: 'home-grid' },
          card("Today's shop", ['#shop', 'Open the shop →'], shopBox),
          card('Your drops', ['#drops', 'Drop map →'], ...homeDrops()),
          card('Your season', ['#stats', 'Leaderboard →'], ...homeMe()),
          card('Tournaments', ['#cups', 'Tournaments →'], cupsBox),
          card('News', ['#news', 'All news →'], newsBox)));
      homeShop(shopBox);
      Hub.loadShop().then(() => { if (current === 'home') homeShop(shopBox); }).catch((e) => put(shopBox, h('p', { class: 'muted', text: `The shop is unavailable. ${e.message}` })));
      homeNews(newsBox);
      homeMeta(metaBox);
      Hub.views.cups.home(cupsBox);
    },
  };

  /* ---------- News ---------- */

  const news = {
    title: 'News',
    mount(el) {
      this.el = el;
      this.body = h('div', { class: 'news-grid' }, Array.from({ length: 3 }, () => h('span', { class: 'skeleton tall' })));
      el.append(h('div', { class: 'view-head' }, h('div', {}, h('h1', { text: 'News' }), h('p', { class: 'muted', text: 'What Epic is showing in game right now.' }))), this.body);
    },
    show() {
      Hub.loadNews().then((r) => {
        put(this.body, ...(r.value.length ? r.value.map((n) => h('article', { class: 'card news-card' }, img(n.image, ''), h('div', { class: 'news-text' }, h('h2', { text: n.title }), h('p', { text: n.body })))) : [h('p', { class: 'empty', text: 'No news right now.' })]));
      }).catch((e) => put(this.body, h('div', { class: 'error-box' }, h('p', { text: `Couldn't load the news. ${e.message}` }))));
    },
  };

  /* ---------- Settings dialog and backups ---------- */

  function exportData() {
    const data = {
      app: 'fortnite-hub', version: 1, exportedAt: new Date().toISOString(),
      games: store.get('games', []), wish: Hub.lists.wish, owned: Hub.lists.owned,
      players: store.get('players', []), tiers: store.get('tiers', []), settings: { name: settings.name },
    };
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
    const a = h('a', { href: url, download: `fortnite-hub-backup-${new Date().toISOString().slice(0, 10)}.json` });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    toast('Backup downloaded (your API keys are not in it)');
  }

  async function importData(file) {
    try {
      const b = L.cleanBackup(JSON.parse(await file.text()), Date.now());
      const summary = `${b.games.length} games, ${Object.keys(b.wish).length} wishlist items, ${Object.keys(b.owned).length} locker items, ${b.players.length} players and ${b.tiers.length} tier lists`;
      if (!window.confirm(`Replace what's in this hub with the backup (${summary})?`)) return;
      store.set('games', b.games); store.set('wish', b.wish); store.set('owned', b.owned);
      store.set('players', b.players); store.set('tiers', b.tiers);
      store.set('settings', Object.assign({}, settings, { name: b.settings.name || settings.name }));
      location.reload();
    } catch (e) {
      toast(e instanceof SyntaxError ? 'That file is not valid JSON.' : e.message);
    }
  }

  function buildSettings() {
    const dlg = document.getElementById('settingsDialog');
    const body = dlg.querySelector('.dlg-body');
    const nameIn = h('input', { id: 'sName', maxlength: 24, value: settings.name, placeholder: 'Your name', autocomplete: 'nickname' });
    const keyField = (id, label, value, placeholder, ...help) => {
      const input = h('input', { id, type: 'password', value, placeholder, autocomplete: 'off', spellcheck: 'false' });
      const field = h('label', { class: 'field', for: id }, h('span', { text: label }),
        h('span', { class: 'key-row' }, input, h('button', { type: 'button', class: 'btn ghost', text: 'Show', 'aria-label': `Show ${label}`, onclick: (e) => { const show = input.type === 'password'; input.type = show ? 'text' : 'password'; e.target.textContent = show ? 'Hide' : 'Show'; } })),
        h('span', { class: 'muted small' }, ...help));
      return { input, field };
    };
    const link = (href, text) => h('a', { href, target: '_blank', rel: 'noopener noreferrer', text });
    const key1 = keyField('sKey', 'fortnite-api.com key (player stats)', settings.apiKey, 'Paste your fortnite-api.com key', 'Free at ', link('https://dash.fortnite-api.com/', 'dash.fortnite-api.com ↗'), '.');
    const key2 = keyField('sCito', 'CitoAPI key (tournaments)', settings.citoKey, 'Paste your CitoAPI key (cito_…)', 'Free at ', link('https://citoapi.com/dashboard/', 'citoapi.com/dashboard ↗'), ' (500 requests a month on the free plan).');
    const key3 = keyField('sAf', 'api-fortnite.com key (season countdown, replay files)', settings.afKey, 'Paste your api-fortnite.com key', 'Free at ', link('https://api-fortnite.com', 'api-fortnite.com ↗'), '. A different service from fortnite-api.com.');
    const fileIn = h('input', { type: 'file', accept: 'application/json,.json', hidden: true, onchange: (e) => { if (e.target.files[0]) importData(e.target.files[0]); e.target.value = ''; } });
    put(body,
      h('h2', { id: 'settingsTitle', text: 'Settings' }),
      h('form', { class: 'settings-form', onsubmit: (e) => { e.preventDefault(); Hub.saveSettings({ name: nameIn.value.trim().slice(0, 24), apiKey: key1.input.value.trim(), citoKey: key2.input.value.trim(), afKey: key3.input.value.trim() }); dlg.close(); toast('Settings saved'); } },
        h('label', { class: 'field', for: 'sName' }, h('span', { text: 'Hub name' }), nameIn, h('span', { class: 'muted small', text: 'Shown as “Name’s Hub” at the top.' })),
        key1.field, key2.field, key3.field,
        h('p', { class: 'muted small', text: 'Keys are saved only in this browser, each one is only sent to its own service, and they are never put in a backup.' }),
        h('div', { class: 'gp-actions' }, h('span', { class: 'grow' }), h('button', { type: 'button', class: 'btn ghost', 'data-close': true, text: 'Cancel' }), h('button', { type: 'submit', class: 'btn primary', text: 'Save' }))),
      h('hr'),
      h('h3', { text: 'Your data' }),
      h('p', { class: 'muted small', text: 'Games, wishlist, locker, players and tier lists live in this browser only. Download a backup to move them to another device.' }),
      h('div', { class: 'btn-row' },
        h('button', { type: 'button', class: 'btn', text: 'Download backup', onclick: exportData }),
        h('button', { type: 'button', class: 'btn', text: 'Restore a backup…', onclick: () => fileIn.click() }), fileIn,
        h('button', { type: 'button', class: 'btn ghost', text: 'Refresh shop & news', onclick: () => { Hub.clearCache(); toast('Cached data cleared'); dlg.close(); route(true); } }),
        h('button', { type: 'button', class: 'btn danger', text: 'Delete everything', onclick: () => { if (window.confirm('Delete all your games, lists, players, tier lists and settings from this browser?')) { for (const k of store.keys()) store.remove(k); location.reload(); } } })),
      h('hr'),
      h('p', { class: 'muted small', text: 'Unofficial, fan-made hub. Not affiliated with or endorsed by Epic Games. Fortnite is a trademark of Epic Games, Inc. Game data and pictures from fortnite-api.com; tournaments from CitoAPI; seasons and replay parsing from api-fortnite.com.' }));
    Hub.openDialog(dlg);
    nameIn.focus();
  }

  /* ---------- Tabs ---------- */

  const VIEWS = { home, shop: Hub.views.shop, drops: Hub.views.drops, stats: Hub.views.stats, cups: Hub.views.cups, items: Hub.views.items, tiers: Hub.views.tiers, news };
  const mounted = new Set();
  let current = '';

  function route(force) {
    const id = (location.hash || '').replace(/^#\/?/, '') || 'home';
    const name = VIEWS[id] ? id : 'home';
    if (name === current && !force) return;
    const first = current === '';
    current = name;
    for (const key of Object.keys(VIEWS)) {
      const sec = document.getElementById('view-' + key);
      if (sec) sec.hidden = key !== name;
    }
    const sec = document.getElementById('view-' + name);
    if (!mounted.has(name)) { mounted.add(name); VIEWS[name].mount(sec); }
    if (VIEWS[name].show) VIEWS[name].show();
    document.querySelectorAll('.topnav a').forEach((a) => { if (a.dataset.view === name) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    document.body.dataset.view = name;
    paintBrand();
    if (!first) { const main = document.getElementById('main'); main.focus({ preventScroll: true }); window.scrollTo(0, 0); }
  }

  /* ---------- Clock: the shop resets at 00:00 UTC ---------- */

  let lastLeft = L.msToReset(Date.now());
  setInterval(() => {
    const left = L.msToReset(Date.now());
    const text = L.fmtDuration(left);
    document.querySelectorAll('[data-countdown=reset]').forEach((el) => { el.textContent = text; });
    if (left > lastLeft + 60000) {
      // A new day: fetch the new shop a little after the reset (the API needs a moment).
      setTimeout(() => Hub.loadShop(true).then(() => { if (current === 'shop' || current === 'home') route(true); }).catch(() => {}), 90 * 1000);
    }
    lastLeft = left;
  }, 1000);

  document.addEventListener('DOMContentLoaded', () => {
    document.getElementById('settingsBtn').addEventListener('click', buildSettings);
    window.addEventListener('hashchange', () => route(false));
    paintBrand();
    route(false);
    // Warm the shop for the home page and the wishlist banner.
    Hub.loadShop().catch(() => {});
  });
})();
