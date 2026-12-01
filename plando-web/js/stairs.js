// Stair Shuffle: which staircase leads where, and what can be reached.
//
// The plando's "stairs" is a list of pairs of staircases. Every staircase that
// Stair Shuffle can connect is in exactly one pair, and going down/up one of
// them takes you to the other (see common/stair_shuffle.c).

import * as D from './data.js';
import { DUNGEON_MAPS, VANILLA_STAIRS } from './dungeons.js';
import { clone } from './util.js';

export { DUNGEON_MAPS, VANILLA_STAIRS };

// With Short Charlock the throne room has no staircase; the one added on
// Charlock's top floor takes its place. The editor always stores the throne
// room's, and the file uses whichever exists.
export const THRONE_STAIRS = { map: 'charlock_throne_room', x: 10, y: 29 };
export const TOP_STAIRS = { map: 'charlock', x: 10, y: 19 };
export const DRAGONLORD = { map: 'charlock_throne_room', x: 16, y: 24 };
// Charlock's staircase behind the throne, hidden until the hero searches there
export const HIDDEN_STAIRS = { map: 'charlock', x: 10, y: 1 };

export const GROUPS = [
  ['Charlock', ['charlock', 'charlock_cave_1', 'charlock_cave_2', 'charlock_cave_3', 'charlock_cave_4',
    'charlock_cave_5', 'charlock_cave_6', 'charlock_throne_room']],
  ['Mountain Cave', ['mountain_cave_1', 'mountain_cave_2']],
  ["Garin's Grave", ['garins_grave_1', 'garins_grave_2', 'garins_grave_3', 'garins_grave_4']],
  ["Erdrick's Cave", ['erdricks_cave_1', 'erdricks_cave_2']],
];

export const key = e => `${e.map}:${e.x},${e.y}`;
const same = (a, b) => a.map === b.map && a.x === b.x && a.y === b.y;
export const label = e => `${D.MAP_LABELS[e.map]} (${e.x}, ${e.y})`;
const ALL = new Map(VANILLA_STAIRS.flat().map(e => [key(e), e]));

export const canonical = e => (same(e, TOP_STAIRS) ? { ...THRONE_STAIRS } : { map: e.map, x: e.x, y: e.y });
/** Where a staircase actually is with these flags */
export const position = (e, short) => (short && same(e, THRONE_STAIRS) ? TOP_STAIRS : e);

/** Why a list of pairs isn't a valid set of stairs, or null if it is */
export function pairingProblem(pairs) {
  if (!Array.isArray(pairs)) return 'it is not a list';
  const used = new Set();
  for (const pair of pairs) {
    if (!Array.isArray(pair) || pair.length !== 2) return 'every entry must be a pair of staircases';
    for (const e of pair) {
      if (!e || typeof e !== 'object' || !ALL.has(key(canonical(e))))
        return `there is no staircase to connect at ${e && e.map} (${e && e.x}, ${e && e.y})`;
      const k = key(canonical(e));
      if (used.has(k)) return `${label(canonical(e))} is used more than once`;
      used.add(k);
    }
  }
  const missing = [...ALL.keys()].filter(k => !used.has(k));
  if (missing.length) return `${missing.length} staircase(s) aren't connected, such as ${label(ALL.get(missing[0]))}`;
  return null;
}

export const canonicalPairs = pairs => pairs.map(p => p.map(canonical));
export const filePairs = (pairs, short) => pairs.map(p => p.map(e => ({ ...position(e, short) })));

/** staircase key -> [pair index, the staircase it leads to] */
export function partners(pairs) {
  const m = new Map();
  pairs.forEach((p, i) => { m.set(key(p[0]), [i, p[1]]); m.set(key(p[1]), [i, p[0]]); });
  return m;
}

export const vanillaPartner = e => partners(VANILLA_STAIRS).get(key(e))[1];

/**
 * Connects staircases a and b. The staircases they led to are connected to
 * each other, so every staircase still leads somewhere.
 */
export function connect(pairs, a, b) {
  if (same(a, b)) return pairs;
  const pm = partners(pairs);
  const [ia, a2] = pm.get(key(a));
  const [ib, b2] = pm.get(key(b));
  if (ia === ib) return pairs;
  const out = clone(pairs);
  out[ia] = [clone(a), clone(b)];
  out[ib] = [clone(a2), clone(b2)];
  return out;
}

/* ---- tiles ---- */

// dungeon tile set
export const DT = { BLOCK: 0, UP: 1, BRICK: 2, DOWN: 3, CHEST: 4, DOOR: 5, PRINCESS: 6, BLACK: 7 };
// town tile set (Charlock & its throne room)
export const TT = { GRASS: 0, DESERT: 1, WATER: 2, CHEST: 3, BLOCK: 4, UP: 5, BRICK: 6, DOWN: 7, TREES: 8,
  SWAMP: 9, BARRIER: 10, DOOR: 11, WPN_SIGN: 12, INN_SIGN: 13, BRIDGE: 14, COUNTER: 15 };

