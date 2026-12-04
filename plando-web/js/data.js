// Static data describing the plando format. Keep in sync with common/plando.c

export const TILES = [
  // char, name, walkable
  { ch: 'G', name: 'Grass', walk: true },
  { ch: 'D', name: 'Desert', walk: true },
  { ch: 'H', name: 'Hills', walk: true },
  { ch: 'M', name: 'Mountain', walk: false },
  { ch: 'W', name: 'Water', walk: false },
  { ch: 'B', name: 'Block (wall)', walk: false },
  { ch: 'F', name: 'Forest', walk: true },
  { ch: 'S', name: 'Swamp', walk: true },
  { ch: 'T', name: 'Town', landmark: true },
  { ch: 'C', name: 'Cave', landmark: true },
  { ch: 'K', name: 'Castle', landmark: true },
  { ch: '=', name: 'Bridge', walk: true },
  { ch: 'X', name: 'Stairs', landmark: true },
];
export const TILE_CHARS = TILES.map(t => t.ch).join('');
export const PAINT_TILES = ['G', 'D', 'H', 'F', 'S', 'M', 'W', 'B', '='];
export const LANDMARK_CHARS = 'TCKX';
export const isWalkable = ch => !!(TILES.find(t => t.ch === ch) || {}).walk;

export const MAP_ENCODED_LIMIT = 2294;

export const LOCATIONS = [
  // key, label, kind, default tile
  { key: 'tantegel', label: 'Tantegel Castle', kind: 'town', tile: 'K' },
  { key: 'brecconary', label: 'Brecconary', kind: 'town', tile: 'T' },
  { key: 'garinham', label: 'Garinham', kind: 'town', tile: 'T' },
  { key: 'kol', label: 'Kol', kind: 'town', tile: 'T' },
  { key: 'rimuldar', label: 'Rimuldar', kind: 'town', tile: 'T' },
  { key: 'hauksness', label: 'Hauksness', kind: 'town', tile: 'T' },
  { key: 'cantlin', label: 'Cantlin', kind: 'town', tile: 'T' },
  { key: 'charlock', label: 'Charlock Castle', kind: 'charlock', tile: 'K' },
  { key: 'northern_shrine', label: 'Northern Shrine', kind: 'cave', tile: 'C' },
  { key: 'southern_shrine', label: 'Southern Shrine', kind: 'cave', tile: 'C' },
  { key: 'swamp_cave_north', label: 'Swamp Cave (north)', kind: 'cave', tile: 'C' },
  { key: 'swamp_cave_south', label: 'Swamp Cave (south)', kind: 'cave', tile: 'C' },
  { key: 'mountain_cave', label: 'Mountain Cave', kind: 'cave', tile: 'C' },
  { key: 'erdricks_cave', label: "Erdrick's Cave", kind: 'cave', tile: 'C' },
  { key: 'tantegel_basement', label: 'Tantegel Basement', kind: 'cave', tile: 'C' },
  { key: 'garins_grave', label: "Garin's Grave", kind: 'cave', tile: 'C' },
];
export const INSIDE = { inside_tantegel: 'Inside Tantegel', inside_garinham: 'Inside Garinham' };

export const BORDERS = ['grass', 'desert', 'hills', 'brick', 'swamp', 'forest', 'water', 'block', 'mountain'];
export const borderForTile = ch => ({ D: 'desert', H: 'hills', S: 'swamp', F: 'forest' }[ch] || 'grass');

export const POINTS = [
  { key: 'rainbow_drop', label: 'Rainbow Drop spot', mark: 'R' },
  { key: 'rainbow_bridge', label: 'Rainbow Bridge tile', mark: 'B' },
  { key: 'return_point', label: 'Return / Wings point', mark: 'r' },
  { key: 'search_spot', label: 'Overworld search spot', mark: '?' },
];

export const MAP_LABELS = {
  charlock: 'Charlock Castle', hauksness: 'Hauksness', tantegel: 'Tantegel Castle',
  tantegel_throne_room: 'Tantegel Throne Room', charlock_throne_room: 'Charlock Throne Room',
  kol: 'Kol', brecconary: 'Brecconary', garinham: 'Garinham', cantlin: 'Cantlin',
  rimuldar: 'Rimuldar', tantegel_basement: 'Tantegel Basement', northern_shrine: 'Northern Shrine',
  southern_shrine: 'Southern Shrine', charlock_cave_1: 'Charlock B1', charlock_cave_2: 'Charlock B2',
  charlock_cave_3: 'Charlock B3', charlock_cave_4: 'Charlock B4', charlock_cave_5: 'Charlock B5',
  charlock_cave_6: 'Charlock B6', swamp_cave: 'Swamp Cave', mountain_cave_1: 'Mountain Cave 1F',
  mountain_cave_2: 'Mountain Cave 2F', garins_grave_1: "Garin's Grave 1F", garins_grave_2: "Garin's Grave 2F",
  garins_grave_3: "Garin's Grave 3F", garins_grave_4: "Garin's Grave 4F",
  erdricks_cave_1: "Erdrick's Cave 1F", erdricks_cave_2: "Erdrick's Cave 2F",
};

