// Encounters tab: the 20 monster zones and where each one is used.

import * as D from './data.js';
import { state, changed } from './model.js';
import { el } from './util.js';
import { numField, selField, revertButton, randomButton } from './fields.js';
import * as R from './random.js';

let root;
const enemyOpts = Object.fromEntries(D.ZONE_ENEMY_KEYS.map(k => [k, D.ENEMIES[k]]));

function usage() {
  const used = [...Array(D.ZONE_COUNT)].map(() => []);
  const ow = state.plando.encounters.overworld;
  const counts = {};
  ow.flat().forEach(z => { counts[z] = (counts[z] || 0) + 1; });
  for (const [z, n] of Object.entries(counts)) used[z].push(`${n} overworld area${n > 1 ? 's' : ''}`);
  for (const [k, z] of Object.entries(state.plando.encounters.dungeons)) used[z].push(D.DUNGEON_ZONES[k]);
  used[1].push('Silver Harp');
  used[2].push('Silver Harp (first 3)');
  return used;
}

export function render(container) {
  root = container;
  const used = usage();
  const zoneRows = [...Array(D.ZONE_COUNT).keys()].map(z => el('tr', {},
    el('td', { class: 'name', text: `Zone ${z}` + (z > D.OW_ZONE_MAX ? ' †' : '') }),
    ...[0, 1, 2, 3, 4].map(i => el('td', {}, selField(['encounters', 'zones', z, i], enemyOpts))),
    el('td', { class: 'muted small-text', text: used[z].join(', ') || 'unused' })));

  const zoneOpts = Object.fromEntries([...Array(D.ZONE_COUNT).keys()].map(z => [z, `Zone ${z}`]));
  const owGrid = el('table', { class: 'ow-grid' }, ...[...Array(8).keys()].map(r => el('tr', {},
    ...[...Array(8).keys()].map(c => el('td', {},
      numField(['encounters', 'overworld', r, c], { max: D.OW_ZONE_MAX, width: '3.2em', onchange: () => render(root) }))))));

  const dungeons = el('table', { class: 'grid-table' }, ...Object.entries(D.DUNGEON_ZONES).map(([k, label]) =>
    el('tr', {}, el('td', { text: label }),
      el('td', {}, selField(['encounters', 'dungeons', k], zoneOpts, { numeric: true, onchange: () => render(root) })))));

  const fixed = el('table', { class: 'grid-table' }, ...Object.entries(D.FIXED_ENCOUNTERS).map(([k, label]) =>
    el('tr', {}, el('td', { text: label }), el('td', {}, selField(['fixed_encounters', k], enemyOpts)))));

  container.replaceChildren(
    el('p', { class: 'hint', text: 'The game has 20 monster zones of 5 enemies each (repeat an enemy to make it more common). Every overworld area and dungeon floor uses one of these zones, so places using the same zone share its enemies. † The overworld can only use zones 0-15. The Silver Harp summons one of the 5 enemies of zone 1 or the first 3 of zone 2. Towns, shrines, Tantegel\'s basement and Erdrick\'s Cave have no random encounters.' }),
    el('div', { class: 'buttons' }, revertButton('Revert all encounters', [['encounters'], ['fixed_encounters']], () => render(root)),
      randomButton('Random zones', "Random enemies in every zone, as the randomizer's Randomize Zones flag picks them: "
        + "zone 0 from Slime to Scorpion, zones 1-2 from Slime to Wolf, Charlock's zones 16-18 from its strong enemies, the rest from any enemy. "
        + 'The dungeons go back to their original zones (the randomizer never changes them).',
        'Replace the enemies in every zone with random ones?',
        () => { R.randomZones(state.plando, { defaults: state.defaults }); changed('encounters'); render(root); }),
      randomButton('Random overworld zones', 'Random zones (3-15) for every overworld area, as the randomizer always does, with zone 0 '
        + 'around Tantegel Castle, zone 1 to its left and right and zone 2 above and below it',
        'Replace the zone of every overworld area with a random one?',
        () => { R.randomZoneLayout(state.plando); changed('encounters'); render(root); })),
    el('h3', { text: 'Zones' }),
    el('div', { class: 'table-scroll' }, el('table', { class: 'grid-table' },
      el('tr', {}, el('th', { text: 'Zone' }), ...[1, 2, 3, 4, 5].map(i => el('th', { text: `Enemy ${i}` })), el('th', { text: 'Used by' })),
      ...zoneRows)),
    el('div', { class: 'two-col' },
      el('div', {},
        el('h3', { text: 'Overworld' }),
        el('p', { class: 'hint', text: 'The overworld is split into 8×8 areas of 15×15 tiles; this grid is the map from the top left. You can also paint zones on the World Map tab.' }),
        owGrid),
      el('div', {},
        el('h3', { text: 'Dungeons' }), dungeons,
        el('h3', { text: 'Fixed encounters' }),
        el('p', { class: 'hint', text: 'The enemies guarding specific tiles.' }),
        fixed)));
}
