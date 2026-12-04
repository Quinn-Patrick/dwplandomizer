// The world map tab: a tile painter plus town/cave placement.

import * as D from './data.js';
import { state, changed, tileAt, setTile, locationAt, stampCharlock, defaultReturnPoint, onChange } from './model.js';
import { el, options, clone, eq } from './util.js';
import { tileImage, tileSwatch } from './tiles.js';
import { encodedMapSize } from './mapencode.js';
import { selField, revertButton } from './fields.js';
import { randomMap } from './wasm.js';
import { mapOptions } from './random.js';

const enemyOpts = Object.fromEntries(D.ZONE_ENEMY_KEYS.map(k => [k, D.ENEMIES[k]]));
const zoneHue = z => (z * 47) % 360;

const view = {
  zoom: 6,
  tool: 'paint',        // paint, rect, fill, pick, place, zone
  tile: 'G',
  brush: 1,
  placing: null,        // {type: 'loc'|'point', key}
  zone: 0,
  showZones: false,
  showLabels: true,
  showGrid: false,
  undo: [], redo: [],
};

let canvas, ctx, root, statusEl, meterEl, sidePanel, toolButtons = {}, paletteButtons = {};
let dragging = false, rectStart = null, hover = null, lastPaint = null;

const W = () => state.plando.world;

/* ---------- undo ---------- */

function snapshot() {
  return { tiles: W().tiles.slice(), world: clone({ ...W(), tiles: undefined }),
    under: clone(state.under), ow: clone(state.plando.encounters.overworld) };
}
function restore(s) {
  Object.assign(W(), clone(s.world));
  W().tiles = s.tiles.slice();
  state.under = clone(s.under);
  state.plando.encounters.overworld = clone(s.ow);
}
function pushUndo() {
  view.undo.push(snapshot());
  if (view.undo.length > 100) view.undo.shift();
  view.redo = [];
}
function undo() {
  if (!view.undo.length) return;
  view.redo.push(snapshot());
  restore(view.undo.pop());
  afterEdit(true);
}
function redo() {
  if (!view.redo.length) return;
  view.undo.push(snapshot());
  restore(view.redo.pop());
  afterEdit(true);
}

/* ---------- drawing ---------- */

function drawTile(x, y) {
  const z = view.zoom;
  ctx.drawImage(tileImage(tileAt(x, y)), x * z, y * z, z, z);
}

function draw() {
  if (!canvas) return;
  const z = view.zoom;
  if (canvas.width !== 120 * z) { canvas.width = canvas.height = 120 * z; }
  ctx.imageSmoothingEnabled = false;
  for (let y = 0; y < 120; y++) for (let x = 0; x < 120; x++) drawTile(x, y);
  drawOverlays();
}

