// The Fortnite hub (/fortnite/): its pure rules (shop, drops, stats, tier lists, backups) and how it is served.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { CSP, HUB_CSP, HUB_IMG_HOSTS, HUB_API_HOSTS, HUB_PREFIX, publicFile, createHandler } from '../server.js';

const ctx = {};
vm.runInNewContext(readFileSync(new URL('../fortnite/js/logic.js', import.meta.url), 'utf8'), ctx);
const L = ctx.FNLogic;
const plain = (v) => JSON.parse(JSON.stringify(v)); // values from the vm context have their own prototypes

// A few real-shaped entries from fortnite-api.com /v2/shop (trimmed).
const SHOP = {
  status: 200,
  data: {
    hash: 'x', date: '2026-12-14T00:00:00Z', vbuckIcon: 'https://fortnite-api.com/images/vbuck.png',
    entries: [
      { regularPrice: 3000, finalPrice: 2100, offerId: 'v2:/ski', inDate: '2026-12-14T00:00:00Z', outDate: '2026-12-16T23:59:59.999Z', sortPriority: -1,
        bundle: { name: 'Winter Ski Bundle', image: 'https://fortnite-api.com/b.png' }, banner: { value: '900 V-Bucks Off' },
        layout: { name: 'Winter Legends', index: 26, rank: 190 }, colors: { color1: '5bd6e6ff', color3: '2987a7ff' }, tileSize: 'Size_1_x_1',
        brItems: [
          { id: 'CID_061', name: 'Mogul Master', type: { value: 'outfit', displayValue: 'Outfit' }, rarity: { value: 'epic', displayValue: 'Epic' }, images: { icon: 'https://fortnite-api.com/i1.png' }, set: { value: 'Winter Ski' } },
          { id: 'BID_014', name: 'Mogul Ski Bag', type: { value: 'backpack', displayValue: 'Back Bling' }, rarity: { value: 'epic', displayValue: 'Epic' }, images: { icon: 'https://fortnite-api.com/i2.png' } },
        ] },
      { regularPrice: 1500, finalPrice: 1500, offerId: 'v2:/mogul', inDate: '2026-12-14T00:00:00Z', outDate: '2026-12-16T23:59:59.999Z', sortPriority: -2,
        layout: { name: 'Winter Legends', index: 26, rank: 190 }, colors: { color1: '5bd6e6ff' },
        brItems: [
          { id: 'CID_061', name: 'Mogul Master', type: { value: 'outfit', displayValue: 'Outfit' }, rarity: { value: 'epic', displayValue: 'Epic' }, images: { featured: 'https://fortnite-api.com/f.png' } },
          { id: 'BID_014', name: 'Mogul Ski Bag', type: { value: 'backpack', displayValue: 'Back Bling' }, rarity: { value: 'epic' } },
        ] },
      { regularPrice: 500, finalPrice: 500, offerId: 'v2:/track', inDate: '2026-12-01T00:00:00Z', outDate: '2026-12-31T23:59:59.999Z', sortPriority: -101,
        layout: { name: 'Jam Tracks', index: 3, rank: 175 }, tracks: [{ id: 'sid_1', title: 'Take On Me', artist: 'a-ha', releaseYear: 1985, albumArt: 'https://cdn.fortnite-api.com/t.jpg' }] },
      { regularPrice: 300, finalPrice: 300, offerId: 'v2:/alc', inDate: '2026-12-13T00:00:00Z', outDate: '2026-12-14T23:59:59.999Z', layoutId: 'alc.0',
        brItems: [{ id: 'BID_403', name: 'Shortwave', type: { value: 'backpack', displayValue: 'Back Bling' }, rarity: { value: 'rare' }, images: { icon: 'javascript:alert(1)' } }] },
      { regularPrice: 1200, finalPrice: 1200, offerId: 'v2:/marvel', inDate: '2026-12-11T00:00:00Z', outDate: '2026-12-14T23:59:59.999Z', sortPriority: -1,
        layout: { name: 'Marvel', index: 56, rank: 184 }, tileSize: 'Size_2_x_1',
        brItems: [{ id: 'CID_A_340', name: 'Gambit', type: { value: 'outfit', displayValue: 'Outfit' }, rarity: { value: 'marvel' }, series: { value: 'MARVEL SERIES', colors: ['ed1c24ff'] } }] },
      { regularPrice: 2500, finalPrice: 2500, offerId: 'v2:/van', layout: { name: 'TMNT', index: 32, rank: 188 }, bundle: { name: 'Turtle Van' },
        cars: [{ id: 'CarBody_Frog', name: 'Turtle Van', type: { value: 'body', displayValue: 'Body' }, rarity: { value: 'epic' }, images: { large: 'https://fortnite-api.com/c.png' } }] },
      { finalPrice: 1, offerId: 'v2:/empty' },
    ],
  },
};

