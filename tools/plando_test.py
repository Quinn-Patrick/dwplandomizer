#!/usr/bin/env python3
"""
Tests for plando support.

Usage: plando_test.py <dwplando binary> <original rom>

Checks that:
  * plando/original_game.json produces the same game as an empty plando file
    (same checksum), i.e. the file really describes the original game
  * generating is deterministic
  * changing a value changes the game
  * a set of invalid plando files are rejected
"""

import copy
import glob
import json
import os
import re
import subprocess
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
ORIGINAL = os.path.join(HERE, "..", "plando", "original_game.json")
SHOPS = ["kol", "brecconary", "garinham", "cantlin_1", "cantlin_2",
         "cantlin_3", "rimuldar"]
B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567"
DEFAULT_FLAGS = "IVIAAVCEKACAAAAAAAAAAEAUAAQBAAAAABYCAAAA"


def flags_with(byte, mask, value, flags=DEFAULT_FLAGS):
    """Returns a flag string with some bits changed"""
    bits = "".join(format(B32.index(c), "05b") for c in flags)
    data = [int(bits[i:i + 8], 2) for i in range(0, 200, 8)]
    data[byte] = (data[byte] & ~mask) | value
    bits = "".join(format(b, "08b") for b in data)
    return "".join(B32[int(bits[i:i + 5], 2)] for i in range(0, 200, 5))


NO_NECKLACE = flags_with(3, 0x30, 0)          # Enable Death Necklace off
MAGIC_HERBS = flags_with(16, 0x03, 0x01)      # Magic Herbs on
STAIRS = flags_with(2, 0x0c, 0x04)            # Stair Shuffle on
SHORT_STAIRS = flags_with(7, 0x03, 0x01, STAIRS)  # ... and Short Charlock
DL_NO_RUN = flags_with(12, 0x03, 0x01)        # the plando's default flags
PRINCESS = flags_with(21, 0x03, 0x01)         # Random Princess Location on


def vanilla_stairs():
    """The original game's staircase pairs, from the web editor's data"""
    text = open(os.path.join(HERE, "..", "plando-web", "js", "dungeons.js")).read()
    return json.loads(text.split("VANILLA_STAIRS = ", 1)[1].rsplit(";", 1)[0])


def with_stairs(base, stairs, flags=STAIRS):
    p = copy.deepcopy(base)
    p["flags"] = flags
    if stairs is not None:
        p["stairs"] = stairs
    return p


def with_stats(base, flags=None, **stats):
    """A plando with level 1 stats set and no growth"""
    p = copy.deepcopy(base)
    p["player"]["base_stats"].update(stats)
    for g in p["player"]["stat_gains"]:
        for k in stats:
            g[k] = 0
    if flags:
        p["flags"] = flags
    return p


def generate(binary, rom, plando, tmp):
    """Runs dwplando. Returns (returncode, output, checksum, rom bytes)."""
    plando_file = os.path.join(tmp, "test.json")
    with open(plando_file, "w") as f:
        json.dump(plando, f)
    outdir = tempfile.mkdtemp(dir=tmp)
    proc = subprocess.run([binary, rom, plando_file, outdir],
                          stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                          universal_newlines=True)
    m = re.search(r"^Checksum: ([0-9a-f]+)", proc.stdout, re.M)
    roms = glob.glob(os.path.join(outdir, "*.nes"))
    data = open(roms[0], "rb").read() if roms else None
    return proc.returncode, proc.stdout, m.group(1) if m else None, data


