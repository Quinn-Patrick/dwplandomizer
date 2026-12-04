// Music tab: the music of each map and of battles, and the Fairy Flute's song.

import * as D from './data.js';
import { state, changed } from './model.js';
import { el } from './util.js';
import { selField, revertButton, randomButton } from './fields.js';
import * as R from './random.js';

let root;

const mapLabel = k => (k === 'overworld' ? 'Overworld' : D.MAP_LABELS[k]);

export function render(container) {
  root = container;
  const redo = fn => { fn(state.plando); changed('music'); render(root); };
  const trackTable = (head, rows) => el('table', { class: 'grid-table' },
    el('tr', {}, el('th', { text: head }), el('th', { text: 'Music' })),
    ...rows.map(([label, path]) => el('tr', {}, el('td', { text: label }), el('td', {}, selField(path, D.TRACKS)))));
  container.replaceChildren(
    el('p', { class: 'hint', text: "The music that plays on each map and in battles, and the Fairy Flute's song. "
      + 'The "Disable Music" flag still silences most of it.' }),
    el('div', { class: 'buttons' },
      revertButton('Revert all music', [['music']], () => render(root)),
      randomButton('Random music', "Random music for every map, for battles and for after the princess's and the Rainbow Bridge's jingles, as the randomizer's Randomize Music flag picks it",
        'Replace the music with random music?', () => redo(R.randomMusic)),
      randomButton('Random flute song', "One of the randomizer's flute songs, as its Random Flute Song flag picks it",
        null, () => redo(R.randomFluteSong))),
    el('div', { class: 'music' },
      el('div', {},
        el('h3', { text: 'Maps' }),
        trackTable('Map', Object.keys(D.VANILLA_MAP_MUSIC).map(k => [mapLabel(k), ['music', 'maps', k]]))),
      el('div', {},
        el('h3', { text: 'Music the game starts' }),
        el('p', { class: 'hint', text: 'Battles, and the music that comes back after a jingle. After a jingle the game plays this '
          + "music wherever the hero is (in the original game, the princess is rescued in the Swamp Cave)." }),
        trackTable('When', Object.entries(D.MUSIC_EVENTS).map(([k, [label]]) => [label, ['music', k]])),
        el('h3', { text: 'Fairy Flute' }),
        el('p', { class: 'hint', text: 'The song the Fairy Flute plays (the randomizer\'s flute songs).' }),
        el('div', { class: 'buttons' }, 'Song: ', selField(['music', 'flute'], D.FLUTE_SONGS)))));
}
