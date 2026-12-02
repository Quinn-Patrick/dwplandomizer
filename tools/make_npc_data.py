#!/usr/bin/env python3
"""
Writes plando-web/js/npcs.js: the town maps that have NPCs, the NPCs (in the
order the randomizer numbers them), and the game's dialog text.

Usage: make_npc_data.py <original rom> <plando rom> [output.js]

<original rom> is the original game (for the NPC tables, which the randomizer
reorders). <plando rom> should be made by dwplando from plando/original_game.json
with the default flags, so the maps and text have the randomizer's changes.

The text format (also used by plando files and common/plando.c):
  * letters, digits, space and  [ ] * > : = . , - ? ! ; ) ( `  as themselves
  * ' is an apostrophe or a closing quote (the game has 3 glyphs; the right
    one is picked from the letters around it) and .' is one glyph
  * a new line is a line break ($FD)
  * {name} {item} {amount} {enemy} {spell} {points} {wait} for the game's codes,
    and {xx} (2 hex digits) for any other byte
"""

import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "plando-web", "js", "npcs.js")

ALPHABET = ("0123456789abcdefghijklmnopqrstuvwxyz"
            "ABCDEFGHIJKLMNOPQRSTUVWXYZ")
PUNCT = {0x3e: "[", 0x3f: "]", 0x41: "*", 0x42: ">", 0x44: ":", 0x45: "=",
         0x47: ".", 0x48: ",", 0x49: "-", 0x4b: "?", 0x4c: "!", 0x4d: ";",
         0x4e: ")", 0x4f: "(", 0x50: "`", 0x5f: " "}
TOKENS = {0xf8: "name", 0xf7: "item", 0xf5: "amount", 0xf4: "enemy",
          0xf6: "spell", 0xf0: "points", 0xfb: "wait"}
APOSTROPHES = (0x40, 0x53, 0x54)   # closing quote, in a word, at a word start

TEXT_START = 0x8028
BLOCKS = 19
LAST_BLOCK_ENTRIES = 10            # block 19's last entries are not text

# areas of the NPC tables (the randomizer's order), with their map index
AREAS = [
    ("tantegel", "Tantegel Castle", 4), ("tantegel_throne_room", "Tantegel Throne Room", 5),
    ("charlock_throne_room", "Charlock Throne Room", 6), ("kol", "Kol", 7),
    ("brecconary", "Brecconary", 8), ("garinham", "Garinham", 9), ("cantlin", "Cantlin", 10),
    ("rimuldar", "Rimuldar", 11), ("tantegel_basement", "Tantegel Basement", 12),
    ("northern_shrine", "Northern Shrine", 13), ("southern_shrine", "Southern Shrine", 14),
    ("tantegel_after", "Tantegel (after the Dragonlord)", 4),
]


def decode(raw):
    out = ""
    for i, b in enumerate(raw):
        if b < 36 + 26:
            out += ALPHABET[b]
        elif b in PUNCT:
            out += PUNCT[b]
        elif b == 0x52:
            out += ".'"
        elif b in APOSTROPHES:
            out += "'"
        elif b == 0xfd:
            out += "\n"
        elif b in TOKENS:
            out += "{%s}" % TOKENS[b]
        else:
            out += "{%02x}" % b
    return out


def is_letter(ch):
    return ch.isalnum()


def encode(text):
    """The game's bytes for some text (see the module docs)"""
    rev = {v: k for k, v in PUNCT.items()}
    tok = {v: k for k, v in TOKENS.items()}
    out = []
    i = 0
    while i < len(text):
        ch = text[i]
        if ch == "{":
            end = text.index("}", i)
            name = text[i + 1:end]
            if name in tok:
                out.append(tok[name])
            else:
                out.append(int(name, 16))
            i = end + 1
            continue
        if ch == "." and text[i + 1:i + 2] == "'":
            out.append(0x52)
            i += 2
            continue
        if ch == "'":
            prev = text[i - 1] if i else ""
            nxt = text[i + 1] if i + 1 < len(text) else ""
            # in a word ("don't", "{name}'s", "Fairies' Flute")
            if (is_letter(prev) or prev == "}") and (is_letter(nxt) or nxt == " "):
                out.append(0x53)
            elif prev in ("", " ", "`", "\n"):
                out.append(0x54)
            else:
                out.append(0x40)
        elif ch == "\n":
            out.append(0xfd)
        elif ch in ALPHABET:
            out.append(ALPHABET.index(ch))
        else:
            out.append(rev[ch])
        i += 1
    return bytes(out)


