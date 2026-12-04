// Treasure tab: maps of every place a chest can be. Click a chest location or
// search spot to choose its item and guard. With Random Princess Location,
// click one of the princess's possible spots to hold her there.

import * as D from './data.js';
import { state, changed, guardCount, setFlag, getFlag, flagByName, randomPrincess, stairShuffle,
  stairAnalysis, princess as heldPrincess, shortCharlock } from './model.js';
import { el, options } from './util.js';
import { selField, revertButton, randomButton, randomOption } from './fields.js';
import * as TR from './treasure.js';
import * as ST from './stairs.js';
import * as R from './random.js';
import { drawTile, badge, outline } from './tab-stairs.js';

const TILE = 16;
let root;
let selected = null;   // { kind: 'chest', map, x, y } or { kind: 'search', key }
let listOpen = false;

const PRINCESS_COLOR = '#d81b60';
const QUEST_COLOR = '#b8860b';
const ITEM_COLOR = '#2a5db0';
const SEARCH_COLOR = '#7d3c98';

document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && selected && root && !root.classList.contains('hidden')) { selected = null; render(root); }
});

const chests = () => state.plando.treasures.chests;
const find = (list, m, x, y) => list.findIndex(c => c.map === m && c.x === x && c.y === y);
const at = (list, m, x, y) => list[find(list, m, x, y)];

function itemAt(list, m, x, y) {
  const c = at(list, m, x, y);
  return c ? c.item : '';
}

function setItem(m, x, y, item) {
  const list = chests();
  const i = find(list, m, x, y);
  if (!item) { if (i >= 0) list.splice(i, 1); }   // its guard goes with it
  else if (i >= 0) {
    list[i].item = item;
    if (item !== 'gold') delete list[i].gold;
  } else list.push({ map: m, x, y, item });
  changed('treasures');
}

/* ---- gold amounts ---- */

const goldFlag = () => flagByName('Gold Chest Contents');
const flagGoldText = () => goldFlag().options[getFlag(goldFlag())] || '?';
const goldText = g => (g.min === g.max ? `${g.min} G` : `${g.min}-${g.max} G`);
/** A chest's gold amount, for showing */
const goldLabel = c => (c.gold ? goldText(c.gold) : `${flagGoldText()} (Gold Chest Contents)`);
const vanillaGold = (m, x, y) => {
  const v = D.VANILLA_GOLD[`${m}:${x},${y}`];
  return v ? { min: v[0], max: v[1] } : null;
};
const sameGold = (a, b) => (!a && !b) || (a && b && a.min === b.min && a.max === b.max);
const randomOpts = { contents: true, locations: false, noArmor: false, guards: false, unguardedSearch: false, oneGold: true };

/** Setters for the gold amount of a chest or a search spot */
const chestGold = c => ({
  get: () => c.gold,
  set: g => { if (g) c.gold = { min: g.min, max: g.max }; else delete c.gold; },
});
const searchGold = k => ({
  get: () => (state.plando.treasures.search_gold || {})[k],
  set: g => {
    const t = state.plando.treasures;
    if (!t.search_gold) t.search_gold = {};
    if (g) t.search_gold[k] = { min: g.min, max: g.max };
    else delete t.search_gold[k];
  },
});

function setGold(holder, g) {
  holder.set(g);
  changed('treasures');
  render(root);
}

/** The amount of gold in a gold chest or search spot: the flag's, or its own.
 *  van: the original game's amount, if it has one. */
