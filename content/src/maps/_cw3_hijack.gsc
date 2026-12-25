// Turbulence (hijack) for two players. What is in the way and why: docs/missions/HIJACK.md.
// maps\_cw3 calls main() in the first frame of the level. Both PCs run this: never ask who sits at this keyboard.

main()
{
    maps\_cw3::can_begin_at( "pre_zero_g", "move_pres" );
    maps\_cw3::can_begin_at( "lower_level_combat", "zero_g_done" );
    maps\_cw3::can_begin_at( "crash", "find_daughter_moment_finished" );
    maps\_cw3::can_begin_at( "post_tarmac", "start_tarmacend_combat" );
    maps\_cw3::can_begin_at( "end_scene", "player_approaching_end_guys" );

    // two of the president's guards, as the others on the plane
    level.player maps\_cw3::body( "body_fso_vest_a", "head_fso_a" );
    level.player2 maps\_cw3::body( "body_fso_vest_c", "head_fso_c" );
    remove_backtrack_zones();
    level thread after_load();
}

after_load()
{
    level waittill( "load_finished" );
    level thread keep_revive();
    level thread up_for_scenes();
    level thread copy_fades( "black" );
    level thread find_scene_hands( "player_rig" );
    level thread same_tilt();
    level thread lurches();
    level thread opening();
    level thread conference_room();
    level thread first_enemies();
    level thread zero_gravity();
    level thread crash_room();
    level thread crash();
    level thread wreck();
    level thread engine_explosion();
    level thread ahead_on_the_airfield();
    level thread grenades();
    level thread ending();
}

// Two zones behind the players fail the mission, but only once the first one is past them. The second one may still have to
// come through. They get another flag; the zones at the edge of the airfield stay as they are.
remove_backtrack_zones()
{
    foreach ( zone in getentarray( "trigger_multiple_flag_set", "classname" ) )
    {
        behind = isdefined( zone.script_noteworthy ) && zone.script_noteworthy == "tarmac_backtrack_trigger";
        behind = behind || isdefined( zone.targetname ) && zone.targetname == "end_scene_fail_trigger";

        if ( behind )
            zone.script_flag = "cw3_backtrack";
    }
}

starts_at( name )
{
    return level.start_point == name;
}

// ---- the plane ----------------------------------------------------------------------------------

// The mission leans player one's view with the plane. For player two the floor would stay level while everybody else leans.
same_tilt()
{
    level endon( "cw3_over" );
    partner = level.player2;
    seen = undefined;

    while ( !isdefined( level.ground_ref_ent ) ) // the last one: the unsteady walk out of the wreck
    {
        view = level.org_view_roll;

        if ( isdefined( level.groundent ) )
            view = level.groundent;
        else if ( isdefined( level.zerog_player_rig ) && !isdefined( level.cw3_on_floor ) )
            view = level.zerog_player_rig;

        if ( isdefined( view ) && ( !isdefined( seen ) || seen != view ) )
        {
            seen = view;
            partner playersetgroundreferenceent( view );
        }

        wait 0.05;
    }

    partner playersetgroundreferenceent( level.ground_ref_ent );
    level waittill( "stop_drunk_walk" );
    wait 0.7; // a moment later the mission deletes it
    partner playersetgroundreferenceent( undefined );
}

// Unarmed and slow, as player one, until the shooting starts.
opening()
{
    level endon( "cw3_over" );
    partner = level.player2;

    if ( starts_at( "pre_zero_g" ) || starts_at( "lower_level_combat" ) )
        partner setmovespeedscale( 0.85 );

    if ( !starts_at( "default" ) && !starts_at( "airplane" ) && !starts_at( "debate" ) )
        return;

    partner setmovespeedscale( 0.35 );
    partner allowsprint( 0 );
    partner thread guns_away();
    when( "debate_starting" );
    level.commander waittillmatch( "single anim", "sub_cliff_ru1_hostact" );
    partner guns_back();

    while ( !isdefined( level.player.movespeedscale ) ) // after the door is blown open
        wait 0.05;

    partner maps\_utility::blend_movespeedscale( 0.85, 5 );
}

// self: player two. Other parts of _cw3 give him his gun back after a scene, so say it again and again.
guns_away()
{
    level endon( "cw3_over" );
    self endon( "cw3_guns_back" );

    for ( ;; )
    {
        self disableweapons();
        wait 0.05;
    }
}