def load(path, expanded):
    data = open(path, "rb").read()
    if expanded:   # the randomizer's ROMs have a 64KB expansion before the last bank
        return data[16:16 + 0xc000] + data[16 + 0xc000 + 0x10000:]
    return data[16:]


def read_text(rom):
    """All dialog entries, numbered (block - 1) * 16 + entry"""
    entries = []
    for b in range(BLOCKS):
        a = rom[0x8002 + 2 * b] | rom[0x8003 + 2 * b] << 8
        for e in range(16 if b < BLOCKS - 1 else LAST_BLOCK_ENTRIES):
            s = a
            while rom[a] != 0xfc:
                a += 1
            entries.append(rom[s:a])
            a += 1
    return entries, a


def read_npcs(rom):
    npcs = []
    count = {}
    for i in range(24):
        area, mobile = i // 2, i % 2 == 0
        p = rom[0x1734 + 2 * (12 * (i % 2) + area)] | rom[0x1734 + 2 * (12 * (i % 2) + area) + 1] << 8
        a = p - 0x8000
        while rom[a] != 0xff:
            b0, b1, b2 = rom[a:a + 3]
            key = AREAS[area][0]
            n = count[key] = count.get(key, 0) + 1
            if b2 == 0x42:
                b0 = 0xa7   # the randomizer moves him (see npc_shenanigans())
            npcs.append({"id": len(npcs), "key": "%s_%d" % (key, n), "area": area, "mobile": mobile,
                         "type": b0 >> 5, "x": b0 & 0x1f, "dir": b1 >> 5, "y": b1 & 0x1f, "ctrl": b2})
            a += 3
    return npcs


def read_map(rom, index):
    meta = rom[0x1a + 5 * index:0x1a + 5 * index + 5]
    ptr = (meta[0] | meta[1] << 8) & 0x7fff
    w, h = meta[2] + 1, meta[3] + 1
    rows = []
    for y in range(h):
        row = ""
        for x in range(0, w, 2):
            row += "%02x" % rom[ptr]
            ptr += 1
        rows.append(row)
    return {"w": w, "h": h, "rows": rows}


def main():
    if len(sys.argv) not in (3, 4):
        print(__doc__)
        return 2
    original = load(sys.argv[1], False)
    rom = load(sys.argv[2], True)
    out = sys.argv[3] if len(sys.argv) == 4 else OUT

    entries, text_end = read_text(rom)
    for i, raw in enumerate(entries):
        assert encode(decode(raw)) == raw, "entry %d doesn't round trip: %r" % (i, decode(raw))
    npcs = read_npcs(original)
    areas = []
    for key, label, index in AREAS[:11]:
        m = read_map(rom, index)
        areas.append({"key": key, "label": label, "map": index, **m})

    with open(out, "w", newline="\n") as fp:
        fp.write("// Generated by tools/make_npc_data.py. Do not edit.\n\n")
        fp.write("// The maps with NPCs (2 hex digits per pair of tiles, town tile set)\n")
        fp.write("export const NPC_AREAS = %s;\n\n" % json.dumps(areas, indent=1))
        fp.write("// The NPCs in the randomizer's order (an NPC's id is its index)\n")
        fp.write("export const NPCS = %s;\n\n" % json.dumps(npcs))
        fp.write("// Dialog text, numbered (block - 1) * 16 + entry (see the docs of make_npc_data.py)\n")
        fp.write("export const DIALOG = %s;\n\n" % json.dumps([decode(e) for e in entries], indent=0))
        fp.write("// Bytes available for all of the dialog text\n")
        fp.write("export const TEXT_SPACE = %d;\n" % (text_end - TEXT_START))
    print("Wrote %s: %d areas, %d NPCs, %d dialog entries, %d bytes of text"
          % (out, len(areas), len(npcs), len(entries), text_end - TEXT_START))
    return 0


if __name__ == "__main__":
    sys.exit(main())
