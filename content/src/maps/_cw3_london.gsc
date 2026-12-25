// Mind the Gap (london): what this mission needs so that two can play it to the end.
//
// maps\_cw3 has the general part and calls main() below in the first frame, before the mission's _load. Everything here runs
// beside the mission's own scripts; none of them is changed. Both PCs run this in the same step: nothing in here may depend on
// which PC it is. The list of what stands in the way of two players, and what was seen working: docs/missions/LONDON.md.

main()
{
    maps\_cw3::can_begin_at( "docks_assault", "warehouse_exit" );
    maps\_cw3::can_begin_at( "train_start_ride", "player_mount_car_complete" );

    level.player maps\_cw3::body( "body_sas_urban_assault", "head_sas_a" );
    level.player2 maps\_cw3::body( "body_sas_urban_smg", "head_sas_b" );
    level.player2.is_flying_missile = 1; // maps\_cw3 waits with him until the drone's picture is over
    level thread run();
}

run()
{
    level endon( "cw3_over" );
    level waittill( "load_finished" );
    level thread close_the_question();
    level thread quiet_part();
    level thread nobody_left_upstairs();
    level thread unseen_trucks();
    level thread train();

    if ( maps\_utility::is_default_start() )
        drone_picture();

    level.player2.is_flying_missile = undefined;
    level thread shield( ::on_the_truck );
    names = [];
    names["player_rig"] = 1;
    names["player_mount_truck"] = 1;
    names["player_rig_tunnel_crash"] = 1;
    follow_scenes( names, ::on_the_roof );
}

// ---- the docks -----------------------------------------------------------------------------------

// The mission begins with a drone's picture of the docks and falls down onto player one's place. Player two sees the same.
drone_picture()
{
    level endon( "cw3_over" );
    two = level.player2;

    for ( tries = 0; tries < 200 && !isdefined( level.uav ); tries++ )
        wait 0.05;

    if ( !isdefined( level.uav ) || !isdefined( level.intro_controller ) )
    {
        say( "no drone here" );
        return;
    }

    eye = level.uav.view_controller;
    ground = level.intro_controller.ground_origin; // the mission forgets both before the fall ends
    facing = level.intro_controller.ground_angles;
    two playerlinktodelta( eye, "tag_aim", 1, 0, 0, 0, 0, 1 );
    two visionsetthermalforplayer( "uav_flir_Thermal", 0.25 );
    two thermalvisionon();
    say( "looks through the drone" );
    level.uav maps\_utility::ent_flag_wait( "focus_on_player" );
    two lerpfov( 20, 4 );
    common_scripts\utility::flag_wait( "uav_slamzoom" );
    two thermalvisionoff();
    seat = spawn( "script_origin", eye gettagorigin( "tag_aim" ) );
    seat.angles = vectortoangles( ground - seat.origin );
    two unlink();
    two maps\_cw3::set_down( seat.origin );
    two setplayerangles( seat.angles );
    two playersetstreamorigin( ground );
    two maps\_utility::delaythread( 1, maps\_utility::vision_set_fog_changes, "london_docks", 2 );
    wait 0.05;
    two playerlinkto( seat, undefined, 1, 0, 0, 0, 0 );
    seat moveto( ground, 2, 0, 1 );
    two lerpfov( 65, 2.5 );
    wait 1.5;
    seat rotateto( facing, 0.5, 0.25, 0.25 );
    wait 0.5;
    two unlink();
    two playerclearstreamorigin();
    seat delete();
    say( "came down from the drone" );
}

// The mission asks "skip the disturbing scenes?" when player one's profile says so. In co-op the game runs on behind that menu.
close_the_question()
{
    level endon( "cw3_over" );
    wait_until_set( "uav_dialog_done" );
    waittillframeend;
    level.player closepopupmenu();
    wait 0.05;
    level.player closepopupmenu();
}

// No grenades until the shooting starts, and then a few seconds in which the enemies leave both alone.
quiet_part()
{
    level endon( "cw3_over" );
    two = level.player2;
    quiet = [];
    quiet["start_of_level"] = 1;
    quiet["post_intro"] = 1;
    quiet["2nd_alley"] = 1;
    quiet["warehouse_breach"] = 1;
    quiet["warehouse_hallway"] = 1;

    if ( !isdefined( quiet[level.start_point] ) )
        return;

    while ( !is_set( "docks_assault" ) )
    {
        if ( !isdefined( two.cw3_held ) && !maps\_cw3::is_down( two ) )
            two disableoffhandweapons();

        wait 0.25;
    }

    two enableoffhandweapons();
    two.ignoreme = 1;

    for ( time = 0; time < 6 && level.player.ignoreme; time += 0.05 )
        wait 0.05;

    if ( !maps\_cw3::is_down( two ) )
        two.ignoreme = 0;
}

