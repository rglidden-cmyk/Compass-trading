/* Drop map: log each game where you landed (and where you went out), then see which spots work for you. */
(function () {
  'use strict';
  const { put, L, h, store, fmt, toast } = window.Hub;
  const STATIC_MAP = { pois: 'https://fortnite-api.com/images/map_en.png', blank: 'https://fortnite-api.com/images/map.png' };

  let games = (store.get('games', []) || []).map((g) => L.cleanGame(g)).filter(Boolean);
  const show = Object.assign({ drops: true, deaths: true, paths: true, heat: false, labels: true }, store.get('dropsShow', {}));
  const filt = { mode: 'all', result: 'all', days: 0, spot: '' };
  let mapInfo = { blank: '', pois: '', names: [], places: [] };
  let draft = null, placing = null, editingId = null, autoSpot = false; // autoSpot: the spot name was filled in for you
  let s = 1, tx = 0, ty = 0;
  let root, vp, stage, mapImg, heat, svg, pins, legend, side, panel, hint, datalist;

  const saveGames = () => store.set('games', games);
  const visible = () => L.filterGames(games, filt, Date.now());

  /* ---------- Pan and zoom ---------- */

  function clampView() {
    const W = vp.clientWidth, H = vp.clientHeight;
    tx = Math.min(0, Math.max(W - W * s, tx));
    ty = Math.min(0, Math.max(H - H * s, ty));
  }
  function applyView() {
    clampView();
    stage.style.transform = `translate(${tx}px, ${ty}px) scale(${s})`;
    stage.style.setProperty('--inv', String(1 / s));
  }
  function zoomAt(factor, cx, cy) {
    const ns = Math.min(8, Math.max(1, s * factor));
    const k = ns / s;
    tx = cx - (cx - tx) * k; ty = cy - (cy - ty) * k; s = ns;
    applyView();
  }
  const zoomCenter = (f) => zoomAt(f, vp.clientWidth / 2, vp.clientHeight / 2);
  function resetView() { s = 1; tx = 0; ty = 0; applyView(); }

  function bindPanZoom() {
    const pts = new Map();
    let start = null, dragged = false, pinch = null;
    vp.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || e.target.closest('.pin, .map-tools')) return;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      vp.setPointerCapture(e.pointerId);
      if (pts.size === 1) { start = { x: e.clientX, y: e.clientY, tx, ty }; dragged = false; }
      if (pts.size === 2) {
        const [a, b] = [...pts.values()];
        pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), s }; dragged = true;
      }
    });
    vp.addEventListener('pointermove', (e) => {
      if (!pts.has(e.pointerId)) return;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pts.size === 2 && pinch) {
        const [a, b] = [...pts.values()];
        const r = vp.getBoundingClientRect();
        zoomAt((pinch.s * Math.hypot(a.x - b.x, a.y - b.y) / pinch.d) / s, (a.x + b.x) / 2 - r.left, (a.y + b.y) / 2 - r.top);
        return;
      }
      if (!start) return;
      const dx = e.clientX - start.x, dy = e.clientY - start.y;
      if (!dragged && Math.hypot(dx, dy) > 5) { dragged = true; vp.classList.add('dragging'); }
      if (dragged) { tx = start.tx + dx; ty = start.ty + dy; applyView(); }
    });
    const end = (e) => {
      if (!pts.has(e.pointerId)) return;
      pts.delete(e.pointerId);
      vp.classList.remove('dragging');
      if (pts.size < 2) pinch = null;
      if (pts.size === 0) {
        if (!dragged && e.type === 'pointerup' && start) {
          const r = vp.getBoundingClientRect();
          mapClick((e.clientX - r.left - tx) / (s * r.width), (e.clientY - r.top - ty) / (s * r.height));
        }
        start = null;
      }
    };
    vp.addEventListener('pointerup', end);
    vp.addEventListener('pointercancel', end);
    vp.addEventListener('wheel', (e) => {
      e.preventDefault();
      const r = vp.getBoundingClientRect();
      zoomAt(e.deltaY < 0 ? 1.2 : 1 / 1.2, e.clientX - r.left, e.clientY - r.top);
    }, { passive: false });
    vp.addEventListener('keydown', (e) => {
      const step = 60;
      const keys = { '+': () => zoomCenter(1.3), '=': () => zoomCenter(1.3), '-': () => zoomCenter(1 / 1.3), '0': resetView,
        ArrowLeft: () => { tx += step; applyView(); }, ArrowRight: () => { tx -= step; applyView(); }, ArrowUp: () => { ty += step; applyView(); }, ArrowDown: () => { ty -= step; applyView(); } };
      if (keys[e.key]) { e.preventDefault(); keys[e.key](); }
    });
    window.addEventListener('resize', () => { if (!root.hidden) applyView(); drawHeat(); });
  }

  /* ---------- Drawing ---------- */

  function setMapImage() {
    const want = show.labels ? (mapInfo.pois || STATIC_MAP.pois) : (mapInfo.blank || STATIC_MAP.blank);
    const fallback = show.labels ? STATIC_MAP.pois : STATIC_MAP.blank;
    vp.classList.remove('no-map');
    mapImg.onerror = () => {
      if (mapImg.src !== fallback) { mapImg.src = fallback; return; }
      vp.classList.add('no-map');
    };
    mapImg.hidden = false;
    if (mapImg.src !== want) mapImg.src = want;
  }

  function pct(v) { return (v * 100).toFixed(3) + '%'; }

  function pinLabel(g) {
    const cls = L.placeClass(g.placement);
    return `${L.PLACE_LABEL[cls] === 'won the game' ? 'Won' : '#' + g.placement}, ${g.kills} elimination${g.kills === 1 ? '' : 's'}${g.spot ? ' at ' + g.spot : ''}, ${g.mode}, ${Hub.fmtDate(g.date + 'T12:00:00')}`;
  }

  function drawPins() {
    const list = visible();
    put(pins);
    put(svg);
    const line = (x1, y1, x2, y2, cls) => {
      const l = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      for (const [k, v] of Object.entries({ x1: x1 * 100, y1: y1 * 100, x2: x2 * 100, y2: y2 * 100, class: cls, 'vector-effect': 'non-scaling-stroke' })) l.setAttribute(k, v);
      svg.append(l);
    };
    for (const g of list) {
      if (g.id === editingId) continue;
      const hasDrop = g.x != null, hasDeath = g.dx != null;
      if (show.paths && hasDrop && hasDeath) line(g.x, g.y, g.dx, g.dy, 'path ' + L.placeClass(g.placement));
      if (show.deaths && hasDeath) pins.append(h('span', { class: 'death', style: { left: pct(g.dx), top: pct(g.dy) }, title: `Eliminated (${pinLabel(g)})`, 'aria-hidden': 'true' }));
      if (show.drops && hasDrop) {
        pins.append(h('button', {
          type: 'button', class: `pin ${L.placeClass(g.placement)}`, style: { left: pct(g.x), top: pct(g.y), zIndex: String(200 - g.placement) }, // better finishes on top
          'aria-label': `#${g.placement}: ${pinLabel(g)}. Edit`, title: pinLabel(g), onclick: () => openEdit(g.id),
        }, h('span', { class: 'pin-dot', 'aria-hidden': 'true' }), h('span', { class: 'pin-label', text: g.placement === 1 ? '#1 ♛' : '#' + g.placement })));
      }
    }
    if (draft) {
      if (draft.x != null && draft.dx != null) line(draft.x, draft.y, draft.dx, draft.dy, 'path draft');
      if (draft.dx != null) pins.append(h('span', { class: 'death draft', style: { left: pct(draft.dx), top: pct(draft.dy) }, 'aria-hidden': 'true' }));
      if (draft.x != null) pins.append(h('span', { class: 'pin draft', style: { left: pct(draft.x), top: pct(draft.y) }, 'aria-hidden': 'true' }, h('span', { class: 'pin-dot' }), h('span', { class: 'pin-label', text: 'New' })));
    }
    // Legend, like the in-game end screen colours.
    const counts = { won: 0, top3: 0, top10: 0, rest: 0 };
    for (const g of list) counts[L.placeClass(g.placement)]++;
    put(legend, ...Object.keys(counts).map((k) => h('span', { class: 'lg ' + k }, h('i', { 'aria-hidden': 'true' }), `${L.PLACE_LABEL[k]} `, h('b', { text: counts[k] }))),
      h('span', { class: 'lg total', text: `${list.length} game${list.length === 1 ? '' : 's'}` }));
    drawHeat();
  }

  function drawHeat() {
    if (!heat) return;
    heat.hidden = !show.heat;
    if (!show.heat) return;
    const size = 512;
    heat.width = size; heat.height = size;
    const ctx = heat.getContext('2d');
    ctx.clearRect(0, 0, size, size);
    ctx.globalCompositeOperation = 'lighter';
    for (const g of visible()) {
      if (g.x == null) continue;
      const x = g.x * size, y = g.y * size, r = 30;
      const grad = ctx.createRadialGradient(x, y, 0, x, y, r);
      grad.addColorStop(0, 'rgba(255, 90, 40, 0.55)');
      grad.addColorStop(0.5, 'rgba(255, 170, 40, 0.22)');
      grad.addColorStop(1, 'rgba(255, 200, 40, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
  }

  /* ---------- Sidebar ---------- */

  function sideBlock(title, ...kids) { return h('div', { class: 'side-block' }, h('h2', { class: 'kicker', text: title }), ...kids); }

  function renderSide() {
    const list = visible();
    const sum = L.summarize(list);
    const spots = L.spotStats(list);
    const check = (key, label) => h('label', { class: 'check' },
      h('input', { type: 'checkbox', checked: show[key], onchange: (e) => { show[key] = e.target.checked; store.set('dropsShow', show); if (key === 'labels') setMapImage(); drawPins(); } }), label);
    const seg = (key, opts) => h('div', { class: 'seg', role: 'group', 'aria-label': key === 'result' ? 'Result' : key },
      opts.map(([v, t]) => h('button', { type: 'button', 'aria-pressed': String(filt[key] === v), text: t, onclick: () => { filt[key] = v; renderAll(); } })));
    const sel = (key, label, opts) => {
      const el = h('select', { 'aria-label': label, onchange: (e) => { filt[key] = key === 'days' ? Number(e.target.value) : e.target.value; renderAll(); } },
        opts.map(([v, t]) => h('option', { value: v, text: t })));
      el.value = String(filt[key]);
      return el;
    };

    const recent = games.slice().sort((a, b) => b.date.localeCompare(a.date)).filter((g) => list.includes(g)).slice(0, 8);
    put(side,
      h('h1', { class: 'sr', text: 'Drop map' }),
      h('button', { type: 'button', class: 'btn primary block', text: '+ Log a game', onclick: () => openNew(null, null) }),
      h('p', { class: 'muted small', text: 'Or click the map where you landed.' }),
      sideBlock('Show', check('drops', 'Drops (where you landed)'), check('deaths', 'Where you were eliminated'), check('paths', 'Paths (landing → elimination)'), check('heat', 'Heatmap of your drops'), check('labels', 'Place names on the map')),
      sideBlock('Games', seg('result', [['all', 'All games'], ['won', 'Wins'], ['top10', 'Top 10']]),
        h('div', { class: 'row2' },
          sel('mode', 'Mode', [['all', 'All modes'], ...L.MODES.map((m) => [m, m])]),
          sel('days', 'Period', [['0', 'All time'], ['7', 'Last 7 days'], ['30', 'Last 30 days'], ['90', 'Last 90 days']])),
        filt.spot ? h('button', { type: 'button', class: 'chip on', text: `Spot: ${filt.spot} ✕`, 'aria-label': `Stop filtering by ${filt.spot}`, onclick: () => { filt.spot = ''; renderAll(); } }) : null),
      sideBlock('Summary', h('dl', { class: 'kv' },
        h('dt', { text: 'Games' }), h('dd', { text: fmt(sum.games) }),
        h('dt', { text: 'Wins' }), h('dd', { text: sum.games ? `${fmt(sum.wins)} (${Math.round((sum.wins / sum.games) * 100)}%)` : '—' }),
        h('dt', { text: 'Top 10' }), h('dd', { text: sum.games ? `${Math.round((sum.top10 / sum.games) * 100)}%` : '—' }),
        h('dt', { text: 'Avg. placement' }), h('dd', { text: sum.avgPlace == null ? '—' : '#' + sum.avgPlace }),
        h('dt', { text: 'Avg. eliminations' }), h('dd', { text: fmt(sum.avgKills) }),
        sum.avgDamage != null ? [h('dt', { text: 'Avg. damage' }), h('dd', { text: fmt(sum.avgDamage) })] : null,
        h('dt', { text: 'Best spot' }), h('dd', { text: sum.bestSpot ? `${sum.bestSpot.spot} (avg #${sum.bestSpot.avgPlace})` : '—' }))),
      sideBlock('Landing spots', spots.length ? h('table', { class: 'spots' },
        h('thead', {}, h('tr', {}, h('th', { scope: 'col', text: 'Spot' }), h('th', { scope: 'col', text: 'Games' }), h('th', { scope: 'col', text: 'Wins' }), h('th', { scope: 'col', text: 'Avg #' }), h('th', { scope: 'col', text: 'Elims' }))),
        h('tbody', {}, spots.slice(0, 12).map((sp) => h('tr', {},
          h('th', { scope: 'row' }, h('button', { type: 'button', class: 'linkish', text: sp.spot, 'aria-label': `Show only games at ${sp.spot}`, onclick: () => { filt.spot = filt.spot === sp.spot ? '' : sp.spot; renderAll(); } })),
          h('td', { text: sp.games }), h('td', { text: sp.wins }), h('td', { text: sp.avgPlace }), h('td', { text: sp.avgKills }))))) :
        h('p', { class: 'muted small', text: 'Name your landing spot when you log a game and it shows up here.' })),
      sideBlock('Recent games', recent.length ? h('ul', { class: 'recent' }, recent.map((g) => h('li', {},
        h('button', { type: 'button', class: 'recent-row', onclick: () => openEdit(g.id), title: 'Edit this game' },
          h('span', { class: `place-badge ${L.placeClass(g.placement)}`, text: '#' + g.placement }),
          h('span', { class: 'grow' }, h('b', { text: g.spot || 'No spot named' }), h('span', { class: 'muted small', text: `${g.mode} · ${g.kills} elim${g.kills === 1 ? '' : 's'}${g.damage != null ? ` · ${fmt(g.damage)} dmg` : ''} · ${Hub.fmtDate(g.date + 'T12:00:00')}` })))))) :
        h('p', { class: 'muted small', text: games.length ? 'No games match these filters.' : 'No games logged yet.' })));
  }

  function renderAll() { renderSide(); drawPins(); }

  /* ---------- Logging a game ---------- */

  function field(id, label, input) { return h('label', { class: 'field', for: id }, h('span', { text: label }), input); }

  function buildPanel() {
    datalist = h('datalist', { id: 'spotNames' });
    panel = h('form', { class: 'game-panel', hidden: true, novalidate: true, 'aria-labelledby': 'gpTitle', onsubmit: (e) => { e.preventDefault(); saveDraft(); } },
      h('div', { class: 'gp-head' }, h('h2', { id: 'gpTitle', text: 'Log a game' }), h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Close', text: '✕', onclick: closePanel })),
      h('p', { class: 'gp-where small', id: 'gpWhere' }),
      h('div', { class: 'replay-row' },
        h('button', { type: 'button', class: 'btn ghost', id: 'gReplayBtn', text: 'Fill in from a replay…', 'aria-describedby': 'gReplayHelp', onclick: pickReplay }),
        h('input', { type: 'file', id: 'gReplayFile', accept: '.replay', hidden: true, onchange: (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) readReplay(f); } }),
        h('p', { class: 'muted small', id: 'gReplayHelp' }, 'PC replays are in ', h('code', {}, '%LOCALAPPDATA%\\', h('wbr'), 'FortniteGame\\', h('wbr'), 'Saved\\', h('wbr'), 'Demos'), '.'),
        h('p', { class: 'small replay-msg', id: 'gReplayMsg', role: 'status' })),
      h('div', { class: 'row3' },
        field('gPlace', 'Placement', h('input', { id: 'gPlace', type: 'number', min: 1, max: 100, inputmode: 'numeric', required: true })),
        field('gKills', 'Elims', h('input', { id: 'gKills', type: 'number', min: 0, max: 99, inputmode: 'numeric' })),
        field('gDamage', 'Damage', h('input', { id: 'gDamage', type: 'number', min: 0, max: 100000, inputmode: 'numeric', placeholder: 'optional' }))),
      h('div', { class: 'row2' },
        field('gMode', 'Mode', h('select', { id: 'gMode' }, L.MODES.map((m) => h('option', { value: m, text: m })))),
        field('gDate', 'Date', h('input', { id: 'gDate', type: 'date' }))),
      field('gSpot', 'Landing spot', h('input', { id: 'gSpot', list: 'spotNames', maxlength: 40, placeholder: 'e.g. a named location', autocomplete: 'off', oninput: () => { autoSpot = false; } })),
      field('gNotes', 'Notes', h('textarea', { id: 'gNotes', rows: 2, maxlength: 500, placeholder: 'Loadout, what went right or wrong…' })),
      h('div', { class: 'gp-death' },
        h('button', { type: 'button', class: 'btn ghost', id: 'gDeathBtn', onclick: () => { placing = placing === 'death' ? null : 'death'; updatePanelWhere(); } }),
        h('button', { type: 'button', class: 'btn ghost', id: 'gDeathClear', text: 'Remove elimination spot', onclick: () => { draft.dx = null; draft.dy = null; placing = null; updatePanelWhere(); drawPins(); } })),
      h('p', { class: 'form-error', id: 'gError', role: 'alert' }),
      h('div', { class: 'gp-actions' },
        h('button', { type: 'button', class: 'btn danger', id: 'gDelete', text: 'Delete', onclick: deleteGame }),
        h('span', { class: 'grow' }),
        h('button', { type: 'button', class: 'btn ghost', text: 'Cancel', onclick: closePanel }),
        h('button', { type: 'submit', class: 'btn primary', text: 'Save game' })),
      datalist);
    panel.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); closePanel(); } });
  }

  function fillDatalist() {
    const names = new Set([...games.map((g) => g.spot).filter(Boolean), ...mapInfo.names]);
    put(datalist, ...[...names].sort((a, b) => a.localeCompare(b)).map((n) => h('option', { value: n })));
  }

  function updatePanelWhere() {
    const where = panel.querySelector('#gpWhere');
    where.textContent = draft.x == null
      ? 'No landing spot on the map yet: click the map to add one (optional).'
      : placing === 'death' ? 'Now click the map where you were eliminated.' : 'Landing spot set. Click the map to move it.';
    panel.querySelector('#gDeathBtn').textContent = placing === 'death' ? 'Cancel picking' : draft.dx == null ? 'Mark where I was eliminated' : 'Move elimination spot';
    panel.querySelector('#gDeathClear').hidden = draft.dx == null;
    hint.textContent = placing === 'death' ? 'Click where you were eliminated' : 'Click the map to place your landing spot';
    vp.classList.toggle('placing-death', placing === 'death');
    panel.classList.toggle('picking', placing === 'death');
  }

  function openPanel(d, isEdit) {
    draft = d; placing = null; editingId = isEdit ? d.id : null; autoSpot = false;
    fillDatalist();
    panel.hidden = false;
    root.classList.add('panel-open');
    panel.querySelector('#gpTitle').textContent = isEdit ? 'Edit game' : 'Log a game';
    panel.querySelector('#gPlace').value = d.placement || '';
    panel.querySelector('#gKills').value = d.kills != null ? d.kills : '';
    panel.querySelector('#gDamage').value = d.damage != null ? d.damage : '';
    panel.querySelector('#gMode').value = d.mode || store.get('lastMode', 'Squads');
    panel.querySelector('#gDate').value = d.date || L.localDay(Date.now());
    panel.querySelector('#gSpot').value = d.spot || '';
    panel.querySelector('#gNotes').value = d.notes || '';
    panel.querySelector('#gDelete').hidden = !isEdit;
    panel.querySelector('#gError').textContent = '';
    replayRun++;
    panel.querySelector('#gReplayBtn').disabled = false;
    put(panel.querySelector('#gReplayMsg'));
    updatePanelWhere();
    drawPins();
    panel.querySelector('#gPlace').focus({ preventScroll: true });
  }

  /** Name a landing spot from where you clicked: your own nearby drop first, else the map's nearest place. */
  const guessSpot = (x, y) => L.nearestSpot(games.filter((g) => g.id !== editingId), x, y) || L.nearestPlace(mapInfo.places, x, y) || '';

  function openNew(x, y) {
    const spot = x != null ? guessSpot(x, y) : '';
    openPanel({ x, y, dx: null, dy: null, spot, placement: '', kills: '' }, false);
    autoSpot = !!spot;
  }

  function openEdit(id) {
    const g = games.find((x) => x.id === id);
    if (g) openPanel({ ...g }, true);
  }

  function closePanel() {
    draft = null; placing = null; editingId = null;
    if (panel) panel.hidden = true;
    root.classList.remove('panel-open');
    vp.classList.remove('placing-death');
    if (panel) panel.classList.remove('picking');
    hint.textContent = 'Click the map where you landed to log a game';
    drawPins();
  }

  function mapClick(fx, fy) {
    if (!(fx >= 0 && fx <= 1 && fy >= 0 && fy <= 1)) return;
    if (!draft) { openNew(fx, fy); return; }
    if (placing === 'death') { draft.dx = fx; draft.dy = fy; placing = null; }
    else {
      draft.x = fx; draft.y = fy;
      const spotInput = panel.querySelector('#gSpot');
      if (!spotInput.value || autoSpot) { spotInput.value = guessSpot(fx, fy); autoSpot = !!spotInput.value; }
    }
    updatePanelWhere();
    drawPins();
  }

  /* ---------- Reading a replay file (api-fortnite.com, free plan: stats only) ---------- */

  let replayRun = 0; // bumped whenever the form opens, so a slow answer never lands on another game
  const afKey = () => (Hub.settings().afKey || '').trim();
  const settingsLink = (text) => h('button', { type: 'button', class: 'linkish', text, onclick: () => Hub.openSettings('sAf') });

  function replayMsg(kind, ...kids) {
    const el = panel.querySelector('#gReplayMsg');
    el.className = `small replay-msg ${kind}`;
    put(el, ...kids);
  }

  function pickReplay() {
    if (!afKey()) {
      replayMsg('warn', 'Reading replays needs a free api-fortnite.com key. ', settingsLink('Add it in Settings'), '.');
      return;
    }
    panel.querySelector('#gReplayFile').click();
  }

  function replayError(e) {
    if (e.status === 401 || e.status === 403) return ['api-fortnite.com didn’t accept your key. ', settingsLink('Check it in Settings'), '.'];
    if (e.status === 413) return ['That replay is too big for api-fortnite.com to read.'];
    if (e.status === 429) return ['You’ve used up your api-fortnite.com requests for now. Try again later.'];
    if (e.status === 0) return [e.message];
    return [`api-fortnite.com couldn’t read that replay: ${e.message}`];
  }

  async function readReplay(file) {
    if (!/\.replay$/i.test(file.name)) { replayMsg('error', 'Pick a .replay file (the ones Fortnite saves in its Demos folder).'); return; }
    const run = ++replayRun;
    const btn = panel.querySelector('#gReplayBtn');
    btn.disabled = true;
    replayMsg('busy', `Reading ${file.name}… this can take up to a minute.`);
    try {
      const body = new FormData();
      body.append('file', file, file.name);
      const r = L.replayStats(await Hub.apiFn('/api/v1/parsing/stats', afKey(), { method: 'POST', body, timeout: 120000 }));
      if (run !== replayRun || !draft) return;
      const set = (id, v) => { panel.querySelector('#' + id).value = v; };
      const got = [];
      if (r.placement != null) { set('gPlace', r.placement); got.push('#' + r.placement); }
      if (r.kills != null) { set('gKills', Math.min(99, r.kills)); got.push(`${r.kills} elim${r.kills === 1 ? '' : 's'}`); }
      if (r.damage != null) { set('gDamage', r.damage); got.push(`${fmt(r.damage)} damage`); }
      const day = file.lastModified ? L.localDay(file.lastModified) : '';
      if (!editingId && day && day <= L.localDay(Date.now())) set('gDate', day);
      const note = L.replayNote(r);
      if (note) {
        const notes = panel.querySelector('#gNotes');
        const kept = notes.value.split('\n').filter((line) => !line.startsWith('From replay:')).join('\n').trim();
        notes.value = (kept ? kept + '\n' : '') + note;
      }
      const whose = r.name ? `${r.name}’s replay` : 'the replay';
      if (!got.length) replayMsg('warn', `Read ${whose}, but it had no placement or eliminations in it.`);
      else replayMsg('ok', `Filled in from ${whose}: ${got.join(', ')}.${r.placement == null ? ' It didn’t say where you placed, so add that yourself.' : ' Check it, then save.'}`);
    } catch (e) {
      if (run === replayRun) replayMsg('error', ...replayError(e));
    } finally {
      if (run === replayRun) btn.disabled = false;
    }
  }

  function saveDraft() {
    const val = (id) => panel.querySelector('#' + id).value;
    const placement = Number(val('gPlace'));
    if (!(placement >= 1 && placement <= 100) || !Number.isInteger(placement)) {
      panel.querySelector('#gError').textContent = 'Enter your placement, a whole number from 1 to 100.';
      panel.querySelector('#gPlace').focus();
      return;
    }
    const g = L.cleanGame({ ...draft, id: editingId || undefined, placement, kills: val('gKills'), damage: val('gDamage'), mode: val('gMode'), date: val('gDate'), spot: val('gSpot'), notes: val('gNotes') });
    store.set('lastMode', g.mode);
    const i = games.findIndex((x) => x.id === g.id);
    if (i >= 0) games[i] = g; else games.push(g);
    saveGames();
    closePanel();
    renderAll();
    toast(i >= 0 ? 'Game updated' : placement === 1 ? 'Victory Royale logged ♛' : 'Game logged');
    Hub.emit('games');
  }

  function deleteGame() {
    if (!editingId || !window.confirm('Delete this game?')) return;
    games = games.filter((g) => g.id !== editingId);
    saveGames();
    closePanel();
    renderAll();
    toast('Game deleted');
    Hub.emit('games');
  }

  /* ---------- Mount ---------- */

  function mount(el) {
    root = el;
    side = h('aside', { class: 'drops-side', 'aria-label': 'Drop map controls' });
    mapImg = h('img', { class: 'map-img', alt: '', draggable: 'false', decoding: 'async', referrerpolicy: 'no-referrer' });
    heat = h('canvas', { class: 'heat', hidden: true, 'aria-hidden': 'true' });
    svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'paths'); svg.setAttribute('viewBox', '0 0 100 100'); svg.setAttribute('preserveAspectRatio', 'none'); svg.setAttribute('aria-hidden', 'true');
    pins = h('div', { class: 'pins' });
    stage = h('div', { class: 'map-stage' }, mapImg, heat, svg, pins);
    const tools = h('div', { class: 'map-tools' },
      h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Zoom in', text: '+', onclick: () => zoomCenter(1.4) }),
      h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Zoom out', text: '−', onclick: () => zoomCenter(1 / 1.4) }),
      h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Reset zoom', text: '⤢', onclick: resetView }));
    vp = h('div', { class: 'map-viewport', tabindex: '0', role: 'application', 'aria-label': 'Island map. Click where you landed to log a game. Plus and minus zoom, arrow keys pan.' },
      stage, h('p', { class: 'no-map-msg', text: 'The map picture could not load. Your pins still work.' }), tools);
    legend = h('div', { class: 'map-legend', 'aria-live': 'polite' });
    hint = h('p', { class: 'map-hint', text: 'Click the map where you landed to log a game' });
    buildPanel();
    root.append(side, h('div', { class: 'map-wrap' }, h('div', { class: 'map-row' }, h('div', { class: 'map-frame' }, legend, vp), panel), hint));
    bindPanZoom();
    setMapImage();
    renderAll();
    Hub.loadMap().then((r) => { mapInfo = r.value; setMapImage(); }).catch(() => { /* static map pictures still work */ });
    Hub.on('data', () => { games = (store.get('games', []) || []).map((g) => L.cleanGame(g)).filter(Boolean); renderAll(); });
  }

  Hub.views.drops = {
    title: 'Drop map', mount,
    show: () => { applyView(); renderAll(); },
    games: () => games,
  };
  // Other tabs read your games before this tab has been opened.
  Hub.games = () => games;
})();
