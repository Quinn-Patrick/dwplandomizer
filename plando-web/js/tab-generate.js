// Generate tab: make a ROM from the editor or from an uploaded plando file.

import { state, toFile, validate, loadFile, save } from './model.js';
import { el, download, readFile } from './util.js';
import * as wasm from './wasm.js';

const ROM_SIZE = 81936;
let root;
const gen = {
  source: 'editor',      // or 'upload'
  upload: null,          // { name, text } of an uploaded plando file. Not shown to the player.
  busy: false,
  result: null,
};
let sprites = null;
const chosenSprite = () => localStorage.getItem('plando.sprite') || 'Loto';

function storedRom() {
  const b64 = localStorage.getItem('plando.rom');
  if (!b64) return null;
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return { name: localStorage.getItem('plando.romName') || 'ROM', bytes };
}

// Like the randomizer, only the first ROM_SIZE bytes are used: some dumps carry extra bytes at the end
// (e.g. a 128-byte title trailer), which are ignored.
function checkRom(bytes) {
  if (bytes.length < ROM_SIZE) return `This file is ${bytes.length} bytes; the Dragon Warrior (USA) ROM is ${ROM_SIZE} bytes. Use the original, unmodified ROM.`;
  if (bytes[0] !== 0x4e || bytes[1] !== 0x45 || bytes[2] !== 0x53 || bytes[3] !== 0x1a) return 'This is not an NES ROM (no iNES header).';
  return null;
}

async function onRom(file) {
  let bytes = new Uint8Array(await readFile(file));
  const problem = checkRom(bytes);
  if (problem) { alert(problem); return; }
  bytes = bytes.subarray(0, ROM_SIZE);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  localStorage.setItem('plando.rom', btoa(bin));
  localStorage.setItem('plando.romName', file.name);
  render(root);
}

async function onPlando(file) {
  const text = await readFile(file, true);
  try {
    const obj = JSON.parse(text);
    if (typeof obj !== 'object' || Array.isArray(obj)) throw new Error('not an object');
  } catch (e) {
    alert('That file is not a valid plando file (it is not JSON).');
    return;
  }
  gen.upload = { name: file.name, text };
  gen.source = 'upload';
  gen.result = null;
  render(root);
}

function revealUpload() {
  if (!confirm('This loads the uploaded plando file into the editor, which shows everything in it: the map, where every item is, enemy stats and so on.\n\n'
    + 'If you are going to play this plando and don\'t want spoilers, press Cancel.\n\n'
    + 'Your current editor contents will be replaced (a backup is kept until the next time you do this). Continue?')) return;
  try {
    localStorage.setItem('plando.editor.backup', localStorage.getItem('plando.editor') || '');
    loadFile(JSON.parse(gen.upload.text));
    save();
    gen.source = 'editor';
    document.dispatchEvent(new CustomEvent('show-tab', { detail: 'map' }));
  } catch (e) {
    alert('This file could not be loaded into the editor: ' + e.message);
  }
}

async function generateRom() {
  const rom = storedRom();
  if (!rom) return;
  let text;
  if (gen.source === 'editor') {
    const v = validate();
    if (v.errors.length) {
      gen.result = { ok: false, errors: ['The editor has problems that need fixing first:', ...v.errors.map(e => e[1])] };
      render(root);
      return;
    }
    text = JSON.stringify(toFile());
  } else {
    text = gen.upload.text;
  }
  // read the sprite before re-rendering, which rebuilds the drop down
  const sprite = chosenSprite();
  gen.busy = true;
  gen.result = null;
  render(root);
  try {
    gen.result = await wasm.generate(rom.bytes, text, sprite);
    if (gen.result.ok) download(gen.result.name, gen.result.data);
  } catch (e) {
    gen.result = { ok: false, errors: [e.message] };
  }
  gen.busy = false;
  render(root);
}

