// Stronghold (castle) for two players. What is in the way and why: docs/missions/CASTLE.md.
// maps\_cw3 calls main() in the first frame of the level. Both PCs run this: never ask who sits at this keyboard.
//
// The numbers of places are world coordinates around the mission's own zones and doors.

main()
{
    maps\_cw3::can_begin_at( "into_wet_wall", "wet_wall_start" );
    maps\_cw3::can_begin_at( "courtyard_battle", "bridge_detonated" );

    // Price's body is the only friendly one in the files of this mission; Yuri has none
    level.player maps\_cw3::body( "body_price_europe_assault_a", "head_russian_naval_a" );
    level.player2 maps\_cw3::body( "body_price_europe_assault_a", "head_russian_naval_b" );
    level.coop_incap_weapon = "p99_tactical_silencer"; // a downed player's pistol; the usual one is not loaded here
    precacheitem( level.coop_incap_weapon );
    level thread after_load();
}

after_load()
{
    level waittill( "load_finished" );
    level thread watch_scenes();
    level thread parachute();
    level thread same_as_player_one();
    level thread truck();
    level thread no_late_checkpoint();
    level thread climb();
    level thread cart();
    level thread jump();

    // doors that close for good behind the first one: the far side of each
    level thread gather( "inside_security_office", ( 557, -400, 30 ), ( 880, 130, 180 ) );
    level thread gather( "entered_security_office_cage", ( 590, 10, 30 ), ( 880, 400, 180 ) );
    level thread gather( "exited_prison", ( 75, 380, -340 ), ( 700, 1000, -100 ) );
}

say( text )
{
    maps\_cw3::say( text );
}

is_up( player )
{
    return isalive( player ) && !maps\_cw3::is_down( player );
}

// Some flags only come into being while the level starts.
when( name )
{
    while ( !common_scripts\utility::flag_exist( name ) )
        wait 0.05;

    common_scripts\utility::flag_wait( name );
}

// ---- scenes --------------------------------------------------------------------------------------

// _cw3 lets player two share a scene when level.player_arms holds the scene's hands. This mission makes new hands for every
// scene, and often one scene leads into the next while player one stays tied. So look all the time while he is tied.
watch_scenes()
{
    level endon( "cw3_over" );
    two = level.player2;
    used = undefined;

    for ( ;; )
    {
        wait 0.05;

        if ( !level.player islinked() )
        {
            level.player_arms = undefined;
            used = undefined;
            continue;
        }

        if ( !fits( level.player_arms ) )
            level.player_arms = scene_hands();

        if ( isdefined( level.player_arms ) )
        {
            if ( isdefined( used ) && used == level.player_arms )
                continue;

            used = level.player_arms;
            everybody_up();
        }
        else if ( isdefined( used ) || !isdefined( two.cw3_ride ) || two.cw3_ride != "scene" )
        {
            continue;
        }

        // Straight from a ride into a scene, from one scene into the next, or from a scene into a seat (its hands are deleted and
        // player one is still tied). When it is the first one, _cw3 brings him in by itself.
        // While he does a scene by himself (cw3_turn) nobody moves him from here.
        if ( isdefined( two.cw3_ride ) && !isdefined( two.cw3_turn ) )
            two maps\_cw3::join_ride( level.player );
    }
}

fits( hands )
{
    return isdefined( hands ) && distance( hands gettagorigin( "tag_player" ), level.player.origin ) < 48;
}

scene_hands()
{
    foreach ( model in getentarray( "script_model", "classname" ) )
    {
        if ( isdefined( model.animname ) && model.animname == "player_rig" && fits( model ) )
            return model;
    }

    return undefined;
}

// Nobody can be revived in a scene or in the truck. So whoever is down gets up when it starts.
everybody_up()
{
    foreach ( player in level.players )
    {
        if ( isalive( player ) && maps\_utility::is_player_down( player ) )
        {
            player maps\_laststand::player_laststand_revive_self();
            say( player.unique_id + " gets up for the scene" );
        }
    }
}