// Every location a chest may be placed (common/chests.c)
export const CHEST_SPOTS = [
  ['tantegel_throne_room', 4, 4], ['tantegel_throne_room', 5, 4], ['tantegel_throne_room', 6, 1],
  ['tantegel', 1, 13], ['tantegel', 2, 13], ['tantegel', 3, 13], ['tantegel', 1, 14], ['tantegel', 2, 14],
  ['tantegel', 3, 14], ['tantegel', 1, 15], ['tantegel', 2, 15], ['tantegel', 3, 15], ['tantegel', 16, 15],
  ['tantegel', 24, 21],
  ['tantegel_basement', 4, 5], ['tantegel_basement', 4, 8], ['tantegel_basement', 5, 8],
  ['brecconary', 3, 21], ['brecconary', 10, 23],
  ['garinham', 4, 5], ['garinham', 8, 5], ['garinham', 8, 6], ['garinham', 9, 5], ['garinham', 18, 18],
  ['kol', 22, 1], ['kol', 3, 13],
  ['rimuldar', 24, 23], ['rimuldar', 17, 23], ['rimuldar', 3, 20],
  ['hauksness', 6, 9],
  ['cantlin', 2, 27], ['cantlin', 12, 2],
  ['northern_shrine', 3, 4],
  ['erdricks_cave_1', 9, 0], ['erdricks_cave_2', 1, 9], ['erdricks_cave_2', 9, 3],
  ['garins_grave_1', 11, 0], ['garins_grave_1', 12, 0], ['garins_grave_1', 13, 0], ['garins_grave_1', 0, 14],
  ['garins_grave_1', 7, 5], ['garins_grave_1', 4, 15],
  ['garins_grave_3', 1, 1], ['garins_grave_3', 13, 6], ['garins_grave_3', 13, 10], ['garins_grave_3', 17, 17],
  ['swamp_cave', 5, 0], ['swamp_cave', 4, 19], ['swamp_cave', 5, 29],
  ['mountain_cave_1', 13, 5], ['mountain_cave_1', 13, 9],
  ['mountain_cave_2', 1, 1], ['mountain_cave_2', 13, 9], ['mountain_cave_2', 0, 3], ['mountain_cave_2', 1, 6],
  ['mountain_cave_2', 2, 11], ['mountain_cave_2', 2, 2], ['mountain_cave_2', 3, 2], ['mountain_cave_2', 10, 9],
  ['charlock_cave_1', 19, 9], ['charlock_cave_1', 2, 17], ['charlock_cave_1', 8, 6], ['charlock_cave_1', 11, 6],
  ['charlock_cave_1', 19, 6],
  ['charlock_cave_2', 5, 5], ['charlock_cave_3', 3, 8], ['charlock_cave_4', 6, 4], ['charlock_cave_5', 2, 0],
  ['charlock_cave_6', 9, 0],
  ['charlock_throne_room', 5, 2], ['charlock_throne_room', 6, 12], ['charlock_throne_room', 8, 12],
  ['charlock_throne_room', 11, 11], ['charlock_throne_room', 11, 12], ['charlock_throne_room', 11, 13],
  ['charlock_throne_room', 12, 11], ['charlock_throne_room', 12, 12], ['charlock_throne_room', 12, 13],
  ['charlock_throne_room', 13, 11], ['charlock_throne_room', 13, 12], ['charlock_throne_room', 13, 13],
  ['charlock_throne_room', 22, 26],
];
export const MAX_CHESTS = 31;
// The original game's gold chests: min-max gold. The randomizer gives them
// all the amount from the "Gold Chest Contents" flag.
/* ---- inns, key shops ---- */

// in the order of the game's price tables (common/plando.c)
export const INNS = { kol: 'Kol', brecconary: 'Brecconary', garinham: 'Garinham', cantlin: 'Cantlin', rimuldar: 'Rimuldar' };
export const VANILLA_INNS = { kol: 20, brecconary: 6, garinham: 25, cantlin: 100, rimuldar: 55 };
export const KEY_SHOPS = { cantlin: "Cantlin's key shop", rimuldar: "Rimuldar's key shop", tantegel: "Tantegel's key shop" };
export const VANILLA_KEYS = { cantlin: 98, rimuldar: 53, tantegel: 85 };

/* ---- music ---- */

