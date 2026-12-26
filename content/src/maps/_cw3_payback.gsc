// Return to Sender (payback) for two players. What is in the way and why: docs/missions/PAYBACK.md.
// maps\_cw3 calls main() in the first frame of the level. Both PCs run this: never ask who sits at this keyboard.
// Names like _id_660b are the mission's own: the game stores only numbers for them.

main()
{
    maps\_cw3::can_begin_at( "s2_rappel", "chopper_final_ride" );

    // the game's own pairs of body and head for this mission: the hired soldiers on our side
    level.player maps\_cw3::body( "body_pmc_africa_assault_a", "head_pmc_africa_a" );
    level.player2 maps\_cw3::body( "body_pmc_africa_assault_a", "head_pmc_africa_c" );

    // the pistol of a player who is down: the usual one is not loaded in this mission
    precacheitem( "usp" );
    level.coop_incap_weapon = "usp";
    level thread after_load();
}

after_load()
{
    level waittill( "load_finished" );
    level thread keep_revive();
    level thread find_scene_hands();
    level thread jeep_at_the_start();
    level thread helicopter_gun();
    level thread one_remote_gun();
    level thread remote_gun_ends();
    level thread compound_gate();
    level thread gas();
    level thread falling_wall();
    level thread roof();
    level thread before_the_rope();
    level thread rope();
    level thread pits();
    level thread late_to_the_wreck();
    level thread not_that_way();
    level thread carry_nikolai();
    level thread edge_of_the_slope();
    level thread slope();
    level thread ridge();
    level thread last_jeep();
}

// Many flags only come into being while the level runs.
when( name )
{
    while ( !common_scripts\utility::flag_exist( name ) )
        wait 0.05;

    common_scripts\utility::flag_wait( name );
}

is_set( name )
{
    return common_scripts\utility::flag_exist( name ) && common_scripts\utility::flag( name );
}

// self: a player
in_box( low, high )
{
    at = self.origin;
    return at[0] > low[0] && at[1] > low[1] && at[2] > low[2] && at[0] < high[0] && at[1] < high[1] && at[2] < high[2];
}

// Revive needs each player's death shield. The mission switches player one's off after its own protected moments; from then
// on he would die at once instead of going down.
keep_revive()
{
    level endon( "cw3_over" );

    for ( ;; )
    {
        wait 0.2;

        foreach ( player in level.players )
        {
            if ( isalive( player ) && player maps\_utility::ent_flag_exist( "laststand_proc_running" ) && player maps\_utility::ent_flag( "laststand_proc_running" ) )
                player enabledeathshield( 1 );
        }
    }
}

// _cw3 lets player two share a scene when it finds the scene's hands in level.player_arms. Here only the scene itself knows
// them, so look for them when player one gets tied to something (_cw3 decides after 0.6 seconds).
find_scene_hands()
{
    level endon( "cw3_over" );

    for ( ;; )
    {
        while ( !level.player islinked() )
            wait 0.05;

        for ( i = 0; i < 12 && !isdefined( level.player_arms ) && !isdefined( level.player_rig ); i++ )
        {
            level.player_arms = scene_hands();
            wait 0.05;
        }

        while ( level.player islinked() )
            wait 0.05;

        level.player_arms = undefined;
    }
}

scene_hands()
{
    names = [];
    names["const_player_rig_1"] = 1; // the rope, four ways to grab it
    names["const_player_rig_2"] = 1;
    names["const_player_rig_ledge_1"] = 1;
    names["const_player_rig_ledge_2"] = 1;
    names["rescue_nikolai_player_rig"] = 1;
    names["player_slide_arms"] = 1;
    names["player_jeep_arms"] = 1;
    best = undefined;
    near = 48;

    foreach ( model in getentarray( "script_model", "classname" ) )
    {
        if ( !isdefined( model.animname ) || !isdefined( names[model.animname] ) )
            continue;

        away = distance( model gettagorigin( "tag_player" ), level.player.origin );

        if ( away < near )
        {
            near = away;
            best = model;
        }
    }

    return best;
}