test('shop: normalises offers, keeps only https pictures, and knows what is new today', () => {
  const shop = plain(L.normalizeShop(SHOP));
  assert.equal(shop.offers.length, 6, 'an offer with no items is dropped');
  const ski = shop.offers.find((o) => o.id === 'v2:/ski');
  assert.equal(ski.name, 'Winter Ski Bundle');
  assert.equal(ski.kind, 'bundle');
  assert.equal(ski.price, 2100);
  assert.equal(ski.regular, 3000);
  assert.equal(ski.isNew, true);
  assert.deepEqual(ski.bg, ['#5bd6e6', '#2987a7']);
  assert.equal(ski.items.length, 2);
  assert.equal(ski.items[0].set, 'Winter Ski');
  const track = shop.offers.find((o) => o.id === 'v2:/track');
  assert.equal(track.kind, 'track');
  assert.equal(track.items[0].desc, 'a-ha · 1985');
  assert.equal(track.isNew, false);
  const alc = shop.offers.find((o) => o.id === 'v2:/alc');
  assert.equal(alc.section, 'More in the shop');
  assert.equal(alc.items[0].icon, '', 'a non-https picture is never used');
  const gambit = shop.offers.find((o) => o.id === 'v2:/marvel');
  assert.equal(gambit.color, '#ed1c24', 'series colour wins over rarity');
  assert.equal(gambit.wide, 2);
  assert.equal(shop.offers.find((o) => o.id === 'v2:/van').items[0].kind, 'car');
});

test('shop: sections in shop order, filters, sorting and what the wishlist costs today', () => {
  const shop = L.normalizeShop(SHOP);
  const groups = plain(L.groupSections(shop.offers));
  assert.deepEqual(groups.map((g) => g.name), ['Winter Legends', 'TMNT', 'Marvel', 'Jam Tracks', 'More in the shop'], 'highest layout rank first, as in game');
  assert.deepEqual(groups[0].offers.map((o) => o.id), ['v2:/ski', 'v2:/mogul'], '-1 priority first');

  const none = new Set();
  assert.equal(L.filterOffers(shop.offers, { kind: 'outfit' }, none, none).length, 2);
  assert.equal(L.filterOffers(shop.offers, { q: 'winter ski' }, none, none).length, 1, 'set names are searchable');
  assert.equal(L.filterOffers(shop.offers, { newOnly: true }, none, none).length, 2);
  const owned = new Set(['CID_061', 'BID_014']);
  assert.equal(L.filterOffers(shop.offers, { hideOwned: true }, none, owned).length, 4, 'both Mogul offers are fully owned');
  assert.equal(L.isOwned(shop.offers[0], new Set(['CID_061'])), false, 'a bundle is owned only when every item is');

  assert.deepEqual(plain(L.sortOffers(shop.offers, 'price-asc').map((o) => o.price)), [300, 500, 1200, 1500, 2100, 2500]);
  const w = L.wishlistInShop(shop.offers, new Set(['CID_061', 'sid_1']));
  assert.equal(w.items, 2);
  assert.equal(w.total, 1500 + 500, 'the cheapest offer for each wished item, counted once');
  assert.equal(L.wishlistInShop(shop.offers, new Set(['CID_061', 'BID_014'])).total, 1500);
});

test('shop clock: resets at 00:00 UTC; "last day" and durations read plainly', () => {
  const now = Date.parse('2026-12-14T20:30:00Z');
  assert.equal(L.msToReset(now), 3.5 * 3600 * 1000);
  assert.equal(L.fmtDuration(3.5 * 3600 * 1000), '3h 30m');
  assert.equal(L.fmtDuration(2 * 86400000 + 3600000), '2d 1h');
  assert.equal(L.fmtDuration(65000), '1m 05s');
  assert.equal(L.leavesIn('2026-12-14T23:59:59.999Z', now), 'Last day');
  assert.equal(L.leavesIn('2026-12-16T23:59:59.999Z', now), 'Leaves in 2d 3h');
  assert.equal(L.leavesIn('2026-12-13T23:59:59.999Z', now), 'Gone');
  assert.deepEqual(plain(L.shopSeen(['2026-12-01T00:00:00Z', '2026-11-01T00:00:00Z'], now)), { last: '2026-12-01', days: 13, count: 2 });
  assert.equal(L.shopSeen([], now), null);
});

