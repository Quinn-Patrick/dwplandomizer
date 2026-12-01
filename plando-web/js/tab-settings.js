// Settings tab: plando name, seed and the non-random flags.

import * as D from './data.js';
import { state, changed, getFlag, setFlag, sanitizeFlags } from './model.js';
import { el, options } from './util.js';

let root;

function flagDefault(f) {
  const saved = state.plando.flags;
  state.plando.flags = state.defaults.flags;
  const v = getFlag(f);
  state.plando.flags = saved;
  return v;
}

function flagWidget(f) {
  const def = flagDefault(f);
  const cur = getFlag(f);
  const set = v => { setFlag(f, v); changed('flags'); render(root); };
  const revert = el('button', { type: 'button', class: 'revert' + (cur === def ? ' hidden' : ''), text: '↺',
    title: 'Revert to the default', onclick: () => set(def) });
  if (f.options) {
    const sel = el('select', {}, options(f.options, cur));
    sel.addEventListener('change', () => set(Number(sel.value)));
    return el('div', { class: 'flag' + (cur !== def ? ' modified' : '') },
      el('label', {}, f.name + ' ', sel), revert, f.desc ? el('div', { class: 'hint', text: f.desc }) : null);
  }
  const box = el('input', { type: 'checkbox', checked: cur === 1 });
  box.addEventListener('change', () => set(box.checked ? 1 : 0));
  return el('div', { class: 'flag' + (cur !== def ? ' modified' : '') },
    el('label', {}, box, ' ' + f.name), revert, el('div', { class: 'hint', text: f.desc || '' }));
}

export function render(container) {
  root = container;
  const p = state.plando;

  const name = el('input', { type: 'text', value: p.name, maxLength: 64, style: { width: '20em' } });
  name.addEventListener('input', () => { p.name = name.value; changed('name'); });
  const seed = el('input', { type: 'text', value: p.seed === undefined ? '' : String(p.seed),
    placeholder: 'automatic', style: { width: '14em' } });
  seed.addEventListener('input', () => {
    const v = seed.value.trim();
    seed.classList.toggle('invalid', v !== '' && !/^\d+$/.test(v));
    if (v === '') delete p.seed;
    else if (/^\d+$/.test(v)) p.seed = v.length > 15 ? v : Number(v);
    changed('seed');
  });
  const flags = el('input', { type: 'text', value: p.flags, style: { width: '26em' }, class: 'mono' });
  flags.addEventListener('change', () => { p.flags = sanitizeFlags(flags.value.trim()); changed('flags'); render(root); });

  container.replaceChildren(
    el('div', { class: 'form' },
      el('label', {}, 'Plando name ', name, el('span', { class: 'hint', text: ' Shown on the title screen (first 24 characters) and used in file names.' })),
      el('label', {}, 'Cosmetic seed ', seed, el('span', { class: 'hint', text: ' Only affects cosmetic choices (credits music, "Random" sprite). Leave empty for automatic.' })),
      el('label', {}, 'Flags ', flags, ' ',
        el('button', { type: 'button', class: 'small', text: 'Revert flags', onclick: () => {
          p.flags = state.defaults.flags; changed('flags'); render(root);
        } }),
        el('div', { class: 'hint', text: 'You can paste a flag string from the randomizer. Options that randomize anything are always off in a plando, so they are not listed here and are removed from pasted flags.' }))),
    ...D.FLAG_GROUPS.map(([title, defs]) => el('div', {},
      el('h3', { text: title }), el('div', { class: 'flags' }, ...defs.map(flagWidget)))));
}