export function walkable(town, t) {
  if (town) return ![TT.WATER, TT.BLOCK, TT.WPN_SIGN, TT.INN_SIGN, TT.COUNTER].includes(t);
  return t !== DT.BLOCK && t !== DT.PRINCESS;
}
export const isStairs = (town, t) => (town ? t === TT.UP || t === TT.DOWN : t === DT.UP || t === DT.DOWN);

// doors added when chests use spots that had none in the original game (common/chests.c)
const NEW_DOORS = [['charlock_throne_room', 4, 9], ['charlock_throne_room', 7, 22]];

/** The maps as they will be in the ROM, with the plando's chests and these flags */
export function buildMaps(plando, short, vanillaChests) {
  const maps = {};
  for (const [k, m] of Object.entries(DUNGEON_MAPS))
    maps[k] = { ...m, tiles: m.rows.map(r => [...r].map(c => parseInt(c, 16))) };
  const put = (m, x, y, dungeonTile, townTile) => {
    const map = maps[m];
    if (map && y < map.h && x < map.w) map.tiles[y][x] = map.town ? townTile : dungeonTile;
  };
  for (const c of vanillaChests) put(c.map, c.x, c.y, DT.BRICK, TT.BRICK);
  const chests = plando.treasures.chests;
  if (chests.some(c => !vanillaChests.some(v => v.map === c.map && v.x === c.x && v.y === c.y))) {
    for (const [m, x, y] of D.CHEST_SPOTS) put(m, x, y, DT.BRICK, TT.BRICK);
    for (const [m, x, y] of NEW_DOORS) put(m, x, y, DT.DOOR, TT.DOOR);
  }
  for (const c of chests) put(c.map, c.x, c.y, DT.CHEST, TT.CHEST);
  if (short) {
    put(THRONE_STAIRS.map, THRONE_STAIRS.x, THRONE_STAIRS.y, DT.BRICK, TT.BRICK);
    put(TOP_STAIRS.map, TOP_STAIRS.x, TOP_STAIRS.y, DT.DOWN, TT.DOWN);
  }
  return maps;
}

/** Where the hero comes in from outside. These are assumed to be reachable. */
export function entrances(short) {
  return [
    { name: 'Charlock', ...(short ? { map: 'charlock_throne_room', x: 10, y: 29 } : { map: 'charlock', x: 10, y: 19 }) },
    { name: 'Mountain Cave', map: 'mountain_cave_1', x: 0, y: 7 },
    { name: "Garin's Grave", map: 'garins_grave_1', x: 6, y: 11 },
    { name: "Erdrick's Cave", map: 'erdricks_cave_1', x: 0, y: 0 },
  ];
}

/**
 * Finds what can be reached from each entrance (doors are assumed to be
 * openable). Returns { maps, reached: Set of keys, byEntrance, problems }
 * where problems are warnings for the player.
 */
export function analyze(plando, { short, open, vanillaChests }) {
  const maps = buildMaps(plando, short, vanillaChests);
  const pm = new Map();
  for (const [a, b] of plando.stairs) {
    const pa = position(a, short), pb = position(b, short);
    pm.set(key(pa), pb);
    pm.set(key(pb), pa);
  }
  const flood = start => {
    const seen = new Set();
    const todo = [start];
    while (todo.length) {
      const p = todo.pop();
      const map = maps[p.map];
      if (!map || p.x < 0 || p.y < 0 || p.x >= map.w || p.y >= map.h) continue;
      const k = key(p);
      if (seen.has(k)) continue;
      const t = map.tiles[p.y][p.x];
      const dl = same(p, DRAGONLORD);
      if (!walkable(map.town, t) && !dl) continue;
      seen.add(k);
      if (dl) continue;  // talked to over the counter; nothing behind him
      if (isStairs(map.town, t) && pm.has(k)) todo.push(pm.get(k));
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) todo.push({ map: p.map, x: p.x + dx, y: p.y + dy });
    }
    return seen;
  };
  const byEntrance = entrances(short).map(e => ({ entrance: e, reached: flood(e) }));
  const reached = new Set(byEntrance.flatMap(b => [...b.reached]));

  const problems = [];
  for (const c of plando.treasures.chests)
    if (maps[c.map] && !reached.has(key(c)))
      problems.push(`The chest in ${label(c)} (${D.ITEMS[c.item]}) can't be reached.`);
  if (!reached.has(key(DRAGONLORD))) {
    problems.push("The Dragonlord can't be reached: the game can't be won.");
  } else if (!short && !open) {
    const others = byEntrance.filter(b => b.entrance.name !== 'Charlock' && b.reached.has(key(DRAGONLORD)));
    if (others.length)
      problems.push(`The Dragonlord can be reached from ${others.map(b => b.entrance.name).join(' and ')}, `
        + "so the Rainbow Drop isn't needed.");
  }
  return { maps, reached, byEntrance, problems };
}