function drawOverlays() {
  const z = view.zoom;
  ctx.save();
  if (view.showGrid && z >= 6) {
    ctx.strokeStyle = 'rgba(0,0,0,0.15)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 0; i <= 120; i++) {
      ctx.moveTo(i * z + 0.5, 0); ctx.lineTo(i * z + 0.5, 120 * z);
      ctx.moveTo(0, i * z + 0.5); ctx.lineTo(120 * z, i * z + 0.5);
    }
    ctx.stroke();
  }
  if (view.showZones || view.tool === 'zone') {
    const ow = state.plando.encounters.overworld;
    ctx.strokeStyle = 'rgba(255,255,255,0.8)';
    ctx.lineWidth = 2;
    ctx.font = `bold ${Math.max(12, z * 3)}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
      const x = c * 15 * z, y = r * 15 * z, s = 15 * z;
      ctx.fillStyle = `hsla(${zoneHue(ow[r][c])}, 80%, 50%, ${ow[r][c] === view.zone && view.tool === 'zone' ? 0.45 : 0.28})`;
      ctx.fillRect(x, y, s, s);
      ctx.strokeRect(x, y, s, s);
      ctx.fillStyle = 'rgba(0,0,0,0.6)';
      ctx.fillText(ow[r][c], x + s / 2 + 1, y + s / 2 + 1);
      ctx.fillStyle = '#fff';
      ctx.fillText(ow[r][c], x + s / 2, y + s / 2);
    }
  }
  // locations
  ctx.font = `bold ${Math.max(10, z * 1.6)}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  for (const l of D.LOCATIONS) {
    const v = W().locations[l.key];
    if (typeof v !== 'object') continue;
    ctx.strokeStyle = l.kind === 'cave' ? '#ffde00' : l.kind === 'charlock' ? '#ff3030' : '#ffffff';
    ctx.lineWidth = 2;
    ctx.strokeRect(v.x * z - 1, v.y * z - 1, z + 2, z + 2);
    if (view.showLabels) {
      const below = v.y < 3;
      ctx.textBaseline = below ? 'top' : 'bottom';
      const tx = Math.max(40, Math.min(120 * z - 40, v.x * z + z / 2)), ty = below ? (v.y + 1) * z + 2 : v.y * z - 2;
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(0,0,0,0.85)';
      ctx.strokeText(l.label, tx, ty);
      ctx.fillStyle = '#fff';
      ctx.fillText(l.label, tx, ty);
    }
  }
  // special points
  ctx.textBaseline = 'middle';
  ctx.font = `bold ${Math.max(9, z)}px monospace`;
  for (const pt of D.POINTS) {
    const v = W()[pt.key];
    ctx.fillStyle = 'rgba(255,0,200,0.55)';
    ctx.fillRect(v.x * z, v.y * z, z, z);
    ctx.fillStyle = '#fff';
    ctx.fillText(pt.mark, v.x * z + z / 2, v.y * z + z / 2);
  }
  // rectangle preview
  if (rectStart && hover) {
    const [x0, y0, x1, y1] = rectBounds(rectStart, hover);
    ctx.strokeStyle = '#ff0';
    ctx.lineWidth = 2;
    ctx.strokeRect(x0 * z, y0 * z, (x1 - x0 + 1) * z, (y1 - y0 + 1) * z);
  }
  // brush preview
  if (hover && (view.tool === 'paint')) {
    const r = Math.floor(view.brush / 2);
    ctx.strokeStyle = 'rgba(255,255,0,0.9)';
    ctx.lineWidth = 1;
    ctx.strokeRect((hover.x - r) * z + 0.5, (hover.y - r) * z + 0.5, view.brush * z, view.brush * z);
  }
  ctx.restore();
}

let drawQueued = false;
function queueDraw() {
  if (drawQueued) return;
  drawQueued = true;
  requestAnimationFrame(() => { drawQueued = false; draw(); updateMeter(); });
}

/* ---------- editing ---------- */

const isLocTile = (x, y) => !!locationAt(x, y);

function paintAt(x, y, ch) {
  if (x < 0 || y < 0 || x > 119 || y > 119) return;
  if (isLocTile(x, y)) return; // towns, caves etc. are moved with the place tool
  if (tileAt(x, y) !== ch) setTile(x, y, ch);
}

function brushAt(cx, cy) {
  const r = Math.floor(view.brush / 2);
  for (let y = cy - r; y < cy - r + view.brush; y++)
    for (let x = cx - r; x < cx - r + view.brush; x++) paintAt(x, y, view.tile);
}

function line(a, b, fn) {
  // Bresenham so fast drags don't leave gaps
  let { x: x0, y: y0 } = a;
  const dx = Math.abs(b.x - x0), dy = -Math.abs(b.y - y0);
  const sx = x0 < b.x ? 1 : -1, sy = y0 < b.y ? 1 : -1;
  let err = dx + dy;
  for (;;) {
    fn(x0, y0);
    if (x0 === b.x && y0 === b.y) break;
    const e2 = 2 * err;
    if (e2 >= dy) { err += dy; x0 += sx; }
    if (e2 <= dx) { err += dx; y0 += sy; }
  }
}