// The flight in: player one hangs below the parachute without a gun until he is on his feet. Player two is with him.
parachute()
{
    level endon( "cw3_over" );

    if ( level.start_point != "intro" )
        return;

    two = level.player2;

    while ( !common_scripts\utility::flag( "player_landed" ) )
    {
        two disableweapons();
        two enableinvulnerability();
        wait 0.05;
    }

    if ( isdefined( two.cw3_held ) )
        return; // _cw3 lets him go when he stands

    two enableweapons();

    if ( !maps\_cw3::unkillable() )
        two disableinvulnerability();
}

// ---- player two climbs and jumps by himself --------------------------------------------------------
//
// maps\_cw3_turn gives him his own arms for a scene of player one. Heights and times in here are those of the mission's animations.

// 1 as soon as the mission has tied player one: up to 1.3 seconds after its flag. When the wall was blown up too early, the zone of the
// climb counts at once, but the climb begins after the last guard is dead.
// 0 when the scene is behind him already, this flag says so: at the start point "kitchen_battle" he falls through the same zone, tied.
player_one_is_tied( behind )
{
    while ( !common_scripts\utility::flag( behind ) )
    {
        if ( level.player islinked() )
            return 1;

        wait 0.05;
    }

    return 0;
}

// Up between the two walls, a look at the room with Makarov through the boards, and the fall into the kitchen. Player two climbs
// behind player one with his own keys, looks through the same hole and falls up to three seconds after him.
climb()
{
    level endon( "cw3_over" );
    when( "wall_climb_start" );

    if ( !player_one_is_tied( "stop_peeping" ) )
        return;

    turn = maps\_cw3_turn::prepare( common_scripts\utility::getstruct( "spiderclimb", "targetname" ), "player_rig" );
    turn maps\_cw3_turn::plays( "wall_climb_start" );
    way_up = turn maps\_cw3_turn::plays( "wall_climb_full" );
    way_up.keys = 1;
    way_up maps\_cw3_turn::looks( 30, 30, 25, 30 );
    to_the_hole = turn maps\_cw3_turn::plays( "wall_climb_peek_start" );
    to_the_hole maps\_cw3_turn::looks( 30, 45, 25, 15 );
    turn.at_the_hole = [];

    // The men in the room need a minute until one of them shoots. One step waits 15 seconds, so there are several.
    for ( i = 0; i < 5; i++ )
    {
        look = turn maps\_cw3_turn::plays( "wall_climb_peek_idle" );
        look.repeats_until = "player_slips";
        look maps\_cw3_turn::looks( 30, 45, 25, 15 );
        turn.at_the_hole[i] = look;
    }

    turn maps\_cw3_turn::plays( "wall_climb_peek_fall" );
    turn.after = 6; // player one is off the ground after 5
    turn.limit = 240; // two minutes when nobody dawdles. Player one may hang there as long as he likes
    level thread climbs_behind( turn );
    level.player2 maps\_cw3_turn::take( turn );
}

// What the shared part does not know about this climb. It ends with the turn.
climbs_behind( turn )
{
    turn endon( "done" );
    two = level.player2;
    way_up = level.scr_anim["player_rig"]["wall_climb_full"];
    fall = level.scr_anim["player_rig"]["wall_climb_peek_fall"];
    turn.words = &"CASTLE_HINT_CLIMB"; // the mission's own line: hold forward
    goggles = 1;
    ahead = 0;

    for ( ;; )
    {
        wait 0.05;
        waittillframeend; // by then the turn has set the speed of his arms

        if ( !isdefined( turn.hands ) || !isdefined( turn.tied ) )
            continue;

        if ( goggles )
        {
            goggles = 0;

            if ( isdefined( two.nightvision_enabled ) ) // the mission takes them from player one
                two nightvisiongogglesforceoff();
        }

        // Never past player one: the one who is first at the top starts the scene in the room, and Price would come too late for it.
        // 0.3 of the way are about 70 units, the height of a man.
        ahead = way_of_player_one( way_up, ahead );
        way = turn.hands getanimtime( way_up );
        too_near = way > 0 && way > ahead - 0.3;

        if ( too_near )
            turn.hands setflaggedanim( "cw3_turn", way_up, 1, 0, 0 );

        turn keys_hint( two, way > 0 && !too_near );

        if ( common_scripts\utility::flag( "player_slips" ) )
        {
            foreach ( look in turn.at_the_hole ) // the ones that are left take no time
                look.part = 0;
        }
        else if ( turn.hands getanimtime( fall ) > 0 )
        {
            turn.stop = 1; // the room is not done yet and the wall below is still whole: on through player one's eyes
        }
    }
}

