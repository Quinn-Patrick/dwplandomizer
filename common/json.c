#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <stdarg.h>

#include "json.h"

#define JSON_MAX_DEPTH 64

typedef struct {
    const char *p;
    int line;
    char *err;
    size_t errlen;
    int failed;
} json_parser;

static json_value *parse_value(json_parser *ps, int depth);

static void fail(json_parser *ps, const char *fmt, ...)
{
    va_list args;
    int n;

    if (ps->failed)
        return;
    ps->failed = 1;
    if (!ps->err || !ps->errlen)
        return;
    n = snprintf(ps->err, ps->errlen, "JSON error on line %d: ", ps->line);
    if (n < 0 || (size_t)n >= ps->errlen)
        return;
    va_start(args, fmt);
    vsnprintf(ps->err + n, ps->errlen - n, fmt, args);
    va_end(args);
}

static json_value *new_value(json_parser *ps, json_type type)
{
    json_value *v = calloc(1, sizeof(json_value));
    if (!v) {
        fail(ps, "out of memory");
        return NULL;
    }
    v->type = type;
    v->line = ps->line;
    return v;
}

static void skip_ws(json_parser *ps)
{
    for (;;) {
        char c = *ps->p;
        if (c == '\n') {
            ps->line++;
            ps->p++;
        } else if (c == ' ' || c == '\t' || c == '\r') {
            ps->p++;
        } else if (c == '/' && ps->p[1] == '/') {
            /* allow // comments as a convenience for hand-written files */
            while (*ps->p && *ps->p != '\n')
                ps->p++;
        } else {
            return;
        }
    }
}

static int push_item(json_parser *ps, json_value *parent, json_value *item,
                     char *key)
{
    json_value **items;
    char **keys;

    items = realloc(parent->items, (parent->count + 1) * sizeof(json_value*));
    if (!items) {
        fail(ps, "out of memory");
        return 0;
    }
    parent->items = items;
    if (parent->type == JSON_OBJECT) {
        keys = realloc(parent->keys, (parent->count + 1) * sizeof(char*));
        if (!keys) {
            fail(ps, "out of memory");
            return 0;
        }
        parent->keys = keys;
        parent->keys[parent->count] = key;
    }
    parent->items[parent->count++] = item;
    return 1;
}

static void append_utf8(char *out, size_t *len, unsigned long cp)
{
    if (cp < 0x80) {
        out[(*len)++] = (char)cp;
    } else if (cp < 0x800) {
        out[(*len)++] = (char)(0xc0 | (cp >> 6));
        out[(*len)++] = (char)(0x80 | (cp & 0x3f));
    } else if (cp < 0x10000) {
        out[(*len)++] = (char)(0xe0 | (cp >> 12));
        out[(*len)++] = (char)(0x80 | ((cp >> 6) & 0x3f));
        out[(*len)++] = (char)(0x80 | (cp & 0x3f));
    } else {
        out[(*len)++] = (char)(0xf0 | (cp >> 18));
        out[(*len)++] = (char)(0x80 | ((cp >> 12) & 0x3f));
        out[(*len)++] = (char)(0x80 | ((cp >> 6) & 0x3f));
        out[(*len)++] = (char)(0x80 | (cp & 0x3f));
    }
}

static int hex4(const char *p, unsigned long *out)
{
    int i;
    *out = 0;
    for (i = 0; i < 4; i++) {
        char c = p[i];
        *out <<= 4;
        if (c >= '0' && c <= '9') *out |= c - '0';
        else if (c >= 'a' && c <= 'f') *out |= c - 'a' + 10;
        else if (c >= 'A' && c <= 'F') *out |= c - 'A' + 10;
        else return 0;
    }
    return 1;
}

