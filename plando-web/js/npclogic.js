// NPCs: what each one does with the plando's vendors and Dragonlord, which
// dialog entries it says, and whether it can be the Dragonlord. Mirrors
// npc_shenanigans() in common/dwr.c and the NPC code in common/plando.c.

import { NPC_AREAS, NPCS, DIALOG, TEXT_SPACE } from './npcs.js';
import { textBytes } from './text.js';

export { NPC_AREAS, NPCS, DIALOG, TEXT_SPACE };

export const VANILLA_DRAGONLORD = 'charlock_throne_room_1';
export const HINT_ENTRY = 0x20 + 0x2f;   // the original Dragonlord's hint (control byte $20)
export const MAX_ENTRY_BYTES = 511;
// The throne room guard the randomizer always removes
export const REMOVED_GUARD = 20;
const AREA_TANTEGEL_AFTER = 11;

export const VENDOR_ROLES = [
  [0x00, 'kol_weapons', "Kol's weapon shop"], [0x01, 'brecconary_weapons', "Brecconary's weapon shop"],
  [0x02, 'garinham_weapons', "Garinham's weapon shop"], [0x03, 'cantlin_weapons_1', "Cantlin's weapon shop 1"],
  [0x04, 'cantlin_weapons_2', "Cantlin's weapon shop 2"], [0x05, 'cantlin_weapons_3', "Cantlin's weapon shop 3"],
  [0x06, 'rimuldar_weapons', "Rimuldar's weapon shop"], [0x07, 'kol_items', "Kol's item shop"],
  [0x08, 'brecconary_items', "Brecconary's item shop"], [0x09, 'garinham_items', "Garinham's item shop"],
  [0x0a, 'cantlin_items_1', "Cantlin's item shop 1"], [0x0b, 'cantlin_items_2', "Cantlin's item shop 2"],
  [0x0c, 'cantlin_keys', "Cantlin's key shop"], [0x0e, 'tantegel_keys', "Tantegel's key shop"],
  [0x0f, 'brecconary_fairy_water', "Brecconary's Fairy Water"], [0x10, 'cantlin_fairy_water', "Cantlin's Fairy Water"],
  [0x45, 'cantlin_radishes', 'the radish seller'],
].map(([ctrl, key, label]) => ({ ctrl, key, label }));
export const ROLE_BY_KEY = Object.fromEntries(VENDOR_ROLES.map(r => [r.key, r]));
const ROLE_BY_CTRL = Object.fromEntries(VENDOR_ROLES.map(r => [r.ctrl, r]));
// the NPC who sells each vendor's things in the original game
export const VANILLA_SELLER = Object.fromEntries(VENDOR_ROLES.map(r =>
  [r.key, NPCS.find(n => n.area !== AREA_TANTEGEL_AFTER && n.ctrl === r.ctrl).key]));
export const SELLERS = Object.values(VANILLA_SELLER);
export const NPC_BY_KEY = Object.fromEntries(NPCS.map(n => [n.key, n]));

export const TYPE_NAMES = ['male villager', 'soldier', 'guard', 'shopkeeper', 'king', 'old man', 'woman', 'guard'];

/** The randomizer's bits for an NPC's original control byte (npc_shenanigans()) */
function randomizerBits(n, flags) {
  const c = n.ctrl;
  if (n.area === AREA_TANTEGEL_AFTER) return 0;
  if (c < 0x07) return 0xe0;
  if (c < 0x0c) return 0xd0;
  if (c === 0x45) return flags.radishFinish ? 0x10 : 0xd0;
  if (c === 0x0f || c === 0x10) return 0xc8;
  if (c === 0x0c || c === 0x0e) return flags.noKeys ? 0x06 : 0xc6;
  if (c >= 0x10 && c < 0x16) return 0xc1;
  if (c === 0x6c || c === 0x6d) return 0x40;
  if (c === 0x0d) return flags.noKeys ? 0x06 : 0x04;
  if (c === 0x67 || c === 0x6b || c === 0x6e) return 0;
  return 0xc0;
}

/** {npcKey: vendor key} for every NPC that sells something */
export function vendorAssignment(npcs) {
  const out = {};
  for (const [role, seller] of Object.entries(VANILLA_SELLER)) out[seller] = role;
  return Object.assign(out, npcs.vendors || {});
}

