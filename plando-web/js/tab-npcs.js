// NPCs tab: town maps with their NPCs. Click an NPC to edit what it says,
// move vendors between NPCs (Shuffle Vendors) or disguise the Dragonlord as it.

import { state, changed, npcs as resolveNpcs, npcFlags } from './model.js';
import { el, options } from './util.js';
import * as NL from './npclogic.js';
import { checkText } from './text.js';
import { TOWN_COLORS } from './tab-stairs.js';
import { randomButton } from './fields.js';
import * as R from './random.js';

const TILE = 12;
let root, selected = null;

const N = () => state.plando.npcs;
const TYPE_LETTERS = ['M', 'S', 'G', 'K', 'L', 'O', 'W', 'G'];

function kindOf(r) {
  if (r.removed) return 'removed';
  if (r.dragonlord) return 'dragonlord';
  if (NL.SELLERS.includes(r.key)) return 'vendor';
  if (NL.dialogEntries(r.ctrl).length) return 'talks';
  return 'special';
}
const KIND_COLORS = { removed: '#777', dragonlord: '#c0392b', vendor: '#b8860b', talks: '#2a5db0', special: '#7d3c98' };
const KIND_LABELS = { talks: 'talks (text can be edited)', vendor: 'vendor (can be moved)', special: 'special',
  dragonlord: 'the Dragonlord', removed: "not in the game" };

function edited(r) {
  return NL.dialogEntries(r.ctrl).some(e => e.n in N().dialog)
    || (r.key in N().vendors) || N().dragonlord === r.key;
}

/* ---- maps ---- */

function drawArea(canvas, area, all) {
  const ctx = canvas.getContext('2d');
  const a = NL.NPC_AREAS[area];
  for (let y = 0; y < a.h; y++) {
    for (let x = 0; x < a.w; x++) {
      const byte = parseInt(a.rows[y].substr((x >> 1) * 2, 2), 16);
      const t = x & 1 ? byte & 15 : byte >> 4;
      ctx.fillStyle = TOWN_COLORS[t] || '#8f7d5e';
      ctx.fillRect(x * TILE, y * TILE, TILE, TILE);
    }
  }
  for (const r of all) {
    if (r.area !== area || r.removed && r.id === NL.REMOVED_GUARD) continue;
    const cx = r.x * TILE + TILE / 2, cy = r.y * TILE + TILE / 2;
    ctx.beginPath();
    ctx.arc(cx, cy, TILE / 2 + 1, 0, Math.PI * 2);
    ctx.fillStyle = KIND_COLORS[kindOf(r)];
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = r.id === selected ? '#ffeb3b' : edited(r) ? '#fff' : 'rgba(0,0,0,0.5)';
    if (r.mobile) ctx.setLineDash([2, 2]);
    ctx.stroke();
    ctx.setLineDash([]);
    if (r.id === selected) {
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#ffeb3b';
      ctx.strokeRect(r.x * TILE - 3, r.y * TILE - 3, TILE + 6, TILE + 6);
    }
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 9px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(r.dragonlord ? 'D' : TYPE_LETTERS[r.type], cx, cy + 0.5);
  }
}

function npcAt(all, area, x, y) {
  return all.find(r => r.area === area && r.x === x && r.y === y && r.id !== NL.REMOVED_GUARD);
}

/* ---- the panel for one NPC ---- */

function setVendor(npcKey, role) {
  const assign = NL.vendorAssignment(N());
  const other = Object.keys(assign).find(k => assign[k] === role);
  const mine = assign[npcKey];
  assign[npcKey] = role;
  if (other && other !== npcKey) assign[other] = mine;   // swap
  N().vendors = {};
  for (const [k, v] of Object.entries(assign)) if (NL.VANILLA_SELLER[v] !== k) N().vendors[k] = v;
  changed('npcs');
}

function textField(r, entry, all) {
  const n = entry.n;
  const orig = NL.DIALOG[n];
  const isHint = n === NL.HINT_ENTRY && r.key === NL.VANILLA_DRAGONLORD && N().dragonlord;
  const ta = el('textarea', { rows: 3, spellcheck: false });
  ta.value = NL.entryText(N(), n);
  if (isHint && !(n in N().dialog)) {
    const dl = all.find(x => x.key === N().dragonlord);
    ta.value = NL.hintText(dl);
  }
  const info = el('span', { class: 'muted' });
  const rv = el('button', { type: 'button', class: 'revert', text: '↺', title: 'Back to the original text' });
  const update = () => {
    const { bytes, error } = checkText(ta.value);
    info.textContent = error ? error : `${bytes} bytes`;
    info.className = error || bytes > NL.MAX_ENTRY_BYTES ? 'bad-text' : 'muted';
    rv.classList.toggle('hidden', !(n in N().dialog));
    ta.classList.toggle('modified', n in N().dialog);
    updateMeter();
  };
  ta.addEventListener('input', () => {
    const base = isHint ? NL.hintText(all.find(x => x.key === N().dragonlord)) : orig;
    if (ta.value === base) delete N().dialog[n];
    else N().dialog[n] = ta.value;
    changed('npcs');
    update();
  });
  rv.addEventListener('click', () => { delete N().dialog[n]; changed('npcs'); render(root); });
  // others saying the same thing
  const others = all.filter(o => o.id !== r.id && !o.removed && o.area !== 11
    && NL.dialogEntries(o.ctrl).some(e => e.n === n));
  update();
  return el('div', { class: 'dialog-entry' },
    el('div', { class: 'dialog-label' }, el('b', { text: entry.label }), ' ', el('span', { class: 'muted', text: `(dialog ${n})` }), ' ', rv),
    ta, el('div', {}, info),
    isHint ? el('div', { class: 'hint', text: 'With the Dragonlord disguised, the original one gives this hint (written by the randomizer unless you change it).' }) : null,
    others.length ? el('div', { class: 'hint', text: `Also said by: ${others.map(NL.npcLabel).join('; ')}` }) : null);
}