export function render(container) {
  root = container;
  const rom = storedRom();
  const romInput = el('input', { type: 'file', accept: '.nes', onchange: e => e.target.files[0] && onRom(e.target.files[0]) });
  const plandoInput = el('input', { type: 'file', accept: '.json,application/json', onchange: e => e.target.files[0] && onPlando(e.target.files[0]) });

  const radio = (value, label) => el('label', { class: 'radio' },
    el('input', { type: 'radio', name: 'source', value, checked: gen.source === value,
      disabled: value === 'upload' && !gen.upload, onchange: () => { gen.source = value; render(root); } }), label);

  const spriteSel = el('select', { id: 'sprite' });
  const preview = el('img', { class: 'sprite-preview', alt: '' });
  const setPreview = () => { preview.src = 'sprites/' + encodeURIComponent(spriteSel.value) + '.png'; };
  spriteSel.addEventListener('change', () => {
    // remember the choice right away so re-rendering the tab keeps it
    localStorage.setItem('plando.sprite', spriteSel.value);
    setPreview();
  });
  const fillSprites = names => {
    const cur = chosenSprite();
    spriteSel.replaceChildren(...names.map(n => el('option', { value: n, text: n, selected: n === cur })));
    setPreview();
  };
  if (sprites) fillSprites(sprites);
  else wasm.spriteNames().then(n => { sprites = n; fillSprites(n); }).catch(e => console.error(e));

  let result = null;
  if (gen.busy) result = el('div', { class: 'result', text: 'Generating…' });
  else if (gen.result && gen.result.ok)
    result = el('div', { class: 'result ok' },
      el('div', { text: `Created ${gen.result.name}` }),
      el('div', {}, 'Checksum: ', el('span', { class: 'mono', text: gen.result.checksum })),
      el('button', { type: 'button', class: 'small', text: 'Download again', onclick: () => download(gen.result.name, gen.result.data) }));
  else if (gen.result)
    result = el('div', { class: 'result bad' }, el('strong', { text: 'The ROM could not be created.' }),
      el('ul', {}, ...gen.result.errors.map(e => el('li', { text: e.replace(/^Plando error( \(line \d+\))?: /, '') }))));

  const canGo = rom && !gen.busy && (gen.source === 'editor' || gen.upload);

  container.replaceChildren(
    el('div', { class: 'steps' },
      el('section', {},
        el('h3', { text: '1. Original ROM' }),
        el('p', { class: 'hint', text: 'Dragon Warrior (USA), unmodified. It stays in your browser and is never uploaded anywhere.' }),
        rom ? el('div', { class: 'ok', text: `✔ ${rom.name}` }) : el('div', { class: 'bad', text: 'No ROM selected yet.' }),
        el('label', { class: 'file' }, rom ? 'Choose a different ROM: ' : 'Choose ROM: ', romInput)),
      el('section', {},
        el('h3', { text: '2. Plando' }),
        radio('editor', `The plando in the editor ("${state.plando.name}")`),
        radio('upload', gen.upload ? `Uploaded file: ${gen.upload.name}` : 'An uploaded plando file'),
        el('label', { class: 'file' }, 'Upload a plando file: ', plandoInput),
        gen.upload ? el('div', { class: 'sealed' },
          el('p', { text: '🔒 The uploaded file\'s contents are hidden so you can play it unspoiled.' }),
          el('button', { type: 'button', class: 'small danger', text: 'Edit this file (shows spoilers)…', onclick: revealUpload })) : null),
      el('section', {},
        el('h3', { text: '3. Hero sprite' }),
        el('div', {}, spriteSel, ' ', preview)),
      el('section', {},
        el('h3', { text: '4. Create the ROM' }),
        el('button', { type: 'button', class: 'big', text: 'Generate ROM', disabled: !canGo, onclick: generateRom }),
        !rom ? el('div', { class: 'hint', text: 'Choose the original ROM first.' }) : null,
        result)));
}