function rectBounds(a, b) {
  return [Math.min(a.x, b.x), Math.min(a.y, b.y), Math.max(a.x, b.x), Math.max(a.y, b.y)];
}

function floodFill(sx, sy, ch) {
  const target = tileAt(sx, sy);
  if (target === ch || D.LANDMARK_CHARS.includes(target)) return;
  const stack = [[sx, sy]];
  const seen = new Uint8Array(120 * 120);
  while (stack.length) {
    const [x, y] = stack.pop();
    if (x < 0 || y < 0 || x > 119 || y > 119 || seen[y * 120 + x]) continue;
    seen[y * 120 + x] = 1;
    if (tileAt(x, y) !== target || isLocTile(x, y)) continue;
    setTile(x, y, ch);
    stack.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
  }
}

/** The tile under a location, for when it moves away */
function underTile(key, x, y) {
  if (state.under[key]) return state.under[key];
  for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
    const nx = x + dx, ny = y + dy;
    if (nx < 0 || ny < 0 || nx > 119 || ny > 119) continue;
    const t = tileAt(nx, ny);
    if (D.isWalkable(t) && t !== '=') return t;
  }
  return 'G';
}

/** Moves a location to an overworld tile. Returns an error message or null. */
export function moveLocation(key, x, y) {
  const locs = W().locations;
  const loc = D.LOCATIONS.find(l => l.key === key);
  const other = locationAt(x, y);
  if (other && other.key !== key) return `${other.label} is already there.`;
  const old = locs[key];
  let ch = loc.tile;
  if (typeof old === 'object') {
    if (old.x === x && old.y === y) return null;
    ch = tileAt(old.x, old.y);
    if (!D.LANDMARK_CHARS.includes(ch)) ch = loc.tile;
    setTile(old.x, old.y, underTile(key, old.x, old.y));
  }
  const under = tileAt(x, y);
  state.under[key] = D.LANDMARK_CHARS.includes(under) ? underTile(key, x, y) : under;
  setTile(x, y, ch);
  const v = { x, y };
  if (loc.kind === 'town') v.border = D.borderForTile(state.under[key]);
  locs[key] = v;
  return null;
}

/** Puts a cave on one of the staircases inside Tantegel or Garinham */
function setInside(key, where) {
  const locs = W().locations;
  const old = locs[key];
  const current = D.LOCATIONS.find(l => locs[l.key] === where);
  if (current && current.key !== key) {
    // swap: the cave that was there takes this one's place
    if (typeof old === 'object') {
      locs[current.key] = { x: old.x, y: old.y };
      state.under[current.key] = state.under[key];
    } else {
      locs[current.key] = old;
    }
  } else if (typeof old === 'object') {
    setTile(old.x, old.y, underTile(key, old.x, old.y));
  }
  delete state.under[key];
  locs[key] = where;
}

function afterEdit(full) {
  if (full) renderSide();
  queueDraw();
  changed('world');
}

/* ---------- mouse ---------- */

function cellFromEvent(e) {
  const r = canvas.getBoundingClientRect();
  const x = Math.floor((e.clientX - r.left) / view.zoom);
  const y = Math.floor((e.clientY - r.top) / view.zoom);
  return { x: Math.max(0, Math.min(119, x)), y: Math.max(0, Math.min(119, y)) };
}

function onDown(e) {
  if (e.button !== 0) return;
  e.preventDefault();
  const c = cellFromEvent(e);
  switch (view.tool) {
    case 'paint':
      pushUndo();
      dragging = true;
      lastPaint = c;
      brushAt(c.x, c.y);
      queueDraw();
      break;
    case 'rect':
      pushUndo();
      rectStart = c;
      break;
    case 'fill':
      pushUndo();
      floodFill(c.x, c.y, view.tile);
      afterEdit();
      break;
    case 'pick': {
      const t = tileAt(c.x, c.y);
      if (D.PAINT_TILES.includes(t)) { selectTile(t); selectTool('paint'); }
      break;
    }
    case 'place': {
      if (!view.placing) return;
      pushUndo();
      let err = null;
      if (view.placing.type === 'loc') err = moveLocation(view.placing.key, c.x, c.y);
      else W()[view.placing.key] = { x: c.x, y: c.y };
      if (err) { view.undo.pop(); setStatus(err, true); return; }
      view.placing = null;
      selectTool('paint');
      afterEdit(true);
      break;
    }
    case 'zone': {
      pushUndo();
      dragging = true;
      setZone(c);
      break;
    }
  }
}