// The drive to the gate. Player two sees it through player one's eyes, gets his gun when player one gets his, and climbs out
// with him. First the camera falls out of the sky: nothing to share there.
jeep_at_the_start()
{
    level endon( "cw3_over" );

    while ( !isdefined( level.player_rig ) )
        wait 0.05;

    level.player2.ignoreme = 1;
    level thread no_gun_yet();
    level waittill( "slam_zoom_done" );
    wait 0.1;
    share( level.player_rig );
    getvehiclenode( "soap_leans_out_node", "script_noteworthy" ) waittill( "trigger" );
    wait 2;
    share( undefined );
    level.player2 enableinvulnerability(); // as player one
    level waittill( "player_exiting_jeep" );
    wait 0.2;
    share( level.player_rig );
    level waittill( "player_exited_jeep" );

    while ( isdefined( level.player2.cw3_held ) )
        wait 0.05;

    level.player2 enableinvulnerability();
    wait 3;
    level.player2.ignoreme = 0;

    if ( !isdefined( level.player2.cw3_held ) && !maps\_cw3::unkillable() )
        level.player2 disableinvulnerability();
}

no_gun_yet()
{
    level endon( "cw3_over" );
    level endon( "slam_zoom_done" );

    for ( ;; )
    {
        level.player2 disableweapons();
        wait 0.05;
    }
}

// Player two joins player one again: with hands he is held and shares the camera, without he sits there with his gun.
share( hands )
{
    level.player_arms = hands;

    if ( level.player islinked() && !maps\_cw3::is_down( level.player2 ) )
        level.player2 maps\_cw3::join_ride( level.player );
}

// Player one's remote gun on Nikolai's helicopter. He is tied to the helicopter then, so _cw3 must leave player two where he
// is. The mission also remembers two settings that it can't read in co-op, and would write nothing back.
helicopter_gun()
{
    level endon( "cw3_over" );

    for ( ;; )
    {
        when( "chopper_in_use_by_player" );
        level.player.is_controlling_uav = 1;
        level._id_660b = 65; // field of view
        wait 0.5;
        level._id_6604 = "250"; // blur of the heat picture

        while ( is_set( "chopper_in_use_by_player" ) || level.player islinked() )
            wait 0.05;

        wait 0.1; // back in his old place
        level.player.is_controlling_uav = undefined;
    }
}

// The remote gun is player one's alone. At a start point where he has it at once, player two gets a copy: _cw3 gives him the same guns for
// the first ten seconds. Nothing happens when he takes it out, so it goes. The other half is a slip of the mission: when the helicopter is
// hit it gives player one the gun back that he had before he used the remote one. From such a start point he never did, and the command
// fails (run 2026-12-23-23-01-45). So it gets the gun he has.
one_remote_gun()
{
    level endon( "cw3_over" );
    wait 11;

    for ( ;; )
    {
        if ( level.player2 hasweapon( "remote_chopper_gunner" ) )
            level.player2 takeweapon( "remote_chopper_gunner" );

        held = level.player getcurrentweapon();

        if ( !isdefined( level.player.last_weapon ) && held != "none" && held != "remote_chopper_gunner" )
            level.player.last_weapon = held;

        wait 1;
    }
}

// Three seconds after anybody has come up to the second floor of the house the mission takes the helicopter off its round, and deletes it at
// the end of its way. Alone nobody can be up there and at the remote gun. Here player two can: player one would hang on the helicopter until
// it is gone, and then the mission takes his guns away for good. So he is back on his feet before that.
remote_gun_ends()
{
    level endon( "cw3_over" );
    when( "compound_stair_landing2" );

    if ( !is_set( "chopper_in_use_by_player" ) )
        return;

    maps\_cw3::say( "player two is in the house, the remote gun ends" );

    while ( is_set( "chopper_in_use_by_player" ) )
    {
        level.player notify( "exit_chopper" ); // as if he had pressed the key for it
        wait 0.05;
    }
}

// Outside the gate of the compound the mission fails, whoever goes there. The warning on the screen is for player one alone, so player two
// is turned back. 45 more than the zone on every side: his body counts, and he runs. Not to player one when he stands near the zone himself:
// beside him would be in it.
compound_gate()
{
    level endon( "cw3_over" );
    two = level.player2;

    for ( ;; )
    {
        wait 0.05;

        if ( two islinked() || maps\_cw3::is_down( two ) || !( two in_box( ( -2099, 3503, 40 ), ( -1346, 3833, 394 ) ) ) )
            continue;

        if ( level.player in_box( ( -2250, 3300, -1000 ), ( -1200, 3950, 1000 ) ) || !( two maps\_cw3::move_beside( level.player ) ) ) // or player one is at the remote gun
            two maps\_cw3::set_down( ( -1354, 4566, 126 ) ); // inside, where a man of the other squad stands at the start point

        maps\_cw3::say( "left the compound, back inside" );
    }
}

