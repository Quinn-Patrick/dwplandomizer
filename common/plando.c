/*
 * Plando support for DWRandomizer.
 *
 * A plando file is a JSON document that dictates the contents of the output
 * ROM rather than randomizing them. See PLANDO.md for a description of the
 * format. Every top level section is optional; anything that is not
 * specified is left as it is in the original game.
 */

#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <stdarg.h>
#include <math.h>

#include "dwr.h"
#include "map.h"
#include "chests.h"
#include "patch.h"
#include "json.h"
#include "plando.h"
#include "mt64.h"
#include "flute_music.h"

/* Address of the hard-coded zone numbers for maps that aren't in the dungeon
 * zone table, and of the dungeon zone table itself. */
#define ZONE_CHARLOCK_ADDR        0xcedd
#define ZONE_HAUKSNESS_ADDR       0xcee5
#define ZONE_CHARLOCK_THRONE_ADDR 0xceed
#define DUNGEON_ZONE_TABLE        0xf542

/* The weapon shops, followed by the item shops, all live in this region.
 * Shops are found by the game by counting 0xfd terminators. */
#define SHOP_REGION_SIZE 62

/* ------------------------------------------------------------------------ */
/* Name tables                                                               */
/* ------------------------------------------------------------------------ */

static const char *const tile_chars = "GDHMWBFSTCK=X";

static const char *const location_names[PLANDO_LOC_COUNT] = {
    "tantegel", "brecconary", "garinham", "kol", "rimuldar", "hauksness",
    "cantlin", "charlock", "northern_shrine", "southern_shrine",
    "swamp_cave_north", "swamp_cave_south", "mountain_cave", "erdricks_cave",
    "tantegel_basement", "garins_grave"
};

static const dw_warp_index location_warps[PLANDO_LOC_COUNT] = {
    WARP_TANTEGEL, WARP_BRECCONARY, WARP_GARINHAM, WARP_KOL, WARP_RIMULDAR,
    WARP_HAUKSNESS, WARP_CANTLIN, WARP_CHARLOCK, WARP_STAFF_SHRINE,
    WARP_JERK_CAVE, WARP_SWAMP_NORTH, WARP_SWAMP_SOUTH, WARP_MOUNTAIN_CAVE,
    WARP_ERDRICKS_CAVE, WARP_TANTEGEL_BASEMENT, WARP_GARINS_GRAVE
};

/* map whose border tile follows the overworld tile under the entrance */
static const dw_map_index location_border_map[PLANDO_LOC_COUNT] = {
    TANTEGEL, BRECCONARY, GARINHAM, KOL, RIMULDAR, HAUKSNESS, CANTLIN,
    NO_MAP, NO_MAP, NO_MAP, NO_MAP, NO_MAP, NO_MAP, NO_MAP, NO_MAP, NO_MAP
};

static const dw_tile location_tiles[PLANDO_LOC_COUNT] = {
    TILE_CASTLE, TILE_TOWN, TILE_TOWN, TILE_TOWN, TILE_TOWN, TILE_TOWN,
    TILE_TOWN, TILE_CASTLE, TILE_CAVE, TILE_CAVE, TILE_CAVE, TILE_CAVE,
    TILE_CAVE, TILE_CAVE, TILE_CAVE, TILE_CAVE
};

/* indexed by dw_map_index */
static const char *const map_names[] = {
    NULL, "overworld", "charlock", "hauksness", "tantegel",
    "tantegel_throne_room", "charlock_throne_room", "kol", "brecconary",
    "garinham", "cantlin", "rimuldar", "tantegel_basement", "northern_shrine",
    "southern_shrine", "charlock_cave_1", "charlock_cave_2", "charlock_cave_3",
    "charlock_cave_4", "charlock_cave_5", "charlock_cave_6", "swamp_cave",
    "mountain_cave_1", "mountain_cave_2", "garins_grave_1", "garins_grave_2",
    "garins_grave_3", "garins_grave_4", "erdricks_cave_1", "erdricks_cave_2"
};
#define MAP_NAME_COUNT (sizeof(map_names) / sizeof(char*))

/* Inns and key shops, in the order of the game's price tables */
static const char *const inn_names[] = {
    "kol", "brecconary", "garinham", "cantlin", "rimuldar"
};
static const char *const key_shop_names[] = { "cantlin", "rimuldar", "tantegel" };
#define INN_PRICES  0x198c
#define KEY_PRICES  0x1989
#define KEY_RESALE  0x196b  /* the Magic Key's price in the item price table */

/* Music tracks, by number */
static const char *const track_names[] = {
    "silence", "title", "throne_room", "castle", "town", "overworld",
    "dungeon_1", "dungeon_2", "dungeon_3", "dungeon_4", "dungeon_5",
    "dungeon_6", "dungeon_7", "dungeon_8", "battle", "dragonlord_battle",
    "ending"
};
#define TRACK_COUNT (sizeof(track_names) / sizeof(char*))
#define MAP_MUSIC 0x31af  /* the music of maps 1-29 */
/* Music set by the game's code, and where its track number is */
static const struct {
    const char *name;
    uint16_t address;
} music_events[6] = {
    { "battle", 0xe4ec }, { "dragonlord_battle", 0xe4e8 },
    { "after_inn", 0xd8f7 }, { "after_rescue", 0xd0a0 },
    { "after_return", 0xd49d }, { "after_rainbow_bridge", 0xdf01 }
};

/* Towns with Random Town Entrances, and their index in town_entrances */
static const char *const entrance_town_names[] = {
    "garinham", "kol", "brecconary", "rimuldar", "hauksness", "cantlin"
};
static const uint8_t entrance_town_index[] = { 0, 2, 3, 9, 10, 11 };

/* indexed by dw_chest_content */
static const char *const item_names[] = {
    "none", "erdricks_armor", "herb", "magic_key", "torch", "fairy_water",
    "wings", "dragons_scale", "fairy_flute", "fighters_ring", "erdricks_token",
    "gwaelins_love", "cursed_belt", "silver_harp", "death_necklace",
    "stones_of_sunlight", "staff_of_rain", "erdricks_sword", "gold"
};
#define ITEM_NAME_COUNT (sizeof(item_names) / sizeof(char*))

/* indexed by dw_enemies */
static const char *const enemy_names[PLANDO_ENEMY_COUNT] = {
    "slime", "red_slime", "drakee", "ghost", "magician", "magidrakee",
    "scorpion", "druin", "poltergeist", "droll", "drakeema", "skeleton",
    "warlock", "metal_scorpion", "wolf", "wraith", "metal_slime", "specter",
    "wolflord", "druinlord", "drollmagi", "wyvern", "rogue_scorpion",
    "wraith_knight", "golem", "goldman", "knight", "magiwyvern",
    "demon_knight", "werewolf", "green_dragon", "starwyvern", "wizard",
    "axe_knight", "blue_dragon", "stoneman", "armored_knight", "red_dragon",
    "dragonlord_1", "dragonlord_2"
};

static const char *const enemy_field_names[PE_FIELD_COUNT] = {
    "hp", "str", "agi", "xp", "gold", "sleep_resist", "stopspell_resist",
    "hurt_resist", "dodge", NULL, NULL, NULL, NULL
};

static const int enemy_field_max[PE_FIELD_COUNT] = {
    255, 255, 255, 65535, 65535, 15, 15, 15, 15, 3, 3, 3, 3
};

static const char *const spell1_types[4] = {
    "sleep", "stopspell", "heal", "healmore"
};
static const char *const spell2_types[4] = {
    "hurt", "hurtmore", "fire_breath", "strong_fire_breath"
};

/* indexed by dw_spells */
static const char *const spell_names[10] = {
    "heal", "hurt", "sleep", "radiant", "stopspell", "outside", "return",
    "repel", "healmore", "hurtmore"
};

/* indexed by dw_shop_item */
static const char *const equipment_names[PLANDO_EQUIPMENT_COUNT] = {
    "bamboo_pole", "club", "copper_sword", "hand_axe", "broad_sword",
    "flame_sword", "erdricks_sword", "clothes", "leather_armor", "chain_mail",
    "half_plate", "full_plate", "magic_armor", "erdricks_armor",
    "small_shield", "large_shield", "silver_shield"
};

/* In the order they are stored in the ROM */
static const char *const shop_names[PLANDO_SHOP_COUNT] = {
    "kol", "brecconary", "garinham", "cantlin_1", "cantlin_2", "cantlin_3",
    "rimuldar"
};

/* Border tiles shown around the edge of a town map. Indexed by the
 * dw_border_tile value; NULL entries aren't valid. */
static const char *const border_names[] = {
    "grass", "desert", "hills", NULL, "brick", NULL, "swamp", NULL, NULL,
    NULL, NULL, "forest", NULL, NULL, NULL, "water", "block", NULL, "mountain"
};
#define BORDER_NAME_COUNT (sizeof(border_names) / sizeof(char*))

static const char *const stat_names[4] = { "str", "agi", "hp", "mp" };

static const char *const spike_names[3] = {
    "hauksness", "swamp_cave", "charlock_throne_room"
};

static const char *const search_names[3] = {
    "overworld", "kol", "hauksness"
};

/* The first 3 can't use the dungeon zone table, the rest are maps 15-27 */
static const char *const dungeon_zone_names[PLANDO_DUNGEON_ZONES] = {
    "charlock", "hauksness", "charlock_throne_room",
    "charlock_cave_1", "charlock_cave_2", "charlock_cave_3",
    "charlock_cave_4", "charlock_cave_5", "charlock_cave_6", "swamp_cave",
    "mountain_cave_1", "mountain_cave_2", "garins_grave_1", "garins_grave_2",
    "garins_grave_3", "garins_grave_4"
};

/* ------------------------------------------------------------------------ */
/* Parsing helpers                                                           */
/* ------------------------------------------------------------------------ */

typedef struct {
    dw_plando *p;
    int errors;
} pctx;

static void perr(pctx *c, const json_value *v, const char *fmt, ...)
{
    va_list args;

    c->errors++;
    if (v)
        fprintf(stderr, "Plando error (line %d): ", v->line);
    else
        fprintf(stderr, "Plando error: ");
    va_start(args, fmt);
    vfprintf(stderr, fmt, args);
    va_end(args);
    fprintf(stderr, "\n");
}

static void pwarn(const json_value *v, const char *fmt, ...)
{
    va_list args;

    if (v)
        printf("Plando warning (line %d): ", v->line);
    else
        printf("Plando warning: ");
    va_start(args, fmt);
    vprintf(fmt, args);
    va_end(args);
    printf("\n");
}

static int find_name(const char *const *names, size_t count, const char *s)
{
    size_t i;

    for (i=0; i < count; i++) {
        if (names[i] && !strcmp(names[i], s))
            return (int)i;
    }
    return -1;
}

/** Keys beginning with an underscore are treated as comments. */
static BOOL is_comment_key(const char *key)
{
    return key[0] == '_';
}

/**
 * Reports an error for any key in an object that isn't in the list of
 * allowed keys. This catches typos that would otherwise silently be ignored.
 */
static void check_keys(pctx *c, const json_value *obj, const char *what,
        const char *const *allowed, size_t count)
{
    size_t i;

    for (i=0; i < obj->count; i++) {
        if (is_comment_key(obj->keys[i]))
            continue;
        if (find_name(allowed, count, obj->keys[i]) < 0)
            perr(c, obj->items[i], "unknown key \"%s\" in %s", obj->keys[i],
                    what);
    }
}

static BOOL expect_type(pctx *c, const json_value *v, json_type type,
        const char *what)
{
    if (!v) {
        perr(c, NULL, "%s is missing", what);
        return FALSE;
    }
    if (v->type != type) {
        perr(c, v, "%s should be a%s %s, not %s", what,
                (type == JSON_ARRAY || type == JSON_OBJECT) ? "n" : "",
                json_type_name(type), json_type_name(v->type));
        return FALSE;
    }
    return TRUE;
}

static BOOL get_int(pctx *c, const json_value *v, const char *what, int min,
        int max, int *out)
{
    if (!expect_type(c, v, JSON_NUMBER, what))
        return FALSE;
    if (v->number != floor(v->number)) {
        perr(c, v, "%s should be a whole number", what);
        return FALSE;
    }
    if (v->number < min || v->number > max) {
        perr(c, v, "%s should be between %d and %d (got %g)", what, min, max,
                v->number);
        return FALSE;
    }
    *out = (int)v->number;
    return TRUE;
}

static BOOL get_name(pctx *c, const json_value *v, const char *what,
        const char *const *names, size_t count, int *out)
{
    int i;

    if (!expect_type(c, v, JSON_STRING, what))
        return FALSE;
    i = find_name(names, count, v->string);
    if (i < 0) {
        perr(c, v, "\"%s\" is not a valid %s", v->string, what);
        return FALSE;
    }
    *out = i;
    return TRUE;
}

static BOOL get_point(pctx *c, const json_value *v, const char *what,
        plando_point *pt)
{
    static const char *const keys[] = { "x", "y" };
    char buf[128];
    int x, y;
    BOOL ok;

    if (!expect_type(c, v, JSON_OBJECT, what))
        return FALSE;
    check_keys(c, v, what, keys, 2);
    snprintf(buf, sizeof(buf), "%s x", what);
    ok = get_int(c, json_get(v, "x"), buf, 0, 119, &x);
    snprintf(buf, sizeof(buf), "%s y", what);
    ok = get_int(c, json_get(v, "y"), buf, 0, 119, &y) && ok;
    if (ok) {
        pt->x = (uint8_t)x;
        pt->y = (uint8_t)y;
    }
    return ok;
}

/* ------------------------------------------------------------------------ */
/* Section parsers                                                           */
/* ------------------------------------------------------------------------ */

static BOOL point_eq(plando_point a, plando_point b)
{
    return a.x == b.x && a.y == b.y;
}

