#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#include "dwr.h"
#include "sprites.h"
#include "plando.h"

static void print_usage(const char *command)
{
    size_t i;

    printf("Usage: %s [-f flags] [-s sprite] <rom_file> <plando_file> "
            "<output_dir>\n", command);
    printf("\n");
    printf("Creates a Dragon Warrior ROM whose contents are dictated by a "
            "plando file.\n");
    printf("See PLANDO.md for a description of the plando file format.\n");
    printf("\n");
    printf("  -f flags   Flags for the non-random options (overrides the "
            "\"flags\" in the\n");
    printf("             plando file). Options that involve randomization "
            "are always off.\n");
    printf("  -s sprite  The player sprite to use (default: Loto, the normal hero)\n");
    printf("\n");
    printf("%s --random-map <seed> <output_file> [small|very_small|tiny|micro] [big_swamp]\n", command);
    printf("  Writes a plando file with a random world map (and nothing else).\n");
    printf("  The options are the randomizer's map size and Big Swamp options.\n");
    printf("\n");
    printf("Sprite should be one of: ");
    for(i=0; i < sprite_count(); i++) {
        printf(i ? ", %s" : "%s", dwr_sprite_names[i]);
    }
    printf("\n");
}

static char *read_file(const char *filename)
{
    FILE *f;
    long size;
    char *text;

    f = fopen(filename, "rb");
    if (!f) {
        fprintf(stderr, "Unable to open plando file '%s'\n", filename);
        return NULL;
    }
    fseek(f, 0, SEEK_END);
    size = ftell(f);
    fseek(f, 0, SEEK_SET);
    if (size < 0 || size > 16 * 1024 * 1024) {
        fprintf(stderr, "Plando file '%s' is too large\n", filename);
        fclose(f);
        return NULL;
    }
    text = malloc(size + 1);
    if (fread(text, 1, size, f) != (size_t)size) {
        fprintf(stderr, "Unable to read plando file '%s'\n", filename);
        fclose(f);
        free(text);
        return NULL;
    }
    text[size] = '\0';
    fclose(f);
    if (strlen(text) != (size_t)size) {
        fprintf(stderr, "Plando file '%s' contains a null byte\n", filename);
        free(text);
        return NULL;
    }
    return text;
}

int main(int argc, char **argv)
{
    const char *flags = NULL, *sprite = "Loto";
    const char *positional[3];
    int i, npos = 0;
    char *text;
    uint64_t crc;

    printf("DWRandomizer (plando) version %s\n", VERSION);

    if (argc >= 4 && !strcmp(argv[1], "--random-map")) {
        unsigned long long seed = strtoull(argv[2], NULL, 0);
        int options = 0;
        for (i=4; i < argc; i++) {
            if (!strcmp(argv[i], "small"))
                options |= PLANDO_MAP_SMALL;
            else if (!strcmp(argv[i], "very_small"))
                options |= PLANDO_MAP_VERY_SMALL;
            else if (!strcmp(argv[i], "tiny"))
                options |= PLANDO_MAP_TINY;
            else if (!strcmp(argv[i], "micro"))
                options |= PLANDO_MAP_MICRO;
            else if (!strcmp(argv[i], "big_swamp"))
                options |= PLANDO_MAP_BIG_SWAMP;
            else {
                fprintf(stderr, "Unknown map option '%s'\n", argv[i]);
                return 1;
            }
        }
        const char *world = plando_random_map((uint32_t)seed,
                (uint32_t)(seed >> 32), options);
        FILE *f = fopen(argv[3], "w");
        if (!world || !f) {
            fprintf(stderr, "Unable to write '%s'\n", argv[3]);
            return 1;
        }
        fprintf(f, "{\"format\": \"dwr-plando\", \"version\": 1, "
                "\"name\": \"Random map\", \"world\": %s}\n", world);
        fclose(f);
        printf("Wrote %s\n", argv[3]);
        return 0;
    }

    for (i=1; i < argc; i++) {
        if (!strcmp(argv[i], "-f") && i + 1 < argc) {
            flags = argv[++i];
        } else if (!strcmp(argv[i], "-s") && i + 1 < argc) {
            sprite = argv[++i];
        } else if (!strcmp(argv[i], "-h") || !strcmp(argv[i], "--help")) {
            print_usage(argv[0]);
            return 0;
        } else if (npos < 3) {
            positional[npos++] = argv[i];
        } else {
            print_usage(argv[0]);
            return 1;
        }
    }
    if (npos != 3) {
        print_usage(argv[0]);
        return 1;
    }

    text = read_file(positional[1]);
    if (!text)
        return 1;

    crc = dwr_plando(positional[0], text, flags, sprite, positional[2]);
    free(text);
    return crc ? 0 : 1;
}