function goldEditor(holder, van) {
  const c = holder;
  const custom = !!holder.get();
  const mode = el('select', {}, options({ flag: `As Gold Chest Contents says (${flagGoldText()})`, custom: 'Its own amount' }, custom ? 'custom' : 'flag'));
  mode.addEventListener('change', () => setGold(c, mode.value === 'custom' ? (van || { min: 500, max: 755 }) : null));
  const rows = [el('div', { class: 'npc-row' }, el('label', {}, 'Gold: ', mode))];
  if (custom) {
    const g = holder.get();
    const min = el('input', { type: 'number', min: 0, max: 65535, value: g.min, style: { width: '6em' } });
    // the game adds a random number from 0 to 2^n - 1
    const maxOpts = {};
    for (let n = 1; n <= 256 && g.min + n - 1 <= 65535; n *= 2)
      maxOpts[g.min + n - 1] = n === 1 ? `${g.min} (always)` : `${g.min + n - 1} (${n} amounts)`;
    const max = el('select', {}, options(maxOpts, g.max));
    min.addEventListener('change', () => {
      const v = Number(min.value);
      if (!Number.isInteger(v) || v < 0 || v > 65535) { min.value = g.min; return; }
      let n = g.max - g.min + 1;
      while (v + n - 1 > 65535) n /= 2;
      setGold(c, { min: v, max: v + n - 1 });
    });
    max.addEventListener('change', () => setGold(c, { min: g.min, max: Number(max.value) }));
    rows.push(el('div', { class: 'npc-row' }, el('label', {}, 'From ', min), el('label', {}, ' to ', max)));
  }
  rows.push(el('div', { class: 'buttons' },
    van ? el('button', { type: 'button', class: 'small', text: `Original game (${goldText(van)})`, disabled: sameGold(holder.get(), van),
      title: 'The amount this chest has in the original game', onclick: () => setGold(c, van) }) : null,
    randomButton('Random', "A random amount, as the Gold Chest Contents flag's Random option picks it (from 1 to 2000 gold, with a random spread)",
      null, () => setGold(c, R.randomGold()))));
  rows.push(el('p', { class: 'hint', text: 'The game gives the minimum plus a random number, so the number of possible amounts is a power of 2 (up to 256).' }));
  return rows;
}

function setChestGuard(m, x, y, guard) {
  const c = at(chests(), m, x, y);
  if (guard) c.guard = guard;
  else delete c.guard;
  changed('treasures');
}

function setSearchGuard(k, guard) {
  const g = state.plando.treasures.search_guards;
  if (guard) g[k] = guard;
  else delete g[k];
  changed('treasures');
}

function setPrincess(spot) {
  state.plando.princess = { map: spot.map, x: spot.x, y: spot.y };
  changed('treasures');
}

/**
 * A monster picker for a chest or search spot. It's disabled while the spot is
 * empty, and for unguarded spots once all the guards are used.
 */
function guardSelect(cur, hasItem, set) {
  const full = !cur && guardCount() >= D.MAX_GUARDS;
  const opts = { '': '— no guard —' };
  for (const k of D.ZONE_ENEMY_KEYS) opts[k] = D.ENEMIES[k];
  const sel = el('select', { class: 'guard-select' + (cur ? ' guarded' : '') }, options(opts, cur || ''));
  sel.disabled = (!hasItem && !cur) || full;
  sel.title = !hasItem ? 'Only a spot with an item can be guarded'
    : full ? `All ${D.MAX_GUARDS} treasure guards are used`
    : 'A monster to fight when stepping onto this spot (once beaten, it is gone)';
  sel.addEventListener('change', () => { set(sel.value); render(root); });
  return sel;
}

function summary() {
  const counts = {};
  for (const c of chests()) counts[c.item] = (counts[c.item] || 0) + 1;
  for (const v of Object.values(state.plando.treasures.search)) if (v !== 'none') counts[v] = (counts[v] || 0) + 1;
  const n = chests().length;
  const g = guardCount();
  return el('div', { class: 'summary' },
    el('div', { class: n > D.MAX_CHESTS ? 'count bad' : 'count', text: `${n} / ${D.MAX_CHESTS} chests used` }),
    el('div', { class: g > D.MAX_GUARDS ? 'count bad' : 'count', text: `${g} / ${D.MAX_GUARDS} treasure guards used` }),
    el('div', { class: 'item-counts' }, ...Object.entries(D.ITEMS).map(([k, label]) =>
      el('span', { class: 'item-count' + (counts[k] ? '' : ' zero') + (D.QUEST_ITEMS.includes(k) ? ' quest' : ''),
        text: `${label} × ${counts[k] || 0}` }))));
}