test('drops: games are cleaned, grouped by landing spot and summarised', () => {
  const now = Date.parse('2026-12-14T12:00:00Z');
  assert.equal(L.cleanGame({ placement: 0 }), null);
  assert.equal(L.cleanGame({ placement: 101 }), null);
  const g = plain(L.cleanGame({ placement: '3', kills: '250', mode: 'Nope', x: 1.4, y: 0.2, dx: 0.5, date: 'bad' }, now));
  assert.equal(g.kills, 99);
  assert.equal(g.mode, 'Other');
  assert.equal(g.x, 1, 'coordinates are clamped to the map');
  assert.equal(g.dx, null, 'an elimination spot needs both coordinates');
  assert.equal(g.date, '2026-12-14');

  const games = [
    { placement: 1, kills: 8, spot: 'Tilted', x: 0.5, y: 0.5, date: '2026-12-13', mode: 'Squads' },
    { placement: 5, kills: 2, spot: 'tilted', x: 0.51, y: 0.5, date: '2026-12-12', mode: 'Squads' },
    { placement: 40, kills: 0, spot: 'Docks', x: 0.2, y: 0.8, date: '2026-11-01', mode: 'Solo' },
    { placement: 20, kills: 1, spot: '', date: '2026-12-14', mode: 'Solo' },
  ].map((x) => L.cleanGame(x, now));
  assert.deepEqual(['won', 'top3', 'top10', 'rest'].map((c) => c), [1, 3, 10, 11].map(L.placeClass));
  const spots = plain(L.spotStats(games));
  assert.deepEqual(spots[0], { spot: 'Tilted', games: 2, wins: 1, top10: 2, best: 1, avgPlace: 3, avgKills: 5 });
  assert.ok(spots.some((s) => s.spot === 'Unnamed spot'));
  const sum = plain(L.summarize(games));
  assert.equal(sum.games, 4);
  assert.equal(sum.wins, 1);
  assert.equal(sum.avgPlace, 16.5);
  assert.equal(sum.bestSpot.spot, 'Tilted', 'best spot prefers spots with 2+ games');
  assert.equal(L.filterGames(games, { days: 7 }, now).length, 3);
  assert.equal(L.filterGames(games, { result: 'top10', mode: 'Squads' }, now).length, 2);
  assert.equal(L.filterGames(games, { spot: 'TILTED' }, now).length, 2);
  assert.equal(L.nearestSpot(games, 0.505, 0.5), 'tilted');
  assert.equal(L.nearestSpot(games, 0.9, 0.1), null);
  assert.equal(L.summarize([]).avgPlace, null);
  assert.equal(sum.avgDamage, null, 'no average damage until a game has some');
});

test('drops: damage is optional, and dates are the player\'s own day', () => {
  const dmg = (v) => L.cleanGame({ placement: 2, damage: v }).damage;
  assert.equal(dmg('1234.4'), 1234);
  assert.equal(dmg(''), null);
  assert.equal(dmg(undefined), null);
  assert.equal(dmg(-5), null);
  assert.equal(dmg('lots'), null);
  assert.equal(dmg(250000), null);
  const games = [{ placement: 1, damage: 1000 }, { placement: 2, damage: 2000 }, { placement: 3 }].map((g) => L.cleanGame(g));
  assert.equal(L.summarize(games).avgDamage, 1500, 'games without damage are left out of the average');
  // 9:30 pm on 14 December wherever the test runs: still the 14th, whatever UTC says.
  assert.equal(L.localDay(new Date(2026, 11, 14, 21, 30).getTime()), '2026-12-14');
  assert.equal(L.localDay(new Date(2026, 0, 2, 0, 5).getTime()), '2026-01-02');
});

test('map: POI names are real place names only', () => {
  const names = plain(L.poiNames({ data: { pois: [{ name: 'Tilted Towers' }, { name: 'Athena.Location.X' }, { name: 'tilted towers ' }, { name: '' }, { name: 'Brutal  Beachhead' }, { name: 'Tilted Towers' }] } }));
  assert.deepEqual(names, ['Brutal Beachhead', 'Tilted Towers'], 'the same place in another case is one place');
});