function setZone(c) {
  const ow = state.plando.encounters.overworld;
  const r = Math.floor(c.y / 15), col = Math.floor(c.x / 15);
  if (ow[r][col] !== view.zone) {
    ow[r][col] = view.zone;
    queueDraw();
    changed('encounters');
    renderSide();
  }
}

function onMove(e) {
  const c = cellFromEvent(e);
  const changedCell = !hover || hover.x !== c.x || hover.y !== c.y;
  hover = c;
  if (dragging && view.tool === 'paint' && changedCell) {
    line(lastPaint, c, (x, y) => brushAt(x, y));
    lastPaint = c;
  }
  if (dragging && view.tool === 'zone') setZone(c);
  if (changedCell) { queueDraw(); showHover(); }
}

function onUp() {
  if (rectStart && hover) {
    const [x0, y0, x1, y1] = rectBounds(rectStart, hover);
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) paintAt(x, y, view.tile);
    rectStart = null;
    afterEdit();
  } else if (dragging) {
    dragging = false;
    if (view.tool === 'paint') afterEdit();
  }
}

function showHover() {
  if (!hover) return;
  const { x, y } = hover;
  const t = D.TILES.find(t => t.ch === tileAt(x, y));
  const loc = locationAt(x, y);
  const r = Math.floor(y / 15), c = Math.floor(x / 15);
  const zone = state.plando.encounters.overworld[r][c];
  if (view.tool === 'zone') for (const card of sidePanel.querySelectorAll('.zone-card'))
    card.classList.toggle('hover', Number(card.dataset.zone) === zone);
  const pts = D.POINTS.filter(p => W()[p.key].x === x && W()[p.key].y === y).map(p => p.label);
  setStatus(`(${x}, ${y}) ${t ? t.name : '?'}${loc ? ' — ' + loc.label : ''}${pts.length ? ' — ' + pts.join(', ') : ''}  ·  monster zone ${zone}`);
}

function setStatus(text, error) {
  statusEl.textContent = text;
  statusEl.classList.toggle('error', !!error);
}

/* ---------- UI ---------- */

function selectTool(t) {
  const zoneChange = (t === 'zone') !== (view.tool === 'zone');
  view.tool = t;
  if (zoneChange && sidePanel) renderSide();
  if (t === 'zone') setPaintZone(view.zone);
  if (t !== 'place') view.placing = null;
  for (const [k, b] of Object.entries(toolButtons)) b.classList.toggle('active', k === t);
  canvas.style.cursor = t === 'pick' ? 'copy' : t === 'place' ? 'crosshair' : 'default';
  if (t === 'place' && view.placing) {
    const what = view.placing.type === 'loc'
      ? D.LOCATIONS.find(l => l.key === view.placing.key).label
      : D.POINTS.find(p => p.key === view.placing.key).label;
    setStatus(`Click the map to place: ${what}`);
  }
  root.querySelector('.zone-picker').classList.toggle('hidden', t !== 'zone');
  queueDraw();
}

function selectTile(ch) {
  view.tile = ch;
  for (const [k, b] of Object.entries(paletteButtons)) b.classList.toggle('active', k === ch);
}

function startPlacing(type, key) {
  view.placing = { type, key };
  selectTool('place');
}

function updateMeter() {
  const size = encodedMapSize(W().tiles);
  const pct = Math.min(100, size / D.MAP_ENCODED_LIMIT * 100);
  meterEl.querySelector('.bar').style.width = pct + '%';
  meterEl.classList.toggle('over', size > D.MAP_ENCODED_LIMIT);
  meterEl.querySelector('.label').textContent =
    `Map data: ${size} / ${D.MAP_ENCODED_LIMIT} bytes` + (size > D.MAP_ENCODED_LIMIT ? ' — too detailed!' : '');
}

