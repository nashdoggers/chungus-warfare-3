// What the game may read of a partner's packets.
//
// The game's lobby messages were made for two programs of the same maker that trust each other. Read in the code (all addresses in
// docs/re/COOP-SESSION.md, "What a partner can reach"):
//   - the map in coopLaunch, coopAccept and hb goes into coop_mapName, and from there as "map <name>" into the console (265B93)
//   - the player's number in coopLaunch and hb is not looked at: the game writes at 6F5E70 + number * 3Ch, up to 255 * 3Ch
//   - coopLaunch marks as many players as it says, 0 to 255, in a list for two (2640D2)
//   - the lists in both end with a 2. When the message is over before that, reading gives FFh for ever and the game hangs
//   - "MP" starts the multiplayer program (8A5A0), "openport" calls another address
// So every message is read here first, byte by byte as the game's own function does it. Only those that this mod uses go on, and only
// when they are whole and say something possible. The order of the parts was read in the code; the sizes that follow from it are those
// of the packets in our logs (test_lan.c).
#include "session.h"

typedef struct { uint8_t *data; int size, at, bit, bad; } Reader;

static const uint8_t *take(Reader *r, int n)
{
    static const uint8_t nothing[8] = {0};
    if (r->bad || n < 0 || n > r->size - r->at) { r->bad = 1; return nothing; }
    r->at += n;
    return r->data + r->at - n;
}
static int one_byte(Reader *r) { return *take(r, 1); }
static uint32_t one_long(Reader *r) { uint32_t v; memcpy(&v, take(r, 4), 4); return v; }

// Single bits share a byte, also when something else was read in between: a new one is only begun every eight bits (885B0).
static void one_bit(Reader *r)
{
    if (!(r->bit & 7)) { take(r, 1); r->bit = (r->at - 1) * 8; }
    r->bit++;
}

// (A long one is no fault: the game cuts it. A Steam name can be longer than the 32 bytes the game has for it.)
static char *one_text(Reader *r)
{
    static char none[1];
    char *text = (char *)r->data + r->at;
    const void *end = r->bad ? NULL : memchr(text, 0, (size_t)(r->size - r->at));
    if (!end) { r->bad = 1; *none = 0; return none; }
    r->at += (int)((const char *)end - text) + 1;
    return text;
}

static void clean(char *text) { for (; *text; text++) if (!strchr(SIGNS " -.:", *text)) *text = ' '; }

static void a_map(Reader *r) { if (!is_map_text(one_text(r))) r->bad = 1; }
static void a_start(Reader *r) { if (!is_start_text(one_text(r))) r->bad = 1; }

// hb carries the setting "start" as the last mission has left it, and the game's scripts write a list of all start points into it:
// " ** no_game intro street ...". So a strange one is no fault here. It only gets into the same setting there, and the launch writes over
// it; signs that mean something are taken out all the same. coopAccept has "coop_start" from the mission before, treated alike.
static void old_start(Reader *r) { clean(one_text(r)); }

static void a_name(Reader *r, PacketNote *note)
{
    const char *name = one_text(r);
    int n = 0;
    for (; *name && n < (int)sizeof(note->partner) - 1; name++) if (strchr(SIGNS " -.", *name)) note->partner[n++] = *name;
    note->partner[n] = 0;
}

static void a_profile(Reader *r) // 89120: rank, medals and so on, for the picture of the partner in the lobby
{
    take(r, 4 * 4 + 1 + 4 + 1 + 2 + 2);
    one_text(r);
    take(r, 4 + 1 + 32 * 4);
    one_text(r);
}

static int more_players(Reader *r) // the lists end with a 2
{
    const int player = one_byte(r);
    if (player > 2) r->bad = 1;
    return !r->bad && player != 2;
}

static void on_launch(Reader *r) // 263F00
{
    if (one_byte(r) > 2) r->bad = 1;
    a_map(r);
    take(r, 4);
    a_start(r);
    take(r, 4);
    while (more_players(r)) take(r, 1);
    take(r, 4);
    one_bit(r);
    take(r, 1);
}

static void on_accept(Reader *r, PacketNote *note) // 264160
{
    take(r, 1);
    if (one_byte(r) > 2) r->bad = 1;
    a_map(r);
    take(r, 4 + 1 + 1 + 4 + 4 + 5);
    one_bit(r);
    take(r, 4);
    a_profile(r);
    take(r, 1);
    old_start(r);
    take(r, 8 + 61 + 8);
    a_name(r, note);
    take(r, 2);
}

static void on_connect(Reader *r, PacketNote *note) // 264B90
{
    take(r, 4 + 8);
    a_name(r, note);
    take(r, 4);
}

static void on_accept_ack(Reader *r) { take(r, 8 + 4 + 4); a_profile(r); } // 263D90

