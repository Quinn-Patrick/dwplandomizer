#!/usr/bin/env python3
"""
Exports a Dragon Warrior ROM to a plando file.

Works with the original (USA) ROM, with ROMs created by the randomizer and
with ROMs created from plando files. Exporting the original ROM gives a plando
file for the original game, which makes a good starting point for editing.

Usage: plando_export.py [--name NAME] [--flags FLAGS] <rom_file> [output.json]
"""

import argparse
import json
import sys

ROM_SIZE = 81936
EXPANDED_SIZE = ROM_SIZE + 0x10000

TILE_CHARS = "GDHMWBFSTCK=X"

LOCATIONS = [  # (json name, warp index)
    ("tantegel", 4), ("brecconary", 3), ("garinham", 0), ("kol", 2),
    ("rimuldar", 9), ("hauksness", 10), ("cantlin", 11), ("charlock", 6),
    ("northern_shrine", 1), ("southern_shrine", 12), ("swamp_cave_north", 5),
    ("swamp_cave_south", 7), ("mountain_cave", 8), ("erdricks_cave", 13),
    ("tantegel_basement", 17), ("garins_grave", 19),
]

MAP_NAMES = [
    None, "overworld", "charlock", "hauksness", "tantegel",
    "tantegel_throne_room", "charlock_throne_room", "kol", "brecconary",
    "garinham", "cantlin", "rimuldar", "tantegel_basement", "northern_shrine",
    "southern_shrine", "charlock_cave_1", "charlock_cave_2", "charlock_cave_3",
    "charlock_cave_4", "charlock_cave_5", "charlock_cave_6", "swamp_cave",
    "mountain_cave_1", "mountain_cave_2", "garins_grave_1", "garins_grave_2",
    "garins_grave_3", "garins_grave_4", "erdricks_cave_1", "erdricks_cave_2",
]

ITEM_NAMES = [
    "none", "erdricks_armor", "herb", "magic_key", "torch", "fairy_water",
    "wings", "dragons_scale", "fairy_flute", "fighters_ring", "erdricks_token",
    "gwaelins_love", "cursed_belt", "silver_harp", "death_necklace",
    "stones_of_sunlight", "staff_of_rain", "erdricks_sword", "gold",
]

ENEMY_NAMES = [
    "slime", "red_slime", "drakee", "ghost", "magician", "magidrakee",
    "scorpion", "druin", "poltergeist", "droll", "drakeema", "skeleton",
    "warlock", "metal_scorpion", "wolf", "wraith", "metal_slime", "specter",
    "wolflord", "druinlord", "drollmagi", "wyvern", "rogue_scorpion",
    "wraith_knight", "golem", "goldman", "knight", "magiwyvern",
    "demon_knight", "werewolf", "green_dragon", "starwyvern", "wizard",
    "axe_knight", "blue_dragon", "stoneman", "armored_knight", "red_dragon",
    "dragonlord_1", "dragonlord_2",
]

# map index for towns whose border follows the terrain they are placed on
TOWN_MAPS = {"tantegel": 4, "brecconary": 8, "garinham": 9, "kol": 7,
             "rimuldar": 11, "hauksness": 3, "cantlin": 10}
BORDER_NAMES = {0: "grass", 1: "desert", 2: "hills", 4: "brick", 6: "swamp",
                0xb: "forest", 0xf: "water", 0x10: "block", 0x12: "mountain"}

SPELL1_TYPES = ["sleep", "stopspell", "heal", "healmore"]
SPELL2_TYPES = ["hurt", "hurtmore", "fire_breath", "strong_fire_breath"]
SPELL_NAMES = ["heal", "hurt", "sleep", "radiant", "stopspell", "outside",
               "return", "repel", "healmore", "hurtmore"]

EQUIPMENT_NAMES = [
    "bamboo_pole", "club", "copper_sword", "hand_axe", "broad_sword",
    "flame_sword", "erdricks_sword", "clothes", "leather_armor", "chain_mail",
    "half_plate", "full_plate", "magic_armor", "erdricks_armor",
    "small_shield", "large_shield", "silver_shield",
]
SHOP_NAMES = ["kol", "brecconary", "garinham", "cantlin_1", "cantlin_2",
              "cantlin_3", "rimuldar"]
DUNGEON_ZONE_NAMES = [
    "charlock", "hauksness", "charlock_throne_room",
    "charlock_cave_1", "charlock_cave_2", "charlock_cave_3",
    "charlock_cave_4", "charlock_cave_5", "charlock_cave_6", "swamp_cave",
    "mountain_cave_1", "mountain_cave_2", "garins_grave_1", "garins_grave_2",
    "garins_grave_3", "garins_grave_4",
]
DUNGEON_ZONE_ADDRS = [0xcedd, 0xcee5, 0xceed] + list(range(0xf542, 0xf54f))