// The only way from the warehouse to the docks is out of the windows and down a roof, and nobody gets back up. Who is shot down behind
// them could not be reached by the other one in the docks. After three seconds he lies beside him, and still has to be helped up.
nobody_left_upstairs()
{
    level endon( "cw3_over" );
    alone = 0;

    while ( !is_set( "docks_truck_door_opened" ) ) // that brings both together
    {
        wait 0.25;
        behind = undefined;

        foreach ( player in level.players )
        {
            other = maps\_utility::get_other_player( player );

            if ( maps\_cw3::is_down( player ) && !maps\_cw3::is_down( other ) && player is_upstairs() && !( other is_upstairs() ) )
                behind = player;
        }

        if ( !isdefined( behind ) || behind islinked() )
        {
            alone = 0;
            continue;
        }

        alone += 0.25;

        if ( alone >= 3 && behind maps\_cw3::move_beside( maps\_utility::get_other_player( behind ) ) )
        {
            alone = 0;
            behind.cw3_jumped = 1; // else maps\_cw3 takes this for a jump of player one and puts player two beside him, in the middle of his fight
            say( behind.unique_id + " was down behind the windows, now he lies beside the other one" );
        }
    }
}

// The alley, the warehouse and its roof. The docks lie at 456 to 464. Their loading bay goes in under the warehouse: somebody can stand there at
// 79001. On that height the ground floor of the warehouse only begins at about 79700.
is_upstairs()
{
    return self.origin[0] > 79300 || self.origin[0] > 78700 && self.origin[2] > 510;
}

// On that roof the game ties a player to an invisible thing and lets him slide, about a second long. maps\_cw3 knows that this is no ride.
// It must not count as one here either: whoever lies shot down would get up for nothing.
on_the_roof( tied, before )
{
    if ( isdefined( level.player.slidemodel ) )
        return "wait";

    return "";
}

// ---- the train -----------------------------------------------------------------------------------

// Two invisible trucks drive ahead of the real ones and begin while those still wait for the players. The game kills who lies shot down
// where a vehicle moves, so also somebody beside the waiting truck.
unseen_trucks()
{
    level endon( "cw3_over" );

    while ( !isdefined( level.player_truck_ghost ) || !isdefined( level.friend_truck_ghost ) )
        wait 0.05;

    level.player_truck_ghost.dont_crush_player = 1;
    level.friend_truck_ghost.dont_crush_player = 1;
}

// Both stand in the back of the truck beside the train. What the mission does for player one there: new ammunition, enemies who
// aim worse for a while, and a view that turns with the truck.
train()
{
    level endon( "cw3_over" );
    two = level.player2;
    wait_until_set( "player_mounts_car" );
    say( "on the truck: nobody can be hurt" );
    level thread new_ammunition();
    level thread same_ground();

    while ( !is_set( "train_crashing" ) )
    {
        if ( !maps\_cw3::is_down( two ) && isdefined( level.player.attackeraccuracy ) )
            two.attackeraccuracy = level.player.attackeraccuracy;

        wait 0.05;
    }

    two.ignoreme = 1;
}

// From the moment somebody climbs onto it to the end of the mission. maps\_laststand kills who lies shot down where a vehicle drives, as if
// it had run him over, and that would end the mission for both. The two stand on one spot, so nobody could be helped up either.
on_the_truck()
{
    return is_set( "player_mounts_car" );
}

new_ammunition()
{
    level endon( "cw3_over" );

    while ( !is_set( "train_crash_explode" ) )
    {
        wait 1;

        if ( maps\_cw3::is_down( level.player2 ) )
            continue;

        foreach ( weapon in level.player2 getweaponslistprimaries() )
        {
            if ( level.player2 getfractionmaxammo( weapon ) < 0.25 )
                level.player2 givemaxammo( weapon );
        }
    }
}

same_ground()
{
    level endon( "cw3_over" );

    while ( !isdefined( level.groundent ) || !isdefined( level.player2.cw3_ride ) )
        wait 0.05;

    level.player2 playersetgroundreferenceent( level.groundent );
    say( "turns with the truck" );

    if ( is_set( "riding_train_already" ) ) // a start point on the way has its own colours
        return;

    // Who was pulled onto it from the station has not come past the place that gives him these. Not before both are here: on the way from the
    // station lies a zone with the colours of the docks, and it gives them again as long as somebody is in it.
    foreach ( player in level.players )
        player maps\_utility::vision_set_fog_changes( "westminster_tunnel", 5 );
}

// ---- scenes and rides (the same text in _cw3_warlord, _cw3_london and _cw3_hamburg) --------------