/** The zone painted by the zone tool */
function setPaintZone(z) {
  view.zone = z;
  const cur = root && root.querySelector('.zone-current');
  if (cur) {
    cur.replaceChildren(el('span', { class: 'zone-swatch', style: `background: hsl(${zoneHue(z)}, 80%, 50%)` }),
      ` Painting zone ${z}.`);
  }
  if (sidePanel) for (const card of sidePanel.querySelectorAll('.zone-card'))
    card.classList.toggle('active', Number(card.dataset.zone) === z);
  queueDraw();
}

/** What uses each zone, besides the overworld */
function zoneUsers() {
  const used = [...Array(D.ZONE_COUNT)].map(() => []);
  for (const [k, z] of Object.entries(state.plando.encounters.dungeons)) used[z].push(D.DUNGEON_ZONES[k]);
  used[1].push('Silver Harp');
  used[2].push('Silver Harp (first 3)');
  return used;
}

function renderZones() {
  const ow = state.plando.encounters.overworld;
  const areas = Array(D.ZONE_COUNT).fill(0);
  ow.flat().forEach(z => { areas[z]++; });
  const users = zoneUsers();
  const cards = [...Array(D.OW_ZONE_MAX + 1).keys()].map(z => {
    const usage = [areas[z] ? `${areas[z]} area${areas[z] > 1 ? 's' : ''}` : 'no areas', ...users[z]].join(', ');
    const card = el('div', { class: 'zone-card' + (z === view.zone ? ' active' : ''), 'data-zone': z },
      el('div', { class: 'zone-head', title: 'Paint this zone', onclick: () => setPaintZone(z) },
        el('span', { class: 'zone-swatch', style: `background: hsl(${zoneHue(z)}, 80%, 50%)` }),
        el('b', { text: `Zone ${z}` }), el('span', { class: 'muted', text: usage })),
      el('div', { class: 'zone-enemies' },
        ...[0, 1, 2, 3, 4].map(i => selField(['encounters', 'zones', z, i], enemyOpts))));
    return card;
  });
  sidePanel.append(
    el('h3', { text: 'Monster zones' }),
    el('p', { class: 'hint', text: 'Each zone has 5 monsters (repeat one to make it more common). Click a zone to paint it on the map. The overworld can use zones 0-15; zones 16-19 and the dungeons are on the Encounters tab.' }),
    el('div', { class: 'buttons' },
      revertButton('Revert all zone monsters', [['encounters', 'zones']], () => renderSide()),
      revertButton('Revert overworld zone areas', [['encounters', 'overworld']], () => { renderSide(); queueDraw(); })),
    ...cards);
}

