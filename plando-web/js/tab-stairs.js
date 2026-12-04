// Stairs tab: with Stair Shuffle, choose where each dungeon staircase leads.
// Also where the hero enters each town (Random Town Entrances).

import * as D from './data.js';
import { state, changed, setFlag, flagByName, stairShuffle, shortCharlock, stairAnalysis, princess as heldPrincess } from './model.js';
import { el, eq } from './util.js';
import { randomButton } from './fields.js';
import * as R from './random.js';
import * as ST from './stairs.js';
import * as TR from './treasure.js';

const TILE = 16;
let root;
let selected = null;   // the staircase clicked first (canonical)
let listOpen = false;

const DUNGEON_COLORS = ['#262626', null, '#8f7d5e', null, null, '#7a4a1e', '#8f7d5e', '#000'];
export const TOWN_COLORS = ['#5a9e4b', '#d8c48a', '#3a6fc4', null, '#4a4a4a', null, '#8f7d5e', null, '#2f6b2f',
  '#55704a', '#b0407a', '#7a4a1e', '#4a4a4a', '#4a4a4a', '#a0784a', '#6a5038'];
const FLOOR = '#8f7d5e';
const pairColor = i => `hsl(${(i * 137.508) % 360}, 75%, 45%)`;

document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && selected && root && !root.classList.contains('hidden')) { selected = null; render(root); }
});

export function drawTile(ctx, town, t, x, y) {
  const px = x * TILE, py = y * TILE;
  const up = ST.isStairs(town, t) && (town ? t === ST.TT.UP : t === ST.DT.UP);
  const stairs = ST.isStairs(town, t);
  const chest = town ? t === ST.TT.CHEST : t === ST.DT.CHEST;
  const door = town ? t === ST.TT.DOOR : t === ST.DT.DOOR;
  ctx.fillStyle = (town ? TOWN_COLORS : DUNGEON_COLORS)[t] || FLOOR;
  ctx.fillRect(px, py, TILE, TILE);
  if (stairs) {
    ctx.fillStyle = up ? '#e8e0c8' : '#3a3024';
    ctx.beginPath();
    if (up) { ctx.moveTo(px + 3, py + TILE - 3); ctx.lineTo(px + TILE - 3, py + TILE - 3); ctx.lineTo(px + TILE / 2, py + 3); }
    else { ctx.moveTo(px + 3, py + 3); ctx.lineTo(px + TILE - 3, py + 3); ctx.lineTo(px + TILE / 2, py + TILE - 3); }
    ctx.fill();
  } else if (chest) {
    ctx.fillStyle = '#d4a017';
    ctx.fillRect(px + 2, py + 4, TILE - 4, TILE - 7);
    ctx.fillStyle = '#6b4c0a';
    ctx.fillRect(px + 2, py + 7, TILE - 4, 1);
  } else if (door) {
    ctx.fillStyle = '#c8a060';
    ctx.fillRect(px + TILE - 6, py + 7, 2, 2);
  }
}