static void parse_world(pctx *c, const json_value *world)
{
    static const char *const keys[] = {
        "tiles", "locations", "charlock_structure", "rainbow_drop",
        "rainbow_bridge", "return_point", "search_spot"
    };
    dw_plando *p = c->p;
    const json_value *tiles, *row, *locs, *v;
    const char *ch;
    size_t x, y;
    int i, j, inside_tantegel = 0, inside_garinham = 0;
    char what[64];
    plando_point cl;

    if (!expect_type(c, world, JSON_OBJECT, "\"world\""))
        return;
    check_keys(c, world, "\"world\"", keys, sizeof(keys) / sizeof(char*));
    p->has_world = TRUE;

    /* the tiles */
    tiles = json_get(world, "tiles");
    if (expect_type(c, tiles, JSON_ARRAY, "world \"tiles\"")) {
        if (tiles->count != 120) {
            perr(c, tiles, "world \"tiles\" should have 120 rows (has %d)",
                    (int)tiles->count);
        } else {
            for (y=0; y < 120; y++) {
                row = tiles->items[y];
                snprintf(what, sizeof(what), "world tile row %d", (int)y);
                if (!expect_type(c, row, JSON_STRING, what))
                    continue;
                if (strlen(row->string) != 120) {
                    perr(c, row, "world tile row %d should be 120 characters "
                            "long (is %d)", (int)y, (int)strlen(row->string));
                    continue;
                }
                for (x=0; x < 120; x++) {
                    ch = strchr(tile_chars, row->string[x]);
                    if (!row->string[x] || !ch) {
                        perr(c, row, "invalid tile '%c' at x=%d, y=%d. Valid "
                                "tiles are %s", row->string[x], (int)x, (int)y,
                                tile_chars);
                        break;
                    }
                    p->tiles[x][y] = (uint8_t)(ch - tile_chars);
                }
            }
        }
    }

    /* the town/cave/castle locations */
    locs = json_get(world, "locations");
    if (expect_type(c, locs, JSON_OBJECT, "world \"locations\"")) {
        check_keys(c, locs, "world \"locations\"", location_names,
                PLANDO_LOC_COUNT);
        for (i=0; i < PLANDO_LOC_COUNT; i++) {
            v = json_get(locs, location_names[i]);
            snprintf(what, sizeof(what), "location \"%s\"", location_names[i]);
            p->placement[i] = PLANDO_PLACE_OVERWORLD;
            p->border[i] = PLANDO_UNSET;
            if (v && v->type == JSON_STRING && i >= PLANDO_FIRST_CAVE) {
                if (!strcmp(v->string, "inside_tantegel")) {
                    p->placement[i] = PLANDO_PLACE_IN_TANTEGEL;
                    inside_tantegel++;
                } else if (!strcmp(v->string, "inside_garinham")) {
                    p->placement[i] = PLANDO_PLACE_IN_GARINHAM;
                    inside_garinham++;
                } else {
                    perr(c, v, "%s should be {\"x\": .., \"y\": ..}, "
                            "\"inside_tantegel\" or \"inside_garinham\"",
                            what);
                }
                continue;
            }
            if (location_border_map[i] != NO_MAP && v
                    && v->type == JSON_OBJECT && json_get(v, "border")) {
                /* towns may also specify their border tile */
                static const char *const town_keys[] = { "x", "y", "border" };
                check_keys(c, v, what, town_keys, 3);
                get_int(c, json_get(v, "x"), "location x", 0, 119, &j);
                p->loc[i].x = j;
                get_int(c, json_get(v, "y"), "location y", 0, 119, &j);
                p->loc[i].y = j;
                get_name(c, json_get(v, "border"), "border (grass, desert, "
                        "hills, brick, swamp, forest, water, block, mountain)",
                        border_names, BORDER_NAME_COUNT, &p->border[i]);
                continue;
            }
            get_point(c, v, what, &p->loc[i]);
        }
        if (inside_tantegel != 1)
            perr(c, locs, "exactly one cave/shrine must be \"inside_tantegel\""
                    " (the stairs in Tantegel's courtyard), found %d",
                    inside_tantegel);
        if (inside_garinham != 1)
            perr(c, locs, "exactly one cave/shrine must be \"inside_garinham\""
                    " (the stairs in Garinham), found %d", inside_garinham);
        if (c->errors)
            return;

        /* no two entrances on the same tile */
        for (i=0; i < PLANDO_LOC_COUNT; i++) {
            if (p->placement[i] != PLANDO_PLACE_OVERWORLD)
                continue;
            for (j=i+1; j < PLANDO_LOC_COUNT; j++) {
                if (p->placement[j] == PLANDO_PLACE_OVERWORLD
                        && point_eq(p->loc[i], p->loc[j]))
                    perr(c, locs, "\"%s\" and \"%s\" are both at (%d, %d)",
                            location_names[i], location_names[j],
                            p->loc[i].x, p->loc[i].y);
            }
        }
    }

    /* charlock options */
    v = json_get(world, "charlock_structure");
    if (v) {
        if (expect_type(c, v, JSON_BOOL, "\"charlock_structure\""))
            p->stamp_charlock = v->boolean;
    }
    cl = p->loc[PLANDO_LOC_CHARLOCK];
    if (p->stamp_charlock && !c->errors) {
        if (cl.x < 3 || cl.x > 116 || cl.y < 3 || cl.y > 116) {
            perr(c, v, "Charlock must be at least 3 tiles from the edge of the"
                    " map to use \"charlock_structure\"");
        }
        for (i=0; i < PLANDO_LOC_COUNT; i++) {
            if (i == PLANDO_LOC_CHARLOCK
                    || p->placement[i] != PLANDO_PLACE_OVERWORLD)
                continue;
            if (abs(p->loc[i].x - cl.x) <= 3 && abs(p->loc[i].y - cl.y) <= 3)
                perr(c, v, "\"%s\" is inside the Charlock structure",
                        location_names[i]);
        }
    }

    v = json_get(world, "rainbow_drop");
    if (v)
        p->has_rainbow_drop = get_point(c, v, "\"rainbow_drop\"",
                &p->rainbow_drop);
    v = json_get(world, "rainbow_bridge");
    if (v)
        p->has_rainbow_bridge = get_point(c, v, "\"rainbow_bridge\"",
                &p->rainbow_bridge);
    v = json_get(world, "return_point");
    if (v)
        p->has_return_point = get_point(c, v, "\"return_point\"",
                &p->return_point);

    /* search spot for the overworld, (83, 113) in the original game */
    p->search_spot.x = 83;
    p->search_spot.y = 113;
    v = json_get(world, "search_spot");
    if (v)
        get_point(c, v, "\"search_spot\"", &p->search_spot);
}

/**
 * Parses the "gold": {"min": .., "max": ..} of a gold chest or search spot
 * (`name`, e.g. "chest #3"). The game gives min + (a random number &
 * (max - min)), so max - min + 1 must be a power of 2 up to 256.
 */
static BOOL parse_gold(pctx *c, const json_value *v, const char *name,
        int item, int *min, int *max)
{
    static const char *const keys[] = { "min", "max" };
    char what[64];
    int range;
    BOOL ok;

    snprintf(what, sizeof(what), "%s \"gold\"", name);
    if (!expect_type(c, v, JSON_OBJECT, what))
        return FALSE;
    check_keys(c, v, what, keys, 2);
    snprintf(what, sizeof(what), "%s gold \"min\"", name);
    ok = get_int(c, json_get(v, "min"), what, 0, 65535, min);
    snprintf(what, sizeof(what), "%s gold \"max\"", name);
    ok = get_int(c, json_get(v, "max"), what, 0, 65535, max) && ok;
    if (!ok)
        return FALSE;
    if (item != GOLD) {
        perr(c, v, "%s has a gold amount but holds %s, not gold", name,
                item ? item_names[item] : "nothing");
        return FALSE;
    }
    range = *max - *min + 1;
    if (range < 1 || range > 256 || (range & (range - 1))) {
        perr(c, v, "%s: the gold amount can't be %d-%d. The game adds a "
                "random number to the minimum, so the number of possible "
                "amounts (max - min + 1) must be 1, 2, 4, 8, 16, 32, 64, 128 "
                "or 256", name, *min, *max);
        return FALSE;
    }
    return TRUE;
}

static void parse_treasures(pctx *c, const json_value *t)
{
    static const char *const keys[] = { "chests", "search", "search_guards",
            "search_gold" };
    static const char *const chest_keys[] = { "map", "x", "y", "item", "guard",
            "gold" };
    dw_plando *p = c->p;
    const json_value *chests, *chest, *search, *v;
    int guard, guards = 0, gold_min, gold_max;
    dw_chest *dc;
    size_t i, j;
    int map, x, y, item;
    char what[64];
    BOOL ok;

    if (!expect_type(c, t, JSON_OBJECT, "\"treasures\""))
        return;
    check_keys(c, t, "\"treasures\"", keys, 4);
    p->has_treasures = TRUE;

    chests = json_get(t, "chests");
    if (expect_type(c, chests, JSON_ARRAY, "treasures \"chests\"")) {
        if (chests->count > PLANDO_MAX_CHESTS) {
            perr(c, chests, "there can be at most %d chests (found %d)",
                    PLANDO_MAX_CHESTS, (int)chests->count);
        } else {
            for (i=0; i < chests->count; i++) {
                chest = chests->items[i];
                snprintf(what, sizeof(what), "chest #%d", (int)i + 1);
                if (!expect_type(c, chest, JSON_OBJECT, what))
                    continue;
                check_keys(c, chest, what, chest_keys, 6);
                ok = get_name(c, json_get(chest, "map"), "chest map",
                        map_names, MAP_NAME_COUNT, &map);
                ok = get_int(c, json_get(chest, "x"), "chest x", 0, 255, &x)
                        && ok;
                ok = get_int(c, json_get(chest, "y"), "chest y", 0, 255, &y)
                        && ok;
                ok = get_name(c, json_get(chest, "item"), "chest item",
                        item_names, ITEM_NAME_COUNT, &item) && ok;
                guard = PLANDO_UNSET;
                if ((v = json_get(chest, "guard"))) {
                    snprintf(what, sizeof(what), "chest #%d guard", (int)i + 1);
                    ok = get_name(c, v, what, enemy_names, RED_DRAGON + 1,
                            &guard) && ok;
                    guards++;
                }
                gold_min = gold_max = PLANDO_UNSET;
                if ((v = json_get(chest, "gold"))) {
                    snprintf(what, sizeof(what), "chest #%d", (int)i + 1);
                    ok = parse_gold(c, v, what, item, &gold_min, &gold_max)
                            && ok;
                }
                if (!ok)
                    continue;
                if (item == 0) {
                    perr(c, chest, "%s can't be empty (\"none\"). Leave the "
                            "chest out instead", what);
                    continue;
                }
                if (!plando_chest_spot_valid(map, x, y)) {
                    perr(c, chest, "%s: (%s, %d, %d) is not a valid chest "
                            "location. See PLANDO.md for the list.", what,
                            map_names[map], x, y);
                    continue;
                }
                dc = &p->chests[p->chest_count++];
                dc->map = map;
                dc->x = x;
                dc->y = y;
                dc->item = item;
                p->chest_guard[p->chest_count - 1] = guard;
                p->chest_gold[p->chest_count - 1][0] = gold_min;
                p->chest_gold[p->chest_count - 1][1] = gold_max;
            }
        }
        /* The game tracks opened chests by their x/y coordinates only, so two
         * chests can't share coordinates, even on different maps. */
        for (i=0; i < p->chest_count; i++) {
            for (j=i+1; j < p->chest_count; j++) {
                if (p->chests[i].x == p->chests[j].x
                        && p->chests[i].y == p->chests[j].y) {
                    perr(c, chests, "chests in %s and %s are both at (%d, %d)."
                            " The game tracks opened chests by coordinates "
                            "only, so this isn't allowed.",
                            map_names[p->chests[i].map],
                            map_names[p->chests[j].map], p->chests[i].x,
                            p->chests[i].y);
                }
            }
        }
    }

    search = json_get(t, "search");
    if (search) {
        if (expect_type(c, search, JSON_OBJECT, "treasures \"search\"")) {
            check_keys(c, search, "treasures \"search\"", search_names, 3);
            for (i=0; i < 3; i++) {
                snprintf(what, sizeof(what), "search item \"%s\"",
                        search_names[i]);
                chest = json_get(search, search_names[i]);
                if (chest && get_name(c, chest, what, item_names,
                        ITEM_NAME_COUNT, &item))
                    p->search_items[i] = item;
            }
        }
    }

    /* gold amounts for search spots that hold gold */
    search = json_get(t, "search_gold");
    if (search && expect_type(c, search, JSON_OBJECT,
                "treasures \"search_gold\"")) {
        check_keys(c, search, "treasures \"search_gold\"", search_names, 3);
        for (i=0; i < 3; i++) {
            if (!(v = json_get(search, search_names[i])))
                continue;
            snprintf(what, sizeof(what), "the %s search spot",
                    search_names[i]);
            if (parse_gold(c, v, what, p->search_items[i], &gold_min,
                    &gold_max)) {
                p->search_gold[i][0] = gold_min;
                p->search_gold[i][1] = gold_max;
            }
        }
    }

    /* monsters fought when stepping on a search spot (not Hauksness's,
     * which has its own fixed encounter) */
    search = json_get(t, "search_guards");
    if (search && expect_type(c, search, JSON_OBJECT,
                "treasures \"search_guards\"")) {
        if (json_get(search, "hauksness"))
            perr(c, json_get(search, "hauksness"), "the Hauksness search spot "
                    "can't have a guard: it already has a fixed encounter "
                    "(see \"fixed_encounters\")");
        check_keys(c, search, "treasures \"search_guards\"", search_names, 3);
        for (i=0; i < 2; i++) {
            if (!(v = json_get(search, search_names[i])))
                continue;
            snprintf(what, sizeof(what), "search guard \"%s\"",
                    search_names[i]);
            if (get_name(c, v, what, enemy_names, RED_DRAGON + 1, &guard))
                p->search_guard[i] = guard;
            guards++;
        }
    }
    if (guards > PLANDO_MAX_GUARDS)
        perr(c, t, "there can be at most %d treasure guards (found %d)",
                PLANDO_MAX_GUARDS, guards);
}

static void parse_spell(pctx *c, const json_value *v, int which, int *fields)
{
    static const char *const keys[] = { "type", "chance" };
    char what[64];
    int type, chance;

    snprintf(what, sizeof(what), "\"spell%d\"", which);
    if (!expect_type(c, v, JSON_OBJECT, what))
        return;
    check_keys(c, v, what, keys, 2);
    if (json_get(v, "type")) {
        if (get_name(c, json_get(v, "type"), which == 1 ? "spell1 type "
                "(sleep, stopspell, heal, healmore)" : "spell2 type (hurt, "
                "hurtmore, fire_breath, strong_fire_breath)",
                which == 1 ? spell1_types : spell2_types, 4, &type))
            fields[which == 1 ? PE_SPELL1_TYPE : PE_SPELL2_TYPE] = type;
    }
    if (json_get(v, "chance")) {
        if (get_int(c, json_get(v, "chance"), "spell chance", 0, 75, &chance)) {
            if (chance % 25)
                perr(c, v, "spell chance must be 0, 25, 50 or 75");
            else
                fields[which == 1 ? PE_SPELL1_CHANCE : PE_SPELL2_CHANCE] =
                        chance / 25;
        }
    }
}

