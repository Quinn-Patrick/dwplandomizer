#ifndef _DWR_JSON_H_
#define _DWR_JSON_H_

/*
 * A very small JSON parser used for reading plando files. It has no external
 * dependencies so it builds everywhere the rest of the randomizer does
 * (including emscripten).
 */

#include <stddef.h>

typedef enum {
    JSON_NULL,
    JSON_BOOL,
    JSON_NUMBER,
    JSON_STRING,
    JSON_ARRAY,
    JSON_OBJECT
} json_type;

typedef struct json_value json_value;

struct json_value {
    json_type type;
    int line;              /* line number in the source text (1-based) */
    int boolean;
    double number;
    char *string;          /* JSON_STRING value */
    size_t count;          /* number of items in an array/object */
    json_value **items;    /* array items or object values */
    char **keys;           /* object keys (same length as items) */
};

#ifdef __cplusplus
extern "C" {
#endif

/**
 * Parses JSON text.
 *
 * @param text The text to parse (null terminated).
 * @param err A buffer to receive an error message on failure.
 * @param errlen The size of the error buffer.
 * @return The parsed value, or NULL on failure. Free with json_free().
 */
json_value *json_parse(const char *text, char *err, size_t errlen);

/** Frees a value returned by json_parse. */
void json_free(json_value *value);

/** Looks up a key in an object. Returns NULL if missing or not an object. */
json_value *json_get(const json_value *object, const char *key);

/** Returns a printable name for a json type */
const char *json_type_name(json_type type);

#ifdef __cplusplus
}
#endif

#endif
