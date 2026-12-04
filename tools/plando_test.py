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


def run_6502(content, pc, stop, a=0, ram=None, x=0, limit=10000):
    """
    A tiny 6502 interpreter with just the instructions the gold chest code
    uses. Runs from pc until it reaches stop. Returns the zero page/RAM dict,
    with the X register under the key 'x'.
    """
    ram = dict(ram or {})
    rd = lambda addr: ram.get(addr, 0) if addr < 0x8000 else content[addr]
    c = 0
    stack = []
    for _ in range(limit):
        if pc == stop:
            ram['x'] = x
            return ram
        op = content[pc]
        b1 = content[pc + 1]
        w = b1 | content[pc + 2] << 8
        if op == 0x4c: pc = w; continue                        # jmp
        if op == 0x20: stack.append(pc + 3); pc = w; continue   # jsr
        if op == 0x60: pc = stack.pop(); continue               # rts
        if op == 0x38: c = 1; pc += 1; continue                 # sec
        if op == 0x18: c = 0; pc += 1; continue                 # clc
        if op == 0xaa: x = a; pc += 1; continue                 # tax
        if op == 0x8a: a = x; pc += 1; continue                 # txa
        if op == 0x48: stack.append(a); pc += 1; continue       # pha
        if op == 0x68: a = stack.pop(); pc += 1; continue       # pla
        if op == 0x0a: c = a >> 7; a = (a << 1) & 0xff; pc += 1; continue  # asl a
        if op == 0xe9:                                          # sbc #
            r = a - b1 - (1 - c); c = 1 if r >= 0 else 0; a = r & 0xff; pc += 2; continue
        if op in (0x69, 0x65):                                  # adc #, adc zp
            v = b1 if op == 0x69 else rd(b1)
            r = a + v + c; c = r >> 8; a = r & 0xff; pc += 2; continue
        if op == 0xa9: a = b1; pc += 2; continue                # lda #
        if op == 0xa5: a = rd(b1); pc += 2; continue            # lda zp
        if op == 0xbd: a = rd(w + x); pc += 3; continue         # lda abs,x
        if op == 0x85: ram[b1] = a; pc += 2; continue           # sta zp
        if op == 0x25: a &= rd(b1); pc += 2; continue           # and zp
        if op == 0x06:                                          # asl zp
            v = rd(b1) << 1; c = v >> 8; ram[b1] = v & 0xff; pc += 2; continue
        if op == 0x26:                                          # rol zp
            v = rd(b1) << 1 | c; c = v >> 8; ram[b1] = v & 0xff; pc += 2; continue
        if op in (0xd0, 0xf0):                                  # bne, beq (after lda)
            taken = (a != 0) == (op == 0xd0)
            pc += 2 + ((b1 ^ 0x80) - 0x80 if taken else 0); continue
        raise ValueError("opcode %02x at %04x" % (op, pc))
    raise ValueError("didn't reach %04x" % stop)


GOLD_ITEM = 0x12