static void parse_enemies(pctx *c, const json_value *enemies)
{
    static const char *const keys[] = {
        "hp", "str", "agi", "xp", "gold", "sleep_resist", "stopspell_resist",
        "hurt_resist", "dodge", "spell1", "spell2"
    };
    size_t i;
    int e, f, val;
    const json_value *enemy, *v;
    char what[96];

    if (!expect_type(c, enemies, JSON_OBJECT, "\"enemies\""))
        return;
    for (i=0; i < enemies->count; i++) {
        if (is_comment_key(enemies->keys[i]))
            continue;
        e = find_name(enemy_names, PLANDO_ENEMY_COUNT, enemies->keys[i]);
        enemy = enemies->items[i];
        if (e < 0) {
            perr(c, enemy, "unknown enemy \"%s\"", enemies->keys[i]);
            continue;
        }
        snprintf(what, sizeof(what), "enemy \"%s\"", enemy_names[e]);
        if (!expect_type(c, enemy, JSON_OBJECT, what))
            continue;
        check_keys(c, enemy, what, keys, sizeof(keys) / sizeof(char*));
        for (f=0; f <= PE_DODGE; f++) {
            v = json_get(enemy, enemy_field_names[f]);
            if (!v)
                continue;
            snprintf(what, sizeof(what), "%s \"%s\"", enemy_names[e],
                    enemy_field_names[f]);
            if (get_int(c, v, what, 0, enemy_field_max[f], &val))
                c->p->enemy[e][f] = val;
        }
        if ((v = json_get(enemy, "spell1")))
            parse_spell(c, v, 1, c->p->enemy[e]);
        if ((v = json_get(enemy, "spell2")))
            parse_spell(c, v, 2, c->p->enemy[e]);
    }
}

static void parse_spikes(pctx *c, const json_value *spikes)
{
    int i, e;
    const json_value *v;

    if (!expect_type(c, spikes, JSON_OBJECT, "\"fixed_encounters\""))
        return;
    check_keys(c, spikes, "\"fixed_encounters\"", spike_names, 3);
    for (i=0; i < 3; i++) {
        v = json_get(spikes, spike_names[i]);
        if (v && get_name(c, v, "enemy", enemy_names, RED_DRAGON + 1, &e))
            c->p->spikes[i] = e;
    }
}

static BOOL parse_stat_block(pctx *c, const json_value *v, const char *what,
        int *out)
{
    int i;
    char buf[96];
    BOOL ok = TRUE;

    if (!expect_type(c, v, JSON_OBJECT, what))
        return FALSE;
    check_keys(c, v, what, stat_names, 4);
    for (i=0; i < 4; i++) {
        snprintf(buf, sizeof(buf), "%s \"%s\"", what, stat_names[i]);
        ok = get_int(c, json_get(v, stat_names[i]), buf, 0, 255, &out[i])
                && ok;
    }
    return ok;
}

static void parse_player(pctx *c, const json_value *player)
{
    static const char *const keys[] = {
        "base_stats", "stat_gains", "xp", "spells", "spell_costs"
    };
    dw_plando *p = c->p;
    const json_value *v, *item;
    size_t i;
    int j, total[4], level;
    char what[64];

    if (!expect_type(c, player, JSON_OBJECT, "\"player\""))
        return;
    check_keys(c, player, "\"player\"", keys, sizeof(keys) / sizeof(char*));

    if ((v = json_get(player, "base_stats")))
        p->has_base_stats = parse_stat_block(c, v, "\"base_stats\"",
                p->base_stats);

    if ((v = json_get(player, "stat_gains"))
            && expect_type(c, v, JSON_ARRAY, "\"stat_gains\"")) {
        if (v->count != 29) {
            perr(c, v, "\"stat_gains\" needs 29 entries (levels 2 to 30), "
                    "found %d", (int)v->count);
        } else {
            p->has_gains = TRUE;
            for (i=0; i < 29; i++) {
                snprintf(what, sizeof(what), "stat gain for level %d",
                        (int)i + 2);
                p->has_gains = parse_stat_block(c, v->items[i], what,
                        p->gains[i]) && p->has_gains;
            }
        }
    }
    if (p->has_base_stats && p->has_gains) {
        memcpy(total, p->base_stats, sizeof(total));
        for (i=0; i < 29; i++) {
            for (j=0; j < 4; j++) {
                total[j] += p->gains[i][j];
                if (total[j] > 255) {
                    perr(c, v, "%s would be %d at level %d. The maximum is "
                            "255", stat_names[j], total[j], (int)i + 2);
                    total[j] = -1000; /* only report once */
                }
            }
        }
    }

    if ((v = json_get(player, "xp"))
            && expect_type(c, v, JSON_ARRAY, "\"xp\"")) {
        if (v->count != 29) {
            perr(c, v, "\"xp\" needs 29 entries (levels 2 to 30), found %d",
                    (int)v->count);
        } else {
            p->has_xp = TRUE;
            for (i=0; i < 29; i++) {
                snprintf(what, sizeof(what), "xp for level %d", (int)i + 2);
                p->has_xp = get_int(c, v->items[i], what, 0, 65535, &p->xp[i])
                        && p->has_xp;
                if (p->has_xp && i && p->xp[i] < p->xp[i-1])
                    pwarn(v->items[i], "xp for level %d is lower than for "
                            "level %d", (int)i + 2, (int)i + 1);
            }
        }
    }

    if ((v = json_get(player, "spells"))
            && expect_type(c, v, JSON_OBJECT, "\"spells\"")) {
        p->has_spells = TRUE;
        check_keys(c, v, "\"spells\"", spell_names, 10);
        for (j=0; j < 10; j++) {
            item = json_get(v, spell_names[j]);
            p->spell_level[j] = 0;
            if (!item || item->type == JSON_NULL)
                continue;
            snprintf(what, sizeof(what), "level for spell \"%s\" (0 = never)",
                    spell_names[j]);
            if (get_int(c, item, what, 0, 30, &level))
                p->spell_level[j] = level;
        }
    }

    if ((v = json_get(player, "spell_costs"))
            && expect_type(c, v, JSON_OBJECT, "\"spell_costs\"")) {
        check_keys(c, v, "\"spell_costs\"", spell_names, 10);
        for (j=0; j < 10; j++) {
            item = json_get(v, spell_names[j]);
            snprintf(what, sizeof(what), "cost for spell \"%s\"",
                    spell_names[j]);
            if (item)
                get_int(c, item, what, 0, 255, &p->spell_cost[j]);
        }
    }
}

static BOOL is_sellable(int item)
{
    return item != ERDRICKS_SWORD && item != ERDRICKS_ARMOR;
}

static void parse_shops(pctx *c, const json_value *shops)
{
    static const char *const keys[] = { "weapon_shops", "prices", "inns", "keys" };
    dw_plando *p = c->p;
    const json_value *v, *shop;
    size_t i, j, k;
    int s, item, price;
    char what[64];

    if (!expect_type(c, shops, JSON_OBJECT, "\"shops\""))
        return;
    check_keys(c, shops, "\"shops\"", keys, 4);

    if ((v = json_get(shops, "inns"))
            && expect_type(c, v, JSON_OBJECT, "\"inns\"")) {
        check_keys(c, v, "\"inns\"", inn_names, 5);
        for (i=0; i < 5; i++) {
            snprintf(what, sizeof(what), "price of the inn in %s", inn_names[i]);
            if (json_get(v, inn_names[i]))
                get_int(c, json_get(v, inn_names[i]), what, 1, 255, &p->inn_price[i]);
        }
    }
    if ((v = json_get(shops, "keys"))
            && expect_type(c, v, JSON_OBJECT, "\"keys\"")) {
        check_keys(c, v, "\"keys\"", key_shop_names, 3);
        for (i=0; i < 3; i++) {
            snprintf(what, sizeof(what), "price of keys in %s", key_shop_names[i]);
            if (json_get(v, key_shop_names[i]))
                get_int(c, json_get(v, key_shop_names[i]), what, 1, 255, &p->key_price[i]);
        }
    }

    if ((v = json_get(shops, "weapon_shops"))
            && expect_type(c, v, JSON_OBJECT, "\"weapon_shops\"")) {
        check_keys(c, v, "\"weapon_shops\"", shop_names, PLANDO_SHOP_COUNT);
        for (s=0; s < PLANDO_SHOP_COUNT; s++) {
            shop = json_get(v, shop_names[s]);
            if (!shop)
                continue;
            snprintf(what, sizeof(what), "weapon shop \"%s\"", shop_names[s]);
            if (!expect_type(c, shop, JSON_ARRAY, what))
                continue;
            if (shop->count < 1 || shop->count > PLANDO_SHOP_MAX_ITEMS) {
                perr(c, shop, "%s must have between 1 and %d items", what,
                        PLANDO_SHOP_MAX_ITEMS);
                continue;
            }
            p->has_shop[s] = TRUE;
            for (i=0; i < shop->count; i++) {
                if (!get_name(c, shop->items[i], "equipment", equipment_names,
                        PLANDO_EQUIPMENT_COUNT, &item)) {
                    p->has_shop[s] = FALSE;
                    continue;
                }
                if (!is_sellable(item)) {
                    perr(c, shop->items[i], "%s can't be sold in shops",
                            equipment_names[item]);
                    p->has_shop[s] = FALSE;
                    continue;
                }
                for (k=0; k < i; k++) {
                    if (p->shop_items[s][k] == item) {
                        perr(c, shop->items[i], "%s is listed twice in %s",
                                equipment_names[item], what);
                        p->has_shop[s] = FALSE;
                    }
                }
                p->shop_items[s][i] = item;
            }
            p->shop_len[s] = shop->count;
        }
    }

    if ((v = json_get(shops, "prices"))
            && expect_type(c, v, JSON_OBJECT, "\"prices\"")) {
        for (j=0; j < v->count; j++) {
            if (is_comment_key(v->keys[j]))
                continue;
            item = find_name(equipment_names, PLANDO_EQUIPMENT_COUNT,
                    v->keys[j]);
            if (item < 0) {
                perr(c, v->items[j], "unknown equipment \"%s\" in \"prices\"",
                        v->keys[j]);
                continue;
            }
            snprintf(what, sizeof(what), "price of %s", equipment_names[item]);
            if (get_int(c, v->items[j], what, 0, 65535, &price))
                p->price[item] = price;
        }
    }
}

static void parse_encounters(pctx *c, const json_value *enc)
{
    static const char *const keys[] = { "zones", "overworld", "dungeons" };
    dw_plando *p = c->p;
    const json_value *v, *zone, *row;
    size_t i, j;
    int e, z;
    char what[96];

    if (!expect_type(c, enc, JSON_OBJECT, "\"encounters\""))
        return;
    check_keys(c, enc, "\"encounters\"", keys, 3);

    if ((v = json_get(enc, "zones"))
            && expect_type(c, v, JSON_ARRAY, "encounter \"zones\"")) {
        if (v->count != PLANDO_ZONE_COUNT) {
            perr(c, v, "encounter \"zones\" needs exactly %d entries (use null "
                    "to leave a zone unchanged), found %d", PLANDO_ZONE_COUNT,
                    (int)v->count);
        } else {
            for (i=0; i < PLANDO_ZONE_COUNT; i++) {
                zone = v->items[i];
                if (zone->type == JSON_NULL)
                    continue;
                snprintf(what, sizeof(what), "zone %d", (int)i);
                if (!expect_type(c, zone, JSON_ARRAY, what))
                    continue;
                if (zone->count != 5) {
                    perr(c, zone, "zone %d needs exactly 5 enemies (repeat "
                            "enemies to make them more common)", (int)i);
                    continue;
                }
                p->has_zone[i] = TRUE;
                for (j=0; j < 5; j++) {
                    /* the dragonlord can't be a random encounter */
                    if (get_name(c, zone->items[j], "enemy for a zone (slime "
                            "through red_dragon)", enemy_names, RED_DRAGON + 1,
                            &e))
                        p->zones[i][j] = e;
                    else
                        p->has_zone[i] = FALSE;
                }
            }
        }
    }

    if ((v = json_get(enc, "overworld"))
            && expect_type(c, v, JSON_ARRAY, "encounter \"overworld\"")) {
        if (v->count != 8) {
            perr(c, v, "encounter \"overworld\" needs 8 rows of 8 zones");
        } else {
            p->has_ow_zones = TRUE;
            for (i=0; i < 8; i++) {
                row = v->items[i];
                snprintf(what, sizeof(what), "overworld zone row %d", (int)i);
                if (!expect_type(c, row, JSON_ARRAY, what)
                        || row->count != 8) {
                    if (row->type == JSON_ARRAY)
                        perr(c, row, "%s needs 8 zones", what);
                    p->has_ow_zones = FALSE;
                    continue;
                }
                for (j=0; j < 8; j++) {
                    snprintf(what, sizeof(what), "overworld zone at row %d "
                            "column %d", (int)i, (int)j);
                    if (get_int(c, row->items[j], what, 0, PLANDO_OW_ZONE_MAX,
                            &z))
                        p->ow_zones[i][j] = z;
                    else
                        p->has_ow_zones = FALSE;
                }
            }
        }
    }

    if ((v = json_get(enc, "dungeons"))
            && expect_type(c, v, JSON_OBJECT, "encounter \"dungeons\"")) {
        check_keys(c, v, "encounter \"dungeons\"", dungeon_zone_names,
                PLANDO_DUNGEON_ZONES);
        for (i=0; i < PLANDO_DUNGEON_ZONES; i++) {
            zone = json_get(v, dungeon_zone_names[i]);
            snprintf(what, sizeof(what), "zone for \"%s\"",
                    dungeon_zone_names[i]);
            if (zone)
                get_int(c, zone, what, 0, PLANDO_ZONE_COUNT - 1,
                        &p->dungeon_zone[i]);
        }
    }
}

/** One staircase: { "map": ..., "x": ..., "y": ... } */
static BOOL parse_staircase(pctx *c, const json_value *v, const char *what,
        dw_warp *out)
{
    static const char *const keys[] = { "map", "x", "y" };
    int map, x, y;
    BOOL ok;

    if (!expect_type(c, v, JSON_OBJECT, what))
        return FALSE;
    check_keys(c, v, what, keys, 3);
    ok = get_name(c, json_get(v, "map"), "staircase map", map_names,
            MAP_NAME_COUNT, &map);
    ok = get_int(c, json_get(v, "x"), "staircase x", 0, 31, &x) && ok;
    ok = get_int(c, json_get(v, "y"), "staircase y", 0, 31, &y) && ok;
    if (ok) {
        out->map = (uint8_t)map;
        out->x = (uint8_t)x;
        out->y = (uint8_t)y;
    }
    return ok;
}

/**
 * "stairs": [ [staircase, staircase], ... ]. Which staircases exist depends
 * on the flags, so they are checked in plando_apply_stairs().
 */
static void parse_stairs(pctx *c, const json_value *stairs)
{
    dw_plando *p = c->p;
    const json_value *pair;
    char what[64];
    size_t i;
    BOOL ok;

    if (!expect_type(c, stairs, JSON_ARRAY, "\"stairs\""))
        return;
    if (stairs->count > PLANDO_MAX_STAIRS) {
        perr(c, stairs, "there are too many staircase pairs (%d)",
                (int)stairs->count);
        return;
    }
    p->has_stairs = TRUE;
    for (i=0; i < stairs->count; i++) {
        pair = stairs->items[i];
        snprintf(what, sizeof(what), "staircase pair #%d", (int)i + 1);
        if (!expect_type(c, pair, JSON_ARRAY, what))
            continue;
        if (pair->count != 2) {
            perr(c, pair, "%s should have 2 staircases (found %d)", what,
                    (int)pair->count);
            continue;
        }
        ok = parse_staircase(c, pair->items[0], what, &p->stairs[i][0]);
        ok = parse_staircase(c, pair->items[1], what, &p->stairs[i][1]) && ok;
    }
    p->stair_count = stairs->count;
}