guns_back()
{
    self notify( "cw3_guns_back" );

    if ( !isdefined( self.cw3_held ) && !( self islinked() && isdefined( level.player_arms ) ) )
        self enableweapons();
}

// The first one inside closes the door of the conference room.
conference_room()
{
    level endon( "cw3_over" );
    when( "in_guard_position" );
    ahead = undefined;
    behind = undefined;

    foreach ( player in level.players )
    {
        if ( player istouching( level.debate_trigger ) || player istouching( level.debate_trigger_b ) )
            ahead = player;
        else
            behind = player;
    }

    if ( isdefined( ahead ) && isdefined( behind ) )
        bring( behind, ahead, -28810, 1 );
}

// Who stands clear of the door is past door (the x of a place), on the side of the larger numbers (side 1) or of the smaller ones (-1).
bring( behind, ahead, door, side )
{
    level endon( "cw3_over" );
    maps\_cw3::say( behind.unique_id + " was " + int( distance( behind.origin, ahead.origin ) ) + " units behind a closing door" );

    while ( !( behind islinked() ) && !( ahead islinked() ) )
    {
        if ( behind maps\_cw3::move_beside( ahead ) )
        {
            if ( ( behind.origin[0] - door ) * side < 0 ) // beside him was the doorway
            {
                spot = ahead.origin; // both in one spot, see never_wedged in _cw3

                if ( ( spot[0] - door ) * side < 0 ) // the zone begins in the doorway: he is still in it himself. One step further in
                    spot = ( door, spot[1], spot[2] );

                behind maps\_cw3::set_down( spot );
            }

            return;
        }

        wait 0.05;
    }
}

// The two enemies in front of the stairs can't be hurt until player one has hit one of them. Player two's bullets count as well.
first_enemies()
{
    level endon( "cw3_over" );
    when( "cansee_zerog_room" );

    while ( !isdefined( level.pre_zerog_guys ) )
        wait 0.05;

    foreach ( enemy in level.pre_zerog_guys )
    {
        if ( isalive( enemy ) )
            enemy thread hit_by_player_two();
    }
}

hit_by_player_two()
{
    level endon( "cw3_over" );
    level endon( "stop_me" );
    self endon( "death" );

    for ( ;; )
    {
        self waittill( "damage", amount, who );

        if ( isdefined( who ) && who == level.player2 )
            break;
    }

    common_scripts\utility::flag_set( "stop_me" ); // the mission takes their shields off
}

// When the plane lurches the mission throws player one across the floor. Player two falls the same way from where he stands.
lurches()
{
    level endon( "cw3_over" );
    lead = level.player;
    partner = level.player2;

    for ( ;; )
    {
        wait 0.05;

        if ( !isdefined( lead.slidemodel ) || isdefined( partner.cw3_ride ) || maps\_cw3::is_flying( partner ) )
            continue;

        take_over( partner ); // or _cw3 ties him to player one when it takes longer
        falls = !( partner islinked() ) && !maps\_cw3::is_down( partner );

        if ( falls )
        {
            partner setvelocity( lead.slidemodel.slidevelocity );
            partner maps\hijack_code::hjk_beginsliding();
        }

        while ( isdefined( lead.slidemodel ) )
            wait 0.05;

        if ( falls )
            partner maps\hijack_code::hjk_endsliding();

        give_back( partner );
    }
}

// Everything floats. The mission flies player one along a fixed path through the cabin; player two flies the same path a little away
// from him and both can look around and shoot. (At the very same place each shot the other one in the back: OBSERVED by two people.)
zero_gravity()
{
    level endon( "cw3_over" );

    if ( !starts_at( "default" ) && !starts_at( "airplane" ) && !starts_at( "debate" ) && !starts_at( "pre_zero_g" ) )
        return; // it is over. Who walks back up the stairs touches its zone, and player two would wait for it for ever

    when( "zero_g_trig" );
    partner = level.player2;
    get_up();
    save_from_bullets( level.player );
    save_from_bullets( partner );
    take_over( partner );
    partner maps\_cw3::hold();

    while ( !isdefined( level.zerog_player_rig ) )
        wait 0.05;

    path = level.zerog_player_rig;
    seat = spawn( "script_model", path.origin );
    seat setmodel( "tag_origin" );
    seat thread fly_apart( path );
    level thread shoot_through_each_other( "cw3_flight_over" );
    partner playerlinktoblend( seat, "tag_origin", 0.5, 0, 0 );
    maps\_cw3::say( "floats" );
    path waittillmatch( "single anim", "people_fly_up" );
    wait 2.5;
    partner playerlinktodelta( seat, "tag_origin", 1, 180, 180, 60, 60 );
    partner maps\_cw3::release();
    path waittillmatch( "single anim", "player_hit_floor" );
    level.cw3_on_floor = 1;
    partner maps\_cw3::hold();
    path waittillmatch( "single anim", "end" );
    partner unlink();
    seat delete();
    level.player.saved_by_armor = undefined;
    partner.saved_by_armor = undefined;
    wait 0.1; // the mission frees player one now
    partner stand_beside_player_one();
    level notify( "cw3_flight_over" );
    partner allowsprint( 1 );
    give_back( partner );
    maps\_cw3::say( "on the floor again" );
}