static char *parse_string_raw(json_parser *ps)
{
    const char *start;
    char *out;
    size_t len = 0, cap;
    unsigned long cp, lo;

    if (*ps->p != '"') {
        fail(ps, "expected a string");
        return NULL;
    }
    start = ++ps->p;
    /* worst case the output is no longer than the input */
    while (*ps->p && *ps->p != '"') {
        if (*ps->p == '\\' && ps->p[1])
            ps->p++;
        ps->p++;
    }
    if (!*ps->p) {
        fail(ps, "unterminated string");
        return NULL;
    }
    cap = (size_t)(ps->p - start) + 1;
    out = malloc(cap);
    if (!out) {
        fail(ps, "out of memory");
        return NULL;
    }
    ps->p = start;
    while (*ps->p != '"') {
        char c = *ps->p++;
        if (c == '\n') {
            fail(ps, "newline in string");
            free(out);
            return NULL;
        }
        if (c != '\\') {
            out[len++] = c;
            continue;
        }
        c = *ps->p++;
        switch (c) {
            case '"':  out[len++] = '"'; break;
            case '\\': out[len++] = '\\'; break;
            case '/':  out[len++] = '/'; break;
            case 'b':  out[len++] = '\b'; break;
            case 'f':  out[len++] = '\f'; break;
            case 'n':  out[len++] = '\n'; break;
            case 'r':  out[len++] = '\r'; break;
            case 't':  out[len++] = '\t'; break;
            case 'u':
                if (!hex4(ps->p, &cp)) {
                    fail(ps, "invalid \\u escape");
                    free(out);
                    return NULL;
                }
                ps->p += 4;
                if (cp >= 0xd800 && cp <= 0xdbff && ps->p[0] == '\\'
                        && ps->p[1] == 'u' && hex4(ps->p + 2, &lo)
                        && lo >= 0xdc00 && lo <= 0xdfff) {
                    cp = 0x10000 + ((cp - 0xd800) << 10) + (lo - 0xdc00);
                    ps->p += 6;
                }
                /* the escape itself is at least 6 bytes, so it fits */
                append_utf8(out, &len, cp);
                break;
            default:
                fail(ps, "invalid escape sequence '\\%c'", c);
                free(out);
                return NULL;
        }
    }
    ps->p++; /* closing quote */
    out[len] = '\0';
    return out;
}

static json_value *parse_number(json_parser *ps)
{
    json_value *v;
    char *end;
    double d;

    d = strtod(ps->p, &end);
    if (end == ps->p) {
        fail(ps, "unexpected character '%c'", *ps->p);
        return NULL;
    }
    ps->p = end;
    v = new_value(ps, JSON_NUMBER);
    if (v)
        v->number = d;
    return v;
}

static json_value *parse_array(json_parser *ps, int depth)
{
    json_value *v, *item;

    v = new_value(ps, JSON_ARRAY);
    if (!v)
        return NULL;
    ps->p++; /* [ */
    skip_ws(ps);
    if (*ps->p == ']') {
        ps->p++;
        return v;
    }
    for (;;) {
        item = parse_value(ps, depth + 1);
        if (!item || !push_item(ps, v, item, NULL)) {
            json_free(item);
            json_free(v);
            return NULL;
        }
        skip_ws(ps);
        if (*ps->p == ',') {
            ps->p++;
            skip_ws(ps);
            if (*ps->p == ']') { /* tolerate trailing commas */
                ps->p++;
                return v;
            }
        } else if (*ps->p == ']') {
            ps->p++;
            return v;
        } else {
            fail(ps, "expected ',' or ']' in array");
            json_free(v);
            return NULL;
        }
    }
}

