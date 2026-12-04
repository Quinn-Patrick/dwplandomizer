// Shops tab: weapon shop contents and equipment prices.

import * as D from './data.js';
import { state, changed } from './model.js';
import { el, options, eq, clone } from './util.js';
import { numField, revertButton, randomButton } from './fields.js';
import * as R from './random.js';

let root;

function shopEditor(key) {
  const list = state.plando.shops.weapon_shops[key];
  const def = state.defaults.shops.weapon_shops[key];
  const redraw = () => { changed('shops'); render(root); };
  const rows = list.map((item, i) => el('li', {},
    el('span', { text: D.EQUIPMENT[item] }),
    el('span', { class: 'row-buttons' },
      el('button', { type: 'button', class: 'tiny', text: '▲', title: 'Move up', disabled: i === 0,
        onclick: () => { [list[i - 1], list[i]] = [list[i], list[i - 1]]; redraw(); } }),
      el('button', { type: 'button', class: 'tiny', text: '▼', title: 'Move down', disabled: i === list.length - 1,
        onclick: () => { [list[i + 1], list[i]] = [list[i], list[i + 1]]; redraw(); } }),
      el('button', { type: 'button', class: 'tiny', text: '✕', title: 'Remove',
        onclick: () => { list.splice(i, 1); redraw(); } }))));
  const available = D.SELLABLE.filter(k => !list.includes(k));
  const add = el('select', {}, el('option', { value: '', text: '+ Add item…' }),
    options(Object.fromEntries(available.map(k => [k, D.EQUIPMENT[k]]))));
  add.disabled = list.length >= D.SHOP_MAX_ITEMS;
  add.addEventListener('change', () => { if (add.value) { list.push(add.value); redraw(); } });
  const modified = !eq(list, def);
  return el('div', { class: 'shop' + (modified ? ' modified' : '') },
    el('h4', {}, D.SHOPS[key], ' ',
      el('button', { type: 'button', class: 'revert' + (modified ? '' : ' hidden'), text: '↺', title: 'Revert this shop',
        onclick: () => { state.plando.shops.weapon_shops[key] = clone(def); redraw(); } })),
    el('ol', {}, ...rows), add);
}

export function render(container) {
  root = container;
  const total = Object.values(state.plando.shops.weapon_shops).reduce((n, l) => n + l.length, 0);
  container.replaceChildren(
    el('p', { class: 'hint', text: `Each shop sells 1 to ${D.SHOP_MAX_ITEMS} different items, listed in the order shown. The game has room for ${D.SHOP_TOTAL_ITEMS} items across all the shops.` }),
    el('div', { class: total > D.SHOP_TOTAL_ITEMS ? 'count bad' : 'count', text: `${total} / ${D.SHOP_TOTAL_ITEMS} shop items used` }),
    el('div', { class: 'buttons' }, revertButton('Revert all shops', [['shops', 'weapon_shops']], () => render(root)),
      randomButton('Random shops', "Random items in every shop, as the randomizer's Randomize Weapon Shops flag picks them: 5 different items in each shop and 6 in one of them",
        'Replace the items in every shop with random ones?', () => { R.randomShops(state.plando); changed('shops'); render(root); })),
    el('div', { class: 'shops' }, ...Object.keys(D.SHOPS).map(shopEditor)),
    el('h3', { text: 'Prices' }),
    el('div', { class: 'buttons' }, revertButton('Revert all prices', [['shops', 'prices']], () => render(root)),
      randomButton('Random prices', "Random prices for all equipment, as the randomizer's Random Weapon Prices flag makes them",
        'Replace every price with a random one?', () => { R.randomPrices(state.plando); changed('shops'); render(root); }),
      randomButton('Summer Sale', "35-65% off each of the prices below (each one different), as the randomizer's Summer Sale flag does. "
        + 'Use it after Random prices to have both, as in the randomizer.',
        'Take 35-65% off every price?', () => { R.summerSale(state.plando); changed('shops'); render(root); })),
    el('table', { class: 'grid-table' },
      el('tr', {}, el('th', { text: 'Equipment' }), el('th', { text: 'Price (G)' })),
      ...Object.entries(D.EQUIPMENT).map(([k, label]) => el('tr', {},
        el('td', { text: label + (D.SELLABLE.includes(k) ? '' : ' (not sold in shops)') }),
        el('td', {}, numField(['shops', 'prices', k], { max: 65535, width: '6em' }))))),
    innsAndKeys());
}

/** A Random button for the inn or key prices: shuffled, or each 1 to 255 */
function priceButton(what, mode, run) {
  const shuffled = mode === 'shuffle';
  return randomButton(`${shuffled ? 'Shuffle' : 'Random'} ${what} prices`,
    shuffled ? `Move the original game's ${what} prices around, as the randomizer's Shuffle ${what === 'inn' ? 'Inn' : 'Key'} Prices flag does`
      : `Random ${what} prices from 1 to 255, as the randomizer's Shuffle ${what === 'inn' ? 'Inn' : 'Key'} Prices flag does with "Random"`,
    `Replace the ${what} prices?`, () => { run(state.plando, mode); changed('shops'); render(root); });
}

function innsAndKeys() {
  const table = (head, names, key) => el('table', { class: 'grid-table' },
    el('tr', {}, el('th', { text: head }), el('th', { text: 'Price (G)' })),
    ...Object.entries(names).map(([k, label]) => el('tr', {},
      el('td', { text: label }), el('td', {}, numField(['shops', key, k], { min: 1, max: 255, width: '5em' })))));
  return el('div', { class: 'inns-keys' },
    el('div', {},
      el('h3', { text: 'Inns' }),
      el('p', { class: 'hint', text: 'The price of a night at each inn (1 to 255).' }),
      el('div', { class: 'buttons' }, revertButton('Revert inn prices', [['shops', 'inns']], () => render(root)),
        priceButton('inn', 'shuffle', R.randomInnPrices), priceButton('inn', 'random', R.randomInnPrices)),
      table('Inn', D.INNS, 'inns')),
    el('div', {},
      el('h3', { text: 'Magic Keys' }),
      el('p', { class: 'hint', text: "The price of a key at each key shop (1 to 255). It belongs to the shop, so with Shuffle Vendors it goes where the shop goes. Keys sell for half of Rimuldar's price." }),
      el('div', { class: 'buttons' }, revertButton('Revert key prices', [['shops', 'keys']], () => render(root)),
        priceButton('key', 'shuffle', R.randomKeyPrices), priceButton('key', 'random', R.randomKeyPrices)),
      table('Key shop', D.KEY_SHOPS, 'keys')));
}
