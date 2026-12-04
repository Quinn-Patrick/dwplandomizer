// Entry point: loads the default data and wires up the tabs.

import * as model from './model.js';
import { el, download, readFile, safeName } from './util.js';
import * as wasm from './wasm.js';
import * as mapTab from './tab-map.js';
import * as treasureTab from './tab-treasure.js';
import * as stairsTab from './tab-stairs.js';
import * as npcsTab from './tab-npcs.js';
import * as heroTab from './tab-hero.js';
import * as shopsTab from './tab-shops.js';
import * as enemiesTab from './tab-enemies.js';
import * as encountersTab from './tab-encounters.js';
import * as musicTab from './tab-music.js';
import * as settingsTab from './tab-settings.js';
import * as generateTab from './tab-generate.js';

const TABS = [
  ['map', 'World Map', mapTab, 'map'],
  ['treasure', 'Treasure', treasureTab, 'treasure'],
  ['stairs', 'Stairs & Entrances', stairsTab, 'stairs'],
  ['npcs', 'NPCs', npcsTab, 'npcs'],
  ['hero', 'Hero', heroTab, 'hero'],
  ['shops', 'Shops', shopsTab, 'shops'],
  ['enemies', 'Enemies', enemiesTab, 'enemies'],
  ['encounters', 'Encounters', encountersTab, null],
  ['music', 'Music', musicTab, null],
  ['settings', 'Settings & Flags', settingsTab, 'settings'],
  ['generate', 'Generate ROM', generateTab, null],
];

let current = null;
const panes = {}, tabButtons = {};
let problemsEl, problemsList;

function showTab(key) {
  current = key;
  for (const [k, , mod] of TABS) {
    const active = k === key;
    tabButtons[k].classList.toggle('active', active);
    panes[k].classList.toggle('hidden', !active);
    if (active) mod.render(panes[k]);
  }
  localStorage.setItem('plando.tab', key);
}

function updateProblems() {
  const { errors, warnings } = model.validate();
  problemsEl.className = 'problems ' + (errors.length ? 'bad' : warnings.length ? 'warn' : 'ok');
  problemsEl.textContent = errors.length || warnings.length
    ? `${errors.length} error${errors.length === 1 ? '' : 's'}, ${warnings.length} warning${warnings.length === 1 ? '' : 's'}`
    : '✔ No problems';
  const tabName = k => (TABS.find(t => t[3] === k) || [, k])[1];
  problemsList.replaceChildren(...[...errors.map(e => ['error', e]), ...warnings.map(w => ['warning', w])]
    .map(([kind, [tab, msg]]) => el('li', { class: kind },
      el('a', { href: '#', text: tabName(tab), onclick: ev => { ev.preventDefault(); showTab(tab); } }), ': ' + msg)));
  if (!errors.length && !warnings.length) problemsList.classList.add('hidden');
}

async function openFile(file) {
  const text = await readFile(file, true);
  let obj;
  try { obj = JSON.parse(text); } catch (e) { alert('That file is not a valid plando file (it is not JSON).'); return; }
  if (!confirm('Open this plando file in the editor? Its contents will be shown and will replace what you are editing now.')) return;
  try {
    model.loadFile(obj);
  } catch (e) {
    alert('This file could not be loaded: ' + e.message);
    return;
  }
  showTab(current === 'generate' ? 'map' : current);
}

async function start() {
  const res = await fetch('original_game.json');
  model.init(await res.json());

  const header = el('header', {},
    el('h1', {}, 'Dragon Warrior ', el('span', { text: 'Plandomizer' })),
    el('div', { class: 'header-buttons' },
      el('button', { type: 'button', text: 'New', title: 'Start over from the defaults', onclick: () => {
        if (confirm('Start a new plando from the defaults? Your current work will be lost unless you download it first.')) {
          model.reset(); showTab(current);
        }
      } }),
      el('label', { class: 'button', title: 'Open a plando file in the editor (shows its contents)' }, 'Open…',
        el('input', { type: 'file', accept: '.json,application/json', class: 'hidden',
          onchange: e => { if (e.target.files[0]) openFile(e.target.files[0]); e.target.value = ''; } })),
      el('button', { type: 'button', text: 'Download plando file', onclick: () => {
        const v = model.validate();
        if (v.errors.length && !confirm(`The plando has ${v.errors.length} problem(s) that will stop a ROM being made from it. Download anyway?`)) return;
        download(safeName(model.state.plando.name) + '.plando.json', JSON.stringify(model.toFile(), null, 1), 'application/json');
      } })));

  problemsEl = el('button', { type: 'button', class: 'problems', onclick: () => problemsList.classList.toggle('hidden') });
  problemsList = el('ul', { class: 'problem-list hidden' });

  const nav = el('nav', {}, ...TABS.map(([k, label]) =>
    (tabButtons[k] = el('button', { type: 'button', text: label, onclick: () => showTab(k) }))), problemsEl);
  const main = el('main', {}, ...TABS.map(([k]) => (panes[k] = el('div', { class: 'pane hidden' }))));
  const footer = el('footer', {}, 'Based on ', el('a', { href: 'https://github.com/juef17/dwrandomizer', text: 'DWRandomizer (juef edition)' }),
    ' by mcgrew and juef. ', el('span', { id: 'version' }));
  document.body.replaceChildren(header, nav, problemsList, main, footer);

  model.onChange(() => updateProblems());
  updateProblems();
  document.addEventListener('show-tab', e => showTab(e.detail));
  showTab(localStorage.getItem('plando.tab') || 'map');

  wasm.version().then(v => { document.getElementById('version').textContent = 'Version ' + v; })
    .catch(e => { document.getElementById('version').textContent = '(The ROM generator could not be loaded: ' + e.message + ')'; });
}

start().catch(e => {
  document.body.textContent = 'The plandomizer could not start: ' + e.message;
  console.error(e);
});