// The gas in Waraabe's rooms, after the masks are off. The mission hurts player one, whoever stands in it. Here everybody
// pays for himself.
gas()
{
    level endon( "cw3_over" );
    when( "remove_gas_mask" );
    wait 0.1;
    level notify( "const_rappel_player_start" ); // ends the mission's two gas threads; nothing else that matters listens yet

    foreach ( player in level.players )
        player thread in_the_gas();
}

in_the_gas()
{
    level endon( "cw3_over" );
    level endon( "const_rappel_player_anim_started" );
    self endon( "death" );
    outside = getent( "gas_kill_trigger_1", "targetname" );
    inside = getent( "gas_kill_trigger_2", "targetname" );
    time = 0;

    for ( ;; )
    {
        wait 0.1;

        if ( self istouching( inside ) )
        {
            self dodamage( 999, self.origin );
            wait 1;
        }

        if ( self istouching( outside ) )
            time += 0.1;
        else
            time = 0;

        if ( time >= 1 )
        {
            time = 0;
            self dodamage( 30, self.origin );
        }
    }
}

// Construction site: who runs under the wall before it falls is crushed. The mission kills player one, whoever ran.
falling_wall()
{
    level endon( "cw3_over" );
    level endon( "const_rappel_player_anim_started" );
    getent( "player_rubble_kill", "targetname" ) common_scripts\utility::trigger_off();

    while ( !is_set( "const_wallfall_screen_shake" ) )
    {
        wait 0.1;

        foreach ( player in level.players )
        {
            if ( player in_box( ( -375, -65, 452 ), ( 183, 518, 562 ) ) )
                player kill();
        }
    }
}

// The way up is blocked for good as soon as player one, Price and Soap are on the roof. Player two comes along.
roof()
{
    level endon( "cw3_over" );
    when( "chopper_final_ride" );

    if ( level.player2 istouching( getent( "construction_roof_trigger", "targetname" ) ) )
        return;

    while ( !level.player2 maps\_cw3::move_beside( level.player ) )
        wait 0.05;

    maps\_cw3::say( "fetched to the roof" );
}

// The jump to the rope. The mission tests whether player one looks at the rope with the field of view, a setting it can't
// read in co-op, so its test never succeeds. This is the same question asked with angles.
// It also lets him step off slowly. That test begins when anybody stands on the edge: player two there could pull player one over
// from the middle of the roof. So it is asked here too, for player one alone.
rope()
{
    level endon( "cw3_over" );
    level waittill( "const_rappel_player_can_jump" );
    waittillframeend; // the mission switches the edge on in this frame
    level.orig_player_sprint_speed = 1.5; // it could not read this one either and would write 0 back: no more sprinting
    level thread second_on_the_rope();
    ledge = getent( "trig_rope_jump_ledge", "script_noteworthy" );

    if ( isdefined( ledge ) )
        ledge common_scripts\utility::trigger_off();

    while ( !is_set( "const_rappel_script_player_rappel" ) )
    {
        wait 0.05;

        if ( maps\_cw3::is_down( level.player ) )
            continue;

        if ( level.player jumps_at_the_rope() )
            level._id_673b = 1; // jumped, not stepped off
        else if ( level.player steps_off() )
            level._id_673b = 0;
        else
            continue;

        common_scripts\utility::flag_set( "const_rappel_script_player_rappel" );
    }
}

// self: a player
jumps_at_the_rope()
{
    if ( !self istouching( getent( "trig_rope_jump", "script_noteworthy" ) ) || self isonground() || self getstance() != "stand" )
        return 0;

    if ( self == level.player2 && maps\_cw3::is_standing( self ) ) // for him isonground is not always right
        return 0;

    speed = self getvelocity();
    return length( ( speed[0], speed[1], 0 ) ) >= 115 && self looks_at_the_rope( self geteye() ) >= 0.85;
}

looks_at_the_rope( from )
{
    target = common_scripts\utility::getstruct( "const_rappel_obj", "targetname" );
    return vectordot( vectornormalize( target.origin - from ), anglestoforward( self getplayerangles() ) );
}