static void on_heartbeat(Reader *r) // 84740
{
    a_map(r);
    old_start(r);
    take(r, 2 + 4);
    one_bit(r);
    while (more_players(r)) {
        take(r, 1);
        one_bit(r);
        one_text(r);
        take(r, 4 + 4 + 1 + 4 + 1 + 2 + 2);
        one_text(r);
        one_bit(r);
        one_bit(r);
        one_text(r);
        take(r, 2);
        one_text(r);
        take(r, 2);
    }
}

// The reason for the end of a session goes through several hands (23F0A0) and may stand in for a format somewhere. It is not worth
// losing the message over a sign, so the sign is taken out.
static void clean_reason(uint8_t *text, int size)
{
    for (int i = 0; i < size && text[i]; i++) if (!strchr(SIGNS " -.,:!?'@", text[i])) text[i] = ' ';
}

enum { WORDS = 1 /* a line of text, "hdst 3": nothing behind it is read */, HOST = 2, JOINER = 4 /* only he gets it */, PARCEL = 8 };
static const struct { const char *name; int what; } known[] = {
    {"RM", PARCEL}, {"RA", 0},
    {"coopConnect", HOST}, {"coopAcceptAck", HOST}, {"hba", HOST | WORDS}, {"coopLoaded", 0},
    {"coopAccept", JOINER}, {"coopReject", JOINER | WORDS}, {"coopLaunch", JOINER}, {"hb", JOINER},
    {"coopRestart", 0}, {"coopDis", 0}, {"disLobby", WORDS}, {"stats", 0}, {"statsAck", WORDS}, {"bw", 0}, {"bwres", 0},
    {"diff", WORDS}, {"stars", WORDS}, {"hdst", WORDS}, {"perc", WORDS}, {"exmp", WORDS}, {"exso", WORDS}, {"psmp", WORDS}, {"psso", WORDS},
    {"ttl", WORDS}, {"icon", WORDS}, {"clan", WORDS}, {"ecuta", WORDS}, {"ecuti", WORDS}, {"ectitx", WORDS}, {"ectibg", WORDS}, {"ectatx", WORDS}, {"eclvl", WORDS},
};

static PacketVerdict message(uint8_t *data, int size, int we_host, int inside, PacketNote *note) // data: from the name on
{
    int n = 0, i = 0;
    while (n < size && data[n] > ' ' && data[n] < 127) n++;
    note->message[0] = 0;
    strncat_s(note->message, sizeof(note->message), (const char *)data, (size_t)min(n, (int)sizeof(note->message) - 1));
    note->why = "it is not a message of this game";
    while (i < ARRAYSIZE(known) && ((int)strlen(known[i].name) != n || memcmp(known[i].name, data, (size_t)n))) i++;
    if (i == ARRAYSIZE(known)) return PACKET_UNKNOWN;
    const int what = known[i].what;
    const char *name = known[i].name;
    if ((what & HOST && !we_host) || (what & JOINER && we_host) || (what & PARCEL && inside)) return PACKET_UNKNOWN;
    if (what & WORDS) return PACKET_GOOD; // read as a line of at most 400h letters, "%" taken out (247FB0); the player's number comes from the address
    if (n == size || data[n]) return PACKET_UNKNOWN; // contents only begin after a 0
    Reader r = {data, size, n + 1, 0, 0};
    note->why = "its contents are not possible";

    if (what & PARCEL) { // 2CC030: {number, length, message} until the end
        while (r.at < size) {
            take(&r, 1);
            const uint32_t length = one_long(&r);
            if (r.bad || !length || length >= 0x4DF || (int)length > size - r.at) return PACKET_BAD;
            const PacketVerdict v = message(data + r.at, (int)length, we_host, 1, note);
            if (v != PACKET_GOOD) return v;
            r.at += (int)length;
        }
        return PACKET_GOOD;
    }
    if (!strcmp(name, "coopLaunch")) on_launch(&r);
    else if (!strcmp(name, "coopAccept")) on_accept(&r, note);
    else if (!strcmp(name, "coopConnect")) on_connect(&r, note);
    else if (!strcmp(name, "coopAcceptAck")) on_accept_ack(&r);
    else if (!strcmp(name, "hb")) on_heartbeat(&r);
    else if (!strcmp(name, "coopRestart")) take(&r, 8);
    else if (!strcmp(name, "stats")) { if (one_byte(&r) > 6 || size - r.at > 0x4D8) r.bad = 1; }
    else if (!strcmp(name, "coopDis")) clean_reason(data + r.at, size - r.at);
    return r.bad ? PACKET_BAD : PACKET_GOOD;
}

PacketVerdict guard_packet(uint8_t *data, int size, int we_host, PacketNote *note)
{
    int32_t head;
    memset(note, 0, sizeof(*note));
    note->why = "it is too short";
    if (size < 4) return PACKET_UNKNOWN;
    memcpy(&head, data, 4);
    if (head != -1) return PACKET_GOOD; // a piece of the running mission: numbered, put together by Netchan_Process (2498B0), which keeps to its room
    return message(data + 4, size - 4, we_host, 0, note);
}