// by track number
export const TRACKS = {
  silence: 'Silence', title: 'Title screen', throne_room: 'Throne room', castle: 'Tantegel Castle', town: 'Town',
  overworld: 'Overworld', dungeon_1: 'Dungeon 1 (highest)', dungeon_2: 'Dungeon 2', dungeon_3: 'Dungeon 3',
  dungeon_4: 'Dungeon 4', dungeon_5: 'Dungeon 5', dungeon_6: 'Dungeon 6', dungeon_7: 'Dungeon 7',
  dungeon_8: 'Dungeon 8 (lowest)', battle: 'Battle', dragonlord_battle: 'Dragonlord battle', ending: 'Ending',
};
// the music of each map in the original game
export const VANILLA_MAP_MUSIC = { overworld: "overworld", charlock: "dungeon_1", hauksness: "dungeon_4", tantegel: "castle", tantegel_throne_room: "throne_room", charlock_throne_room: "dungeon_8", kol: "town", brecconary: "town", garinham: "town", cantlin: "town", rimuldar: "town", tantegel_basement: "castle", northern_shrine: "castle", southern_shrine: "castle", charlock_cave_1: "dungeon_2", charlock_cave_2: "dungeon_3", charlock_cave_3: "dungeon_4", charlock_cave_4: "dungeon_5", charlock_cave_5: "dungeon_6", charlock_cave_6: "dungeon_7", swamp_cave: "dungeon_1", mountain_cave_1: "dungeon_1", mountain_cave_2: "dungeon_2", garins_grave_1: "dungeon_1", garins_grave_2: "dungeon_2", garins_grave_3: "dungeon_3", garins_grave_4: "dungeon_4", erdricks_cave_1: "dungeon_1", erdricks_cave_2: "dungeon_2" };
// music the game's code starts
export const MUSIC_EVENTS = {
  battle: ['Battle', 'battle'],
  dragonlord_battle: ["The Dragonlord's 2nd form", 'dragonlord_battle'],
  after_inn: ['After staying at an inn', 'town'],
  after_rescue: ['After the princess is rescued', 'dungeon_1'],
  after_return: ['After the princess is brought home', 'throne_room'],
  after_rainbow_bridge: ['After the Rainbow Bridge appears', 'overworld'],
};
// the Fairy Flute's songs (common/flute_music.c)
// FLUTE_SONGS (below) in the order the randomizer stores them; this is the
// order of flute_song_names in common/flute_music.c
const FLUTE_SONG_LIST = [
  ["original", "Original"],
  ["megalovania_v2", "Megalovania v2"],
  ["imperial_march_v2", "Imperial March v2"],
  ["song_of_storms_v2", "Song of Storms v2"],
  ["flight_of_the_bumblebee", "Flight of the bumblebee"],
  ["au_clair_de_la_lune", "Au clair de la lune"],
  ["fur_elise", "Fur Elise"],
  ["sweet_child_o_mine", "Sweet Child O' Mine"],
  ["tetris", "Tetris"],
  ["brahms_lullaby", "Brahms' Lullaby"],
  ["flute_of_echoing", "Flute of Echoing"],
  ["gens_du_pays", "Gens du pays"],
  ["histoire_sans_paroles", "Histoire sans paroles"],
  ["i_was_made_for_loving_you", "I Was Made For Loving You"],
  ["my_heart_will_go_on", "My Heart Will Go On"],
  ["still_alive_v2", "Still Alive v2"],
  ["final_fantasy_prelude", "Final Fantasy Prelude"],
  ["final_fantasy_prelude_long_version", "Final Fantasy Prelude (long version)"],
  ["inspector_gadget", "Inspector Gadget"],
  ["morning_mood", "Morning Mood"],
  ["call_to_the_cows", "Call to the Cows"],
  ["o_canada", "O Canada"],
  ["star_spangled_banner", "Star-Spangled Banner"],
  ["a_nightmare_on_elm_street_intro", "A Nightmare on Elm Street Intro"],
  ["final_fantasy_fanfare", "Final Fantasy Fanfare"],
  ["mega_man_2_wily_map_v2", "Mega Man 2 Wily Map v2"],
  ["protomans_whistle", "Protoman’s Whistle"],
  ["monopoly_intro", "Monopoly Intro"],
  ["zelda_2_flute", "Zelda 2 Flute"],
  ["rygar", "Rygar"],
  ["ace_attorney", "Ace Attorney"],
  ["cave_story", "Cave Story"],
  ["cave_story_long_version", "Cave Story (long version)"],
  ["chrono_trigger", "Chrono Trigger"],
  ["frere_jacques", "Frère Jacques"],
  ["indiana_jones", "Indiana Jones"],
  ["la_ptite_vie", "La p’tite vie"],
  ["sea_of_stars_mountain_trail", "Sea of Stars – Mountain Trail"],
  ["shadows_theme", "Shadow’s Theme"],
  ["to_be_with_you", "To Be With You"],
  ["twinkle_twinkle_little_star", "Twinkle Twinkle Little Star"],
  ["waverace_64", "Waverace 64"],
  ["we_will_rock_you", "We Will Rock You"],
  ["zelda_1_flute", "Zelda 1 Flute"],
  ["barbie_girl", "Barbie Girl"],
  ["blue_danube", "Blue Danube"],
  ["careless_whisper", "Careless Whisper"],
  ["chip_n_dale", "Chip N’ Dale"],
  ["duck_tales_intro", "Duck Tales Intro"],
  ["duck_tales_moon_level", "Duck Tales Moon Level"],
  ["el_bimbo", "El Bimbo"],
  ["super_mario_rpg_forest_maze", "Super Mario RPG Forest Maze"],
  ["frosty_the_snowman", "Frosty The Snowman"],
  ["happy_birthday_short_version", "Happy Birthday (short version)"],
  ["happy_birthday", "Happy Birthday"],
  ["journey_to_silius_intro", "Journey To Silius Intro"],
  ["la_marseillaise", "La Marseillaise"],
  ["marche_funebre", "Marche Funèbre"],
  ["pachelbels_canon", "Pachelbel’s Canon"],
  ["rudolph_the_red_nosed_reindeer", "Rudolph the red-nosed reindeer"],
  ["ff6_searching_for_friends", "FF6 Searching for Friends"],
  ["when_the_saints_come_marching_in", "When The Saints Come Marching In"],
  ["yankee_doodle", "Yankee Doodle"],
  ["life_force", "Life Force"],
  ["never_gonna_give_you_up", "Never Gonna Give You Up"],
  ["fort_boyard", "Fort Boyard"],
  ["smurfs", "Smurfs"],
  ["smb1_fanfare", "SMB1 Fanfare"],
  ["jurassic_park", "Jurassic Park"]
];
// for menus: the original first, then alphabetical
export const FLUTE_SONGS = Object.fromEntries([FLUTE_SONG_LIST[0],
  ...FLUTE_SONG_LIST.slice(1).sort((a, b) => a[1].localeCompare(b[1], 'en', { sensitivity: 'base' }))]);

