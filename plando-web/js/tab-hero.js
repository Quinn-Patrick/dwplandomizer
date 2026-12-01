// Hero tab: stats at each level, XP needed and spells.

import * as D from './data.js';
import { state, statLimits, changed } from './model.js';
import { el, eq } from './util.js';
import { numField, selField, revertButton } from './fields.js';

let root;
const STAT_KEYS = Object.keys(D.STATS);

// The randomizer's leveling speed options, applied to the normal XP table the
// same way as lower_xp_reqs() in common/dwr.c
const XP_PRESETS = [
  ['Normal', 'The normal XP requirements', v => v],
  ['Fast', 'The randomizer\'s "Fast" leveling speed: 75% of normal', v => Math.floor(v * 3 / 4)],
  ['Very Fast', 'The randomizer\'s "Very Fast" leveling speed: 50% of normal', v => Math.floor(v / 2)],
];

let presetBar = null;

function xpPresets() {
  const p = state.plando.player;
  const tables = XP_PRESETS.map(([, , f]) => state.defaults.player.xp.map(f));
  const current = () => tables.findIndex(t => eq(t, p.xp));
  const buttons = XP_PRESETS.map(([label, title], i) => el('button', {
    type: 'button', class: 'small', text: label, title,
    onclick: () => {
      if (current() < 0 && !confirm(`Replace your custom XP requirements with the "${label}" table?`)) return;
      p.xp = tables[i].slice();
      changed('player');
      render(root);
    },
  }));
  presetBar = el('div', { class: 'buttons' }, 'XP requirements: ', ...buttons);
  presetBar.update = () => { const c = current(); buttons.forEach((b, i) => b.classList.toggle('active', i === c)); };
  presetBar.update();
  return presetBar;
}

export function render(container) {
  root = container;
  const p = state.plando.player;
  const totalCells = [];
  const limits = statLimits();

  const updateTotals = () => {
    const t = { ...p.base_stats };
    totalCells.forEach((cells, i) => {
      if (i > 0) for (const s of STAT_KEYS) t[s] += p.stat_gains[i - 1][s];
      for (const s of STAT_KEYS) {
        cells[s].textContent = t[s];
        cells[s].classList.toggle('bad', t[s] > limits[s].max);
        cells[s].title = t[s] > limits[s].max ? `Too high: the maximum is ${limits[s].max}` : '';
      }
    });
  };

  const table = el('table', { class: 'grid-table' },
    el('tr', {}, el('th', { text: 'Level' }), el('th', { text: 'Total XP needed' }),
      ...STAT_KEYS.map(s => el('th', { text: '+' + D.STATS[s] })), el('th'),
      ...STAT_KEYS.map(s => el('th', { class: 'total', text: `${D.STATS[s]} (max ${limits[s].max})`,
        title: `Maximum ${limits[s].max}: ${limits[s].why}` }))));
  for (let lv = 1; lv <= 30; lv++) {
    const cells = Object.fromEntries(STAT_KEYS.map(s => [s, el('td', { class: 'total' })]));
    totalCells.push(cells);
    const row = el('tr', {}, el('td', { text: lv }));
    if (lv === 1) {
      row.append(el('td', { class: 'muted', text: '0' }),
        ...STAT_KEYS.map(s => el('td', { title: 'Starting value' },
          numField(['player', 'base_stats', s], { onchange: updateTotals, width: '4em' }))), el('td'));
    } else {
      const gains = p.stat_gains[lv - 2];
      row.append(el('td', {}, numField(['player', 'xp', lv - 2], { max: 65535, width: '6em', onchange: () => presetBar && presetBar.update() })),
        ...STAT_KEYS.map(s => el('td', {},
          numField(['player', 'stat_gains', lv - 2, s], { onchange: updateTotals, width: '4em' }))),
        el('td', {}, el('button', { type: 'button', class: 'tiny', text: 'Zero',
          title: `Set all of level ${lv}'s stat gains to 0`,
          disabled: STAT_KEYS.every(s => gains[s] === 0),
          onclick: () => {
            for (const s of STAT_KEYS) gains[s] = 0;
            changed('player');
            render(root);
          } })));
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
        el('p', { class: 'hint', text: 'Level 1 has the starting stats. Every other level lists how much each stat goes up, so stats can never go down. The right-hand columns show the totals.' }),
        el('p', { class: 'hint', text: `Maximums: strength ${limits.str.max} (strength, Erdrick's Sword, the Fighter's Ring${limits.str.max < 212 ? ' and the Death Necklace' : ''} add up to the attack power, which overflows past 255), max HP ${limits.hp.max} (herbs overflow HP past 255)${limits.mp.max < 255 ? `, max MP ${limits.mp.max} (Magic Herbs overflow MP past 255)` : ''}. Some depend on the flags.` }),
        el('p', { class: 'hint', text: "The hero's name (or chosen build, with the Build Options flag) lowers two of the four stats to 90% + 3 of these values; the other two are exactly as shown. Very small stats can end up to 3 higher, but large stats never go above the table, so the maximums apply to every name." }),
        el('div', { class: 'buttons' },
          revertButton('Revert growth', [['player', 'base_stats'], ['player', 'stat_gains']], () => render(root)),
          revertButton('Revert XP', [['player', 'xp']], () => render(root))),
        xpPresets(),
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
