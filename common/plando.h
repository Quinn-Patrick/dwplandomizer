#ifndef _PLANDO_H_
#define _PLANDO_H_

/*
 * Plando support: instead of randomizing, read a "plando" JSON file that
 * dictates the contents of the output ROM. See PLANDO.md for the format.
 */

#include <stdint.h>
#include <stddef.h>

#include "dwr_types.h"

#define PLANDO_FORMAT_NAME     "dwr-plando"
#define PLANDO_FORMAT_VERSION  1

#define PLANDO_MAX_CHESTS      31
#define PLANDO_ENEMY_COUNT     40
#define PLANDO_ZONE_COUNT      20
#define PLANDO_OW_ZONE_MAX     15  /* overworld zone nybbles only hold 0-15 */
#define PLANDO_SHOP_COUNT      7
#define PLANDO_SHOP_MAX_ITEMS  7
#define PLANDO_EQUIPMENT_COUNT 17
#define PLANDO_DUNGEON_ZONES   16
#define PLANDO_UNSET           (-1)
#define PLANDO_MAX_STAIRS      40  /* staircase pairs */
#define PLANDO_MAX_GUARDS      5   /* spare entries in the fixed encounter table */
#define PLANDO_VENDOR_COUNT    18  /* vendors Shuffle Vendors can move */
#define PLANDO_NPC_MAX         136
#define PLANDO_DIALOG_COUNT    298 /* dialog entries (19 blocks of 16, the last has 10) */
#define PLANDO_MAX_DIALOG      512 /* bytes in one dialog entry */

/** Overworld landmarks that the plando file places */
typedef enum {
    PLANDO_LOC_TANTEGEL,
    PLANDO_LOC_BRECCONARY,
    PLANDO_LOC_GARINHAM,
    PLANDO_LOC_KOL,
    PLANDO_LOC_RIMULDAR,
    PLANDO_LOC_HAUKSNESS,
    PLANDO_LOC_CANTLIN,
    PLANDO_LOC_CHARLOCK,
    /* "cave" type entrances. These may also be put on the staircases inside
     * Tantegel & Garinham */
    PLANDO_LOC_NORTHERN_SHRINE,
    PLANDO_LOC_SOUTHERN_SHRINE,
    PLANDO_LOC_SWAMP_CAVE_NORTH,
    PLANDO_LOC_SWAMP_CAVE_SOUTH,
    PLANDO_LOC_MOUNTAIN_CAVE,
    PLANDO_LOC_ERDRICKS_CAVE,
    PLANDO_LOC_TANTEGEL_BASEMENT,
    PLANDO_LOC_GARINS_GRAVE,
    PLANDO_LOC_COUNT
} plando_location;

#define PLANDO_FIRST_CAVE PLANDO_LOC_NORTHERN_SHRINE

typedef enum {
    PLANDO_PLACE_OVERWORLD,
    PLANDO_PLACE_IN_TANTEGEL,
    PLANDO_PLACE_IN_GARINHAM
} plando_placement;

/** Enemy fields which may be set individually */
typedef enum {
    PE_HP,
    PE_STR,
    PE_AGI,
    PE_XP,
    PE_GOLD,
    PE_SLEEP_RESIST,
    PE_STOPSPELL_RESIST,
    PE_HURT_RESIST,
    PE_DODGE,
    PE_SPELL1_TYPE,
    PE_SPELL1_CHANCE,
    PE_SPELL2_TYPE,
    PE_SPELL2_CHANCE,
    PE_FIELD_COUNT
} plando_enemy_field;

typedef struct {
    uint8_t x;
    uint8_t y;
} plando_point;

