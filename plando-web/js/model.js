// Editor state: the plando being edited, plus the default and original-game
// values used for "revert" buttons.

import * as D from './data.js';
import { clone, base32Decode, base32Encode } from './util.js';
import { encodedMapSize } from './mapencode.js';
import * as ST from './stairs.js';
import * as NL from './npclogic.js';
import * as TR from './treasure.js';
import { checkText } from './text.js';
import { flagPending, flagValueKey, minKeys } from './random.js';

export const state = {
  vanilla: null,   // the original game, as a plando file
  defaults: null,  // the randomizer's defaults (original game + remake values)
  plando: null,    // what is being edited
  under: {},       // editor only: overworld tile under each placed location
};

const listeners = [];
export const onChange = fn => listeners.push(fn);

let saveTimer = null;
export function changed(what) {
  listeners.forEach(fn => fn(what));
  clearTimeout(saveTimer);
  saveTimer = setTimeout(save, 400);
}

export function get(obj, path) {
  return path.reduce((o, k) => (o === undefined || o === null ? undefined : o[k]), obj);
}
export function set(obj, path, value) {
  const last = path[path.length - 1];
  const parent = path.slice(0, -1).reduce((o, k) => o[k], obj);
  parent[last] = value;
}

/* ---- flags ---- */

export function allFlagDefs() {
  return D.FLAG_GROUPS.flatMap(([, defs]) => defs);
}

/**
 * Keeps only the flags that work in plando mode. "Maybe" and "one of the above"
 * stay, to be rolled on the Settings & Flags tab.
 */
export function sanitizeFlags(str) {
  const src = base32Decode(str || D.DEFAULT_FLAGS);
  const out = new Uint8Array(25);
  for (const f of allFlagDefs()) {
    const bits = f.bits || 2;
    const mask = ((1 << bits) - 1) << f.shift;
    let v = (src[f.byte] & mask) >> f.shift;
    if (!f.options && bits === 2 && v !== 1 && !(v === 2 && !f.noMaybe)) v = 0;
    if (f.options && !(v in f.options)) v = 0;
    out[f.byte] |= v << f.shift;
  }
  return base32Encode(out);
}

/** The flags still set to "maybe", "one of the above" or another value to roll */
export const pendingFlags = () => allFlagDefs().filter(f => flagPending(f, getFlag(f)));

/** The "flag_values" key a flag needs now, or null */
export const flagValueNeeded = f => flagValueKey(f, getFlag(f));

// "flag_values": [lowest, highest]; crit_chance is also a power of 2
export const FLAG_VALUE_RANGES = { crit_chance: [1, 32], bonk_damage: [0, 80], max_keys: [1, 9], max_herbs: [0, 9] };
export const flagValueOk = (k, v) => Number.isInteger(v) && v >= FLAG_VALUE_RANGES[k][0] && v <= FLAG_VALUE_RANGES[k][1]
  && (k !== 'crit_chance' || !(v & (v - 1)));

export function getFlag(f) {
  const bytes = base32Decode(state.plando.flags);
  const bits = f.bits || 2;
  return (bytes[f.byte] >> f.shift) & ((1 << bits) - 1);
}

export function setFlag(f, value) {
  const bytes = base32Decode(state.plando.flags);
  const bits = f.bits || 2;
  const mask = ((1 << bits) - 1) << f.shift;
  bytes[f.byte] = (bytes[f.byte] & ~mask) | ((value << f.shift) & mask);
  state.plando.flags = base32Encode(bytes);
}

export const flagByName = name => allFlagDefs().find(f => f.name === name);
export const openCharlock = () => getFlag(flagByName('Open Charlock')) === 1;
export const shortCharlock = () => getFlag(flagByName('Short Charlock')) === 1;
export const stairShuffle = () => getFlag(flagByName('Stair Shuffle')) === 1;
export const randomPrincess = () => getFlag(flagByName('Random Princess Location')) === 1;

/* ---- loading ---- */

export function init(vanillaPlando) {
  const v = clone(vanillaPlando);
  delete v.flags;
  v.stairs = clone(ST.VANILLA_STAIRS);
  v.princess = princessPoint(TR.VANILLA_PRINCESS);
  v.treasures.search_guards = {};
  v.treasures.search_gold = {};
  v.npcs = { vendors: {}, dragonlord: null, dialog: {} };
  v.shops.inns = { ...D.VANILLA_INNS };
  v.shops.keys = { ...D.VANILLA_KEYS };
  v.music = D.vanillaMusic();
  v.town_entrances = clone(D.VANILLA_ENTRANCES);
  v.flag_values = {};
  state.vanilla = v;
  const d = clone(v);
  D.applyRandomizerDefaults(d);
  d.name = 'My Plando';
  d.flags = sanitizeFlags(D.DEFAULT_FLAGS);
  state.defaults = d;

  try {
    const saved = JSON.parse(localStorage.getItem('plando.editor') || 'null');
    if (saved && saved.plando) {
      state.plando = complete(saved.plando);
      state.under = saved.under || {};
      return;
    }
  } catch (e) {
    console.warn('Could not restore the saved plando', e);
  }
  reset();
}