// self: what player two is tied to. It flies with player one's path, up to 45 units before or behind him along the cabin, on the side with more room.
// A fixed distance would push player two into seats and walls: the cabin is narrow and turns around them.
fly_apart( path )
{
    away = undefined;
    side = -1;

    while ( isdefined( self ) && isdefined( path ) ) // at the end the mission deletes the path, and zero_gravity() this
    {
        from = path gettagorigin( "tag_origin" );
        here = room_beside( from, side );
        there = room_beside( from, side * -1 );

        if ( there > here + 15 ) // only for a good reason: on the way to the other side he flies through player one
        {
            side *= -1;
            here = there;
        }

        if ( !isdefined( away ) )
            away = here * side;

        step = here * side - away;

        if ( step > 3 )
            step = 3;
        else if ( step < -3 )
            step = -3;

        away += step;
        self.origin = from + ( away, 0, 0 );
        self.angles = path gettagangles( "tag_origin" );
        wait 0.05;
    }
}

// How far he can be from there on that side (1 or -1; the cabin lies along x), up to 45, with 15 left to the next seat or wall. Feet, belly and eyes.
room_beside( from, side )
{
    room = 60;

    for ( height = 10; height <= 60; height += 25 )
    {
        start = from + ( 0, 0, height );
        found = distance( start, bullettrace( start, start + ( 60 * side, 0, 0 ), 0, undefined )["position"] );

        if ( found < room )
            room = found;
    }

    if ( room < 15 )
        return 0;

    return room - 15;
}

// Bullets fly through both players until that is over, and so they can't hit each other. In every step: something else may have made them solid again.
shoot_through_each_other( over )
{
    level endon( "cw3_over" );
    level thread solid_after( over );
    level endon( over );

    for ( ;; )
    {
        foreach ( player in level.players )
        {
            was = player setcontents( 0 );

            if ( was != 0 )
                player.cw3_flew_solid = was;
        }

        wait 0.05;
    }
}

solid_after( over )
{
    level waittill( over );

    foreach ( player in level.players )
    {
        if ( isdefined( player.cw3_flew_solid ) )
            player setcontents( player.cw3_flew_solid );

        player.cw3_flew_solid = undefined;
    }
}

// ---- the crash ----------------------------------------------------------------------------------

// The door closes behind the first one who comes into the last room.
crash_room()
{
    level endon( "cw3_over" );
    when( "player_is_in_crash_room" );
    ahead = level.player;
    behind = level.player2;

    if ( behind.origin[0] < ahead.origin[0] )
    {
        ahead = level.player2;
        behind = level.player;
    }

    if ( behind.origin[0] > -29022 )
        bring( behind, ahead, -28975, -1 );
}