test('map: places land where fortnite-api.com draws their labels, and a click is named after the nearest one', () => {
  // From the real /v1/map answer (15 Dec 2026). On the 2048 px picture the "Burdies" label is centred at (1390, 1252).
  const poi = (id, name, x, y) => ({ id: `Athena.Location.${id}`, name, location: { x, y, z: 0 } });
  const MAP = { status: 200, data: { images: {}, pois: [
    poi('POI.Generic.03', 'Burdies', 62337.30085488867, 35506.78195718359),
    poi('POI.Generic.01', 'Wallside Watch', 76610.41814951075, -13642.399836142578),
    poi('POI.Generic.10', 'Signal Summit', 1017.498329754395, -113174.22677380175),
    poi('POI.Generic.13', 'Hungry Heights', -42477.9260735568, 23758.66782876058),
    poi('POI.Generic.07', 'Flaming Fields', -97160.2854764707, 10339.103777251956),
    poi('UnNamedPOI.Landmark.18', 'Butter Barn', -70735.99945785732, 22199.999952881957),
    poi('UnNamedPOI.Landmark.24', 'Infinity Vault', 68943.99879497942, -24431.999008513358),
    poi('UnNamedPOI.Landmark.99', 'Athena.Location.Unnamed', 0, 0),
    { id: 'Athena.Location.POI.Generic.99', name: 'No location' },
    null,
  ] } };
  const places = plain(L.mapPlaces(MAP));
  assert.deepEqual(places.map((p) => p.name), ['Burdies', 'Wallside Watch', 'Signal Summit', 'Hungry Heights', 'Flaming Fields', 'Butter Barn', 'Infinity Vault']);
  const burdies = places[0];
  assert.ok(Math.abs(burdies.x * 2048 - 1390) < 2 && Math.abs(burdies.y * 2048 - 1252) < 2, `Burdies at ${burdies.x * 2048}, ${burdies.y * 2048}`);
  assert.equal(burdies.major, true);
  assert.equal(places[5].major, false);
  assert.equal(L.nearestPlace(places, burdies.x + 0.03, burdies.y + 0.02), 'Burdies', 'within about 150 m of a named place');
  const barn = places[5];
  assert.equal(L.nearestPlace(places, barn.x + 0.02, barn.y), 'Butter Barn', 'a landmark when you are on it');
  assert.equal(L.nearestPlace(places, barn.x - 0.04, barn.y), null, 'too far from anything: no guess');
  assert.equal(L.nearestPlace(places, 0.02, 0.02), null);
  assert.equal(L.nearestPlace(undefined, 0.5, 0.5), null);
  // A new island (other place names) would need a new fit, so nothing is placed rather than placed wrongly.
  const other = { data: { pois: [poi('POI.Generic.01', 'Tilted Towers', 0, 0), poi('POI.Generic.02', 'Pleasant Park', 1000, 1000), poi('POI.Generic.03', 'Burdies', 62337, 35506)] } };
  assert.deepEqual(plain(L.mapPlaces(other)), []);
  assert.deepEqual(plain(L.mapPlaces(null)), []);
});

test('stats: the API answer is reduced to what the leaderboard shows, and players rank by any column', () => {
  const st = plain(L.normalizeStats({ status: 200, data: { account: { id: 'a', name: 'Player' }, battlePass: { level: 54, progress: 40 },
    stats: { all: { overall: { wins: 12, kills: 300, kd: 1.5, matches: 210, winRate: 5.71, top10: 50, minutesPlayed: 1200 }, solo: { wins: 2 } } } } }));
  assert.equal(st.name, 'Player');
  assert.equal(st.level, 54);
  assert.equal(st.overall.winRate, 5.71);
  assert.equal(st.overall.minutes, 1200);
  assert.equal(st.solo.wins, 2);
  assert.equal(st.duo, null);
  const rows = [{ name: 'b', stats: { overall: { wins: 3 } } }, { name: 'a', stats: null }, { name: 'c', stats: { overall: { wins: 9 } } }];
  assert.deepEqual(plain(L.rankPlayers(rows, 'wins', 'desc')).map((r) => r.name), ['c', 'b', 'a'], 'no stats go last');
  assert.deepEqual(plain(L.rankPlayers(rows, 'wins', 'asc')).map((r) => r.name), ['b', 'c', 'a']);
  assert.deepEqual(plain(L.rankPlayers(rows, 'name', 'asc')).map((r) => r.name), ['a', 'b', 'c']);
});

test('tier lists: add, move, insert before, remove, reset, and survive a broken saved copy', () => {
  const l = L.newTierList('  Weapons ', [{ name: 'Shotgun' }, { name: 'SMG' }, { name: 'shotgun' }, { name: '' }]);
  assert.equal(l.name, 'Weapons');
  assert.equal(l.pool.length, 2, 'duplicates (any case) and blanks are skipped');
  const [shotgun, smg] = l.pool;
  L.moveTierItem(l, smg, 0);
  L.moveTierItem(l, shotgun, 0, smg);
  assert.deepEqual(plain(l.tiers[0].items), [shotgun, smg]);
  assert.equal(l.pool.length, 0);
  L.moveTierItem(l, smg, 'pool');
  assert.deepEqual(plain(l.pool), [smg]);
  L.resetTierList(l);
  assert.equal(l.pool.length, 2);
  L.removeTierItem(l, shotgun);
  assert.equal(l.items[shotgun], undefined);

  const fixed = plain(L.cleanTierList({ id: 'x', name: 'N', tiers: [{ items: ['a', 'a', 'ghost'] }], pool: ['b'], items: { a: { name: 'A', image: 'http://insecure' }, b: { name: 'B' }, c: { name: 'C' }, 'bad id!': { name: 'D' } } }));
  assert.deepEqual(fixed.tiers[0].items, ['a'], 'no duplicates, no unknown ids');
  assert.deepEqual(fixed.pool, ['b', 'c'], 'items in no row go back to the pool');
  assert.equal(fixed.items.a.image, '');
  assert.equal(fixed.tiers.length, 6);
  assert.equal(L.cleanTierList(null), null);
});

