// Enemies tab: stats, resistances, spells and rewards for every enemy.

import * as D from './data.js';
import { state } from './model.js';
import { el } from './util.js';
import { numField, selField, revertButton } from './fields.js';

let root;
const chanceOpts = Object.fromEntries(D.SPELL_CHANCES.map(c => [c, c + '%']));

export function render(container) {
  root = container;
  const head = el('tr', {}, ...['Enemy', 'HP', 'Str', 'Agi', 'XP', 'Gold', 'Sleep res.', 'Stopspell res.',
    'Hurt res.', 'Dodge', 'Spell 1', '', 'Spell 2', ''].map(t => el('th', { text: t })));
  const rows = D.ENEMY_KEYS.map(k => {
    const path = f => ['enemies', k, f];
    return el('tr', {},
      el('td', { class: 'name', text: D.ENEMIES[k] }),
      el('td', {}, numField(path('hp'), { vanilla: true, width: '4em' })),
      el('td', {}, numField(path('str'), { width: '4em' })),
      el('td', {}, numField(path('agi'), { width: '4em' })),
      el('td', {}, numField(path('xp'), { max: 65535, vanilla: true, width: '5em' })),
      el('td', {}, numField(path('gold'), { max: 65535, vanilla: true, width: '5em' })),
      ...['sleep_resist', 'stopspell_resist', 'hurt_resist', 'dodge'].map(f =>
        el('td', {}, numField(path(f), { max: 15, width: '3.5em' }))),
      el('td', {}, selField(['enemies', k, 'spell1', 'type'], D.SPELL1_TYPES)),
      el('td', {}, selField(['enemies', k, 'spell1', 'chance'], chanceOpts, { numeric: true })),
      el('td', {}, selField(['enemies', k, 'spell2', 'type'], D.SPELL2_TYPES)),
      el('td', {}, selField(['enemies', k, 'spell2', 'chance'], chanceOpts, { numeric: true })));
  });
  const all = f => D.ENEMY_KEYS.map(k => ['enemies', k, f]);
  container.replaceChildren(
    el('p', { class: 'hint', text: 'HP, XP and gold start at the randomizer\'s values (from the SFC/GBC remakes); "V" sets the original game\'s value. Resistances and dodge are out of 16. A spell\'s chance is how often the enemy uses it. With the "Scaled Metal Slime XP" flag, Metal Slime XP is capped at 255.' }),
    el('div', { class: 'buttons' },
      revertButton('Revert all enemies', [['enemies']], () => render(root)),
      revertButton('Original game XP & gold for all', [...all('xp'), ...all('gold')], () => render(root), { vanilla: true }),
      revertButton('Randomizer XP & gold for all', [...all('xp'), ...all('gold')], () => render(root)),
      revertButton('Original game HP for all', all('hp'), () => render(root), { vanilla: true }),
      revertButton('Randomizer HP for all', all('hp'), () => render(root))),
    el('div', { class: 'table-scroll' }, el('table', { class: 'grid-table enemies' }, head, ...rows)));
}
