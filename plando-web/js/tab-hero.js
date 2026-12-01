// Hero tab: stats at each level, XP needed and spells.

import * as D from './data.js';
import { state } from './model.js';
import { el } from './util.js';
import { numField, selField, revertButton } from './fields.js';

let root;
const STAT_KEYS = Object.keys(D.STATS);

export function render(container) {
  root = container;
  const p = state.plando.player;
  const totalCells = [];

  const updateTotals = () => {
    const t = { ...p.base_stats };
    totalCells.forEach((cells, i) => {
      if (i > 0) for (const s of STAT_KEYS) t[s] += p.stat_gains[i - 1][s];
      for (const s of STAT_KEYS) {
        cells[s].textContent = t[s];
        cells[s].classList.toggle('bad', t[s] > 255);
      }
    });
  };

  const table = el('table', { class: 'grid-table' },
    el('tr', {}, el('th', { text: 'Level' }), el('th', { text: 'Total XP needed' }),
      ...STAT_KEYS.map(s => el('th', { text: '+' + D.STATS[s] })),
      ...STAT_KEYS.map(s => el('th', { class: 'total', text: D.STATS[s] }))));
  for (let lv = 1; lv <= 30; lv++) {
    const cells = Object.fromEntries(STAT_KEYS.map(s => [s, el('td', { class: 'total' })]));
    totalCells.push(cells);
    const row = el('tr', {}, el('td', { text: lv }));
    if (lv === 1) {
      row.append(el('td', { class: 'muted', text: '0' }),
        ...STAT_KEYS.map(s => el('td', { title: 'Starting value' },
          numField(['player', 'base_stats', s], { onchange: updateTotals, width: '4em' }))));
    } else {
      row.append(el('td', {}, numField(['player', 'xp', lv - 2], { max: 65535, width: '6em' })),
        ...STAT_KEYS.map(s => el('td', {},
          numField(['player', 'stat_gains', lv - 2, s], { onchange: updateTotals, width: '4em' }))));
    }
    row.append(...STAT_KEYS.map(s => cells[s]));
    table.append(row);
  }

  const levelOpts = { 0: 'Never', ...Object.fromEntries([...Array(30).keys()].map(i => [i + 1, `Level ${i + 1}`])) };
  const spells = el('table', { class: 'grid-table' },
    el('tr', {}, el('th', { text: 'Spell' }), el('th', { text: 'Learned at' }), el('th', { text: 'MP cost' })),
    ...Object.entries(D.SPELLS).map(([k, label]) => el('tr', {},
      el('td', { text: label }),
      el('td', {}, selField(['player', 'spells', k], levelOpts, { numeric: true })),
      el('td', {}, numField(['player', 'spell_costs', k], { vanilla: true, width: '4em' })))));

  container.replaceChildren(
    el('div', { class: 'two-col' },
      el('div', {},
        el('h3', { text: 'Growth' }),
        el('p', { class: 'hint', text: 'Level 1 has the starting stats. Every other level lists how much each stat goes up, so stats can never go down. The right-hand columns show the totals (255 at most). Stat build options in the flags still apply on top of these.' }),
        el('div', { class: 'buttons' },
          revertButton('Revert growth', [['player', 'base_stats'], ['player', 'stat_gains']], () => render(root)),
          revertButton('Revert XP', [['player', 'xp']], () => render(root))),
        table),
      el('div', {},
        el('h3', { text: 'Spells' }),
        el('p', { class: 'hint', text: 'MP costs start at the randomizer\'s values (from the remakes). "V" sets the original game\'s cost.' }),
        el('div', { class: 'buttons' },
          revertButton('Revert spell levels', [['player', 'spells']], () => render(root)),
          revertButton('Randomizer MP costs', [['player', 'spell_costs']], () => render(root)),
          revertButton('Original game MP costs', [['player', 'spell_costs']], () => render(root), { vanilla: true })),
        spells)));
  updateTotals();
}