/** Starts over with the default settings */
export function reset() {
  state.plando = clone(state.defaults);
  state.under = {};
  changed('all');
}

export function save() {
  try {
    localStorage.setItem('plando.editor', JSON.stringify({ plando: state.plando, under: state.under }));
  } catch (e) {
    console.warn('Could not save the plando', e);
  }
}

/**
 * Fills in everything a plando file left out. Missing values mean "as in the
 * original game" (that is what dwplando does), so they come from the original
 * game rather than the randomizer's defaults.
 */
export function complete(file) {
  checkShape(file);
  const p = clone(state.vanilla);
  p.name = typeof file.name === 'string' ? file.name : 'Plando';
  p.flags = sanitizeFlags(typeof file.flags === 'string' ? file.flags : D.DEFAULT_FLAGS);
  if (file.seed !== undefined) p.seed = file.seed;

  if (file.world) {
    const w = file.world;
    p.world.tiles = w.tiles.slice();
    p.world.locations = clone(w.locations);
    const cl = w.locations.charlock;
    if (w.charlock_structure) {
      stampCharlock(p.world.tiles, cl.x, cl.y);
    }
    p.world.charlock_structure = false;
    p.world.rainbow_drop = w.rainbow_drop || { x: cl.x + 3, y: cl.y };
    p.world.rainbow_bridge = w.rainbow_bridge || { x: cl.x + 2, y: cl.y };
    p.world.return_point = w.return_point || defaultReturnPoint(p.world.tiles, w.locations.tantegel);
    p.world.search_spot = w.search_spot || { x: 83, y: 113 };
  }
  if (file.treasures) {
    if (file.treasures.chests) p.treasures.chests = clone(file.treasures.chests);
    const s = file.treasures.search || {};
    for (const k of Object.keys(D.SEARCH_SPOTS)) p.treasures.search[k] = s[k] || 'none';
    p.treasures.search_guards = clone(file.treasures.search_guards || {});
    p.treasures.search_gold = clone(file.treasures.search_gold || {});
  }
  if (file.player) {
    const f = file.player;
    if (f.base_stats) p.player.base_stats = clone(f.base_stats);
    if (f.stat_gains) p.player.stat_gains = clone(f.stat_gains);
    if (f.xp) p.player.xp = clone(f.xp);
    if (f.spells) for (const k of Object.keys(D.SPELLS)) p.player.spells[k] = f.spells[k] || 0;
    if (f.spell_costs) Object.assign(p.player.spell_costs, f.spell_costs);
  }
  if (file.shops) {
    if (file.shops.weapon_shops) Object.assign(p.shops.weapon_shops, clone(file.shops.weapon_shops));
    if (file.shops.prices) Object.assign(p.shops.prices, file.shops.prices);
    if (file.shops.inns) Object.assign(p.shops.inns, file.shops.inns);
    if (file.shops.keys) Object.assign(p.shops.keys, file.shops.keys);
  }
  if (file.music) {
    if (file.music.maps) Object.assign(p.music.maps, file.music.maps);
    for (const k of [...Object.keys(D.MUSIC_EVENTS), 'flute']) if (file.music[k]) p.music[k] = file.music[k];
  }
  if (file.town_entrances) for (const [k, e] of Object.entries(file.town_entrances)) p.town_entrances[k] = { x: e.x, y: e.y };
  if (file.flag_values) p.flag_values = clone(file.flag_values);
  for (const [k, e] of Object.entries(file.enemies || {})) {
    if (!p.enemies[k]) continue;
    const t = p.enemies[k];
    for (const [f, v] of Object.entries(e)) {
      if (f === 'spell1' || f === 'spell2') Object.assign(t[f], v);
      else t[f] = v;
    }
  }
  if (file.fixed_encounters) Object.assign(p.fixed_encounters, file.fixed_encounters);
  if (file.stairs) {
    p.stairs = ST.canonicalPairs(file.stairs);
    // dwplando refuses stairs without the flag; turning it on is the likely fix
    const bytes = base32Decode(p.flags);
    bytes[2] = (bytes[2] & ~0x0c) | 0x04;
    p.flags = base32Encode(bytes);
  }
  if (file.princess) {
    p.princess = princessPoint(file.princess);
    // dwplando refuses "princess" without the flag; turning it on is the likely fix
    const bytes = base32Decode(p.flags);
    bytes[21] = (bytes[21] & ~0x03) | 0x01;
    p.flags = base32Encode(bytes);
  }
  p.npcs = { vendors: {}, dragonlord: null, dialog: {} };
  if (file.npcs) {
    const n = file.npcs;
    p.npcs.vendors = clone(n.vendors || {});
    // only the ones that differ from the original game
    for (const [k, v] of Object.entries(p.npcs.vendors)) if (NL.VANILLA_SELLER[v] === k) delete p.npcs.vendors[k];
    p.npcs.dragonlord = n.dragonlord && n.dragonlord !== NL.VANILLA_DRAGONLORD ? n.dragonlord : null;
    p.npcs.dialog = clone(n.dialog || {});
  }
  if (file.encounters) {
    const e = file.encounters;
    if (e.zones) e.zones.forEach((z, i) => { if (z) p.encounters.zones[i] = clone(z); });
    if (e.overworld) p.encounters.overworld = clone(e.overworld);
    if (e.dungeons) Object.assign(p.encounters.dungeons, e.dungeons);
  }
  return p;
}