/* ---- what's where ---- */

/** Everything the maps need to know, worked out once per render */
function context() {
  const random = randomPrincess();
  const princess = (random && heldPrincess()) || TR.VANILLA_PRINCESS;
  const maps = TR.loadMaps();
  TR.applyChests(maps, chests(), state.vanilla.treasures.chests);
  TR.applyPrincess(maps, random ? princess : null);
  const coordUse = {};
  for (const c of chests()) (coordUse[c.x + ',' + c.y] = coordUse[c.x + ',' + c.y] || []).push(c.map);
  const analysis = stairShuffle() ? stairAnalysis() : null;
  return { random, princess, maps, coordUse, analysis };
}

const conflictOf = (ctx, m, x, y) => (ctx.coordUse[x + ',' + y] || []).filter(o => o !== m);

/** Can a tile be reached? Only known for the maps Stair Shuffle changes. */
function unreachable(ctx, m, x, y) {
  const a = ctx.analysis;
  return !!(a && a.maps[m] && !a.reached.has(`${m}:${x},${y}`));
}

function spotsOn(m) {
  return D.CHEST_SPOTS.filter(([sm]) => sm === m).map(([, x, y]) => [x, y]);
}

function searchOn(m) {
  return Object.entries(TR.MAP_SEARCH_SPOTS).filter(([, s]) => s.map === m).map(([key, s]) => ({ key, ...s }));
}

function princessSpotsOn(ctx, m) {
  if (ctx.random) return TR.PRINCESS_SPOTS.filter(s => s.map === m);
  return ctx.princess.map === m ? [ctx.princess] : [];
}

const isSel = (kind, a) => selected && selected.kind === kind
  && (kind === 'search' ? selected.key === a.key : selected.map === a.map && selected.x === a.x && selected.y === a.y);

/* ---- the maps ---- */

