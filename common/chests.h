
#ifndef _CHESTS_H_
#define _CHESTS_H_

#include <stddef.h>
#include "dwr_types.h"

void do_chest_flags(dw_rom *rom);
void check_quest_items(dw_rom *rom);
BOOL is_quest_item(uint8_t item);
BOOL plando_chest_spot_valid(uint8_t map, uint8_t x, uint8_t y);
void plando_place_chests(dw_rom *rom, const dw_chest *chests, size_t count,
        uint8_t *search_items);

#endif