test('backups: only hub files are accepted, everything is cleaned, and the API key is never part of one', () => {
  assert.throws(() => L.cleanBackup({ games: [] }), /not a Fortnite Hub backup/);
  const b = plain(L.cleanBackup({
    app: 'fortnite-hub',
    games: [{ placement: 2, spot: 'Docks' }, { placement: 'x' }],
    wish: { a: { id: 'a', name: 'A', image: 'javascript:alert(1)', color: '#ff0000' }, junk: 5 },
    owned: [],
    players: [{ name: ' Me ', platform: 'mars', me: true }, { name: '' }],
    tiers: [{ tiers: [], items: {} }, 'nope'],
    settings: { name: 'Sam', apiKey: 'secret' },
  }, Date.parse('2026-12-14T00:00:00Z')));
  assert.equal(b.games.length, 1);
  assert.deepEqual(b.wish, { a: { id: 'a', name: 'A', type: '', color: '#ff0000', image: '' } });
  assert.deepEqual(b.players, [{ name: 'Me', platform: 'epic', me: true, id: '' }]);
  const ids = plain(L.cleanBackup({ app: 'fortnite-hub', players: [{ name: 'A', id: '419C636586AF49F2886A97A3CFEF22D3' }, { name: 'B', id: '../../etc' }] }).players);
  assert.deepEqual(ids.map((x) => x.id), ['419c636586af49f2886a97a3cfef22d3', ''], 'only real Epic account ids are kept');
  assert.equal(b.tiers.length, 1);
  assert.deepEqual(b.settings, { name: 'Sam' });
});

test('news: newest priority first, https pictures only', () => {
  const n = plain(L.normalizeNews({ data: { motds: [{ id: '1', title: 'A', body: 'x', image: 'https://a/1.png', sortingPriority: 1 }, { id: '2', tabTitle: 'B', image: 'http://b', sortingPriority: 5 }] } }));
  assert.deepEqual(n.map((x) => x.id), ['2', '1']);
  assert.equal(n[0].title, 'B');
  assert.equal(n[0].image, '');
});