/** Throws an Error with a readable message if a plando file can't be edited */
function checkShape(f) {
  const fail = msg => { throw new Error(msg); };
  const isInt = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
  const isPoint = v => v && typeof v === 'object' && isInt(v.x, 0, 119) && isInt(v.y, 0, 119);
  if (!f || typeof f !== 'object' || Array.isArray(f)) fail('it is not a plando file.');
  if (f.format !== undefined && f.format !== 'dwr-plando') fail('it is not a plando file ("format" is wrong).');
  if (f.version > 1) fail('it was made for a newer version of the plandomizer.');
  if (f.world) {
    const w = f.world;
    if (!Array.isArray(w.tiles) || w.tiles.length !== 120 || !w.tiles.every(r => typeof r === 'string'
        && r.length === 120 && [...r].every(c => D.TILE_CHARS.includes(c))))
      fail('the world map tiles are not valid (120 rows of 120 tile characters).');
    if (!w.locations || typeof w.locations !== 'object') fail('the world has no locations.');
    for (const l of D.LOCATIONS) {
      const v = w.locations[l.key];
      if (!(isPoint(v) || (l.kind === 'cave' && v in D.INSIDE))) fail(`the location of ${l.label} is missing or invalid.`);
    }
    for (const k of ['rainbow_drop', 'rainbow_bridge', 'return_point', 'search_spot'])
      if (w[k] !== undefined && !isPoint(w[k])) fail(`the world's "${k}" is invalid.`);
  }
  if (f.treasures && f.treasures.chests !== undefined) {
    if (!Array.isArray(f.treasures.chests) || !f.treasures.chests.every(c => c && D.MAP_LABELS[c.map]
        && isInt(c.x, 0, 255) && isInt(c.y, 0, 255) && D.ITEMS[c.item]))
      fail('the treasure chests are not valid.');
    if (!f.treasures.chests.every(c => c.guard === undefined || D.ZONE_ENEMY_KEYS.includes(c.guard)))
      fail('a chest has an unknown guard monster.');
    for (const c of f.treasures.chests) {
      if (c.gold === undefined) continue;
      if (c.item !== 'gold') fail(`the chest in ${D.MAP_LABELS[c.map]} (${c.x}, ${c.y}) has a gold amount but holds ${D.ITEMS[c.item]}.`);
      const why = D.goldProblem(c.gold);
      if (why) fail(`the gold amount of the chest in ${D.MAP_LABELS[c.map]} (${c.x}, ${c.y}) is not valid: ${why}.`);
    }
  }
  const sg = f.treasures && f.treasures.search_guards;
  if (sg !== undefined) {
    if (!sg || typeof sg !== 'object' || Array.isArray(sg)) fail('the search spot guards are not valid.');
    for (const [k, v] of Object.entries(sg)) {
      if (k === 'hauksness') fail("the Hauksness search spot can't have a guard (it has its own fixed encounter).");
      if (!D.GUARDED_SEARCH_SPOTS.includes(k) || !D.ZONE_ENEMY_KEYS.includes(v)) fail('the search spot guards are not valid.');
    }
  }
  const sgold = f.treasures && f.treasures.search_gold;
  if (sgold !== undefined) {
    if (!sgold || typeof sgold !== 'object' || Array.isArray(sgold)) fail('the search spot gold amounts are not valid.');
    const search = f.treasures.search || {};
    for (const [k, g] of Object.entries(sgold)) {
      if (!D.SEARCH_SPOTS[k]) fail(`"${k}" in the search spot gold amounts isn't a search spot.`);
      if (search[k] !== 'gold') fail(`the ${D.SEARCH_SPOTS[k]} has a gold amount but doesn't hold gold.`);
      const why = D.goldProblem(g);
      if (why) fail(`the gold amount of the ${D.SEARCH_SPOTS[k]} is not valid: ${why}.`);
    }
  }
  const e = f.encounters;
  if (e && e.zones !== undefined && (!Array.isArray(e.zones) || e.zones.length !== D.ZONE_COUNT))
    fail('the monster zones are not valid.');
  if (e && e.overworld !== undefined && !(Array.isArray(e.overworld) && e.overworld.length === 8
      && e.overworld.every(r => Array.isArray(r) && r.length === 8 && r.every(z => isInt(z, 0, D.OW_ZONE_MAX)))))
    fail('the overworld monster zones are not valid.');
  if (f.player) {
    if (f.player.stat_gains !== undefined && !(Array.isArray(f.player.stat_gains) && f.player.stat_gains.length === 29))
      fail('the stat gains are not valid.');
    if (f.player.xp !== undefined && !(Array.isArray(f.player.xp) && f.player.xp.length === 29))
      fail('the XP table is not valid.');
  }
  if (f.npcs !== undefined) {
    const n = f.npcs;
    const isObj = v => v && typeof v === 'object' && !Array.isArray(v);
    if (!isObj(n)) fail('the NPCs are not valid.');
    if (n.vendors !== undefined && !(isObj(n.vendors) && Object.entries(n.vendors).every(([k, v]) =>
        NL.SELLERS.includes(k) && NL.ROLE_BY_KEY[v])))
      fail('the vendors are not valid.');
    if (n.dragonlord !== undefined && n.dragonlord !== null && !NL.NPC_BY_KEY[n.dragonlord])
      fail(`there is no NPC "${n.dragonlord}" to be the Dragonlord.`);
    if (n.dialog !== undefined && !(isObj(n.dialog) && Object.entries(n.dialog).every(([k, v]) =>
        /^[0-9]+$/.test(k) && Number(k) < NL.DIALOG.length && typeof v === 'string')))
      fail('the dialog is not valid.');
  }
  if (f.princess !== undefined && !TR.princessSpot(f.princess))
    fail(`the princess can't be at ${f.princess && f.princess.map} (${f.princess && f.princess.x}, ${f.princess && f.princess.y}): Random Princess Location can't put her there.`);
  if (f.stairs !== undefined) {
    const problem = ST.pairingProblem(f.stairs);
    if (problem) fail(`the stairs are not valid: ${problem}.`);
  }
  if (f.shops && f.shops.weapon_shops) {
    for (const [k, list] of Object.entries(f.shops.weapon_shops))
      if (!D.SHOPS[k] || !Array.isArray(list) || !list.every(i => D.EQUIPMENT[i])) fail('the weapon shops are not valid.');
  }
  for (const [what, names] of [['inns', D.INNS], ['keys', D.KEY_SHOPS]]) {
    const v = f.shops && f.shops[what];
    if (v === undefined) continue;
    if (!v || typeof v !== 'object' || !Object.entries(v).every(([k, n]) => names[k] && isInt(n, 1, 255)))
      fail(`the ${what === 'inns' ? 'inn' : 'key'} prices are not valid (each is 1 to 255).`);
  }
  if (f.music !== undefined) {
    const m = f.music;
    if (!m || typeof m !== 'object') fail('the music is not valid.');
    if (m.maps !== undefined && !(m.maps && typeof m.maps === 'object'
        && Object.entries(m.maps).every(([k, t]) => D.VANILLA_MAP_MUSIC[k] && D.TRACKS[t])))
      fail('the music of the maps is not valid.');
    for (const k of Object.keys(m)) {
      if (k === 'maps') continue;
      if (k === 'flute') { if (!D.FLUTE_SONGS[m.flute]) fail(`there is no flute song "${m.flute}".`); continue; }
      if (!D.MUSIC_EVENTS[k] || !D.TRACKS[m[k]]) fail('the music is not valid.');
    }
  }
  if (f.flag_values !== undefined) {
    const v = f.flag_values;
    if (!v || typeof v !== 'object' || Array.isArray(v)) fail('the flag values are not valid.');
    for (const [k, n] of Object.entries(v)) {
      if (!FLAG_VALUE_RANGES[k]) fail(`there is no flag value "${k}".`);
      if (!flagValueOk(k, n)) fail(`the flag value "${k}" is not valid (${k === 'crit_chance' ? '1, 2, 4, 8, 16 or 32' : FLAG_VALUE_RANGES[k].join(' to ')}).`);
    }
  }
  if (f.town_entrances !== undefined) {
    const t = f.town_entrances;
    if (!t || typeof t !== 'object') fail('the town entrances are not valid.');
    for (const [k, e] of Object.entries(t))
      if (!D.entranceAllowed(k, e)) fail(`the entrance of ${k} can't be at (${e && e.x}, ${e && e.y}): Random Town Entrances can't put it there.`);
  }
}

