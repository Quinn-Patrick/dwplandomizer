// Enemies tab: stats, resistances, spells and rewards for every enemy.

import * as D from './data.js';
import { state, changed } from './model.js';
import { el } from './util.js';
import { numField, selField, revertButton, randomButton, randomOption } from './fields.js';
import * as R from './random.js';

let root;
// options for the Random buttons
const opts = { consistent: false, drops: true };

function redo(fn, what = 'enemies') {
  fn();
  changed(what);
  render(root);
}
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
    el('div', { class: 'buttons' },
      randomButton('Random stats', "Random HP, strength, agility, resistances and dodge for every enemy, as the randomizer's Random Enemy Stats flag makes them "
        + "(the stats it doesn't randomize, such as the Dragonlord's strength, go back to the randomizer's). "
        + "Like the randomizer, this also puts weaker enemies in zones 0-2 (one of them made easy to beat), stronger ones in Charlock's zones 16-18 "
        + 'and in the fixed encounters, and gives the Dragonlord random stats and spells.',
        "Replace every enemy's stats with random ones? This also changes monster zones 0-2 and 16-18 and the fixed encounters (Encounters tab).",
        () => redo(() => {
          const ranks = R.randomEnemyStats(state.plando, { consistent: opts.consistent, defaults: state.defaults });
          if (opts.drops) R.randomDrops(state.plando, { consistent: opts.consistent, ranks, defaults: state.defaults });
        })),
      randomOption(opts, 'consistent', 'Consistent stats', "The randomizer's Consistent Stats option: an enemy's strength and agility are close to its HP"),
      randomOption(opts, 'drops', 'with XP & gold to match', "Also random XP and gold that follow how strong each enemy is (the randomizer's Random Enemy Drops with Random Enemy Stats)"),
      randomButton('Random XP & gold', "Random XP and gold for every enemy, as the randomizer's Random Enemy Drops flag makes them (bigger for enemies later in the game's list)",
        "Replace every enemy's XP and gold with random ones?", () => redo(() => R.randomDrops(state.plando, { consistent: false, defaults: state.defaults }))),
      randomButton('Normalized XP & gold', "Random XP and gold within set limits for each enemy, as the randomizer's Normalized Monster XP/Gold flag makes them",
        "Replace every enemy's XP and gold with random ones?", () => redo(() => R.normalizedDrops(state.plando, { defaults: state.defaults }))),
      randomButton('Random spells', "Random spells for every enemy except the Dragonlord, as the randomizer's Randomize Attack Patterns flag makes them "
        + '(no 75% Sleep or 75% strong fire breath; enemies with spells get a random Stopspell resistance). '
        + "The Dragonlord's 2nd form gets his original spells back if the randomizer couldn't give him the ones he has.",
        "Replace every enemy's spells with random ones?", () => redo(() => R.randomPatterns(state.plando, { defaults: state.defaults })))),
    el('div', { class: 'table-scroll' }, el('table', { class: 'grid-table enemies' }, head, ...rows)));
}
