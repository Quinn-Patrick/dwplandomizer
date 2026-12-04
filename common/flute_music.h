
#ifndef _FLUTE_MUSIC_H_
#define _FLUTE_MUSIC_H_

#include "dwr_types.h"

#define FLUTE_MUSIC_ADDRESS 0x4c9a
#define FLUTE_SONG_SIZE 71

extern const char *const flute_song_names[];
extern const size_t flute_song_count;

void set_flute_song(dw_rom *rom, size_t song);
void randomize_flute_song(dw_rom *rom);
void speed_up_flute_song(dw_rom *rom);

#endif