/**
 * "music": { "maps": { map: track, ... }, "battle": track, ...,
 *            "flute": song }
 */
static void parse_music(pctx *c, const json_value *v)
{
    static const char *const keys[] = {
        "maps", "battle", "dragonlord_battle", "after_inn", "after_rescue",
        "after_return", "after_rainbow_bridge", "flute"
    };
    dw_plando *p = c->p;
    const json_value *maps;
    char what[64];
    size_t i;
    int map;

    if (!expect_type(c, v, JSON_OBJECT, "\"music\""))
        return;
    check_keys(c, v, "\"music\"", keys, sizeof(keys) / sizeof(char*));
    if ((maps = json_get(v, "maps"))
            && expect_type(c, maps, JSON_OBJECT, "music \"maps\"")) {
        for (i=0; i < maps->count; i++) {
            if (is_comment_key(maps->keys[i]))
                continue;
            map = find_name(map_names, MAP_NAME_COUNT, maps->keys[i]);
            if (map <= 0) {
                perr(c, maps->items[i], "unknown map \"%s\" in music \"maps\"",
                        maps->keys[i]);
                continue;
            }
            snprintf(what, sizeof(what), "music track for %s", maps->keys[i]);
            get_name(c, maps->items[i], what, track_names, TRACK_COUNT,
                    &p->map_music[map - 1]);
        }
    }
    for (i=0; i < 6; i++) {
        snprintf(what, sizeof(what), "music track for \"%s\"", music_events[i].name);
        if (json_get(v, music_events[i].name))
            get_name(c, json_get(v, music_events[i].name), what, track_names,
                    TRACK_COUNT, &p->event_music[i]);
    }
    if (json_get(v, "flute"))
        get_name(c, json_get(v, "flute"), "flute song", flute_song_names,
                flute_song_count, &p->flute_song);
}

/**
 * "town_entrances": { town: { "x": ..., "y": ... }, ... }: where the hero
 * enters each town, one of the places Random Town Entrances can put it.
 */
static void parse_town_entrances(pctx *c, const json_value *v)
{
    static const char *const keys[] = { "x", "y" };
    const json_value *e;
    char what[64];
    size_t t, i;
    int x, y;
    BOOL ok;

    if (!expect_type(c, v, JSON_OBJECT, "\"town_entrances\""))
        return;
    check_keys(c, v, "\"town_entrances\"", entrance_town_names, 6);
    for (t=0; t < 6; t++) {
        if (!(e = json_get(v, entrance_town_names[t])))
            continue;
        snprintf(what, sizeof(what), "the entrance of %s", entrance_town_names[t]);
        if (!expect_type(c, e, JSON_OBJECT, what))
            continue;
        check_keys(c, e, what, keys, 2);
        ok = get_int(c, json_get(e, "x"), "town entrance x", 0, 31, &x);
        ok = get_int(c, json_get(e, "y"), "town entrance y", 0, 31, &y) && ok;
        if (!ok)
            continue;
        for (i=0; i < town_entrance_count; i++) {
            if (town_entrances[i][0] == entrance_town_index[t]
                    && town_entrances[i][2] == x && town_entrances[i][3] == y)
                break;
        }
        if (i == town_entrance_count)
            perr(c, e, "%s can't be at (%d, %d): Random Town Entrances can't "
                    "put it there. See PLANDO.md for the places.", what, x, y);
        else
            c->p->town_entrance[t] = (int)i;
    }
}

/**
 * "flag_values": the numbers that random-valued flags pick: "crit_chance"
 * (Crit Chance "Random": 1 in 1, 2, 4, 8, 16 or 32), "bonk_damage" (Bonk
 * Damage "Random (0-80)"), "max_keys" (Random Key Carry) and "max_herbs"
 * (Random Herb Carry). Each is only used when its flag is set to it.
 */
static void parse_flag_values(pctx *c, const json_value *v)
{
    static const char *const keys[] = {
        "crit_chance", "bonk_damage", "max_keys", "max_herbs"
    };
    dw_plando *p = c->p;
    const json_value *e;
    int n;

    if (!expect_type(c, v, JSON_OBJECT, "\"flag_values\""))
        return;
    check_keys(c, v, "\"flag_values\"", keys, 4);
    if ((e = json_get(v, "crit_chance"))
            && get_int(c, e, "\"crit_chance\"", 1, 32, &n)) {
        if (n & (n - 1))
            perr(c, e, "\"crit_chance\" should be 1, 2, 4, 8, 16 or 32 "
                    "(a 1 in that many chance), not %d", n);
        else
            p->crit_chance = n;
    }
    if ((e = json_get(v, "bonk_damage")))
        get_int(c, e, "\"bonk_damage\"", 0, 80, &p->bonk_damage);
    if ((e = json_get(v, "max_keys")))
        get_int(c, e, "\"max_keys\"", 1, 9, &p->max_keys);
    if ((e = json_get(v, "max_herbs")))
        get_int(c, e, "\"max_herbs\"", 0, 9, &p->max_herbs);
}

/**
 * "princess": { "map": ..., "x": ..., "y": ... }, where Gwaelin is held. It
 * must be one of the places Random Princess Location can put her, which is
 * checked in random_princess_location().
 */
static void parse_princess(pctx *c, const json_value *v)
{
    static const char *const keys[] = { "map", "x", "y" };
    int map, x, y;
    BOOL ok;

    if (!expect_type(c, v, JSON_OBJECT, "\"princess\""))
        return;
    check_keys(c, v, "\"princess\"", keys, 3);
    ok = get_name(c, json_get(v, "map"), "princess map", map_names,
            MAP_NAME_COUNT, &map);
    ok = get_int(c, json_get(v, "x"), "princess x", 0, 31, &x) && ok;
    ok = get_int(c, json_get(v, "y"), "princess y", 0, 31, &y) && ok;
    if (ok) {
        c->p->has_princess = TRUE;
        c->p->princess.map = (uint8_t)map;
        c->p->princess.x = (uint8_t)x;
        c->p->princess.y = (uint8_t)y;
    }
}

const char *plando_map_name(int map)
{
    if (map <= 0 || map >= (int)MAP_NAME_COUNT)
        return "?";
    return map_names[map];
}

static void parse_seed(pctx *c, const json_value *v)
{
    char *end;

    if (v->type == JSON_NUMBER) {
        if (v->number < 0 || v->number != floor(v->number)
                || v->number > 9007199254740992.0) {
            perr(c, v, "\"seed\" should be a non-negative whole number (use "
                    "a string for very large seeds)");
            return;
        }
        c->p->seed = (uint64_t)v->number;
    } else if (v->type == JSON_STRING) {
        c->p->seed = strtoull(v->string, &end, 10);
        if (!*v->string || *end) {
            perr(c, v, "\"seed\" should be a number");
            return;
        }
    } else {
        perr(c, v, "\"seed\" should be a number");
        return;
    }
    c->p->has_seed = TRUE;
}

/* ------------------------------------------------------------------------ */
/* NPCs: vendors, the disguised Dragonlord and dialog text                   */
/* ------------------------------------------------------------------------ */

/* The areas of the NPC tables, in the order npc_shenanigans() numbers them.
 * NPCs are named after their area and their number in it ("kol_3"). */
static const char *const npc_area_names[12] = {
    "tantegel", "tantegel_throne_room", "charlock_throne_room", "kol",
    "brecconary", "garinham", "cantlin", "rimuldar", "tantegel_basement",
    "northern_shrine", "southern_shrine", "tantegel_after"
};

/* The vendors Shuffle Vendors moves around (dialog control bytes), named
 * after the NPC who has them in the original game */
static const struct {
    uint8_t ctrl;
    const char *name;
} vendor_roles[PLANDO_VENDOR_COUNT] = {
    { 0x00, "kol_weapons" }, { 0x01, "brecconary_weapons" },
    { 0x02, "garinham_weapons" }, { 0x03, "cantlin_weapons_1" },
    { 0x04, "cantlin_weapons_2" }, { 0x05, "cantlin_weapons_3" },
    { 0x06, "rimuldar_weapons" }, { 0x07, "kol_items" },
    { 0x08, "brecconary_items" }, { 0x09, "garinham_items" },
    { 0x0a, "cantlin_items_1" }, { 0x0b, "cantlin_items_2" },
    { 0x0c, "cantlin_keys" }, { 0x0d, "rimuldar_keys" },
        { 0x0e, "tantegel_keys" },
    { 0x0f, "brecconary_fairy_water" }, { 0x10, "cantlin_fairy_water" },
    { 0x45, "cantlin_radishes" }
};

/* The original Dragonlord */
#define VANILLA_DRAGONLORD "charlock_throne_room_1"

/* Text: the alphabet's punctuation, and the game's codes with a name */
static const struct {
    uint8_t byte;
    char ch;
} text_punct[] = {
    { 0x3e, '[' }, { 0x3f, ']' }, { 0x41, '*' }, { 0x42, '>' }, { 0x44, ':' },
    { 0x45, '=' }, { 0x47, '.' }, { 0x48, ',' }, { 0x49, '-' }, { 0x4b, '?' },
    { 0x4c, '!' }, { 0x4d, ';' }, { 0x4e, ')' }, { 0x4f, '(' }, { 0x50, '`' },
    { 0x5f, ' ' }
};
static const struct {
    uint8_t byte;
    const char *name;
} text_tokens[] = {
    { 0xf8, "name" }, { 0xf7, "item" }, { 0xf5, "amount" }, { 0xf4, "enemy" },
    { 0xf6, "spell" }, { 0xf0, "points" }, { 0xfb, "wait" }
};

/*
 * The game copies each word of text into a 24 byte buffer ($6514), with the
 * character that ends it, and doesn't check its length: a longer word
 * overwrites what comes after it and the text goes wrong.
 */
#define TEXT_MAX_WORD 23

/** The longest a code's text can make a word */
static int text_code_width(uint8_t b)
{
    switch (b) {
        case 0xf8: return 8;    /* name */
        case 0xf5: return 5;    /* amount */
        case 0xf0: return 6;    /* points: " Points" */
        case 0xf7: case 0xf4: case 0xf6: return 10;  /* item, enemy, spell */
        default: return 1;
    }
}

/** Whether a byte ends a word (as the game's $B8F9 decides) */
static BOOL text_word_end(uint8_t b)
{
    return b >= 0xfa || b == 0x5f || b == 0x47 || b == 0x48 || b == 0x40
            || b == 0x52;
}

static BOOL text_is_letter(char ch)
{
    return (ch >= '0' && ch <= '9') || (ch >= 'a' && ch <= 'z')
            || (ch >= 'A' && ch <= 'Z');
}

/**
 * Converts dialog text from the plando format (see PLANDO.md and
 * tools/make_npc_data.py, which must agree) to the game's bytes.
 *
 * @return The length, or -1 with an error message in err.
 */
static int encode_text(const char *s, uint8_t *out, size_t max, char *err,
        size_t errsize)
{
    size_t i, j, n = 0, len = strlen(s), start = 0, src[PLANDO_MAX_DIALOG];
    char prev, next, name[16];
    const char *end;
    int b, width = 0;

    for (i=0; i < len; i++) {
        if (n >= max || n >= PLANDO_MAX_DIALOG) {
            snprintf(err, errsize, "it is too long");
            return -1;
        }
        src[n] = i;
        if (s[i] == '{') {
            end = strchr(s + i, '}');
            if (!end || end - s - i - 1 >= (int)sizeof(name)) {
                snprintf(err, errsize, "\"{\" without a matching \"}\"");
                return -1;
            }
            memcpy(name, s + i + 1, end - s - i - 1);
            name[end - s - i - 1] = '\0';
            b = -1;
            for (j=0; j < sizeof(text_tokens) / sizeof(text_tokens[0]); j++)
                if (!strcmp(name, text_tokens[j].name))
                    b = text_tokens[j].byte;
            if (b < 0 && strlen(name) == 2
                    && strspn(name, "0123456789abcdefABCDEF") == 2)
                sscanf(name, "%2x", &b);
            if (b < 0 || b == 0xfc) {
                snprintf(err, errsize, "unknown code {%s}", name);
                return -1;
            }
            out[n++] = b;
            i = end - s;
            continue;
        }
        if (s[i] == '.' && s[i + 1] == '\'') {
            out[n++] = 0x52;
            i++;
            continue;
        }
        if (s[i] == '\'') {
            prev = i ? s[i - 1] : '\0';
            next = s[i + 1];
            if ((text_is_letter(prev) || prev == '}')
                    && (text_is_letter(next) || next == ' '))
                out[n++] = 0x53;   /* in a word */
            else if (!prev || prev == ' ' || prev == '`' || prev == '\n')
                out[n++] = 0x54;   /* at the start of a word */
            else
                out[n++] = 0x40;   /* closing quote */
            continue;
        }
        if (s[i] == '\n') {
            out[n++] = 0xfd;
            continue;
        }
        if (s[i] >= '0' && s[i] <= '9') {
            out[n++] = s[i] - '0';
            continue;
        }
        if (s[i] >= 'a' && s[i] <= 'z') {
            out[n++] = s[i] - 'a' + 10;
            continue;
        }
        if (s[i] >= 'A' && s[i] <= 'Z') {
            out[n++] = s[i] - 'A' + 36;
            continue;
        }
        b = -1;
        for (j=0; j < sizeof(text_punct) / sizeof(text_punct[0]); j++)
            if (s[i] == text_punct[j].ch)
                b = text_punct[j].byte;
        if (b < 0) {
            snprintf(err, errsize, "the game has no '%c' character", s[i]);
            return -1;
        }
        out[n++] = b;
    }
    for (j=0; j < n; j++) {
        if (text_word_end(out[j])) {
            width = 0;
            continue;
        }
        if (!width || out[j] == 0xf0)   /* {points} is " Points" */
            start = src[j];
        if (out[j] == 0xf0)
            width = 0;
        width += text_code_width(out[j]);
        if (width > TEXT_MAX_WORD) {
            for (i=start; i < len && i - start < 24; i++)
                if (s[i] == ' ' || s[i] == '\n' || s[i] == '.' || s[i] == ',')
                    break;
            snprintf(err, errsize, "\"%.*s%s\" is too long for one word "
                    "(the game's limit is %d letters)",
                    (int)(i - start < 20 ? i - start : 20), s + start,
                    i - start > 20 ? "..." : "", TEXT_MAX_WORD);
            return -1;
        }
    }
    return (int)n;
}