export function vanillaMusic() {
  const m = { maps: { ...VANILLA_MAP_MUSIC } };
  for (const [k, [, t]] of Object.entries(MUSIC_EVENTS)) m[k] = t;
  m.flute = 'original';
  return m;
}

/* ---- town entrances ---- */

// Random Town Entrances' places (common/dwr.c town_entrances); the first is the original
const ENTRANCE_LIST = {
  garinham: [[0, 14], [13, 19], [19, 12]],
  kol: [[19, 23], [3, 0], [13, 0], [23, 8], [23, 16], [2, 23], [0, 9]],
  brecconary: [[0, 15], [14, 0], [29, 14]],
  rimuldar: [[29, 14], [0, 3], [29, 0], [29, 29], [0, 29]],
  hauksness: [[0, 10], [0, 7], [0, 3], [3, 0], [7, 0], [15, 0], [18, 0], [19, 3], [19, 6], [19, 9], [19, 11],
    [19, 16], [19, 18], [16, 19], [12, 19], [9, 19], [7, 19], [2, 19], [1, 19], [0, 19], [0, 17]],
  cantlin: [[15, 0], [25, 0], [29, 4], [29, 15], [29, 21], [20, 29], [9, 29], [0, 19], [0, 9], [0, 4]],
};
export const TOWN_ENTRANCES = Object.fromEntries(Object.entries(ENTRANCE_LIST).map(([k, l]) => [k, l.map(([x, y]) => ({ x, y }))]));
export const VANILLA_ENTRANCES = Object.fromEntries(Object.entries(TOWN_ENTRANCES).map(([k, l]) => [k, { ...l[0] }]));
export const entranceAllowed = (town, e) => !!(TOWN_ENTRANCES[town] && e && TOWN_ENTRANCES[town].some(s => s.x === e.x && s.y === e.y));

export const VANILLA_GOLD = {
  'tantegel:1,13': [6, 13], 'tantegel:1,15': [6, 13], 'tantegel:2,14': [6, 13], 'tantegel:3,15': [6, 13],
  'tantegel_throne_room:4,4': [120, 120], 'garinham:8,5': [10, 17], 'charlock_throne_room:11,12': [500, 755],
  'garins_grave_1:12,0': [5, 20], 'garins_grave_1:13,0': [6, 13], 'mountain_cave_2:10,9': [10, 17],
};
/** Why a chest's gold amount can't be used, or null */
export function goldProblem(g) {
  const ok = v => Number.isInteger(v) && v >= 0 && v <= 65535;
  if (!g || typeof g !== 'object' || !ok(g.min) || !ok(g.max)) return 'the amounts must be whole numbers from 0 to 65535';
  const n = g.max - g.min + 1;
  if (n < 1 || n > 256 || (n & (n - 1))) return 'the game adds a random number to the minimum, so the number of possible amounts (max - min + 1) must be 1, 2, 4, 8, 16, 32, 64, 128 or 256';
  return null;
}

