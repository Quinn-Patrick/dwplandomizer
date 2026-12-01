#!/usr/bin/env python3
"""
Tests for plando support.

For each ROM given, the ROM is exported to a plando file, a new ROM is made
from that plando file with dwplando, and the new ROM is exported again. Both
exports must match exactly. A few invalid plando files are also checked to
make sure they are rejected.

Usage: plando_test.py <dwplando binary> <original rom> [other roms...]

The other ROMs can be randomizer output, which tests a wide variety of data.
"""

import copy
import glob
import json
import os
import subprocess
import sys
import tempfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import plando_export  # noqa: E402


def diff(a, b, path=""):
    """Returns a list of differences between two plando dicts."""
    out = []
    if isinstance(a, dict) and isinstance(b, dict):
        for k in sorted(set(a) | set(b)):
            if not path and k in ("name", "flags"):
                continue
            if k not in a or k not in b:
                out.append("%s/%s is missing on one side" % (path, k))
            else:
                out += diff(a[k], b[k], "%s/%s" % (path, k))
    elif isinstance(a, list) and isinstance(b, list) and len(a) == len(b):
        for i, (x, y) in enumerate(zip(a, b)):
            out += diff(x, y, "%s[%d]" % (path, i))
    elif a != b:
        out.append("%s: %r != %r" % (path, a, b))
    return out


def generate(binary, rom, plando, tmp, flags=None):
    """Runs dwplando. Returns (returncode, output, rom path or None)."""
    plando_file = os.path.join(tmp, "test.json")
    with open(plando_file, "w") as f:
        json.dump(plando, f)
    outdir = os.path.join(tmp, "out")
    os.makedirs(outdir, exist_ok=True)
    for old in glob.glob(os.path.join(outdir, "*.nes")):
        os.remove(old)
    cmd = [binary]
    if flags:
        cmd += ["-f", flags]
    cmd += [rom, plando_file, outdir]
    proc = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                          universal_newlines=True)
    roms = glob.glob(os.path.join(outdir, "*.nes"))
    return proc.returncode, proc.stdout, roms[0] if roms else None


def main():
    if len(sys.argv) < 3:
        print(__doc__)
        return 2
    binary, original = sys.argv[1], sys.argv[2]
    failures = 0

    with tempfile.TemporaryDirectory() as tmp:
        # round trips
        for rom in sys.argv[2:]:
            plando = plando_export.export(rom, "Test")
            code, output, made = generate(binary, original, plando, tmp)
            if code or not made:
                print("FAIL round trip %s: dwplando failed\n%s" % (rom, output))
                failures += 1
                continue
            again = plando_export.export(made, "Test")
            problems = diff(plando, again)
            if problems:
                print("FAIL round trip %s:" % rom)
                for p in problems[:20]:
                    print("    " + p)
                failures += 1
            else:
                print("ok   round trip %s" % os.path.basename(rom))

        base = plando_export.export(original, "Test")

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
                "broad_sword", "flame_sword", "clothes"]
            for s in plando_export.SHOP_NAMES}
        bad.append(("too many shop items", p))
        p = copy.deepcopy(base)
        p["encounters"]["overworld"][0][0] = 16
        bad.append(("overworld zone > 15", p))
        p = copy.deepcopy(base)
        p["typo"] = True
        bad.append(("unknown key", p))
        for name, plando in bad:
            code, output, made = generate(binary, original, plando, tmp)
            if code == 0 or made:
                print("FAIL %s was accepted" % name)
                failures += 1
            else:
                print("ok   rejected: %s" % name)

        # partial files: only the listed parts change
        p = {"format": "dwr-plando", "version": 1, "name": "Partial",
             "enemies": {"dragonlord_2": {"hp": 1}},
             "player": {"xp": list(range(10, 300, 10))}}
        code, output, made = generate(binary, original, p, tmp)
        if code or not made:
            print("FAIL partial plando\n" + output)
            failures += 1
        else:
            got = plando_export.export(made, "Test")
            expect = copy.deepcopy(base)
            expect["enemies"]["dragonlord_2"]["hp"] = 1
            expect["player"]["xp"] = list(range(10, 300, 10))
            problems = diff(expect, got)
            if problems:
                print("FAIL partial plando:")
                for prob in problems[:20]:
                    print("    " + prob)
                failures += 1
            else:
                print("ok   partial plando")

    print("%d failure%s" % (failures, "" if failures == 1 else "s"))
    return 1 if failures else 0


if __name__ == "__main__":
    sys.exit(main())
