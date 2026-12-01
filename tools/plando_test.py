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
        for name, plando in bad:
            code, out, crc, made = generate(binary, rom, plando, tmp)
            check(f"rejected: {name}", code != 0 and not made, out)

    print("%d failure%s" % (failures, "" if failures == 1 else "s"))
    return 1 if failures else 0


if __name__ == "__main__":
    sys.exit(main())