def chest_gold(content, item, seeds=range(0, 65536, 97)):
    """The set of gold amounts the game can give for a chest item"""
    amounts = set()
    for s in seeds:
        ram = run_6502(content, 0xe337, 0xe377, a=item, ram={0x94: s & 0xff, 0x95: s >> 8, 0xde: item}, x=0xff)
        if ram['x'] != 0xff:
            raise ValueError("the gold code changed the X register (the game needs it kept)")
        if ram.get(0xde, GOLD_ITEM) != GOLD_ITEM:
            raise ValueError("the gold code left $de at %02x (the game needs the GOLD item)" % ram[0xde])
        amounts.add(ram[0] | ram[1] << 8)
    return amounts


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
        p["npcs"] = {"vendors": {"kol_13": "rimuldar_keys", "rimuldar_13": "kol_weapons"}}
        code, out, crc, made = generate(binary, rom, p, tmp)
        check("Rimuldar's key shop can be moved", code == 0 and made, out)
        if made:
            npcs = rom_npcs(rom_content(made))
            ctrls = {m: [n[2] for n in l] for m, l in npcs.items()}
            check("Rimuldar's key shop moved to Kol",
                  (22, 12, 0x0d) in npcs[3] and sum(c.count(0x0d) for c in ctrls.values()) == 1
                  and sum(c.count(0x00) for c in ctrls.values()) == 1, str(npcs.get(3)))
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

        # Repel's table follows enemy strength, as with random enemy stats
        p = copy.deepcopy(base)
        p["enemies"]["slime"]["str"] = 77
        p["enemies"]["red_dragon"]["str"] = 9
        code, out, crc, made = generate(binary, rom, p, tmp)
        if made:
            content = made[16:16 + 0xc000] + made[16 + 0x1c000:]
            full = full_rom[16:16 + 0xc000] + full_rom[16 + 0x1c000:]
            check("Repel's table follows enemy strength",
                  content[0xf4fa] == 77 and content[0xf4fa + 37] == 9
                  and content[0xf4fa + 1:0xf4fa + 37] == full[0xf4fa + 1:0xf4fa + 37],
                  str(list(content[0xf4fa:0xf4fa + 40])))
        else:
            check("Repel's table follows enemy strength", False, out)

        # gold chest amounts
        def chest_items(made):
            content = made[16:16 + 0xc000] + made[16 + 0x1c000:]
            return content, [content[0x5dcd + 4 * i + 3] for i in range(31)]
        content, items = chest_items(full_rom)
        check("gold chests use the flag's amount by default",
              items[0] == 0x12 and chest_gold(content, 0x12) == set(range(560, 816)),
              f"item {items[0]:#x}")
        p = copy.deepcopy(base)
        chests = p["treasures"]["chests"]
        check("the first four chests hold gold", all(c["item"] == "gold" for c in chests[:4]))
        chests[0]["gold"] = {"min": 6, "max": 13}
        chests[1]["gold"] = {"min": 120, "max": 120}
        chests[2]["gold"] = {"min": 6, "max": 13}
        chests[4]["gold"] = {"min": 65280, "max": 65535}
        code, out, crc, made = generate(binary, rom, p, tmp)
        check("chests with their own gold amounts generate a ROM", code == 0 and made, out)
        if made:
            content, items = chest_items(made)
            check("each gold amount gets its own chest item",
                  items[:5] == [0x13, 0x14, 0x13, 0x12, 0x15], str(items[:5]))
            amounts = {i: chest_gold(content, i) for i in (0x12, 0x13, 0x14, 0x15)}
            check("chests give the gold amounts the file says",
                  amounts[0x12] == set(range(560, 816)) and amounts[0x13] == set(range(6, 14))
                  and amounts[0x14] == {120} and amounts[0x15] == set(range(65280, 65536)),
                  str({k: (min(v), max(v), len(v)) for k, v in amounts.items()}))
        p["flags"] = flags_with(21, 0x1c, 0x04, DL_NO_RUN)    # Gold Chest Contents: 5-20
        code, out, crc, made = generate(binary, rom, p, tmp)
        if made:
            content, items = chest_items(made)
            check("other gold chests still follow the Gold Chest Contents flag",
                  chest_gold(content, 0x12) == set(range(5, 21)) and chest_gold(content, 0x13) == set(range(6, 14)),
                  str(sorted(chest_gold(content, 0x12))[:3]))
        else:
            check("other gold chests still follow the Gold Chest Contents flag", False, out)
        bad_gold = []
        for name, chest_no, gold in [
                ("a gold amount on a chest that isn't gold", 5, {"min": 6, "max": 13}),
                ("a gold amount with 9 possible values", 0, {"min": 6, "max": 14}),
                ("a gold amount with max below min", 0, {"min": 20, "max": 5}),
                ("a gold amount over 65535", 0, {"min": 65535, "max": 65536}),
                ("a gold amount without max", 0, {"min": 5})]:
            p = copy.deepcopy(base)
            p["treasures"]["chests"][chest_no]["gold"] = gold
            bad_gold.append((name, p))
        for name, plando in bad_gold:
            code, out, crc, made = generate(binary, rom, plando, tmp)
            check(f"rejected: {name}", code != 0 and not made, out)

        # search spot gold: its own amounts, and found only once
        SEARCH_JMP, SEARCH_ITEMS = 0xe12d, 0xe13f
        check("search spots are found by the original code",
              full_rom[16 + 0x1c000 + SEARCH_JMP - 0xc000:][:3] == bytes([0x4c, 0x24, 0xe2]))
        p = copy.deepcopy(base)
        p["treasures"]["search"]["overworld"] = "gold"
        p["treasures"]["search"]["kol"] = "gold"
        p["treasures"]["search_gold"] = {"kol": {"min": 1000, "max": 1000}}
        p["treasures"]["chests"][0]["gold"] = {"min": 6, "max": 13}
        code, out, crc, made = generate(binary, rom, p, tmp)
        check("search spots with gold generate a ROM", code == 0 and made, out)
        if made:
            content, items = chest_items(made)
            sitems = list(content[SEARCH_ITEMS:SEARCH_ITEMS + 3])
            check("a search spot's gold amount gets its own item",
                  sitems[:2] == [0x12, 0x14] and items[0] == 0x13, str(sitems))
            check("search spots give the gold amounts the file says",
                  chest_gold(content, 0x14) == {1000} and chest_gold(content, 0x12) == set(range(560, 816)))
            check("searching for gold goes through the find-once code",
                  content[SEARCH_JMP:SEARCH_JMP + 3] != bytes([0x4c, 0x24, 0xe2]))
        bad_search = [
            ("search gold on a spot without gold", {"kol": {"min": 1, "max": 1}}, None),
            ("search gold with 3 possible values", {"kol": {"min": 1, "max": 3}}, None),
            ("search gold on an unknown spot", {"tantegel": {"min": 1, "max": 1}}, None),
            # the game remembers found gold by x and y only
            ("a gold search spot at a chest's x and y", {}, True),
        ]
        for name, sg, clash in bad_search:
            p = copy.deepcopy(base)
            if name != "search gold on a spot without gold":
                p["treasures"]["search"]["kol"] = "gold"
            p["treasures"]["search_gold"] = sg
            if clash:
                c0 = p["treasures"]["chests"][0]
                p["treasures"]["search"]["overworld"] = "gold"
                p["world"]["search_spot"] = {"x": c0["x"], "y": c0["y"]}
            code, out, crc, made = generate(binary, rom, p, tmp)
            check(f"rejected: {name}", code != 0 and not made, out)

        # inn and key prices, music, town entrances
        def fixed(made, addr):
            return made[16 + 0x1c000 + addr - 0xc000]
        check("original inn and key prices",
              list(full_rom[16 + 0x198c:16 + 0x1991]) == [20, 6, 25, 100, 55]
              and list(full_rom[16 + 0x1989:16 + 0x198c]) == [98, 53, 85])
        p = copy.deepcopy(base)
        p["shops"]["inns"] = {"kol": 1, "brecconary": 2, "garinham": 3, "cantlin": 4, "rimuldar": 5}
        p["shops"]["keys"] = {"cantlin": 7, "rimuldar": 8, "tantegel": 9}
        p["music"] = {"maps": {"overworld": "battle", "charlock_cave_6": "silence"},
                      "battle": "town", "dragonlord_battle": "title", "after_inn": "ending",
                      "after_rescue": "dungeon_8", "after_return": "castle",
                      "after_rainbow_bridge": "throne_room", "flute": "tetris"}
        p["town_entrances"] = {"kol": {"x": 3, "y": 0}, "cantlin": {"x": 0, "y": 4}}
        code, out, crc, made = generate(binary, rom, p, tmp)
        check("inn & key prices, music and town entrances generate a ROM", code == 0 and made, out)
        if made:
            check("inn prices", list(made[16 + 0x198c:16 + 0x1991]) == [1, 2, 3, 4, 5])
            check("key prices (the Magic Key sells for half of Rimuldar's)",
                  list(made[16 + 0x1989:16 + 0x198c]) == [7, 8, 9] and made[16 + 0x196b] == 8)
            check("map music", made[16 + 0x31af] == 14 and made[16 + 0x31af + 19] == 0
                  and made[16 + 0x31af + 1:16 + 0x31af + 19] == full_rom[16 + 0x31af + 1:16 + 0x31af + 19])
            check("event music", [fixed(made, a) for a in (0xe4ec, 0xe4e8, 0xd8f7, 0xd0a0, 0xd49d, 0xdf01)]
                  == [4, 1, 16, 13, 3, 2])
            flute = made[16 + 0x4c9a:16 + 0x4c9a + 71]
            check("flute song", flute != full_rom[16 + 0x4c9a:16 + 0x4c9a + 71] and flute[:3] == b"\xf9\x0c\xff")
            check("town entrances", made[16 + 0x1914 + 2] == 2 and fixed(made, 0xf461 + 7) == 3
                  and fixed(made, 0xf461 + 8) == 0 and made[16 + 0x1914 + 11] == 1
                  and fixed(made, 0xf461 + 34) == 0 and fixed(made, 0xf461 + 35) == 4)
            check("other towns keep their entrances", made[16 + 0x1914] == full_rom[16 + 0x1914]
                  and fixed(made, 0xf461 + 1) == fixed(full_rom, 0xf461 + 1))
        bad = []
        for name, key, value in [
                ("an inn price of 0", "shops", {"inns": {"kol": 0}}),
                ("an inn price over 255", "shops", {"inns": {"kol": 256}}),
                ("an inn that doesn't exist", "shops", {"inns": {"tantegel": 5}}),
                ("a key shop that doesn't exist", "shops", {"keys": {"kol": 5}}),
                ("an unknown music track", "music", {"battle": "boss"}),
                ("music for an unknown map", "music", {"maps": {"tantegel_courtyard": "town"}}),
                ("an unknown flute song", "music", {"flute": "wonderwall"}),
                ("a town entrance Random Town Entrances can't use", "town_entrances", {"kol": {"x": 5, "y": 5}}),
                ("an entrance for Tantegel", "town_entrances", {"tantegel": {"x": 0, "y": 0}})]:
            p = copy.deepcopy(base)
            if key == "shops":
                p["shops"].update(value)
            else:
                p[key] = value
            bad.append((name, p))
        for name, plando in bad:
            code, out, crc, made = generate(binary, rom, plando, tmp)
            check(f"rejected: {name}", code != 0 and not made, out)

        # random map sizes
        def random_map(*options):
            path = os.path.join(tmp, "map.json")
            subprocess.run([binary, "--random-map", "12345", path, *options],
                           stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
            return json.load(open(path))["world"]["tiles"]
        land = [sum(ch != "W" for r in random_map(*o) for ch in r) for o in ((), ("small",), ("very_small",))]
        check("random maps: small and very small maps have less land", land[0] > land[1] > land[2] > 500, str(land))
        normal = sum(r.count("S") for r in random_map())
        swamp = sum(r.count("S") for r in random_map("big_swamp"))
        check("Big Swamp makes more swamp", swamp > 2 * normal, f"{normal} vs {swamp}")
        small = [sum(sum(ch != "W" for r in random_map(o) for ch in r) for _ in range(1))
                 for o in ("very_small", "tiny", "micro")]
        check("random maps: tiny and micro maps have even less land", small[0] > small[1] > small[2] > 300, str(small))
        for size in ("tiny", "micro"):
            random_map(size)
            p = copy.deepcopy(base)
            p["world"] = json.load(open(os.path.join(tmp, "map.json")))["world"]
            code, out, crc, made = generate(binary, rom, p, tmp)
            check(f"a {size} random map makes a ROM", code == 0 and made, out)

        # flag values: the numbers random-valued flags pick
        CRIT_RANDOM = flags_with(17, 0x70, 0x40)
        BONK_RANDOM = flags_with(18, 0xe0, 0xa0, CRIT_RANDOM)
        CARRY = flags_with(23, 0x0c, 0x04, flags_with(19, 0x03, 0x01, BONK_RANDOM))
        p = copy.deepcopy(base)
        p["flags"] = CARRY
        p["flag_values"] = {"crit_chance": 8, "bonk_damage": 37, "max_keys": 4, "max_herbs": 0}
        code, out, crc, made = generate(binary, rom, p, tmp)
        check("flag values make a ROM", code == 0 and made, out)
        if made:
            check("crit chance 1 in 8", fixed(made, 0xe625) == 7, fixed(made, 0xe625))
            check("bonk damage 37", b"\xa5\xc5\x38\xe9\x25\xb0\x02" in made
                  and made[16 + 0x31e9:16 + 0x31eb] == b"\xea\xea")
            check("4 keys at most", fixed(made, 0xd80e) == 4 and fixed(made, 0xe22d) == 4)
            check("no herbs", fixed(made, 0xd6fa) == 0 and fixed(made, 0xe249) == 0)
        p = copy.deepcopy(base)
        p["flags"] = CARRY
        code, out, crc, made = generate(binary, rom, p, tmp)
        check("random-valued flags without flag values make a ROM", code == 0 and made, out)
        if made:
            check("... and are off (crit chance as in the original game)", fixed(made, 0xe625) == fixed(full_rom, 0xe625)
                  and fixed(made, 0xd80e) == fixed(full_rom, 0xd80e) and fixed(made, 0xd6fa) == fixed(full_rom, 0xd6fa)
                  and made[16 + 0x31e9:16 + 0x31eb] == full_rom[16 + 0x31e9:16 + 0x31eb])
        p = copy.deepcopy(base)
        p["flag_values"] = {"max_keys": 3}
        code, out, crc, made = generate(binary, rom, p, tmp)
        check("a flag value without its flag is not used", code == 0 and made
              and fixed(made, 0xd80e) == fixed(full_rom, 0xd80e), out)
        for name, value in [("a crit chance that isn't a power of 2", {"crit_chance": 3}),
                            ("bonk damage over 80", {"bonk_damage": 81}),
                            ("a key carry of 0", {"max_keys": 0}),
                            ("a herb carry of 10", {"max_herbs": 10}),
                            ("an unknown flag value", {"max_gold": 5})]:
            p = copy.deepcopy(base)
            p["flags"] = CARRY
            p["flag_values"] = value
            code, out, crc, made = generate(binary, rom, p, tmp)
            check(f"rejected: {name}", code != 0 and not made, out)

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