/** Loads a plando file into the editor */
export function loadFile(file) {
  state.plando = complete(file);
  state.under = {};
  changed('all');
}

/** The plando file for the current editor contents */
export function toFile() {
  const p = clone(state.plando);
  const out = { format: 'dwr-plando', version: 1, name: p.name, flags: p.flags };
  if (p.seed !== undefined && p.seed !== '') out.seed = p.seed;
  for (const k of ['world', 'treasures', 'player', 'shops', 'enemies', 'fixed_encounters', 'encounters', 'music', 'town_entrances'])
    out[k] = p[k];
  if (!Object.keys(out.treasures.search_guards || {}).length) delete out.treasures.search_guards;
  if (!Object.keys(out.treasures.search_gold || {}).length) delete out.treasures.search_gold;
  const values = {};
  for (const f of allFlagDefs()) {
    const k = flagValueNeeded(f);
    if (k && p.flag_values[k] !== undefined) values[k] = p.flag_values[k];
  }
  if (Object.keys(values).length) out.flag_values = values;
  if (stairShuffle()) out.stairs = ST.filePairs(p.stairs, shortCharlock());
  if (randomPrincess()) out.princess = princessPoint(p.princess);
  const n = p.npcs;
  if (Object.keys(n.vendors).length || n.dragonlord || Object.keys(n.dialog).length) {
    out.npcs = {};
    if (Object.keys(n.vendors).length) out.npcs.vendors = n.vendors;
    if (n.dragonlord) out.npcs.dragonlord = n.dragonlord;
    if (Object.keys(n.dialog).length) out.npcs.dialog = n.dialog;
  }
  return out;
}