// The narrow strip along the edge that the mission's trig_rope_jump_ledge covers.
steps_off()
{
    along = vectordot( self.origin - ( -611, -1110, 0 ), ( 0.974, -0.225, 0 ) );
    out = self past_the_edge();
    return out > 0 && out < 44 && along > -102 && along < 86 && self.origin[2] > 862 && self.origin[2] < 1038 && self looks_at_the_rope( self.origin ) >= 0.5;
}

// How far he is out over the edge of the roof, towards the rope. Below 0: still on the roof.
past_the_edge()
{
    return vectordot( self.origin - ( -611, -1110, 0 ), ( -0.225, -0.974, 0 ) ) - 24;
}

// Falling beside the rope, just below the roof. A little deeper is the zone that fails the mission. It counts as soon as his body
// touches it, not only his middle: 16 more on every side.
beside_the_rope()
{
    return !( self islinked() ) && self in_box( ( -1180, -1640, 840 ), ( -201, -1020, 925 ) );
}

// A place on the roof in front of the rope, where Price runs before he jumps.
on_the_roof()
{
    return playerphysicstrace( ( -650, -1095, 965 ), ( -650, -1095, 900 ) );
}

// From the helicopter's hit on: then Price tells them to use the ropes.
before_the_rope()
{
    level endon( "cw3_over" );
    level common_scripts\utility::waittill_either( "start_rappel_sequence", "const_rappel_player_can_jump" );
    level thread too_early();
    level thread fallen();
}

// Before player one's jump anybody who falls beside the rope fails the mission. Player two can't know that it is not his turn yet
// and is put back when he tries, also when he jumps together with player one. This begins some seconds before that zone counts: who
// is falling through it in the moment it begins to count fails the mission too.
too_early()
{
    level endon( "cw3_over" );
    level endon( "cw3_your_turn" );
    falls = spawnstruct();

    for ( ;; )
    {
        wait 0.05;

        if ( !( level.player2 beside_the_rope() ) )
            continue;

        again = falls maps\_cw3::fell_again();

        if ( again == 2 || !( level.player2 maps\_cw3::move_beside( level.player ) ) ) // player one is in the air or on the rope
            level.player2 maps\_cw3::set_down( on_the_roof() );

        if ( again == 2 ) // he still runs, or player one stands right at the edge
            level.player2 thread maps\_cw3::stand_still( 3 );
    }
}

// From the helicopter's hit until the rope a fall into the street kills nobody at once: the mission has switched its holes off (see
// pits). But nobody can get up there again. Player one lying there would have died alone, so the mission ends as it did for him.
// Player two is helped up and put back: his fall must not end it.
fallen()
{
    level endon( "cw3_over" );
    level endon( "const_rappel_player_anim_started" );
    two = level.player2;

    for ( ;; )
    {
        wait 0.1;

        if ( isalive( level.player ) && level.player lies_in_the_street() )
            level.player kill();
        else if ( isalive( two ) && two lies_in_the_street() )
        {
            two maps\_laststand::player_laststand_revive_self();
            two maps\_cw3::set_down( on_the_roof() );
            maps\_cw3::say( "fell off the roof, back up there" );
        }
    }
}

lies_in_the_street()
{
    return self.origin[2] < 700 && maps\_utility::is_player_down( self );
}

// Player two goes down after player one by himself, from one second behind him on. The gate below opens 19 seconds after player
// one's jump, so nobody waits for him.
second_on_the_rope()
{
    level endon( "cw3_over" );
    level waittill( "const_rappel_player_anim_started" );
    two = level.player2;
    turn = maps\_cw3_turn::prepare( level.const_rappel_spot, "const_player_rig_1" );
    turn maps\_cw3_turn::plays( "const_rappel_player" );
    turn maps\_cw3_turn::seen_as( "price", "const_rappel_price" );
    turn.ropes = [ "player_rope" ];
    turn.start = "key";
    turn.after = 1;
    turn.spot = on_the_roof();
    turn.near = 130;
    turn.words = "Jump to the rope or press [{+activate}]";
    turn.words_far = "Go to the rope to follow player one";
    turn.apart = 1500;

    if ( !( two in_box( ( -924, -1265, 900 ), ( -43, -384, 1124 ) ) ) ) // not on this roof, and there is no way up any more
        turn.start = "wait";

    two thread takes_the_rope( turn );
    level thread two_ropes( turn );
    two maps\_cw3_turn::take( turn );
    level notify( "cw3_your_turn" );
}