def load_rom(path):
    """Returns (content, is_original). content is the 64KB PRG ROM laid out
    the same way as the randomizer's rom->content."""
    data = open(path, "rb").read()
    if len(data) == ROM_SIZE:
        return data[0x10:], True
    if len(data) == EXPANDED_SIZE:
        # header, banks 0-2, 4 expansion banks, bank 3 + CHR
        return data[0x10:0x10 + 0xc000] + data[0x10 + 0xc000 + 0x10000:], False
    raise SystemExit("%s doesn't look like a Dragon Warrior ROM (size %d)"
                     % (path, len(data)))


def u16(rom, addr):
    return rom[addr] | (rom[addr + 1] << 8)


def decode_map(rom):
    pointers = [u16(rom, 0x2653 + 2 * y) for y in range(120)]
    tiles = [[0] * 120 for _ in range(120)]  # [y][x]
    for y in range(120):
        e = pointers[y] - 0x9d5d + 0x1d5d
        tile, count = rom[e] >> 4, rom[e] & 0xf
        for x in range(120):
            tiles[y][x] = tile
            if not count:
                e += 1
                tile, count = rom[e] >> 4, rom[e] & 0xf
            else:
                count -= 1
    rows = []
    for y in range(120):
        row = ""
        for x in range(120):
            t = tiles[y][x]
            if t >= len(TILE_CHARS):
                raise SystemExit("Unknown overworld tile %d at (%d, %d)"
                                 % (t, x, y))
            row += TILE_CHARS[t]
        rows.append(row)
    return rows


def export_world(rom, original):
    world = {"tiles": decode_map(rom)}
    locations = {}
    for name, warp in LOCATIONS:
        m, x, y = rom[0xf3c8 + warp * 3: 0xf3c8 + warp * 3 + 3]
        if m == 1:
            locations[name] = {"x": x, "y": y}
            if name in TOWN_MAPS:
                border = rom[0x1a + 5 * TOWN_MAPS[name] + 4]
                if border in BORDER_NAMES:
                    locations[name]["border"] = BORDER_NAMES[border]
        elif m == 4:
            locations[name] = "inside_tantegel"
        elif m == 9:
            locations[name] = "inside_garinham"
        else:
            raise SystemExit("Unexpected entrance for %s on map %d"
                             % (name, m))
    world["locations"] = locations
    world["charlock_structure"] = False
    world["rainbow_drop"] = {"x": rom[0xde8b + 9], "y": rom[0xde8b + 15]}
    world["rainbow_bridge"] = {"x": rom[0x2c3b + 9], "y": rom[0x2c3b + 15]}
    world["return_point"] = {"x": rom[0xdb01 + 4], "y": rom[0xdb01 + 12]}
    if original:
        world["search_spot"] = {"x": 83, "y": 113}
    else:
        world["search_spot"] = {"x": rom[0xe136 + 3], "y": rom[0xe136 + 6]}
    return world


def export_treasures(rom, original):
    chests = []
    for i in range(31):
        m, x, y, item = rom[0x5dcd + 4 * i: 0x5dcd + 4 * i + 4]
        if m == 0:
            continue  # unused chest
        if original:
            # The same changes the randomizer makes when chests aren't
            # shuffled: all gold chests are the same, the tablet becomes a
            # dragon's scale.
            if 0x12 <= item <= 0x16:
                item = 18
            elif item == 0x17:
                item = 7
        chests.append({"map": MAP_NAMES[m], "x": x, "y": y,
                       "item": ITEM_NAMES[item]})
    if original:
        search = ["erdricks_token", "fairy_flute", "erdricks_armor"]
    else:
        search = [ITEM_NAMES[rom[0xe136 + 9 + i]] for i in range(3)]
    return {
        "chests": chests,
        "search": {"overworld": search[0], "kol": search[1],
                   "hauksness": search[2]},
    }


def export_enemies(rom, original):
    enemies = {}
    for i, name in enumerate(ENEMY_NAMES):
        e = rom[0x5e4b + 16 * i: 0x5e4b + 16 * i + 16]
        if original:
            xp, gold = e[6], e[7]
        else:
            xp, gold = e[6] | (e[7] << 8), e[8] | (e[9] << 8)
        p = e[3]
        enemies[name] = {
            "hp": e[2], "str": e[0], "agi": e[1], "xp": xp, "gold": gold,
            "sleep_resist": e[4] >> 4, "stopspell_resist": e[4] & 0xf,
            "hurt_resist": e[5] >> 4, "dodge": e[5] & 0xf,
            "spell1": {"type": SPELL1_TYPES[p >> 6],
                       "chance": ((p >> 4) & 3) * 25},
            "spell2": {"type": SPELL2_TYPES[(p >> 2) & 3],
                       "chance": (p & 3) * 25},
        }
    return enemies