/**
 * What each NPC is with the plando's choices: [{...npc, ctrl, bits, dragonlord,
 * removed}] in NPCS order.
 */
export function resolve(npcs, flags) {
  const assign = vendorAssignment(npcs);
  const bitsOf = {};
  for (const r of VENDOR_ROLES) bitsOf[r.key] = randomizerBits(NPC_BY_KEY[VANILLA_SELLER[r.key]], flags);
  const dl = npcs.dragonlord && npcs.dragonlord !== VANILLA_DRAGONLORD ? npcs.dragonlord : null;
  return NPCS.map(n => {
    let ctrl = n.ctrl, bits = randomizerBits(n, flags);
    // with a disguised Dragonlord, his hint uses $20, so its other NPC says $1F
    if (dl && ctrl === 0x20) ctrl = 0x1f;
    if (assign[n.key]) { ctrl = ROLE_BY_KEY[assign[n.key]].ctrl; bits = bitsOf[assign[n.key]]; }
    const out = { ...n, ctrl, bits, dragonlord: false, removed: n.id === REMOVED_GUARD };
    if (dl === n.key) { out.ctrl = 0x70; out.dragonlord = true; }
    else if (dl && n.key === VANILLA_DRAGONLORD) out.ctrl = 0x20;   // gives a hint
    else if (!dl && n.key === VANILLA_DRAGONLORD) out.dragonlord = true;
    if (flags.noKeys && (out.bits & 0x04) && !out.dragonlord) out.removed = true;
    return out;
  });
}

/** Why an NPC can't be the Dragonlord, or null if it can */
export function dragonlordProblem(r, flags) {
  if (r.key === VANILLA_DRAGONLORD) return null;
  if (r.area === AREA_TANTEGEL_AFTER || r.id === REMOVED_GUARD) return 'this NPC isn\'t in the game';
  if (r.bits & 0x80) return null;
  if (r.bits & 0x40) return flags.open ? null : 'only with Open Charlock (the hero needs what this NPC gives)';
  return 'the randomizer never disguises the Dragonlord as this NPC';
}

/** A short description of what an NPC does */
export function describe(ctrl) {
  const role = ROLE_BY_CTRL[ctrl];
  if (role && ctrl !== 0x45) return `Runs ${role.label}`;
  if (ctrl === 0x0d) return "Runs Rimuldar's key shop (can't be moved)";
  if (ctrl >= 0x11 && ctrl <= 0x15) return 'Innkeeper';
  if (ctrl === 0x45) return 'Sells radishes (talks)';
  if (ctrl >= 0x16 && ctrl <= 0x5d) return 'Talks';
  if (ctrl >= 0x5e && ctrl <= 0x61) return 'Asks a yes/no question';
  return {
    0x62: 'Talks about Gwaelin (depends on the story)', 0x63: 'Talks about Gwaelin (depends on the story)',
    0x64: 'Talks about Gwaelin (depends on the story)', 0x65: 'Guard (depends on the story)',
    0x66: 'The wizard guard (depends on what the hero carries)', 0x67: 'Removes curses',
    0x68: "Talks about Erdrick's Sword", 0x69: "Talks about the Fighter's Ring", 0x6a: 'Restores MP',
    0x6b: "Tells where Erdrick's Token is", 0x6c: 'Gives the Staff of Rain', 0x6d: 'Makes the Rainbow Drop',
    0x6e: 'King Lorik (saves the game)', 0x6f: 'Gwaelin', 0x70: 'The Dragonlord', 0x71: 'Guard', 0x72: 'Guard',
  }[ctrl] || 'Special';
}

/**
 * The dialog entries an NPC with this control byte says, as [{n, label}].
 * Only for NPCs whose talk is plain text.
 */
