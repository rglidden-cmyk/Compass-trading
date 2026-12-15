/* Tournaments: live cups with their leaderboards, and the schedule (CitoAPI, with your own free key).
   CitoAPI's free plan allows 500 requests a month, so this page is careful with them: the schedule is fetched at
   most twice a day, and the live leaderboards only while the schedule says a cup is running (or on Refresh). */
(function () {
  'use strict';
  const { put, L, h, img, store, fmt, toast } = window.Hub;
  const SCHEDULE_TTL = 12 * 3600 * 1000;
  const LIVE_TTL = 10 * 60 * 1000;
  const TOP = 10;

  let root, body;
  let tab = store.get('cupTab', 'live');
  let region = store.get('cupRegion', null) || L.regionForTimeZone(timeZone());
  let schedule = null, live = null, scheduleErr = null, liveErr = null, loading = false, showLater = false;
  const expanded = new Set(); // windows showing all their rows
  const queries = new Map(); // window id → "find a player" text

  function timeZone() { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch { return ''; } }
  const key = () => (Hub.settings().citoKey || '').trim();
  const cachedValue = (name) => (store.get('cache:' + name, null) || {}).value || null;
  const regionName = (r) => (L.REGIONS.find((x) => x[0] === r) || [r, 'all regions'])[1];

  async function fetchCups(path) {
    const resp = await Hub.cito(path, key());
    const d = resp && resp.delayed;
    if (path.endsWith('/live')) store.set('citoDelay', d && Number.isFinite(d.delay_seconds) ? d.delay_seconds : 0);
    return L.normalizeCups(resp);
  }

  const loadSchedule = (force) => Hub.load('cups:schedule', force ? 0 : SCHEDULE_TTL, () => fetchCups('/fortnite/tournaments/upcoming'));

  /** Schedule first; then the live leaderboards only if something in your region is running. */
  async function refresh(force) {
    if (!key()) { paint(); return; }
    loading = true;
    paint();
    try {
      const r = await loadSchedule(force);
      schedule = r.value; scheduleErr = r.stale ? r.error : null;
    } catch (e) { scheduleErr = e; }
    const now = Date.now();
    const keyRejected = scheduleErr && (scheduleErr.status === 401 || scheduleErr.status === 403);
    if (!keyRejected && (force || !schedule || L.anyLiveCup(schedule, region, now))) {
      try {
        const r = await Hub.load('cups:live', force ? 0 : LIVE_TTL, () => fetchCups('/fortnite/tournaments/live'));
        live = r.value; liveErr = r.stale ? r.error : null;
      } catch (e) { liveErr = e; }
    } else {
      live = cachedValue('cups:live');
    }
    loading = false;
    paint();
    Hub.emit('cups');
  }

  const sentence = (m) => { const t = String(m || '').trim(); return t && !/[.!?]$/.test(t) ? t + '.' : t; };
  function explain(e) {
    if (!e) return '';
    if (e.status === 401 || e.status === 403) return `CitoAPI did not accept your key: ${sentence(e.message)} Check it in Settings.`;
    if (e.status === 429) return `CitoAPI says you have used your requests for now: ${sentence(e.message)}`;
    return sentence(e.message);
  }

  /* ---------- Pieces ---------- */

  const dayKey = (t) => { const d = new Date(t); return d.getFullYear() * 10000 + d.getMonth() * 100 + d.getDate(); };
  function dayLabel(t, now) {
    const tomorrow = new Date(now); tomorrow.setDate(tomorrow.getDate() + 1);
    if (dayKey(t) === dayKey(now)) return 'Today';
    if (dayKey(t) === dayKey(tomorrow.getTime())) return 'Tomorrow';
    return new Date(t).toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' });
  }
  const timeLabel = (t) => new Date(t).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });

  function statusChip(w, now) {
    const s = L.cupStatus(w, now);
    const text = s === 'live' ? 'Live' : s === 'done' ? 'Ended' : `in ${L.fmtDuration(w.start - now)}`;
    return h('span', { class: `status-chip ${s}`, text });
  }

  function quotaText() {
    const q = store.get('citoQuota', null);
    if (!q || !Number.isFinite(q.left)) return '';
    return q.limit ? `${fmt(q.left)} of ${fmt(q.limit)} CitoAPI requests left this month` : `${fmt(q.left)} CitoAPI requests left this month`;
  }

  function keyCard() {
    const input = h('input', { type: 'password', id: 'cupKey', placeholder: 'Paste your CitoAPI key', autocomplete: 'off', spellcheck: 'false', 'aria-label': 'CitoAPI key' });
    return h('div', { class: 'card setup' },
      h('h2', { text: 'One step to see tournaments' }),
      h('p', { text: 'Live cups, their leaderboards and the schedule come from CitoAPI, which needs a free key:' }),
      h('ol', {},
        h('li', {}, 'Open ', h('a', { href: 'https://citoapi.com/dashboard/', target: '_blank', rel: 'noopener noreferrer', text: 'citoapi.com/dashboard ↗' }), ' and sign in.'),
        h('li', { text: 'Copy your API key (it starts with cito_).' }),
        h('li', { text: 'Paste it here. It is saved only in this browser and only sent to CitoAPI.' })),
      h('form', { class: 'inline-form', onsubmit: (e) => { e.preventDefault(); if (!input.value.trim()) return; Hub.saveSettings({ citoKey: input.value.trim() }); toast('CitoAPI key saved'); } },
        input, h('button', { type: 'submit', class: 'btn primary', text: 'Save key' })),
      h('p', { class: 'muted small', text: 'The free plan allows 500 requests a month. This page loads the schedule at most twice a day and live leaderboards only while a cup is running, so normal use stays well inside that.' }));
  }

  /** Friends (from your Leaderboard) found in the live top 100s. */
  function friendsFound(wins) {
    const players = store.get('players', []).map((p) => ({ name: p.name, id: p.id }));
    return L.playersInCups(wins, players);
  }

  function placeChips(row) {
    return h('span', { class: 'places' }, row.games.map((g) => h('span', { class: `place-chip ${g.place ? L.placeClass(g.place) : 'rest'}`, title: `Game ${g.n}: ${g.place ? '#' + g.place : 'no placement'}, ${g.kills} elim${g.kills === 1 ? '' : 's'}${g.points ? `, ${g.points} pts` : ''}`, text: g.place ? '#' + g.place : '—' })));
  }

  function liveCard(w, now, mine) {
    const q = (queries.get(w.id) || '').trim().toLowerCase();
    const rows = w.leaderboard || [];
    const hasPoints = rows.some((r) => r.score > 0);
    const matches = q ? rows.filter((r) => r.team.some((t) => t.name.toLowerCase().includes(q))) : rows;
    const shown = q || expanded.has(w.id) ? matches : matches.slice(0, TOP);
    const mineSet = new Set(mine.filter((f) => f.window.id === w.id).map((f) => f.row));
    const search = h('input', { type: 'search', placeholder: 'Find a player', value: queries.get(w.id) || '', 'aria-label': `Find a player in ${w.name}`, maxlength: 40 });
    search.addEventListener('input', () => {
      queries.set(w.id, search.value);
      const pos = search.selectionStart;
      paint();
      const again = body.querySelector(`[data-cup="${CSS.escape(w.id)}"] input[type=search]`);
      if (again) { again.focus(); again.setSelectionRange(pos, pos); }
    });
    const table = rows.length ? h('div', { class: 'table-wrap' }, h('table', { class: 'board cup-board' },
      h('thead', {}, h('tr', {},
        h('th', { scope: 'col', text: '#' }), h('th', { scope: 'col', text: rows.some((r) => r.team.length > 1) ? 'Team' : 'Player' }),
        hasPoints ? h('th', { scope: 'col', text: 'Points' }) : null,
        h('th', { scope: 'col', text: 'Elims' }), h('th', { scope: 'col', text: 'Games' }), h('th', { scope: 'col', text: 'Wins' }),
        h('th', { scope: 'col', text: 'Placements' }))),
      h('tbody', {}, shown.map((r) => h('tr', { class: mineSet.has(r) ? 'me' : '' },
        h('td', { class: 'rank', text: r.rank || '' }),
        h('th', { scope: 'row', class: 'team' }, r.team.map((t, i) => [i ? h('span', { class: 'muted', text: ' · ' }) : null, h('span', { text: t.name })])),
        hasPoints ? h('td', { class: 'num', text: fmt(r.score) }) : null,
        h('td', { class: 'num', text: fmt(r.kills) }), h('td', { class: 'num', text: fmt(r.matches) }), h('td', { class: 'num', text: fmt(r.wins) }),
        h('td', { class: 'places-cell' }, placeChips(r))))))) : h('p', { class: 'muted', text: 'The leaderboard for this round has not loaded yet. Press Refresh to load it.' });
    return h('article', { class: 'card cup-card', dataset: { cup: w.id }, style: { '--c1': w.color, '--c2': w.color2 } },
      h('div', { class: 'cup-head' },
        img(w.image, '', 'cup-art'),
        h('div', { class: 'cup-title' },
          h('h2', { text: w.name }),
          h('p', { class: 'muted', text: [w.round, w.regions.join(' · '), `ends in ${L.fmtDuration(w.end - now)}`].filter(Boolean).join(' · ') })),
        statusChip(w, now)),
      rows.length ? h('div', { class: 'cup-tools' }, search,
        h('span', { class: 'muted small', text: q ? `${matches.length} match${matches.length === 1 ? '' : 'es'} in the top ${rows.length}` : `Top ${rows.length}${w.teams > rows.length ? ` of ${fmt(w.teams)}` : ''}` })) : null,
      q && !matches.length ? h('p', { class: 'muted', text: `Nobody called “${queries.get(w.id).trim()}” in the top ${rows.length}.` }) : table,
      !q && rows.length > TOP ? h('button', { type: 'button', class: 'btn ghost more', text: expanded.has(w.id) ? 'Show the top 10' : `Show all ${rows.length}`, onclick: () => { if (expanded.has(w.id)) expanded.delete(w.id); else expanded.add(w.id); paint(); } }) : null);
  }

  function liveTab(now) {
    const sched = schedule || cachedValue('cups:schedule') || [];
    const running = L.upcomingCups(sched, region, now).filter((w) => L.cupStatus(w, now) === 'live');
    const boards = L.withSchedule(L.upcomingCups(live || [], region, now).filter((w) => L.cupStatus(w, now) === 'live'), sched);
    // Prefer the window with its leaderboard; fall back to the schedule's entry.
    const byId = new Map(running.map((w) => [w.id, w]));
    for (const w of boards) byId.set(w.id, w);
    const wins = [...byId.values()].sort((a, b) => a.start - b.start || a.name.localeCompare(b.name));
    if (!wins.length) {
      const next = L.upcomingCups(sched, region, now, 30)[0];
      return [h('div', { class: 'card empty-card' },
        h('p', { text: `Nothing is live in ${regionName(region)} right now.` }),
        next ? h('p', { class: 'muted' }, 'Next up: ', h('b', { text: `${next.name}${next.round ? ' · ' + next.round : ''}` }), ` · ${dayLabel(next.start, now).toLowerCase() === 'today' ? 'today' : dayLabel(next.start, now)} at ${timeLabel(next.start)} (in ${L.fmtDuration(next.start - now)})`) : null,
        h('button', { type: 'button', class: 'btn', text: 'See the schedule', onclick: () => setTab('schedule') }))];
    }
    const mine = friendsFound(wins);
    return [
      mine.length ? h('div', { class: 'hit-banner friends' }, '★ ', mine.slice(0, 3).map((f, i) => [i ? '; ' : '', h('b', { text: f.name }), ` is #${f.row.rank} in ${f.window.name}${f.window.round ? ' (' + f.window.round + ')' : ''}`]), mine.length > 3 ? ` and ${mine.length - 3} more` : '') : null,
      wins.map((w) => liveCard(w, now, mine)),
    ];
  }

  function scheduleTab(now) {
    const sched = schedule || cachedValue('cups:schedule') || [];
    const all = L.upcomingCups(sched, region, now);
    const week = L.upcomingCups(sched, region, now, 7);
    const list = showLater ? all : week;
    if (!list.length) return [h('p', { class: 'empty', text: `No cups are scheduled in ${regionName(region)} for the next ${showLater ? 'few weeks' : '7 days'}.` })];
    const days = [];
    for (const w of list) {
      const k = dayKey(w.start);
      if (!days.length || days[days.length - 1].k !== k) days.push({ k, t: w.start, items: [] });
      days[days.length - 1].items.push(w);
    }
    return [
      days.map((d) => h('section', { class: 'sched-day', 'aria-label': dayLabel(d.t, now) },
        h('h2', { class: 'kicker', text: dayLabel(d.t, now) }),
        h('ul', { class: 'sched-list' }, d.items.map((w) => h('li', { class: 'sched-row', style: { '--c1': w.color } },
          h('span', { class: 'sched-time', text: timeLabel(w.start) }),
          img(w.image, '', 'sched-art'),
          h('span', { class: 'sched-name' }, h('b', { text: w.name }), h('span', { class: 'muted small', text: [w.round, w.regions.join(' · ')].filter(Boolean).join(' · ') })),
          statusChip(w, now)))))),
      all.length > week.length ? h('button', { type: 'button', class: 'btn ghost', text: showLater ? 'Only the next 7 days' : `Show later dates (${all.length - week.length} more)`, onclick: () => { showLater = !showLater; paint(); } }) : null,
    ];
  }

  function setTab(t) { tab = t; store.set('cupTab', t); paint(); }

  function paint() {
    if (!body) return;
    if (!key()) { put(body, keyCard()); return; }
    const now = Date.now();
    const sched = schedule || cachedValue('cups:schedule');
    const liveCount = sched ? L.upcomingCups(sched, region, now).filter((w) => L.cupStatus(w, now) === 'live').length : 0;
    const err = scheduleErr || (tab === 'live' ? liveErr : null);
    const at = (store.get('cache:cups:' + (tab === 'live' ? 'live' : 'schedule'), null) || {}).at;
    const delay = store.get('citoDelay', 0);
    const regionSel = h('select', { id: 'cupRegion', 'aria-label': 'Region', onchange: (e) => { region = e.target.value; store.set('cupRegion', region); paint(); if (tab === 'live') refresh(false); } },
      h('option', { value: 'all', text: 'All regions' }), L.REGIONS.map(([v, t]) => h('option', { value: v, text: t })));
    regionSel.value = region;
    put(body,
      h('div', { class: 'toolbar' },
        h('div', { class: 'seg', role: 'group', 'aria-label': 'Show' },
          h('button', { type: 'button', 'aria-pressed': String(tab === 'live'), onclick: () => setTab('live') }, 'Live now', liveCount ? h('span', { class: 'count', text: liveCount }) : null),
          h('button', { type: 'button', 'aria-pressed': String(tab === 'schedule'), text: 'Schedule', onclick: () => setTab('schedule') })),
        regionSel,
        h('span', { class: 'grow' }),
        h('span', { class: 'muted small quota', text: quotaText() }),
        h('button', { type: 'button', class: 'btn ghost', text: loading ? 'Loading…' : 'Refresh', disabled: loading, title: 'Loads the schedule and live leaderboards again (2 CitoAPI requests)', onclick: () => refresh(true) })),
      err ? h('div', { class: sched ? 'warn' : 'error-box' }, h('p', { text: sched ? `Showing saved data. ${explain(err)}` : `Couldn't load tournaments. ${explain(err)}` })) : null,
      !sched && loading ? h('div', { class: 'skeleton tall' }) : null,
      sched || live ? (tab === 'live' ? liveTab(now) : scheduleTab(now)) : null,
      at ? h('p', { class: 'muted small cup-foot', text: `Updated ${new Date(at).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}${tab === 'live' && delay ? ` · live data on CitoAPI's free plan is about ${delay} seconds behind` : ''}. Times are in your time zone.` }) : null);
  }

  function mount(el) {
    root = el;
    body = h('div', {});
    root.append(h('div', { class: 'view-head' }, h('div', {}, h('h1', { text: 'Tournaments' }), h('p', { class: 'muted', text: 'Cups running now with their top 100, and what is coming up in your region.' }))), body);
    schedule = cachedValue('cups:schedule');
    live = cachedValue('cups:live');
    Hub.on('settings', () => { if (root && !root.hidden) refresh(false); else paint(); });
    // Keep "ends in" and "in 3h" current while the page is open (no requests).
    setInterval(() => { if (root && !root.hidden && !body.contains(document.activeElement)) paint(); }, 60 * 1000);
  }

  /** For the home page: what's live and what's next in your region, from saved data (loads the schedule if it's old). */
  function home(el) {
    const draw = () => {
      if (!key()) {
        put(el, h('p', { class: 'muted', text: 'See live cups, leaderboards and the schedule with a free CitoAPI key.' }), h('a', { class: 'btn', href: '#cups', text: 'Set up tournaments' }));
        return;
      }
      const now = Date.now();
      const sched = cachedValue('cups:schedule') || [];
      const running = L.upcomingCups(sched, region, now).filter((w) => L.cupStatus(w, now) === 'live');
      const next = L.upcomingCups(sched, region, now).filter((w) => L.cupStatus(w, now) !== 'live').slice(0, 3);
      const mine = friendsFound(L.upcomingCups(cachedValue('cups:live') || [], region, now).filter((w) => L.cupStatus(w, now) === 'live'));
      put(el,
        mine.length ? h('p', { class: 'hit-banner friends' }, '★ ', h('b', { text: mine[0].name }), ` is #${mine[0].row.rank} in ${mine[0].window.name}`) : null,
        h('p', { class: 'muted small', text: `${running.length ? `Live now in ${regionName(region)}: ${running.length}` : `Nothing live in ${regionName(region)} right now`}.` }),
        running.length ? h('ul', { class: 'cup-mini' }, running.slice(0, 3).map((w) => h('li', {}, h('span', { class: 'status-chip live', text: 'Live' }), h('span', { text: `${w.name}${w.round ? ' · ' + w.round : ''}` })))) : null,
        next.length ? h('ul', { class: 'cup-mini' }, next.map((w) => h('li', {}, h('span', { class: 'muted small', text: `${dayLabel(w.start, now)} ${timeLabel(w.start)}` }), h('span', { text: `${w.name}${w.round ? ' · ' + w.round : ''}` })))) : (sched.length ? null : h('p', { class: 'muted', text: 'Loading the schedule…' })));
    };
    draw();
    if (key()) loadSchedule(false).then((r) => { if (!schedule) schedule = r.value; draw(); }).catch((e) => { if (!cachedValue('cups:schedule')) put(el, h('p', { class: 'muted', text: `Tournaments are unavailable. ${explain(e)}` })); });
  }

  Hub.views.cups = { title: 'Tournaments', mount, show: () => { paint(); refresh(false); }, home };
})();