// How far player one has climbed, 0 to 1. 2: he is through. The end of the climb is not enough for that: he can hang there until he
// pushes forward. A little higher he touches the zone that starts the scene in the room.
way_of_player_one( way_up, before )
{
    if ( common_scripts\utility::flag( "peephole_start" ) || !( level.player islinked() ) || !isdefined( level.player.m_player_rig ) )
        return 2;

    now = level.player.m_player_rig getanimtime( way_up );

    if ( now < before ) // between two animations
        return before;

    return now;
}

// self: the turn. At some moments the climb waits for forward, three seconds at most. After one second a line tells him, on his screen
// alone.
keys_hint( two, climbing )
{
    left = 0;

    if ( climbing && isdefined( self.stopped_until ) )
        left = self.stopped_until - gettime();

    if ( left <= 0 )
        self maps\_cw3_turn::no_words();
    else if ( left < 2000 )
        two maps\_cw3_turn::show_words( self, self maps\_cw3_turn::words_of_the_key() );
}

// From the balcony down onto the car on the broken bridge. Whoever drops off the balcony falls into the mission's zone below its edge
// and lands on the car. The first time that is player one's jump, whoever it was. Player two jumps after it in the same way.
jump()
{
    level endon( "cw3_over" );
    when( "jumped_to_bridge" );

    if ( !player_one_is_tied( "player_entering_truck" ) )
        return;

    turn = maps\_cw3_turn::prepare( common_scripts\utility::getstruct( "castle_bridge", "targetname" ), "player_rig" );
    turn maps\_cw3_turn::plays( "bridge_jump" );
    turn.start = "key";
    turn.near = -1; // not with the use key, there are guns to pick up on the balcony: off the edge
    turn.words = "Jump down to follow player one";
    turn.blend = 0.5; // the mission's own
    turn.until = "player_entering_truck";
    level thread off_the_balcony( turn );
    level.player2 maps\_cw3_turn::take( turn );
}

// The animation is only the landing. The drop to it is the half second in which the mission pulls player one to his arms. Player two's
// arms come to him wherever he falls, and go down with him.
off_the_balcony( turn )
{
    turn endon( "done" );
    two = level.player2;

    while ( !isdefined( turn.start_at ) ) // his arms are there and stand on the car
        wait 0.05;

    car = turn.hands.origin;
    above = car - turn.start_at;

    // The balcony is at 384. The mission's zone ends right there: 8 lower he is over the edge for sure. As wide as the zone and a man.
    while ( !is_inside( two.origin, ( -99, 2089, 90 ), ( 119, 2307, 376 ) ) )
        wait 0.05;

    turn.start = "now";

    while ( !isdefined( turn.tied ) ) // he goes on falling while he gets up from a crouch or throws his grenade
    {
        turn.hands.origin = two.origin + above;
        wait 0.05;
    }

    turn.hands moveto( car, 0.4, 0.3 );
}

// ---- how the guards see player two ---------------------------------------------------------------

// The mission sets player one up for sneaking and later changes how far away he can be seen (100 units in the dark prison).
// Player two would be seen from 8192 units and give both away.
same_as_player_one()
{
    level endon( "cw3_over" );
    one = level.player;
    two = level.player2;

    while ( !( one maps\_utility::ent_flag_exist( "_stealth_enabled" ) ) )
        wait 0.05;

    two maps\_stealth_utility::stealth_default();
    say( "sneaks like player one" );

    for ( ;; )
    {
        wait 0.1;
        sneaking = one maps\_utility::ent_flag( "_stealth_enabled" );

        if ( sneaking && !( two maps\_utility::ent_flag( "_stealth_enabled" ) ) )
            two maps\_utility::ent_flag_set( "_stealth_enabled" );
        else if ( !sneaking && two maps\_utility::ent_flag( "_stealth_enabled" ) )
            two maps\_utility::ent_flag_clear( "_stealth_enabled" );

        // while they sneak the game works it out for each of them
        if ( !sneaking && two.maxvisibledist != one.maxvisibledist )
            two.maxvisibledist = one.maxvisibledist;

        // some scenes hide player one from the enemies; revive uses the same setting
        if ( is_up( one ) && is_up( two ) && two.ignoreme != one.ignoreme )
            two.ignoreme = one.ignoreme;
    }
}