function mapCard(m, ctx) {
  const map = ctx.maps[m];
  const canvas = el('canvas', { class: 'stair-canvas', width: map.w * TILE, height: map.h * TILE });
  const g = canvas.getContext('2d');
  for (let y = 0; y < map.h; y++) for (let x = 0; x < map.w; x++) {
    const t = map.tiles[y][x];
    drawTile(g, map.town, t, x, y);
    if (TR.walkable(map.town, t) && unreachable(ctx, m, x, y)) {
      g.fillStyle = 'rgba(0, 0, 0, 0.62)';
      g.fillRect(x * TILE, y * TILE, TILE, TILE);
    }
  }

  // chest locations
  for (const [x, y] of spotsOn(m)) {
    const c = at(chests(), m, x, y);
    if (c) {
      const ring = conflictOf(ctx, m, x, y).length ? '#ff00ff' : c.guard ? '#ff3b30' : null;
      badge(g, x, y, TR.ITEM_CODES[c.item], D.QUEST_ITEMS.includes(c.item) ? QUEST_COLOR : ITEM_COLOR, ring);
    } else {
      g.save();
      g.lineWidth = 1;
      g.strokeStyle = 'rgba(255, 255, 255, 0.8)';
      g.setLineDash([2, 2]);
      g.strokeRect(x * TILE + 2.5, y * TILE + 2.5, TILE - 5, TILE - 5);
      g.restore();
    }
    if (isSel('chest', { map: m, x, y })) outline(g, x, y, '#ffe600');
  }
  // search spots
  for (const s of searchOn(m)) {
    const item = state.plando.treasures.search[s.key];
    const guard = (state.plando.treasures.search_guards || {})[s.key];
    badge(g, s.x, s.y, '?', item !== 'none' ? SEARCH_COLOR : '#777', guard ? '#ff3b30' : null);
    if (isSel('search', s)) outline(g, s.x, s.y, '#ffe600');
  }
  // the princess, her guard, and where else she could be
  for (const s of princessSpotsOn(ctx, m)) {
    const here = s.map === ctx.princess.map && s.x === ctx.princess.x && s.y === ctx.princess.y;
    if (here) {
      badge(g, s.x, s.y, 'P', PRINCESS_COLOR, null);
      badge(g, s.guard[0], s.guard[1], 'GD', '#1e6b3a', null);
    } else {
      g.save();
      g.globalAlpha = 0.75;
      g.beginPath();
      g.arc(s.x * TILE + TILE / 2, s.y * TILE + TILE / 2, TILE / 2 - 1.5, 0, Math.PI * 2);
      g.lineWidth = 2;
      g.strokeStyle = PRINCESS_COLOR;
      g.setLineDash([3, 2]);
      g.stroke();
      g.restore();
    }
  }

  const hit = (x, y) => {
    if (spotsOn(m).some(([sx, sy]) => sx === x && sy === y)) return { kind: 'chest', map: m, x, y };
    const s = searchOn(m).find(o => o.x === x && o.y === y);
    if (s) return { kind: 'search', key: s.key };
    const p = princessSpotsOn(ctx, m).find(o => o.x === x && o.y === y);
    if (p) return { kind: 'princess', spot: p };
    if (ctx.princess.map === m && ctx.princess.guard[0] === x && ctx.princess.guard[1] === y) return { kind: 'guard' };
    return null;
  };
  const tileAt = ev => {
    const r = canvas.getBoundingClientRect();
    return [Math.floor((ev.clientX - r.left) / r.width * map.w), Math.floor((ev.clientY - r.top) / r.height * map.h)];
  };
  canvas.addEventListener('mousemove', ev => {
    const [x, y] = tileAt(ev);
    const h = hit(x, y);
    canvas.style.cursor = h && h.kind !== 'guard' && (h.kind !== 'princess' || ctx.random) ? 'pointer' : '';
    let tip = `${D.MAP_LABELS[m]} (${x}, ${y})`;
    if (h && h.kind === 'chest') {
      const c = at(chests(), m, x, y);
      tip += c ? `: chest with ${D.ITEMS[c.item]}${c.item === 'gold' ? ` (${goldLabel(c)})` : ''}${c.guard ? `, guarded by a ${D.ENEMIES[c.guard]}` : ''}` : ': no chest';
      const def = itemAt(state.defaults.treasures.chests, m, x, y);
      const van = vanillaGold(m, x, y);
      if (def) tip += `\nOriginal game: ${D.ITEMS[def]}${def === 'gold' && van ? ` (${goldText(van)})` : ''}`;
    } else if (h && h.kind === 'search') {
      const item = state.plando.treasures.search[h.key];
      const sg = (state.plando.treasures.search_gold || {})[h.key];
      tip += `: search spot, ${item === 'none' ? 'nothing' : D.ITEMS[item]}${item === 'gold' ? ` (${sg ? goldText(sg) : flagGoldText()})` : ''}`;
    } else if (h && h.kind === 'princess') {
      const here = h.spot.map === ctx.princess.map && h.spot.x === ctx.princess.x && h.spot.y === ctx.princess.y;
      tip += here ? ': the princess is held here'
        : ': the princess could be held here. Click to move her here.';
      if (here && !ctx.random) tip += '\nTurn on Random Princess Location to move her.';
    } else if (h && h.kind === 'guard') {
      tip += `: the princess's guard (${D.ENEMIES[state.plando.fixed_encounters.swamp_cave] || 'fixed encounter'}; Encounters tab)`;
    }
    if (TR.walkable(map.town, map.tiles[y] ? map.tiles[y][x] : 0) && unreachable(ctx, m, x, y)) tip += "\n(can't be reached with these stairs)";
    canvas.title = tip;
  });
  canvas.addEventListener('click', ev => {
    const h = hit(...tileAt(ev));
    if (!h || h.kind === 'guard') return;
    if (h.kind === 'princess') {
      if (ctx.random) setPrincess(h.spot);
    } else {
      selected = isSel(h.kind, h) ? null : h;
    }
    render(root);
  });

  const nChests = spotsOn(m).filter(([x, y]) => at(chests(), m, x, y)).length;
  const princessHere = ctx.princess.map === m;
  const title = el('div', { class: 'stair-map-title' }, D.MAP_LABELS[m],
    el('span', { class: 'muted', text: [nChests ? ` · ${nChests} chest${nChests > 1 ? 's' : ''}` : '', princessHere ? ' · princess' : ''].join('') }));
  return el('div', { class: 'stair-map' }, title, canvas);
}