/** How many chests and search spots have a guard */
export function guardCount() {
  const t = state.plando.treasures;
  return t.chests.filter(c => c.guard).length + Object.keys(t.search_guards || {}).length;
}

/** The flags that change what NPCs do */
export function npcFlags() {
  return { open: openCharlock(), noKeys: getFlag(flagByName("Don't Require Magic Keys")) === 1,
    radishFinish: getFlag(flagByName('Radish Finish')) === 1 };
}

/** Every NPC with the plando's vendors and Dragonlord (see npclogic.js) */
export function npcs() {
  return NL.resolve(state.plando.npcs, npcFlags());
}

/** Where the stairs lead and what can be reached (see stairs.js) */
export function stairAnalysis() {
  return ST.analyze(state.plando, { short: shortCharlock(), open: openCharlock(),
    vanillaChests: state.vanilla.treasures.chests, princess: princess() });
}

const princessPoint = s => ({ map: s.map, x: s.x, y: s.y });

/** Where the princess is held, with her door and guard, or null if she's where she always is */
export function princess() {
  return randomPrincess() ? TR.princessSpot(state.plando.princess) || null : null;
}

/* ---- map helpers ---- */

export function stampCharlock(tiles, cx, cy) {
  const rows = tiles.map(r => r.split(''));
  const put = (x, y, c) => { if (x >= 0 && x < 120 && y >= 0 && y < 120) rows[y][x] = c; };
  for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) if (i < 0 || j !== 0) put(cx + i, cy + j, 'B');
  for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) put(cx + i, cy + j, 'W');
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) put(cx + i, cy + j, 'S');
  put(cx, cy, 'K');
  rows.forEach((r, y) => { tiles[y] = r.join(''); });
}

export function defaultReturnPoint(tiles, t) {
  const at = (x, y) => (x >= 0 && x < 120 && y >= 0 && y < 120 ? tiles[y][x] : 'W');
  for (const [dx, dy] of [[0, 1], [0, -1], [-1, 0], [1, 0]])
    if (D.isWalkable(at(t.x + dx, t.y + dy))) return { x: t.x + dx, y: t.y + dy };
  return { x: t.x, y: t.y + 1 };
}

export const tileAt = (x, y) => state.plando.world.tiles[y][x];
export function setTile(x, y, ch) {
  const rows = state.plando.world.tiles;
  rows[y] = rows[y].slice(0, x) + ch + rows[y].slice(x + 1);
}