function renderSide() {
  sidePanel.replaceChildren();
  if (view.tool === 'zone') { renderZones(); return; }
  const locs = W().locations;
  const defs = state.defaults.world.locations;

  const table = el('table', { class: 'loc-table' });
  for (const l of D.LOCATIONS) {
    const v = locs[l.key];
    const tr = el('tr', { class: eq(v, defs[l.key]) ? '' : 'modified' });
    const where = typeof v === 'object' ? `(${v.x}, ${v.y})` : D.INSIDE[v];
    const placeBtn = el('button', { type: 'button', class: 'small', text: 'Place',
      title: 'Click, then click the map', onclick: () => startPlacing('loc', l.key) });
    const cells = [el('td', { text: l.label }), el('td', { class: 'coord', text: where })];
    const ctrl = el('td');
    if (l.kind === 'cave') {
      const sel = el('select', { class: 'small' }, options({ overworld: 'Overworld', ...D.INSIDE },
        typeof v === 'object' ? 'overworld' : v));
      sel.addEventListener('change', () => {
        pushUndo();
        if (sel.value === 'overworld') { view.undo.pop(); startPlacing('loc', l.key); sel.value = typeof v === 'object' ? 'overworld' : v; return; }
        setInside(l.key, sel.value);
        afterEdit(true);
      });
      ctrl.append(sel, ' ');
    }
    if (typeof v === 'object' || l.kind === 'cave') ctrl.append(placeBtn);
    if (l.kind === 'town' && typeof v === 'object') {
      const b = el('select', { class: 'small', title: 'Tile shown past the edge of the town map' },
        options(Object.fromEntries(D.BORDERS.map(x => [x, x])), v.border || 'grass'));
      b.addEventListener('change', () => { v.border = b.value; changed('world'); renderSide(); });
      ctrl.append(' border ', b);
    }
    const rv = el('button', { type: 'button', class: 'revert' + (eq(v, defs[l.key]) ? ' hidden' : ''), text: '↺',
      title: 'Move back to the default location',
      onclick: () => {
        pushUndo();
        const d = defs[l.key];
        let err = null;
        if (typeof d === 'object') { err = moveLocation(l.key, d.x, d.y); if (!err && d.border) W().locations[l.key].border = d.border; }
        else setInside(l.key, d);
        if (err) { view.undo.pop(); setStatus(err, true); return; }
        afterEdit(true);
      } });
    ctrl.append(rv);
    cells.push(ctrl);
    tr.append(...cells);
    table.append(tr);
  }

  const points = el('table', { class: 'loc-table' });
  for (const pt of D.POINTS) {
    const v = W()[pt.key];
    const d = state.defaults.world[pt.key];
    points.append(el('tr', { class: eq(v, d) ? '' : 'modified' },
      el('td', { text: `[${pt.mark}] ${pt.label}` }),
      el('td', { class: 'coord', text: `(${v.x}, ${v.y})` }),
      el('td', {},
        el('button', { type: 'button', class: 'small', text: 'Place', onclick: () => startPlacing('point', pt.key) }),
        el('button', { type: 'button', class: 'revert' + (eq(v, d) ? ' hidden' : ''), text: '↺', title: 'Revert',
          onclick: () => { pushUndo(); W()[pt.key] = clone(d); afterEdit(true); } }))));
  }

  const cl = locs.charlock;
  sidePanel.append(
    el('h3', { text: 'Towns, castles & caves' }), table,
    el('p', { class: 'hint', text: 'Exactly one cave must be on the stairs inside Tantegel and one inside Garinham. Choosing one of those swaps places with the cave that was there.' }),
    el('h3', { text: 'Special spots' }), points,
    el('div', { class: 'buttons' },
      el('button', { type: 'button', class: 'small', text: 'Rainbow spots next to Charlock',
        title: 'Rainbow Drop 3 tiles east of Charlock, bridge 2 tiles east',
        onclick: () => { pushUndo(); W().rainbow_drop = { x: Math.min(119, cl.x + 3), y: cl.y }; W().rainbow_bridge = { x: Math.min(119, cl.x + 2), y: cl.y }; afterEdit(true); } }),
      el('button', { type: 'button', class: 'small', text: 'Draw Charlock island',
        title: 'Draw the 7x7 island the randomizer uses around Charlock (wall, water, swamp, open to the east) and put the Rainbow spots on its east side',
        onclick: () => {
          if (cl.x < 3 || cl.x > 116 || cl.y < 3 || cl.y > 116) { setStatus('Charlock is too close to the edge of the map.', true); return; }
          const inside = D.LOCATIONS.find(l => l.key !== 'charlock' && typeof locs[l.key] === 'object'
            && Math.abs(locs[l.key].x - cl.x) <= 3 && Math.abs(locs[l.key].y - cl.y) <= 3);
          if (inside) { setStatus(`${inside.label} is too close to Charlock.`, true); return; }
          pushUndo();
          stampCharlock(W().tiles, cl.x, cl.y);
          state.under.charlock = 'S';
          W().rainbow_drop = { x: cl.x + 3, y: cl.y };
          W().rainbow_bridge = { x: cl.x + 2, y: cl.y };
          afterEdit(true);
        } }),
      el('button', { type: 'button', class: 'small', text: 'Return point next to Tantegel',
        onclick: () => { pushUndo(); W().return_point = defaultReturnPoint(W().tiles, locs.tantegel); afterEdit(true); } })),
    el('p', { class: 'hint', text: 'The Rainbow Drop is used standing on R; the bridge appears on B. Return and Wings take the hero to r. The overworld search item is found at ?.' }),
  );
}