/* ---- the panel for the selected spot ---- */

function chestPanel(ctx) {
  const { map: m, x, y } = selected;
  const cur = itemAt(chests(), m, x, y);
  const def = itemAt(state.defaults.treasures.chests, m, x, y);
  const c = at(chests(), m, x, y);
  const guard = c ? c.guard : undefined;
  const sel = el('select', {}, options({ '': '— no chest —', ...D.ITEMS }, cur));
  sel.addEventListener('change', () => { setItem(m, x, y, sel.value); render(root); });
  const conflict = cur ? conflictOf(ctx, m, x, y) : [];
  return [
    el('h3', { text: `${D.MAP_LABELS[m]} (${x}, ${y})` }),
    el('div', { class: 'npc-row' }, el('label', {}, 'Item: ', sel),
      el('button', { type: 'button', class: 'revert' + (cur === def && !guard && !(c && c.gold) ? ' hidden' : ''), text: '↺',
        title: `Revert to: ${def ? D.ITEMS[def] : 'no chest'}, no guard${def === 'gold' ? ', the Gold Chest Contents amount' : ''}`,
        onclick: () => {
          if (c) delete c.gold;
          if (guard) setChestGuard(m, x, y, '');
          setItem(m, x, y, def);
          render(root);
        } })),
    ...(cur === 'gold' ? goldEditor(chestGold(c), vanillaGold(m, x, y)) : []),
    el('div', { class: 'npc-row' }, el('label', {}, 'Guard: ', guardSelect(guard, !!cur, v => setChestGuard(m, x, y, v)))),
    el('p', { class: 'hint', text: def ? `The original game has a chest with ${D.ITEMS[def]}${def === 'gold' && vanillaGold(m, x, y) ? ` (${goldText(vanillaGold(m, x, y))})` : ''} here.` : 'The original game has no chest here.' }),
    conflict.length ? el('p', { class: 'bad', text: `${D.MAP_LABELS[conflict[0]]} also has a chest at (${x}, ${y}). The game remembers opened chests by their coordinates only, so only one of them can be used.` }) : null,
    cur && unreachable(ctx, m, x, y) ? el('p', { class: 'bad', text: "This chest can't be reached with the current stairs (Stairs tab)." }) : null,
  ];
}

function searchPanel() {
  const k = selected.key;
  const sGuards = state.plando.treasures.search_guards;
  const where = TR.MAP_SEARCH_SPOTS[k];
  return [
    el('h3', { text: D.SEARCH_SPOTS[k] }),
    el('div', { class: 'npc-row' }, el('label', {}, 'Item: ',
      selField(['treasures', 'search', k], { none: '— nothing —', ...D.ITEMS }, { onchange: () => {
        // an empty spot can't be guarded
        if (state.plando.treasures.search[k] === 'none' && sGuards[k]) setSearchGuard(k, '');
        if (state.plando.treasures.search[k] !== 'gold') searchGold(k).set(null);
        render(root);
      } }))),
    ...(state.plando.treasures.search[k] === 'gold' ? goldEditor(searchGold(k), null) : []),
    ...(state.plando.treasures.search[k] === 'gold' ? [el('p', { class: 'hint', text:
      'Gold is found once, like a gold chest: the game puts the spot on its list of opened chests, '
      + 'so it comes back when the list is cleared (loading a game) and no chest can share its x and y.' })] : []),
    el('div', { class: 'npc-row' }, D.GUARDED_SEARCH_SPOTS.includes(k)
      ? el('label', {}, 'Guard: ', guardSelect(sGuards[k], state.plando.treasures.search[k] !== 'none', v => setSearchGuard(k, v)))
      : el('span', { class: 'hint', text: 'Guarded by its own fixed encounter (Encounters tab).' })),
    el('p', { class: 'hint', text: where ? 'Found by searching on this tile.'
      : 'Found by searching on the overworld. Its position is set on the World Map tab.' }),
  ];
}