export const ITEMS = {
  erdricks_armor: "Erdrick's Armor", herb: 'Herb', magic_key: 'Magic Key', torch: 'Torch',
  fairy_water: 'Fairy Water', wings: 'Wings', dragons_scale: "Dragon's Scale", fairy_flute: 'Fairy Flute',
  fighters_ring: "Fighter's Ring", erdricks_token: "Erdrick's Token", gwaelins_love: "Gwaelin's Love",
  cursed_belt: 'Cursed Belt', silver_harp: 'Silver Harp', death_necklace: 'Death Necklace',
  stones_of_sunlight: 'Stones of Sunlight', staff_of_rain: 'Staff of Rain', erdricks_sword: "Erdrick's Sword",
  gold: 'Gold',
};
export const QUEST_ITEMS = ['silver_harp', 'staff_of_rain', 'stones_of_sunlight', 'erdricks_token'];
// Items there should be exactly one of: the quest items and the randomizer's
// other key items
export const UNIQUE_ITEMS = ['erdricks_sword', 'erdricks_armor', 'fairy_flute', 'death_necklace', ...QUEST_ITEMS];
export const SEARCH_SPOTS = { overworld: 'Overworld search spot', kol: 'Kol (9, 6)', hauksness: 'Hauksness (18, 12)' };
// Treasure guards use the 5 spare entries of the fixed encounter table.
// Hauksness's search spot already has a fixed encounter.
export const MAX_GUARDS = 5;
export const GUARDED_SEARCH_SPOTS = ['overworld', 'kol'];

export const ENEMIES = {
  slime: 'Slime', red_slime: 'Red Slime', drakee: 'Drakee', ghost: 'Ghost', magician: 'Magician',
  magidrakee: 'Magidrakee', scorpion: 'Scorpion', druin: 'Druin', poltergeist: 'Poltergeist', droll: 'Droll',
  drakeema: 'Drakeema', skeleton: 'Skeleton', warlock: 'Warlock', metal_scorpion: 'Metal Scorpion',
  wolf: 'Wolf', wraith: 'Wraith', metal_slime: 'Metal Slime', specter: 'Specter', wolflord: 'Wolflord',
  druinlord: 'Druinlord', drollmagi: 'Drollmagi', wyvern: 'Wyvern', rogue_scorpion: 'Rogue Scorpion',
  wraith_knight: 'Wraith Knight', golem: 'Golem', goldman: 'Goldman', knight: 'Knight',
  magiwyvern: 'Magiwyvern', demon_knight: 'Demon Knight', werewolf: 'Werewolf', green_dragon: 'Green Dragon',
  starwyvern: 'Starwyvern', wizard: 'Wizard', axe_knight: 'Axe Knight', blue_dragon: 'Blue Dragon',
  stoneman: 'Stoneman', armored_knight: 'Armored Knight', red_dragon: 'Red Dragon',
  dragonlord_1: 'Dragonlord (1st form)', dragonlord_2: 'Dragonlord (2nd form)',
};
export const ENEMY_KEYS = Object.keys(ENEMIES);
// enemies allowed in zones and fixed encounters: slime..red_dragon
export const ZONE_ENEMY_KEYS = ENEMY_KEYS.slice(0, 38);

export const SPELL1_TYPES = { sleep: 'Sleep', stopspell: 'Stopspell', heal: 'Heal', healmore: 'Healmore' };
export const SPELL2_TYPES = { hurt: 'Hurt', hurtmore: 'Hurtmore', fire_breath: 'Fire breath', strong_fire_breath: 'Strong fire breath' };
export const SPELL_CHANCES = [0, 25, 50, 75];

// The randomizer always replaces enemy HP, XP and gold with these values
// (from the SFC/GBC remakes). common/dwr.c: update_drops(), update_enemy_hp()
const REMAKE_XP = [1, 2, 3, 4, 8, 12, 16, 14, 15, 18, 20, 25, 28, 31, 40, 42, 255, 47, 52, 58, 58, 64, 70, 72,
  350, 6, 78, 83, 90, 95, 135, 105, 120, 130, 180, 155, 172, 350, 0, 0];
const REMAKE_GOLD = [2, 4, 6, 8, 16, 20, 25, 21, 19, 30, 25, 42, 50, 48, 60, 62, 6, 75, 80, 95, 110, 105, 110, 120,
  10, 650, 150, 135, 148, 155, 160, 169, 185, 165, 150, 148, 152, 143, 0, 0];
// The randomizer subtracts a random 0-15 from the 2nd Dragonlord's HP; 165 is
// the value before that.
const REMAKE_HP = [2, 3, 5, 7, 12, 13, 13, 22, 23, 20, 16, 24, 28, 18, 33, 39, 3, 33, 37, 35, 44, 37, 40, 40, 153,
  50, 47, 48, 38, 70, 72, 74, 65, 67, 98, 135, 99, 106, 100, 165];
// common/dwr.c: update_mp_reqs()
const REMAKE_SPELL_COSTS = { heal: 3, hurt: 2, sleep: 2, radiant: 2, stopspell: 2, outside: 6, return: 8, repel: 2, healmore: 8, hurtmore: 5 };

