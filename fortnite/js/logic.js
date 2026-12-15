/* Fortnite Hub: the pure helpers (no page, no network). The page loads this as a plain script (window.FNLogic);
   the Node tests load it the same way, so every rule here is tested without a browser. */
(function (root) {
  'use strict';

  const RARITY_COLORS = {
    common: '#b1b1b1', uncommon: '#5bb935', rare: '#3fa9f5', epic: '#b15be2', legendary: '#e98d4b',
    mythic: '#f0c94a', exotic: '#76d6e3', transcendent: '#2bd5f5', marvel: '#e0383e', dc: '#3a6cf2',
    icon: '#38c6c8', gaminglegends: '#7b6cf6', starwars: '#e6e6e6', shadow: '#6b6b7d', dark: '#c63af0',
    frozen: '#a6d8f5', lava: '#e8693a', slurp: '#2fd4c4', track: '#7c6cf0',
  };

  /** Filter groups shown in the shop and item search. Anything else is "Other". */
  const KINDS = [
    ['outfit', 'Outfits'], ['bundle', 'Bundles'], ['emote', 'Emotes'], ['pickaxe', 'Pickaxes'],
    ['backpack', 'Back Blings'], ['glider', 'Gliders'], ['wrap', 'Wraps'], ['shoe', 'Shoes'],
    ['sidekick', 'Sidekicks'], ['track', 'Jam Tracks'], ['instrument', 'Instruments'], ['car', 'Cars'],
    ['other', 'Other'],
  ];
  const KNOWN_KINDS = new Set(KINDS.map((k) => k[0]));

  const num = (v, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
  const str = (v) => (typeof v === 'string' ? v : '');
  /** Only https images are ever put in the page. */
  const safeUrl = (u) => (typeof u === 'string' && /^https:\/\/[^\s"'<>]+$/.test(u) ? u : '');
  /** fortnite-api colours are RRGGBBAA without '#'. */
  const hex = (s) => (typeof s === 'string' && /^[0-9a-f]{6}([0-9a-f]{2})?$/i.test(s) ? '#' + s.slice(0, 6).toLowerCase() : '');

  function colorOf(i) {
    const series = i && i.series;
    if (series && Array.isArray(series.colors) && hex(series.colors[0])) return hex(series.colors[0]);
    const r = i && i.rarity && str(i.rarity.value).toLowerCase();
    return RARITY_COLORS[r] || RARITY_COLORS.common;
  }

  const kindOf = (v) => (KNOWN_KINDS.has(v) ? v : 'other');

  /** One cosmetic (from the shop's brItems or a cosmetics search) in the hub's own small shape. */
  function brItem(i) {
    if (!i || !i.id) return null;
    const im = i.images || {};
    const rarity = (i.series && str(i.series.value)) || (i.rarity && str(i.rarity.displayValue)) || '';
    return {
      id: String(i.id), name: str(i.name) || String(i.id),
      type: (i.type && str(i.type.displayValue)) || 'Item', kind: kindOf(i.type && i.type.value),
      rarity, color: colorOf(i),
      image: safeUrl(im.featured || im.icon || im.smallIcon), icon: safeUrl(im.icon || im.smallIcon || im.featured),
      desc: str(i.description), set: (i.set && str(i.set.value)) || '', intro: (i.introduction && str(i.introduction.text)) || '',
      added: str(i.added), video: /^[\w-]{6,20}$/.test(str(i.showcaseVideo)) ? i.showcaseVideo : '',
      history: Array.isArray(i.shopHistory) ? i.shopHistory.filter((d) => typeof d === 'string') : null,
    };
  }

  function track(t) {
    if (!t || !t.id) return null;
    const art = safeUrl(t.albumArt);
    return {
      id: String(t.id), name: str(t.title) || String(t.id), type: 'Jam Track', kind: 'track', rarity: 'Jam Track',
      color: RARITY_COLORS.track, image: art, icon: art,
      desc: [str(t.artist), t.releaseYear].filter(Boolean).join(' · '), set: '', intro: '', added: str(t.added), video: '', history: null,
    };
  }

  /** Cars, instruments and LEGO kits share one image shape ({small, large}). */
  function vehicle(c, kind) {
    if (!c || !c.id) return null;
    const im = c.images || {};
    return {
      id: String(c.id), name: str(c.name) || String(c.id),
      type: (c.type && str(c.type.displayValue)) || 'Item', kind,
      rarity: (c.series && str(c.series.value)) || (c.rarity && str(c.rarity.displayValue)) || '', color: colorOf(c),
      image: safeUrl(im.large || im.small), icon: safeUrl(im.small || im.large),
      desc: str(c.description), set: '', intro: '', added: str(c.added), video: '', history: null,
    };
  }

  function entryItems(e) {
    const list = [
      ...(e.brItems || []).map(brItem), ...(e.tracks || []).map(track),
      ...(e.cars || []).map((c) => vehicle(c, 'car')), ...(e.instruments || []).map((c) => vehicle(c, 'instrument')),
      ...(e.legoKits || []).map((c) => vehicle(c, 'other')),
    ].filter(Boolean);
    const seen = new Set();
    return list.filter((i) => (seen.has(i.id) ? false : seen.add(i.id)));
  }

  /** The /v2/shop answer (whole response or its data) → { date, vbuck, offers[] } with only what the hub shows. */
  function normalizeShop(resp) {
    const d = (resp && resp.data) || resp || {};
    const day = str(d.date).slice(0, 10);
    const offers = [];
    for (const e of Array.isArray(d.entries) ? d.entries : []) {
      if (!e) continue;
      const items = entryItems(e);
      if (!items.length) continue;
      const main = items[0];
      const bundle = !!e.bundle;
      const render = e.newDisplayAsset && Array.isArray(e.newDisplayAsset.renderImages) ? e.newDisplayAsset.renderImages[0] : null;
      const colors = e.colors || {};
      const size = /^Size_([1-4])_x_1$/.exec(str(e.tileSize));
      offers.push({
        id: str(e.offerId) || main.id,
        name: (bundle && str(e.bundle.name)) || main.name,
        kind: bundle ? 'bundle' : main.kind, type: bundle ? 'Bundle' : main.type,
        price: num(e.finalPrice), regular: num(e.regularPrice, num(e.finalPrice)),
        banner: (e.banner && str(e.banner.value)) || '',
        section: (e.layout && str(e.layout.name).trim()) || 'More in the shop',
        sectionRank: e.layout ? num(e.layout.rank, 0) : -1, // the game shows higher ranks first; loose items last
        order: num(e.sortPriority),
        inDate: str(e.inDate), outDate: str(e.outDate),
        isNew: !!day && str(e.inDate).slice(0, 10) === day,
        image: safeUrl((render && render.image) || (bundle && e.bundle.image) || main.image),
        bg: [hex(colors.color1) || '#2a3142', hex(colors.color3) || hex(colors.color2) || '#141821'],
        color: main.color, rarity: main.rarity, wide: size ? Number(size[1]) : 1,
        items,
      });
    }
    return { date: str(d.date), hash: str(d.hash), vbuck: safeUrl(d.vbuckIcon), offers };
  }

  /** Shop sections in the game's order (highest layout rank first); inside one, the shop's priority (−1 first). */
  function groupSections(offers) {
    const map = new Map();
    for (const o of offers) {
      if (!map.has(o.section)) map.set(o.section, { name: o.section, rank: o.sectionRank, offers: [] });
      const g = map.get(o.section);
      g.rank = Math.max(g.rank, o.sectionRank);
      g.offers.push(o);
    }
    const groups = [...map.values()];
    for (const g of groups) g.offers.sort((a, b) => b.order - a.order || b.price - a.price);
    return groups.sort((a, b) => b.rank - a.rank || a.name.localeCompare(b.name));
  }

  const isWished = (o, wish) => o.items.some((i) => wish.has(i.id));
  const isOwned = (o, owned) => o.items.length > 0 && o.items.every((i) => owned.has(i.id));

  /** f: { q, kind, wishOnly, hideOwned, newOnly }; wish/owned: Sets of item ids. */
  function filterOffers(offers, f, wish, owned) {
    const q = str(f.q).trim().toLowerCase();
    return offers.filter((o) => {
      if (f.kind && f.kind !== 'all' && o.kind !== f.kind) return false;
      if (f.newOnly && !o.isNew) return false;
      if (f.wishOnly && !isWished(o, wish)) return false;
      if (f.hideOwned && isOwned(o, owned)) return false;
      if (q && !(o.name.toLowerCase().includes(q) || o.section.toLowerCase().includes(q) || o.items.some((i) => i.name.toLowerCase().includes(q) || i.set.toLowerCase().includes(q)))) return false;
      return true;
    });
  }

  function sortOffers(offers, mode) {
    const a = offers.slice();
    if (mode === 'price-desc') a.sort((x, y) => y.price - x.price);
    else if (mode === 'price-asc') a.sort((x, y) => x.price - y.price);
    else if (mode === 'leaving') a.sort((x, y) => Date.parse(x.outDate || 0) - Date.parse(y.outDate || 0) || y.price - x.price);
    else if (mode === 'name') a.sort((x, y) => x.name.localeCompare(y.name));
    return a;
  }

  /** What the wishlist costs in today's shop: each wished offer once, cheapest offer per wished item. */
  function wishlistInShop(offers, wish) {
    const byItem = new Map();
    for (const o of offers) for (const i of o.items) {
      if (!wish.has(i.id)) continue;
      const cur = byItem.get(i.id);
      if (!cur || o.price < cur.price) byItem.set(i.id, o);
    }
    const chosen = [...new Set(byItem.values())];
    return { items: byItem.size, offers: chosen, total: chosen.reduce((s, o) => s + o.price, 0) };
  }

  /** "2d 4h", "5h 12m", "12m 05s". */
  function fmtDuration(ms) {
    if (!(ms > 0)) return '0m';
    const s = Math.floor(ms / 1000), d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60);
    if (d > 0) return `${d}d ${h}h`;
    if (h > 0) return `${h}h ${m}m`;
    return `${m}m ${String(s % 60).padStart(2, '0')}s`;
  }

  /** The item shop changes at 00:00 UTC every day. */
  function msToReset(now) {
    const t = new Date(now);
    return Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate() + 1) - t.getTime();
  }

  function leavesIn(outDate, now) {
    const ms = Date.parse(outDate) - now;
    if (!Number.isFinite(ms)) return '';
    if (ms <= 0) return 'Gone';
    if (ms < msToReset(now) + 1000) return 'Last day';
    return 'Leaves in ' + fmtDuration(ms);
  }

  /** Shop history (list of ISO dates) → { last, days, count } relative to now. */
  function shopSeen(history, now) {
    if (!Array.isArray(history) || !history.length) return null;
    const times = history.map((d) => Date.parse(d)).filter(Number.isFinite).sort((a, b) => a - b);
    if (!times.length) return null;
    const last = times[times.length - 1];
    return { last: new Date(last).toISOString().slice(0, 10), days: Math.max(0, Math.floor((now - last) / 86400000)), count: times.length };
  }

  /* ---------- Drops: the games you log on the map ---------- */

  const MODES = ['Solo', 'Duos', 'Trios', 'Squads', 'Ranked', 'Reload', 'Zero Build', 'Tournament', 'Other'];

  function placeClass(p) {
    const n = Number(p);
    if (n === 1) return 'won';
    if (n >= 2 && n <= 3) return 'top3';
    if (n >= 4 && n <= 10) return 'top10';
    return 'rest';
  }
  const PLACE_LABEL = { won: 'won the game', top3: 'top 3', top10: 'top 10', rest: 'the rest' };

  /** YYYY-MM-DD in the viewer's own time zone: a game played at 9 pm in New York was played that day, not the next. */
  function localDay(t) {
    const d = new Date(t);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  const clamp01 = (v) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : null);

  /** A logged game, cleaned: coordinates are fractions of the map (0..1) so they survive any screen size. */
  function cleanGame(g, now) {
    if (!g || typeof g !== 'object') return null;
    const placement = Math.round(Number(g.placement));
    if (!(placement >= 1 && placement <= 100)) return null;
    const x = clamp01(g.x), y = clamp01(g.y), dx = clamp01(g.dx), dy = clamp01(g.dy);
    const date = /^\d{4}-\d{2}-\d{2}$/.test(str(g.date)) ? g.date : localDay(now || Date.now());
    const dmg = g.damage == null || g.damage === '' ? NaN : Math.round(Number(g.damage));
    return {
      id: str(g.id) || 'g' + Math.random().toString(36).slice(2, 10),
      placement, kills: Math.max(0, Math.min(99, Math.round(Number(g.kills) || 0))),
      damage: dmg >= 0 && dmg <= 100000 ? dmg : null,
      mode: MODES.includes(g.mode) ? g.mode : 'Other',
      spot: str(g.spot).trim().slice(0, 40), date, notes: str(g.notes).slice(0, 500),
      x: x === null || y === null ? null : x, y: x === null || y === null ? null : y,
      dx: dx === null || dy === null ? null : dx, dy: dx === null || dy === null ? null : dy,
    };
  }

  /** f: { mode, result ('all'|'won'|'top10'), days, spot } */
  function filterGames(games, f, now) {
    const since = f.days ? localDay(now - f.days * 86400000) : '';
    const spot = str(f.spot).toLowerCase();
    return games.filter((g) => {
      if (f.mode && f.mode !== 'all' && g.mode !== f.mode) return false;
      if (f.result === 'won' && g.placement !== 1) return false;
      if (f.result === 'top10' && g.placement > 10) return false;
      if (since && g.date < since) return false;
      if (spot && (g.spot || 'Unnamed spot').toLowerCase() !== spot) return false;
      return true;
    });
  }

  const round1 = (v) => Math.round(v * 10) / 10;

  /** Per landing spot: games, wins, top 10s, average placement and eliminations. Most-played first. */
  function spotStats(games) {
    const map = new Map();
    for (const g of games) {
      const name = g.spot || 'Unnamed spot';
      const k = name.toLowerCase();
      if (!map.has(k)) map.set(k, { spot: name, games: 0, wins: 0, top10: 0, place: 0, kills: 0, best: 100 });
      const s = map.get(k);
      s.games++; s.place += g.placement; s.kills += g.kills; s.best = Math.min(s.best, g.placement);
      if (g.placement === 1) s.wins++;
      if (g.placement <= 10) s.top10++;
    }
    return [...map.values()].map((s) => ({ spot: s.spot, games: s.games, wins: s.wins, top10: s.top10, best: s.best, avgPlace: round1(s.place / s.games), avgKills: round1(s.kills / s.games) }))
      .sort((a, b) => b.games - a.games || a.avgPlace - b.avgPlace || a.spot.localeCompare(b.spot));
  }

  function summarize(games) {
    const n = games.length;
    if (!n) return { games: 0, wins: 0, top10: 0, avgPlace: null, avgKills: null, avgDamage: null, kills: 0, bestSpot: null };
    const kills = games.reduce((s, g) => s + g.kills, 0);
    const dmg = games.filter((g) => g.damage != null);
    const spots = spotStats(games).filter((s) => s.spot !== 'Unnamed spot');
    const pool = spots.some((s) => s.games >= 2) ? spots.filter((s) => s.games >= 2) : spots;
    const bestSpot = pool.slice().sort((a, b) => a.avgPlace - b.avgPlace || b.games - a.games)[0] || null;
    return {
      games: n, wins: games.filter((g) => g.placement === 1).length, top10: games.filter((g) => g.placement <= 10).length,
      avgPlace: round1(games.reduce((s, g) => s + g.placement, 0) / n), avgKills: round1(kills / n),
      avgDamage: dmg.length ? Math.round(dmg.reduce((s, g) => s + g.damage, 0) / dmg.length) : null, kills, bestSpot,
    };
  }

  /** The name you gave the nearest earlier drop, if one is close (fraction of the map width). */
  function nearestSpot(games, x, y, maxDist) {
    let best = null, bestD = maxDist == null ? 0.035 : maxDist;
    for (const g of games) {
      if (!g.spot || g.x == null) continue;
      const d = Math.hypot(g.x - x, g.y - y);
      if (d <= bestD) { best = g.spot; bestD = d; }
    }
    return best;
  }

  /** Map POI names from /v1/map: real place names only, A→Z, no duplicates. */
  function poiNames(resp) {
    const d = (resp && resp.data) || resp || {};
    const names = new Map(); // lower-case → first spelling seen
    for (const p of Array.isArray(d.pois) ? d.pois : []) {
      const n = str(p && p.name).trim().replace(/\s+/g, ' ');
      if (n && n.length <= 40 && !/athena|\.|_/i.test(n) && /[a-z]/i.test(n) && !names.has(n.toLowerCase())) names.set(n.toLowerCase(), n);
    }
    return [...names.values()].sort((a, b) => a.localeCompare(b));
  }

  /**
   * Where /v1/map's places sit on fortnite-api.com's map picture. Measured on the 2048 px picture of 15 Dec 2026: its 14
   * place labels are centred on the POI positions to within about 1 px, with
   *   pictureX = 0.0066038 × location.x + 978.27   and   pictureY = 0.0066038 × location.y + 1016.88.
   * A new island (a new chapter) needs a new fit, so the fit is only used while most of these places are still on the map.
   */
  const MAP_FIT = {
    scale: 0.0066038 / 2048, x0: 978.27 / 2048, y0: 1016.88 / 2048,
    places: ['Biters Bay', 'Bluebell Bluffs', 'Burdies', 'Flaming Fields', 'Hungry Heights', "Peely's Point", "Pitcher's Pit",
      'Rifted Relics', 'Ripe Retreat', 'Ruins Reef', 'Signal Summit', 'Slurp Station', 'Wallside Watch', 'Weeping Waters'],
  };

  /** Named locations and landmarks as fractions of the map picture (0..1). Empty when the island no longer matches MAP_FIT. */
  function mapPlaces(resp) {
    const d = (resp && resp.data) || resp || {};
    const pois = (Array.isArray(d.pois) ? d.pois : []).filter((p) => p && typeof p === 'object');
    const major = (p) => /\.POI\./.test(str(p.id));
    const known = new Set(MAP_FIT.places.map((n) => n.toLowerCase()));
    const named = pois.filter(major);
    if (!named.length || named.filter((p) => known.has(str(p.name).trim().toLowerCase())).length * 2 < named.length) return [];
    const out = [];
    for (const p of pois) {
      const name = str(p.name).trim().replace(/\s+/g, ' ');
      const loc = p.location && typeof p.location === 'object' ? p.location : {};
      if (!name || name.length > 40 || /athena|_/i.test(name) || !Number.isFinite(loc.x) || !Number.isFinite(loc.y)) continue;
      const x = MAP_FIT.x0 + MAP_FIT.scale * loc.x, y = MAP_FIT.y0 + MAP_FIT.scale * loc.y;
      if (x >= 0 && x <= 1 && y >= 0 && y <= 1) out.push({ name, x: Math.round(x * 1e5) / 1e5, y: Math.round(y * 1e5) / 1e5, major: major(p) });
    }
    return out;
  }

  /** The place a click on the map is at: the closest one within about 150 m of a named location or 90 m of a landmark. */
  function nearestPlace(places, x, y) {
    let best = null, bestD = Infinity;
    for (const p of places || []) {
      const dist = Math.hypot(p.x - x, p.y - y);
      if (dist <= (p.major ? 0.05 : 0.03) && dist < bestD) { best = p.name; bestD = dist; }
    }
    return best;
  }

  /* ---------- Player stats (fortnite-api /v2/stats/br/v2) ---------- */

  function statBlock(s) {
    if (!s || typeof s !== 'object') return null;
    return {
      wins: num(s.wins), kills: num(s.kills), deaths: num(s.deaths), kd: num(s.kd), matches: num(s.matches),
      winRate: num(s.winRate), top10: num(s.top10), top25: num(s.top25), top3: num(s.top3), top5: num(s.top5),
      killsPerMatch: num(s.killsPerMatch), scorePerMatch: num(s.scorePerMatch), minutes: num(s.minutesPlayed),
    };
  }

  function normalizeStats(resp) {
    const d = (resp && resp.data) || resp || {};
    const all = (d.stats && d.stats.all) || {};
    return {
      name: (d.account && str(d.account.name)) || '', id: (d.account && str(d.account.id)) || '',
      level: d.battlePass ? num(d.battlePass.level) : null, progress: d.battlePass ? num(d.battlePass.progress) : null,
      overall: statBlock(all.overall), solo: statBlock(all.solo), duo: statBlock(all.duo), trio: statBlock(all.trio), squad: statBlock(all.squad),
    };
  }

  /** Sort leaderboard rows ({ name, stats }) by one stat; players without stats go last. */
  function rankPlayers(rows, key, dir) {
    const val = (r) => {
      if (key === 'name') return r.name.toLowerCase();
      if (key === 'level') return r.stats && r.stats.level != null ? r.stats.level : null;
      const o = r.stats && r.stats.overall;
      return o ? o[key] : null;
    };
    const sign = dir === 'asc' ? 1 : -1;
    return rows.slice().sort((a, b) => {
      const va = val(a), vb = val(b);
      if (va == null && vb == null) return a.name.localeCompare(b.name);
      if (va == null) return 1;
      if (vb == null) return -1;
      if (typeof va === 'string') return sign * va.localeCompare(vb);
      return sign * (va - vb) || a.name.localeCompare(b.name);
    });
  }

  /* ---------- Tier lists ---------- */

  const TIERS = [['S', '#ff6b6b'], ['A', '#ffa94d'], ['B', '#ffd43b'], ['C', '#8ce99a'], ['D', '#74c0fc'], ['F', '#adb5bd']];
  const uid = (p) => p + Math.random().toString(36).slice(2, 10);

  /** items: [{ name, image? }] start in the unranked pool. */
  function newTierList(name, items) {
    const list = { id: uid('t'), name: str(name).trim().slice(0, 40) || 'My tier list', tiers: TIERS.map(([label, color]) => ({ label, color, items: [] })), pool: [], items: {} };
    for (const it of items || []) addTierItem(list, it);
    return list;
  }

  function addTierItem(list, it) {
    const name = str(it && it.name).trim().slice(0, 40);
    if (!name) return null;
    const dup = Object.entries(list.items).find(([, v]) => v.name.toLowerCase() === name.toLowerCase());
    if (dup) return dup[0];
    const id = uid('i');
    list.items[id] = { name, image: safeUrl(it.image) };
    list.pool.push(id);
    return id;
  }

  const detach = (list, id) => {
    list.pool = list.pool.filter((x) => x !== id);
    for (const t of list.tiers) t.items = t.items.filter((x) => x !== id);
  };

  /** dest: 'pool' or a tier index; before: an item id to insert in front of (optional). */
  function moveTierItem(list, id, dest, before) {
    if (!list.items[id]) return list;
    detach(list, id);
    const arr = dest === 'pool' ? list.pool : (list.tiers[dest] || {}).items;
    if (!arr) { list.pool.push(id); return list; }
    const at = before ? arr.indexOf(before) : -1;
    if (at >= 0) arr.splice(at, 0, id); else arr.push(id);
    return list;
  }

  function removeTierItem(list, id) { detach(list, id); delete list.items[id]; return list; }

  function resetTierList(list) {
    for (const t of list.tiers) { list.pool.push(...t.items); t.items = []; }
    return list;
  }

  /** A tier list read back from storage or a backup file, with anything broken dropped. */
  function cleanTierList(l) {
    if (!l || typeof l !== 'object' || !Array.isArray(l.tiers)) return null;
    const items = {};
    for (const [id, v] of Object.entries(l.items || {})) {
      const name = str(v && v.name).trim().slice(0, 40);
      if (name && /^[\w-]{1,40}$/.test(id)) items[id] = { name, image: safeUrl(v.image) };
    }
    const used = new Set();
    const keep = (arr) => (Array.isArray(arr) ? arr : []).filter((id) => items[id] && !used.has(id) && used.add(id));
    const tiers = TIERS.map(([label, color], i) => ({ label, color, items: keep(l.tiers[i] && l.tiers[i].items) }));
    const pool = keep(l.pool);
    for (const id of Object.keys(items)) if (!used.has(id)) pool.push(id);
    return { id: /^[\w-]{1,40}$/.test(str(l.id)) ? l.id : uid('t'), name: str(l.name).trim().slice(0, 40) || 'My tier list', tiers, pool, items };
  }

  /* ---------- News ---------- */

  function normalizeNews(resp) {
    const d = (resp && resp.data) || resp || {};
    const list = Array.isArray(d.motds) ? d.motds : Array.isArray(d.messages) ? d.messages : [];
    return list.filter(Boolean).map((m, i) => ({
      id: str(m.id) || 'n' + i, title: str(m.title) || str(m.tabTitle) || 'News', body: str(m.body),
      image: safeUrl(m.image || m.tileImage), priority: num(m.sortingPriority),
    })).sort((a, b) => b.priority - a.priority);
  }

  /* ---------- Tournaments (CitoAPI /fortnite/tournaments/live and /upcoming) ---------- */

  /** Region groups for the filter. CitoAPI lists North America as NAE, NAC, NAW and NA. */
  const REGIONS = [['NA', 'North America'], ['EU', 'Europe'], ['BR', 'Brazil'], ['ME', 'Middle East'], ['OCE', 'Oceania'], ['ASIA', 'Asia']];
  const regionGroup = (r) => (/^NA/.test(r) ? 'NA' : r);

  /** A first guess at someone's competitive region from the browser's time zone ('all' when unsure). */
  function regionForTimeZone(tz) {
    const z = str(tz);
    if (/^(America\/(Sao_Paulo|Fortaleza|Recife|Bahia|Belem|Manaus|Cuiaba|Porto_Velho|Boa_Vista|Rio_Branco|Maceio|Araguaina|Santarem|Campo_Grande|Noronha|Argentina\/|Buenos_Aires|Santiago|Montevideo|Asuncion|Lima|Bogota|Caracas|La_Paz|Guayaquil)|Brazil\/)/.test(z)) return 'BR';
    if (/^(America\/|US\/|Canada\/|Pacific\/Honolulu$)/.test(z)) return 'NA';
    if (/^(Asia\/(Dubai|Riyadh|Qatar|Bahrain|Kuwait|Muscat|Baghdad|Amman|Beirut|Jerusalem|Tel_Aviv|Damascus|Aden)|Africa\/Cairo$)/.test(z)) return 'ME';
    if (/^(Australia\/|Pacific\/(Auckland|Fiji|Port_Moresby|Guam)$|NZ$)/.test(z)) return 'OCE';
    if (/^Asia\//.test(z)) return 'ASIA';
    if (/^(Europe\/|Africa\/|Atlantic\/)/.test(z)) return 'EU';
    return 'all';
  }

  const timeOf = (v) => { const t = Date.parse(str(v)); return Number.isFinite(t) ? t : null; };

  /** One team on a live leaderboard. */
  function cupRow(r) {
    if (!r || typeof r !== 'object') return null;
    let team = (Array.isArray(r.teamMembers) ? r.teamMembers : [])
      .map((m) => ({ id: str(m && m.accountId).slice(0, 64), name: str(m && m.displayName).trim().slice(0, 40) }))
      .filter((m) => m.name);
    if (!team.length && str(r.displayName).trim()) team = [{ id: str(r.accountId).slice(0, 64), name: str(r.displayName).trim().slice(0, 40) }];
    if (!team.length) return null;
    const games = (Array.isArray(r.sessions) ? r.sessions : []).filter((s) => s && typeof s === 'object')
      .map((s) => ({ n: num(s.matchNumber), place: Math.round(num(s.placement)) || null, kills: num(s.kills), points: num(s.points) }))
      .sort((a, b) => a.n - b.n);
    const places = games.map((g) => g.place).filter(Boolean);
    return {
      rank: Math.round(num(r.rank)) || null, team, score: num(r.score), kills: num(r.kills),
      matches: num(r.matchesPlayed, games.length), wins: places.filter((p) => p === 1).length,
      best: places.length ? Math.min(...places) : null, games,
    };
  }

  /** One tournament window: a round of a cup in one region (both lists share this shape). */
  function cupWindow(e) {
    if (!e || typeof e !== 'object') return null;
    const start = timeOf(e.startTime);
    if (start == null) return null;
    const end = timeOf(e.endTime);
    const regions = [...new Set((Array.isArray(e.regions) ? e.regions : []).filter((r) => typeof r === 'string' && /^[a-z]{2,6}$/i.test(r)).map((r) => r.toUpperCase()))];
    const c = e.displayColors && typeof e.displayColors === 'object' ? e.displayColors : {};
    const rows = Array.isArray(e.leaderboard) ? e.leaderboard.map(cupRow).filter(Boolean).sort((a, b) => (a.rank || 1e9) - (b.rank || 1e9)) : null;
    const eventId = str(e.eventId) || str(e.tournamentId);
    return {
      id: str(e.eventWindowId) || `${eventId}@${start}`, eventId,
      name: str(e.name).trim().slice(0, 80) || 'Tournament',
      round: str(e.windowName).trim().slice(0, 40) || (num(e.round) ? `Round ${num(e.round)}` : ''),
      regions, groups: [...new Set(regions.map(regionGroup))],
      start, end: end != null && end > start ? end : start + 3 * 3600000,
      image: safeUrl(e.squareImage || e.imageUrl || e.tileImage),
      // Epic's colours are sometimes malformed ("0664FO"), so each one is checked.
      color: hex(str(c.backgroundRight)) || hex(str(c.primary)) || '#7c6cf0',
      color2: hex(str(c.backgroundLeft)) || hex(str(c.primary)) || '#2b2f6b',
      leaderboard: rows, teams: num(e.leaderboardCount, rows ? rows.length : 0),
    };
  }

  /** CitoAPI's live or upcoming answer → tournament windows, soonest first, without duplicates. */
  function normalizeCups(resp) {
    const d = resp && typeof resp === 'object' && 'data' in resp ? resp.data : resp;
    const list = Array.isArray(d) ? d : d && typeof d === 'object' ? [...(Array.isArray(d.epic) ? d.epic : []), ...(Array.isArray(d.scheduled) ? d.scheduled : [])] : [];
    const seen = new Set();
    return list.map(cupWindow).filter((w) => w && !seen.has(w.id) && seen.add(w.id))
      .sort((a, b) => a.start - b.start || a.name.localeCompare(b.name));
  }

  /** Live windows come without their round name; the schedule has it. */
  function withSchedule(live, schedule) {
    const byId = new Map(schedule.map((w) => [w.id, w]));
    return live.map((w) => {
      const s = byId.get(w.id);
      return s && !w.round ? Object.assign({}, w, { round: s.round }) : w;
    });
  }

  /** 'live', 'soon' (within the hour), 'upcoming' or 'done', from the window's own times (cached lists go stale). */
  function cupStatus(w, now) {
    if (now >= w.end) return 'done';
    if (now >= w.start) return 'live';
    return w.start - now <= 3600000 ? 'soon' : 'upcoming';
  }

  const inRegion = (w, region) => !region || region === 'all' || w.groups.includes(region);

  /** Windows in a region that haven't ended, soonest first (optionally only the next `days` days). */
  function upcomingCups(windows, region, now, days) {
    const until = days ? now + days * 86400000 : Infinity;
    return windows.filter((w) => inRegion(w, region) && w.end > now && w.start < until).sort((a, b) => a.start - b.start || a.name.localeCompare(b.name));
  }

  /** Worth spending a request on the live leaderboards? Only while the schedule says a cup is running. */
  function anyLiveCup(windows, region, now) {
    return windows.some((w) => inRegion(w, region) && w.start <= now && now < w.end);
  }

  /** Your players found in live leaderboards: by Epic account id when known, otherwise by exact name. */
  function playersInCups(windows, players) {
    const ids = new Set(), names = new Map();
    for (const p of players || []) {
      if (p && p.id) ids.add(String(p.id));
      if (p && p.name) names.set(String(p.name).toLowerCase(), p);
    }
    const found = [];
    for (const w of windows) {
      for (const row of w.leaderboard || []) {
        const m = row.team.find((t) => (t.id && ids.has(t.id)) || names.has(t.name.toLowerCase()));
        if (m) found.push({ window: w, row, name: m.name });
      }
    }
    return found.sort((a, b) => (a.row.rank || 1e9) - (b.row.rank || 1e9));
  }

  /* ---------- Game version (fortnite-api /v2/aes) and season (api-fortnite.com /api/v1/season) ---------- */

  /** Only the version and date are kept; the encryption keys in that answer are of no use here. */
  function gameVersion(resp) {
    const d = (resp && resp.data) || resp || {};
    const m = /Release-(\d+\.\d+)/.exec(str(d.build));
    if (!m) return null;
    const t = timeOf(d.updated);
    return { version: m[1], updated: t == null ? '' : new Date(t).toISOString() };
  }

  function normalizeSeason(resp) {
    const d = resp && typeof resp === 'object' && resp.data && typeof resp.data === 'object' && !Array.isArray(resp.data) ? resp.data : resp || {};
    const start = timeOf(d.seasonDateBegin), end = timeOf(d.seasonDateEnd);
    if (end == null) return null;
    return { number: Math.round(num(d.seasonNumber)) || null, start: start == null ? '' : new Date(start).toISOString(), end: new Date(end).toISOString() };
  }

  /* ---------- Replay files (api-fortnite.com /api/v1/parsing/stats) ---------- */

  const numOrNull = (v) => {
    const n = typeof v === 'string' && v.trim() !== '' ? Number(v) : v;
    return typeof n === 'number' && Number.isFinite(n) ? n : null;
  };

  /** What a parsed replay can fill in on the game form. Anything missing stays null. */
  function replayStats(resp) {
    const d = resp && typeof resp === 'object' && resp.data && typeof resp.data === 'object' ? resp.data : resp || {};
    const s = d.stats && typeof d.stats === 'object' ? d.stats : d;
    const placement = numOrNull(s.placement);
    let accuracy = numOrNull(s.accuracy);
    if (accuracy != null && accuracy <= 1) accuracy *= 100; // a fraction or a percentage, depending on the parser
    const kills = numOrNull(s.elims != null ? s.elims : s.eliminations != null ? s.eliminations : s.kills);
    const damage = numOrNull(s.damage != null ? s.damage : s.damageDealt);
    return {
      name: str(d.name).trim().slice(0, 40),
      placement: placement != null && placement >= 1 && placement <= 100 ? Math.round(placement) : null,
      kills: kills == null ? null : Math.max(0, Math.round(kills)),
      damage: damage == null ? null : Math.max(0, Math.round(damage)),
      accuracy: accuracy == null ? null : Math.round(Math.min(100, Math.max(0, accuracy))),
      assists: numOrNull(s.assists), damageTaken: numOrNull(s.damageTaken),
      built: numOrNull(s.matsUsed), farmed: numOrNull(s.matsFarm), players: numOrNull(s.totalPlayers),
    };
  }

  /** A short note for the game, from the replay's extra numbers. */
  function replayNote(r) {
    const nf = (v) => Math.round(v).toLocaleString('en-US');
    const parts = [];
    if (r.accuracy != null) parts.push(`${r.accuracy}% accuracy`);
    if (r.assists != null) parts.push(`${nf(r.assists)} assist${r.assists === 1 ? '' : 's'}`);
    if (r.damageTaken != null) parts.push(`${nf(r.damageTaken)} damage taken`);
    if (r.built != null) parts.push(`${nf(r.built)} mats used`);
    if (r.farmed != null) parts.push(`${nf(r.farmed)} mats farmed`);
    if (r.players != null) parts.push(`${nf(r.players)} players`);
    return parts.length ? `From replay: ${parts.join(' · ')}` : '';
  }

  /* ---------- Backups ---------- */

  /** A saved-item record (wishlist or locker): only the fields the hub shows. */
  function cleanSaved(v) {
    if (!v || typeof v !== 'object' || !v.id) return null;
    return { id: String(v.id).slice(0, 120), name: str(v.name).slice(0, 80) || String(v.id), type: str(v.type).slice(0, 40), color: hex(str(v.color).replace('#', '')) || '#b1b1b1', image: safeUrl(v.image) };
  }

  function cleanBackup(obj, now) {
    if (!obj || typeof obj !== 'object' || obj.app !== 'fortnite-hub') throw new Error('This file is not a Fortnite Hub backup.');
    const savedMap = (m) => {
      const out = {};
      for (const v of Object.values(m && typeof m === 'object' ? m : {})) { const c = cleanSaved(v); if (c) out[c.id] = c; }
      return out;
    };
    const players = (Array.isArray(obj.players) ? obj.players : [])
      .filter((p) => p && typeof p.name === 'string' && p.name.trim())
      .slice(0, 50).map((p) => ({ name: p.name.trim().slice(0, 40), platform: ['epic', 'psn', 'xbl'].includes(p.platform) ? p.platform : 'epic', me: !!p.me, id: /^[0-9a-f]{32}$/i.test(str(p.id)) ? p.id.toLowerCase() : '' }));
    const settings = obj.settings && typeof obj.settings === 'object' ? obj.settings : {};
    return {
      games: (Array.isArray(obj.games) ? obj.games : []).map((g) => cleanGame(g, now)).filter(Boolean),
      wish: savedMap(obj.wish), owned: savedMap(obj.owned), players,
      tiers: (Array.isArray(obj.tiers) ? obj.tiers : []).map(cleanTierList).filter(Boolean),
      settings: { name: str(settings.name).trim().slice(0, 24) },
    };
  }

  const api = {
    RARITY_COLORS, KINDS, MODES, PLACE_LABEL, TIERS,
    safeUrl, hex, brItem, normalizeShop, groupSections, filterOffers, sortOffers, isWished, isOwned, wishlistInShop,
    fmtDuration, msToReset, leavesIn, shopSeen,
    placeClass, localDay, cleanGame, filterGames, spotStats, summarize, nearestSpot, poiNames, mapPlaces, nearestPlace,
    normalizeStats, rankPlayers,
    newTierList, addTierItem, moveTierItem, removeTierItem, resetTierList, cleanTierList,
    normalizeNews, cleanSaved, cleanBackup,
    REGIONS, regionForTimeZone, normalizeCups, withSchedule, cupStatus, upcomingCups, anyLiveCup, playersInCups,
    gameVersion, normalizeSeason, replayStats, replayNote,
  };
  root.FNLogic = api;
})(typeof window !== 'undefined' ? window : globalThis);
