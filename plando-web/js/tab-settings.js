// Settings tab: plando name, seed and the flags. "Maybe" and "one of the
// above" flags are rolled here (the Roll button), so the file says exactly
// what the game is.

import * as D from './data.js';
import { state, changed, getFlag, setFlag, sanitizeFlags, pendingFlags, flagValueNeeded, FLAG_VALUE_RANGES } from './model.js';
import { el, options } from './util.js';
import * as R from './random.js';

let root;
let lastRoll = null;   // what the last Roll changed

/** Sets a flag; a number it needs is rolled right away */
function setAndRoll(f, v) {
  setFlag(f, v);
  const k = flagValueNeeded(f);
  if (k && state.plando.flag_values[k] === undefined) state.plando.flag_values[k] = R.randomFlagValue(state.plando, k);
  changed('flags');
  render(root);
}

const VALUE_LABELS = {
  crit_chance: 'A 1 in', bonk_damage: 'Damage', max_keys: 'Keys', max_herbs: 'Herbs',
};

/** The number a flag needs (a random value the randomizer would pick), with a re-roll button */
function valueField(f) {
  const k = flagValueNeeded(f);
  if (!k) return null;
  const fv = state.plando.flag_values;
  const [lo, hi] = FLAG_VALUE_RANGES[k];
  let input;
  if (k === 'crit_chance') {
    input = el('select', {}, options({ 1: '1 (always)', 2: '2', 4: '4', 8: '8', 16: '16', 32: '32 (vanilla)' }, String(fv[k])));
    input.addEventListener('change', () => { fv[k] = Number(input.value); changed('flags'); });
  } else {
    input = el('input', { type: 'number', min: lo, max: hi, value: fv[k] === undefined ? '' : fv[k], style: { width: '4em' } });
    input.addEventListener('input', () => {
      const n = Number(input.value);
      const ok = input.value !== '' && Number.isInteger(n) && n >= lo && n <= hi;
      input.classList.toggle('invalid', !ok);
      if (ok) { fv[k] = n; changed('flags'); }
    });
  }
  return el('span', { class: 'flag-value' }, ` ${VALUE_LABELS[k]} `, input, k === 'crit_chance' ? ' chance' : '',
    el('button', { type: 'button', class: 'tiny', text: '🎲', title: "Roll a new number, as the randomizer would",
      onclick: () => { fv[k] = R.randomFlagValue(state.plando, k); changed('flags'); render(root); } }));
}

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
  const pending = R.flagPending(f, cur);
  const cls = 'flag' + (cur !== def ? ' modified' : '') + (pending ? ' pending' : '');
  const revert = el('button', { type: 'button', class: 'revert' + (cur === def ? ' hidden' : ''), text: '↺',
    title: 'Revert to the default', onclick: () => setAndRoll(f, def) });
  if (f.options) {
    const sel = el('select', {}, options(f.options, cur));
    sel.addEventListener('change', () => setAndRoll(f, Number(sel.value)));
    return el('div', { class: cls },
      el('label', {}, f.name + ' ', sel), valueField(f), revert, f.desc ? el('div', { class: 'hint', text: f.desc }) : null);
  }
  const box = el('input', { type: 'checkbox', checked: cur === 1 });
  box.indeterminate = pending;
  box.addEventListener('change', () => setAndRoll(f, box.checked ? 1 : 0));
  const canMaybe = !f.noMaybe && (f.bits || 2) === 2;
  const maybe = canMaybe ? el('button', { type: 'button', class: 'tiny maybe' + (pending ? ' on' : ''), text: '?',
    title: pending ? 'Maybe: "Roll" turns it on or off at random' : 'Make this a "maybe" flag: "Roll" turns it on or off at random, as the randomizer does',
    onclick: () => setAndRoll(f, pending ? 0 : 2) }) : null;
  return el('div', { class: cls },
    el('label', {}, box, ' ' + f.name), maybe, valueField(f), revert, el('div', { class: 'hint', text: f.desc || '' }));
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
        el('div', { class: 'hint', text: 'You can paste a flag string from the randomizer. Flags that randomize something the plando decides (the map, chests, enemies...) are not listed here and are removed from pasted flags: use the Random buttons on the other tabs instead.' }))),
    rollSection(),
    ...D.FLAG_GROUPS.map(([title, defs]) => el('div', {},
      el('h3', { text: title }), el('div', { class: 'flags' }, ...defs.map(flagWidget)))));
}

/** The Roll button for "maybe" and "one of the above" flags */
function rollSection() {
  const pending = pendingFlags();
  return el('div', { class: 'roll' },
    el('h3', { text: 'Maybe flags' }),
    el('p', { class: 'hint', text: 'Like in the randomizer, a flag can be "maybe" (the ? button) and a menu can be "One of the above". '
      + 'Roll decides them at random, the way the randomizer does when it makes a seed, and puts the result in the plando, '
      + 'so everyone who uses the file gets the same game. Flags with a random number (Crit Chance "Random", Bonk Damage '
      + '"Random", Random Key Carry and Random Herb Carry) get their number when you choose them; 🎲 rolls a new one.' }),
    el('div', { class: 'buttons' },
      el('button', { type: 'button', class: 'small random', text: pending.length ? `Roll (${pending.length})` : 'Roll',
        disabled: !pending.length,
        title: pending.length ? 'Decide: ' + pending.map(f => f.name).join(', ') : 'No flag is "maybe" or "one of the above"',
        onclick: () => { lastRoll = R.rollFlags(state.plando); changed('flags'); render(root); } }),
      el('span', { class: 'muted', text: pending.length ? ` To decide: ${pending.map(f => f.name).join(', ')}` : '' })),
    lastRoll ? el('div', { class: 'hint', text: lastRoll.length ? 'Rolled: ' + lastRoll.join('; ') + '.' : 'Nothing to roll.' }) : null);
}
