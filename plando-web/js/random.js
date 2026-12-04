// The randomizer's own ways of randomizing things, for the editor's "Random"
// buttons. Each function mirrors the C code named in its comment and changes
// the plando it is given. The random numbers come from the browser, so the
// results never match a randomizer seed.
//
// A button sets everything in its part of the plando to something the
// randomizer could make: values the randomizer doesn't randomize go back to
// its defaults (opts.defaults, the editor's default plando).

import * as D from './data.js';
import * as ST from './stairs.js';
import * as TR from './treasure.js';
import * as NL from './npclogic.js';
import { clone, base32Decode, base32Encode } from './util.js';

/* ---- random numbers (common/mt19937-64.c) ---- */

/** A whole number from lo to hi, inclusive */
export const randInt = (lo, hi) => lo + Math.floor(Math.random() * (hi - lo + 1));
const randDouble = (lo, hi) => lo + Math.random() * (hi - lo);
const randBool = () => Math.random() < 0.5;
/** Shuffles an array in place, as mt_shuffle() does */
export function shuffle(a) {
  for (let i = 0; i < a.length - 1; i++) {
    const j = randInt(i, a.length - 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/* ---- common/polyfit.c: [min, max, x^0, x^1, ...] ---- */

const FACTORS = {
  mon_hp: [3, 255, -9.963841777001374, 8.454464882934817, -1.3030567173494914, 0.10287367249259728, -0.0035005800831845774, 4.2935341320271974e-05],
  mon_str: [5, 255, -17.122064777331587, 16.827828360192285, -2.967672859575701, 0.225529906099072, -0.00709399951981401, 7.884633642164365e-05],
  mon_agi: [3, 255, -18.781392931397956, 16.16038494431541, -2.7182226936743086, 0.20523737020030292, -0.0065653285676726975, 7.495944393279058e-05],
  mon_xp: [1, 65535, -20.841100680021054, 26.84734630013967, -9.825840742202868, 1.6959832502784307, -0.15254999072108652, 0.0076971508758765135, -0.00021823995314218197, 3.2334332823059712e-06, -1.9381476733584117e-08],
  mon_gold: [1, 65535, -181.6771668982451, 386.8666504544928, -301.04838303113064, 120.0121318216478, -28.239066882044998, 4.255536278310077, -0.4310644096683368, 0.030169784104046294, -0.0014761042847631243, 5.032651290264322e-05, -1.170908028733686e-06, 1.7713237145736675e-08, -1.5696278657423732e-10, 6.179904820229751e-13],
  mon_sr: [0, 15, -2.1969437076317404, 3.483961128823471, -1.8204222230467941, 0.4520755754949881, -0.06254050232250673, 0.0052010391351393, -0.0002681807562045997, 8.596519147477848e-06, -1.6601627035508357e-07, 1.7617581896745132e-09, -7.862108379050638e-12],
  mon_ssr: [0, 15, -1.3975554576022768, 1.1092073308967485, -0.34011588034318774, 0.05251897032361768, -0.003980681424706965, 0.00015503321304148872, -2.9829159588564997e-06, 2.24678806115065e-08],
  mon_hr: [0, 15, 3.239518498565487, -4.208288329186024, 1.671124663419926, -0.29681665124095485, 0.027534617270887022, -0.0014224210043402236, 4.1036011631450263e-05, -6.158661983444021e-07, 3.73676230182728e-09],
  mon_dodge: [0, 15, 0.5368685340509266, -1.19322450637194, 1.135749874694354, -0.3569654344660422, 0.0558650996237906, -0.005026490880983962, 0.0002775653042091582, -9.586780557000136e-06, 2.022816058385553e-07, -2.3870467816279395e-09, 1.2078878215282233e-11],
  hero_hp: [10, 254, 10.769305218816912, 10.38282954566378, -2.1766062394137147, 0.291310320096156, -0.014950948297038679, 0.0003205574441787177, -2.327262068436651e-06],
  hero_mp: [0, 254, 0.13093148808975483, 8.695665405039039, -22.78588836769728, 19.084988390583433, -7.261082550213018, 1.5887604731251848, -0.22145864502085602, 0.020731125770043393, -0.001335795175925303, 5.9460470002518895e-05, -1.797127696880616e-06, 3.5208151060336736e-08, -4.032368075387321e-10, 2.0490726714779504e-12],
  hero_str: [4, 255, 1.9855036334052616, 0.34832358784053047, 1.5428483226313243, 0.3239461083788206, -0.21645012688898962, 0.04302723862647274, -0.004579815435313073, 0.00029461668659935543, -1.1834359468455204e-05, 2.9112490218662203e-07, -4.019939224312338e-09, 2.3890912704510155e-11],
  hero_agi: [4, 255, 4.042393433680315, 1.4391285141452397, 3.872740592255078, -2.24526590826916, 0.7134255669128887, -0.13361532225642578, 0.015301508217809944, -0.001060052044776044, 3.998825862775953e-05, -3.6196885559985426e-07, -3.514428765810476e-08, 1.6259569090787755e-09, -2.9493035830245705e-11, 2.0484508811893367e-13],
  hero_xp: [1, 65535, -203.9930248427263, 355.710547735673, -123.22889565409092, 13.309885476933784, -0.23922916799801897],
  wpn_price: [5, 65535, 18.145188145239064, -142.37844514164718, 106.63369825909453, -20.403062136809016, 1.2241551018641001],
};

/** polyfit(): the value of a fitted curve at x, clamped and rounded */
export function polyfit(x, name) {
  const f = FACTORS[name];
  let r = 0;
  for (let i = 2; i < f.length; i++) if (f[i]) r += f[i] * x ** (i - 2);
  return Math.round(Math.min(Math.max(r, f[0]), f[1]));
}

const enemyIndex = k => D.ENEMY_KEYS.indexOf(k);
const SLIME = 0, SCORPION = enemyIndex('scorpion'), WOLF = enemyIndex('wolf'),
  WYVERN = enemyIndex('wyvern'), GOLEM = enemyIndex('golem'), WIZARD = enemyIndex('wizard'),
  RED_DRAGON = enemyIndex('red_dragon');
const ZONE_ENEMIES = D.ZONE_ENEMY_KEYS;   // slime..red_dragon, in game order

/* ---- treasure: common/chests.c ---- */

// is_quest_item()
const QUEST = ['erdricks_token', 'stones_of_sunlight', 'silver_harp', 'staff_of_rain'];
const CHARLOCK_MAPS = ST.GROUPS.find(([name]) => name === 'Charlock')[1];

// chest_bin(): Random Chest Locations puts at most 9 chests in each of these
function chestBin(m) {
  if (m === 'tantegel') return 0;
  if (m.startsWith('garins_grave')) return 1;
  if (m.startsWith('mountain_cave')) return 2;
  if (CHARLOCK_MAPS.includes(m)) return 3;
  return -1;
}
// The chests that "Random Chest Locations" leaves alone
const isFixedSpot = c => c.map === 'tantegel_throne_room' || c.map === 'northern_shrine';
// is_static_chest(): never shuffled
const isStaticChest = c => (c.map === 'tantegel_throne_room' && c.x === 6 && c.y === 1) || c.item === 'staff_of_rain';

/**
 * move_chests(): the original game's chests moved to random chest locations
 * (except the throne room's and the Northern Shrine's).
 */
function moveChests(chests) {
  const spots = D.CHEST_SPOTS.filter(([m]) => m !== 'tantegel_throne_room' && m !== 'northern_shrine');
  for (;;) {
    shuffle(spots);
    const bins = [3, 0, 0, 0];
    const used = new Set(chests.filter(isFixedSpot).map(c => c.x + ',' + c.y));
    let j = 0, ok = true;
    for (const c of chests) {
      if (isFixedSpot(c)) continue;
      // no two chests on the same coordinates, and not too many in one dungeon
      while (j < spots.length && (used.has(spots[j][1] + ',' + spots[j][2])
          || (chestBin(spots[j][0]) >= 0 && bins[chestBin(spots[j][0])] > 8))) j++;
      if (j >= spots.length) { ok = false; break; }
      const [m, x, y] = spots[j++];
      if (chestBin(m) >= 0) bins[chestBin(m)]++;
      used.add(x + ',' + y);
      Object.assign(c, { map: m, x, y });
    }
    if (ok) return chests;
  }
}

/**
 * Options of the World Map tab's Random map button. The Hero tab's Random
 * growth gives Big Swamp's early HP boost when the map was made with it.
 */
export const mapOptions = { size: 'normal', bigSwamp: false, madeWithBigSwamp: false };

/**
 * Random treasure the way the randomizer does it, starting from the original
 * game's chests:
 *  - opts.locations: Random Chest Locations (move_chests())
 *  - opts.contents: Shuffle Chests & Search Items (shuffle_chests())
 * then check_quest_items() moves quest items out of Charlock. Guards and gold
 * amounts are removed. opts.flags: { necklace, noNumbers, cursedPrincess,
 * threesCompany }. opts.inCharlock(chests) says which of these chests are
 * reached from Charlock. opts.noArmorInCharlock: No Armor in Charlock (Erdrick's
 * Armor counts as a quest item).
 */
export function randomTreasure(p, vanillaChests, opts) {
  const chests = clone(vanillaChests).map(c => ({ map: c.map, x: c.x, y: c.y, item: c.item }));
  if (opts.locations) moveChests(chests);
  const t = p.treasures;
  if (opts.contents) {
    const f = opts.flags;
    const contents = ['gold', 'gold', 'gold', 'gold', 'cursed_belt', 'cursed_belt', 'cursed_belt',
      'gold', 'gold', 'gold', 'gold', 'gold', 'gold', 'wings', 'wings', 'magic_key', 'magic_key', 'magic_key',
      'herb', 'herb', 'herb', 'herb', 'torch', 'torch', 'torch', 'fairy_water', 'fairy_water',
      'dragons_scale', 'fighters_ring'];
    let keyItems = ['erdricks_sword', 'erdricks_armor', 'silver_harp', 'stones_of_sunlight', 'fairy_flute',
      'erdricks_token', 'death_necklace'];
    // without its special effects, the necklace isn't a key item
    if (f.necklace) shuffle(keyItems);
    else keyItems = shuffle(keyItems.slice(0, 6)).concat(['death_necklace']);
    const search = ['none', 'none', 'none'];
    let next = 0;
    for (let i = 0; i < 3; i++) {
      if (f.noNumbers && i === 0) {     // nothing on the overworld
        if (f.cursedPrincess) contents[7] = 'cursed_belt';
        continue;
      }
      if (randInt(0, 4) || f.cursedPrincess) {
        while (i === 0 && f.threesCompany && QUEST.includes(keyItems[next])) shuffle(keyItems);
        search[i] = keyItems[next++];
      }
    }
    // the remaining key items take the place of the first gold and cursed belts
    for (let k = 0; next < keyItems.length; k++) contents[k] = keyItems[next++];
    shuffle(contents);
    let k = 0;
    for (const c of chests) if (!isStaticChest(c)) c.item = contents[k++];
    t.search = { overworld: search[0], kol: search[1], hauksness: search[2] };
  } else {
    t.search = clone(opts.vanillaSearch);
  }
  // check_quest_items(): no quest items in Charlock
  const quest = opts.noArmorInCharlock ? [...QUEST, 'erdricks_armor'] : QUEST;
  const inCharlock = opts.inCharlock(chests);
  chests.forEach((c, i) => {
    if (!inCharlock[i] || !quest.includes(c.item)) return;
    const others = chests.map((o, j) => j).filter(j => !inCharlock[j] && !quest.includes(chests[j].item) && !isStaticChest(chests[j]));
    if (!others.length) return;
    const j = others[randInt(0, others.length - 1)];
    [c.item, chests[j].item] = [chests[j].item, c.item];
  });
  t.chests = chests;
  t.search_guards = {};
  t.search_gold = {};
}

/**
 * treasure_guards(): guards for the important items (up to 5).
 * unguardedSearch: leave the overworld search spot unguarded.
 */
export function randomGuards(p, { unguardedSearch } = {}) {
  const t = p.treasures;
  const guarded = ['stones_of_sunlight', 'silver_harp', 'erdricks_token', 'erdricks_sword', 'erdricks_armor'];
  const monster = () => {
    let m;
    do m = randInt(WYVERN, WIZARD); while (m === GOLEM);
    return ZONE_ENEMIES[m];
  };
  let n = 0;
  t.search_guards = {};
  for (const c of t.chests) delete c.guard;
  for (const k of ['overworld', 'kol'])
    if (guarded.includes(t.search[k]) && !(k === 'overworld' && unguardedSearch)) { t.search_guards[k] = monster(); n++; }
  for (const c of t.chests) {
    if (n >= D.MAX_GUARDS) break;
    if (guarded.includes(c.item) && c.map !== 'tantegel_throne_room') { c.guard = monster(); n++; }
  }
  return n;
}

/** chest_gold_amount(), "Random": one random amount */
export function randomGold() {
  const range = (1 << randInt(0, 8)) - 1;   // 0, 1, 3, ... 255
  const min = randInt(1, 2000 - range);
  return { min, max: min + range };
}

/** random_princess_location() */
export const randomPrincessSpot = () => {
  const s = TR.PRINCESS_SPOTS[randInt(0, TR.PRINCESS_SPOTS.length - 1)];
  return { map: s.map, x: s.x, y: s.y };
};

/* ---- stairs: common/stair_shuffle.c do_shuffle() ---- */

/**
 * Random staircase pairs, tried until every chest and the princess can be
 * reached, the Dragonlord can be reached from Charlock (but not from the other
 * entrances unless Short Charlock is on). Returns null if no good set turns up.
 */
export function randomStairs(p, { short, princess, vanillaChests }) {
  const ends = ST.VANILLA_STAIRS.flat().map(e => ({ map: e.map, x: e.x, y: e.y }));
  for (let tries = 0; tries < 20000; tries++) {
    shuffle(ends);
    const pairs = [];
    for (let i = 0; i < ends.length; i += 2) pairs.push([ends[i], ends[i + 1]]);
    const a = ST.analyze({ ...p, stairs: pairs }, { short, open: false, vanillaChests, princess });
    if (!a.problems.length) return clone(pairs);
  }
  return null;
}

/* ---- hero: common/dwr.c, common/chaos.c ---- */

const STAT_KEYS = ['str', 'agi', 'hp', 'mp'];

/** The hero's stats at each level (30 of {str, agi, hp, mp}) */
function levelStats(player) {
  const out = [{ ...player.base_stats }];
  for (const g of player.stat_gains) {
    const prev = out[out.length - 1];
    out.push(Object.fromEntries(STAT_KEYS.map(s => [s, prev[s] + g[s]])));
  }
  return out;
}
function setLevelStats(player, stats) {
  player.base_stats = { ...stats[0] };
  player.stat_gains = stats.slice(1).map((s, i) => Object.fromEntries(STAT_KEYS.map(k => [k, s[k] - stats[i][k]])));
}

/** The minimum MP once the hero knows a spell (end of randomize_spells()) */
function spellMp(player, noBuilds) {
  const stats = levelStats(player);
  const levels = Object.values(player.spells).filter(v => v > 0);
  const first = levels.length ? Math.min(...levels) : 99;
  stats.forEach((s, i) => { if (i + 1 >= first) s.mp = Math.max(s.mp, noBuilds ? 8 : 6); });
  setLevelStats(player, stats);
}

/** randomize_growth() */
export function randomGrowth(p, { noBuilds, bigSwamp }) {
  const cols = Object.fromEntries(STAT_KEYS.map(s => [s,
    [...Array(30)].map(() => polyfit(randDouble(1, 30), 'hero_' + s)).sort((a, b) => a - b)]));
  const stats = [...Array(30).keys()].map(i => Object.fromEntries(STAT_KEYS.map(s => [s, cols[s][i]])));
  if (bigSwamp) {       // Big Swamp's early HP boost
    stats[0].hp += 10;
    for (let i = 1; i < 30; i++) stats[i].hp = Math.max(stats[i - 1].hp, stats[i].hp + (i < 10 ? 10 - i : 0));
  }
  if (noBuilds) for (const s of stats) s.str = Math.max(s.str, 6);
  setLevelStats(p.player, stats);
  spellMp(p.player, noBuilds);
}

/**
 * randomize_spells(): each spell learned at a random level from 1 to 16, with
 * the randomizer's options: onlyHealmore (no other spells), level1Repel,
 * permanentRepel (Repel is never learned: it's always on), noHurtmore,
 * level1Radiant, healHurtFirst (Heal/Hurt before Healmore/Hurtmore).
 */
export function randomSpells(p, o) {
  const lv = Object.fromEntries(Object.keys(D.SPELLS).map(k => [k, o.onlyHealmore && k !== 'healmore' ? 0 : randInt(1, 16)]));
  if (o.level1Repel) lv.repel = 1;
  if (o.permanentRepel) lv.repel = 0;
  if (o.noHurtmore) lv.hurtmore = 0;
  if (o.level1Radiant) lv.radiant = 1;
  if (o.healHurtFirst && !o.onlyHealmore) {
    for (const [a, b] of [['heal', 'healmore'], ['hurt', 'hurtmore']])
      if (lv[b] && lv[a] > lv[b]) [lv[a], lv[b]] = [lv[b], lv[a]];
  }
  p.player.spells = lv;
  spellMp(p.player, o.noBuilds);
}

/** update_mp_reqs() with Random Spell Costs: 1-8 MP each */
export function randomSpellCosts(p) {
  for (const k of Object.keys(D.SPELLS)) p.player.spell_costs[k] = randInt(1, 8);
}

/** chaos_xp(): random XP requirements, then the leveling speed */
export function randomXp(p, speed) {
  const xp = [...Array(29)].map(() => {
    const v = polyfit(randDouble(1, 30), 'hero_xp');
    return speed === 'fast' ? Math.floor(v * 3 / 4) : speed === 'very_fast' ? Math.floor(v / 2) : v;
  });
  p.player.xp = xp.sort((a, b) => a - b);
}

/* ---- shops ---- */

/** randomize_shops(): 5 different items in each shop, 6 in one of them */
export function randomShops(p) {
  const counts = [5, 5, 5, 5, 5, 5, 5];
  counts[randInt(0, 6)] = 6;
  Object.keys(D.SHOPS).forEach((k, i) => {
    const list = [];
    while (list.length < counts[i]) {
      const item = D.SELLABLE[randInt(0, D.SELLABLE.length - 1)];
      if (!list.includes(item)) list.push(item);
    }
    p.shops.weapon_shops[k] = list.sort((a, b) => D.SELLABLE.indexOf(a) - D.SELLABLE.indexOf(b));
  });
}

/** chaos_weapon_prices() */
export function randomPrices(p) {
  for (const k of Object.keys(D.EQUIPMENT)) p.shops.prices[k] = polyfit(randDouble(1, 15), 'wpn_price');
}

/** summer_sale(): 35-65% off every equipment price */
export function summerSale(p) {
  for (const k of Object.keys(D.EQUIPMENT)) p.shops.prices[k] = Math.floor(p.shops.prices[k] * randDouble(0.35, 0.65));
}

/* ---- enemies: common/dwr.c, common/chaos.c ---- */

const ENEMY_STATS = ['hp', 'str', 'agi', 'sleep_resist', 'stopspell_resist', 'hurt_resist', 'dodge'];
/** Sets some of an enemy's fields back to the randomizer's defaults */
function resetEnemy(p, defaults, k, fields) {
  for (const f of fields) p.enemies[k][f] = clone(defaults.enemies[k][f]);
}

const pattern = e => (Object.keys(D.SPELL1_TYPES).indexOf(e.spell1.type) << 6) | (D.SPELL_CHANCES.indexOf(e.spell1.chance) << 4)
  | (Object.keys(D.SPELL2_TYPES).indexOf(e.spell2.type) << 2) | D.SPELL_CHANCES.indexOf(e.spell2.chance);
function setPattern(e, v) {
  e.spell1 = { type: Object.keys(D.SPELL1_TYPES)[v >> 6 & 3], chance: D.SPELL_CHANCES[v >> 4 & 3] };
  e.spell2 = { type: Object.keys(D.SPELL2_TYPES)[v >> 2 & 3], chance: D.SPELL_CHANCES[v & 3] };
}

/** Could the randomizer give an enemy (slime..red dragon) this spell pattern? */
const zonePatternPossible = (v, original) => v === original || v === 0 || ((v & 0x0f) !== 0x0f && (v & 0xf0) !== 0x30);
/** ... or the Dragonlord's 2nd form (his own spells, maybe Sleep or Healmore at most half the time) */
const dl2PatternPossible = (v, original) => (v & ~0xb0) === (original & ~0xb0) && (v & original) === original && (v & 0x30) !== 0x30;

/** attack_pattern(): no 75% Sleep, no 75% strong fire breath */
function attackPattern() {
  let v = randInt(0, 255);
  if ((v & 0x0f) === 0x0f) v = (v & 0xfc) | randInt(0, 2);
  if ((v & 0xf0) === 0x30) v = (v & 0xcf) | (randInt(0, 2) << 4);
  return v;
}

/**
 * randomize_attack_patterns(): spells and Stopspell resistance of slime..red
 * dragon. The Dragonlord's 2nd form gets his original spells back if the
 * randomizer couldn't give him the ones he has.
 */
export function randomPatterns(p, { defaults }) {
  ZONE_ENEMIES.forEach((k, i) => {
    const e = p.enemies[k];
    const v = randBool() ? attackPattern() : 0;
    setPattern(e, v);
    e.stopspell_resist = v & 0x33 ? randInt(0, Math.floor(i / 4)) : 15;
  });
  const dl2 = p.enemies.dragonlord_2, orig = defaults.enemies.dragonlord_2;
  if (!dl2PatternPossible(pattern(dl2), pattern(orig))) resetEnemy(p, defaults, 'dragonlord_2', ['spell1', 'spell2']);
}

function nextRank(consistent, st, min, max) {
  st.x = consistent ? randDouble(Math.max(st.x - 3, min), Math.min(st.x + 3, max)) : randDouble(min, max);
  return st.x;
}

/**
 * chaos_enemy_stats() and chaos_zones(): random stats for every enemy, then
 * weaker enemies for the zones around Tantegel, stronger ones for Charlock and
 * the fixed encounters. Returns each enemy's rank for randomDrops().
 * Everything else about the enemies' stats goes back to the randomizer's
 * defaults, and so do spells the randomizer couldn't have given them and the
 * Dragonlord's XP and gold. Other enemies' XP and gold are left alone (see
 * randomDrops()).
 */
export function randomEnemyStats(p, { consistent, defaults }) {
  const st = { x: 0 };
  const ranks = [];
  for (const k of D.ENEMY_KEYS) resetEnemy(p, defaults, k, ENEMY_STATS);
  for (const k of ['dragonlord_1', 'dragonlord_2']) resetEnemy(p, defaults, k, ['xp', 'gold']);
  ZONE_ENEMIES.forEach(k => {
    const orig = pattern(defaults.enemies[k]);
    if (!zonePatternPossible(pattern(p.enemies[k]), orig)) resetEnemy(p, defaults, k, ['spell1', 'spell2']);
  });
  ZONE_ENEMIES.forEach((k, i) => {
    const e = p.enemies[k];
    const hasSpells = pattern(e) !== 0;
    let rank = nextRank(false, st, 1, 40) ** 4;
    e.hp = polyfit(st.x, 'mon_hp');
    rank += nextRank(consistent, st, 1, 40) ** 4;
    e.str = polyfit(st.x, 'mon_str');
    rank += nextRank(consistent, st, 1, 40) ** 4;
    e.agi = polyfit(st.x, 'mon_agi');
    rank += (nextRank(false, st, 1, 40) / 3) ** 4;
    e.sleep_resist = polyfit(st.x, 'mon_sr');
    e.stopspell_resist = 0;
    if (hasSpells) {
      rank += (nextRank(false, st, 1, 40) / 3) ** 4;
      e.stopspell_resist = polyfit(st.x, 'mon_ssr');
    }
    rank += (nextRank(false, st, 1, 40) / 3) ** 4;
    e.hurt_resist = polyfit(st.x, 'mon_hr');
    nextRank(false, st, 1, 40);
    e.dodge = polyfit(st.x, 'mon_dodge');
    if (!hasSpells) e.stopspell_resist = 15;
    ranks[i] = Math.sqrt(Math.sqrt(rank)) * 0.75;
  });
  const dl1 = p.enemies.dragonlord_1, dl2 = p.enemies.dragonlord_2;
  nextRank(false, st, 28, 40);
  dl1.hp = polyfit(st.x, 'mon_hp');
  nextRank(consistent, st, 28, 40);
  dl1.str = polyfit(st.x, 'mon_str');
  nextRank(consistent, st, 28, 40);
  dl1.agi = polyfit(st.x, 'mon_agi');
  setPattern(dl1, randInt(0, 255));
  nextRank(false, st, 38, 40);
  dl1.stopspell_resist = polyfit(st.x, 'mon_ssr');
  // the 2nd form may get Sleep or Healmore, but casts at most half the time
  let v = pattern(defaults.enemies.dragonlord_2) | (randInt(0, 255) & 0xb0);
  if ((v & 0x30) === 0x30) v &= 0xcf;
  setPattern(dl2, v);
  nextRank(false, st, 38, 40);
  dl2.stopspell_resist = polyfit(st.x, 'mon_ssr');
  dl2.hp = randInt(100, 230);

  // chaos_zones()
  const sorted = ZONE_ENEMIES.map((k, i) => i).sort((a, b) => ranks[a] - ranks[b]);
  const zones = p.encounters.zones;
  for (let z = 0; z <= 2; z++) {
    let low = -1;
    for (let i = 0; i < 5; i++) {
      const idx = sorted[z ? randInt(0, 14) : randInt(0, 7)];
      zones[z][i] = ZONE_ENEMIES[idx];
      if (low < 0 || ranks[idx] < ranks[low]) low = idx;
    }
    // at least one enemy here is easy to beat
    const e = p.enemies[ZONE_ENEMIES[low]];
    e.hp = Math.min(e.hp, 5);
    e.str = Math.min(e.str, 10);
    setPattern(e, 0);
    e.xp = polyfit(randDouble(1, 25), 'mon_xp');
    ranks[low] = 1.0;
  }
  for (let z = 16; z <= 18; z++) for (let i = 0; i < 5; i++) zones[z][i] = ZONE_ENEMIES[sorted[randInt(27, 36)]];
  for (const k of Object.keys(D.FIXED_ENCOUNTERS)) p.fixed_encounters[k] = ZONE_ENEMIES[sorted[randInt(33, 37)]];
  return ranks;
}

/**
 * chaos_enemy_drops(): random XP and gold. ranks (from randomEnemyStats()) makes
 * them follow how strong each enemy is; without it they follow the game's order.
 * The Dragonlord's XP and gold go back to the defaults.
 */
export function randomDrops(p, { consistent, ranks, defaults }) {
  for (const k of ['dragonlord_1', 'dragonlord_2']) resetEnemy(p, defaults, k, ['xp', 'gold']);
  ZONE_ENEMIES.forEach((k, i) => {
    const e = p.enemies[k];
    const st = { x: ranks ? ranks[i] : i + 1 };
    if (!ranks || ranks[i] !== 1.0) {   // the easy enemy keeps its XP
      nextRank(consistent, st, 1, 40);
      e.xp = polyfit(st.x, 'mon_xp');
    }
    nextRank(consistent, st, 1, 40);
    e.gold = polyfit(st.x, 'mon_gold');
  });
}

/**
 * normalized_enemy_drops() (Normalized Monster XP/Gold): XP and gold within set
 * limits for each enemy
 */
export function normalizedDrops(p, { defaults }) {
  ZONE_ENEMIES.forEach((k, i) => {
    const [x0, x1, g0, g1] = D.NORMALIZED_DROPS[i];
    p.enemies[k].xp = randInt(x0, x1);
    p.enemies[k].gold = randInt(g0, g1);
  });
  for (const k of ['dragonlord_1', 'dragonlord_2']) resetEnemy(p, defaults, k, ['xp', 'gold']);
}

/**
 * randomize_zones(): the enemies in each zone. Which zone each dungeon floor
 * uses goes back to the original (the randomizer never changes it).
 */
export function randomZones(p, { defaults }) {
  p.encounters.dungeons = clone(defaults.encounters.dungeons);
  const charlock = ['werewolf', 'green_dragon', 'starwyvern', 'wizard', 'axe_knight', 'blue_dragon', 'stoneman',
    'armored_knight', 'red_dragon', 'golem'];
  const zones = p.encounters.zones;
  zones.forEach((zone, z) => {
    for (let i = 0; i < 5; i++) {
      zone[i] = z === 0 ? ZONE_ENEMIES[randInt(SLIME, SCORPION)]
        : z <= 2 ? ZONE_ENEMIES[randInt(SLIME, WOLF)]
        : z >= 16 && z <= 18 ? charlock[randInt(0, 9)]
        : ZONE_ENEMIES[randInt(SLIME, RED_DRAGON)];
    }
  });
}

/** randomize_zone_layout(): which zone each overworld area uses */
export function randomZoneLayout(p) {
  const ow = p.encounters.overworld;
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) ow[r][c] = randInt(3, 15);
  const t = p.world.locations.tantegel;
  const tx = Math.floor(t.x / 15), ty = Math.floor(t.y / 15);
  const put = (x, y, z) => { if (x >= 0 && x <= 7 && y >= 0 && y <= 7) ow[y][x] = z; };
  put(tx, ty, 0);
  put(tx - 1, ty, 1);
  put(tx + 1, ty, 1);
  put(tx, ty - 1, 2);
  put(tx, ty + 1, 2);
}

/* ---- NPCs: npc_shenanigans() in common/dwr.c ---- */

/** Shuffle Vendors: which NPC runs each of the 17 vendors it moves (all but
 *  Rimuldar's key shop, which the plando can move but the randomizer never does) */
export const FIXED_VENDOR = 'rimuldar_keys';
export function randomVendors(p) {
  const moved = NL.VENDOR_ROLES.filter(r => r.key !== FIXED_VENDOR);
  const sellers = moved.map(r => NL.VANILLA_SELLER[r.key]);
  const roles = shuffle(moved.map(r => r.key));
  p.npcs.vendors = {};
  sellers.forEach((s, i) => { if (NL.VANILLA_SELLER[roles[i]] !== s) p.npcs.vendors[s] = roles[i]; });
}

/** Disguised Dragonlord: any NPC the randomizer may disguise him as */
export function randomDragonlord(p, flags) {
  const all = NL.resolve({ ...p.npcs, dragonlord: null }, flags);
  const ok = all.filter(r => !r.removed && !NL.dragonlordProblem(r, flags));
  const pick = ok[randInt(0, ok.length - 1)];
  p.npcs.dragonlord = pick.key === NL.VANILLA_DRAGONLORD ? null : pick.key;
  return pick;
}

/* ---- inn & key prices, music, town entrances ---- */

/**
 * shuffle_inn_prices() / shuffle_key_prices(): 'shuffle' moves the original
 * prices around, 'random' makes each 1 to 255.
 */
export function randomInnPrices(p, mode) {
  const prices = shuffle(Object.values(D.VANILLA_INNS));
  Object.keys(D.INNS).forEach((k, i) => { p.shops.inns[k] = mode === 'random' ? randInt(1, 255) : prices[i]; });
}
export function randomKeyPrices(p, mode) {
  const prices = shuffle(Object.values(D.VANILLA_KEYS));
  Object.keys(D.KEY_SHOPS).forEach((k, i) => { p.shops.keys[k] = mode === 'random' ? randInt(1, 255) : prices[i]; });
}

// randomize_music()'s choices: each kind of music equally likely (the dungeon
// floors share one share)
const TRACK_ORDER = Object.keys(D.TRACKS);
const MUSIC_CHOICES = [1, 1, 1, 2, 2, 2, 3, 3, 3, 4, 4, 4, 5, 5, 5, 15, 15, 15, 16, 16, 16, 14, 14, 14,
  6, 7, 8, 9, 10, 11, 12, 13].map(t => TRACK_ORDER[t]);
const randomTrack = () => MUSIC_CHOICES[randInt(0, MUSIC_CHOICES.length - 1)];

/** randomize_music(): random music for every map, battles and the music after the jingles */
export function randomMusic(p) {
  for (const k of Object.keys(p.music.maps)) p.music.maps[k] = randomTrack();
  for (const k of Object.keys(D.MUSIC_EVENTS)) p.music[k] = randomTrack();
}

/** randomize_flute_song() */
export function randomFluteSong(p) {
  const songs = Object.keys(D.FLUTE_SONGS);
  p.music.flute = songs[randInt(0, songs.length - 1)];
}

/** random_town_entrances(): each town's entrance is one of its places, at random */
export function randomTownEntrances(p) {
  for (const [k, list] of Object.entries(D.TOWN_ENTRANCES)) p.town_entrances[k] = { ...list[randInt(0, list.length - 1)] };
}

/* ---- "maybe" flags and random flag values: update_flags() in common/dwr.c ---- */

const flagBits = f => f.bits || 2;
/** A flag's value in a plando */
export function flagOf(p, f) {
  return (base32Decode(p.flags)[f.byte] >> f.shift) & ((1 << flagBits(f)) - 1);
}
function setFlagOf(p, f, v) {
  const b = base32Decode(p.flags), mask = ((1 << flagBits(f)) - 1) << f.shift;
  b[f.byte] = (b[f.byte] & ~mask) | ((v << f.shift) & mask);
  p.flags = base32Encode(b);
}
const flagNamed = name => D.FLAG_GROUPS.flatMap(([, defs]) => defs).find(f => f.name === name);
const isOn = (p, name) => flagOf(p, flagNamed(name)) === 1;

/** Is a flag "maybe", "one of the above" or another value that has to be rolled? */
export function flagPending(f, v) {
  if (!f.options) return !f.noMaybe && flagBits(f) === 2 && v === 2;
  return (f.oneOf && v === f.oneOf[0]) || (f.randomGold !== undefined && v === f.randomGold);
}
/** The "flag_values" key a flag uses at this value, or null */
export function flagValueKey(f, v) {
  if (!f.value) return null;
  return (f.valueAt === undefined ? v === 1 : v === f.valueAt) ? f.value : null;
}

/** The randomizer's choice of each flag value */
export function randomFlagValue(p, key) {
  if (key === 'crit_chance') {        // AND #rnd: a 1 in 2^(bits set) chance
    let n = randInt(0, 31), bits = 0;
    for (; n; n >>= 1) bits += n & 1;
    return 1 << bits;
  }
  if (key === 'bonk_damage') return randInt(0, 80);
  if (key === 'max_herbs') return randInt(0, 9);
  // max_keys(): enough keys for the doors that may be in the way
  return minKeys(p) + randInt(0, 9 - minKeys(p));
}
/** The fewest keys Random Key Carry gives with these flags */
export function minKeys(p) {
  const stairs = isOn(p, 'Stair Shuffle') && isOn(p, 'Short Charlock'), princess = isOn(p, 'Random Princess Location');
  return stairs && princess ? 5 : stairs ? 4 : princess ? 3 : isOn(p, 'Unbreakable Keys') ? 1 : 2;
}

/**
 * Rolls every "maybe" and "one of the above" flag, as the randomizer does when
 * it makes a seed, then any number a flag needs. Random gold chest contents
 * become a gold amount for every gold chest that doesn't have its own.
 * Returns what changed, as text.
 */
export function rollFlags(p) {
  const out = [];
  p.flag_values = p.flag_values || {};
  for (const f of D.FLAG_GROUPS.flatMap(([, defs]) => defs)) {
    let v = flagOf(p, f);
    if (!flagPending(f, v)) continue;
    if (!f.options) v = randInt(0, 1);
    else if (f.oneOf && v === f.oneOf[0]) v = f.oneOf[1][randInt(0, f.oneOf[1].length - 1)];
    if (f.randomGold !== undefined && v === f.randomGold) {
      const gold = randomGold();
      let n = 0;
      for (const c of p.treasures.chests) if (c.item === 'gold' && !c.gold) { c.gold = { ...gold }; n++; }
      out.push(`${f.name}: ${gold.min}-${gold.max} G (put in ${n} gold chest${n === 1 ? '' : 's'}; the flag is back to its default)`);
      v = 0;
    } else {
      out.push(`${f.name}: ${f.options ? f.options[v] : v ? 'on' : 'off'}`);
    }
    setFlagOf(p, f, v);
  }
  // numbers for the flags that need one (and don't have one)
  for (const f of D.FLAG_GROUPS.flatMap(([, defs]) => defs)) {
    const key = flagValueKey(f, flagOf(p, f));
    if (key && p.flag_values[key] === undefined) {
      p.flag_values[key] = randomFlagValue(p, key);
      out.push(`${f.name}: ${p.flag_values[key]}`);
    }
  }
  return out;
}