// The plane breaks up. The mission ties player one to the falling cabin and lets him move a little; player two is with him at the
// same place, looks around and shoots. After ten black seconds a guard helps player one up on the airfield, and player two walks about.
crash()
{
    level endon( "cw3_over" );
    lead = level.player;
    partner = level.player2;

    while ( !is_set( "start_plane_crash_aisle_1" ) && !is_set( "start_plane_crash_aisle_2" ) )
        wait 0.05;

    get_up();
    save_from_bullets( lead );
    save_from_bullets( partner );
    take_over( partner );

    while ( !isdefined( level.groundent ) || !( lead islinked() ) )
        wait 0.05;

    partner maps\_cw3::set_down( lead.origin );
    partner setplayerangles( lead getplayerangles() );
    partner playerlinktodelta( level.groundent, "tag_origin", 0, 180, 180, 70, 70, 1 );
    level thread shoot_through_each_other( "stop_managing_crash_player" ); // they are at the same place
    maps\_cw3::say( "in the falling cabin" );
    when( "crash_throw_player" );
    partner maps\_cw3::hold();
    when( "stop_managing_crash_player" );
    spot = ( 9240, 3950, 130 ); // in the wreck, 150 units from player one and off the way of the guard: from the level file

    while ( distance( lead.origin, spot ) > 500 ) // the mission takes him there when the black ends
        wait 0.05;

    zones = zones_on_the_way_out();

    foreach ( zone in zones )
        zone common_scripts\utility::trigger_off();

    partner.cw3_turn = 1; // when it is over he stays where he is, see together in _cw3
    partner unlink();
    partner maps\_cw3::release();
    partner maps\_cw3::set_down( spot );
    partner setplayerangles( ( 0, -105, 0 ) ); // to player one
    partner runs_around( 250, "player_on_feet_post_crash" );

    foreach ( zone in zones )
        zone common_scripts\utility::trigger_on();

    partner.cw3_turn = undefined;
    give_back( partner ); // without a gun, see wreck()
    lead.saved_by_armor = undefined;
    partner.saved_by_armor = undefined;
}

// They count for either player, and the first one is only 50 units from player one, who still lies there. The mission itself switches off the zone
// of the engine and the ones that fail it until he is on his feet (setup_tarmac_triggers).
zones_on_the_way_out()
{
    names = [ "player_exit_plane_1", "player_exit_plane_2", "player_exit_plane_3", "player_exit_plane_4", "start_commander_ramp_anim", "distant_explosion", "move_commander_to_flare_node" ];
    kinds = [ "trigger_multiple_flag_set", "trigger_multiple_flag_lookat" ];
    found = [];

    foreach ( kind in kinds )
    {
        foreach ( zone in getentarray( kind, "classname" ) )
        {
            foreach ( name in names )
            {
                if ( isdefined( zone.script_flag ) && zone.script_flag == name )
                    found[found.size] = zone;
            }
        }
    }

    return found;
}

// Hurt and unarmed out of the wreck, as slowly as player one. The commander would walk away from them otherwise. As long as player one lies there
// player two is a little faster.
wreck()
{
    level endon( "cw3_over" );
    when( "stop_managing_crash_player" );
    partner = level.player2;
    partner thread guns_away();
    partner thread speed_in_fight();
    level endon( "commander_react_to_combat" );

    if ( !starts_at( "tarmac" ) && !starts_at( "tarmac_2" ) )
        wait 3.5;

    partner setmovespeedscale( 0.4 );
    when( "player_on_feet_post_crash" );
    partner setmovespeedscale( 0.2 );
    when( "player_exit_plane_1" );

    if ( !starts_at( "tarmac_2" ) )
        wait 3;

    partner setmovespeedscale( 0.24 );
    when( "player_exit_plane_3" );
    partner setmovespeedscale( 0.35 );
    partner thread guns_back_later();
    when( "player_exit_plane_4" );

    for ( ;; )
    {
        wait 0.05;

        if ( isdefined( level.tarmac_player_move_speed ) )
            partner setmovespeedscale( level.tarmac_player_move_speed );
    }
}

guns_back_later()
{
    level endon( "cw3_over" );
    wait 11;
    self guns_back();
}

speed_in_fight()
{
    level endon( "cw3_over" );
    level waittill( "commander_react_to_combat" );
    self setmovespeedscale( 1 );
}

// ---- the airfield -------------------------------------------------------------------------------

// The engine that blows up throws and stuns player one, wherever he is. Player two is thrown with him already (lurches), here he is stunned too.
// The mission has a second one for the tail (tail_final_explosion), but nothing ever starts it: only its flag tail_explosion comes.
engine_explosion()
{
    level endon( "cw3_over" );
    when( "stop_managing_crash_player" ); // without it the mission has no explosion: started in the fight, somebody walks back
    when( "start_engine_explosion" );
    wait 1.1; // as the mission does

    if ( !maps\_cw3::is_down( level.player2 ) )
        level.player2 shellshock( "hijack_engine_explosion", 1 );
}