export function badge(ctx, x, y, text, color, ring) {
  const cx = x * TILE + TILE / 2, cy = y * TILE + TILE / 2;
  ctx.beginPath();
  ctx.arc(cx, cy, TILE / 2 - 0.5, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
  if (ring) {
    ctx.lineWidth = 2;
    ctx.strokeStyle = ring;
    ctx.stroke();
  }
  ctx.fillStyle = '#fff';
  ctx.font = `bold ${text.length > 1 ? 9 : 10}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, cx, cy + 0.5);
}

export function outline(ctx, x, y, color, dashed) {
  ctx.save();
  ctx.lineWidth = 3;
  ctx.strokeStyle = color;
  if (dashed) ctx.setLineDash([4, 3]);
  ctx.strokeRect(x * TILE - 1.5, y * TILE - 1.5, TILE + 3, TILE + 3);
  ctx.restore();
}

function clickStair(e) {
  if (!selected) selected = e;
  else if (ST.key(selected) === ST.key(e)) selected = null;
  else {
    state.plando.stairs = ST.connect(state.plando.stairs, selected, e);
    selected = null;
    changed('stairs');
  }
  render(root);
}

function mapCard(mapKey, ctx) {
  const { analysis, pm, short, stairsAt, entrancesAt } = ctx;
  const map = analysis.maps[mapKey];
  const canvas = el('canvas', { class: 'stair-canvas', width: map.w * TILE, height: map.h * TILE });
  const g = canvas.getContext('2d');
  let reachable = 0;
  for (let y = 0; y < map.h; y++) for (let x = 0; x < map.w; x++) {
    const t = map.tiles[y][x];
    drawTile(g, map.town, t, x, y);
    const k = ST.key({ map: mapKey, x, y });
    if (analysis.reached.has(k)) reachable++;
    else if (ST.walkable(map.town, t)) {
      g.fillStyle = 'rgba(0, 0, 0, 0.62)';
      g.fillRect(x * TILE, y * TILE, TILE, TILE);
      const chest = map.town ? t === ST.TT.CHEST : t === ST.DT.CHEST;
      if (chest) outline(g, x, y, '#ff3b30');
    }
  }
  const at = (x, y) => stairsAt.get(ST.key({ map: mapKey, x, y }));
  for (const [k, e] of stairsAt) {
    if (!k.startsWith(mapKey + ':')) continue;
    const p = ST.position(e, short);
    const [i] = pm.get(ST.key(e));
    badge(g, p.x, p.y, String(i + 1), pairColor(i));
  }
  for (const en of entrancesAt.get(mapKey) || []) {
    g.fillStyle = '#1e8449';
    g.fillRect(en.x * TILE + 1, en.y * TILE + 1, TILE - 2, TILE - 2);
    g.fillStyle = '#fff';
    g.font = 'bold 8px system-ui, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('IN', en.x * TILE + TILE / 2, en.y * TILE + TILE / 2 + 0.5);
  }
  if (mapKey === ST.DRAGONLORD.map) {
    const reached = analysis.reached.has(ST.key(ST.DRAGONLORD));
    badge(g, ST.DRAGONLORD.x, ST.DRAGONLORD.y, 'DL', reached ? '#8e1a1a' : '#555', reached ? null : '#ff3b30');
  }
  if (selected) {
    const sp = ST.position(selected, short);
    const partner = ST.position(pm.get(ST.key(selected))[1], short);
    if (sp.map === mapKey) outline(g, sp.x, sp.y, '#ffe600');
    if (partner.map === mapKey) outline(g, partner.x, partner.y, '#ffe600', true);
  }

  const tileAt = ev => {
    const r = canvas.getBoundingClientRect();
    return [Math.floor((ev.clientX - r.left) / r.width * map.w), Math.floor((ev.clientY - r.top) / r.height * map.h)];
  };
  canvas.addEventListener('mousemove', ev => {
    const [x, y] = tileAt(ev);
    const e = at(x, y);
    canvas.style.cursor = e ? 'pointer' : '';
    let tip = `${D.MAP_LABELS[mapKey]} (${x}, ${y})`;
    if (e) {
      const to = pm.get(ST.key(e))[1];
      tip += `: leads to ${ST.label(ST.position(to, short))}`;
      if (eq(ST.position(e, short), ST.HIDDEN_STAIRS)) tip += '\nHidden until the hero searches here.';
      tip += selected ? '\nClick to connect it to the selected staircase.' : '\nClick to change where it leads.';
    } else if ((entrancesAt.get(mapKey) || []).some(en => en.x === x && en.y === y)) {
      tip += ': the way in from outside';
    } else if (mapKey === ST.DRAGONLORD.map && x === ST.DRAGONLORD.x && y === ST.DRAGONLORD.y) {
      tip += ': the Dragonlord';
    }
    if (!analysis.reached.has(ST.key({ map: mapKey, x, y })) && ST.walkable(map.town, map.tiles[y][x])) tip += '\n(can\'t be reached)';
    canvas.title = tip;
  });
  canvas.addEventListener('click', ev => {
    const [x, y] = tileAt(ev);
    const e = at(x, y);
    if (e) clickStair(e);
  });

  const none = reachable === 0;
  return el('div', { class: 'stair-map' + (none ? ' unreachable' : '') },
    el('div', { class: 'stair-map-title' }, D.MAP_LABELS[mapKey], none ? el('span', { class: 'bad', text: ' — can\'t be reached' }) : null),
    canvas);
}

/* ---- town entrances ---- */

const ENTRANCE_COLOR = '#1e8449';

function entranceCard(town) {
  const map = TR.loadMaps([town])[town];
  const cur = state.plando.town_entrances[town];
  const spots = D.TOWN_ENTRANCES[town];
  const canvas = el('canvas', { class: 'stair-canvas', width: map.w * TILE, height: map.h * TILE });
  const g = canvas.getContext('2d');
  for (let y = 0; y < map.h; y++) for (let x = 0; x < map.w; x++) drawTile(g, map.town, map.tiles[y][x], x, y);
  for (const s of spots) if (s.x !== cur.x || s.y !== cur.y) outline(g, s.x, s.y, ENTRANCE_COLOR, true);
  badge(g, cur.x, cur.y, 'IN', ENTRANCE_COLOR, '#fff');
  const spotAt = ev => {
    const r = canvas.getBoundingClientRect();
    const x = Math.floor((ev.clientX - r.left) / r.width * map.w), y = Math.floor((ev.clientY - r.top) / r.height * map.h);
    return [x, y, spots.find(s => s.x === x && s.y === y)];
  };
  canvas.addEventListener('mousemove', ev => {
    const [x, y, s] = spotAt(ev);
    canvas.style.cursor = s ? 'pointer' : '';
    canvas.title = `${D.MAP_LABELS[town]} (${x}, ${y})` + (s ? (s.x === cur.x && s.y === cur.y ? ': the entrance'
      : ': Random Town Entrances can put the entrance here. Click to move it here.') : '');
  });
  canvas.addEventListener('click', ev => {
    const [, , s] = spotAt(ev);
    if (!s) return;
    state.plando.town_entrances[town] = { x: s.x, y: s.y };
    changed('town_entrances');
    render(root);
  });
  const original = eq(cur, D.VANILLA_ENTRANCES[town]);
  return el('div', { class: 'stair-map' + (original ? '' : ' modified') },
    el('div', { class: 'stair-map-title' }, D.MAP_LABELS[town], original ? null : el('button', {
      type: 'button', class: 'revert', text: '↺', title: 'The original entrance',
      onclick: () => { state.plando.town_entrances[town] = { ...D.VANILLA_ENTRANCES[town] }; changed('town_entrances'); render(root); } })),
    canvas);
}

function townEntrances() {
  const towns = Object.keys(D.TOWN_ENTRANCES);
  const isVanilla = towns.every(t => eq(state.plando.town_entrances[t], D.VANILLA_ENTRANCES[t]));
  return el('section', { class: 'stair-group town-entrances' },
    el('h3', { text: 'Town entrances' }),
    el('p', { class: 'hint', text: 'Where the hero appears when walking into each town from the overworld (IN). The dashed squares are the other places '
      + "the randomizer's Random Town Entrances can put it; click one to move the entrance there." }),
    el('div', { class: 'buttons' },
      el('button', { type: 'button', class: 'small', text: 'Original entrances', disabled: isVanilla,
        onclick: () => { state.plando.town_entrances = JSON.parse(JSON.stringify(D.VANILLA_ENTRANCES)); changed('town_entrances'); render(root); } }),
      randomButton('Random entrances', "A random entrance for each town, as the randomizer's Random Town Entrances flag picks them",
        'Move every town entrance to a random place?',
        () => { R.randomTownEntrances(state.plando); changed('town_entrances'); render(root); })),
    el('div', { class: 'stair-maps' }, ...towns.map(entranceCard)));
}

function pairList(pm, short) {
  const vpm = ST.partners(ST.VANILLA_STAIRS);
  const rows = state.plando.stairs.map(([a, b], i) => {
    const link = e => el('button', { type: 'button', class: 'link' + (selected && ST.key(selected) === ST.key(e) ? ' active' : ''),
      text: ST.label(ST.position(e, short)), onclick: () => clickStair(e) });
    const original = ST.key(vpm.get(ST.key(a))[1]) === ST.key(b);
    const revertOne = e => el('button', { type: 'button', class: 'revert', text: '↺',
      title: `Connect ${ST.label(ST.position(e, short))} to where it leads in the original game: ${ST.label(ST.position(ST.vanillaPartner(e), short))}`,
      onclick: () => {
        state.plando.stairs = ST.connect(state.plando.stairs, e, ST.vanillaPartner(e));
        selected = null;
        changed('stairs');
        render(root);
      } });
    return el('tr', { class: original ? '' : 'modified' },
      el('td', {}, el('span', { class: 'pair-dot', style: { background: pairColor(i) }, text: String(i + 1) })),
      el('td', {}, link(a), original ? null : revertOne(a)),
      el('td', { class: 'muted', text: '↔' }),
      el('td', {}, link(b), original ? null : revertOne(b)));
  });
  return el('table', { class: 'grid-table stair-pairs' },
    el('tr', {}, el('th', { text: '#' }), el('th', { text: 'Staircase' }), el('th'), el('th', { text: 'Leads to' })), ...rows);
}

export function render(container) {
  root = container;
  const flag = flagByName('Stair Shuffle');
  const box = el('input', { type: 'checkbox', checked: stairShuffle() });
  box.addEventListener('change', () => { setFlag(flag, box.checked ? 1 : 0); selected = null; changed('flags'); render(root); });
  const head = el('div', {},
    el('label', { class: 'flag-check' }, box, ' Stair Shuffle'),
    el('p', { class: 'hint', text: 'Choose where each staircase in Charlock, the Mountain Cave, Garin\'s Grave and Erdrick\'s Cave leads. '
      + 'Staircases are always connected in pairs, so the hero can go back the way they came. The stairs to and from the overworld don\'t change.' }));
  if (!stairShuffle()) {
    container.replaceChildren(head, el('p', { text: 'Stair Shuffle is off, so the stairs are as in the original game. Turn it on to change them.' }),
      townEntrances());
    return;
  }

  const short = shortCharlock();
  const analysis = stairAnalysis();
  const pairs = state.plando.stairs;
  const pm = ST.partners(pairs);
  const stairsAt = new Map();
  for (const e of pairs.flat()) stairsAt.set(ST.key(ST.position(e, short)), e);
  const entrancesAt = new Map();
  for (const en of ST.entrances(short)) (entrancesAt.get(en.map) || entrancesAt.set(en.map, []).get(en.map)).push(en);
  if (selected && !pm.has(ST.key(selected))) selected = null;

  const vpm = ST.partners(ST.VANILLA_STAIRS);
  const changedCount = pairs.flat().filter(e => ST.key(vpm.get(ST.key(e))[1]) !== ST.key(pm.get(ST.key(e))[1])).length;
  const isVanilla = changedCount === 0;

  let status;
  if (selected) {
    const to = pm.get(ST.key(selected))[1];
    status = el('div', { class: 'stair-status active' },
      el('strong', { text: ST.label(ST.position(selected, short)) }), ` leads to ${ST.label(ST.position(to, short))} (dashed outline). `
      + 'Click the staircase it should lead to instead; that staircase\'s old destination will then be connected to '
      + `${ST.label(ST.position(to, short))}. Click it again or press Esc to cancel.`);
  } else {
    status = el('div', { class: 'stair-status', text: 'Click a staircase, then click the staircase it should lead to. Matching numbers lead to each other.' });
  }

  const problems = analysis.problems.length
    ? el('ul', { class: 'stair-problems' }, ...analysis.problems.map(p => el('li', { text: p })))
    : el('div', { class: 'ok', text: '✔ Every chest and the Dragonlord can be reached.' });

  const ctx = { analysis, pm, short, stairsAt, entrancesAt };
  container.replaceChildren(
    head,
    el('div', { class: 'buttons' },
      el('button', { type: 'button', class: 'small', text: 'Original game stairs', disabled: isVanilla,
        title: 'Connect every staircase as in the original game',
        onclick: () => {
          if (!confirm('Connect every staircase as in the original game?')) return;
          state.plando.stairs = JSON.parse(JSON.stringify(ST.VANILLA_STAIRS));
          selected = null;
          changed('stairs');
          render(root);
        } }),
      randomButton('Random stairs', "Connect the staircases at random, as the randomizer's Stair Shuffle does: it tries until every chest and the princess "
        + "can be reached and the Dragonlord can be reached from Charlock's entrance (and, without Short Charlock, from nowhere else)",
        'Connect every staircase at random?',
        () => {
          const pairs = R.randomStairs(state.plando, { short, princess: heldPrincess(), vanillaChests: state.vanilla.treasures.chests });
          if (!pairs) { alert("No working set of stairs turned up for these chests. Try moving chests the stairs can't reach to other places."); return; }
          state.plando.stairs = pairs;
          selected = null;
          changed('stairs');
          render(root);
        }),
      el('span', { class: 'muted', text: isVanilla ? 'All staircases lead where they do in the original game.'
        : `${changedCount} of ${pairs.length * 2} staircases lead somewhere new.` })),
    problems,
    el('p', { class: 'hint', text: 'Reachability is checked from each dungeon\'s entrance (marked IN), assuming the hero can reach every entrance and has keys for the doors. '
      + 'Places that can\'t be reached are darkened.' + (short ? ' With Short Charlock, Charlock\'s entrance leads to the throne room, and a staircase on the top floor replaces the throne room\'s.' : '') }),
    status,
    ...ST.GROUPS.map(([title, keys]) => el('section', { class: 'stair-group' },
      el('h3', { text: title }),
      el('div', { class: 'stair-maps' }, ...keys.map(k => mapCard(k, ctx))))),
    el('details', { class: 'stair-list', open: listOpen, ontoggle: e => { listOpen = e.target.open; } }, el('summary', { text: 'All staircase pairs' }), pairList(pm, short)),
    townEntrances());
}