function panel(ctx) {
  let body;
  if (selected && selected.kind === 'chest') body = chestPanel(ctx);
  else if (selected && selected.kind === 'search') body = searchPanel();
  else body = [
    el('h3', { text: 'Treasure' }),
    el('p', { class: 'hint', text: 'Click a chest location (dashed square) or a search spot (?) on the maps to choose what is there.' }),
  ];
  const dot = (color, label) => el('span', {}, el('span', { class: 'pair-dot', style: { background: color } }), ' ' + label);
  return el('div', { class: 'npc-panel' }, ...body.filter(Boolean),
    el('div', { class: 'npc-legend' },
      dot(ITEM_COLOR, 'chest'), dot(QUEST_COLOR, 'quest item'), dot(SEARCH_COLOR, 'search spot'), dot(PRINCESS_COLOR, 'princess'),
      el('div', { class: 'hint', text: 'Letters are the item: EA Erdrick\'s Armor, ES Erdrick\'s Sword, Tk Erdrick\'s Token, He Herb, Ke Magic Key, To Torch, '
        + 'FW Fairy Water, Wi Wings, DS Dragon\'s Scale, Fl Fairy Flute, Ri Fighter\'s Ring, GL Gwaelin\'s Love, CB Cursed Belt, '
        + 'Hp Silver Harp, DN Death Necklace, SS Stones of Sunlight, SR Staff of Rain, G Gold. '
        + 'A red ring has a guard; a pink ring shares its coordinates with another chest. GD is the princess\'s guard.' })));
}

/* ---- the list of every chest ---- */

function chestList() {
  const rows = chests().slice()
    .sort((a, b) => D.CHEST_SPOTS.findIndex(s => s[0] === a.map && s[1] === a.x && s[2] === a.y)
      - D.CHEST_SPOTS.findIndex(s => s[0] === b.map && s[1] === b.x && s[2] === b.y))
    .map(c => el('tr', {},
      el('td', {}, el('button', { type: 'button', class: 'link' + (isSel('chest', c) ? ' active' : ''),
        text: `${D.MAP_LABELS[c.map]} (${c.x}, ${c.y})`,
        onclick: () => { selected = { kind: 'chest', map: c.map, x: c.x, y: c.y }; render(root); } })),
      el('td', { text: D.ITEMS[c.item] + (c.item === 'gold' ? ` (${c.gold ? goldText(c.gold) : flagGoldText()})` : '') }),
      el('td', { class: 'muted', text: c.guard ? `guarded by a ${D.ENEMIES[c.guard]}` : '' })));
  return el('table', { class: 'grid-table stair-pairs' },
    el('tr', {}, el('th', { text: 'Chest' }), el('th', { text: 'Item' }), el('th', { text: 'Guard' })), ...rows);
}

/* ---- the tab ---- */