static void parse_npcs(pctx *c, const json_value *npcs)
{
    static const char *const keys[] = { "vendors", "dragonlord", "dialog" };
    dw_plando *p = c->p;
    const json_value *v, *item;
    size_t i, j;
    int n, len;
    char *endp, err[96];
    uint8_t buf[PLANDO_MAX_DIALOG];

    if (!expect_type(c, npcs, JSON_OBJECT, "\"npcs\""))
        return;
    check_keys(c, npcs, "\"npcs\"", keys, 3);

    v = json_get(npcs, "vendors");
    if (v && expect_type(c, v, JSON_OBJECT, "npcs \"vendors\"")) {
        for (i=0; i < v->count; i++) {
            if (is_comment_key(v->keys[i]))
                continue;
            item = v->items[i];
            if (p->vendor_count >= PLANDO_VENDOR_COUNT
                    || strlen(v->keys[i]) >= sizeof(p->vendor_npc[0])) {
                perr(c, item, "too many vendors (or a name that is too long)");
                break;
            }
            if (!expect_type(c, item, JSON_STRING, "vendor"))
                continue;
            for (j=0; j < PLANDO_VENDOR_COUNT; j++)
                if (!strcmp(item->string, vendor_roles[j].name))
                    break;
            if (j == PLANDO_VENDOR_COUNT) {
                perr(c, item, "\"%s\" is not a vendor. See PLANDO.md for the "
                        "list.", item->string);
                continue;
            }
            strcpy(p->vendor_npc[p->vendor_count], v->keys[i]);
            p->vendor_role[p->vendor_count++] = j;
            p->has_npcs = TRUE;
        }
    }

    v = json_get(npcs, "dragonlord");
    if (v && expect_type(c, v, JSON_STRING, "npcs \"dragonlord\"")) {
        if (strlen(v->string) >= sizeof(p->dragonlord)) {
            perr(c, v, "\"%s\" is not an NPC", v->string);
        } else {
            strcpy(p->dragonlord, v->string);
            p->has_dragonlord = strcmp(v->string, VANILLA_DRAGONLORD) != 0;
            p->has_npcs = TRUE;
        }
    }

    v = json_get(npcs, "dialog");
    if (v && expect_type(c, v, JSON_OBJECT, "npcs \"dialog\"")) {
        for (i=0; i < v->count; i++) {
            if (is_comment_key(v->keys[i]))
                continue;
            item = v->items[i];
            n = (int)strtol(v->keys[i], &endp, 10);
            if (*endp || !*v->keys[i] || n < 0 || n >= PLANDO_DIALOG_COUNT) {
                perr(c, item, "dialog \"%s\" should be a dialog number from 0 "
                        "to %d", v->keys[i], PLANDO_DIALOG_COUNT - 1);
                continue;
            }
            if (!expect_type(c, item, JSON_STRING, "dialog text"))
                continue;
            len = encode_text(item->string, buf, sizeof(buf), err, sizeof(err));
            if (len < 0) {
                perr(c, item, "dialog %d: %s", n, err);
                continue;
            }
            free(p->dialog[n]);
            p->dialog[n] = malloc(len ? len : 1);
            memcpy(p->dialog[n], buf, len);
            p->dialog_len[n] = len;
            p->has_npcs = TRUE;
        }
    }
}

dw_plando *plando_parse(const char *text)
{
    static const char *const keys[] = {
        "format", "version", "name", "flags", "seed", "world", "treasures",
        "enemies", "fixed_encounters", "player", "shops", "encounters",
        "stairs", "npcs", "princess", "music", "town_entrances",
        "flag_values"
    };
    char err[256];
    json_value *root, *v;
    dw_plando *p;
    pctx c;
    int version, i, j;

    root = json_parse(text, err, sizeof(err));
    if (!root) {
        fprintf(stderr, "Unable to read plando file. %s\n", err);
        return NULL;
    }

    p = calloc(1, sizeof(dw_plando));
    c.p = p;
    c.errors = 0;
    for (i=0; i < PLANDO_ENEMY_COUNT; i++)
        for (j=0; j < PE_FIELD_COUNT; j++)
            p->enemy[i][j] = PLANDO_UNSET;
    for (i=0; i < 3; i++)
        p->spikes[i] = PLANDO_UNSET;
    for (i=0; i < PLANDO_MAX_CHESTS; i++) {
        p->chest_guard[i] = PLANDO_UNSET;
        p->chest_gold[i][0] = p->chest_gold[i][1] = PLANDO_UNSET;
    }
    for (i=0; i < 2; i++)
        p->search_guard[i] = PLANDO_UNSET;
    for (i=0; i < 3; i++)
        p->search_gold[i][0] = p->search_gold[i][1] = PLANDO_UNSET;
    for (i=0; i < 10; i++)
        p->spell_cost[i] = PLANDO_UNSET;
    for (i=0; i < PLANDO_EQUIPMENT_COUNT; i++)
        p->price[i] = PLANDO_UNSET;
    for (i=0; i < PLANDO_DUNGEON_ZONES; i++)
        p->dungeon_zone[i] = PLANDO_UNSET;
    for (i=0; i < 5; i++)
        p->inn_price[i] = PLANDO_UNSET;
    for (i=0; i < 3; i++)
        p->key_price[i] = PLANDO_UNSET;
    for (i=0; i < 29; i++)
        p->map_music[i] = PLANDO_UNSET;
    for (i=0; i < 6; i++)
        p->event_music[i] = PLANDO_UNSET;
    p->flute_song = PLANDO_UNSET;
    for (i=0; i < 6; i++)
        p->town_entrance[i] = PLANDO_UNSET;
    p->crit_chance = p->bonk_damage = p->max_keys = p->max_herbs = PLANDO_UNSET;
    strcpy(p->name, "Plando");

    if (!expect_type(&c, root, JSON_OBJECT, "The plando file")) {
        json_free(root);
        free(p);
        return NULL;
    }
    check_keys(&c, root, "the plando file", keys, sizeof(keys) / sizeof(char*));

    v = json_get(root, "format");
    if (v && (v->type != JSON_STRING || strcmp(v->string, PLANDO_FORMAT_NAME)))
        perr(&c, v, "\"format\" should be \"%s\"", PLANDO_FORMAT_NAME);
    v = json_get(root, "version");
    if (v && get_int(&c, v, "\"version\"", 0, 1000, &version)
            && version > PLANDO_FORMAT_VERSION)
        perr(&c, v, "this plando file is version %d, but this program only "
                "supports up to version %d", version, PLANDO_FORMAT_VERSION);

    if ((v = json_get(root, "name"))
            && expect_type(&c, v, JSON_STRING, "\"name\"")) {
        strncpy(p->name, v->string, sizeof(p->name) - 1);
    }
    if ((v = json_get(root, "flags"))
            && expect_type(&c, v, JSON_STRING, "\"flags\"")) {
        if (strlen(v->string) > 40) {
            perr(&c, v, "\"flags\" is too long");
        } else {
            strcpy(p->flags, v->string);
            p->has_flags = TRUE;
        }
    }
    if ((v = json_get(root, "seed")))
        parse_seed(&c, v);

    if ((v = json_get(root, "world")))
        parse_world(&c, v);
    if ((v = json_get(root, "treasures")))
        parse_treasures(&c, v);
    if ((v = json_get(root, "enemies")))
        parse_enemies(&c, v);
    if ((v = json_get(root, "fixed_encounters")))
        parse_spikes(&c, v);
    if ((v = json_get(root, "player")))
        parse_player(&c, v);
    if ((v = json_get(root, "shops")))
        parse_shops(&c, v);
    if ((v = json_get(root, "encounters")))
        parse_encounters(&c, v);
    if ((v = json_get(root, "stairs")))
        parse_stairs(&c, v);
    if ((v = json_get(root, "npcs")))
        parse_npcs(&c, v);
    if ((v = json_get(root, "princess")))
        parse_princess(&c, v);
    if ((v = json_get(root, "music")))
        parse_music(&c, v);
    if ((v = json_get(root, "town_entrances")))
        parse_town_entrances(&c, v);
    if ((v = json_get(root, "flag_values")))
        parse_flag_values(&c, v);

    json_free(root);
    if (c.errors) {
        fprintf(stderr, "The plando file has %d error%s.\n", c.errors,
                c.errors == 1 ? "" : "s");
        plando_free(p);
        return NULL;
    }
    return p;
}

void plando_free(dw_plando *plando)
{
    int i;

    if (!plando)
        return;
    for (i=0; i < PLANDO_DIALOG_COUNT; i++)
        free(plando->dialog[i]);
    free(plando);
}

/* ------------------------------------------------------------------------ */
/* Flags                                                                     */
/* ------------------------------------------------------------------------ */

/** Sets a multi-bit flag field to 0 if it has one of the listed values */
static void clear_field_if(uint8_t *byte, uint8_t mask, int shift, int value)
{
    if (((*byte & mask) >> shift) == value)
        *byte &= ~mask;
}

void plando_sanitize_flags(dw_rom *rom)
{
    uint8_t *f = rom->flags;
    size_t i;

    printf("Plando mode: turning off randomization flags...\n");

    /* the first 13 bytes use 2 bits per flag: 01 = on, 10 = maybe.
     * "Maybe" is random, so it becomes off. */
    for (i=0; i < 13; i++)
        f[i] &= 0x55;

    f[0]  = 0;     /* shuffle chests, random chest locations, growth, map */
    f[1]  = 0;     /* spells, shops, prices, xp requirements */
    f[2]  &= ~0xc0;  /* heal/hurt before more (spells) */
    /* Stair Shuffle stays: the plando's "stairs" decide where they lead */
    f[5]  = 0;     /* attack patterns, zones, enemy stats, enemy drops */
    f[6]  &= ~0xc0;  /* consistent stats (random enemy stats only) */
    f[9]  &= ~0xc0;  /* no hurtmore: the plando decides spells */
    f[10] &= ~0x3f;  /* no armor in charlock, rotate dungeons, big swamp */
    f[13] = 0;       /* map size, very fast/fast xp, summer sale, guards */
    f[14] &= ~0x80;  /* randomize music */

    /* the rest are multi-valued options. Remove random values */
    clear_field_if(&f[15], 0xc0, 6, 2);   /* inn in charlock: random */
    clear_field_if(&f[15], 0xc0, 6, 3);
    f[15] &= ~0x3f;  /* only healmore, shuffle inn prices, key prices */
    f[16] &= ~0xec;  /* shuffle vendors, flute music, disguised dragonlord */
    clear_field_if(&f[16], 0x03, 0, 2);   /* magic herbs: random */
    clear_field_if(&f[16], 0x03, 0, 3);
    clear_field_if(&f[17], 0x0c, 2, 2);   /* crit DL1 */
    clear_field_if(&f[17], 0x0c, 2, 3);
    clear_field_if(&f[17], 0x03, 0, 2);   /* crit DL2 */
    clear_field_if(&f[17], 0x03, 0, 3);
    if ((CRIT_CHANCE(rom) == 4 && rom->plando->crit_chance == PLANDO_UNSET)
            || CRIT_CHANCE(rom) >= 6) {
        /* random crit chance becomes vanilla, unless "flag_values" says */
        f[17] = (f[17] & ~0x70) | 0x10;
    }
    if (rom->plando->bonk_damage == PLANDO_UNSET)
        clear_field_if(&f[18], 0xe0, 5, 5);   /* damage bonks: random amount */
    clear_field_if(&f[18], 0xe0, 5, 7);
    clear_field_if(&f[18], 0x18, 3, 2);   /* discardable flute */
    clear_field_if(&f[18], 0x18, 3, 3);
    clear_field_if(&f[18], 0x06, 1, 3);   /* formidable flute */
    f[18] &= ~0x01;  /* level 1 radiant: the plando decides spells */
    for (i=0; i < 4; i++) {               /* 2 bit fields: 2/3 = random */
        clear_field_if(&f[19], 0xc0 >> (i*2), 6 - i*2, 2);
        clear_field_if(&f[19], 0xc0 >> (i*2), 6 - i*2, 3);
        clear_field_if(&f[20], 0xc0 >> (i*2), 6 - i*2, 2);
        clear_field_if(&f[20], 0xc0 >> (i*2), 6 - i*2, 3);
        clear_field_if(&f[23], 0xc0 >> (i*2), 6 - i*2, 2);
        clear_field_if(&f[23], 0xc0 >> (i*2), 6 - i*2, 3);
    }
    /* max keys and max herbs: random, unless "flag_values" says how many */
    if (MAX_KEYS(rom) != 1 || rom->plando->max_keys == PLANDO_UNSET)
        f[19] &= ~0x03;
    f[20] &= ~0x30;  /* summer sale chance */
    if (MAX_HERBS(rom) != 1 || rom->plando->max_herbs == PLANDO_UNSET)
        f[23] &= ~0x0c;
    f[23] &= ~0x03;  /* random spell costs */
    if (DWX_RUN_MECHANICS(rom) >= 5)
        f[21] &= ~0xe0;
    if (CHEST_GOLD_AMOUNT(rom) == 3 || CHEST_GOLD_AMOUNT(rom) >= 5)
        f[21] &= ~0x1c;
    /* Random Princess Location stays: the plando's "princess" decides where */
    clear_field_if(&f[21], 0x03, 0, 2);
    clear_field_if(&f[21], 0x03, 0, 3);
    f[22] &= ~0x46;  /* level 1 repel, normalized xp/gold */
    clear_field_if(&f[22], 0x18, 3, 3);   /* hints: one of the above */
    clear_field_if(&f[24], 0x60, 5, 2);   /* masked locations */
    clear_field_if(&f[24], 0x60, 5, 3);
    if (BUILD_OPTIONS(rom) >= 4)
        f[24] &= ~0x1c;
    f[24] &= ~0x03;  /* random town entrances */
}

/* ------------------------------------------------------------------------ */
/* Applying the plando to the ROM                                            */
/* ------------------------------------------------------------------------ */

static BOOL tile_walkable(uint8_t tile)
{
    return tile != TILE_WATER && tile != TILE_MOUNTAIN && tile != TILE_BLOCK;
}

static BOOL is_landmark_tile(uint8_t tile)
{
    return tile == TILE_TOWN || tile == TILE_CAVE || tile == TILE_CASTLE
            || tile == TILE_STAIRS;
}

static dw_border_tile border_for_tile(uint8_t tile)
{
    switch(tile) {
        case TILE_DESERT: return BORDER_DESERT;
        case TILE_HILL:   return BORDER_HILL;
        case TILE_SWAMP:  return BORDER_SWAMP;
        case TILE_TREES:  return BORDER_TREES;
        default:          return BORDER_GRASS;
    }
}

BOOL plando_apply_treasures(dw_rom *rom)
{
    dw_plando *p = rom->plando;

    if (!p->has_treasures) {
        /* the original game's chests (with the randomizer's changes) */
        do_chest_flags(rom);
        return TRUE;
    }
    plando_place_chests(rom, p->chests, p->chest_count, p->search_items);
    return TRUE;
}

