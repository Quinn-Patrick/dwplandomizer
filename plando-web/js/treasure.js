// The maps on the Treasure tab: chest locations, search spots and where the
// princess can be held (Random Princess Location). Also the dungeon tile
// helpers shared with the Stairs tab.

import * as D from './data.js';
import { DUNGEON_MAPS, OTHER_MAPS } from './dungeons.js';
import { NPC_AREAS } from './npcs.js';

/* ---- tiles ---- */

// dungeon tile set
export const DT = { BLOCK: 0, UP: 1, BRICK: 2, DOWN: 3, CHEST: 4, DOOR: 5, PRINCESS: 6, BLACK: 7 };
// town tile set (towns, castles, Charlock & its throne room)
export const TT = { GRASS: 0, DESERT: 1, WATER: 2, CHEST: 3, BLOCK: 4, UP: 5, BRICK: 6, DOWN: 7, TREES: 8,
  SWAMP: 9, BARRIER: 10, DOOR: 11, WPN_SIGN: 12, INN_SIGN: 13, BRIDGE: 14, COUNTER: 15 };

export function walkable(town, t) {
  if (town) return ![TT.WATER, TT.BLOCK, TT.WPN_SIGN, TT.INN_SIGN, TT.COUNTER].includes(t);
  return t !== DT.BLOCK && t !== DT.PRINCESS;
}
export const isStairs = (town, t) => (town ? t === TT.UP || t === TT.DOWN : t === DT.UP || t === DT.DOWN);
export const isChest = (town, t) => (town ? t === TT.CHEST : t === DT.CHEST);

/* ---- the princess ---- */

// Where Random Princess Location can put Gwaelin, with the door in front of
// her, the tile her guard (the Green Dragon's fixed encounter) is on, and a
// wall some places add. The same table as random_princess_location() in
// common/dwr.c; the first is the original game's.
const P = (map, x, y, door, guard, wall = null) => ({ map, x, y, door, guard, wall });
export const PRINCESS_SPOTS = [
  P('swamp_cave', 5, 18, [5, 20], [4, 14]),
  P('erdricks_cave_1', 1, 9, [1, 8], [2, 8]),
  P('erdricks_cave_2', 5, 4, [5, 5], [5, 6]),
  P('mountain_cave_1', 8, 3, [7, 3], [5, 3]),
  P('mountain_cave_2', 11, 10, [11, 11], [12, 11], [10, 11]),
  P('garins_grave_1', 11, 12, [12, 11], [14, 12]),
  P('garins_grave_1', 5, 17, [7, 16], [10, 16]),
  P('garins_grave_2', 11, 6, [11, 5], [10, 4]),
  P('garins_grave_3', 6, 15, [8, 13], [9, 16]),
  P('garins_grave_3', 11, 17, [12, 17], [14, 17]),
  P('garins_grave_3', 8, 7, [8, 8], [8, 10]),
  P('garins_grave_3', 17, 4, [19, 5], [19, 7]),
  P('garins_grave_4', 3, 3, [3, 2], [5, 1], [2, 3]),
];
export const VANILLA_PRINCESS = PRINCESS_SPOTS[0];
export const princessKey = s => `${s.map}:${s.x},${s.y}`;
export const princessSpot = p => (p ? PRINCESS_SPOTS.find(s => s.map === p.map && s.x === p.x && s.y === p.y) : undefined);
export const princessLabel = s => `${D.MAP_LABELS[s.map]} (${s.x}, ${s.y})`;

/* ---- search spots on town maps ---- */

export const MAP_SEARCH_SPOTS = { kol: { map: 'kol', x: 9, y: 6 }, hauksness: { map: 'hauksness', x: 18, y: 12 } };

/* ---- the maps ---- */