// CitoAPI's answers, trimmed from real ones: /fortnite/tournaments/upcoming (data.epic) and /fortnite/tournaments/live (data[]).
const H = 3600000;
const T0 = Date.parse('2026-12-14T23:00:00.000Z');
const iso = (t) => new Date(t).toISOString();
const COLORS = { primary: '977EA5', secondary: null, backgroundLeft: '0664FO', backgroundRight: '8912FF' };
const NA = ['NAE', 'NAC', 'NA', 'NAW'];
const SCHEDULE = {
  success: true,
  data: {
    epic: [
      { tournamentId: 'epicgames_S44_TriosCashCup_NAE', eventId: 'epicgames_S44_TriosCashCup_NAE', eventWindowId: 'S44_TriosCashCup_Event2Round1_NAE', name: 'Trios Cash Cup Battle Royale', windowName: 'Round 2', round: 2, regions: NA,
        squareImage: 'https://cdn2.unrealengine.com/sq.jpg', imageUrl: 'https://cdn2.unrealengine.com/i.jpg', displayColors: COLORS, startTime: iso(T0), endTime: iso(T0 + 3 * H), status: 'live' },
      { eventId: 'epicgames_S44_RankedCup_EU', eventWindowId: 'S44_RankedCup_EU', name: 'Ranked Cup', round: 3, regions: ['EU'], imageUrl: 'javascript:alert(1)', displayColors: { backgroundRight: 'zz', primary: null },
        startTime: iso(T0 + 30 * 60000), endTime: null, status: 'upcoming' },
      { eventId: 'epicgames_S44_Old_NAE', eventWindowId: 'S44_Old_NAE', name: 'Old Cup', regions: ['NAE'], startTime: iso(T0 - 26 * H), endTime: iso(T0 - 23 * H), status: 'recent' },
      { eventId: 'epicgames_S44_Late_OCE', eventWindowId: 'S44_Late_OCE', name: 'Late Cup', regions: ['OCE', '<b>'], startTime: iso(T0 + 9 * 24 * H), endTime: iso(T0 + 9 * 24 * H + 2 * H) },
      { eventWindowId: 'S44_TriosCashCup_Event2Round1_NAE', name: 'Duplicate', startTime: iso(T0), endTime: iso(T0 + H) },
      { name: 'No start time' },
      null,
    ],
    scheduled: [],
  },
};
const session = (matchNumber, placement, kills, points) => ({ sessionId: 's' + matchNumber, matchNumber, placement, kills, points, timeAlive: 900 });
const LIVE = {
  success: true,
  last_updated: '2026-12-15T00:01:04.065Z',
  count: 1,
  data: [{
    eventId: 'epicgames_S44_TriosCashCup_NAE', eventWindowId: 'S44_TriosCashCup_Event2Round1_NAE', name: 'Trios Cash Cup Battle Royale', regions: NA,
    squareImage: 'https://cdn2.unrealengine.com/sq.jpg', displayColors: COLORS, startTime: iso(T0), endTime: iso(T0 + 3 * H), isLive: true, leaderboardCount: 100,
    leaderboard: [
      { rank: 2, displayName: 'Second', accountId: 'b'.repeat(32), teamMembers: [], score: 150, kills: 30, matchesPlayed: 2, sessions: [session(2, 4, 10, 40), session(1, 7, 20, 60)] },
      { rank: 1, displayName: 'Twis Rapid 555', accountId: '419c636586af49f2886a97a3cfef22d3',
        teamMembers: [{ accountId: '419c636586af49f2886a97a3cfef22d3', displayName: 'Twis Rapid 555' }, { accountId: '87a8e3b6537941d58bbee06b9ac19b6a', displayName: 'elite josh10' }, { accountId: 'c'.repeat(32), displayName: '' }],
        score: 207, kills: 77, matchesPlayed: 3, sessions: [session(3, 1, 30, 90), session(1, 1, 25, 70), session(2, 3, 22, 47), 'junk'] },
      { rank: 3, teamMembers: [] },
      'junk',
    ],
  }],
  delayed: { delay_seconds: 60 },
};

test('tournaments: CitoAPI windows are cleaned, deduplicated and sorted', () => {
  const ws = plain(L.normalizeCups(SCHEDULE));
  assert.deepEqual(ws.map((w) => w.name), ['Old Cup', 'Trios Cash Cup Battle Royale', 'Ranked Cup', 'Late Cup']);
  const [, cash, ranked, late] = ws;
  assert.equal(cash.id, 'S44_TriosCashCup_Event2Round1_NAE');
  assert.equal(cash.round, 'Round 2');
  assert.deepEqual(cash.regions, NA);
  assert.deepEqual(cash.groups, ['NA'], 'every North American server counts as NA');
  assert.equal(cash.image, 'https://cdn2.unrealengine.com/sq.jpg', 'the square picture first');
  assert.equal(cash.color, '#8912ff');
  assert.equal(cash.color2, '#977ea5', 'a malformed colour ("0664FO") falls back to the primary one');
  assert.equal(cash.leaderboard, null, 'the schedule has no leaderboards');
  assert.equal(ranked.round, 'Round 3', 'a round number becomes a name');
  assert.equal(ranked.image, '', 'only https pictures');
  assert.equal(ranked.color, '#7c6cf0');
  assert.equal(ranked.end - ranked.start, 3 * H, 'no end time: assume three hours');
  assert.deepEqual(late.regions, ['OCE'], 'region codes are checked');
  assert.deepEqual(plain(L.normalizeCups({ success: true, data: { epic: null } })), []);
  assert.deepEqual(plain(L.normalizeCups(null)), []);
});

test('tournaments: live leaderboards keep teams, points and every game', () => {
  const live = plain(L.withSchedule(L.normalizeCups(LIVE), L.normalizeCups(SCHEDULE)));
  assert.equal(live.length, 1);
  const w = live[0];
  assert.equal(w.round, 'Round 2', 'the round name comes from the schedule');
  assert.equal(w.teams, 100);
  assert.deepEqual(w.leaderboard.map((r) => r.rank), [1, 2], 'sorted by rank, rows without a player dropped');
  const [first, second] = w.leaderboard;
  assert.deepEqual(first.team, [{ id: '419c636586af49f2886a97a3cfef22d3', name: 'Twis Rapid 555' }, { id: '87a8e3b6537941d58bbee06b9ac19b6a', name: 'elite josh10' }]);
  assert.equal(first.score, 207);
  assert.equal(first.kills, 77);
  assert.equal(first.matches, 3);
  assert.equal(first.wins, 2);
  assert.equal(first.best, 1);
  assert.deepEqual(first.games.map((g) => g.n), [1, 2, 3], 'games in the order they were played');
  assert.deepEqual(second.team, [{ id: 'b'.repeat(32), name: 'Second' }], 'a solo player without team members');
  assert.equal(second.wins, 0);
  assert.equal(second.best, 4);
});