// maps\_cw3 takes player two along when player one is tied to something: into a scene (player one's camera, nothing to do) when
// level.player_arms is the pair of arms that holds player one, else on a ride (player one's seat, free view, his own gun).
// These missions keep the arms in variables of their own, so they are looked for here, by the names they are made with.
// special: a function of the mission that may decide otherwise. It gets whether player one is tied and the last mode, and
// returns "free" (player two stays on his feet), "wait" (nobody moves him for now) or "" (as usual).
follow_scenes( names, special )
{
    level endon( "cw3_over" );
    lead = level.player;
    two = level.player2;
    level.cw3_arms_names = names;
    level.cw3_next_look = 0;
    mode = "none";
    arms = undefined;
    since = 0;
    helped = 0;
    wrong = 0;

    for ( ;; )
    {
        wait 0.05;
        before = mode;
        mode = "";

        if ( isdefined( special ) )
            mode = [[ special ]]( lead islinked(), before );

        if ( mode == "" )
            mode = what_holds( lead );

        if ( mode != before )
        {
            since = gettime();
            helped = 0;
            wrong = 0;
            arms = undefined;
        }

        if ( mode == "free" )
            level.player_arms = undefined;

        if ( mode == "free" && isdefined( two.cw3_ride ) )
        {
            two maps\_cw3::leave_ride();
            two maps\_cw3::release();
        }

        // maps\_cw3 leaves player two alone as long as this is defined
        if ( mode == "free" || mode == "wait" )
        {
            two.is_flying_missile = 1;
            continue;
        }

        two.is_flying_missile = undefined;

        if ( mode == "none" )
            continue;

        // nobody is left behind lying on the ground; not for the short moments in which the mission only turns the camera
        if ( !helped && gettime() - since >= 500 )
        {
            helped = 1;
            help_up();
        }

        if ( !isdefined( two.cw3_ride ) || maps\_cw3::is_down( lead ) || maps\_cw3::is_down( two ) )
            continue;

        if ( mode == "scene" && !isdefined( arms ) )
            arms = level.player_arms;

        if ( two.cw3_ride != mode || !two islinked() || mode == "scene" && arms != level.player_arms )
            wrong += 0.05;
        else
            wrong = 0;

        if ( wrong > 0.2 )
        {
            wrong = 0;
            arms = undefined;
            two maps\_cw3::join_ride( lead );
        }

        if ( two.cw3_ride == "scene" )
        {
            two enableinvulnerability();

            if ( two getstance() != lead getstance() )
                two setstance( lead getstance() ); // else he looks from another height
        }
    }
}

what_holds( player )
{
    if ( !player islinked() )
    {
        level.player_arms = undefined;
        return "none";
    }

    if ( isdefined( level.player_arms ) && holds( level.player_arms, player ) )
        return "scene";

    level.player_arms = undefined;

    if ( gettime() < level.cw3_next_look )
        return "ride";

    level.cw3_next_look = gettime() + 200;

    foreach ( thing in getentarray( "script_model", "classname" ) )
    {
        if ( !isdefined( thing.animname ) || !isdefined( level.cw3_arms_names[thing.animname] ) || !holds( thing, player ) )
            continue;

        level.player_arms = thing;
        return "scene";
    }

    return "ride";
}

holds( arms, player )
{
    return distance( arms gettagorigin( "tag_player" ), player.origin ) < 40;
}

help_up()
{
    foreach ( player in level.players )
    {
        if ( isalive( player ) && maps\_utility::is_player_down( player ) )
        {
            say( player.unique_id + " is helped up, the mission moves on" );
            player maps\_laststand::player_laststand_revive_self();
        }
    }
}

// Revive knows nothing about scenes and mounted guns: a player who goes down in one stays stuck in it. So nobody can be hurt in
// a scene, and where the mission's own function says so. special: called on a player, returns 1 or 0. It is asked again and
// again, because the missions make player one mortal again at times.
shield( special )
{
    level endon( "cw3_over" );

    for ( ;; )
    {
        wait 0.1;

        foreach ( player in level.players )
            player unhurt( isdefined( level.player_arms ) || player [[ special ]]() );
    }
}

unhurt( on )
{
    if ( on )
    {
        self enableinvulnerability();
        self.cw3_unhurt = 1;
    }
    else if ( isdefined( self.cw3_unhurt ) )
    {
        self.cw3_unhurt = undefined;

        if ( !isdefined( self.cw3_held ) && !maps\_cw3::is_down( self ) && !maps\_cw3::unkillable() )
            self disableinvulnerability();

        // Some scenes take this from player one when they end. Without it he would die at once instead of going down.
        if ( is_set( "laststand_on" ) )
            self enabledeathshield( 1 );
    }
}

// The missions make some of their flags late, and asking for one that does not exist is a script error.
is_set( name )
{
    return common_scripts\utility::flag_exist( name ) && common_scripts\utility::flag( name );
}

wait_until_set( name )
{
    while ( !is_set( name ) )
        wait 0.05;
}

say( text )
{
    maps\_cw3::say( text );
}