export function render(container) {
  root = container;
  canvas = el('canvas', { class: 'map-canvas' });
  ctx = canvas.getContext('2d');
  canvas.addEventListener('mousedown', onDown);
  canvas.addEventListener('mousemove', onMove);
  canvas.addEventListener('mouseleave', () => { hover = null; queueDraw(); });
  window.addEventListener('mouseup', onUp);
  canvas.addEventListener('contextmenu', e => {
    e.preventDefault();
    const c = cellFromEvent(e);
    if (view.tool === 'zone') { setPaintZone(state.plando.encounters.overworld[Math.floor(c.y / 15)][Math.floor(c.x / 15)]); return; }
    const t = tileAt(c.x, c.y);
    if (D.PAINT_TILES.includes(t)) selectTile(t);
  });

  const tools = [
    ['paint', 'Brush', 'Paint tiles (right click picks a tile)'], ['rect', 'Rectangle', 'Drag to fill a rectangle'],
    ['fill', 'Fill', 'Fill an area of the same tile'], ['pick', 'Pick', 'Pick a tile from the map'],
    ['zone', 'Monster zones', 'Paint the monster zone of the 15x15 areas, and edit the zones\' monsters (right click picks an area\'s zone)'],
  ];
  const toolbar = el('div', { class: 'toolbar' },
    ...tools.map(([k, label, title]) => (toolButtons[k] = el('button', { type: 'button', text: label, title, onclick: () => selectTool(k) }))),
    el('span', { class: 'sep' }),
    el('label', {}, 'Brush ', (() => {
      const s = el('select', {}, options({ 1: '1', 2: '2', 3: '3', 5: '5', 9: '9', 15: '15' }, view.brush));
      s.addEventListener('change', () => { view.brush = Number(s.value); });
      return s;
    })()),
    el('label', {}, 'Zoom ', (() => {
      const s = el('select', {}, options({ 3: '50%', 4: '67%', 6: '100%', 8: '133%', 12: '200%', 16: '267%' }, view.zoom));
      s.addEventListener('change', () => { view.zoom = Number(s.value); draw(); });
      return s;
    })()),
    el('span', { class: 'sep' }),
    el('button', { type: 'button', text: 'Undo', title: 'Ctrl+Z', onclick: undo }),
    el('button', { type: 'button', text: 'Redo', title: 'Ctrl+Y', onclick: redo }),
    el('span', { class: 'sep' }),
    ...[['showLabels', 'Names'], ['showZones', 'Zones'], ['showGrid', 'Grid']].map(([k, label]) =>
      el('label', { class: 'check' }, el('input', { type: 'checkbox', checked: view[k], onchange: e => { view[k] = e.target.checked; queueDraw(); } }), label)),
  );

  const palette = el('div', { class: 'palette' },
    ...D.PAINT_TILES.map(ch => {
      const t = D.TILES.find(t => t.ch === ch);
      return (paletteButtons[ch] = el('button', { type: 'button', title: t.name + (t.walk ? '' : ' (not walkable)'),
        onclick: () => { selectTile(ch); if (!['paint', 'rect', 'fill'].includes(view.tool)) selectTool('paint'); } },
        tileSwatch(ch), el('span', { text: t.name })));
    }));

  const zonePicker = el('div', { class: 'zone-picker hidden' },
    el('span', { class: 'zone-current' }),
    el('span', { class: 'hint', text: ' Click or drag on the map to paint it; right click an area to pick its zone. Choose zones and their monsters on the right.' }));

  meterEl = el('div', { class: 'meter' }, el('div', { class: 'bar' }), el('div', { class: 'label' }));
  statusEl = el('div', { class: 'status', text: 'Paint with the left mouse button.' });
  sidePanel = el('div', { class: 'map-side' });

  const randomBtn = el('button', { type: 'button', class: 'small', text: 'Random map',
    title: "Make a new random map with the randomizer's map generator (every click gives a different map)",
    onclick: async () => {
      if (!confirm('Replace the whole map, all locations and special spots with a random map? (Undo brings the current one back.)')) return;
      randomBtn.disabled = true;
      setStatus('Generating a random map...');
      try {
        const world = await randomMap(mapOptions);
        mapOptions.madeWithBigSwamp = mapOptions.bigSwamp;
        pushUndo();
        Object.assign(W(), world, { charlock_structure: false });
        // what was under each town (for when it moves): the tile its border follows
        const underFor = { desert: 'D', hills: 'H', swamp: 'S', forest: 'F' };
        state.under = { charlock: 'S' };
        for (const [k, v] of Object.entries(world.locations))
          if (typeof v === 'object' && v.border) state.under[k] = underFor[v.border] || 'G';
        afterEdit(true);
        updateMeter();
        setStatus('Made a random map. Undo (Ctrl+Z) brings the previous one back.');
      } catch (e) {
        setStatus('Could not make a random map: ' + e.message, true);
      } finally {
        randomBtn.disabled = false;
      }
    } });
  const actions = el('div', { class: 'buttons' },
    randomBtn,
    el('select', { class: 'random-speed', title: "The randomizer's map size options",
      onchange: e => { mapOptions.size = e.target.value; } },
      ...[['normal', 'Normal size'], ['small', 'Small'], ['very_small', 'Very small'], ['tiny', 'Tiny (plando only)'],
        ['micro', 'Micro (plando only)'], ['random', 'Random (normal, small or very small)']].map(([v, t]) =>
        el('option', { value: v, text: t, selected: mapOptions.size === v }))),
    el('label', { class: 'random-opt', title: "The randomizer's Big Swamp option: much more swamp. Random growth on the Hero tab then gives the hero Big Swamp's extra early HP." },
      el('input', { type: 'checkbox', checked: mapOptions.bigSwamp, onchange: e => { mapOptions.bigSwamp = e.target.checked; } }), 'Big Swamp'),
    el('button', { type: 'button', class: 'small', text: 'Revert map to default', onclick: () => {
      if (!confirm('Revert the whole map, all locations and special spots to the default?')) return;
      pushUndo();
      Object.assign(W(), clone(state.defaults.world));
      state.under = {};
      afterEdit(true);
    } }),
    el('button', { type: 'button', class: 'small', text: `Fill whole map with selected tile`, onclick: () => {
      if (!confirm('Replace every tile except towns, castles and caves with the selected tile?')) return;
      pushUndo();
      for (let y = 0; y < 120; y++) for (let x = 0; x < 120; x++) paintAt(x, y, view.tile);
      afterEdit();
    } }),
  );

  container.replaceChildren(
    el('div', { class: 'map-layout' },
      el('div', { class: 'map-main' }, toolbar, palette, zonePicker, meterEl,
        el('div', { class: 'map-scroll' }, canvas), statusEl, actions,
        el('p', { class: 'hint', text: 'The ROM stores the map as runs of the same tile along each row, so long horizontal stretches are cheap and frequent changes are expensive. The original map already uses all of the space, so to add detail somewhere, simplify something elsewhere.' })),
      sidePanel));
  selectTile(view.tile);
  selectTool(view.tool);
  renderSide();
  draw();
  updateMeter();
}

document.addEventListener('keydown', e => {
  if (!root || !root.isConnected || root.closest('.hidden')) return;
  if (['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement.tagName)) return;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') { e.preventDefault(); redo(); }
});

onChange(what => {
  if (what === 'all') { view.undo = []; view.redo = []; }
});
