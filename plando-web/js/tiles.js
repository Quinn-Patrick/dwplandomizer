// Simple procedurally drawn 16x16 tile images for the map editor.

const SIZE = 16;
const cache = {};

function px(ctx, color, pts) {
  ctx.fillStyle = color;
  for (const [x, y, w = 1, h = 1] of pts) ctx.fillRect(x, y, w, h);
}

const painters = {
  G(ctx) { // grass
    px(ctx, '#58b838', [[0, 0, 16, 16]]);
    px(ctx, '#3c9a28', [[2, 3], [9, 2], [13, 7], [5, 9], [10, 12], [1, 13], [7, 5], [14, 14]]);
  },
  D(ctx) { // desert
    px(ctx, '#e8d088', [[0, 0, 16, 16]]);
    px(ctx, '#c8a860', [[3, 4], [11, 3], [6, 10], [13, 11], [1, 14], [9, 7]]);
  },
  H(ctx) { // hills
    painters.G(ctx);
    px(ctx, '#2f7d20', [[1, 9, 6, 1], [2, 8, 4, 1], [3, 7, 2, 1], [8, 6, 7, 1], [9, 5, 5, 1], [10, 4, 3, 1]]);
    px(ctx, '#8ad468', [[3, 8], [10, 5]]);
  },
  M(ctx) { // mountain
    px(ctx, '#58b838', [[0, 0, 16, 16]]);
    for (let i = 0; i < 7; i++) px(ctx, '#8a6a48', [[7 - i, 2 + i * 2, 2 + i * 2, 2]]);
    px(ctx, '#5c4430', [[8, 2, 1, 14], [9, 6, 3, 1], [5, 10, 2, 1]]);
    px(ctx, '#f0f0f0', [[7, 2, 2, 2], [6, 4, 4, 1]]);
  },
  W(ctx) { // water
    px(ctx, '#2850d8', [[0, 0, 16, 16]]);
    px(ctx, '#78a8f8', [[2, 4, 4, 1], [9, 9, 4, 1], [4, 13, 3, 1], [12, 2, 3, 1]]);
  },
  B(ctx) { // block / wall
    px(ctx, '#888', [[0, 0, 16, 16]]);
    px(ctx, '#555', [[0, 7, 16, 1], [0, 15, 16, 1], [7, 0, 1, 7], [15, 0, 1, 7], [3, 8, 1, 7], [11, 8, 1, 7]]);
  },
  F(ctx) { // forest
    px(ctx, '#58b838', [[0, 0, 16, 16]]);
    for (const [ox, oy] of [[0, 1], [8, 0], [4, 8], [11, 8]]) {
      px(ctx, '#1e6a1e', [[ox + 2, oy, 1, 1], [ox + 1, oy + 1, 3, 1], [ox, oy + 2, 5, 2], [ox + 1, oy + 4, 3, 1]]);
      px(ctx, '#7a4a20', [[ox + 2, oy + 5, 1, 2]]);
    }
  },
  S(ctx) { // swamp
    px(ctx, '#6a5a8a', [[0, 0, 16, 16]]);
    px(ctx, '#4a3a68', [[2, 2, 3, 2], [10, 4, 4, 2], [5, 9, 3, 2], [12, 12, 3, 2], [1, 13, 2, 1]]);
  },
  '='(ctx) { // bridge
    painters.W(ctx);
    px(ctx, '#a87838', [[0, 3, 16, 10]]);
    px(ctx, '#6a4818', [[0, 3, 16, 1], [0, 12, 16, 1], [3, 4, 1, 8], [8, 4, 1, 8], [13, 4, 1, 8]]);
  },
  T(ctx) { // town
    painters.G(ctx);
    px(ctx, '#d84020', [[1, 3, 6, 2], [9, 3, 6, 2], [4, 9, 8, 2]]);
    px(ctx, '#f0e0c0', [[2, 5, 4, 4], [10, 5, 4, 4], [5, 11, 6, 4]]);
    px(ctx, '#603010', [[3, 7, 2, 2], [11, 7, 2, 2], [7, 13, 2, 2]]);
  },
  C(ctx) { // cave
    painters.G(ctx);
    px(ctx, '#8a6a48', [[2, 4, 12, 12], [4, 2, 8, 2]]);
    px(ctx, '#101010', [[5, 7, 6, 9], [6, 6, 4, 1]]);
  },
  K(ctx) { // castle
    painters.G(ctx);
    px(ctx, '#c8c8c8', [[1, 5, 14, 11]]);
    px(ctx, '#c8c8c8', [[1, 2, 3, 3], [6, 2, 4, 3], [12, 2, 3, 3]]);
    px(ctx, '#707070', [[1, 5, 14, 1], [6, 10, 4, 6]]);
    px(ctx, '#202020', [[7, 11, 2, 5]]);
  },
  X(ctx) { // stairs
    painters.G(ctx);
    px(ctx, '#888', [[2, 2, 12, 12]]);
    for (let i = 0; i < 4; i++) px(ctx, '#333', [[2, 3 + i * 3, 12 - i * 3, 1]]);
  },
};

/** Returns a canvas with the image for a tile character */
export function tileImage(ch) {
  if (!cache[ch]) {
    const c = document.createElement('canvas');
    c.width = c.height = SIZE;
    const ctx = c.getContext('2d');
    (painters[ch] || (x => px(x, '#f0f', [[0, 0, 16, 16]])))(ctx);
    cache[ch] = c;
  }
  return cache[ch];
}

/** A small swatch element showing a tile */
export function tileSwatch(ch, scale = 2) {
  const c = document.createElement('canvas');
  c.width = c.height = SIZE * scale;
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(tileImage(ch), 0, 0, SIZE * scale, SIZE * scale);
  c.className = 'swatch';
  return c;
}