test('tournaments: status, region filters and finding your players', () => {
  const ws = L.normalizeCups(SCHEDULE);
  const cash = ws.find((w) => w.name.startsWith('Trios'));
  assert.equal(L.cupStatus(cash, T0 - 2 * H), 'upcoming');
  assert.equal(L.cupStatus(cash, T0 - 30 * 60000), 'soon');
  assert.equal(L.cupStatus(cash, T0 + H), 'live');
  assert.equal(L.cupStatus(cash, T0 + 3 * H), 'done');

  const names = (list) => plain(list).map((w) => w.name);
  const now = T0 + 10 * 60000;
  assert.deepEqual(names(L.upcomingCups(ws, 'NA', now, 7)), ['Trios Cash Cup Battle Royale'], 'finished cups are gone');
  assert.deepEqual(names(L.upcomingCups(ws, 'EU', now, 7)), ['Ranked Cup']);
  assert.deepEqual(names(L.upcomingCups(ws, 'all', now, 7)), ['Trios Cash Cup Battle Royale', 'Ranked Cup']);
  assert.deepEqual(names(L.upcomingCups(ws, 'OCE', now, 0)), ['Late Cup'], 'no day limit');
  assert.equal(L.anyLiveCup(ws, 'NA', now), true);
  assert.equal(L.anyLiveCup(ws, 'EU', now), false, 'no live request when nothing runs in your region');
  assert.equal(L.anyLiveCup(ws, 'all', T0 - H), false);

  const live = L.normalizeCups(LIVE);
  const found = plain(L.playersInCups(live, [{ name: 'ELITE JOSH10' }, { name: 'Renamed', id: 'b'.repeat(32) }, { name: 'Nobody' }]));
  assert.deepEqual(found.map((f) => [f.row.rank, f.name]), [[1, 'elite josh10'], [2, 'Second']], 'by name (any case) or by account id');
  assert.deepEqual(plain(L.playersInCups(live, [])), []);
});

test('tournaments: a first guess at your region from your time zone', () => {
  const cases = { 'America/New_York': 'NA', 'America/Los_Angeles': 'NA', 'America/Sao_Paulo': 'BR', 'America/Argentina/Buenos_Aires': 'BR',
    'Europe/London': 'EU', 'Africa/Lagos': 'EU', 'Asia/Dubai': 'ME', 'Asia/Riyadh': 'ME', 'Australia/Sydney': 'OCE', 'Pacific/Auckland': 'OCE',
    'Asia/Tokyo': 'ASIA', 'Asia/Singapore': 'ASIA', UTC: 'all', '': 'all', undefined: 'all' };
  for (const [tz, region] of Object.entries(cases)) assert.equal(L.regionForTimeZone(tz === 'undefined' ? undefined : tz), region, tz);
  assert.deepEqual(plain(L.REGIONS).map(([code]) => code), ['NA', 'EU', 'BR', 'ME', 'OCE', 'ASIA']);
});

test('version and season: only the version number and dates are kept', () => {
  const aes = { status: 200, data: { build: '++Fortnite+Release-44.00-CL-61084164', mainKey: '0x' + 'a'.repeat(64), dynamicKeys: [{ key: 'x' }], updated: '2026-12-05T20:00:00Z' } };
  assert.deepEqual(plain(L.gameVersion(aes)), { version: '44.00', updated: '2026-12-05T20:00:00.000Z' });
  assert.equal(L.gameVersion({ data: { build: 'something else' } }), null);
  assert.equal(L.gameVersion(null), null);
  assert.deepEqual(plain(L.normalizeSeason({ seasonDateBegin: '2026-11-29T08:00:00Z', seasonDateEnd: '2027-02-27T08:00:00Z', seasonNumber: 44, exTime: 1 })),
    { number: 44, start: '2026-11-29T08:00:00.000Z', end: '2027-02-27T08:00:00.000Z' });
  assert.equal(L.normalizeSeason({ seasonNumber: 44 }), null, 'no end date, nothing to count down to');
  assert.equal(L.normalizeSeason({ data: { seasonDateEnd: '2027-02-27T08:00:00Z' } }).number, null);
});