def main():
    if len(sys.argv) != 3:
        print(__doc__)
        return 2
    binary, rom = sys.argv[1], sys.argv[2]
    base = json.load(open(ORIGINAL))
    failures = 0

    def check(name, cond, detail=""):
        nonlocal failures
        print(("ok   " if cond else "FAIL ") + name)
        if not cond:
            failures += 1
            if detail:
                print("    " + detail[-2000:].replace("\n", "\n    "))

    with tempfile.TemporaryDirectory() as tmp:
        code, out, full_crc, full_rom = generate(binary, rom, base, tmp)
        check("original_game.json generates a ROM", code == 0 and full_rom, out)
        code, out, empty_crc, _ = generate(binary, rom, {"name": "Test"}, tmp)
        check("an empty plando generates a ROM", code == 0, out)
        check("original_game.json matches the original game (same checksum)",
              full_crc and full_crc == empty_crc, f"{full_crc} != {empty_crc}")
        _, _, _, again = generate(binary, rom, base, tmp)
        check("generation is deterministic", again == full_rom)

        # every section of the file has an effect
        changes = {
            "world": lambda p: (p["world"]["locations"].update(kol={"x": 60, "y": 30}),
                                p["world"]["tiles"].__setitem__(10, p["world"]["tiles"][10][:104] + "F"
                                                                 + p["world"]["tiles"][10][105:])),
            "treasures": lambda p: p["treasures"]["chests"][0].update(item="herb"),
            "search": lambda p: p["treasures"]["search"].update(kol="none"),
            "player": lambda p: p["player"]["stat_gains"][3].update(hp=9),
            "xp": lambda p: p["player"]["xp"].__setitem__(5, 300),
            "spells": lambda p: p["player"]["spells"].update(hurtmore=0),
            "spell_costs": lambda p: p["player"]["spell_costs"].update(heal=1),
            "shops": lambda p: p["shops"]["weapon_shops"].update(kol=["club"]),
            "prices": lambda p: p["shops"]["prices"].update(club=1),
            "enemies": lambda p: p["enemies"]["slime"].update(xp=500),
            "fixed_encounters": lambda p: p["fixed_encounters"].update(hauksness="slime"),
            "zones": lambda p: p["encounters"]["zones"][0].__setitem__(0, "golem"),
            "overworld zones": lambda p: p["encounters"]["overworld"][0].__setitem__(0, 9),
            "dungeon zones": lambda p: p["encounters"]["dungeons"].update(hauksness=3),
        }
        for name, change in changes.items():
            p = copy.deepcopy(base)
            change(p)
            code, out, crc, _ = generate(binary, rom, p, tmp)
            check(f"changing {name} changes the game", code == 0 and crc and crc != full_crc, out)

        # invalid files must be rejected
        bad = []
        p = copy.deepcopy(base)
        p["enemies"]["slime"]["hp"] = 300
        bad.append(("enemy hp out of range", p))
        p = copy.deepcopy(base)
        p["world"]["tiles"][0] = "?" + p["world"]["tiles"][0][1:]
        bad.append(("invalid tile", p))
        p = copy.deepcopy(base)
        p["world"]["tiles"][0] = "T" + p["world"]["tiles"][0][1:]
        bad.append(("town tile without a location", p))
        p = copy.deepcopy(base)
        p["world"]["tiles"] = ["".join("GF"[(x + y) % 2] for x in range(120))
                               for y in range(120)]
        bad.append(("map too large to encode", p))
        p = copy.deepcopy(base)
        p["treasures"]["chests"][0]["x"] = 50
        bad.append(("invalid chest location", p))
        p = copy.deepcopy(base)
        p["treasures"]["chests"][1].update(x=1, y=1, map="garins_grave_3")
        bad.append(("duplicate chest coordinates", p))
        p = copy.deepcopy(base)
        p["world"]["locations"]["garins_grave"] = {"x": 10, "y": 10}
        bad.append(("nothing inside garinham", p))
        p = copy.deepcopy(base)
        p["player"]["stat_gains"][5]["hp"] = 250
        bad.append(("stats over 255", p))
        p = copy.deepcopy(base)
        p["shops"]["weapon_shops"] = {
            s: ["bamboo_pole", "club", "copper_sword", "hand_axe",
                "broad_sword", "flame_sword", "clothes"] for s in SHOPS}
        bad.append(("too many shop items", p))
        p = copy.deepcopy(base)
        p["encounters"]["overworld"][0][0] = 16
        bad.append(("overworld zone > 15", p))
        p = copy.deepcopy(base)
        p["typo"] = True
        bad.append(("unknown key", p))
        # stats that would overflow in game (see plando_stat_limits())
        bad.append(("strength 203 (attack overflows with the Death Necklace)", with_stats(base, str=203)))
        bad.append(("strength 213 (attack overflows)", with_stats(base, NO_NECKLACE, str=213)))
        bad.append(("max HP 226 (herbs overflow)", with_stats(base, hp=226)))
        bad.append(("max MP 226 with Magic Herbs", with_stats(base, MAGIC_HERBS, mp=226)))
        p = with_stats(base, hp=200)
        p["player"]["stat_gains"][28]["hp"] = 26
        bad.append(("max HP over 225 only at level 30", p))
        for name, plando in bad:
            code, out, crc, made = generate(binary, rom, plando, tmp)
            check(f"rejected: {name}", code != 0 and not made, out)

        # stairs
        van = vanilla_stairs()
        swapped = copy.deepcopy(van)
        # Charlock's first staircase leads to Erdrick's Cave & vice versa
        swapped[0][1], swapped[-1][1] = swapped[-1][1], swapped[0][1]
        throne = {"map": "charlock_throne_room", "x": 10, "y": 29}
        top = {"map": "charlock", "x": 10, "y": 19}
        short = json.loads(json.dumps(van).replace(json.dumps(throne), json.dumps(top)))
        _, out, flag_crc, _ = generate(binary, rom, with_stairs(base, None), tmp)
        _, out2, van_crc, _ = generate(binary, rom, with_stairs(base, van), tmp)
        check("stair shuffle with the original stairs generates a ROM", van_crc, out2)
        check("leaving \"stairs\" out keeps the original stairs", flag_crc == van_crc, out)
        code, out, crc, made = generate(binary, rom, with_stairs(base, swapped), tmp)
        check("changing stairs changes the game", code == 0 and crc and crc != van_crc, out)
        if made:
            content = made[16:16 + 0xc000] + made[16 + 0x1c000:]
            warps = [tuple(content[a + 3 * i:a + 3 * i + 3]) for a in (0xf3c8, 0xf461) for i in range(51)]
            check("the stairs are connected as in the file",
                  any(warps[i] == (2, 10, 1) and warps[(i + 51) % 102] == (29, 8, 9) for i in range(102)),
                  str(warps))
        code, out, crc, made = generate(binary, rom, with_stairs(base, short, SHORT_STAIRS), tmp)
        check("accepted: stairs with Short Charlock", code == 0 and made, out)
        bad_stairs = [
            ("stairs without the Stair Shuffle flag", with_stairs(base, van, DEFAULT_FLAGS)),
            ("a missing staircase pair", with_stairs(base, van[1:])),
            ("a staircase used twice", with_stairs(base, van[:-1] + [[van[0][0], van[-1][1]]])),
            ("a staircase that doesn't exist",
             with_stairs(base, van[:-1] + [[van[-1][0], {"map": "erdricks_cave_2", "x": 1, "y": 1}]])),
            ("the throne room staircase with Short Charlock", with_stairs(base, van, SHORT_STAIRS)),
            ("Charlock's (10, 19) without Short Charlock", with_stairs(base, short)),
        ]
        for name, plando in bad_stairs:
            code, out, crc, made = generate(binary, rom, plando, tmp)
            check(f"rejected: {name}", code != 0 and not made, out)

        # Random Princess Location: the file decides where Gwaelin is
        def dungeon_tile(content, index, x, y):
            meta = content[0x1a + 5 * index:0x1a + 5 * index + 5]
            ptr = ((meta[0] | meta[1] << 8) & 0x7fff) + y * ((meta[2] + 1) // 2) + x // 2
            b = content[ptr]
            return (b >> 4 if x % 2 == 0 else b & 15) & 7

        def with_princess(princess, flags=PRINCESS):
            p = copy.deepcopy(base)
            p["flags"] = flags
            if princess is not None:
                p["princess"] = princess
            return p
        _, out, none_crc, _ = generate(binary, rom, with_princess(None), tmp)
        _, out2, swamp_crc, _ = generate(binary, rom, with_princess({"map": "swamp_cave", "x": 5, "y": 18}), tmp)
        check("the princess in the Swamp Cave generates a ROM", swamp_crc, out2)
        check("leaving \"princess\" out keeps her in the Swamp Cave", none_crc == swamp_crc, out)
        code, out, crc, made = generate(binary, rom, with_princess({"map": "garins_grave_3", "x": 6, "y": 15}), tmp)
        check("moving the princess changes the game", code == 0 and crc and crc != swamp_crc, out)
        if made:
            c = made[16:16 + 0xc000] + made[16 + 0x1c000:]
            spike = tuple(c[0xcd7a + 8 * f + 1] for f in range(3))
            check("the princess and her guard are where the file says",
                  dungeon_tile(c, 26, 6, 15) == 6 and dungeon_tile(c, 26, 8, 13) == 5
                  and dungeon_tile(c, 21, 5, 18) == 2 and dungeon_tile(c, 21, 5, 20) == 2
                  and spike == (26, 9, 16),
                  f"tiles {dungeon_tile(c, 26, 6, 15)} {dungeon_tile(c, 26, 8, 13)} "
                  f"{dungeon_tile(c, 21, 5, 18)} {dungeon_tile(c, 21, 5, 20)} spike {spike}")
        code, out, crc, made = generate(binary, rom, with_princess({"map": "garins_grave_4", "x": 3, "y": 3}), tmp)
        if made:
            c = made[16:16 + 0xc000] + made[16 + 0x1c000:]
            check("a princess spot's extra wall is added", dungeon_tile(c, 27, 2, 3) == 0, out)
        else:
            check("a princess spot's extra wall is added", False, out)
        maybe = flags_with(21, 0x03, 0x02)
        _, out, maybe_crc, _ = generate(binary, rom, with_princess(None, maybe), tmp)
        _, out2, off_crc, _ = generate(binary, rom, with_princess(None, DEFAULT_FLAGS), tmp)
        check("\"maybe\" Random Princess Location counts as off", maybe_crc == off_crc, out)
        bad_princess = [
            ("a princess without the Random Princess Location flag",
             with_princess({"map": "garins_grave_3", "x": 6, "y": 15}, DEFAULT_FLAGS)),
            ("a princess somewhere she can't be", with_princess({"map": "garins_grave_3", "x": 6, "y": 14})),
            ("a princess on an unknown map", with_princess({"map": "the_moon", "x": 6, "y": 15})),
        ]
        for name, plando in bad_princess:
            code, out, crc, made = generate(binary, rom, plando, tmp)
            check(f"rejected: {name}", code != 0 and not made, out)

        # Dragonlord Can't Run: on by default, hooks the enemy run check
        def run_check(made):
            content = made[16:16 + 0xc000] + made[16 + 0x1c000:]
            return content, content[0xefba:0xefbd]
        content, hook = run_check(full_rom)
        target = hook[1] | hook[2] << 8
        check("Dragonlord Can't Run is on by default", hook[0] == 0x20
              and content[target:target + 15] == bytes([0xcd, 0, 1, 0x90, 8, 0xa5, 0xe0, 0xc9, 0x26,
                                                        0xb0, 2, 0x38, 0x60, 0x18, 0x60]), hook.hex())
        p = copy.deepcopy(base)
        p["flags"] = DEFAULT_FLAGS
        code, out, crc, made = generate(binary, rom, p, tmp)
        check("Dragonlord Can't Run can be turned off",
              code == 0 and made and run_check(made)[1] == bytes([0xcd, 0, 1]), out)
        p["flags"] = flags_with(6, 0x30, 0x10, DL_NO_RUN)    # + Scared Metal Slimes
        code, out, crc, made = generate(binary, rom, p, tmp)
        if made:
            content, hook = run_check(made)
            target = hook[1] | hook[2] << 8
            check("Dragonlord Can't Run keeps Scared Metal Slimes", hook[0] == 0x20
                  and content[target:target + 23] == bytes([0xcd, 0, 1, 0x90, 8, 0xa5, 0xe0, 0xc9, 0x26,
                      0xb0, 10, 0x38, 0x60, 0xa5, 0xe0, 0xc9, 0x10, 0xd0, 2, 0x38, 0x60, 0x18, 0x60]),
                  hook.hex())
        else:
            check("Dragonlord Can't Run keeps Scared Metal Slimes", False, out)

        # NPCs
        def rom_content(made):
            return made[16:16 + 0xc000] + made[16 + 0x1c000:]

        def rom_npcs(content):
            """{area: [(x, y, ctrl)]} from the NPC tables"""
            out = {}
            for i in range(24):
                a = content[0x1734 + 2 * i] | content[0x1735 + 2 * i] << 8
                a -= 0x8000
                while content[a] != 0xff:
                    out.setdefault(i % 12, []).append((content[a] & 31, content[a + 1] & 31, content[a + 2]))
                    a += 3
            return out

        def rom_dialog(content, n):
            b, e = divmod(n, 16)
            a = content[0x8002 + 2 * b] | content[0x8003 + 2 * b] << 8
            for _ in range(e):
                a = content.index(0xfc, a) + 1
            return content[a:content.index(0xfc, a)]

        base_content = rom_content(full_rom)
        p = copy.deepcopy(base)
        p["npcs"] = {"dialog": {"70": "`Hello, {name}.\nIt's 'tis Erdrick's.'{wait}"}}
        code, out, crc, made = generate(binary, rom, p, tmp)
        check("changing dialog changes the game", code == 0 and crc and crc != full_crc, out)
        if made:
            content = rom_content(made)
            want = bytes([0x50, 0x2b, 0x0e, 0x15, 0x15, 0x18, 0x48, 0x5f, 0xf8, 0x47, 0xfd, 0x2c, 0x1d, 0x53,
                          0x1c, 0x5f, 0x54, 0x1d, 0x12, 0x1c, 0x5f, 0x28, 0x1b, 0x0d, 0x1b, 0x12, 0x0c, 0x14,
                          0x53, 0x1c, 0x52, 0xfb])
            check("the dialog is in the ROM", rom_dialog(content, 70) == want, rom_dialog(content, 70).hex())
            same = all(rom_dialog(content, n) == rom_dialog(base_content, n) for n in range(298) if n != 70)
            check("the other dialog is unchanged", same)
        p = copy.deepcopy(base)
        p["npcs"] = {"vendors": {"kol_13": "cantlin_radishes", "cantlin_14": "kol_weapons"},
                     "dragonlord": "kol_1"}
        code, out, crc, made = generate(binary, rom, p, tmp)
        check("vendors and the Dragonlord can be chosen", code == 0 and made, out)
        if made:
            npcs = rom_npcs(rom_content(made))
            # Kol's weapon seller (22, 12) sells radishes, Cantlin's radish seller (2, 12) weapons
            check("the vendors moved", (22, 12, 0x45) in npcs[3] and (2, 12, 0x00) in npcs[6],
                  str(npcs.get(3)) + str(npcs.get(6)))
            check("the Dragonlord moved", any(n[2] == 0x70 for n in npcs[3])
                  and not any(n[2] == 0x70 for n in npcs[2]), str(npcs.get(2)))
        p["npcs"] = {"dragonlord": "tantegel_throne_room_5"}
        code, out, crc, made = generate(binary, rom, p, tmp)
        check("accepted: Gwaelin as the Dragonlord", code == 0 and made, out)
        bad_npcs = [
            ("a vendor sold twice", {"vendors": {"kol_13": "cantlin_radishes"}}),
            ("an NPC that isn't a vendor", {"vendors": {"kol_1": "kol_weapons"}}),
            ("an unknown vendor", {"vendors": {"kol_13": "kol_armor"}}),
            ("the king as the Dragonlord", {"dragonlord": "tantegel_throne_room_2"}),
            ("an unknown NPC as the Dragonlord", {"dragonlord": "kol_99"}),
            ("a character the game doesn't have", {"dialog": {"70": "50% off"}}),
            ("an unknown text code", {"dialog": {"70": "{hero}"}}),
            ("a dialog number out of range", {"dialog": {"298": "Hi"}}),
            ("too much dialog text", {"dialog": {str(n): "xxxxxxxxx " * 50 for n in range(40)}}),
            ("a word too long for the game", {"dialog": {"70": "`I AM IN PAIN " + "A" * 24 + ".'"}}),
            ("a long word with the hero's name", {"dialog": {"70": "{name}" + "s" * 16}}),
        ]
        p = copy.deepcopy(base)
        p["npcs"] = {"dialog": {"70": "`" + "A" * 22 + " {name}" + "s" * 15 + ". Experience{points}" + "B" * 17 + "'", "199": "Hi"}}
        code, out, crc, made = generate(binary, rom, p, tmp)
        check("accepted: words as long as the game allows", code == 0 and made, out)
        for name, npcs in bad_npcs:
            p = copy.deepcopy(base)
            p["npcs"] = npcs
            code, out, crc, made = generate(binary, rom, p, tmp)
            check(f"rejected: {name}", code != 0 and not made, out)

        # treasure guards
        guarded = copy.deepcopy(base)
        guarded["treasures"]["chests"][0]["guard"] = "golem"
        guarded["treasures"]["chests"][3]["guard"] = "red_dragon"
        guarded["treasures"]["search_guards"] = {"overworld": "slime", "kol": "wyvern"}
        code, out, crc, made = generate(binary, rom, guarded, tmp)
        check("treasure guards change the game", code == 0 and crc and crc != full_crc, out)
        if made:
            content = made[16:16 + 0xc000] + made[16 + 0x1c000:]
            t = 0xcd7a
            spikes = [tuple(content[t + 8 * f + i] for f in range(5)) for i in range(8)]
            chests = guarded["treasures"]["chests"]
            # search spots first, then chests (x, y, flag, monster)
            ok = spikes[3][1:] == (83, 113, 0x80, 0) and spikes[4][1:4] == (9, 6, 0x40) \
                and spikes[4][4] == 21 and spikes[3][4] == 0 \
                and spikes[5][1:3] == (chests[0]["x"], chests[0]["y"]) and spikes[5][4] == 24 \
                and spikes[6][1:3] == (chests[3]["x"], chests[3]["y"]) and spikes[6][4] == 37 \
                and spikes[7][0] == 0
            check("the guards are in the fixed encounter table", ok, str(spikes))
        bad_guards = []
        p = copy.deepcopy(base)
        for c in p["treasures"]["chests"][:6]:
            c["guard"] = "golem"
        bad_guards.append(("6 treasure guards", p))
        p = copy.deepcopy(base)
        p["treasures"]["search_guards"] = {"hauksness": "golem"}
        bad_guards.append(("a guard on the Hauksness search spot", p))
        p = copy.deepcopy(base)
        p["treasures"]["search"]["kol"] = "none"
        p["treasures"]["search_guards"] = {"kol": "golem"}
        bad_guards.append(("a guard on an empty search spot", p))
        p = copy.deepcopy(base)
        p["treasures"]["chests"][0]["guard"] = "dragonlord_1"
        bad_guards.append(("the Dragonlord as a guard", p))
        p = copy.deepcopy(base)
        p["treasures"]["chests"][0]["guard"] = "dragon"
        bad_guards.append(("an unknown guard monster", p))
        for name, plando in bad_guards:
            code, out, crc, made = generate(binary, rom, plando, tmp)
            check(f"rejected: {name}", code != 0 and not made, out)
        p = copy.deepcopy(base)
        for c in p["treasures"]["chests"][:5]:
            c["guard"] = "golem"
        code, out, crc, made = generate(binary, rom, p, tmp)
        check("accepted: 5 treasure guards", code == 0 and made, out)

        good = [
            ("strength 202 with the Death Necklace", with_stats(base, str=202)),
            ("strength 212 without the Death Necklace", with_stats(base, NO_NECKLACE, str=212)),
            ("max HP 225", with_stats(base, hp=225)),
            ("max MP 255 without Magic Herbs", with_stats(base, mp=255)),
            ("max MP 225 with Magic Herbs", with_stats(base, MAGIC_HERBS, mp=225)),
            ("agility 255", with_stats(base, agi=255)),
        ]
        for name, plando in good:
            code, out, crc, made = generate(binary, rom, plando, tmp)
            check(f"accepted: {name}", code == 0 and made, out)

    print("%d failure%s" % (failures, "" if failures == 1 else "s"))
    return 1 if failures else 0


if __name__ == "__main__":
    sys.exit(main())