/* The gold chest code from rewrite_search_take_code() in chests.c: the
 * amount is base + (random & mask), set up with immediate loads that
 * chest_gold_amount() in dwr.c changes. */
#define GOLD_CODE       0xe337  /* lda #mask ... bne $e365 (14 bytes) */
#define GOLD_MASK       0xe338
#define GOLD_BASE_LO    0xe33c
#define GOLD_BASE_HI    0xe340
#define GOLD_ADD        0xe365  /* adds the random part, gives the gold */
#define MAX_GOLD_TIERS  (PLANDO_MAX_CHESTS + 3 + 1)
/* rewrite_search_take_code() in chests.c: the SEARCH code ends a find with
 * jmp $e224 (TAKE's code for the item in A); $e18a is "nothing here" */
#define SEARCH_FOUND_JMP 0xe12d
#define SEARCH_ITEMS     0xe13f
#define SEARCH_NOTHING   0xe18a
#define TAKE_ITEM        0xe224
#define OPENED_CHESTS    0x601c  /* (x, y) of the chests opened on this map */

/**
 * Returns the tier for an amount, adding it to the table if it's new.
 */
static size_t gold_tier(uint16_t *base, uint8_t *mask, size_t *n, int b, int m)
{
    size_t tier;

    for (tier=1; tier < *n; tier++)
        if (base[tier] == b && mask[tier] == m)
            return tier;
    base[*n] = b;
    mask[*n] = m;
    return (*n)++;
}

/**
 * Search spots with gold: the game gives an item found by searching every
 * time, which is fine for the quest items it was made for (the TAKE code
 * checks that the hero doesn't have them yet), but gold could be had again
 * and again. This makes the SEARCH code put the spot on the list of opened
 * chests when it gives gold, and find nothing while it's on the list. The
 * list is what makes opened chests look opened; it only holds chest tiles
 * that way, so another tile on it looks the same.
 */
static void search_gold_once(dw_rom *rom)
{
    uint16_t h;

    if (rom->content[SEARCH_FOUND_JMP] != 0x4c ||
            rom->content[SEARCH_FOUND_JMP + 1] != (TAKE_ITEM & 0xff) ||
            rom->content[SEARCH_FOUND_JMP + 2] != (TAKE_ITEM >> 8)) {
        fprintf(stderr, "Plando warning: the SEARCH code isn't where it "
                "should be, so gold at a search spot can be found again "
                "and again.\n");
        return;
    }
    h = find_free_space(rom->content, 0xc422, 67);
    vpatch(rom, SEARCH_FOUND_JMP + 1, 2, h & 0xff, h >> 8);
    vpatch(rom, h, 67,
        /* A = the search item, X = the search spot, $0e = $ff (searching) */
        0xc9, GOLD,                     /*    cmp #GOLD                     */
        0x90, 0x35,                     /*    bcc go     ; not gold         */
        0xa0, 0x00,                     /*    ldy #0                        */
        0xa5, 0x3a,                     /* -  lda X_POS  ; on the list?     */
        0xd9, OPENED_CHESTS & 0xff, OPENED_CHESTS >> 8,  /* cmp list,y      */
        0xd0, 0x07,                     /*    bne +                         */
        0xa5, 0x3b,                     /*    lda Y_POS                     */
        0xd9, (OPENED_CHESTS + 1) & 0xff, OPENED_CHESTS >> 8, /* cmp list+1,y */
        0xf0, 0x28,                     /*    beq taken                     */
        0xc8,                           /* +  iny                           */
        0xc8,                           /*    iny                           */
        0xc0, 0x10,                     /*    cpy #16                       */
        0xd0, 0xec,                     /*    bne -                         */
        0xa0, 0x00,                     /*    ldy #0     ; add it in the    */
        0xb9, OPENED_CHESTS & 0xff, OPENED_CHESTS >> 8, /* - lda list,y ; first free entry */
        0x19, (OPENED_CHESTS + 1) & 0xff, OPENED_CHESTS >> 8, /* ora list+1,y */
        0xf0, 0x08,                     /*    beq +                         */
        0xc8,                           /*    iny                           */
        0xc8,                           /*    iny                           */
        0xc0, 0x10,                     /*    cpy #16                       */
        0xd0, 0xf2,                     /*    bne -                         */
        0xf0, 0x0a,                     /*    beq give   ; the list's full  */
        0xa5, 0x3a,                     /* +  lda X_POS                     */
        0x99, OPENED_CHESTS & 0xff, OPENED_CHESTS >> 8, /* sta list,y       */
        0xa5, 0x3b,                     /*    lda Y_POS                     */
        0x99, (OPENED_CHESTS + 1) & 0xff, OPENED_CHESTS >> 8, /* sta list+1,y */
        0xbd, SEARCH_ITEMS & 0xff, SEARCH_ITEMS >> 8, /* give: lda item,x   */
        0x4c, TAKE_ITEM & 0xff, TAKE_ITEM >> 8,       /* go: jmp $e224      */
        0xa9, 0x00,                     /* taken: lda #0                    */
        0x85, 0x0e,                     /*    sta $0e    ; not searching    */
        0x4c, SEARCH_NOTHING & 0xff, SEARCH_NOTHING >> 8); /* jmp $e18a     */
}

/**
 * Gives chests and search spots their own gold amounts. Item GOLD keeps the
 * amount from the flags; GOLD + n uses entry n of a new table of amounts. Run
 * after chest_gold_amount() and after anything that changes chest contents.
 */
BOOL plando_apply_gold(dw_rom *rom)
{
    dw_plando *p = rom->plando;
    dwr_search_table *search = rom->search_table;
    uint16_t base[MAX_GOLD_TIERS];
    uint8_t mask[MAX_GOLD_TIERS];
    uint16_t code, table;
    size_t i, j, n, size;
    BOOL search_gold = FALSE;

    /* The list of opened chests has positions but no maps, so a gold search
     * spot on it would also open every chest at the same x and y. */
    for (i=0; i < 3; i++) {
        if (search->item[i] != GOLD)
            continue;
        for (j=0; j < CHEST_COUNT; j++) {
            if (rom->chests[j].x == search->x[i] &&
                    rom->chests[j].y == search->y[i]) {
                fprintf(stderr, "Plando error: the %s search spot holds gold "
                        "and is at (%d, %d), the same position as the chest "
                        "in %s. The game remembers found gold by position "
                        "only, so that chest would look already opened. Move "
                        "the chest or the search spot, or put something "
                        "other than gold there.\n", search_names[i],
                        search->x[i], search->y[i],
                        map_names[rom->chests[j].map]);
                return FALSE;
            }
        }
    }

    n = 1;
    base[0] = rom->content[GOLD_BASE_LO] | (rom->content[GOLD_BASE_HI] << 8);
    mask[0] = rom->content[GOLD_MASK];
    for (i=0; i < p->chest_count; i++) {
        if (p->chest_gold[i][0] == PLANDO_UNSET)
            continue;
        if (rom->chests[i].item != GOLD)
            continue;  /* e.g. a flag replaced it */
        rom->chests[i].item = GOLD + gold_tier(base, mask, &n,
                p->chest_gold[i][0], p->chest_gold[i][1] - p->chest_gold[i][0]);
    }
    for (i=0; i < 3; i++) {
        if (search->item[i] != GOLD)
            continue;
        search_gold = TRUE;
        if (p->search_gold[i][0] != PLANDO_UNSET)
            search->item[i] = GOLD + gold_tier(base, mask, &n,
                    p->search_gold[i][0],
                    p->search_gold[i][1] - p->search_gold[i][0]);
    }
    if (search_gold)
        search_gold_once(rom);
    if (n == 1)
        return TRUE;

    /* The table comes first, as (mask, base lo, base hi) for each amount, and
     * the code after it. find_free_space() takes 0xff bytes as free, so the
     * block has to end with code (not a table byte that may be 0xff), and
     * interleaving keeps runs of 0xff in the table short. */
    printf("Setting gold chest amounts...\n");
    size = 3 * n + 37;
    table = find_free_space(rom->content, 0xc422, size);
    code = table + 3 * n;
    for (i=0; i < n; i++) {
        rom->content[table + 3*i] = mask[i];
        rom->content[table + 3*i + 1] = base[i] & 0xff;
        rom->content[table + 3*i + 2] = base[i] >> 8;
    }
    vpatch(rom, GOLD_CODE, 3, 0x4c, code & 0xff, code >> 8); /* jmp code */
    /* The code after $e365 must see what a normal gold chest leaves: X as it
     * was (kept on the stack) and the chest item in $de as GOLD (the dialog
     * code reads it, and other values overflow the hero's gold and XP). */
    vpatch(rom, code, 37,
        0x38,                                   /* sec                      */
        0xe9, GOLD,                             /* sbc #GOLD  ; the tier    */
        0x85, 0x3e,                             /* sta $3e                  */
        0x8a,                                   /* txa                      */
        0x48,                                   /* pha                      */
        0xa5, 0x3e,                             /* lda $3e                  */
        0x0a,                                   /* asl a                    */
        0x65, 0x3e,                             /* adc $3e    ; tier * 3    */
        0xaa,                                   /* tax                      */
        0xbd, table & 0xff, table >> 8,         /* lda mask,x               */
        0x85, 0x3e,                             /* sta $3e                  */
        0xbd, (table + 1) & 0xff, (table + 1) >> 8,     /* lda base_lo,x    */
        0x85, 0x00,                             /* sta $00                  */
        0xbd, (table + 2) & 0xff, (table + 2) >> 8,     /* lda base_hi,x    */
        0x85, 0x01,                             /* sta $01                  */
        0x68,                                   /* pla                      */
        0xaa,                                   /* tax                      */
        0xa9, GOLD,                             /* lda #GOLD                */
        0x85, 0xde,                             /* sta $de    ; chest item  */
        0x4c, GOLD_ADD & 0xff, GOLD_ADD >> 8);  /* jmp $e365                */
    return TRUE;
}

BOOL plando_apply_world(dw_rom *rom)
{
    dw_plando *p = rom->plando;
    dw_map *map = &rom->map;
    dw_warp *warp;
    int i, j, x, y, cx, cy, errors = 0;
    uint8_t under;
    BOOL found;
    plando_point drop, bridge;

    if (!p->has_world) {
        printf("No world in the plando file, keeping the original map...\n");
        if (OPEN_CHARLOCK(rom)) {
            printf("Leaving Charlock open...\n");
            map->tiles[map->rainbow_bridge->x][map->rainbow_bridge->y] =
                    TILE_BRIDGE;
            if (!map_encode(map)) {
                fprintf(stderr, "Plando error: the original map has no room "
                        "for the bridge that Open Charlock adds. Include a "
                        "\"world\" in the plando file and simplify the map "
                        "slightly.\n");
                return FALSE;
            }
        }
        return TRUE;
    }
    printf("Building the plando world map...\n");

    memcpy(map->tiles, p->tiles, sizeof(map->tiles));
    cx = p->loc[PLANDO_LOC_CHARLOCK].x;
    cy = p->loc[PLANDO_LOC_CHARLOCK].y;

    if (p->stamp_charlock) {
        /* the same structure the randomizer builds for random maps */
        for (i = -3; i <= 3; i++)
            for (j = -3; j <= 3; j++)
                if (i < 0 || j != 0)
                    map->tiles[cx + i][cy + j] = TILE_BLOCK;
        for (i = -2; i <= 2; i++)
            for (j = -2; j <= 2; j++)
                map->tiles[cx + i][cy + j] = TILE_WATER;
        for (i = -1; i <= 1; i++)
            for (j = -1; j <= 1; j++)
                map->tiles[cx + i][cy + j] = TILE_SWAMP;
    }

    for (i=0; i < PLANDO_LOC_COUNT; i++) {
        warp = &map->warps_from[location_warps[i]];
        if (p->placement[i] == PLANDO_PLACE_IN_TANTEGEL) {
            warp->map = TANTEGEL;
            warp->x = 29;
            warp->y = 29;
            continue;
        }
        if (p->placement[i] == PLANDO_PLACE_IN_GARINHAM) {
            warp->map = GARINHAM;
            warp->x = 19;
            warp->y = 0;
            continue;
        }
        x = p->loc[i].x;
        y = p->loc[i].y;
        warp->map = OVERWORLD;
        warp->x = x;
        warp->y = y;
        under = map->tiles[x][y];
        if (is_landmark_tile(under)) {
            /* The tile was drawn as a landmark already, so we have to guess
             * what is under it. Do the same as the randomizer does. */
            under = x > 0 ? map->tiles[x-1][y] : TILE_GRASS;
            if (!tile_walkable(under) && x < 119)
                under = map->tiles[x+1][y];
        } else {
            map->tiles[x][y] = location_tiles[i];
        }
        if (location_border_map[i] == NO_MAP)
            continue;
        if (p->border[i] != PLANDO_UNSET)
            map->meta[location_border_map[i]].border = p->border[i];
        else
            map->meta[location_border_map[i]].border = border_for_tile(under);
    }

    /* make sure no landmark tiles are left without a warp */
    for (x=0; x < 120; x++) {
        for (y=0; y < 120; y++) {
            if (!is_landmark_tile(map->tiles[x][y]))
                continue;
            found = FALSE;
            for (i=0; i < PLANDO_LOC_COUNT; i++) {
                if (p->placement[i] == PLANDO_PLACE_OVERWORLD
                        && p->loc[i].x == x && p->loc[i].y == y)
                    found = TRUE;
            }
            if (!found) {
                fprintf(stderr, "Plando error: there is a town/cave/castle/"
                        "stairs tile at (%d, %d) which isn't one of the locations\n",
                        x, y);
                errors++;
            }
        }
    }

    /* the rainbow bridge */
    drop.x = cx + 3;
    drop.y = cy;
    bridge.x = cx + 2;
    bridge.y = cy;
    if (p->has_rainbow_drop)
        drop = p->rainbow_drop;
    if (p->has_rainbow_bridge)
        bridge = p->rainbow_bridge;
    if (drop.x > 119 || bridge.x > 119) {
        fprintf(stderr, "Plando error: the default rainbow bridge location "
                "is off the map. Set \"rainbow_drop\" and \"rainbow_bridge\"\n");
        errors++;
    }
    map->rainbow_drop->x = drop.x;
    map->rainbow_drop->y = drop.y;
    map->rainbow_bridge->x = bridge.x;
    map->rainbow_bridge->y = bridge.y;
    if (OPEN_CHARLOCK(rom)) {
        printf("Leaving Charlock open...\n");
        if (bridge.x < 120)
            map->tiles[bridge.x][bridge.y] = TILE_BRIDGE;
    }

    /* Tantegel: Gwaelin's love and where return/wings take you */
    x = p->loc[PLANDO_LOC_TANTEGEL].x;
    y = p->loc[PLANDO_LOC_TANTEGEL].y;
    map->love_calc->x = x;
    map->love_calc->y = y;
    if (p->has_return_point) {
        map->return_point->x = p->return_point.x;
        map->return_point->y = p->return_point.y;
    } else if (y < 119 && tile_walkable(map->tiles[x][y+1])) {
        map->return_point->x = x;
        map->return_point->y = y+1;
    } else if (y > 0 && tile_walkable(map->tiles[x][y-1])) {
        map->return_point->x = x;
        map->return_point->y = y-1;
    } else if (x > 0 && tile_walkable(map->tiles[x-1][y])) {
        map->return_point->x = x-1;
        map->return_point->y = y;
    } else if (x < 119 && tile_walkable(map->tiles[x+1][y])) {
        map->return_point->x = x+1;
        map->return_point->y = y;
    } else {
        fprintf(stderr, "Plando error: Tantegel has no walkable tile next to "
                "it for Return and Wings. Set \"return_point\"\n");
        errors++;
    }

    rom->search_table->x[0] = p->search_spot.x;
    rom->search_table->y[0] = p->search_spot.y;
    if (!tile_walkable(map->tiles[p->search_spot.x][p->search_spot.y]))
        pwarn(NULL, "the overworld search spot (%d, %d) can't be walked on",
                p->search_spot.x, p->search_spot.y);

    if (errors)
        return FALSE;

    if (!map_encode(map)) {
        fprintf(stderr, "Plando error: the world map is too complex to fit in "
                "the ROM. Try using larger areas of the same tile.\n");
        return FALSE;
    }
    return TRUE;
}

