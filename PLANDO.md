# DWRandomizer Plando

A "plando" (planned randomizer) creates a Dragon Warrior ROM whose contents are
dictated by a file instead of being randomized. The file is JSON and describes
the world map, treasure, enemies, the hero's growth, shops and monster zones.

All of the randomizer's non-random options (fast text, permanent torch, return
escapes, ...) still work and are chosen with the usual flags.

## The web app

The easiest way to make a plando is the web app in `plando-web/`. It has an
editor for everything in the file format (including a map painter), starts
from the original game with the randomizer's usual changes, lets you revert
any value, downloads plando files, and generates ROMs in the browser. The ROM
never leaves the player's computer.

The World Map tab can make a random map with the randomizer's map generator
(the "Random map" button), at the randomizer's normal, small or very small
size (or random among them), the plando's own Tiny and Micro sizes (even less
land), and optionally with Big Swamp. Every click gives a different map, and the
maps don't match any randomizer seed's map. Its "Monster zones" tool paints the
overworld's monster zones and edits the monsters in each zone.

The Treasure tab shows every map with chest locations. Click a chest location
or search spot to choose its item and guard (and, for gold, the amount). With
Random Princess Location on, the places the princess can be held are shown on
the same maps; click one to hold her there.

**Random buttons.** Most tabs have buttons (with dashed purple borders) that
randomize part of the plando the way the randomizer does, using the
randomizer's own rules and numbers. Each click gives a different result, and
like the random maps they don't match any randomizer seed. A button sets
everything in its part of the plando to something the randomizer could make:
values the randomizer doesn't randomize go back to the randomizer's (for
example, Random stats puts back the Dragonlord's strength):

* Treasure: chest contents and search spots (Shuffle Chests & Search Items),
  chest locations (Random Chest Locations), No Armor in Charlock, treasure
  guards (optionally Unguarded Overworld Search Spot), gold amounts and the
  princess's location. Quest items are kept out of Charlock (with Stair
  Shuffle, out of anything reached from Charlock's entrance).
* Stairs & Entrances: Stair Shuffle, retried until everything can be reached,
  and Random Town Entrances.
* Hero: growth (with Big Swamp's extra early HP when the map was made with Big
  Swamp), spell levels (with the randomizer's spell options: Heal/Hurt before
  Healmore/Hurtmore, Level 1 Repel, Level 1 Radiant, No Hurtmore, Only
  Healmore), spell MP costs, and XP requirements at the Normal, Fast or Very
  Fast speed.
* Shops: weapon shop items, equipment prices (and Summer Sale, which takes
  35-65% off the prices shown), and inn and key prices (Shuffle Inn Prices /
  Shuffle Key Prices, shuffled or random).
* Music: Randomize Music and Random Flute Song.
* Enemies: stats (Random Enemy Stats, optionally Consistent Stats; like the
  randomizer, this also changes monster zones 0-2 and 16-18 and the fixed
  encounters), XP and gold (Random Enemy Drops or Normalized Monster XP/Gold)
  and spells (Randomize Attack Patterns).
* Encounters: the monsters in each zone (Randomize Zones; the dungeons go back
  to their original zones) and the overworld's zone layout.
* Settings & Flags: "maybe" flags and "one of the above" menus (see
  [Flags](#flags)).
* NPCs: Shuffle Vendors and Disguised Dragonlord.

The randomizer's options that change how these work (Death Necklace, No
Numbers, Cursed Princess, Three's Company, Permanent Repel, Build Options)
are taken from the flags as they are set when the button is clicked.

Players can also upload a plando file someone else made and generate a ROM
from it without seeing what is in it. Editing an uploaded file is behind a
button that warns about spoilers.

### Running it with Docker

```sh
docker compose up -d --build
```

Then open <http://localhost:8080>. To use a different port, change `8080` in
`docker-compose.yml`. Without compose:

```sh
docker build -t dw-plandomizer .
docker run -d -p 8080:80 --restart unless-stopped dw-plandomizer
```

The image compiles the randomizer to WebAssembly with the official emscripten
image and serves the result with nginx. It's a static site, so the files can
also be hosted anywhere else (see below).

### Building it without Docker

With emscripten installed (`emcc` on the PATH):

```sh
sh plando-web/build.sh build/plando-web
cd build/plando-web && python3 -m http.server 8080
```

### Defaults

The editor starts from `plando/original_game.json` (the original game) with
these changes, matching what the randomizer does when nothing is randomized:

* enemy HP, XP and gold use the values from the SFC/GBC remakes (the
  Dragonlord's 2nd form gets 165 HP; the randomizer itself also subtracts a
  random 0-15);
* spell MP costs use the remake values.

For those values the editor has a "V" button to set the original game's value
as well as the usual revert button. Where the original game had different gold
chests and the tablet, the plando file has gold and a Dragon's Scale, as the
randomizer does.

A plando file that leaves something out gets the original game's value for it
(not the randomizer's), both in `dwplando` and when opened in the editor.

## Command line

```sh
cmake -S . -B build && cmake --build build
build/dwplando "Dragon Warrior (USA).nes" my_plando.json output_dir/
build/dwplando -f IVIAAVCEKACAAAAAAAAAAEAUAAQBAAAAABYCAAAA -s Slime     "Dragon Warrior (USA).nes" my_plando.json output_dir/
```

`plando/original_game.json` is the original game as a plando file, a good
starting point for editing by hand.

```
dwplando [-f flags] [-s sprite] <rom_file> <plando_file> <output_dir>
```

* `-f flags` - flags for the non-random options, in the randomizer's format.
  Overrides `"flags"` in the plando file. If neither is given, the
  randomizer's default flags are used, plus "Dragonlord Can't Run"
  (`IVIAAVCEKACAAAAAAAAACEAUAAQBAAAAABYCAAAA`).
* `-s sprite` - the hero sprite (default `Loto`, the normal hero).

The output is `<output_dir>/DWPlando.<name>.<flags>.nes`. Errors in the plando
file are all listed (with line numbers) and no ROM is written.

```
dwplando --random-map <seed> <output_file> [small|very_small|tiny|micro] [big_swamp]
```

writes a plando file with only a random `world`, made by the randomizer's map
generator (the web app's "Random map" button). `small` and `very_small` are
the randomizer's Small Map and Very Small Map (less land, more water), `tiny`
and `micro` are the plando's own even smaller ones, and `big_swamp` is the
randomizer's Big Swamp.

The plando code is part of the normal build; `cmake` builds both
`dwrandomizer` and `dwplando`. In WebAssembly builds the function
`dwr_plando()` is exported:

```c
uint64_t dwr_plando(const char *input_file, const char *plando_text,
        const char *flags, const char *sprite_name, const char *output_dir);
```

`plando_text` is the contents of the plando file (not a file name). It returns
the ROM checksum, or 0 on error (errors are printed to stderr).

### Tests

```sh
python3 tools/plando_test.py build/dwplando "Dragon Warrior (USA).nes"
```

This checks that `plando/original_game.json` produces exactly the original
game (the same checksum as an empty plando file), that every part of the
format changes the game, and that invalid files are rejected.

## File format

```json
{
  "format": "dwr-plando",
  "version": 1,
  "name": "My Plando",
  "flags": "IVIAAVCEKACAAAAAAAAAAEAUAAQBAAAAABYCAAAA",
  "seed": 12345,
  "world": { ... },
  "treasures": { ... },
  "player": { ... },
  "shops": { ... },
  "enemies": { ... },
  "fixed_encounters": { ... },
  "encounters": { ... },
  "stairs": [ ... ],
  "npcs": { ... },
  "princess": { ... },
  "music": { ... },
  "town_entrances": { ... },
  "flag_values": { ... }
}
```

| Key | Description |
|-----|-------------|
| `format`, `version` | Optional. `"dwr-plando"` and `1`. Files with a newer version are rejected. |
| `name` | Shown on the title screen (first 24 characters) and used in the output file name. |
| `flags` | Optional. Flags for non-random options (see [Flags](#flags)). |
| `seed` | Optional. Only used for cosmetic choices such as a `Random` sprite and credits music. Defaults to a checksum of the file. |

**Every section is optional.** Anything left out stays as it is in the original
game. Inside `enemies`, `shops`, `player` and `encounters` you can also give
only the parts you want to change. Note that the randomizer normally uses the
SFC/GBC remake values for enemy HP, XP, gold and spell MP costs; a plando uses
the original game's values for anything it doesn't specify.

Unknown keys are reported as errors so typos aren't silently ignored. Keys
starting with `_` are ignored and can be used for comments, and `//` comments
are accepted.

Coordinates are `{"x": .., "y": ..}`, with `(0, 0)` at the top left.

### `world`

```json
"world": {
  "tiles": [ "WWGGGGGGWW...", ... 120 rows of 120 characters ... ],
  "locations": {
    "tantegel":   {"x": 43, "y": 43, "border": "grass"},
    "brecconary": {"x": 48, "y": 41},
    "garinham": ..., "kol": ..., "rimuldar": ..., "hauksness": ..., "cantlin": ...,
    "charlock":   {"x": 48, "y": 48},
    "northern_shrine": {"x": 81, "y": 1},
    "southern_shrine": ..., "swamp_cave_north": ..., "swamp_cave_south": ...,
    "mountain_cave": ..., "erdricks_cave": ...,
    "tantegel_basement": "inside_tantegel",
    "garins_grave": "inside_garinham"
  },
  "charlock_structure": false,
  "rainbow_drop":   {"x": 65, "y": 49},
  "rainbow_bridge": {"x": 64, "y": 49},
  "return_point":   {"x": 42, "y": 43},
  "search_spot":    {"x": 83, "y": 113}
}
```

**`tiles`** is the 120x120 overworld, one string per row (top to bottom), one
character per tile (left to right):

| Char | Tile | Walkable |
|------|------|----------|
| `G` | grass | yes |
| `D` | desert | yes |
| `H` | hills | yes |
| `M` | mountain | no |
| `W` | water | no |
| `B` | block (wall, as around Charlock) | no |
| `F` | forest | yes |
| `S` | swamp (damages the hero) | yes |
| `=` | bridge | yes |
| `T` | town | |
| `C` | cave | |
| `K` | castle | |
| `X` | stairs (the original Northern Shrine) | |

`T`, `C`, `K` and `X` may only appear where a location is. A location placed on
a terrain tile gets the default tile for its type (castle for Tantegel and
Charlock, town for towns, cave for the rest); placing it on a `T`/`C`/`K`/`X`
tile keeps that tile.

**Map size limit.** The game stores the overworld compressed (runs of the same
tile in a row) in 2294 bytes. The original map uses all of them, so an edited
original map can't get more detailed than it already is (random maps from the
randomizer are usually well under the limit). If the map doesn't fit, `dwplando` reports how
large it was. Long horizontal runs of one tile are cheap; frequent changes
along a row are expensive. A tile editor can check this by running the same
encoder (`map_encode()` in `common/map.c`).

**`locations`** - all 16 are required when `world` is given.

* Towns, Tantegel and Charlock are on the overworld.
* The 8 caves and shrines (`northern_shrine`, `southern_shrine`,
  `swamp_cave_north`, `swamp_cave_south`, `mountain_cave`, `erdricks_cave`,
  `tantegel_basement`, `garins_grave`) can be on the overworld or on one of the
  two staircases inside towns: `"inside_tantegel"` (the courtyard stairs) or
  `"inside_garinham"`. Exactly one must be inside each, as the randomizer does.
* Two locations can't share a tile.
* Towns (including Tantegel) may give a `border`: the tile shown past the edge
  of the town map. One of `grass`, `desert`, `hills`, `brick`, `swamp`,
  `forest`, `water`, `block`, `mountain`. If not given it follows the
  overworld tile under the town (or the tile to its left if the town tile was
  drawn into `tiles`).

**`charlock_structure`** - if `true`, the 7x7 Charlock island used by random
maps (a ring of block, water, then swamp, open on the east side) is drawn
around Charlock, which must then be at least 3 tiles from the map edge and not
have other locations inside the square.

**`rainbow_drop`** is where the hero must stand to use the Rainbow Drop, and
**`rainbow_bridge`** is the tile that becomes a bridge. They default to 3 and 2
tiles east of Charlock, which matches `charlock_structure`. With the Open
Charlock flag the bridge tile is already a bridge.

**`return_point`** is where Return and Wings take the hero. By default it is
the first walkable tile south, north, west, then east of Tantegel.

**`search_spot`** is the overworld location of the first search item (see
treasures). It defaults to `(83, 113)` as in the original game.

### `treasures`

```json
"treasures": {
  "chests": [
    {"map": "tantegel_throne_room", "x": 6, "y": 1, "item": "magic_key"},
    {"map": "kol", "x": 22, "y": 1, "item": "silver_harp", "guard": "golem"},
    ...
  ],
  "search": {"overworld": "erdricks_token", "kol": "fairy_flute",
             "hauksness": "erdricks_armor"},
  "search_guards": {"overworld": "wyvern"}
}
```

Each chest places one item at one location. There can be up to 31 chests (the
size of the game's chest table); fewer is fine. Items can be repeated or left
out entirely - balance is up to you.

Items: `erdricks_armor`, `herb`, `magic_key`, `torch`, `fairy_water`, `wings`,
`dragons_scale`, `fairy_flute`, `fighters_ring`, `erdricks_token`,
`gwaelins_love`, `cursed_belt`, `silver_harp`, `death_necklace`,
`stones_of_sunlight`, `staff_of_rain`, `erdricks_sword`, `gold`.

The three **search** spots are found with the SEARCH command: the overworld
spot (`world.search_spot`), Kol `(9, 6)` and Hauksness `(18, 12)`. Each takes an
item or `"none"`.

**Treasure guards.** A chest's optional `guard`, and `search_guards` for the
overworld and Kol search spots, name a monster that is fought when the hero
steps onto that spot, like the Golem or the Green Dragon. Running away moves the
hero back a step; once beaten, it doesn't come back. There can be up to 5
guards in all (the spare entries of the game's fixed encounter table, which the
"Treasure Guards" flag uses). Any monster from `slime` to `red_dragon` can be a
guard. Only spots with an item can be guarded, and not the Hauksness search
spot: it already has a fixed encounter (see `fixed_encounters`). Guarding a
chest in Tantegel's throne room gives a warning (the hero has to fight at
level 1); the "Treasure Guards" flag never guards those.

**Chest locations.** Chests can be anywhere the original game has a chest or
anywhere "Random Chest Locations" can put one. If any chest is somewhere the
original game doesn't have one, the extra doors that "Random Chest Locations"
adds are added too. The game remembers opened chests by their x/y coordinates
only, so two chests can't have the same coordinates even on different maps.

Locations marked * have a chest in the original game.

| Map | Locations (x, y) |
|-----|------------------|
| `tantegel` | (1, 13)\*, (2, 13), (3, 13), (1, 14), (2, 14)\*, (3, 14), (1, 15)\*, (2, 15), (3, 15)\*, (16, 15), (24, 21) |
| `tantegel_throne_room` | (4, 4)\*, (5, 4)\*, (6, 1)\* |
| `tantegel_basement` | (4, 5)\*, (4, 8), (5, 8) |
| `brecconary` | (3, 21), (10, 23) |
| `garinham` | (4, 5), (8, 5)\*, (8, 6)\*, (9, 5)\*, (18, 18) |
| `kol` | (22, 1), (3, 13) |
| `rimuldar` | (24, 23)\*, (17, 23), (3, 20) |
| `hauksness` | (6, 9) |
| `cantlin` | (2, 27), (12, 2) |
| `northern_shrine` | (3, 4)\* |
| `erdricks_cave_1` | (9, 0) |
| `erdricks_cave_2` | (1, 9), (9, 3)\* |
| `garins_grave_1` | (11, 0)\*, (12, 0)\*, (13, 0)\*, (0, 14), (7, 5), (4, 15) |
| `garins_grave_3` | (1, 1)\*, (13, 6)\*, (13, 10), (17, 17) |
| `swamp_cave` | (5, 0), (4, 19), (5, 29) |
| `mountain_cave_1` | (13, 5)\*, (13, 9) |
| `mountain_cave_2` | (1, 1), (13, 9), (0, 3), (1, 6)\*, (2, 11), (2, 2)\*, (3, 2)\*, (10, 9)\* |
| `charlock_cave_1` | (19, 9), (2, 17), (8, 6), (11, 6), (19, 6) |
| `charlock_cave_2` | (5, 5)\* |
| `charlock_cave_3` | (3, 8) |
| `charlock_cave_4` | (6, 4) |
| `charlock_cave_5` | (2, 0) |
| `charlock_cave_6` | (9, 0) |
| `charlock_throne_room` | (5, 2), (6, 12), (8, 12), (11, 11)\*, (11, 12)\*, (11, 13)\*, (12, 11), (12, 12)\*, (12, 13)\*, (13, 11), (13, 12), (13, 13)\*, (22, 26) |

**Gold amounts.** A gold chest gets the amount from the "Gold Chest Contents"
flag, like in the randomizer, unless it has its own `gold`:

```json
{"map": "tantegel", "x": 1, "y": 13, "item": "gold", "gold": {"min": 6, "max": 13}}
```

The game gives `min` plus a random number from 0 to `max - min`, using one
random byte, so the number of possible amounts (`max - min + 1`) must be 1, 2,
4, 8, 16, 32, 64, 128 or 256. Amounts go up to 65535. The original game's
amounts were 5-20, 6-13, 10-17, 120 and 500-755 (the web app has a button to
use them).

A search spot that holds gold takes its amount the same way, from
`search_gold`:

```json
"search": {"overworld": "gold", "kol": "fairy_flute", "hauksness": "gold"},
"search_gold": {"hauksness": {"min": 1000, "max": 1031}}
```

Here the overworld spot gives the flag's amount and Hauksness 1000-1031 gold.
In the original game, searching gives the item every time (the game only checks
that the hero doesn't have the quest items yet), so a search spot with gold
works like a gold chest instead: the game puts the spot on its list of opened
chests, and searching there again finds nothing until that list is cleared
(when a game is loaded). That list has x/y coordinates only, so a search spot
with gold can't have the same coordinates as any chest, on any map; only the
overworld spot can (Kol's and Hauksness's spots match no chest location).
Herbs and keys at a search spot can still be found again and again.

### `player`

```json
"player": {
  "base_stats": {"str": 4, "agi": 4, "hp": 15, "mp": 0},
  "stat_gains": [
    {"str": 1, "agi": 0, "hp": 7, "mp": 0},
    ... 29 entries, for levels 2 to 30 ...
  ],
  "xp": [7, 23, 47, 110, ... 29 entries: total XP needed for levels 2 to 30],
  "spells": {"heal": 3, "hurt": 4, "sleep": 7, "radiant": 9, "stopspell": 10,
             "outside": 12, "return": 13, "repel": 15, "healmore": 17,
             "hurtmore": 19},
  "spell_costs": {"heal": 4, "hurt": 2, ...}
}
```

* `base_stats` are the level 1 stats. `stat_gains` are how much each stat goes
  up at each level, so stats can never go down. Each stat has a maximum (see
  below).
* `xp` values are 0-65535.
* `spells` gives the level (1-30) each spell is learned at; `0`, `null` or
  leaving a spell out means it is never learned. Make sure the hero has some MP
  by the time a spell is learned (a warning is printed otherwise).
* `spell_costs` (MP, 0-255) is optional; any spell left out keeps its cost.

**Stat maximums.** The game keeps each stat in one byte and has a few places
where large values overflow, so some stats are limited below 255 at every
level:

| Stat | Maximum | Reason |
|------|---------|--------|
| Strength | 202 with "Enable Death Necklace" (the default), otherwise 212 | Attack power is strength + Erdrick's Sword (40) + Fighter's Ring (2) + Death Necklace (10), added up in one byte with no overflow check. Above 255 it wraps around (strength 230 with Erdrick's Sword gives an attack power of 14). Attack is kept at 254 because the damage formula also has a quirk at exactly 255. |
| Agility | 255 | Only used halved (defense) or in 16-bit math. |
| Max HP | 225 | Herbs add 23-30 HP with no overflow check, so an herb at high HP would leave the hero with almost no HP (250/250 HP plus an herb gives 20 HP). |
| Max MP | 225 with "Magic Herbs", otherwise 255 | Magic Herbs make herbs restore MP using the same code. |

Healing spells, inns and leveling up handle large values correctly. These
limits were found by reading the game's code and confirmed in an emulator.

**The hero's name.** The game adds up the first four letters of the hero's
name and uses that to pick two of the four stats (strength or MP, and agility
or HP). Those two are reduced to 90% of the table value plus 3; the other two
are exactly the table value. (The original game adds 0-3 depending on the name;
the randomizer always adds 3. With the Build Options flags the player picks the
build instead of the name deciding, using the same formula, and "No builds"
skips the reduction.) This lowers large stats and can raise very small ones by
up to 3, but never takes a stat above its table value, so the maximums above
hold for every name.

### `shops`

```json
"shops": {
  "weapon_shops": {
    "kol": ["copper_sword", "hand_axe", "half_plate", "full_plate", "small_shield"],
    "brecconary": [...], "garinham": [...], "cantlin_1": [...],
    "cantlin_2": [...], "cantlin_3": [...], "rimuldar": [...]
  },
  "prices": {"bamboo_pole": 10, "club": 60, ...},
  "inns": {"kol": 20, "brecconary": 6, "garinham": 25, "cantlin": 100, "rimuldar": 55},
  "keys": {"cantlin": 98, "rimuldar": 53, "tantegel": 85}
}
```

Equipment: `bamboo_pole`, `club`, `copper_sword`, `hand_axe`, `broad_sword`,
`flame_sword`, `clothes`, `leather_armor`, `chain_mail`, `half_plate`,
`full_plate`, `magic_armor`, `small_shield`, `large_shield`, `silver_shield`.
(`erdricks_sword` and `erdricks_armor` can have a price but can't be sold.)

* Each shop has 1 to 7 different items, shown in the order given.
* The game has room for **36 items in total** across the 7 weapon shops (the
  original game uses all 36).
* Prices are 0-65535. Selling gives back half.
* Cantlin has three weapon shops; they're named in the order the game stores
  them.
* `inns` and `keys` are the price of a night at each inn and of a Magic Key at
  each key shop, 1-255 (the values above are the original game's). A key
  shop's price belongs to the shop, so with Shuffle Vendors it moves with
  the shop. Keys sell for half of Rimuldar's price, as with the randomizer's
  Shuffle Key Prices.

### `enemies`

```json
"enemies": {
  "slime": {"hp": 3, "str": 5, "agi": 3, "xp": 1, "gold": 2,
            "sleep_resist": 0, "stopspell_resist": 15,
            "hurt_resist": 0, "dodge": 1,
            "spell1": {"type": "sleep", "chance": 0},
            "spell2": {"type": "hurt", "chance": 0}},
  ...
}
```

Enemies: `slime`, `red_slime`, `drakee`, `ghost`, `magician`, `magidrakee`,
`scorpion`, `druin`, `poltergeist`, `droll`, `drakeema`, `skeleton`, `warlock`,
`metal_scorpion`, `wolf`, `wraith`, `metal_slime`, `specter`, `wolflord`,
`druinlord`, `drollmagi`, `wyvern`, `rogue_scorpion`, `wraith_knight`, `golem`,
`goldman`, `knight`, `magiwyvern`, `demon_knight`, `werewolf`, `green_dragon`,
`starwyvern`, `wizard`, `axe_knight`, `blue_dragon`, `stoneman`,
`armored_knight`, `red_dragon`, `dragonlord_1`, `dragonlord_2`.

| Field | Range | Notes |
|-------|-------|-------|
| `hp`, `str`, `agi` | 0-255 | |
| `xp`, `gold` | 0-65535 | |
| `sleep_resist`, `stopspell_resist`, `hurt_resist`, `dodge` | 0-15 | out of 16 |
| `spell1` | | `type`: `sleep`, `stopspell`, `heal`, `healmore` |
| `spell2` | | `type`: `hurt`, `hurtmore`, `fire_breath`, `strong_fire_breath` |

Spell `chance` is 0, 25, 50 or 75 (percent). Each enemy may give any subset of
the fields.

### `fixed_encounters`

The three enemies that guard a specific tile:

```json
"fixed_encounters": {"hauksness": "axe_knight", "swamp_cave": "green_dragon",
                     "charlock_throne_room": "golem"}
```

### `encounters`

The game has **20 monster zones**, each a list of 5 enemies (repeat an enemy
to make it more common). Every overworld area and dungeon floor points at one
of these zones, so several places can share a zone.

```json
"encounters": {
  "zones": [
    ["slime", "red_slime", "slime", "red_slime", "slime"],
    ... 20 zones, numbered 0-19 (null leaves a zone unchanged) ...
  ],
  "overworld": [
    [3, 3, 2, 2, 3, 5, 4, 5],
    ... 8 rows of 8 ...
  ],
  "dungeons": {
    "charlock": 16, "hauksness": 13, "charlock_throne_room": 18,
    "charlock_cave_1": 16, "charlock_cave_2": 17, ..., "charlock_cave_6": 18,
    "swamp_cave": 19, "mountain_cave_1": 19, "mountain_cave_2": 14,
    "garins_grave_1": 14, "garins_grave_2": 7, "garins_grave_3": 15,
    "garins_grave_4": 15
  }
}
```

* `zones` - enemies may be `slime` through `red_dragon` (not the Dragonlord).
* `overworld` - the overworld is split into an 8x8 grid of 15x15 tile areas;
  row 0 is the top of the map. Because of how the game stores this, **the
  overworld can only use zones 0-15**.
* `dungeons` - which zone each dungeon floor uses (0-19). In the original game
  Swamp Cave and the first floor of Mountain Cave share zone 19, and Garin's
  Grave 1 and Mountain Cave 2 share zone 14; here each floor can point at any
  zone, but floors pointing at the same zone share its enemies.
* Towns, the shrines, Tantegel's basement and Erdrick's Cave have no random
  encounters. Hauksness, Charlock (castle), and the Charlock throne room do.
* The Silver Harp summons a random enemy from the first 8 entries of zones 1
  and 2 (zone 1's five enemies and zone 2's first three).

### `stairs`

Only with the **Stair Shuffle** flag. Says where each staircase inside
Charlock, Mountain Cave, Garin's Grave and Erdrick's Cave leads. It is a list
of pairs of staircases; taking either staircase of a pair leads to the other,
so the hero can always go back the way they came.

```json
"stairs": [
  [{"map": "charlock", "x": 10, "y": 1}, {"map": "erdricks_cave_2", "x": 8, "y": 9}],
  [{"map": "charlock_cave_1", "x": 9, "y": 0}, {"map": "erdricks_cave_1", "x": 9, "y": 9}],
  ... 33 pairs ...
]
```

* These are the staircases Stair Shuffle can connect: every staircase in those
  dungeons except the ones leading outside or into Garinham. There are 66, so
  `stairs` has 33 pairs, and **every one of them must be in exactly one pair**.
  Up and down staircases can be connected any way, including two on the same
  floor. The original game's pairs are in `VANILLA_STAIRS` in
  `plando-web/js/dungeons.js`.
* Charlock's endless staircase loop on the 6th basement floor is removed by
  the randomizer, so it isn't one of them.
* With **Short Charlock**, entering Charlock leads straight to the throne room,
  whose staircase (`charlock_throne_room` (10, 29)) is removed. A staircase on
  Charlock's top floor, `charlock` (10, 19), takes its place.
* With Stair Shuffle on and no `stairs`, the staircases lead where they do in
  the original game. `stairs` without the flag is an error.
* Nothing checks that everything can be reached. The web app's Stairs tab
  warns about chests and the Dragonlord that can't be reached.
* Charlock's staircase behind the throne (`charlock` (10, 1)) is still hidden
  until the hero searches there.
* As with the randomizer's Stair Shuffle, Outside takes the hero back to where
  they last came in from the overworld.

### `princess`

Only with the **Random Princess Location** flag. Where Gwaelin is held:

```json
"princess": {"map": "garins_grave_3", "x": 6, "y": 15}
```

It must be one of the 13 places the randomizer's Random Princess Location can
put her (the table in `random_princess_location()` in `common/dwr.c`, also
`PRINCESS_SPOTS` in `plando-web/js/treasure.js`):

| Map | Princess | Door | Her guard | Extra wall |
|-----|----------|------|-----------|------------|
| `swamp_cave` (original) | (5, 18) | (5, 20) | (4, 14) | |
| `erdricks_cave_1` | (1, 9) | (1, 8) | (2, 8) | |
| `erdricks_cave_2` | (5, 4) | (5, 5) | (5, 6) | |
| `mountain_cave_1` | (8, 3) | (7, 3) | (5, 3) | |
| `mountain_cave_2` | (11, 10) | (11, 11) | (12, 11) | (10, 11) |
| `garins_grave_1` | (11, 12) | (12, 11) | (14, 12) | |
| `garins_grave_1` | (5, 17) | (7, 16) | (10, 16) | |
| `garins_grave_2` | (11, 6) | (11, 5) | (10, 4) | |
| `garins_grave_3` | (6, 15) | (8, 13) | (9, 16) | |
| `garins_grave_3` | (11, 17) | (12, 17) | (14, 17) | |
| `garins_grave_3` | (8, 7) | (8, 8) | (8, 10) | |
| `garins_grave_3` | (17, 4) | (19, 5) | (19, 7) | |
| `garins_grave_4` | (3, 3) | (3, 2) | (5, 1) | (2, 3) |

* As in the randomizer, the princess and the door in front of her are removed
  from the Swamp Cave and added at the new place, along with the extra wall
  if there is one. Her guard, the `swamp_cave` fixed encounter (see
  [`fixed_encounters`](#fixed_encounters)), moves to the tile in the table.
* With the flag on and no `princess`, she stays in the Swamp Cave. `princess`
  without the flag is an error.
* With **Stair Shuffle**, the web app warns if she can't be reached.

### `npcs`

```json
"npcs": {
  "vendors": {"kol_13": "cantlin_radishes", "cantlin_14": "kol_weapons"},
  "dragonlord": "kol_1",
  "dialog": {"101": "`Hello, {name}!\nWelcome to Kol.'"}
}
```

The web app's NPCs tab edits this section on maps of the towns.

**NPC names** are the NPC's area and its number there, counting the NPC tables
in the game's order (moving NPCs first): `tantegel_1`, ..., `kol_13`, ... The
areas are `tantegel`, `tantegel_throne_room`, `charlock_throne_room`, `kol`,
`brecconary`, `garinham`, `cantlin`, `rimuldar`, `tantegel_basement`,
`northern_shrine` and `southern_shrine`. The NPCs tab shows each NPC's name.

**`vendors`** does what Shuffle Vendors does: it says which NPC runs which of
the 17 vendors that flag moves around, plus Rimuldar's key shop, which the flag
never moves. Each vendor is named after the NPC who
runs it in the original game: `kol_weapons`, `brecconary_weapons`,
`garinham_weapons`, `cantlin_weapons_1`, `cantlin_weapons_2`,
`cantlin_weapons_3`, `rimuldar_weapons`, `kol_items`, `brecconary_items`,
`garinham_items`, `cantlin_items_1`, `cantlin_items_2`, `cantlin_keys`,
`rimuldar_keys`, `tantegel_keys`, `brecconary_fairy_water`, `cantlin_fairy_water` and
`cantlin_radishes`. Only the NPCs who run one of those in the original game can
be listed (NPCs left out keep their own), and every vendor must end up with
exactly one NPC. A weapon shop keeps its items (`shops.weapon_shops` uses the
original town's name).

**`dragonlord`** does what Disguised Dragonlord does, with the NPC chosen: that
NPC starts the final battle, and the Dragonlord in Charlock gives a hint about
where he is. The ROM then behaves as if the Disguised Dragonlord flag were on.
The same NPCs as in the randomizer can be chosen (including Gwaelin,
`tantegel_throne_room_5`); NPCs who give the Staff of Rain or make the Rainbow
Drop only with Open Charlock.

**`dialog`** replaces the game's dialog text. The keys are dialog numbers:
`(block - 1) * 16 + entry` for the game's 19 text blocks (0-297). An NPC that
only talks says dialog `control byte + 47`; one that asks a question says
`control byte + 47`, then `+ 52` for yes or `+ 57` for no. The text:

* letters, digits, space and `[ ] * > : = . , - ? ! ; ) ( `` ` `` as themselves
  (`` ` `` opens a quote);
* `'` is an apostrophe or a closing quote (the right one of the game's three
  is picked from the letters around it), and `.'` is one character;
* a line break (`\n`) starts a new line; the game wraps long lines itself;
* `{name}` (the hero's name), `{wait}` (wait for a button), `{item}`,
  `{amount}`, `{enemy}`, `{spell}`, `{points}`, and `{xx}` (2 hex digits) for
  any other byte.

No word can be longer than 23 letters. The game copies each word into a
small buffer without checking its length, so a longer word overwrites other
memory and the text goes wrong (it can carry on with earlier dialog). A word
runs up to a space, `.`, `,`, a closing quote, a line break or `{wait}`.
Opening quotes, apostrophes and other punctuation count as letters. The codes
count at their longest: `{name}` 8, `{amount}` 5, `{points}` 6 (it starts with
a space), and `{item}`, `{enemy}` and `{spell}` 10. Lines are about 21 letters
wide, so a word near the limit is split across two lines.

All of the text has to fit in the 15455 bytes the game has for it (each entry
also takes one byte for its end). The plando's text is written last, so it
replaces text that flags change (such as the disguised Dragonlord's hint).

### `music`

```json
"music": {
  "maps": {"overworld": "overworld", "tantegel": "castle", "kol": "town", ...},
  "battle": "battle",
  "dragonlord_battle": "dragonlord_battle",
  "after_inn": "town",
  "after_rescue": "dungeon_1",
  "after_return": "throne_room",
  "after_rainbow_bridge": "overworld",
  "flute": "original"
}
```

* `maps` sets the music of any of the maps (the map names used for chests,
  plus `overworld`).
* `battle` is the music of every battle except the Dragonlord's 2nd form
  (`dragonlord_battle`).
* After some jingles the game starts music of its own choosing, wherever the
  hero is: `after_inn` (after a night at an inn), `after_rescue` (after the
  princess is rescued; in the original game that's in the Swamp Cave),
  `after_return` (after she's brought to the King) and `after_rainbow_bridge`.
* Tracks: `silence`, `title`, `throne_room`, `castle`, `town`, `overworld`,
  `dungeon_1` to `dungeon_8` (the dungeon music, from the highest floor to the
  lowest), `battle`, `dragonlord_battle`, `ending`. The values above are the
  original game's.
* `flute` is the Fairy Flute's song, one of the randomizer's flute songs:
`original`, `megalovania_v2`, `imperial_march_v2`, `song_of_storms_v2`,
`flight_of_the_bumblebee`, `au_clair_de_la_lune`, `fur_elise`,
`sweet_child_o_mine`, `tetris`, `brahms_lullaby`, `flute_of_echoing`,
`gens_du_pays`, `histoire_sans_paroles`, `i_was_made_for_loving_you`,
`my_heart_will_go_on`, `still_alive_v2`, `final_fantasy_prelude`,
`final_fantasy_prelude_long_version`, `inspector_gadget`, `morning_mood`,
`call_to_the_cows`, `o_canada`, `star_spangled_banner`,
`a_nightmare_on_elm_street_intro`, `final_fantasy_fanfare`,
`mega_man_2_wily_map_v2`, `protomans_whistle`, `monopoly_intro`,
`zelda_2_flute`, `rygar`, `ace_attorney`, `cave_story`,
`cave_story_long_version`, `chrono_trigger`, `frere_jacques`, `indiana_jones`,
`la_ptite_vie`, `sea_of_stars_mountain_trail`, `shadows_theme`,
`to_be_with_you`, `twinkle_twinkle_little_star`, `waverace_64`,
`we_will_rock_you`, `zelda_1_flute`, `barbie_girl`, `blue_danube`,
`careless_whisper`, `chip_n_dale`, `duck_tales_intro`,
`duck_tales_moon_level`, `el_bimbo`, `super_mario_rpg_forest_maze`,
`frosty_the_snowman`, `happy_birthday_short_version`, `happy_birthday`,
`journey_to_silius_intro`, `la_marseillaise`, `marche_funebre`,
`pachelbels_canon`, `rudolph_the_red_nosed_reindeer`,
`ff6_searching_for_friends`, `when_the_saints_come_marching_in`,
`yankee_doodle`, `life_force`, `never_gonna_give_you_up`, `fort_boyard`,
`smurfs`, `smb1_fanfare`, `jurassic_park`.

The web app's Music tab makes random music the way the randomizer's Randomize
Music and Random Flute Song do.

### `town_entrances`

```json
"town_entrances": {"kol": {"x": 3, "y": 0}, "cantlin": {"x": 29, "y": 15}}
```

Where the hero appears when walking into a town from the overworld: `garinham`,
`kol`, `brecconary`, `rimuldar`, `hauksness` or `cantlin`. Each must be one of
the places the randomizer's Random Town Entrances can choose (the first is the
original game's):

| Town | Places |
|------|--------|
| `garinham` | (0, 14), (13, 19), (19, 12) |
| `kol` | (19, 23), (3, 0), (13, 0), (23, 8), (23, 16), (2, 23), (0, 9) |
| `brecconary` | (0, 15), (14, 0), (29, 14) |
| `rimuldar` | (29, 14), (0, 3), (29, 0), (29, 29), (0, 29) |
| `hauksness` | (0, 10), (0, 7), (0, 3), (3, 0), (7, 0), (15, 0), (18, 0), (19, 3), (19, 6), (19, 9), (19, 11), (19, 16), (19, 18), (16, 19), (12, 19), (9, 19), (7, 19), (2, 19), (1, 19), (0, 19), (0, 17) |
| `cantlin` | (15, 0), (25, 0), (29, 4), (29, 15), (29, 21), (20, 29), (9, 29), (0, 19), (0, 9), (0, 4) |

The web app shows them on the Stairs & Entrances tab.

### `flag_values`

```json
"flag_values": {"crit_chance": 8, "bonk_damage": 37, "max_keys": 4, "max_herbs": 0}
```

The numbers that the randomizer's random-valued flags would pick. Each is only
used when its flag is set; with the flag set and no number, the flag is off.

| Key | Flag | Values |
|-----|------|--------|
| `crit_chance` | Crit Chance "Random" | a 1 in 1, 2, 4, 8, 16 or 32 chance of an excellent move (the randomizer picks 1 in 2^k, k from 0 to 5) |
| `bonk_damage` | Bonk Damage "Random (0-80)" | 0-80 HP |
| `max_keys` | Random Key Carry | 1-9 Magic Keys (the randomizer picks 2-9, or more with some flags; the web app warns below that) |
| `max_herbs` | Random Herb Carry | 0-9 herbs |

## Flags

Flags use the randomizer's format and flag string. In a plando:

**Always off** (they randomize, or would replace data the plando file
dictates): Shuffle Chests, Random Chest Locations, Random Growth, Random Map,
Random Spells, Random Weapon Shops, Random Prices, Random XP Requirements, Heal/
Hurt Before More, Random Attack Patterns, Random Zones, Random
Enemy Stats, Random Enemy Drops, Consistent Stats, No Hurtmore, Big Swamp,
Rotate Dungeons, No Armor in Charlock, map size, Fast XP, Very Fast XP, Summer
Sale, Treasure Guards (choose them in `treasures` instead), Random Music and
Random Flute Music (choose them in [`music`](#music)), Only Healmore, Shuffle
Inn Prices and Shuffle Key Prices (choose them in [`shops`](#shops)), Shuffle
Vendors and Disguised Dragonlord (choose them in [`npcs`](#npcs) instead),
Level 1 Radiant, Level 1 Repel, Normalized XP/Gold, Random Spell Costs, Random
Town Entrances (choose them in [`town_entrances`](#town_entrances)).

The web app's random buttons make what most of these flags would make (see
[The web app](#the-web-app)), and put it in the file.

**Dragonlord Can't Run** (byte 12, `0x01`; plando only, on by default): neither
of the Dragonlord's forms can run away from battle. His 2nd form running away
breaks the game; his 1st form running away doesn't (talk to him to fight him
again), but it's annoying.
Enemies run (1 time in 4) when half the hero's strength is at least their
strength, so this only matters if the Dragonlord's strength is lowered. With it
off, the web app warns when the hero's strength at level 30 is high enough.

**"Maybe" and "one of the above" settings** count as random, so dwplando
treats them as off. The web app keeps them (and those in pasted flag strings)
and won't generate a ROM until its Roll button (Settings & Flags tab) decides
them the way the randomizer does when it makes a seed. The result is in the
file, so everyone who uses it gets the same game. Rolling "Random (1-2000 G)"
gold chest contents gives every gold chest without its own amount the same
random amount (see [`treasures`](#treasures)) and sets the flag back to its
default.

**Random-valued settings** (Crit Chance "Random", Bonk Damage "Random (0-80)",
Random Key Carry, Random Herb Carry) use their number in
[`flag_values`](#flag_values); without one they are off (crit chance as in the
original game). The web app rolls the number when the setting is chosen.

**Everything else works as usual**, e.g. fast text, speed hacks, menu wrap,
permanent torch/repel, repel in dungeons, Open Charlock, Short Charlock, Stair
Shuffle (see [`stairs`](#stairs)), Random Princess Location (see
[`princess`](#princess)), No
Keys, Return Escapes, Warp Whistle, build options, hints, sprites, and so on.
A few of these affect plando data the same way they do in the randomizer:

* **Open Charlock** removes the quest items (Silver Harp, Staff of Rain, Stones
  of Sunlight, Erdrick's Token) from chests and search spots and makes the
  `rainbow_bridge` tile a bridge.
* **Scaled Metal Slime XP** caps the metal slime's XP at 255.
* **Repel** keeps away enemies whose strength is low enough. Its table follows
  the plando's enemy strengths, as it does with the randomizer's Random Enemy
  Stats.
* **Cursed Princess** and **Three's Company** need cursed belts / Gwaelin's
  Love to be placed by the plando file.

## Notes for development

* The parser and all plando steps are in `common/plando.c`. Plando chest
  placement is in `common/chests.c` (`plando_place_chests()`), sharing the
  "Random Chest Locations" spot list.
* `apply_stuff_to_rom()` in `common/dwr.c` runs the same pipeline for both
  modes; each randomization step has a plando counterpart in an
  `if (plando) ... else ...` branch. Bringing a random flag back into plando
  mode means letting its randomization step run (after or instead of the
  plando step) and removing it from `plando_sanitize_flags()`.
* `plando-web/js/random.js` holds the web app's Random buttons: JavaScript
  ports of the randomizer's randomization steps (`randomize_growth()`,
  `shuffle_chests()`, `chaos_enemy_stats()`, ...), with the curve factors from
  `common/polyfit.c`. Keep them in step with the C code.
* The web app is plain JavaScript modules with no build step (other than
  compiling the C code). `plando-web/js/data.js` mirrors the name tables in
  `common/plando.c`, and `plando-web/js/mapencode.js` is a port of the map
  encoder used for the map size meter.
* `plando-web/js/dungeons.js` (the dungeon layouts and original staircase
  pairs used by the Stairs tab, plus the Hauksness and Swamp Cave layouts
  used by the Treasure tab) is generated by `tools/make_dungeon_data.py`
  from a ROM made with `plando/original_game.json`. The stairs themselves are
  connected by `plando_apply_stairs()`, called from `stair_shuffle()` in
  `common/stair_shuffle.c` in place of the random shuffle.
