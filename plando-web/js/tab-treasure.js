// Treasure tab: which item is in each chest location and search spot.

import * as D from './data.js';
import { state, changed } from './model.js';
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
  if (!item) { if (i >= 0) list.splice(i, 1); }
  else if (i >= 0) list[i].item = item;
  else list.push({ map: m, x, y, item });
  changed('treasures');
}

function summary() {
  const counts = {};
  for (const c of chests()) counts[c.item] = (counts[c.item] || 0) + 1;
  for (const v of Object.values(state.plando.treasures.search)) if (v !== 'none') counts[v] = (counts[v] || 0) + 1;
  const n = chests().length;
  const box = el('div', { class: 'summary' },
    el('div', { class: n > D.MAX_CHESTS ? 'count bad' : 'count', text: `${n} / ${D.MAX_CHESTS} chests used` }),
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
      const conflict = cur && coordUse[x + ',' + y].length > 1;
      const sel = el('select', {}, options(itemOpts, cur));
      sel.addEventListener('change', () => { setItem(m, x, y, sel.value); render(root); });
      const rv = el('button', { type: 'button', class: 'revert' + (cur === def ? ' hidden' : ''), text: '↺',
        title: `Revert to: ${def ? D.ITEMS[def] : 'no chest'}`,
        onclick: () => { setItem(m, x, y, def); render(root); } });
      table.append(el('tr', { class: (cur !== def ? 'modified' : '') + (conflict ? ' conflict' : '') },
        el('td', { class: 'coord', text: `(${x}, ${y})` + (def ? ' *' : '') ,
          title: def ? 'There is a chest here in the original game' : '' }),
        el('td', {}, el('span', { class: 'field' }, sel, rv)),
        el('td', { class: 'warn', text: conflict ? `same x,y as ${coordUse[x + ',' + y].filter(o => o !== m).map(o => D.MAP_LABELS[o]).join(', ')}` : '' })));
    }
    mapsEl.append(el('div', { class: 'chest-group' }, el('h4', { text: D.MAP_LABELS[m] }), table));
  }

  const search = el('table', { class: 'chest-table' }, ...Object.entries(D.SEARCH_SPOTS).map(([k, label]) =>
    el('tr', {}, el('td', { text: label }),
      el('td', {}, selField(['treasures', 'search', k], { none: '— nothing —', ...D.ITEMS }, { onchange: () => render(root) })))));

  container.replaceChildren(
    el('div', { class: 'section-head' },
      el('p', { class: 'hint', text: 'Choose the item in each chest location. Up to 31 locations can have a chest (the size of the game\'s chest table). Locations marked * have a chest in the original game. The game remembers opened chests by their x/y coordinates only, so two chests may not share coordinates even on different maps. The overworld search spot is placed on the World Map tab.' }),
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
