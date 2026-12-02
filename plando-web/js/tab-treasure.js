// Treasure tab: which item is in each chest location and search spot.

import * as D from './data.js';
import { state, changed, guardCount } from './model.js';
import { el, options, clone } from './util.js';
import { selField, revertButton } from './fields.js';

let root;
const chests = () => state.plando.treasures.chests;
const find = (list, m, x, y) => list.findIndex(c => c.map === m && c.x === x && c.y === y);

function itemAt(list, m, x, y) {
  const i = find(list, m, x, y);
  return i < 0 ? '' : list[i].item;
}

function setItem(m, x, y, item) {
  const list = chests();
  const i = find(list, m, x, y);
  if (!item) { if (i >= 0) list.splice(i, 1); }   // its guard goes with it
  else if (i >= 0) list[i].item = item;
  else list.push({ map: m, x, y, item });
  changed('treasures');
}

function setChestGuard(m, x, y, guard) {
  const c = chests()[find(chests(), m, x, y)];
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
  const box = el('div', { class: 'summary' },
    el('div', { class: n > D.MAX_CHESTS ? 'count bad' : 'count', text: `${n} / ${D.MAX_CHESTS} chests used` }),
    el('div', { class: g > D.MAX_GUARDS ? 'count bad' : 'count', text: `${g} / ${D.MAX_GUARDS} treasure guards used` }),
    el('div', { class: 'item-counts' }, ...Object.entries(D.ITEMS).map(([k, label]) =>
      el('span', { class: 'item-count' + (counts[k] ? '' : ' zero') + (D.QUEST_ITEMS.includes(k) ? ' quest' : ''),
        text: `${label} × ${counts[k] || 0}` }))));
  return box;
}

export function render(container) {
  root = container;
  const list = chests();
  const defList = state.defaults.treasures.chests;
  const coordUse = {};
  for (const c of list) (coordUse[c.x + ',' + c.y] = coordUse[c.x + ',' + c.y] || []).push(c.map);

  const itemOpts = { '': '— no chest —', ...D.ITEMS };
  const groups = {};
  for (const [m, x, y] of D.CHEST_SPOTS) (groups[m] = groups[m] || []).push([x, y]);

  const mapsEl = el('div', { class: 'chest-groups' });
  for (const [m, spots] of Object.entries(groups)) {
    const table = el('table', { class: 'chest-table' });
    for (const [x, y] of spots) {
      const cur = itemAt(list, m, x, y);
      const def = itemAt(defList, m, x, y);
      const guard = cur ? list[find(list, m, x, y)].guard : undefined;
      const conflict = cur && coordUse[x + ',' + y].length > 1;
      const sel = el('select', {}, options(itemOpts, cur));
      sel.addEventListener('change', () => { setItem(m, x, y, sel.value); render(root); });
      const rv = el('button', { type: 'button', class: 'revert' + (cur === def && !guard ? ' hidden' : ''), text: '↺',
        title: `Revert to: ${def ? D.ITEMS[def] : 'no chest'}, no guard`,
        onclick: () => {
          if (guard) setChestGuard(m, x, y, '');
          setItem(m, x, y, def);
          render(root);
        } });
      table.append(el('tr', { class: (cur !== def || guard ? 'modified' : '') + (conflict ? ' conflict' : '') },
        el('td', { class: 'coord', text: `(${x}, ${y})` + (def ? ' *' : '') ,
          title: def ? 'There is a chest here in the original game' : '' }),
        el('td', {}, el('span', { class: 'field' }, sel, rv)),
        el('td', {}, guardSelect(guard, !!cur, v => setChestGuard(m, x, y, v))),
        el('td', { class: 'warn', text: conflict ? `same x,y as ${coordUse[x + ',' + y].filter(o => o !== m).map(o => D.MAP_LABELS[o]).join(', ')}` : '' })));
    }
    mapsEl.append(el('div', { class: 'chest-group' }, el('h4', { text: D.MAP_LABELS[m] }), table));
  }

  const sGuards = state.plando.treasures.search_guards;
  const search = el('table', { class: 'chest-table' }, ...Object.entries(D.SEARCH_SPOTS).map(([k, label]) =>
    el('tr', {}, el('td', { text: label }),
      el('td', {}, selField(['treasures', 'search', k], { none: '— nothing —', ...D.ITEMS }, { onchange: () => {
        // an empty spot can't be guarded
        if (state.plando.treasures.search[k] === 'none' && sGuards[k]) setSearchGuard(k, '');
        render(root);
      } })),
      el('td', {}, D.GUARDED_SEARCH_SPOTS.includes(k)
        ? guardSelect(sGuards[k], state.plando.treasures.search[k] !== 'none', v => setSearchGuard(k, v))
        : el('span', { class: 'hint', text: 'Guarded by its own fixed encounter (Encounters tab)' })))));

  container.replaceChildren(
    el('div', { class: 'section-head' },
      el('p', { class: 'hint', text: 'Choose the item in each chest location. Up to 31 locations can have a chest (the size of the game\'s chest table). Locations marked * have a chest in the original game. The game remembers opened chests by their x/y coordinates only, so two chests may not share coordinates even on different maps. The overworld search spot is placed on the World Map tab.' }),
      el('p', { class: 'hint', text: `Up to ${D.MAX_GUARDS} chests or search spots can have a treasure guard: a monster fought when the hero steps onto the spot. Running away moves the hero back a step; once the monster is beaten it doesn't come back. Only spots with an item can be guarded.` }),
      el('div', { class: 'buttons' },
        revertButton('Revert all treasure', [['treasures']], () => render(root)),
        el('button', { type: 'button', class: 'small', text: 'Remove all chests', onclick: () => {
          if (!confirm('Remove all chests?')) return;
          state.plando.treasures.chests = [];
          changed('treasures');
          render(root);
        } }))),
    summary(),
    el('h3', { text: 'Search spots' }), search,
    el('h3', { text: 'Chests' }), mapsEl);
}