export function dialogEntries(ctrl) {
  if (ctrl === 0x45 || (ctrl >= 0x16 && ctrl <= 0x5d)) {
    const out = [];
    if (ctrl === 0x23) out.push({ n: 256 + 1, label: 'Before the hero first leaves the throne room' });
    if (ctrl === 0x24) out.push({ n: 256 + 0, label: 'Before the hero first leaves the throne room' });
    out.push({ n: ctrl + 0x2f, label: ctrl === 0x23 || ctrl === 0x24 ? 'Afterwards' : 'Says' });
    if (ctrl === 0x1a) out.push({ n: 0xb0, label: 'Then' });
    return out;
  }
  if (ctrl >= 0x5e && ctrl <= 0x61) {
    return [{ n: ctrl + 0x2f, label: 'Asks' }, { n: ctrl + 0x34, label: 'If the answer is yes' },
      { n: ctrl + 0x39, label: 'If the answer is no' }];
  }
  return [];
}

/** The hint the original Dragonlord gives when he's disguised (as npc_shenanigans() writes it) */
export function hintText(r) {
  const where = ['Tantegel', 'Tantegel', 'Charlock', 'Kol', 'Brecconary', 'Garinham', 'Cantlin', 'Rimuldar',
    'a cave', 'a cave', 'a cave'][r.area];
  let disguise = ['a male villager', 'a soldier', 'a guard', 'a shopkeeper', 'King Lorik', 'an old man',
    'a female villager', 'a guard'][r.type];
  if (r.id === 24) disguise = 'princess Gwaelin';
  return `\`The Dragonlord is rumored to be in ${where} disguised as ${disguise}.'`;
}

/** The text of a dialog entry: the plando's, or the original game's */
export const entryText = (npcs, n) => (npcs.dialog && n in npcs.dialog ? npcs.dialog[n] : DIALOG[n]);

const vanillaBytes = DIALOG.map(t => textBytes(t));

/** Bytes used by all of the dialog text (with the end marks) */
export function textUsed(npcs) {
  let n = 0;
  DIALOG.forEach((t, i) => {
    let b = vanillaBytes[i];
    if (npcs.dialog && i in npcs.dialog) { try { b = textBytes(npcs.dialog[i]); } catch (e) { /* counted elsewhere */ } }
    n += b + 1;
  });
  return n;
}

/* ---- locked doors ---- */

// town tile set: water, block, the two signs and counters can't be walked on
const BLOCKED_TILES = [2, 4, 12, 13, 15];
const DOOR_TILE = 11, COUNTER_TILE = 15;

/**
 * Can the hero talk to an NPC without opening a locked door? In a town the
 * hero starts at its entrance (entrances: {town: {x, y}}, the plando's
 * town_entrances; the original ones for towns not in it); in Tantegel at its
 * gates. The hero talks to the NPC next to him, or across a counter.
 */
export function talkableWithoutKeys(r, entrances) {
  const a = NPC_AREAS[r.area];
  if (!a || !['tantegel', 'kol', 'brecconary', 'garinham', 'cantlin', 'rimuldar'].includes(a.key)) return true;
  const tile = (x, y) => (x >= 0 && y >= 0 && x < a.w && y < a.h ? parseInt(a.rows[y][x], 16) : null);
  const seen = new Set();
  const todo = [];
  if (a.key === 'tantegel') {
    for (let x = 0; x < a.w; x++) for (let y = 0; y < a.h; y++)
      if (x === 0 || y === 0 || x === a.w - 1 || y === a.h - 1) todo.push([x, y]);
  } else {
    todo.push([entrances[a.key].x, entrances[a.key].y]);
  }
  while (todo.length) {
    const [x, y] = todo.pop();
    const t = tile(x, y);
    if (t === null || seen.has(x + ',' + y) || BLOCKED_TILES.includes(t) || t === DOOR_TILE) continue;
    seen.add(x + ',' + y);
    todo.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
  }
  if (seen.has(r.x + ',' + r.y)) return true;
  return [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => seen.has(`${r.x + dx},${r.y + dy}`)
    || (tile(r.x + dx, r.y + dy) === COUNTER_TILE && seen.has(`${r.x + 2 * dx},${r.y + 2 * dy}`)));
}

/** Where NPC areas are labelled in messages */
export const areaLabel = r => NPC_AREAS[r.area] ? NPC_AREAS[r.area].label : 'Tantegel (after the Dragonlord)';
export const npcLabel = r => {
  const same = NPCS.filter(n => n.area === r.area);
  return `${areaLabel(r)} ${TYPE_NAMES[r.type]} #${same.indexOf(NPCS[r.id]) + 1} (${r.x}, ${r.y})`;
};