/** Applies the randomizer's (non-random) defaults to a plando object. */
export function applyRandomizerDefaults(p) {
  ENEMY_KEYS.forEach((k, i) => {
    p.enemies[k].hp = REMAKE_HP[i];
    p.enemies[k].xp = REMAKE_XP[i];
    p.enemies[k].gold = REMAKE_GOLD[i];
  });
  Object.assign(p.player.spell_costs, REMAKE_SPELL_COSTS);
}
// Normalized Monster XP/Gold: [min XP, max XP, min gold, max gold] for slime..red
// dragon (common/dwr.c normalized_enemy_drops())
export const NORMALIZED_DROPS = [[1, 2, 2, 4], [1, 4, 2, 8], [2, 5, 4, 10], [3, 6, 6, 12], [6, 11, 12, 22],
  [9, 15, 15, 25], [11, 18, 17, 28], [12, 21, 18, 32], [14, 24, 18, 30], [13, 23, 22, 38], [15, 26, 19, 33],
  [20, 34, 34, 57], [20, 34, 36, 61], [23, 39, 36, 60], [30, 48, 45, 72], [36, 56, 53, 83], [200, 300, 5, 7],
  [35, 55, 56, 88], [40, 64, 62, 98], [43, 69, 70, 113], [47, 75, 89, 142], [47, 75, 77, 123], [56, 88, 88, 138],
  [54, 84, 90, 140], [250, 380, 7, 11], [1, 69, 600, 700], [65, 101, 125, 194], [64, 98, 104, 159],
  [70, 110, 115, 181], [75, 119, 122, 194], [97, 163, 115, 193], [100, 170, 161, 274], [90, 140, 139, 216],
  [95, 155, 121, 197], [140, 240, 117, 200], [120, 205, 115, 196], [135, 230, 119, 203], [260, 400, 106, 163]];

// Fields whose randomizer default differs from the original game
export const RANDO_DEFAULT_FIELDS = ['enemies.*.hp', 'enemies.*.xp', 'enemies.*.gold', 'player.spell_costs.*'];

export const SPELLS = {
  heal: 'Heal', hurt: 'Hurt', sleep: 'Sleep', radiant: 'Radiant', stopspell: 'Stopspell', outside: 'Outside',
  return: 'Return', repel: 'Repel', healmore: 'Healmore', hurtmore: 'Hurtmore',
};
export const STATS = { str: 'Strength', agi: 'Agility', hp: 'Max HP', mp: 'Max MP' };

export const EQUIPMENT = {
  bamboo_pole: 'Bamboo Pole', club: 'Club', copper_sword: 'Copper Sword', hand_axe: 'Hand Axe',
  broad_sword: 'Broad Sword', flame_sword: 'Flame Sword', erdricks_sword: "Erdrick's Sword",
  clothes: 'Clothes', leather_armor: 'Leather Armor', chain_mail: 'Chain Mail', half_plate: 'Half Plate',
  full_plate: 'Full Plate', magic_armor: 'Magic Armor', erdricks_armor: "Erdrick's Armor",
  small_shield: 'Small Shield', large_shield: 'Large Shield', silver_shield: 'Silver Shield',
};
export const SELLABLE = Object.keys(EQUIPMENT).filter(k => !k.startsWith('erdricks'));
export const SHOPS = {
  kol: 'Kol', brecconary: 'Brecconary', garinham: 'Garinham', cantlin_1: 'Cantlin (1)',
  cantlin_2: 'Cantlin (2)', cantlin_3: 'Cantlin (3)', rimuldar: 'Rimuldar',
};
export const SHOP_MAX_ITEMS = 7;
export const SHOP_TOTAL_ITEMS = 36;

export const ZONE_COUNT = 20;
export const OW_ZONE_MAX = 15;
export const DUNGEON_ZONES = {
  charlock: 'Charlock Castle (ground floor)', hauksness: 'Hauksness', charlock_throne_room: 'Charlock throne room',
  charlock_cave_1: 'Charlock B1', charlock_cave_2: 'Charlock B2', charlock_cave_3: 'Charlock B3',
  charlock_cave_4: 'Charlock B4', charlock_cave_5: 'Charlock B5', charlock_cave_6: 'Charlock B6',
  swamp_cave: 'Swamp Cave', mountain_cave_1: 'Mountain Cave 1F', mountain_cave_2: 'Mountain Cave 2F',
  garins_grave_1: "Garin's Grave 1F", garins_grave_2: "Garin's Grave 2F", garins_grave_3: "Garin's Grave 3F",
  garins_grave_4: "Garin's Grave 4F",
};
export const FIXED_ENCOUNTERS = {
  hauksness: 'Hauksness (Axe Knight spot)', swamp_cave: "The princess's guard (Green Dragon spot)",
  charlock_throne_room: 'Charlock (Golem spot)',
};

// The randomizer's default flags, with randomization removed, plus the
// plando's own "Dragonlord Can't Run" (common/dwr.h PLANDO_DEFAULT_FLAGS)
export const DEFAULT_FLAGS = 'IVIAAVCEKACAAAAAAAAACEAUAAQBAAAAABYCAAAA';