/** "Random treasure", with the options ticked next to it */
function randomTreasure() {
  const isOn = name => getFlag(flagByName(name)) === 1;
  const charlockMaps = ST.GROUPS.find(([name]) => name === 'Charlock')[1];
  R.randomTreasure(state.plando, state.vanilla.treasures.chests, {
    contents: randomOpts.contents,
    locations: randomOpts.locations,
    noArmorInCharlock: randomOpts.noArmor,
    vanillaSearch: state.vanilla.treasures.search,
    flags: { necklace: isOn('Enable Death Necklace'), noNumbers: isOn('No Numbers'),
      cursedPrincess: isOn('Cursed Princess'), threesCompany: isOn("Three's Company") },
    // which chests can be reached from Charlock's entrance (with these stairs)
    inCharlock: list => {
      if (!stairShuffle()) return list.map(c => charlockMaps.includes(c.map));
      const p = { ...state.plando, treasures: { ...state.plando.treasures, chests: list } };
      const a = ST.analyze(p, { short: shortCharlock(), open: false, vanillaChests: state.vanilla.treasures.chests, princess: heldPrincess() });
      const fromCharlock = a.byEntrance.find(b => b.entrance.name === 'Charlock').reached;
      return list.map(c => fromCharlock.has(`${c.map}:${c.x},${c.y}`));
    },
  });
  if (randomOpts.guards) R.randomGuards(state.plando, randomOpts);
  selected = null;
  changed('treasures');
  render(root);
}

function princessBar(ctx) {
  const flag = flagByName('Random Princess Location');
  const box = el('input', { type: 'checkbox', checked: ctx.random });
  box.addEventListener('change', () => { setFlag(flag, box.checked ? 1 : 0); changed('flags'); render(root); });
  const v = TR.VANILLA_PRINCESS;
  const moved = ctx.random && TR.princessKey(ctx.princess) !== TR.princessKey(v);
  return el('div', { class: 'summary' },
    el('label', { class: 'flag-check' }, box, ' Random Princess Location'),
    el('span', { text: ` — the princess is held in ${TR.princessLabel(ctx.princess)}. ` }),
    el('button', { type: 'button', class: 'small', text: 'Original location', disabled: !moved,
      title: `Hold her in ${TR.princessLabel(v)}, as in the original game`,
      onclick: () => { setPrincess(v); render(root); } }),
    ' ',
    Object.assign(randomButton('Random location', 'One of the places Random Princess Location can put her, picked at random', null,
      () => { setPrincess(R.randomPrincessSpot()); render(root); }), { disabled: !ctx.random }),
    el('p', { class: 'hint', text: ctx.random
      ? 'Click one of the dashed pink circles to hold her there instead. These are the places Random Princess Location can put her; '
        + 'each comes with its own door, and her guard (GD, the Green Dragon\'s fixed encounter) moves with her.'
      : 'Turn this on to choose where she is held, from the places Random Princess Location can put her.' }));
}