// _cw3 fetches player two when he is more than 3000 units away for 8 seconds. In the fight he can be that far ahead while player one is
// still at the wreck: then he stays. The way to the end goes north and east. If he is the one behind he is fetched as everywhere.
ahead_on_the_airfield()
{
    level endon( "cw3_over" );
    when( "entered_post_tarmac_area" );
    lead = level.player;
    partner = level.player2;

    for ( ;; )
    {
        wait 0.05;
        way = partner.origin - lead.origin;

        if ( maps\_cw3::holds_the_jump_key( lead ) || maps\_cw3::holds_the_jump_key( partner ) )
            ahead = 0; // the marks below would forbid him to jump to the other one
        else
            ahead = length( way ) > 2800 && way[0] + way[1] > 0 && !( lead islinked() );

        if ( ahead )
        {
            partner.cw3_own_way = 1;
            partner.cw3_turn = 1; // when this ends he is not put beside player one, see together in _cw3
        }
        else
        {
            partner.cw3_own_way = undefined;
            partner.cw3_turn = undefined;
        }
    }
}

// Player one can pick up grenades from here on. So can player two.
grenades()
{
    level endon( "cw3_over" );
    when( "start_tarmacend_combat" );
    partner = level.player2;
    partner setoffhandprimaryclass( "frag" );
    partner setoffhandsecondaryclass( "flash" );
    grenades = [ "fraggrenade", "flash_grenade" ];

    foreach ( grenade in grenades )
    {
        partner giveweapon( grenade );
        partner setweaponammoclip( grenade, 0 );
        partner setweaponammostock( grenade, 0 );
    }
}

// The door of the helicopter is one long scene of player one, 40 seconds; the mission fades it out slowly, and the next one begins. Player two walks about.
ending()
{
    level endon( "cw3_over" );
    when( "player_entered_end_area" );
    level.cw3_slow_fades = 1;
    level waittill( "door_used" );
    take_over( level.player2 ); // at once, or _cw3 ties him to player one's hands
    level.player2 runs_around( 700 );
}

// ---- scenes that are player one's alone -------------------------------------------------------------

// As in _cw3_prague_escape: player two walks about, looks at the scene from where he likes, and player one sees him. self: player two, after take_over().
// leash: how far from player one. over: the flag that ends it; without one it never ends. His guns stay down, also afterwards: a shot at the
// president fails the mission.
runs_around( leash, over )
{
    level endon( "cw3_over" );
    one = level.player;
    place = undefined;
    time = 0;
    away = 0;
    maps\_cw3::say( "walks about in the scene" );
    self maps\_cw3::words( "You can walk around. Your partner sees you." );

    while ( !isdefined( over ) || !is_set( over ) )
    {
        self disableweapons(); // if he lies on the ground, up_for_scenes() helps him up
        self disableoffhandweapons();
        self enableinvulnerability();
        self does_not_see( level.player_arms ); // made for player one's eyes. The mission shows them to all a moment after the beginning
        wait 0.1;
        time += 0.1;

        if ( time > 5 && time < 5.15 )
            self maps\_cw3::no_words();

        far = distance( self.origin, one.origin );

        if ( !isdefined( place ) )
        {
            if ( time < 0.5 )
                continue; // the scene pulls player one to its place, wherever he was

            if ( far > leash * 0.8 )
                self stand_beside( one );

            place = self.origin;
            continue;
        }

        if ( far > leash )
            away += 0.1;
        else
            away = 0;

        if ( away >= 3 || far > leash * 1.5 ) // out there are zones of the mission
        {
            away = 0;
            self maps\_cw3::set_down( place );
        }
    }

    self maps\_cw3::no_words();
    self enableoffhandweapons();
    self disableinvulnerability();
    maps\_cw3::say( "the scene is over" );
}

does_not_see( hands )
{
    if ( !isdefined( hands ) )
        return;

    hands hideonclient( self );
    hands.cw3_unseen = 1;
}

// self goes behind or beside the other one, who is tied to his scene. maps\_cw3::move_beside wants him on his own feet.
stand_beside( other )
{
    angles = other getplayerangles();
    facing = ( 0, angles[1], 0 );
    back = anglestoforward( facing ) * -1;
    right = anglestoright( facing );
    offsets = [];
    offsets[0] = back * 80;
    offsets[1] = back * 56 + right * 48;
    offsets[2] = back * 56 + right * -48;
    offsets[3] = right * 64;
    offsets[4] = right * -64;
    offsets[5] = back * 48;
    best = other.origin; // no room: share his spot, maps\_cw3::never_wedged lets them walk apart

    foreach ( offset in offsets )
    {
        spot = other.origin + offset;

        if ( !bullettracepassed( other.origin + ( 0, 0, 48 ), spot + ( 0, 0, 48 ), 0, other ) )
            continue;

        floor = playerphysicstrace( spot + ( 0, 0, 40 ), spot - ( 0, 0, 60 ) );

        if ( abs( floor[2] - other.origin[2] ) > 36 || maps\_cw3::is_boxed_in( floor ) || maps\_cw3::is_at_edge( floor ) )
            continue;

        best = floor;
        break;
    }

    self maps\_cw3::set_down( best );
    self setplayerangles( facing );
}