function panel(all) {
  if (selected === null) {
    return el('div', { class: 'npc-panel' }, el('p', { class: 'hint', text: 'Click an NPC on a map.' }),
      legend());
  }
  const r = all[selected];
  const flags = npcFlags();
  const parts = [el('h3', { text: NL.npcLabel(r) }),
    el('p', {}, `${r.mobile ? 'Walks around' : 'Stands still'}. `, el('b', { text: r.removed ? 'Not in the game' : NL.describe(r.ctrl) }),
      ` · file name: `, el('code', { text: r.key }))];

  // vendors
  if (NL.SELLERS.includes(r.key)) {
    const assign = NL.vendorAssignment(N());
    const sel = el('select', {}, options(Object.fromEntries(NL.VENDOR_ROLES.map(v => [v.key, v.label])), assign[r.key]));
    sel.addEventListener('change', () => { setVendor(r.key, sel.value); render(root); });
    const van = NL.VENDOR_ROLES.find(v => NL.VANILLA_SELLER[v.key] === r.key);
    const rv = el('button', { type: 'button', class: 'revert' + (assign[r.key] === van.key ? ' hidden' : ''), text: '↺',
      title: `Back to ${van.label}`, onclick: () => { setVendor(r.key, van.key); render(root); } });
    parts.push(el('div', { class: 'npc-row' }, el('label', {}, 'Runs ', sel), rv,
      el('div', { class: 'hint', text: "Choosing a vendor that another NPC runs swaps the two (like Shuffle Vendors). Shops keep their items: edit them on the Shops tab under their original town's name. Shuffle Vendors never moves Rimuldar's key shop, but the plando can." })));
  }

  // the Dragonlord
  const why = NL.dragonlordProblem(r, flags);
  if (r.key === NL.VANILLA_DRAGONLORD) {
    parts.push(el('p', {}, N().dragonlord
      ? 'The Dragonlord is disguised elsewhere, so this NPC gives a hint about where.'
      : 'This is where the Dragonlord is in the original game.'));
  } else if (r.dragonlord) {
    parts.push(el('div', { class: 'npc-row dl' }, el('b', { text: 'This NPC is the Dragonlord in disguise.' }), ' ',
      el('button', { type: 'button', class: 'small', text: 'Put the Dragonlord back in Charlock',
        onclick: () => { N().dragonlord = null; changed('npcs'); render(root); } })));
  } else if (!r.removed) {
    parts.push(el('div', { class: 'npc-row' },
      el('button', { type: 'button', class: 'small', text: 'Make this NPC the Dragonlord', disabled: !!why,
        title: why || 'Like Disguised Dragonlord: talking to this NPC starts the final battle',
        onclick: () => { N().dragonlord = r.key; changed('npcs'); render(root); } }),
      why ? el('span', { class: 'muted', text: ` Can't be the Dragonlord: ${why}.` }) : null));
  }

  // dialog
  const entries = r.removed ? [] : NL.dialogEntries(r.ctrl);
  if (entries.length) {
    parts.push(el('h4', { text: 'Dialog' }), ...entries.map(e => textField(r, e, all)));
  } else if (!r.removed) {
    parts.push(el('p', { class: 'hint', text: "What this NPC says depends on the game, so it can't be edited here." }));
  }
  if (r.area === 1 && r.type === 6) parts.push(el('p', { class: 'hint', text: 'Gwaelin, once rescued, stands here.' }));
  return el('div', { class: 'npc-panel' }, ...parts, legend());
}

function legend() {
  return el('div', { class: 'npc-legend' },
    ...Object.entries(KIND_LABELS).map(([k, label]) => el('span', {},
      el('span', { class: 'pair-dot', style: { background: KIND_COLORS[k] } }), ' ' + label)),
    el('div', { class: 'hint', text: 'Letters: M villager, W woman, S soldier, G guard, K shopkeeper, O old man, L king, D Dragonlord. A dashed ring walks around; a white ring has changes.' }),
    el('div', { class: 'hint', text: TEXT_HELP }));
}