void plando_apply_spikes(dw_rom *rom)
{
    int i;

    for (i=0; i < 3; i++) {
        if (rom->plando->spikes[i] != PLANDO_UNSET)
            rom->spike_table->monster[i] = rom->plando->spikes[i];
    }
}

static void add_guard(dw_rom *rom, size_t *entry, int map, int x, int y,
        int monster)
{
    dwr_spike_table *spike = rom->spike_table;

    spike->map[*entry] = map;
    spike->x[*entry] = x;
    spike->y[*entry] = y;
    spike->monster[*entry] = monster;
    (*entry)++;
}

/* Treasure guards: monsters fought when stepping on a chest or search spot,
 * using the fixed encounter table entries that the "Treasure Guards" flag
 * uses (see treasure_guards() in dwr.c) */
BOOL plando_apply_guards(dw_rom *rom)
{
    dw_plando *p = rom->plando;
    dwr_search_table *search = rom->search_table;
    size_t i, entry = 3;  /* the first 3 are the game's fixed encounters */

    for (i=0; i < 2; i++) {
        if (p->search_guard[i] == PLANDO_UNSET)
            continue;
        if (!search->item[i]) {
            fprintf(stderr, "Plando error: the %s search spot has a guard but "
                    "nothing to find there. Only search spots with an item "
                    "can be guarded.\n", search_names[i]);
            return FALSE;
        }
        add_guard(rom, &entry, search->map[i], search->x[i], search->y[i],
                p->search_guard[i]);
    }
    for (i=0; i < p->chest_count; i++) {
        if (p->chest_guard[i] == PLANDO_UNSET)
            continue;
        /* the randomizer's Treasure Guards flag never does this */
        if (p->chests[i].map == TANTEGEL_THRONE_ROOM)
            pwarn(NULL, "the chest at (%d, %d) in Tantegel's throne room is "
                    "guarded: the hero has to fight it at level 1 to get the "
                    "item", p->chests[i].x, p->chests[i].y);
        add_guard(rom, &entry, p->chests[i].map, p->chests[i].x,
                    p->chests[i].y, p->chest_guard[i]);
    }
    return TRUE;
}

void plando_apply_encounters(dw_rom *rom)
{
    dw_plando *p = rom->plando;
    int i, j, index;

    for (i=0; i < PLANDO_ZONE_COUNT; i++) {
        if (p->has_zone[i])
            memcpy(&rom->zones[i * 5], p->zones[i], 5);
    }
    if (p->has_ow_zones) {
        for (i=0; i < 8; i++) {
            for (j=0; j < 8; j++) {
                index = j + 8 * i;
                if (index & 1) {
                    rom->zone_layout[index / 2] &= 0xf0;
                    rom->zone_layout[index / 2] |= p->ow_zones[i][j];
                } else {
                    rom->zone_layout[index / 2] &= 0x0f;
                    rom->zone_layout[index / 2] |= p->ow_zones[i][j] << 4;
                }
            }
        }
    }
    if (p->dungeon_zone[0] != PLANDO_UNSET)
        rom->content[ZONE_CHARLOCK_ADDR] = p->dungeon_zone[0];
    if (p->dungeon_zone[1] != PLANDO_UNSET)
        rom->content[ZONE_HAUKSNESS_ADDR] = p->dungeon_zone[1];
    if (p->dungeon_zone[2] != PLANDO_UNSET)
        rom->content[ZONE_CHARLOCK_THRONE_ADDR] = p->dungeon_zone[2];
    for (i=3; i < PLANDO_DUNGEON_ZONES; i++) {
        if (p->dungeon_zone[i] != PLANDO_UNSET)
            rom->content[DUNGEON_ZONE_TABLE + i - 3] = p->dungeon_zone[i];
    }
}

BOOL plando_apply_shops(dw_rom *rom)
{
    dw_plando *p = rom->plando;
    uint8_t region[SHOP_REGION_SIZE], *src, *end;
    size_t len = 0, shop, i;

    for (i=0; i < PLANDO_EQUIPMENT_COUNT; i++) {
        if (p->price[i] != PLANDO_UNSET) {
            rom->weapon_prices[i] = p->price[i];
            rom->weapon_price_display[i] = p->price[i];
        }
    }
    for (i=0; i < 5; i++)
        if (p->inn_price[i] != PLANDO_UNSET)
            rom->content[INN_PRICES + i] = p->inn_price[i];
    for (i=0; i < 3; i++)
        if (p->key_price[i] != PLANDO_UNSET)
            rom->content[KEY_PRICES + i] = p->key_price[i];
    /* the Magic Key sells for half of Rimuldar's price, as with Shuffle Key
     * Prices */
    if (p->key_price[1] != PLANDO_UNSET)
        rom->content[KEY_RESALE] = p->key_price[1];

    src = rom->weapon_shops;
    end = rom->weapon_shops + SHOP_REGION_SIZE;
    memset(region, 0xff, sizeof(region));
    /* 7 weapon shops followed by 5 item shops */
    for (shop=0; shop < 12; shop++) {
        if (shop < PLANDO_SHOP_COUNT && p->has_shop[shop]) {
            for (i=0; i < p->shop_len[shop]; i++) {
                if (len >= SHOP_REGION_SIZE)
                    goto too_big;
                region[len++] = p->shop_items[shop][i];
            }
            if (len >= SHOP_REGION_SIZE)
                goto too_big;
            region[len++] = SHOP_END;
            while (src < end && *src != SHOP_END)
                src++;
            src++;
        } else {
            do {
                if (len >= SHOP_REGION_SIZE || src >= end)
                    goto too_big;
                region[len++] = *src;
            } while (*(src++) != SHOP_END);
        }
    }
    memcpy(rom->weapon_shops, region, SHOP_REGION_SIZE);
    return TRUE;

too_big:
    fprintf(stderr, "Plando error: the weapon shops have too many items in "
            "total. The game has room for %d items across all 7 shops.\n",
            SHOP_REGION_SIZE - 19 - 7);
    return FALSE;
}

void plando_apply_music(dw_rom *rom)
{
    dw_plando *p = rom->plando;
    size_t i;

    for (i=0; i < 29; i++)
        if (p->map_music[i] != PLANDO_UNSET)
            rom->music[i] = p->map_music[i];
    for (i=0; i < 6; i++)
        if (p->event_music[i] != PLANDO_UNSET)
            rom->content[music_events[i].address] = p->event_music[i];
    if (p->flute_song != PLANDO_UNSET)
        set_flute_song(rom, p->flute_song);
}

void plando_apply_town_entrances(dw_rom *rom)
{
    const uint16_t direction = 0x9914 - 0x8000;  /* bank 0 */
    const uint16_t position = 0xf461;           /* the warp table */
    const uint8_t *e;
    size_t t;

    for (t=0; t < 6; t++) {
        if (rom->plando->town_entrance[t] == PLANDO_UNSET)
            continue;
        e = town_entrances[rom->plando->town_entrance[t]];
        rom->content[direction + e[0]] = e[1];
        rom->content[position + 3 * e[0] + 1] = e[2];
        rom->content[position + 3 * e[0] + 2] = e[3];
    }
}

/*
 * The highest value each stat (str, agi, hp, mp) can have in the level table
 * before the game misbehaves. These were found by reading the game's code and
 * confirmed in an emulator:
 *
 * - Attack power is calculated in one byte with no overflow check as
 *   strength + weapon (Erdrick's Sword: 40) + Fighter's Ring (2)
 *   + Death Necklace (10, with the "Enable Death Necklace" flag), so a
 *   strong hero's attack wraps around to almost nothing. It is kept at 254
 *   or below, since the damage formula also misbehaves slightly at exactly
 *   255.
 * - Herbs add 23-30 HP without an overflow check, so with more than 225 max
 *   HP, using an herb at high HP leaves the hero with almost no HP. With the
 *   "Magic Herbs" flag the same happens to MP.
 * - Agility is only used halved or in 16-bit math, so it can be anything.
 *
 * The hero's name (or chosen build) shrinks two of the four stats to
 * 90% + 3, which never takes a large stat above its table value, so these
 * limits hold for every name.
 */
void plando_stat_limits(const dw_rom *rom, int limits[4])
{
    limits[0] = 254 - 40 - 2 - (DEATH_NECKLACE(rom) ? 10 : 0);
    limits[1] = 255;
    limits[2] = 255 - 30;
    limits[3] = MAGIC_HERBS(rom) ? 255 - 30 : 255;
}

static const char *const stat_limit_reasons[4] = {
    "strength plus Erdrick's Sword, the Fighter's Ring and the Death Necklace "
        "(when enabled) must stay below 255 or attack power overflows",
    "",
    "herbs can overflow max HP above this",
    "with the Magic Herbs flag, herbs can overflow max MP above this",
};

BOOL plando_apply_player(dw_rom *rom)
{
    dw_plando *p = rom->plando;
    dw_stats *stats;
    int base[4], gains[29][4], total[4], limits[4], i, j;
    uint8_t *values;

    plando_stat_limits(rom, limits);

    if (p->has_base_stats || p->has_gains) {
        /* start from the ROM's stats so either part can be left out */
        for (j=0; j < 4; j++)
            base[j] = ((uint8_t*)&rom->stats[0])[j];
        for (i=0; i < 29; i++)
            for (j=0; j < 4; j++)
                gains[i][j] = ((uint8_t*)&rom->stats[i+1])[j]
                            - ((uint8_t*)&rom->stats[i])[j];
        if (p->has_base_stats)
            memcpy(base, p->base_stats, sizeof(base));
        if (p->has_gains)
            memcpy(gains, p->gains, sizeof(gains));

        memcpy(total, base, sizeof(total));
        for (i=0; i < 30; i++) {
            values = (uint8_t*)&rom->stats[i];
            for (j=0; j < 4; j++) {
                if (i)
                    total[j] += gains[i-1][j];
                if (total[j] < 0 || total[j] > 255) {
                    fprintf(stderr, "Plando error: %s at level %d would be %d "
                            "(must be 0-255)\n", stat_names[j], i+1, total[j]);
                    return FALSE;
                }
                if (total[j] > limits[j]) {
                    fprintf(stderr, "Plando error: %s at level %d would be %d. "
                            "The maximum with these flags is %d: %s.\n",
                            stat_names[j], i+1, total[j], limits[j],
                            stat_limit_reasons[j]);
                    return FALSE;
                }
                values[j] = total[j]; /* str, agi, hp, mp */
            }
        }
    }

    if (p->has_spells) {
        for (i=0; i < 30; i++) {
            stats = &rom->stats[i];
            stats->spells = 0;
            for (j=HEAL; j <= HURTMORE; j++) {
                /* spell masks are in big endian format */
                if (p->spell_level[j] && p->spell_level[j] <= i+1)
                    stats->spells |= 1 << (j + 8) % 16;
            }
            if (stats->spells && !stats->mp && (!i || !rom->stats[i-1].spells))
                pwarn(NULL, "spells are learned at level %d but max MP is 0",
                        i + 1);
        }
    }

    for (i=0; i < 10; i++) {
        if (p->spell_cost[i] != PLANDO_UNSET)
            rom->mp_reqs[i] = p->spell_cost[i];
    }
    return TRUE;
}

void plando_apply_enemies(dw_rom *rom)
{
    dw_plando *p = rom->plando;
    dw_enemy *e;
    uint8_t *raw, xp, gold;
    int i, *f;

    for (i=0; i < PLANDO_ENEMY_COUNT; i++) {
        e = &rom->enemies[i];
        raw = (uint8_t*)e;
        /* The original game uses 1 byte each for xp & gold. The randomizer
         * always patches the game to use 2 bytes, so convert first. */
        xp = raw[6];
        gold = raw[7];
        e->xp = xp;
        e->gold = gold;

        f = p->enemy[i];
        if (f[PE_HP] != PLANDO_UNSET)   e->hp = f[PE_HP];
        if (f[PE_STR] != PLANDO_UNSET) {
            e->str = f[PE_STR];
            /* Repel keeps away enemies weaker than this. It matches the
             * strength in the original game, and the randomizer keeps it
             * that way when it changes enemy stats. */
            if (i <= RED_DRAGON)
                rom->repel_table[i] = e->str;
        }
        if (f[PE_AGI] != PLANDO_UNSET)  e->agi = f[PE_AGI];
        if (f[PE_XP] != PLANDO_UNSET)   e->xp = f[PE_XP];
        if (f[PE_GOLD] != PLANDO_UNSET) e->gold = f[PE_GOLD];
        if (f[PE_SLEEP_RESIST] != PLANDO_UNSET)
            e->s_ss_resist = (e->s_ss_resist & 0x0f) | (f[PE_SLEEP_RESIST] << 4);
        if (f[PE_STOPSPELL_RESIST] != PLANDO_UNSET)
            e->s_ss_resist = (e->s_ss_resist & 0xf0) | f[PE_STOPSPELL_RESIST];
        if (f[PE_HURT_RESIST] != PLANDO_UNSET)
            e->hr_dodge = (e->hr_dodge & 0x0f) | (f[PE_HURT_RESIST] << 4);
        if (f[PE_DODGE] != PLANDO_UNSET)
            e->hr_dodge = (e->hr_dodge & 0xf0) | f[PE_DODGE];
        if (f[PE_SPELL1_TYPE] != PLANDO_UNSET)
            e->pattern = (e->pattern & 0x3f) | (f[PE_SPELL1_TYPE] << 6);
        if (f[PE_SPELL1_CHANCE] != PLANDO_UNSET)
            e->pattern = (e->pattern & 0xcf) | (f[PE_SPELL1_CHANCE] << 4);
        if (f[PE_SPELL2_TYPE] != PLANDO_UNSET)
            e->pattern = (e->pattern & 0xf3) | (f[PE_SPELL2_TYPE] << 2);
        if (f[PE_SPELL2_CHANCE] != PLANDO_UNSET)
            e->pattern = (e->pattern & 0xfc) | f[PE_SPELL2_CHANCE];
    }
}