export const GROUPS = [
  ['Tantegel', ['tantegel_throne_room', 'tantegel', 'tantegel_basement']],
  ['Towns & shrines', ['brecconary', 'garinham', 'kol', 'rimuldar', 'cantlin', 'hauksness', 'northern_shrine']],
  ['Caves', ['swamp_cave', 'mountain_cave_1', 'mountain_cave_2', 'garins_grave_1', 'garins_grave_2',
    'garins_grave_3', 'garins_grave_4', 'erdricks_cave_1', 'erdricks_cave_2']],
  ['Charlock', ['charlock_cave_1', 'charlock_cave_2', 'charlock_cave_3', 'charlock_cave_4',
    'charlock_cave_5', 'charlock_cave_6', 'charlock_throne_room']],
];

// maps whose only interest is the princess
export const PRINCESS_ONLY_MAPS = GROUPS.flatMap(([, keys]) => keys)
  .filter(k => !D.CHEST_SPOTS.some(([m]) => m === k) && !Object.values(MAP_SEARCH_SPOTS).some(s => s.map === k));

const SOURCES = (() => {
  const all = { ...OTHER_MAPS, ...DUNGEON_MAPS };
  for (const a of NPC_AREAS) if (!all[a.key]) all[a.key] = { town: true, w: a.w, h: a.h, rows: a.rows };
  return all;
})();

/** Fresh copies of maps (all of them, or the given keys), with tiles as numbers */
export function loadMaps(keys = Object.keys(SOURCES)) {
  const maps = {};
  for (const k of keys) {
    const m = SOURCES[k];
    if (m) maps[k] = { town: m.town, w: m.w, h: m.h, tiles: m.rows.map(r => [...r.slice(0, m.w)].map(c => parseInt(c, 16))) };
  }
  return maps;
}

function put(maps, m, x, y, dungeonTile, townTile) {
  const map = maps[m];
  if (map && y < map.h && x < map.w) map.tiles[y][x] = map.town ? townTile : dungeonTile;
}

// doors added when chests use spots that had none in the original game (common/chests.c)
const NEW_DOORS = [['charlock_throne_room', 4, 9], ['charlock_throne_room', 7, 22]];

/** Puts the plando's chests on the maps, as plando_place_chests() in common/chests.c does */
export function applyChests(maps, chests, vanillaChests) {
  for (const c of vanillaChests) put(maps, c.map, c.x, c.y, DT.BRICK, TT.BRICK);
  if (chests.some(c => !vanillaChests.some(v => v.map === c.map && v.x === c.x && v.y === c.y))) {
    for (const [m, x, y] of D.CHEST_SPOTS) put(maps, m, x, y, DT.BRICK, TT.BRICK);
    for (const [m, x, y] of NEW_DOORS) put(maps, m, x, y, DT.DOOR, TT.DOOR);
  }
  for (const c of chests) put(maps, c.map, c.x, c.y, DT.CHEST, TT.CHEST);
}

/** Moves the princess, as random_princess_location() in common/dwr.c does */
export function applyPrincess(maps, spot) {
  if (!spot) return;
  const v = VANILLA_PRINCESS;
  put(maps, v.map, v.x, v.y, DT.BRICK, TT.BRICK);
  put(maps, v.map, v.door[0], v.door[1], DT.BRICK, TT.BRICK);
  put(maps, spot.map, spot.x, spot.y, DT.PRINCESS, TT.BLOCK);
  put(maps, spot.map, spot.door[0], spot.door[1], DT.DOOR, TT.DOOR);
  if (spot.wall) put(maps, spot.map, spot.wall[0], spot.wall[1], DT.BLOCK, TT.BLOCK);
}

/** Short codes for items, drawn on the maps */
export const ITEM_CODES = {
  erdricks_armor: 'EA', herb: 'He', magic_key: 'Ke', torch: 'To', fairy_water: 'FW', wings: 'Wi',
  dragons_scale: 'DS', fairy_flute: 'Fl', fighters_ring: 'Ri', erdricks_token: 'Tk', gwaelins_love: 'GL',
  cursed_belt: 'CB', silver_harp: 'Hp', death_necklace: 'DN', stones_of_sunlight: 'SS',
  staff_of_rain: 'SR', erdricks_sword: 'ES', gold: 'G',
};