test('replays: a parsed replay fills in placement, eliminations and damage, and the rest becomes a note', () => {
  const resp = { success: true, data: { name: 'Me', replayId: 'r1', version: '44.00',
    stats: { elims: 7, damage: 1234.6, accuracy: 0.314, placement: 3, assists: 2, damageTaken: 800, damageStructures: 5000, matsFarm: 1200, matsUsed: 900, totalPlayers: 98 } } };
  const r = plain(L.replayStats(resp));
  assert.deepEqual([r.name, r.placement, r.kills, r.damage, r.accuracy], ['Me', 3, 7, 1235, 31]);
  assert.equal(L.replayNote(r), 'From replay: 31% accuracy · 2 assists · 800 damage taken · 900 mats used · 1,200 mats farmed · 98 players');
  assert.equal(L.replayStats({ data: { stats: { accuracy: 31.4 } } }).accuracy, 31, 'accuracy as a percentage too');
  assert.equal(L.replayStats({ data: { stats: { accuracy: 250 } } }).accuracy, 100);
  assert.equal(L.replayStats({ data: { stats: { placement: 0 } } }).placement, null);
  assert.equal(L.replayStats({ data: { stats: { placement: '150' } } }).placement, null);
  assert.equal(L.replayStats({ data: { stats: { elims: '4', placement: '1' } } }).kills, 4, 'numbers sent as text');
  const empty = plain(L.replayStats({}));
  assert.deepEqual([empty.placement, empty.kills, empty.damage, empty.accuracy], [null, null, null, null]);
  assert.equal(L.replayNote(empty), '');
  assert.equal(L.replayNote(plain(L.replayStats({ data: { stats: { assists: 1 } } }))), 'From replay: 1 assist');
});

test('serving: the hub page is public, and only it may reach the Fortnite APIs', async () => {
  assert.ok(publicFile('/fortnite/'));
  assert.ok(publicFile('/fortnite/js/logic.js'));
  assert.equal(publicFile('/fortnite/../server.js'), null);
  // The hub's policy is the site's policy plus picture hosts and API hosts, nothing else.
  const dirs = (csp) => new Map(csp.split('; ').map((d) => { const [name, ...vals] = d.split(' '); return [name, vals]; }));
  const site = dirs(CSP), hubDirs = dirs(HUB_CSP);
  assert.deepEqual([...hubDirs.keys()], [...site.keys()]);
  for (const [name, vals] of site) {
    const extra = name === 'img-src' ? HUB_IMG_HOSTS : name === 'connect-src' ? HUB_API_HOSTS : [];
    assert.deepEqual(hubDirs.get(name), [...vals, ...extra], name);
  }
  assert.deepEqual(HUB_API_HOSTS, ['https://fortnite-api.com', 'https://api.citoapi.com', 'https://prod.api-fortnite.com']);
  for (const host of [...HUB_IMG_HOSTS, ...HUB_API_HOSTS]) assert.match(host, /^https:\/\/(\*\.)?[a-z0-9.-]+\.[a-z]+$/, host);
  assert.doesNotMatch(HUB_CSP, /unsafe-eval|script-src[^;]*https/);

  const handle = createHandler({});
  const call = (url) => new Promise((resolve) => {
    const headers = {};
    const res = { statusCode: 200, headersSent: false, setHeader: (k, v) => { headers[k.toLowerCase()] = v; }, end: () => resolve({ status: res.statusCode, headers }) };
    handle({ url, method: 'GET', headers: {} }, res);
  });
  const hub = await call('/fortnite/');
  assert.equal(hub.status, 200);
  assert.equal(hub.headers['content-security-policy'], HUB_CSP);
  assert.equal((await call('/')).headers['content-security-policy'], CSP, 'the rest of the site keeps the strict policy');
  const redirect = await call('/fortnite');
  assert.equal(redirect.status, 308);
  assert.equal(redirect.headers.location, HUB_PREFIX);
});

test('vercel.json: the strict policy covers everything except the hub, which gets the same headers plus its hosts', () => {
  const v = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'));
  const rule = (src) => v.headers.find((h) => h.source === src);
  const cspOf = (r) => r.headers.find((h) => h.key === 'Content-Security-Policy').value;
  const main = rule('/((?!fortnite/).*)');
  const hub = rule('/fortnite/(.*)');
  assert.ok(main && hub);
  assert.equal(cspOf(main), CSP);
  assert.equal(cspOf(hub), HUB_CSP);
  assert.deepEqual(hub.headers.map((h) => h.key), main.headers.map((h) => h.key), 'the hub keeps every other security header');
  assert.ok(v.redirects.some((r) => r.source === '/fortnite' && r.destination === '/fortnite/'));
  const re = /^\/((?!fortnite\/).*)$/;
  assert.ok(re.test('/') && re.test('/lab.html') && re.test('/fortnite') && !re.test('/fortnite/') && !re.test('/fortnite/js/app.js'));
});