// self: player two. Besides the key: he jumps as player one did, or steps off the roof. Ten seconds after player one has let go
// he goes in any case.
takes_the_rope( turn )
{
    level endon( "cw3_over" );
    turn endon( "started" );
    turn endon( "done" );
    wait 0.95; // turn.after
    level notify( "cw3_your_turn" );
    let_go = gettime();

    for ( ;; )
    {
        wait 0.05;

        if ( level.player islinked() )
            let_go = gettime();

        if ( self jumps_at_the_rope() || self beside_the_rope() || gettime() - let_go > 10000 )
            turn.start = "now";
    }
}

// The rope swings with whoever hangs on it. Player two sees his own rope move as player one's did. Player one sees a soldier
// slide down as Price does, so for him another rope moves as Price's. The mission's rope hangs still and is hidden meanwhile.
two_ropes( turn )
{
    turn endon( "done" );
    turn waittill( "started" );
    level thread swap_the_ropes( turn );
}

swap_the_ropes( turn )
{
    one = level.player;
    two = level.player2;
    place = level.const_rappel_spot;
    way = level.scr_anim["player_rope"]["const_rappel_price"];
    rope = maps\_utility::spawn_anim_model( "player_rope", place.origin );
    rope.animname = "cw3_rope"; // the mission must not take it for its own
    rope hide();
    rope animscripted( "cw3_rope", place.origin, place.angles, way );
    level.rappel_rope_player hideonclient( two );
    waittillframeend; // his own rope is there now

    foreach ( thing in turn.things )
        thing.model hideonclient( one );

    wait 0.05;
    rope one_second_later( "cw3_rope", way ); // Price runs for a second before he jumps

    if ( isdefined( turn.body ) )
        turn.body one_second_later( "cw3_body", level.scr_anim["price"]["const_rappel_price"] );

    two playlocalsound( "pybk_rappel_player" );
    seen = 0;

    while ( !isdefined( turn.result ) )
    {
        if ( !seen && !( one islinked() ) ) // until then he hangs on the mission's rope himself
        {
            seen = 1;
            rope showonclient( one );
            level.rappel_rope_player hideonclient( one );
        }

        wait 0.05;
    }

    rope delete();
    level.rappel_rope_player showonclient( one );
    level.rappel_rope_player showonclient( two );
}

// self: a model that plays this animation. It goes on from its first second at normal speed.
one_second_later( note, way )
{
    self setanimtime( way, 1 / getanimlength( way ) );
    self setflaggedanim( note, way, 1, 0, 1 );
}

// Below the building site: a deadly fall, and nobody can get there to revive. So it ends the mission at once, not after minutes.
pits()
{
    level endon( "cw3_over" );
    holes = getentarray( "strconst_fallkill", "targetname" ); // the mission moves them away before the rope, then fallen() looks after them

    for ( ;; )
    {
        wait 0.1;

        foreach ( hole in holes )
        {
            foreach ( player in level.players )
            {
                if ( isalive( player ) && player istouching( hole ) )
                    player kill();
            }
        }
    }
}

// Around the wreck are lines where nobody may go: when the fight there is over, whoever touches one loses Nikolai and with him the mission. Also
// the one who is still on the wrong side of it then and comes to the wreck: he was down in the storm, or had run ahead. So they count only when
// both have been on the right side.
late_to_the_wreck()
{
    level endon( "cw3_over" );
    level endon( "rescue_picking_up_nikolai" );
    lines = getentarray( "rescue_kill_nikolai", "targetname" );

    if ( !lines.size )
        return;

    level waittill( "all_pre_rescue_enemies_dead" );
    waittillframeend; // the mission switches the lines on in this frame

    if ( !is_outside( level.player ) && !is_outside( level.player2 ) )
        return;

    common_scripts\utility::array_thread( lines, common_scripts\utility::trigger_off );
    maps\_cw3::say( "one is still outside, the way to the wreck stays open" );

    while ( is_outside( level.player ) || is_outside( level.player2 ) )
        wait 0.05;

    common_scripts\utility::array_thread( lines, common_scripts\utility::trigger_on );
}