// ---- doors ---------------------------------------------------------------------------------------

// The first one through sets the flag and the door closes. Who is not on the far side then is put next to him. It works both
// ways, and also for one who is down: his partner can revive him there.
gather( flag, low, high )
{
    level endon( "cw3_over" );
    when( flag );
    wait 0.1; // let the door close first

    for ( tries = 0; tries < 100; tries++ )
    {
        ahead = undefined;
        behind = undefined;

        foreach ( player in level.players )
        {
            if ( is_inside( player.origin, low, high ) )
                ahead = player;
            else
                behind = player;
        }

        if ( isdefined( ahead ) && !isdefined( behind ) )
            return;

        if ( isdefined( ahead ) && !( behind islinked() ) && behind maps\_cw3::move_beside( ahead ) )
        {
            if ( !is_inside( behind.origin, low, high ) )
                behind maps\_cw3::set_down( ahead.origin ); // the free spot was on the wrong side of the door

            say( flag + ": " + behind.unique_id + " brought along" );
            return;
        }

        wait 0.1;
    }
}

is_inside( spot, low, high )
{
    for ( i = 0; i < 3; i++ )
    {
        if ( spot[i] < low[i] || spot[i] > high[i] )
            return 0;
    }

    return 1;
}

// ---- the kitchen ---------------------------------------------------------------------------------

// A cart rolls to the way to the stairs and stops there. The mission lets player one walk through it while he touches it (cart_clip_failsafe), so
// that it can't shut him in. The same for player two, for as long as the mission does it. READ; nobody has seen whether the cart really shuts in
// a player or pushes him aside. When it pushes, all this does is that he can walk through it as player one can.
cart()
{
    level endon( "cw3_over" );
    when( "cart_stopped" );
    level endon( "flash_grenade_spawn" );
    clip = getent( "freezer_cart_clip", "targetname" );
    open = 0;

    while ( isdefined( clip ) )
    {
        if ( clip istouching( level.player2 ) )
        {
            clip notsolid(); // in every step: the mission makes it solid again as soon as player one steps away
            open = 1;
        }
        else if ( open && !( clip istouching( level.player ) ) )
        {
            clip solid();
            open = 0;
        }

        wait 0.05;
    }
}

// ---- the truck -----------------------------------------------------------------------------------

// 22 seconds after somebody was in the zone of the outer courtyard a clock begins: 35 seconds to get into the truck, else the mission fails.
// The checkpoint from before this fight may still wait then: it is made when both are well, so after a revive with only seconds left, and
// every try from it would fail. So there is none late in this clock. What still waits is made when somebody gets in.
no_late_checkpoint()
{
    level endon( "cw3_over" );
    level waittill( "spawn_courtyard_btr" ); // the mission says this for that zone
    wait 32;

    if ( !common_scripts\utility::flag( "player_entering_truck" ) )
    {
        level.savehere = 0;
        say( "no checkpoint until somebody is in the truck" );
        when( "player_entering_truck" );
    }

    level.savehere = undefined;
}

// Both have the same seat from here to the end of the mission. The mission makes player one nearly unkillable; nobody could be
// revived here anyway, so nobody can be hurt.
truck()
{
    level endon( "cw3_over" );
    when( "player_entering_truck" );
    everybody_up();
    common_scripts\utility::flag_clear( "laststand_on" );
    say( "both get into the truck" );
    level thread nobody_is_hurt();
    when( "truck_goes_off_road" );
    level.player2 disableweapons(); // as player one
}

nobody_is_hurt()
{
    level endon( "cw3_over" );

    for ( ;; )
    {
        foreach ( player in level.players )
            player enableinvulnerability();

        wait 0.05;
    }
}