static json_value *parse_object(json_parser *ps, int depth)
{
    json_value *v, *item;
    char *key;
    size_t i;

    v = new_value(ps, JSON_OBJECT);
    if (!v)
        return NULL;
    ps->p++; /* { */
    skip_ws(ps);
    if (*ps->p == '}') {
        ps->p++;
        return v;
    }
    for (;;) {
        skip_ws(ps);
        key = parse_string_raw(ps);
        if (!key) {
            json_free(v);
            return NULL;
        }
        for (i = 0; i < v->count; i++) {
            if (!strcmp(v->keys[i], key)) {
                fail(ps, "duplicate key \"%s\"", key);
                free(key);
                json_free(v);
                return NULL;
            }
        }
        skip_ws(ps);
        if (*ps->p != ':') {
            fail(ps, "expected ':' after key \"%s\"", key);
            free(key);
            json_free(v);
            return NULL;
        }
        ps->p++;
        item = parse_value(ps, depth + 1);
        if (!item || !push_item(ps, v, item, key)) {
            free(key);
            json_free(item);
            json_free(v);
            return NULL;
        }
        skip_ws(ps);
        if (*ps->p == ',') {
            ps->p++;
            skip_ws(ps);
            if (*ps->p == '}') {
                ps->p++;
                return v;
            }
        } else if (*ps->p == '}') {
            ps->p++;
            return v;
        } else {
            fail(ps, "expected ',' or '}' in object");
            json_free(v);
            return NULL;
        }
    }
}

static json_value *parse_value(json_parser *ps, int depth)
{
    json_value *v;

    if (depth > JSON_MAX_DEPTH) {
        fail(ps, "nesting too deep");
        return NULL;
    }
    skip_ws(ps);
    switch (*ps->p) {
        case '{':
            return parse_object(ps, depth);
        case '[':
            return parse_array(ps, depth);
        case '"':
            v = new_value(ps, JSON_STRING);
            if (!v)
                return NULL;
            v->string = parse_string_raw(ps);
            if (!v->string) {
                free(v);
                return NULL;
            }
            return v;
        case 't':
            if (!strncmp(ps->p, "true", 4)) {
                ps->p += 4;
                v = new_value(ps, JSON_BOOL);
                if (v) v->boolean = 1;
                return v;
            }
            break;
        case 'f':
            if (!strncmp(ps->p, "false", 5)) {
                ps->p += 5;
                v = new_value(ps, JSON_BOOL);
                return v;
            }
            break;
        case 'n':
            if (!strncmp(ps->p, "null", 4)) {
                ps->p += 4;
                return new_value(ps, JSON_NULL);
            }
            break;
        case '\0':
            fail(ps, "unexpected end of input");
            return NULL;
        default:
            if (*ps->p == '-' || (*ps->p >= '0' && *ps->p <= '9'))
                return parse_number(ps);
            break;
    }
    fail(ps, "unexpected character '%c'", *ps->p);
    return NULL;
}

json_value *json_parse(const char *text, char *err, size_t errlen)
{
    json_parser ps;
    json_value *v;

    ps.p = text;
    ps.line = 1;
    ps.err = err;
    ps.errlen = errlen;
    ps.failed = 0;
    if (err && errlen)
        err[0] = '\0';

    /* skip a UTF-8 byte order mark if present */
    if ((unsigned char)ps.p[0] == 0xef && (unsigned char)ps.p[1] == 0xbb
            && (unsigned char)ps.p[2] == 0xbf)
        ps.p += 3;

    v = parse_value(&ps, 0);
    if (!v)
        return NULL;
    skip_ws(&ps);
    if (*ps.p) {
        fail(&ps, "unexpected trailing characters");
        json_free(v);
        return NULL;
    }
    return v;
}

void json_free(json_value *value)
{
    size_t i;

    if (!value)
        return;
    for (i = 0; i < value->count; i++) {
        json_free(value->items[i]);
        if (value->keys)
            free(value->keys[i]);
    }
    free(value->items);
    free(value->keys);
    free(value->string);
    free(value);
}

json_value *json_get(const json_value *object, const char *key)
{
    size_t i;

    if (!object || object->type != JSON_OBJECT)
        return NULL;
    for (i = 0; i < object->count; i++) {
        if (!strcmp(object->keys[i], key))
            return object->items[i];
    }
    return NULL;
}

const char *json_type_name(json_type type)
{
    switch (type) {
        case JSON_NULL:   return "null";
        case JSON_BOOL:   return "boolean";
        case JSON_NUMBER: return "number";
        case JSON_STRING: return "string";
        case JSON_ARRAY:  return "array";
        case JSON_OBJECT: return "object";
    }
    return "unknown";
}