// In the storm, in the alley in the west, or behind one of the lines around the wreck. His body counts, 15 on each side. The wall between the
// alley and the square runs to the north east. The room with the window in the west reaches past its line to -1048, its door is behind the line.
is_outside( player )
{
    at = player.origin;

    if ( at[1] > -5460 || at[1] > -6795 && ( at[0] < -395 || at[0] - 0.75 * at[1] < 4340 ) )
        return 1;

    return at[1] < -7200 && ( at[0] > 370 || at[0] < -1235 || at[1] > -7700 && at[0] < -1040 || at[1] < -8445 );
}

// In front of these lines are others where Price asks where he is going. After the pickup there are new ones. Player one has to stay there;
// player two is brought back at the question. Beside player one, but not onto the next line: then to the middle of the wreck, also when player
// one is in the air just now, or when beside him is in the question again.
not_that_way()
{
    level endon( "cw3_over" );
    two = level.player2;
    before = getentarray( "rescue_player_warn", "targetname" );
    after = getentarray( "carry_warn", "targetname" );
    again = 0;

    while ( !isdefined( level.rescue_init ) ) // from here on the first ones are switched off until they count
        wait 0.05;

    while ( !is_set( "slide_started" ) )
    {
        wait 0.1;

        if ( two islinked() || maps\_cw3::is_down( two ) )
            continue;

        if ( isdefined( level.cw3_carries ) )
            asked = two is_on_one_of( after );
        else // while player one is still on his way nothing is lost yet, and there is nobody to go back to
            asked = !is_outside( level.player ) && ( two is_on_one_of( before ) || two is_in_the_alley( before ) );

        if ( asked )
        {
            if ( again || level.player is_near_a_line() || !( two maps\_cw3::move_beside( level.player ) ) )
                two maps\_cw3::set_down( ( -324, -7878, 416 ) );

            maps\_cw3::say( "went the wrong way, back to the wreck or player one" );
        }

        again = asked;
    }
}

// self: a player
is_on_one_of( zones )
{
    foreach ( zone in zones )
    {
        if ( self istouching( zone ) )
            return 1;
    }

    return 0;
}

// The alley in the west ends at one of the lines, and nobody asks there. asks: the lines where he does, the mission switches all of them on together.
is_in_the_alley( asks )
{
    return asks.size && !isdefined( asks[0].trigger_off ) && self in_box( ( -1254, -6706, -1000 ), ( -395, -6640, 1000 ) );
}

// self: player one. The lines that end the mission, before and after the pickup.
is_near_a_line()
{
    if ( isdefined( level.cw3_carries ) )
        return self is_near( -1256, -8464, -24, -8432 ) || self is_near( -1256, -8464, -1224, -7008 ) || self is_near( -1256, -7040, 344, -7008 );

    return self is_near( 328, -5440, 1528, -5376 ) || self is_near( 390, -8537, 421, -7480 ) || self is_near( -1304, -8512, -24, -8464 ) || self is_near( -1304, -8512, -1256, -7712 ) || self is_near( -1209, -6775, -440, -6720 );
}

// Beside him means up to 96 away, and a body is 15 more.
is_near( x_low, y_low, x_high, y_high )
{
    return self in_box( ( x_low - 111, y_low - 111, -1000 ), ( x_high + 111, y_high + 111, 1000 ) );
}

// With Nikolai on his back player one has to keep up with Price and Soap, or he is shot. Nobody has the time to help the other one up.
// Who lies on the ground when Nikolai is picked up gets up at once, later after a second: longer, and those two are too far ahead.
// self: a player
keeps_running()
{
    level endon( "cw3_over" );
    self endon( "death" );
    pause = 0;

    while ( !is_set( "slide_started" ) )
    {
        if ( maps\_utility::is_player_down( self ) )
        {
            wait pause;
            self gets_up();
            wait 0.2; // the game gives him his gun back, lets the enemies see him, and gives both their usual health
            maps\payback_rescue::health_mods();
            as_tough_as_player_one();

            if ( self == level.player )
                self.ignoreme = 1; // as the mission has him on the way
        }

        if ( self == level.player )
            self carries_him();

        pause = 1;
        wait 0.1;
    }
}

// self: player one. No gun on the way: the game gives him one when he gets up and when he let go of player two whom he was helping up. And nobody
// can hurt him while he takes Nikolai on his back: a second after he got up the game would end that.
carries_him()
{
    self disableweapons();

    if ( self islinked() )
        self enableinvulnerability();
}