typedef struct dw_plando {
    char name[65];
    char flags[41];
    BOOL has_flags;
    uint64_t seed;
    BOOL has_seed;

    /* world map */
    BOOL has_world;
    uint8_t tiles[120][120];               /* [x][y], overworld tile index */
    plando_point loc[PLANDO_LOC_COUNT];
    plando_placement placement[PLANDO_LOC_COUNT];
    int border[PLANDO_LOC_COUNT];           /* town border tile, or PLANDO_UNSET */
    BOOL stamp_charlock;
    BOOL has_rainbow_drop, has_rainbow_bridge, has_return_point;
    plando_point rainbow_drop, rainbow_bridge, return_point;
    plando_point search_spot;               /* overworld "search" location */

    /* treasure */
    BOOL has_treasures;
    dw_chest chests[PLANDO_MAX_CHESTS];
    size_t chest_count;
    uint8_t search_items[3];                /* overworld, kol, hauksness */
    int chest_guard[PLANDO_MAX_CHESTS];     /* enemy, or PLANDO_UNSET */
    int chest_gold[PLANDO_MAX_CHESTS][2];   /* min, max; or PLANDO_UNSET */
    int search_gold[3][2];                  /* the same, for search spots */
    int search_guard[2];                    /* overworld, kol */

    /* enemies: PLANDO_UNSET means "leave as is" */
    int enemy[PLANDO_ENEMY_COUNT][PE_FIELD_COUNT];
    int spikes[3];                          /* hauksness, swamp, charlock */

    /* player */
    BOOL has_base_stats, has_gains, has_xp, has_spells;
    int base_stats[4];                      /* str, agi, hp, mp */
    int gains[29][4];                       /* levels 2-30 */
    int xp[29];                             /* levels 2-30 */
    int spell_level[10];                    /* 0 = never learned */
    int spell_cost[10];                     /* PLANDO_UNSET = leave as is */

    /* shops */
    BOOL has_shop[PLANDO_SHOP_COUNT];
    uint8_t shop_items[PLANDO_SHOP_COUNT][PLANDO_SHOP_MAX_ITEMS];
    size_t shop_len[PLANDO_SHOP_COUNT];
    int price[PLANDO_EQUIPMENT_COUNT];      /* PLANDO_UNSET = leave as is */
    int inn_price[5];                       /* kol, brecconary, garinham, cantlin, rimuldar */
    int key_price[3];                       /* cantlin, rimuldar, tantegel */

    /* music (PLANDO_UNSET = leave as is) */
    int map_music[29];                      /* maps 1-29 */
    int event_music[6];                     /* see music_events in plando.c */
    int flute_song;

    /* town entrances: an index in town_entrances (dwr.c), or PLANDO_UNSET */
    int town_entrance[6];

    /* "flag_values": the numbers random-valued flags would pick
     * (PLANDO_UNSET = not given, the flag is turned off) */
    int crit_chance;                        /* 1 in 1, 2, 4, 8, 16 or 32 */
    int bonk_damage;                        /* 0-80 */
    int max_keys;                           /* 1-9 */
    int max_herbs;                          /* 0-9 */

    /* encounters */
    BOOL has_zone[PLANDO_ZONE_COUNT];
    uint8_t zones[PLANDO_ZONE_COUNT][5];
    BOOL has_ow_zones;
    uint8_t ow_zones[8][8];                 /* [row][column] */
    int dungeon_zone[PLANDO_DUNGEON_ZONES]; /* PLANDO_UNSET = leave as is */

    /* stairs (only used with the Stair Shuffle flag) */
    BOOL has_stairs;
    size_t stair_count;
    dw_warp stairs[PLANDO_MAX_STAIRS][2];   /* pairs of connected staircases */

    /* the princess (only used with the Random Princess Location flag) */
    BOOL has_princess;
    dw_warp princess;                       /* where Gwaelin is held */

    /* NPCs */
    BOOL has_npcs;
    size_t vendor_count;
    char vendor_npc[PLANDO_VENDOR_COUNT][32];  /* NPC name ("kol_3") */
    int vendor_role[PLANDO_VENDOR_COUNT];      /* what it sells (a vendor) */
    BOOL has_dragonlord;                       /* not the original one */
    char dragonlord[32];
    uint8_t *dialog[PLANDO_DIALOG_COUNT];      /* NULL = unchanged */
    size_t dialog_len[PLANDO_DIALOG_COUNT];
} dw_plando;

#ifdef __cplusplus
extern "C" {
#endif

/**
 * Parses and validates a plando file.
 *
 * @param text The JSON text of the plando file.
 * @return A newly allocated plando struct, or NULL if there were errors.
 *      Errors are printed to stderr.
 */
dw_plando *plando_parse(const char *text);

/** Frees a plando struct */
void plando_free(dw_plando *plando);

/**
 * Turns off all flags that involve randomization or that would overwrite
 * plando-dictated data, and resolves "maybe" flags to off.
 */
void plando_sanitize_flags(dw_rom *rom);

/* Individual steps, called from apply_stuff_to_rom() in dwr.c */
BOOL plando_apply_treasures(dw_rom *rom);
BOOL plando_apply_gold(dw_rom *rom);
BOOL plando_apply_world(dw_rom *rom);
void plando_apply_spikes(dw_rom *rom);
BOOL plando_apply_guards(dw_rom *rom);
/* plando_random_map() options */
#define PLANDO_MAP_SMALL       0x01  /* the randomizer's Small Map */
#define PLANDO_MAP_VERY_SMALL  0x02  /* Very Small Map */
#define PLANDO_MAP_BIG_SWAMP   0x04  /* Big Swamp */
#define PLANDO_MAP_TINY        0x08  /* even less land (plando only) */
#define PLANDO_MAP_MICRO       0x10  /* the least land (plando only) */
#define PLANDO_MAP_TINY_SIZE   40
#define PLANDO_MAP_MICRO_SIZE  25
const char *plando_random_map(uint32_t seed_lo, uint32_t seed_hi, int options);

/**
 * Applies the plando's vendors and finds its Dragonlord. Called by
 * npc_shenanigans() with its NPC table (see there) and each NPC's area.
 * dragonlord is set to the chosen NPC's index, or -1.
 */
BOOL plando_apply_npcs(dw_rom *rom, uint8_t (*npc)[6], const uint8_t *area,
        size_t count, int *dragonlord);
void plando_npc_name(const uint8_t *area, size_t index, char *buf, size_t size);

/**
 * The plando file's name for a map ("swamp_cave"), or "?" if there is none.
 */
const char *plando_map_name(int map);
/** Writes the plando's dialog text. Must be the last change to the text. */
BOOL plando_apply_dialog(dw_rom *rom);
void plando_apply_encounters(dw_rom *rom);
BOOL plando_apply_shops(dw_rom *rom);
void plando_apply_music(dw_rom *rom);
void plando_apply_town_entrances(dw_rom *rom);
BOOL plando_apply_player(dw_rom *rom);

/** The highest safe value of each stat (str, agi, hp, mp) for these flags */
void plando_stat_limits(const dw_rom *rom, int limits[4]);
void plando_apply_enemies(dw_rom *rom);
void plando_apply_xp(dw_rom *rom);

/**
 * Connects the dungeon staircases as the plando file says. Called by
 * stair_shuffle() with the staircases it may connect: from[i] and to[i] are
 * connected in the original game.
 *
 * @return FALSE if the file's staircases don't match these.
 */
BOOL plando_apply_stairs(dw_rom *rom, dw_warp *from, dw_warp *to, size_t count);

#ifdef __cplusplus
}
#endif

#endif
