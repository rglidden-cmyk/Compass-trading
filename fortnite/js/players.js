/* Leaderboard: your stats and your friends', side by side (fortnite-api.com, with your own free key). */
(function () {
  'use strict';
  const { put, L, h, store, fmt, toast } = window.Hub;
  const PLATFORMS = [['epic', 'Epic'], ['psn', 'PlayStation'], ['xbl', 'Xbox']];
  const COLS = [
    ['level', 'Level'], ['wins', 'Wins'], ['winRate', 'Win %'], ['kd', 'K/D'], ['kills', 'Kills'],
    ['matches', 'Matches'], ['top10', 'Top 10'], ['killsPerMatch', 'Kills / match'], ['minutes', 'Hours'],
  ];

  let root, body, players = store.get('players', []);
  const results = new Map(); // key → { stats, error, loading, stale }
  let tw = store.get('statsWindow', 'season');
  let sort = store.get('statsSort', { key: 'wins', dir: 'desc' });
  let selected = null;

  // Once a lookup has told us the Epic account id, the player is looked up by id: renames don't break tracking.
  const keyOf = (p, w = tw) => (p.id ? `id:${p.id}:${w}` : `${p.platform}:${p.name.toLowerCase()}:${w}`);
  const isId = (v) => typeof v === 'string' && /^[0-9a-f]{32}$/i.test(v);
  const pics = new Map(); // key → { url, loading, error }
  const apiKey = () => (Hub.settings().apiKey || '').trim();
  const savePlayers = () => store.set('players', players);

  async function fetchOne(p, force) {
    const k = keyOf(p);
    if (force) Hub.store.remove('cache:stats:' + k);
    results.set(k, { ...(results.get(k) || {}), loading: true, error: null });
    paint();
    try {
      const byId = !!p.id;
      const r = await Hub.load('stats:' + k, force ? 0 : 30 * 60 * 1000, async () => {
        const path = byId ? `/v2/stats/br/v2/${encodeURIComponent(p.id)}?timeWindow=${tw}`
          : `/v2/stats/br/v2?name=${encodeURIComponent(p.name)}&accountType=${p.platform}&timeWindow=${tw}`;
        return L.normalizeStats(await Hub.api(path, { key: apiKey() }));
      });
      const entry = { stats: r.value, stale: r.stale, loading: false, error: r.stale ? r.error.message : null };
      results.set(k, entry);
      let changed = false;
      if (!p.id && isId(r.value.id)) { p.id = r.value.id.toLowerCase(); changed = true; }
      // Keep the exact capitalisation Epic uses; follow an Epic rename once we track by id.
      const n = r.value.name;
      if (n && n !== p.name && (n.toLowerCase() === p.name.toLowerCase() || (byId && p.platform === 'epic'))) { p.name = n; changed = true; }
      if (changed) {
        const k2 = keyOf(p);
        if (k2 !== k) { results.set(k2, entry); const hit = store.get('cache:stats:' + k, null); if (hit) store.set('cache:stats:' + k2, hit); }
        savePlayers();
      }
    } catch (e) {
      const msg = e.status === 403 ? 'Stats are private (turn on "Show on career leaderboard" in game settings).'
        : e.status === 404 ? 'No player with that name on this platform.'
          : e.status === 401 ? 'Your API key was not accepted. Check it in Settings.'
            : e.message;
      results.set(k, { stats: null, loading: false, error: msg });
    }
    paint();
  }

  async function fetchAll(force) {
    if (!apiKey()) { paint(); return; }
    for (const p of players.slice()) {
      const k = keyOf(p);
      const had = results.get(k);
      if (!force && had && had.stats && !had.stale) continue;
      await fetchOne(p, force);
      await new Promise((r) => setTimeout(r, 250)); // be gentle with the free API
    }
  }

  function addPlayer(name, platform) {
    name = name.trim();
    if (!name) return;
    if (players.some((p) => p.name.toLowerCase() === name.toLowerCase() && p.platform === platform)) { toast(`${name} is already on your leaderboard`); return; }
    const p = { name, platform, me: players.length === 0 };
    players.push(p);
    savePlayers();
    paint();
    if (apiKey()) fetchOne(p, false);
  }

  function removePlayer(p) {
    players = players.filter((x) => x !== p);
    if (p.me && players[0]) players[0].me = true;
    if (selected === p) selected = null;
    savePlayers();
    paint();
  }

  function setMe(p) { for (const x of players) x.me = x === p; savePlayers(); paint(); Hub.emit('players'); }

  function cell(o, key) {
    if (!o) return '—';
    const v = o[key];
    if (key === 'winRate') return v == null ? '—' : `${v.toFixed(1)}%`;
    if (key === 'kd' || key === 'killsPerMatch') return v == null ? '—' : v.toFixed(2);
    if (key === 'minutes') return fmt(Math.round(v / 60));
    return fmt(v);
  }

  function keyCard() {
    const input = h('input', { type: 'password', id: 'lbKey', placeholder: 'Paste your API key', autocomplete: 'off', 'aria-label': 'fortnite-api.com API key' });
    return h('div', { class: 'card setup' },
      h('h2', { text: 'One step to see stats' }),
      h('p', { text: 'Player stats come from fortnite-api.com, which needs a free key:' }),
      h('ol', {},
        h('li', {}, 'Open ', h('a', { href: 'https://dash.fortnite-api.com/', target: '_blank', rel: 'noopener noreferrer', text: 'dash.fortnite-api.com ↗' }), ' and sign in.'),
        h('li', { text: 'Copy your API key.' }),
        h('li', { text: 'Paste it here. It is saved only in this browser.' })),
      h('form', { class: 'inline-form', onsubmit: (e) => { e.preventDefault(); if (!input.value.trim()) return; Hub.saveSettings({ apiKey: input.value.trim() }); toast('API key saved'); paint(); fetchAll(true); } },
        input, h('button', { type: 'submit', class: 'btn primary', text: 'Save key' })),
      h('p', { class: 'muted small', text: 'The item shop, map, news and item search work without a key.' }));
  }

  function detail(p) {
    const r = results.get(keyOf(p));
    const st = r && r.stats;
    if (!st) return null;
    const modes = [['overall', 'All modes'], ['solo', 'Solo'], ['duo', 'Duos'], ['trio', 'Trios'], ['squad', 'Squads']].filter(([k]) => st[k]);
    return h('section', { class: 'card player-detail', 'aria-label': `${st.name || p.name} by mode` },
      h('div', { class: 'pd-head' },
        h('h2', { text: st.name || p.name }),
        st.level != null ? h('span', { class: 'level' }, `Level ${st.level}`, h('span', { class: 'bar', style: { '--p': `${Math.min(100, st.progress || 0)}%` }, 'aria-hidden': 'true' })) : null,
        h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Close', text: '✕', onclick: () => { selected = null; paint(); } })),
      h('div', { class: 'mode-cards' }, modes.map(([k, label]) => {
        const o = st[k];
        return h('div', { class: 'mode-card' }, h('h3', { text: label }), h('dl', { class: 'kv' },
          ['wins', 'winRate', 'kd', 'kills', 'matches', 'top10'].flatMap((c) => [h('dt', { text: COLS.find((x) => x[0] === c)[1] }), h('dd', { text: cell(o, c) })])));
      })),
      p.id ? statsPicture(p, st.name || p.name) : null);
  }

  /** fortnite-api.com can draw a stats card picture (image=all); fetched only when asked for. */
  function statsPicture(p, name) {
    const k = keyOf(p), pic = pics.get(k) || {};
    const load = async () => {
      pics.set(k, { loading: true });
      paint();
      try {
        const resp = await Hub.api(`/v2/stats/br/v2/${encodeURIComponent(p.id)}?timeWindow=${tw}&image=all`, { key: apiKey(), timeout: 30000 });
        const url = L.safeUrl(resp && resp.data && resp.data.image);
        pics.set(k, url ? { url } : { error: 'No picture came back for this player.' });
      } catch (e) { pics.set(k, { error: e.message }); }
      paint();
    };
    if (pic.url) {
      return h('a', { class: 'stats-pic-link', href: pic.url, target: '_blank', rel: 'noopener noreferrer', title: 'Open the full-size picture' },
        h('img', { class: 'stats-pic', src: pic.url, alt: `Stats card for ${name} (${tw === 'season' ? 'this season' : 'lifetime'})`, loading: 'lazy', referrerpolicy: 'no-referrer',
          onerror: () => { pics.set(k, { error: 'The stats picture did not load. Try again in a minute.' }); paint(); } }));
    }
    return h('div', { class: 'btn-row' },
      h('button', { type: 'button', class: 'btn ghost', text: pic.loading ? 'Drawing the stats picture…' : 'Show stats picture', disabled: !!pic.loading || !apiKey(), onclick: load }),
      pic.error ? h('span', { class: 'row-error', text: pic.error }) : null);
  }

  function paint() {
    if (!body) return;
    const rows = L.rankPlayers(players.map((p) => ({ name: p.name, p, stats: (results.get(keyOf(p)) || {}).stats || null })), sort.key, sort.dir);
    const head = (k, label) => {
      const active = sort.key === k;
      return h('th', { scope: 'col', 'aria-sort': active ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none' },
        h('button', { type: 'button', class: 'th-btn', onclick: () => { sort = { key: k, dir: active && sort.dir === 'desc' ? 'asc' : 'desc' }; store.set('statsSort', sort); paint(); } }, label, active ? (sort.dir === 'asc' ? ' ▲' : ' ▼') : ''));
    };
    const table = players.length ? h('div', { class: 'table-wrap' }, h('table', { class: 'board' },
      h('thead', {}, h('tr', {}, h('th', { scope: 'col', text: '#' }), head('name', 'Player'), COLS.map(([k, l]) => head(k, l)), h('th', { scope: 'col' }, h('span', { class: 'sr', text: 'Actions' })))),
      h('tbody', {}, rows.map((row, i) => {
        const p = row.p, r = results.get(keyOf(p)) || {};
        const o = row.stats && row.stats.overall;
        return h('tr', { class: p.me ? 'me' : '' },
          h('td', { class: 'rank', text: row.stats ? i + 1 : '' }),
          h('th', { scope: 'row' },
            h('button', { type: 'button', class: 'linkish', text: p.name, 'aria-label': `Show ${p.name} by mode`, onclick: () => { selected = p; paint(); } }),
            p.me ? h('span', { class: 'you', text: 'You' }) : null,
            h('span', { class: 'muted small', text: ' ' + (PLATFORMS.find((x) => x[0] === p.platform) || ['', ''])[1] }),
            r.loading ? h('span', { class: 'muted small', text: ' · loading…' }) : null,
            r.error ? h('span', { class: 'row-error', text: r.error }) : null),
          COLS.map(([k]) => h('td', { class: 'num', text: k === 'level' ? fmt(row.stats && row.stats.level) : cell(o, k) })),
          h('td', { class: 'actions' }, h('div', {},
            p.me ? null : h('button', { type: 'button', class: 'mini', text: 'This is me', onclick: () => setMe(p) }),
            h('button', { type: 'button', class: 'mini', 'aria-label': `Refresh ${p.name}`, text: '↻', disabled: !apiKey(), onclick: () => fetchOne(p, true) }),
            h('button', { type: 'button', class: 'mini', 'aria-label': `Remove ${p.name}`, text: '✕', onclick: () => removePlayer(p) }))));
      })))) : h('p', { class: 'empty', text: 'Add yourself first, then the friends you play with.' });

    const nameIn = h('input', { id: 'lbName', placeholder: 'Epic display name', 'aria-label': 'Player name', maxlength: 40, autocomplete: 'off' });
    const platIn = h('select', { id: 'lbPlatform', 'aria-label': 'Platform' }, PLATFORMS.map(([v, t]) => h('option', { value: v, text: t })));
    put(body,
      apiKey() ? null : keyCard(),
      h('div', { class: 'toolbar' },
        h('form', { class: 'inline-form', onsubmit: (e) => { e.preventDefault(); addPlayer(nameIn.value, platIn.value); nameIn.value = ''; } },
          nameIn, platIn, h('button', { type: 'submit', class: 'btn primary', text: 'Add player' })),
        h('span', { class: 'grow' }),
        h('div', { class: 'seg', role: 'group', 'aria-label': 'Time window' },
          [['season', 'This season'], ['lifetime', 'Lifetime']].map(([v, t]) => h('button', { type: 'button', 'aria-pressed': String(tw === v), text: t, onclick: () => { tw = v; store.set('statsWindow', tw); paint(); fetchAll(false); } }))),
        h('button', { type: 'button', class: 'btn ghost', text: 'Refresh all', disabled: !apiKey() || !players.length, onclick: () => fetchAll(true) })),
      table,
      selected && players.includes(selected) ? detail(selected) : null);
  }

  function mount(el) {
    root = el;
    body = h('div', {});
    root.append(h('div', { class: 'view-head' }, h('div', {}, h('h1', { text: 'Leaderboard' }), h('p', { class: 'muted', text: 'You and your friends, ranked. Click a column to sort, a name for the per-mode breakdown.' }))), body);
    paint();
    fetchAll(false);
    Hub.on('settings', () => { paint(); fetchAll(false); });
    Hub.on('data', () => { players = store.get('players', []); paint(); });
  }

  /** The player marked "This is me", with cached stats if there are any (for the home page). */
  function me() {
    const p = players.find((x) => x.me);
    if (!p) return null;
    const hit = store.get('cache:stats:' + keyOf(p, 'season'), null);
    return { name: p.name, stats: hit ? hit.value : null };
  }

  Hub.views.stats = { title: 'Leaderboard', mount, show: () => { players = store.get('players', []); paint(); fetchAll(false); }, me };
})();