def export_spikes(rom, original):
    if original:
        monsters = [33, 30, 24]  # axe knight, green dragon, golem
    else:
        monsters = [rom[0xcd7a + 32 + i] for i in range(3)]
    return {"hauksness": ENEMY_NAMES[monsters[0]],
            "swamp_cave": ENEMY_NAMES[monsters[1]],
            "charlock_throne_room": ENEMY_NAMES[monsters[2]]}


def export_player(rom):
    stats = [rom[0x60cd + 6 * i: 0x60cd + 6 * i + 6] for i in range(30)]
    keys = ["str", "agi", "hp", "mp"]
    base = {k: stats[0][j] for j, k in enumerate(keys)}
    gains = []
    for i in range(1, 30):
        gain = {}
        for j, k in enumerate(keys):
            d = stats[i][j] - stats[i - 1][j]
            if d < 0:
                print("Warning: %s goes down at level %d. Using a gain of 0."
                      % (k, i + 1), file=sys.stderr)
                d = 0
            gain[k] = d
        gains.append(gain)
    spells = {}
    for s, name in enumerate(SPELL_NAMES):
        bit = 1 << ((s + 8) % 16)
        level = 0
        for i in range(30):
            if (stats[i][4] | (stats[i][5] << 8)) & bit:
                level = i + 1
                break
        spells[name] = level
    return {
        "base_stats": base,
        "stat_gains": gains,
        "xp": [u16(rom, 0xf35b + 2 * i) for i in range(1, 30)],
        "spells": spells,
        "spell_costs": {n: rom[0x1d53 + i] for i, n in enumerate(SPELL_NAMES)},
    }


def export_shops(rom):
    shops = {}
    p = 0x1991
    for name in SHOP_NAMES:
        items = []
        while rom[p] != 0xfd:
            items.append(EQUIPMENT_NAMES[rom[p]])
            p += 1
        p += 1
        shops[name] = items
    prices = {n: u16(rom, 0x1947 + 2 * i)
              for i, n in enumerate(EQUIPMENT_NAMES)}
    return {"weapon_shops": shops, "prices": prices}


def export_encounters(rom):
    zones = [[ENEMY_NAMES[rom[0xf54f + z * 5 + i]] for i in range(5)]
             for z in range(20)]
    overworld = []
    for row in range(8):
        r = []
        for col in range(8):
            index = col + 8 * row
            b = rom[0xf522 + index // 2]
            r.append(b & 0xf if index & 1 else b >> 4)
        overworld.append(r)
    dungeons = {n: rom[a] for n, a in zip(DUNGEON_ZONE_NAMES,
                                         DUNGEON_ZONE_ADDRS)}
    return {"zones": zones, "overworld": overworld, "dungeons": dungeons}


def export(path, name=None, flags=None):
    rom, original = load_rom(path)
    plando = {
        "format": "dwr-plando",
        "version": 1,
        "name": name or ("Original Game" if original else "Exported"),
    }
    if flags:
        plando["flags"] = flags
    plando["world"] = export_world(rom, original)
    plando["treasures"] = export_treasures(rom, original)
    plando["player"] = export_player(rom)
    plando["shops"] = export_shops(rom)
    plando["enemies"] = export_enemies(rom, original)
    plando["fixed_encounters"] = export_spikes(rom, original)
    plando["encounters"] = export_encounters(rom)
    return plando


def to_json(value, indent=0):
    """JSON with short arrays/objects kept on one line, for readability."""
    flat = json.dumps(value)
    if len(flat) + indent <= 78 or not isinstance(value, (list, dict)):
        return flat
    pad = " " * (indent + 2)
    if isinstance(value, list):
        if value and all(isinstance(v, str) and len(v) > 60 for v in value):
            # map rows: one per line
            inner = (",\n" + pad).join(json.dumps(v) for v in value)
        else:
            inner = (",\n" + pad).join(to_json(v, indent + 2) for v in value)
        return "[\n" + pad + inner + "\n" + " " * indent + "]"
    inner = (",\n" + pad).join(
        json.dumps(k) + ": " + to_json(v, indent + 2) for k, v in value.items())
    return "{\n" + pad + inner + "\n" + " " * indent + "}"


def main():
    parser = argparse.ArgumentParser(description=__doc__.strip().split("\n")[0])
    parser.add_argument("rom")
    parser.add_argument("output", nargs="?", help="output file (default: "
                        "print to the screen)")
    parser.add_argument("--name", help="name of the plando")
    parser.add_argument("--flags", help="flags to store in the plando file")
    args = parser.parse_args()

    text = to_json(export(args.rom, args.name, args.flags)) + "\n"
    if args.output:
        with open(args.output, "w", newline="\n") as f:
            f.write(text)
    else:
        sys.stdout.write(text)


if __name__ == "__main__":
    main()