const TEXT_HELP = "Text: letters, digits and  [ ] * > : = . , - ? ! ; ) ( ` ' (` opens a quote, ' closes it). "
  + "A new line starts a new line. {name} is the hero's name, {wait} waits for a button; "
  + "{item}, {amount}, {enemy}, {spell} and {points} fill in what the game is talking about. "
  + 'The game wraps long lines itself.';

let meterEl;
function updateMeter() {
  if (!meterEl) return;
  const used = NL.textUsed(N());
  meterEl.querySelector('.bar').style.width = Math.min(100, used / NL.TEXT_SPACE * 100) + '%';
  meterEl.classList.toggle('over', used > NL.TEXT_SPACE);
  meterEl.querySelector('.label').textContent = `Dialog text: ${used} / ${NL.TEXT_SPACE} bytes`
    + (used > NL.TEXT_SPACE ? ' — too long!' : '');
}

export function render(container) {
  root = container;
  const all = resolveNpcs();
  const dl = all.find(r => r.dragonlord);
  const nChanged = Object.keys(N().vendors).length + Object.keys(N().dialog).length + (N().dragonlord ? 1 : 0);
  meterEl = el('div', { class: 'meter' }, el('div', { class: 'bar' }), el('div', { class: 'label' }));

  const maps = NL.NPC_AREAS.map((a, area) => {
    const canvas = el('canvas', { class: 'npc-canvas', width: a.w * TILE, height: a.h * TILE });
    drawArea(canvas, area, all);
    canvas.addEventListener('click', e => {
      const rect = canvas.getBoundingClientRect();
      const x = Math.floor((e.clientX - rect.left) / rect.width * a.w);
      const y = Math.floor((e.clientY - rect.top) / rect.height * a.h);
      const r = npcAt(all, area, x, y);
      selected = r ? r.id : null;
      render(root);
    });
    canvas.addEventListener('mousemove', e => {
      const rect = canvas.getBoundingClientRect();
      const r = npcAt(all, area, Math.floor((e.clientX - rect.left) / rect.width * a.w),
        Math.floor((e.clientY - rect.top) / rect.height * a.h));
      canvas.title = r ? `${NL.npcLabel(r)}: ${r.removed ? 'not in the game' : NL.describe(r.ctrl)}` : '';
      canvas.style.cursor = r ? 'pointer' : 'default';
    });
    return el('div', { class: 'npc-map' }, el('div', { class: 'npc-map-title', text: a.label }), canvas);
  });

  container.replaceChildren(
    el('div', { class: 'section-head' },
      el('p', { class: 'hint', text: 'Click an NPC to edit what it says, choose which vendor it runs (Shuffle Vendors) or disguise the Dragonlord as it (Disguised Dragonlord: talking to that NPC starts the final battle, and the original Dragonlord gives a hint). NPCs with more complex behavior (shops, inns, the king...) keep their text.' }),
      el('div', { class: 'buttons' },
        el('button', { type: 'button', class: 'small', text: 'Original game NPCs', title: 'Undo every NPC change on this tab',
          onclick: () => {
            if (!confirm('Put every vendor back, the Dragonlord back in Charlock and all dialog back to the original text?')) return;
            state.plando.npcs = { vendors: {}, dragonlord: null, dialog: {} };
            changed('npcs');
            render(root);
          } }),
        el('button', { type: 'button', class: 'small', text: 'Original dialog', title: 'Put all the dialog back to the original text (vendors and the Dragonlord stay)',
          disabled: !Object.keys(N().dialog).length,
          onclick: () => {
            if (!confirm(`Put all the dialog back to the original text (${Object.keys(N().dialog).length} changed entr${Object.keys(N().dialog).length === 1 ? 'y' : 'ies'})?`)) return;
            state.plando.npcs.dialog = {};
            changed('npcs');
            render(root);
          } }),
        randomButton('Random vendors', "Shuffle which NPC runs each vendor, as the randomizer's Shuffle Vendors flag does",
          'Shuffle every vendor to a random NPC?',
          () => { R.randomVendors(state.plando); changed('npcs'); render(root); }),
        randomButton('Random Dragonlord', "Disguise the Dragonlord as a random NPC, as the randomizer's Disguised Dragonlord flag does "
          + '(any NPC it can choose, including the real Dragonlord in Charlock)',
          'Disguise the Dragonlord as a random NPC?',
          () => {
            const r = R.randomDragonlord(state.plando, npcFlags());
            selected = r.id;
            changed('npcs');
            render(root);
          }),
        el('span', { class: 'muted', text: nChanged ? ` ${nChanged} change${nChanged > 1 ? 's' : ''}` : '' }))),
    el('p', {}, el('b', { text: 'The Dragonlord: ' }),
      dl && dl.key !== NL.VANILLA_DRAGONLORD ? `disguised as ${NL.npcLabel(dl)}` : 'in Charlock (as in the original game)'),
    meterEl,
    el('div', { class: 'npc-layout' },
      el('div', { class: 'npc-maps' }, ...maps),
      panel(all)));
  updateMeter();
}
