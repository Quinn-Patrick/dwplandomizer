// Input widgets bound to a path in the plando, each with "revert" buttons.

import { state, get, set, changed } from './model.js';
import { el, options, eq } from './util.js';

const fmt = v => (typeof v === 'object' ? JSON.stringify(v) : String(v));

/**
 * Adds revert buttons to a widget.
 * - "↺" goes back to the default (the randomizer's default where that
 *   differs from the original game).
 * - with opts.vanilla, "V" sets the original game's value.
 */
function withRevert(input, path, refresh, opts = {}) {
  const wrap = el('span', { class: 'field' + (opts.class ? ' ' + opts.class : '') }, input);
  const def = get(state.defaults, path);
  const van = get(state.vanilla, path);
  const revert = el('button', {
    class: 'revert', type: 'button', tabIndex: -1,
    title: `Revert to ${opts.vanilla ? "the randomizer's default" : 'the default'}: ${opts.label ? opts.label(def) : fmt(def)}`,
    text: '↺',
    onclick: () => { set(state.plando, path, JSON.parse(JSON.stringify(def))); refresh(); changed(path[0]); },
  });
  wrap.append(revert);
  let vbtn = null;
  if (opts.vanilla) {
    vbtn = el('button', {
      class: 'revert vanilla', type: 'button', tabIndex: -1,
      title: `Set to the original game's value: ${opts.label ? opts.label(van) : fmt(van)}`,
      text: 'V',
      onclick: () => { set(state.plando, path, JSON.parse(JSON.stringify(van))); refresh(); changed(path[0]); },
    });
    wrap.append(vbtn);
  }
  wrap.update = () => {
    const cur = get(state.plando, path);
    const isDef = eq(cur, def);
    revert.classList.toggle('hidden', isDef);
    wrap.classList.toggle('modified', !isDef);
    if (vbtn) vbtn.classList.toggle('hidden', eq(cur, van));
  };
  wrap.update();
  return wrap;
}

/** A number input */
export function numField(path, { min = 0, max = 255, width, vanilla, onchange } = {}) {
  const input = el('input', { type: 'number', min, max, step: 1 });
  if (width) input.style.width = width;
  let wrap;
  const refresh = () => { input.value = get(state.plando, path); input.classList.remove('invalid'); wrap.update(); onchange && onchange(); };
  input.addEventListener('input', () => {
    const v = Number(input.value);
    const ok = input.value !== '' && Number.isInteger(v) && v >= min && v <= max;
    input.classList.toggle('invalid', !ok);
    input.title = ok ? '' : `Must be a whole number from ${min} to ${max}`;
    if (!ok) return;
    set(state.plando, path, v);
    wrap.update();
    onchange && onchange();
    changed(path[0]);
  });
  input.addEventListener('blur', () => { if (input.classList.contains('invalid')) refresh(); });
  wrap = withRevert(input, path, refresh, { vanilla });
  input.value = get(state.plando, path);
  return wrap;
}

/** A drop down. map: value -> label. numeric: store numbers instead of strings */
export function selField(path, map, { numeric, onchange, cls } = {}) {
  const sel = el('select', {}, options(map, get(state.plando, path)));
  let wrap;
  const refresh = () => { sel.value = String(get(state.plando, path)); wrap.update(); onchange && onchange(); };
  sel.addEventListener('change', () => {
    set(state.plando, path, numeric ? Number(sel.value) : sel.value);
    wrap.update();
    onchange && onchange();
    changed(path[0]);
  });
  wrap = withRevert(sel, path, refresh, { label: v => map[v], class: cls });
  return wrap;
}

/**
 * A button that randomizes something the way the randomizer does (see
 * random.js), after asking. run() makes the change.
 */
export function randomButton(label, title, question, run) {
  return el('button', {
    type: 'button', class: 'small random', text: label, title,
    onclick: () => {
      if (question && !confirm(question)) return;
      run();
    },
  });
}

/** A checkbox for an option of a random button, kept in store[key] */
export function randomOption(store, key, label, title) {
  return el('label', { class: 'random-opt', title },
    el('input', { type: 'checkbox', checked: !!store[key], onchange: e => { store[key] = e.target.checked; } }), ' ' + label);
}

/** A button that reverts a whole section, with confirmation */
export function revertButton(label, paths, after, { vanilla } = {}) {
  return el('button', {
    type: 'button', class: 'small',
    text: label,
    onclick: () => {
      if (!confirm(`${label}?`)) return;
      for (const path of paths) {
        const src = vanilla ? state.vanilla : state.defaults;
        set(state.plando, path, JSON.parse(JSON.stringify(get(src, path))));
      }
      changed(paths[0][0]);
      after();
    },
  });
}