// ---- the same in _cw3_intro, _cw3_ny_harbor and _cw3_hijack --------------------------------------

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

// Revive needs each player's death shield. The mission switches player one's off after its own protected moments; from then
// on he would die at once instead of going down. A player with cw3_dies is meant to die at once, as when playing alone.
keep_revive()
{
    level endon( "cw3_over" );

    for ( ;; )
    {
        wait 0.2;

        foreach ( player in level.players )
        {
            if ( isalive( player ) && !isdefined( player.cw3_dies ) && player maps\_utility::ent_flag_exist( "laststand_proc_running" ) && player maps\_utility::ent_flag( "laststand_proc_running" ) )
                player enabledeathshield( 1 );
        }
    }
}

// A scene takes both along. Who lies on the ground when it starts gets up: nobody could revive him in there.
up_for_scenes()
{
    level endon( "cw3_over" );

    for ( ;; )
    {
        wait 0.05;

        if ( level.player islinked() && !isdefined( level.player.slidemodel ) )
            get_up();
    }
}

get_up()
{
    foreach ( player in level.players )
    {
        if ( !isalive( player ) || !maps\_utility::is_player_down( player ) )
            continue;

        player maps\_laststand::player_laststand_revive_self();
        maps\_cw3::say( player.unique_id + " gets up for a scene" );

        if ( player == level.player )
            player thread hands_empty_again();
    }
}

// Getting up puts the gun back in his hands; in a scene they belong to the scene.
hands_empty_again()
{
    self endon( "death" );
    wait 0.1;

    if ( self islinked() && isdefined( level.player_arms ) )
        self disableweapons();
}

// For a part that this file runs by itself. _cw3 leaves both players where they are as long as one of them has this mark.
take_over( player )
{
    player.is_controlling_uav = 1;
    partner = level.player2;

    if ( isdefined( partner.cw3_ride ) )
        partner maps\_cw3::leave_ride();
}

give_back( player )
{
    player.is_controlling_uav = undefined;
}

// Bullets can't bring him down: where nobody could come to revive him.
save_from_bullets( player )
{
    player.saved_by_armor = 1;
}

// self: player two, not tied to anything any more, still held
stand_beside_player_one()
{
    level endon( "cw3_over" );

    while ( !self maps\_cw3::move_beside( level.player ) )
        wait 0.05;

    self maps\_cw3::release();
}

// The mission's fades cover only player one's screen.
copy_fades( color )
{
    level endon( "cw3_over" );
    mine = maps\_hud_util::create_client_overlay( color, 0, level.player2 );
    mine.sort = -1;
    mine.foreground = 0;
    seen = 0;

    for ( ;; )
    {
        wait 0.05;
        his = level.black_overlay;

        if ( color == "white" )
            his = level.white_overlay;

        if ( !isdefined( his ) || maps\_cw3::is_flying( level.player ) || his.alpha == seen )
            continue;

        time = 0.1;

        if ( his.alpha < seen || isdefined( level.cw3_slow_fades ) )
            time = 2;

        seen = his.alpha;
        mine fadeovertime( time );
        mine.alpha = seen;
    }
}

// _cw3 lets player two share a scene when it finds the scene's hands in level.player_arms. Often only the scene itself knows
// them, so look for them as long as player one is tied to something.
find_scene_hands( name )
{
    level endon( "cw3_over" );

    for ( ;; )
    {
        wait 0.05;

        if ( !( level.player islinked() ) )
            level.player_arms = undefined;
        else if ( !isdefined( level.player_arms ) )
            level.player_arms = hands_near_player_one( name );
    }
}

hands_near_player_one( name )
{
    foreach ( model in getentarray( "script_model", "classname" ) )
    {
        if ( isdefined( model.animname ) && model.animname == name && distance( model gettagorigin( "tag_player" ), level.player.origin ) < 48 )
            return model;
    }

    return undefined;
}
