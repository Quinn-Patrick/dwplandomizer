// Loads the randomizer (compiled to WebAssembly) and calls dwr_plando().

let ready = null;
let out = [], err = [];

export function load() {
  if (ready) return ready;
  ready = new Promise((resolve, reject) => {
    window.Module = {
      print: s => { out.push(s); },
      printErr: s => { err.push(s); console.warn(s); },
      onRuntimeInitialized: () => resolve(window.Module),
      onAbort: what => reject(new Error('The generator crashed: ' + what)),
    };
    const s = document.createElement('script');
    s.src = 'dwrandomizer.js';
    s.onerror = () => reject(new Error('Could not load dwrandomizer.js'));
    document.head.append(s);
  });
  return ready;
}

export async function version() {
  const M = await load();
  return M.ccall('version', 'string');
}

export async function spriteNames() {
  const M = await load();
  const names = [];
  for (let i = 0; ; i++) {
    const n = M.ccall('sprite_name', 'string', ['number'], [i]);
    if (!n) break;
    names.push(n);
  }
  return names;
}

/**
 * Creates a ROM.
 * @return {ok, name, data, checksum, errors, log}
 */
export async function generate(romBytes, plandoText, sprite) {
  const M = await load();
  const FS = M.FS;
  out = []; err = [];
  try { FS.mkdir('/out'); } catch (e) { /* exists */ }
  for (const f of FS.readdir('/out')) if (f !== '.' && f !== '..') FS.unlink('/out/' + f);
  FS.writeFile('/rom.nes', romBytes);
  let checksum;
  try {
    checksum = M.ccall('dwr_plando', 'BigInt', ['string', 'string', 'string', 'string', 'string'],
      ['/rom.nes', plandoText, '', sprite, '/out']);
  } catch (e) {
    return { ok: false, errors: [...err, 'The generator crashed (' + e.message + '). Reload the page and try again.'], log: out };
  }
  if (checksum < 0) checksum += 18446744073709551616n;
  const files = FS.readdir('/out').filter(f => f.endsWith('.nes'));
  if (!checksum || !files.length) return { ok: false, errors: err.length ? err : ['Unknown error'], log: out };
  const data = FS.readFile('/out/' + files[0]);
  FS.unlink('/out/' + files[0]);
  return { ok: true, name: files[0], data, checksum: checksum.toString(16).padStart(16, '0').toUpperCase(), errors: err, log: out };
}

/**
 * A random world map from the randomizer's map generator, as the "world"
 * section of a plando file. Every call gives a new map.
 * size: 'normal', 'small' or 'very_small'; bigSwamp: the Big Swamp option.
 */
export async function randomMap({ size = 'normal', bigSwamp = false } = {}) {
  const M = await load();
  const seed = new Uint32Array(2);
  crypto.getRandomValues(seed);
  out = []; err = [];
  // the randomizer's "Random" map size: normal, small or very small
  if (size === 'random') size = ['normal', 'small', 'very_small'][seed[0] % 3];
  const options = { small: 1, very_small: 2, tiny: 8, micro: 16 }[size] | (bigSwamp ? 4 : 0);
  const json = M.ccall('plando_random_map', 'string', ['number', 'number', 'number'], [seed[0], seed[1], options]);
  if (!json) throw new Error('The map generator failed.');
  return JSON.parse(json);
}