export function render(container) {
  root = container;
  const ctx = context();
  if (selected && selected.kind === 'search' && !D.SEARCH_SPOTS[selected.key]) selected = null;

  const groups = TR.GROUPS.map(([title, keys]) => {
    const shown = keys.filter(k => ctx.maps[k] && (!TR.PRINCESS_ONLY_MAPS.includes(k) || ctx.random));
    return el('section', { class: 'stair-group' },
      el('h3', { text: title }),
      el('div', { class: 'stair-maps' }, ...shown.map(k => mapCard(k, ctx))));
  });

  container.replaceChildren(
    el('div', { class: 'section-head' },
      el('p', { class: 'hint', text: 'Click a chest location on the maps to choose its item. Up to 31 locations can have a chest (the size of the game\'s chest table). '
        + 'The game remembers opened chests by their x/y coordinates only, so two chests may not share coordinates even on different maps. '
        + `Up to ${D.MAX_GUARDS} chests or search spots can have a treasure guard: a monster fought when the hero steps onto the spot. `
        + 'Running away moves the hero back a step; once the monster is beaten it doesn\'t come back.' }),
      el('div', { class: 'buttons' },
        revertButton('Revert all treasure', [['treasures']], () => { selected = null; render(root); }),
        el('button', { type: 'button', class: 'small', text: 'Remove all chests', onclick: () => {
          if (!confirm('Remove all chests?')) return;
          state.plando.treasures.chests = [];
          changed('treasures');
          render(root);
        } }),
        el('button', { type: 'button', class: 'small' + (isSel('search', { key: 'overworld' }) ? ' active' : ''),
          text: 'Overworld search spot…', title: 'The item found by searching on the overworld',
          onclick: () => { selected = { kind: 'search', key: 'overworld' }; render(root); } }),
        el('button', { type: 'button', class: 'small', text: 'Original gold amounts',
          title: "Give the chests that hold gold in the original game the original game's amounts (5-20, 6-13, 10-17, 120 or 500-755 gold)",
          onclick: () => {
            if (!confirm("Give the chests that hold gold in the original game the original game's amounts?")) return;
            for (const c of chests()) {
              const v = c.item === 'gold' && vanillaGold(c.map, c.x, c.y);
              if (v) c.gold = v;
            }
            changed('treasures');
            render(root);
          } })),
      el('div', { class: 'buttons' },
        randomButton('Random treasure', 'Random treasure the way the randomizer makes it, starting from the original game\'s chests: '
          + 'Shuffle Chests & Search Items shuffles what is in them and on the search spots (not the throne room\'s Magic Key or the Staff of Rain), '
          + 'Random Chest Locations moves them (not the ones in the throne room or the Northern Shrine), and quest items are kept out of Charlock. '
          + 'The Death Necklace, No Numbers, Cursed Princess and Three\'s Company flags count as they do in the randomizer.',
          'Replace all chests, search spot items, guards and gold amounts with random ones?', () => randomTreasure()),
        randomOption(randomOpts, 'contents', 'shuffle items', 'Shuffle Chests & Search Items'),
        randomOption(randomOpts, 'locations', 'random chest locations', 'Random Chest Locations'),
        randomOption(randomOpts, 'noArmor', 'no armor in Charlock', "No Armor in Charlock: Erdrick's Armor is kept out of Charlock like the quest items"),
        randomOption(randomOpts, 'guards', 'treasure guards', 'Treasure Guards (as with Random guards)'),
        randomButton('Random guards', "Guards for the chests and search spots that hold Erdrick's Sword, Erdrick's Armor, Erdrick's Token, "
          + "the Silver Harp or the Stones of Sunlight (up to 5, never in the throne room), as the randomizer's Treasure Guards flag picks them: "
          + 'a random monster from Wyvern to Wizard, but not a Golem',
          'Replace all treasure guards with random ones?', () => {
            const n = R.randomGuards(state.plando, randomOpts);
            changed('treasures');
            render(root);
            if (!n) alert('None of the chests or search spots hold the items the randomizer guards.');
          }),
        randomOption(randomOpts, 'unguardedSearch', 'not the overworld search spot', "The randomizer's Unguarded Overworld Search Spot option"),
        randomButton('Random gold amounts', "Random gold amounts, as the Gold Chest Contents flag's Random option picks them",
          'Give the gold chests random amounts?', () => {
            const one = R.randomGold();
            for (const c of chests()) if (c.item === 'gold') c.gold = randomOpts.oneGold ? { ...one } : R.randomGold();
            changed('treasures');
            render(root);
          }),
        randomOption(randomOpts, 'oneGold', 'the same for every chest', 'One amount for all gold chests, like the flag; otherwise each chest gets its own'))),
    summary(),
    princessBar(ctx),
    ...(ctx.analysis ? [el('p', { class: 'hint', text: "With Stair Shuffle, places that can't be reached with the current stairs are darkened." })] : []),
    el('div', { class: 'npc-layout' },
      el('div', { class: 'treasure-maps' }, ...groups,
        el('details', { class: 'stair-list', open: listOpen, ontoggle: e => { listOpen = e.target.open; } },
          el('summary', { text: `All chests (${chests().length})` }), chestList())),
      panel(ctx)));
}