// Flags that work in plando mode. [byte, shift, bits]
// Checkboxes: value 1 = on, 2 = "maybe" (rolled by the Settings tab's Roll
// button, as the randomizer does when it makes a seed), unless noMaybe.
// Menus: options value -> label. oneOf: the "One of the above" value and the
// values it picks from (update_flags() in common/dwr.c).
// value: the flag (at that value, or on) needs a number in "flag_values".
export const FLAG_GROUPS = [
  ['Gameplay', [
    { name: 'Enable Menu Wrapping', byte: 3, shift: 6, desc: 'This enables cursor wrapping in menus.' },
    { name: 'Enable Death Necklace', byte: 3, shift: 4, desc: 'Equipping the death necklace will cause +10AP and -25% HP.' },
    { name: 'Enable Torches In Battle', byte: 3, shift: 2, desc: 'Torches and Fairy water can be thrown at monsters.' },
    { name: 'Repel in Dungeons', byte: 4, shift: 6, desc: 'Enables REPEL to work in dungeons.' },
    { name: 'Permanent Repel', byte: 4, shift: 4, desc: 'REPEL will always be active.' },
    { name: 'Permanent Torch', byte: 4, shift: 2, desc: 'At least a 3x3 area will always be lit in dungeons.' },
    { name: 'Alternate Running Algorithm', byte: 4, shift: 0, desc: 'The run blocking multiplier will depend on where you are.' },
    { name: "Dragonlord Can't Run", byte: 12, shift: 0, noMaybe: true, desc: "Neither of the Dragonlord's forms can run away from battle (his 2nd form running away breaks the game; his 1st form running is just annoying). Plando only; on by default." },
    { name: 'Scared Metal Slimes', byte: 6, shift: 4, desc: 'Metal Slimes will always have a chance to run.' },
    { name: 'Scaled Metal Slime XP', byte: 6, shift: 2, desc: 'Metal Slime XP will depend on your current level (also caps it at 255).' },
    { name: 'Stair Shuffle', byte: 2, shift: 2, noMaybe: true, desc: 'Choose where each dungeon staircase leads, on the Stairs & Entrances tab.' },
    { name: 'Random Princess Location', byte: 21, shift: 0, noMaybe: true, desc: 'Choose where Gwaelin is held, on the Treasure tab.' },
    { name: 'Easy Charlock', byte: 10, shift: 6, desc: 'Make it slightly easier to run from high level monsters.' },
    { name: 'Magic Herbs', byte: 16, shift: 0, desc: 'Make herbs refill MP rather than HP.' },
    { name: 'Charlock Inn', byte: 15, shift: 6, desc: "A comfy bed and breakfast at the Dragonlord's." },
    { name: 'Discardable Flute', byte: 18, shift: 3, desc: 'The flute can be dropped when finding a new item with a full inventory.' },
    { name: 'DL1 Crits', byte: 17, shift: 2, desc: "Allow excellent moves against the Dragonlord's 1st form." },
    { name: 'DL2 Crits', byte: 17, shift: 0, desc: "Allow excellent moves against the Dragonlord's 2nd form." },
    { name: 'Random Key Carry', byte: 19, shift: 0, value: 'max_keys', desc: 'The most Magic Keys the hero can carry is a random number (normally 6).' },
    { name: 'Random Herb Carry', byte: 23, shift: 2, value: 'max_herbs', desc: 'The most herbs the hero can carry is a random number (normally 6).' },
    { name: 'Crit Chance', byte: 17, shift: 4, bits: 3, value: 'crit_chance', valueAt: 4, oneOf: [6, [0, 1, 2, 3, 4, 5]],
      options: { 0: 'Never (0%)', 1: 'Vanilla (1/32)', 2: 'Double (1/16)', 3: 'Always (100%)', 4: 'Random', 5: 'AG/256', 6: 'One of the above' } },
    { name: 'Run Mechanics', byte: 21, shift: 5, bits: 3, oneOf: [7, [0, 1, 2, 3, 4]],
      options: { 0: 'DW I', 3: 'Safer DW I', 1: 'DW II', 2: 'DW IV', 4: 'Costs XP', 7: 'Random (one of the above)' } },
    { name: 'Bonk Damage', byte: 18, shift: 5, bits: 3, value: 'bonk_damage', valueAt: 5, oneOf: [7, [0, 1, 2, 3, 4, 5, 6]],
      options: { 0: 'None', 1: '1 HP', 2: '2 HP', 3: '20 HP', 4: 'Instakill', 5: 'Random (0-80)', 6: 'Current HP / 2', 7: 'One of the above' } },
    { name: 'Flute Is For', byte: 18, shift: 1, bits: 2, oneOf: [3, [0, 1, 2]], options: { 0: 'Golem', 1: 'All but DL2', 2: 'All', 3: 'One of the above' } },
    { name: 'Gold Chest Contents', byte: 21, shift: 2, bits: 3, oneOf: [5, [0, 1, 2, 3, 4]], randomGold: 3,
      options: { 0: '500-755 G', 1: '5-20 G', 2: '120 G', 4: '560-815 G', 3: 'Random (1-2000 G)', 5: 'One of the above' } },
    { name: 'Build Options', byte: 24, shift: 2, bits: 3, oneOf: [4, [0, 1, 2, 3]],
      options: { 0: 'Unchanged', 1: 'Vanilla', 2: 'No builds', 3: 'All builds', 4: 'One of the above' } },
  ]],
  ['Shortcuts & goals', [
    { name: 'Fast Text', byte: 7, shift: 6, desc: 'All text will progress much faster.' },
    { name: 'Speed Hacks', byte: 7, shift: 4, desc: 'Various aspects of the game will be much faster.' },
    { name: 'Open Charlock', byte: 7, shift: 2, desc: 'No bridge needed to enter Charlock. Removes quest items from chests!' },
    { name: 'Short Charlock', byte: 7, shift: 0, desc: 'Charlock Dungeon will be much shorter.' },
    { name: "Don't Require Magic Keys", byte: 8, shift: 6, desc: 'All of the doors are unlocked.' },
    { name: 'Cursed Princess', byte: 8, shift: 2, desc: 'Get Gwaelin to take a Cursed Belt when you return her to win.' },
    { name: "Three's Company", byte: 8, shift: 0, desc: 'Bring Gwaelin to the Dragonlord and accept his offer to win.' },
    { name: 'Radish Finish', byte: 20, shift: 6, desc: 'Feed the princess some fresh and cheap radishes to win.' },
    { name: 'Return Escapes', byte: 19, shift: 6, desc: 'Return can be used in battle for a guaranteed escape.' },
    { name: 'Return to Town', byte: 23, shift: 6, desc: 'Wings and Return send you to the last place you saved or used an inn at.' },
    { name: 'Warp Whistle', byte: 19, shift: 4, desc: 'The Fairy Flute warps between places you saved or used an inn at.' },
    { name: 'Hurtmore Doors', byte: 23, shift: 4, desc: 'Blast doors open with a cast of Hurtmore.' },
    { name: 'Unbreakable Keys', byte: 20, shift: 2, desc: 'Keys are kept after use outside the throne room.' },
    { name: 'Ascetic King', byte: 20, shift: 0, desc: 'The king lets you keep your gold when you die.' },
    { name: 'Levelup Refill', byte: 19, shift: 2, desc: 'HP and MP are refilled on level up.' },
    { name: 'NPC Guillotine', byte: 24, shift: 7, bits: 1, desc: 'Talk to blocking NPCs and they will let you pass.' },
  ]],
  ['Challenge & cosmetic', [
    { name: 'No Numbers', byte: 9, shift: 4, desc: 'No numbers will be visible until the Dragonlord fight.' },
    { name: 'Invisible Hero', byte: 9, shift: 2, desc: 'Your sprite will be invisible.' },
    { name: 'Invisible NPCs', byte: 9, shift: 0, desc: 'All NPCs will be invisible.' },
    { name: 'Masked Overworld Locations', byte: 24, shift: 5, desc: 'Towns and caves look the same on the overworld.' },
    { name: 'Hints', byte: 22, shift: 3, bits: 2, options: { 0: 'Unchanged', 1: 'Corrected for this map' } },
    { name: 'Modern Spell Names', byte: 11, shift: 6, desc: 'Use spell names from more recent DQ releases.' },
    { name: 'Noir Mode', byte: 11, shift: 4, desc: "It's all black and white baby!" },
    { name: 'Winter Theme', byte: 22, shift: 0, bits: 1, desc: 'Sometimes, saving Alefgard cannot wait until summer.' },
    { name: 'Disable Music', byte: 14, shift: 6, bits: 1, desc: 'Disables the game music in most situations.' },
    { name: "Don't Mute Jingles", byte: 16, shift: 4, bits: 1, desc: 'Harp, Flute and Gwaelin jingles play even with music disabled.' },
    { name: 'Normal Flute Speed', byte: 22, shift: 5, bits: 1, desc: 'With Speed Hacks, the Fairy Flute music is not sped up.' },
    { name: 'Disable Spell Flashing', byte: 14, shift: 5, bits: 1, desc: 'The screen will not flash when you cast spells.' },
    { name: 'Disable Red Flashes', byte: 17, shift: 7, bits: 1, desc: 'The screen will not flash on damage tiles.' },
    { name: 'Show Death Counter', byte: 14, shift: 4, bits: 1, desc: 'The stats window will also have a death counter.' },
    { name: 'Allow Custom Spell Names', byte: 14, shift: 3, bits: 1, desc: 'Spell names may change based on the sprite.' },
    { name: 'Skip Original Credits', byte: 14, shift: 2, bits: 1, desc: 'Skip the original credits and go straight to stat scroll.' },
  ]],
];
