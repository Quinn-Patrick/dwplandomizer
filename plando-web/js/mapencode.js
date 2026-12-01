// A port of map_encode() / optimize_map() from common/map.c. Used to show how
// much of the ROM's overworld space a map needs while it is being painted.

import { TILE_CHARS } from './data.js';

/** @param rows 120 strings of 120 tile characters @return encoded size in bytes */
export function encodedMapSize(rows) {
  const encoded = [];
  const pointers = [];
  for (let y = 0; y < 120; y++) {
    pointers.push(encoded.length);
    let cur = -1; // index of the byte being built, -1 = none
    for (let x = 0; x < 120; x++) {
      const t = TILE_CHARS.indexOf(rows[y][x]);
      if (cur < 0) {
        encoded.push(t << 4);
        cur = encoded.length - 1;
      } else if (encoded[cur] >> 4 === t) {
        encoded[cur]++;
      } else {
        encoded.push(t << 4);
        cur = encoded.length - 1;
      }
      if ((encoded[cur] & 0xf) === 0xf) cur = -1;
    }
  }
  // optimize_map(): drop the last byte of a row if the next row's first byte
  // would decode the same way
  let saved = 0;
  for (let i = 1; i < 120; i++) {
    const start = pointers[i] - 1;
    const a = encoded[start], b = encoded[start + 1];
    if (a >> 4 === b >> 4 && a <= b) {
      encoded.splice(start, 1);
      saved++;
      for (let j = i; j < 120; j++) pointers[j]--;
    }
  }
  return encoded.length;
}

/** The encoded size of each row (before cross-row optimization), for hints */
export function rowCosts(rows) {
  return rows.map(row => {
    let n = 0, prev = null, run = 0;
    for (const c of row) {
      if (c === prev && run < 16) run++;
      else { n++; prev = c; run = 1; }
    }
    return n;
  });
}
