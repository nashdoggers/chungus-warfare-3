// What pilot.c (what the test player does) and pilot_world.c (what he knows about the mission) share.
#pragma once
#include "mod.h"

#include <math.h>

#define DEGREES 57.29578f
#define MAX_PATH_POINTS 512

typedef struct { float at[3], eye[3]; int team, number; } soldier; // number: his entity, -1 for a player
typedef struct { float at[3]; int jump, node; } path_point;        // jump: the way to this point goes over or through something
typedef enum { WAY_BLOCKED = 0, WAY_FREE = 1, WAY_JUMP = 2, WAY_EDGE = -1 } way_ahead;

static inline float flat_distance(const float *a, const float *b) { return hypotf(b[0] - a[0], b[1] - a[1]); }
static inline float direction(const float *from, const float *to) { return atan2f(to[1] - from[1], to[0] - from[0]) * DEGREES; }
static inline float turn_to(float angle) { return angle - 360.f * floorf((angle + 180.f) / 360.f); } // -180 to 180

// All of these only read the world, so they cannot make the two PCs differ. Main thread, in a running mission, between two steps.
int world_install(void);                                                 // 1: every address fits
int world_nodes(void);                                                   // how many path nodes the mission has
int world_entity_type(int number);
int world_objective(float *at);                                          // number of the objective to go to, -1: none with a place
int world_soldiers(soldier *out, int max);                               // everybody alive who is not a player
int world_sees(const float *from, const float *to, int skip);            // nothing solid between the two points; skip: an entity
int world_walkable(const float *from, const float *to);                  // a straight walk, with a floor all the way
way_ahead world_ahead(const float *pos, float yaw, float target_z);      // the next step in that direction
way_ahead world_free_way(const float *pos, float yaw, float target_z, float *side, float *free_yaw); // the free direction closest to yaw
int world_path(const float *from, const float *to, int time, path_point *out, int max); // along the path nodes; 0: no way known
void world_avoid(int node, int until);                                   // nobody gets through there, look for another way
void world_new_level(void);