// self: a player
gets_up()
{
    if ( !isalive( self ) || !maps\_utility::is_player_down( self ) )
        return;

    self maps\_laststand::player_laststand_revive_self();
    maps\_cw3::say( self.unique_id + " gets up, there is no time to help him" );
}

carry_nikolai()
{
    level endon( "cw3_over" );
    level waittill( "rescue_picking_up_nikolai" );
    level.cw3_carries = 1;
    level thread late_to_the_pickup();

    foreach ( player in level.players )
        player thread keeps_running();

    foreach ( zone in getentarray( "street_run_anim_check_triggers", "script_noteworthy" ) ) // the mission has just switched them on
        zone thread counts_for_player_one();

    wait 0.1;
    as_tough_as_player_one();
}

// Seven zones across the street: whoever is there before Price or Soap makes him leave out a scene and run on. Alone nobody is, or hardly ever:
// with Nikolai player one is slow. Player two is not. When he ran ahead the two were gone 1.5 to 2.5 seconds earlier, and player one was shot for
// being 1000 units behind them (READ, the seconds are a sum from the animations). So only player one counts here.
// self: one of the zones. Its name is the name of the flag.
counts_for_player_one()
{
    level endon( "cw3_over" );
    level notify( self.targetname ); // ends the mission's own watch over this zone, nothing else listens to it

    while ( !is_set( "slide_started" ) )
    {
        if ( level.player istouching( self ) )
        {
            common_scripts\utility::flag_set( self.targetname );
            return;
        }

        wait 0.05;
    }
}

// The lines behind them count from the moment of the pickup. Player two may be running up to the wreck just there, and is with player one only when
// the scene has taken him in. So they count after the scene. A flag that one of them has raised by then would end the mission at the next question.
late_to_the_pickup()
{
    level endon( "cw3_over" );
    names = [ "carry_warn", "carry_kill" ];

    foreach ( name in names )
        common_scripts\utility::array_thread( getentarray( name, "targetname" ), common_scripts\utility::trigger_off );

    wait 0.1; // the mission ties player one in this time

    while ( level.player islinked() )
        wait 0.05;

    wait 0.1; // player two is beside him again

    foreach ( name in names )
    {
        if ( common_scripts\utility::flag_exist( name ) )
            common_scripts\utility::flag_clear( name );
        common_scripts\utility::array_thread( getentarray( name, "targetname" ), common_scripts\utility::trigger_on );
    }
}

// While player one carries Nikolai the mission makes him tougher. Player two has to keep the street free with him.
as_tough_as_player_one()
{
    from = level.player.gs;
    to = level.player2.gs;
    to.invultime_onshield = from.invultime_onshield;
    to.invultime_postshield = from.invultime_postshield;
    to.invultime_preshield = from.invultime_preshield;
    to.longregentime = from.longregentime;
    to.playerhealth_regularregendelay = from.playerhealth_regularregendelay;
    to.regenrate = from.regenrate;
    to.worthydamageratio = from.worthydamageratio;
}

// Whoever touches the edge of the slope begins player one's slide, wherever player one is. So the edge counts only while he is near
// and on his feet: he would slide down lying there, bleeding.
edge_of_the_slope()
{
    level endon( "cw3_over" );
    edge = getent( "start_player_slide", "targetname" );

    if ( !isdefined( edge ) )
        return;

    place = edge.origin;
    counts = 1;

    while ( !is_set( "slide_started" ) )
    {
        near = distance( level.player.origin, place ) < 300 && !maps\_cw3::is_down( level.player );

        if ( near && !counts )
            edge common_scripts\utility::trigger_on();
        else if ( !near && counts )
            edge common_scripts\utility::trigger_off();

        counts = near;
        wait 0.05;
    }
}

// Player two slides down one second after player one. There is no choice when: at the bottom the jeep leaves soon.
slope()
{
    level endon( "cw3_over" );
    when( "slide_started" );
    level.player thread safe_on_the_slope();
    two = level.player2;
    turn = maps\_cw3_turn::prepare( level.slide_ref, "player_slide_arms" );
    turn maps\_cw3_turn::plays( "jeep_slide_escape" );
    turn maps\_cw3_turn::seen_as( "rescue_echo_1", "rescue_echo_1_slide" );
    turn.with = [ "player_slide_legs" ];
    turn.after = 1;
    turn.until = "player_in_jeep"; // from then on he has to sit there with his gun
    level thread legs_and_dust( turn );
    two maps\_cw3_turn::take( turn );

    // From here to the jeep nobody has time to help him up, and who stays behind ends the mission: he can't be hurt any more.
    while ( !is_set( "player_in_jeep" ) )
    {
        two.ignoreme = 1;
        two enableinvulnerability();
        wait 0.2;
    }

    two.ignoreme = 0;
}