void plando_apply_xp(dw_rom *rom)
{
    int i;

    if (!rom->plando->has_xp)
        return;
    rom->xp_reqs[0] = 0;
    for (i=0; i < 29; i++)
        rom->xp_reqs[i+1] = rom->plando->xp[i];
}

/* ------------------------------------------------------------------------ */
/* Stairs                                                                    */
/* ------------------------------------------------------------------------ */

static BOOL warp_eq(const dw_warp *a, const dw_warp *b)
{
    return a->map == b->map && a->x == b->x && a->y == b->y;
}

BOOL plando_apply_stairs(dw_rom *rom, dw_warp *from, dw_warp *to,
        size_t count)
{
    dw_plando *p = rom->plando;
    dw_warp *all, *w;
    int *used;
    size_t i, j, k;
    int errors = 0;

    if (!p->has_stairs) {
        printf("No plando stairs, keeping the original staircases...\n");
        return TRUE;
    }

    /* every staircase that may be connected: the ends of the original
     * connections */
    all = malloc(2 * count * sizeof(dw_warp));
    used = calloc(2 * count, sizeof(int));
    for (i=0; i < count; i++) {
        all[2*i] = from[i];
        all[2*i + 1] = to[i];
    }

    for (i=0; i < p->stair_count; i++) {
        for (j=0; j < 2; j++) {
            w = &p->stairs[i][j];
            for (k=0; k < 2 * count; k++) {
                if (warp_eq(w, &all[k]))
                    break;
            }
            if (k == 2 * count) {
                fprintf(stderr, "Plando error: staircase pair #%d: there is no "
                        "staircase that can be connected at %s (%d, %d).%s\n",
                        (int)i + 1, map_names[w->map], w->x, w->y,
                        (w->map == CHARLOCK_THRONE_ROOM && SHORT_CHARLOCK(rom))
                        ? " With Short Charlock, use the staircase on "
                          "charlock (10, 19) instead." :
                        (w->map == CHARLOCK && w->x == 10 && w->y == 19)
                        ? " That staircase is only there with Short "
                          "Charlock; use charlock_throne_room (10, 29)." : "");
                errors++;
            } else if (used[k]++) {
                fprintf(stderr, "Plando error: staircase pair #%d: %s (%d, %d) "
                        "is used more than once. Each staircase leads to "
                        "exactly one other.\n", (int)i + 1, map_names[w->map],
                        w->x, w->y);
                errors++;
            }
        }
        if (warp_eq(&p->stairs[i][0], &p->stairs[i][1])) {
            fprintf(stderr, "Plando error: staircase pair #%d connects a "
                    "staircase to itself.\n", (int)i + 1);
            errors++;
        }
    }
    if (!errors) {
        for (k=0; k < 2 * count; k++) {
            if (!used[k]) {
                fprintf(stderr, "Plando error: \"stairs\" doesn't say where the "
                        "staircase at %s (%d, %d) leads. Every staircase must "
                        "be in exactly one pair.\n", map_names[all[k].map],
                        all[k].x, all[k].y);
                errors++;
            }
        }
    }
    free(all);
    free(used);
    if (errors)
        return FALSE;

    printf("Connecting plando stairs...\n");
    for (i=0; i < count; i++) {
        from[i] = p->stairs[i][0];
        to[i] = p->stairs[i][1];
    }
    return TRUE;
}

/* ------------------------------------------------------------------------ */
/* Random maps for the web editor                                            */
/* ------------------------------------------------------------------------ */

/* Mixed into the seed so that the editor's maps never match the maps of
 * randomizer seeds (the randomizer also uses its RNG for other things before
 * making the map, but this makes sure). */
#define RANDOM_MAP_SALT UINT64_C(0x706c616e646f6d61)

/**
 * Makes a random overworld with the randomizer's map generator. No ROM is
 * needed: the generator only uses the map parts of the ROM, so it works on a
 * blank one.
 *
 * @param seed_lo, seed_hi The seed (from the web page's random numbers)
 * @param options PLANDO_MAP_SMALL, PLANDO_MAP_VERY_SMALL, PLANDO_MAP_BIG_SWAMP
 * @return The "world" section of a plando file as JSON, or NULL on failure.
 *      Valid until the next call.
 */
const char *plando_random_map(uint32_t seed_lo, uint32_t seed_hi, int options)
{
    static char *json = NULL;
    dw_rom *rom;
    dw_map *map;
    dw_warp *w;
    char *out;
    int i, x, y, border;
    const size_t size = 32768;

    rom = calloc(1, sizeof(dw_rom));
    rom->header = calloc(1, ROM_SIZE);
    if (!rom->header) {
        free(rom);
        return NULL;
    }
    rom->content = &rom->header[0x10];
    map = &rom->map;
    map->flags = rom->flags;
    rom->flags[0] = 0x01;   /* Random Map */
    if (options & PLANDO_MAP_SMALL)
        rom->flags[13] |= 0x40;
    else if (options & PLANDO_MAP_VERY_SMALL)
        rom->flags[13] |= 0x80;
    else if (options & PLANDO_MAP_TINY)
        map->plando_size = PLANDO_MAP_TINY_SIZE;
    else if (options & PLANDO_MAP_MICRO)
        map->plando_size = PLANDO_MAP_MICRO_SIZE;
    if (options & PLANDO_MAP_BIG_SWAMP)
        rom->flags[10] |= 0x01;
    map->chest_access = rom->chest_access;
    map->pointers = (uint16_t*)&rom->content[0x2653];
    map->encoded = &rom->content[0x1d5d];
    map->meta = (dw_map_meta*)&rom->content[0x1a];
    map->warps_from = (dw_warp*)&rom->content[0xf3c8];
    map->warps_to   = (dw_warp*)&rom->content[0xf461];
    map->love_calc = (dw_love_calc*)&rom->content[0xdf3b];
    map->return_point = (dw_return_point*)&rom->content[0xdb01];
    map->rainbow_drop = (dw_rainbow_drop*)&rom->content[0xde8b];
    map->rainbow_bridge = (dw_rainbow_drop*)&rom->content[0x2c3b];
    rom->chests = (dw_chest*)&rom->content[0x5dcd];
    rom->search_table = (dwr_search_table*)&rom->content[0xe136];
    /* where the stairs inside Tantegel & Garinham lead from */
    map->warps_to[WARP_TANTEGEL].map = TANTEGEL;
    map->warps_to[WARP_GARINHAM].map = GARINHAM;

    mt_init((((uint64_t)seed_hi << 32) | seed_lo) ^ RANDOM_MAP_SALT);
    map_generate_terrain(rom);

    free(json);
    json = out = malloc(size);
    out += sprintf(out, "{\"tiles\": [");
    for (y=0; y < 120; y++) {
        *out++ = '"';
        for (x=0; x < 120; x++)
            *out++ = tile_chars[map->tiles[x][y]];
        out += sprintf(out, "\"%s", y < 119 ? ", " : "");
    }
    out += sprintf(out, "], \"locations\": {");
    for (i=0; i < PLANDO_LOC_COUNT; i++) {
        w = &map->warps_from[location_warps[i]];
        out += sprintf(out, "%s\"%s\": ", i ? ", " : "", location_names[i]);
        if (w->map == TANTEGEL) {
            out += sprintf(out, "\"inside_tantegel\"");
        } else if (w->map == GARINHAM) {
            out += sprintf(out, "\"inside_garinham\"");
        } else {
            out += sprintf(out, "{\"x\": %d, \"y\": %d", w->x, w->y);
            if (location_border_map[i] != NO_MAP) {
                border = map->meta[location_border_map[i]].border;
                if (border < (int)BORDER_NAME_COUNT && border_names[border])
                    out += sprintf(out, ", \"border\": \"%s\"",
                            border_names[border]);
            }
            out += sprintf(out, "}");
        }
    }
    out += sprintf(out, "}, \"rainbow_drop\": {\"x\": %d, \"y\": %d}, "
            "\"rainbow_bridge\": {\"x\": %d, \"y\": %d}, "
            "\"return_point\": {\"x\": %d, \"y\": %d}, "
            "\"search_spot\": {\"x\": %d, \"y\": %d}}",
            map->rainbow_drop->x, map->rainbow_drop->y,
            map->rainbow_bridge->x, map->rainbow_bridge->y,
            map->return_point->x, map->return_point->y,
            rom->search_table->x[0], rom->search_table->y[0]);

    free(rom->header);
    free(rom);
    return json;
}

/* ------------------------------------------------------------------------ */
/* NPCs                                                                      */
/* ------------------------------------------------------------------------ */

BOOL plando_apply_npcs(dw_rom *rom, uint8_t (*npc)[6], const uint8_t *area,
        size_t count, int *dragonlord)
{
    dw_plando *p = rom->plando;
    char key[PLANDO_NPC_MAX][32];
    int area_count[12] = { 0 }, holder[PLANDO_VENDOR_COUNT], role[PLANDO_NPC_MAX];
    int sellers[PLANDO_VENDOR_COUNT] = { 0 };
    uint8_t flags[PLANDO_VENDOR_COUNT];
    size_t i, j, k;
    BOOL ok = TRUE;

    *dragonlord = -1;
    if (count > PLANDO_NPC_MAX)
        count = PLANDO_NPC_MAX;
    for (k=0; k < count; k++) {
        snprintf(key[k], sizeof(key[k]), "%s_%d", npc_area_names[area[k]],
                ++area_count[area[k]]);
        role[k] = -1;
    }

    /* who sells what */
    for (j=0; j < PLANDO_VENDOR_COUNT; j++) {
        holder[j] = -1;
        for (k=0; k < count; k++) {
            if (area[k] < 11 && npc[k][2] == vendor_roles[j].ctrl) {
                holder[j] = k;
                role[k] = j;
                flags[j] = npc[k][3];
            }
        }
    }
    for (i=0; i < p->vendor_count; i++) {
        for (k=0; k < count && strcmp(key[k], p->vendor_npc[i]); k++)
            ;
        if (k == count || role[k] < 0) {
            fprintf(stderr, "Plando error: npcs \"vendors\": \"%s\" is not one "
                    "of the vendors that can be moved. See PLANDO.md for the "
                    "list.\n", p->vendor_npc[i]);
            ok = FALSE;
            continue;
        }
        role[k] = p->vendor_role[i];
    }
    for (j=0; j < PLANDO_VENDOR_COUNT; j++)
        if (holder[j] >= 0)
            sellers[role[holder[j]]]++;
    for (j=0; j < PLANDO_VENDOR_COUNT; j++) {
        if (holder[j] >= 0 && sellers[j] != 1) {
            fprintf(stderr, "Plando error: npcs \"vendors\": \"%s\" is sold by "
                    "%d NPCs. Each vendor must be used exactly once.\n",
                    vendor_roles[j].name, sellers[j]);
            ok = FALSE;
        }
    }
    if (!ok)
        return FALSE;
    if (p->vendor_count)
        printf("Placing the vendors...\n");
    for (j=0; j < PLANDO_VENDOR_COUNT; j++) {
        if (holder[j] < 0)
            continue;
        k = holder[j];
        /* the vendor's randomization bits go with it, as with Shuffle Vendors */
        npc[k][2] = vendor_roles[role[k]].ctrl;
        npc[k][3] = flags[role[k]];
    }

    if (p->has_dragonlord) {
        for (k=0; k < count && strcmp(key[k], p->dragonlord); k++)
            ;
        if (k == count) {
            fprintf(stderr, "Plando error: npcs \"dragonlord\": there is no "
                    "NPC \"%s\".\n", p->dragonlord);
            return FALSE;
        }
        *dragonlord = (int)k;
    }
    return TRUE;
}

/** The name of an NPC, for messages */
void plando_npc_name(const uint8_t *area, size_t index, char *buf, size_t size)
{
    size_t k;
    int n = 0;

    for (k=0; k <= index; k++)
        if (area[k] == area[index])
            n++;
    snprintf(buf, size, "%s_%d", npc_area_names[area[index]], n);
}

/* Where the dialog text is (bank 2): the pointers to its 19 blocks of 16
 * entries (the last block has 10), then the text */
#define TEXT_POINTERS 0x8002
#define TEXT_START    0x8028
#define TEXT_LIMIT    0xbcbb

BOOL plando_apply_dialog(dw_rom *rom)
{
    dw_plando *p = rom->plando;
    static uint8_t buf[TEXT_LIMIT - TEXT_START];
    uint16_t ptrs[19];
    size_t b, e, a, start, len, n = 0, entry = 0;
    BOOL edited = FALSE;

    for (e=0; e < PLANDO_DIALOG_COUNT; e++)
        edited = edited || p->dialog[e];
    if (!edited)
        return TRUE;

    printf("Writing the plando's dialog...\n");
    a = TEXT_START;
    for (b=0; b < 19; b++) {
        a = rom->content[TEXT_POINTERS + 2 * b]
                | rom->content[TEXT_POINTERS + 2 * b + 1] << 8;
        ptrs[b] = TEXT_START + n;
        for (e=0; e < (b < 18 ? 16 : 10); e++, entry++) {
            start = a;
            while (a < TEXT_LIMIT && rom->content[a] != 0xfc)
                a++;
            if (a >= TEXT_LIMIT) {
                fprintf(stderr, "Plando error: the dialog text in this ROM "
                        "isn't laid out as expected.\n");
                return FALSE;
            }
            len = a - start;
            a++;
            if (p->dialog[entry]) {
                if (n + p->dialog_len[entry] + 1 <= sizeof(buf))
                    memcpy(&buf[n], p->dialog[entry], p->dialog_len[entry]);
                n += p->dialog_len[entry];
            } else {
                if (n + len + 1 <= sizeof(buf))
                    memcpy(&buf[n], &rom->content[start], len);
                n += len;
            }
            if (n < sizeof(buf))
                buf[n] = 0xfc;
            n++;
        }
    }
    /* a is now the end of the last entry */
    if (n > a - TEXT_START) {
        fprintf(stderr, "Plando error: the dialog text is %d bytes too long "
                "to fit in the ROM. Shorten some of it.\n",
                (int)(n - (a - TEXT_START)));
        return FALSE;
    }
    memcpy(&rom->content[TEXT_START], buf, n);
    memset(&rom->content[TEXT_START + n], 0xfc, a - TEXT_START - n);
    for (b=0; b < 19; b++) {
        rom->content[TEXT_POINTERS + 2 * b] = ptrs[b] & 0xff;
        rom->content[TEXT_POINTERS + 2 * b + 1] = ptrs[b] >> 8;
    }
    return TRUE;
}