/** The location at an overworld coordinate, if any */
export function locationAt(x, y) {
  const locs = state.plando.world.locations;
  return D.LOCATIONS.find(l => typeof locs[l.key] === 'object' && locs[l.key].x === x && locs[l.key].y === y);
}

/**
 * The highest safe value of each stat in the level table with the current
 * flags. Keep in sync with plando_stat_limits() in common/plando.c, which has
 * the details. The hero's name only ever lowers large stats, so these hold for
 * every name.
 */
export function statLimits() {
  const necklace = getFlag(flagByName('Enable Death Necklace')) === 1;
  const magicHerbs = getFlag(flagByName('Magic Herbs')) === 1;
  return {
    str: { max: 254 - 40 - 2 - (necklace ? 10 : 0),
      why: `attack = strength + Erdrick's Sword (40) + Fighter's Ring (2)${necklace ? ' + Death Necklace (10)' : ''} must stay below 255 or it overflows` },
    agi: { max: 255, why: 'one byte' },
    hp: { max: 225, why: 'herbs heal up to 30 HP and overflow above 255' },
    mp: magicHerbs
      ? { max: 225, why: 'with Magic Herbs, herbs restore up to 30 MP and overflow above 255' }
      : { max: 255, why: 'one byte' },
  };
}

/* ---- validation ---- */