// self: player one. The mission lets nobody hurt him on the way down. If he got up less than a second before, the game would end that at once.
safe_on_the_slope()
{
    level endon( "cw3_over" );

    for ( i = 0; i < 20 && !( self islinked() ); i++ ) // the mission ties him after 0.1 seconds
        wait 0.05;

    while ( self islinked() ) // it ends the protection itself when it lets him go
    {
        self enableinvulnerability();
        wait 0.05;
    }
}

// As for player one: his arms are never seen on the way down, his legs after one second, and there is dust while he slides.
legs_and_dust( turn )
{
    turn endon( "done" );
    turn waittill( "started" );
    two = level.player2;
    waittillframeend;
    turn.hands hideonclient( two );

    foreach ( thing in turn.things )
        thing.model hideonclient( two );

    wait 1;

    foreach ( thing in turn.things )
    {
        thing.model showonclient( two );
        thing.model.dust_fx_tag = "j_ankle_le";
    }

    if ( isdefined( turn.body ) )
        turn.body.dust_fx_tag = "j_mainroot";

    turn.hands waittillmatch( "cw3_turn", "slide_fx_on" );
    turn dust( maps\payback_rescue::slide_fx_on );
    turn.hands waittillmatch( "cw3_turn", "slide_fx_off" );
    turn dust( maps\payback_rescue::slide_fx_off );
}

// self: the turn. Player two sees his legs, player one the soldier.
dust( on_or_off )
{
    models = [];

    foreach ( thing in self.things )
        models[models.size] = thing.model;

    if ( isdefined( self.body ) )
        models[models.size] = self.body;

    foreach ( model in models )
    {
        model.dust_fx = level._effect["dust_kickup"];
        [[ on_or_off ]]( model );
    }
}

// After the slide: the mission shoots player one when anybody leaves the way to the jeeps. Now only his own steps count;
// player two is brought back.
ridge()
{
    level endon( "cw3_over" );
    common_scripts\utility::array_thread( getentarray( "ridge_contain", "targetname" ), common_scripts\utility::trigger_off );
    when( "slide_started" );

    while ( !is_set( "player_in_escape_jeep" ) )
    {
        wait 0.1;

        if ( level.player islinked() )
            continue;

        if ( level.player off_the_ridge() )
            common_scripts\utility::flag_set( "ridge_contain" );
        else if ( !( level.player2 islinked() ) && !isdefined( level.player2.cw3_turn ) && level.player2 off_the_ridge() )
            level.player2 maps\_cw3::move_beside( level.player );
    }
}

off_the_ridge()
{
    return self in_box( ( 1896, -11408, -192 ), ( 2296, -10032, 328 ) ) || self in_box( ( 488, -11856, -192 ), ( 1000, -10464, 328 ) ) || self in_box( ( 968, -11856, -192 ), ( 2296, -11376, 328 ) );
}

// On the jeep player one gets his gun back while the scene's hands are still there. Whoever steps in first starts the ride, also when player
// one lies on the ground: nobody could help him there.
last_jeep()
{
    level endon( "cw3_over" );
    when( "player_in_escape_jeep" );

    foreach ( player in level.players )
        player gets_up();

    level thread safe_in_the_jeep();

    when( "player_in_jeep" );
    wait 0.1;

    while ( isdefined( level.player2.cw3_turn ) ) // still on the slope: he comes at once
        wait 0.05;

    if ( isdefined( level.jeep_player_arms ) ) // the mission has hidden them by now, but who comes from his own turn is shown them again
        level.jeep_player_arms hideonclient( level.player2 );

    share( undefined );
}

// The mission lets nobody hurt player one from here to the end, and takes his gun until he sits. The game undoes both when he gets up.
safe_in_the_jeep()
{
    level endon( "cw3_over" );

    for ( ;; )
    {
        wait 0.1; // the mission itself comes first

        if ( !is_set( "player_in_jeep" ) )
            level.player disableweapons();

        foreach ( player in level.players )
            player enableinvulnerability();
    }
}