export function validate() {
  const p = state.plando;
  const errors = [], warnings = [];
  const w = p.world;

  // map
  const size = encodedMapSize(w.tiles);
  if (size > D.MAP_ENCODED_LIMIT)
    errors.push(['map', `The map needs ${size} bytes but the ROM only has room for ${D.MAP_ENCODED_LIMIT}. Simplify it (fewer tile changes along each row).`]);
  const inside = { inside_tantegel: [], inside_garinham: [] };
  const seen = {};
  for (const l of D.LOCATIONS) {
    const v = w.locations[l.key];
    if (typeof v === 'string') { inside[v].push(l.label); continue; }
    const k = v.x + ',' + v.y;
    if (seen[k]) errors.push(['map', `${l.label} and ${seen[k]} are on the same tile (${k}).`]);
    seen[k] = l.label;
  }
  for (const [k, list] of Object.entries(inside))
    if (list.length !== 1)
      errors.push(['map', `Exactly one cave must be ${D.INSIDE[k].toLowerCase()} (currently ${list.length ? list.join(', ') : 'none'}).`]);
  for (let y = 0; y < 120; y++) for (let x = 0; x < 120; x++)
    if (D.LANDMARK_CHARS.includes(w.tiles[y][x]) && !seen[x + ',' + y])
      errors.push(['map', `There is a town/cave/castle tile at (${x}, ${y}) that isn't a location. Paint over it.`]);
  for (const pt of D.POINTS) {
    const v = w[pt.key];
    if (pt.key === 'rainbow_bridge') continue;
    if (!D.isWalkable(w.tiles[v.y][v.x]) && !D.LANDMARK_CHARS.includes(w.tiles[v.y][v.x]))
      warnings.push(['map', `The ${pt.label.toLowerCase()} (${v.x}, ${v.y}) can't be walked on.`]);
  }

  // treasure
  const chests = p.treasures.chests;
  if (chests.length > D.MAX_CHESTS) errors.push(['treasure', `There are ${chests.length} chests; the maximum is ${D.MAX_CHESTS}.`]);
  const coords = {};
  for (const c of chests) {
    const k = c.x + ',' + c.y;
    if (coords[k]) errors.push(['treasure', `Chests in ${D.MAP_LABELS[coords[k]]} and ${D.MAP_LABELS[c.map]} both use coordinates (${k}). The game tracks opened chests by coordinates only.`]);
    coords[k] = c.map;
  }
  for (const c of chests) {
    const why = c.gold && (c.item !== 'gold' ? "it doesn't hold gold" : D.goldProblem(c.gold));
    if (why) errors.push(['treasure', `The gold amount of the chest in ${D.MAP_LABELS[c.map]} (${c.x}, ${c.y}) can't be used: ${why}.`]);
  }
  const guards = guardCount();
  if (guards > D.MAX_GUARDS) errors.push(['treasure', `There are ${guards} treasure guards; the maximum is ${D.MAX_GUARDS}.`]);
  // the randomizer's Treasure Guards flag never guards these
  for (const c of chests)
    if (c.guard && c.map === 'tantegel_throne_room')
      warnings.push(['treasure', `The chest at (${c.x}, ${c.y}) in Tantegel's throne room is guarded by a ${D.ENEMIES[c.guard]}: the hero has to fight it at level 1 to get the ${D.ITEMS[c.item]}.`]);
  for (const [k, g] of Object.entries(p.treasures.search_guards || {}))
    if (p.treasures.search[k] === 'none')
      errors.push(['treasure', `The ${D.SEARCH_SPOTS[k]} has a guard (${D.ENEMIES[g]}) but nothing to find. Only spots with an item can be guarded.`]);
  for (const [k, g] of Object.entries(p.treasures.search_gold || {})) {
    const why = p.treasures.search[k] !== 'gold' ? "it doesn't hold gold" : D.goldProblem(g);
    if (why) errors.push(['treasure', `The gold amount of the ${D.SEARCH_SPOTS[k]} can't be used: ${why}.`]);
  }
  // the game remembers found search gold on the opened chest list, by position only
  for (const [k, item] of Object.entries(p.treasures.search)) {
    if (item !== 'gold') continue;
    const s = k === 'overworld' ? (p.world && p.world.search_spot) || { x: 83, y: 113 } : TR.MAP_SEARCH_SPOTS[k];
    const c = s && chests.find(o => o.x === s.x && o.y === s.y);
    if (c) errors.push(['treasure', `The ${D.SEARCH_SPOTS[k]} holds gold and is at (${s.x}, ${s.y}), like the chest in ${D.MAP_LABELS[c.map]}. `
      + 'The game remembers found gold by position only, so that chest would look already opened. Move one of them or put something else there.']);
  }
  // items there should be one of
  const placed = chests.map(c => c.item).concat(Object.values(p.treasures.search));
  const inShops = Object.values(p.shops.weapon_shops).flat();
  for (const item of D.UNIQUE_ITEMS) {
    const n = placed.filter(i => i === item).length + inShops.filter(i => i === item).length;
    const label = D.ITEMS[item];
    if (D.QUEST_ITEMS.includes(item) && openCharlock()) {
      // open_charlock() turns them into gold
      if (n) warnings.push(['treasure', `${n > 1 ? `${n} ${label}s are` : `The ${label} is`} placed, but Open Charlock turns quest items into Gold.`]);
      continue;
    }
    if (!n) warnings.push(['treasure', `There is no ${label} anywhere`
      + (D.QUEST_ITEMS.includes(item) ? ": the Rainbow Drop can't be made (unless Open Charlock is on)." : '.')]);
    else if (n > 1) warnings.push(['treasure', `There are ${n} ${label}s; the game only has one.`]);
  }

  // hero
  const limits = statLimits();
  const total = { ...p.player.base_stats };
  const reported = {};
  for (let lv = 1; lv <= 30; lv++) {
    for (const s of Object.keys(D.STATS)) {
      if (lv > 1) total[s] += p.player.stat_gains[lv - 2][s];
      if (total[s] > limits[s].max && !reported[s]) {
        reported[s] = true;
        errors.push(['hero', `${D.STATS[s]} reaches ${total[s]} at level ${lv}; the maximum is ${limits[s].max} (${limits[s].why}).`]);
      }
    }
  }
  // Enemies may run (1 in 4 turns) when half the hero's strength is at least
  // theirs. The 1st form running away is harmless (talk to him again); the
  // 2nd form running away breaks the game.
  if (getFlag(flagByName("Dragonlord Can't Run")) !== 1) {
    // the hero's name can lower big stats to 90% and add up to 3
    const heroStr = Math.max(total.str, Math.floor(total.str * 9 / 10) + 3);
    for (const [k, form, effect] of [
      ['dragonlord_1', '1st', "This doesn't break the game (talk to him again to fight him again), but it's annoying"],
      ['dragonlord_2', '2nd', 'This breaks the game']]) {
      const str = p.enemies[k].str;
      if (Math.floor(heroStr / 2) >= str)
        warnings.push(['enemies', `The Dragonlord's ${form} form can run away from battle: `
          + `the hero's strength can reach ${heroStr} by level 30, at least twice his ${str}. ${effect}. `
          + `Turn on "Dragonlord Can't Run" (Settings & Flags) or give him at least ${Math.floor(heroStr / 2) + 1} strength.`]);
    }
  }
  p.player.xp.forEach((v, i) => {
    if (i && v < p.player.xp[i - 1]) warnings.push(['hero', `Level ${i + 2} needs less XP than level ${i + 1}.`]);
  });
  const firstSpell = Math.min(...Object.values(p.player.spells).filter(v => v > 0));
  if (isFinite(firstSpell)) {
    let mp = p.player.base_stats.mp;
    for (let i = 0; i < firstSpell - 1; i++) mp += p.player.stat_gains[i].mp;
    if (!mp) warnings.push(['hero', `A spell is learned at level ${firstSpell} but the hero has no MP yet.`]);
  }

  // NPCs
  const np = p.npcs;
  const assign = NL.vendorAssignment(np);
  const sold = {};
  for (const role of Object.values(assign)) sold[role] = (sold[role] || 0) + 1;
  for (const r of NL.VENDOR_ROLES)
    if (sold[r.key] !== 1) errors.push(['npcs', `${r.label} is run by ${sold[r.key] || 0} NPCs; it needs exactly 1.`]);
  if (np.dragonlord) {
    const all = npcs();
    const dl = all.find(r => r.key === np.dragonlord);
    const why = dl && NL.dragonlordProblem(dl, npcFlags());
    if (why) errors.push(['npcs', `${NL.npcLabel(dl)} can't be the Dragonlord: ${why}.`]);
    const seller = Object.entries(assign).find(([k]) => k === np.dragonlord);
    if (seller) warnings.push(['npcs', `The Dragonlord is disguised as the NPC who runs ${NL.ROLE_BY_KEY[seller[1]].label}, so it won't be in the game.`]);
  }
  for (const [k, t] of Object.entries(np.dialog)) {
    const { bytes, error } = checkText(t);
    if (error) errors.push(['npcs', `Dialog ${k}: ${error}.`]);
    else if (bytes > NL.MAX_ENTRY_BYTES) errors.push(['npcs', `Dialog ${k} is ${bytes} bytes; the most is ${NL.MAX_ENTRY_BYTES}.`]);
  }
  if (Object.keys(np.dialog).length) {
    const used = NL.textUsed(np);
    if (used > NL.TEXT_SPACE) errors.push(['npcs', `The dialog text is ${used - NL.TEXT_SPACE} bytes too long to fit in the ROM (${used} / ${NL.TEXT_SPACE}).`]);
  }

  // key shops: are they all behind locked doors?
  if (!npcFlags().noKeys) {
    const entrances = { ...D.VANILLA_ENTRANCES, ...p.town_entrances };
    const keyShops = npcs().filter(r => [0x0c, 0x0d, 0x0e].includes(r.ctrl) && !r.removed && !r.dragonlord);
    if (keyShops.length && !keyShops.some(r => NL.talkableWithoutKeys(r, entrances)))
      warnings.push(['npcs', `Every key shop is behind a locked door (${keyShops.map(r => NL.npcLabel(r)).join('; ')}), so Magic Keys can only come from chests. `
        + "Turn on \"Don't Require Magic Keys\" or move a key shop if that's not what you want."]);
  }

  // princess
  if (randomPrincess() && !TR.princessSpot(p.princess))
    errors.push(['treasure', "The princess is somewhere Random Princess Location can't put her. Move her on the Treasure tab."]);

  // stairs
  if (stairShuffle()) {
    const problem = ST.pairingProblem(p.stairs);
    if (problem) errors.push(['stairs', `The stairs are not valid: ${problem}. Reset them to fix this.`]);
    else for (const msg of stairAnalysis().problems) warnings.push(['stairs', msg]);
  }

  // shops
  let items = 0;
  for (const [k, list] of Object.entries(p.shops.weapon_shops)) {
    items += list.length;
    if (!list.length) errors.push(['shops', `${D.SHOPS[k]} has no items.`]);
    if (list.length > D.SHOP_MAX_ITEMS) errors.push(['shops', `${D.SHOPS[k]} has more than ${D.SHOP_MAX_ITEMS} items.`]);
    if (new Set(list).size !== list.length) errors.push(['shops', `${D.SHOPS[k]} lists an item twice.`]);
  }
  if (items > D.SHOP_TOTAL_ITEMS) errors.push(['shops', `The shops have ${items} items in total; the game has room for ${D.SHOP_TOTAL_ITEMS}.`]);

  // flags
  for (const f of pendingFlags())
    errors.push(['settings', `"${f.name}" is ${f.options ? `"${f.options[getFlag(f)]}"` : 'Maybe'}: press "Roll" on the Settings & Flags tab to decide it, so everyone who uses this file gets the same game.`]);
  for (const f of allFlagDefs()) {
    const k = flagValueNeeded(f);
    if (!k) continue;
    const v = p.flag_values[k];
    if (v === undefined || !flagValueOk(k, v)) errors.push(['settings', `"${f.name}" needs a number: press "Roll" on the Settings & Flags tab or type one.`]);
    else if (k === 'max_keys' && v < minKeys(p))
      warnings.push(['settings', `The hero can carry at most ${v} Magic Key${v === 1 ? '' : 's'}; with these flags the randomizer's Random Key Carry gives at least ${minKeys(p)}.`]);
  }

  return { errors, warnings, mapSize: size };
}

export const isDefault = (path) => eq(get(state.plando, path), get(state.defaults, path));
