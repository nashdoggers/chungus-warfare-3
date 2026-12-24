// Persona non Grata (intro) for two players. What is in the way and why: docs/missions/INTRO.md.
// maps\_cw3 calls main() in the first frame of the level. Both PCs run this: never ask who sits at this keyboard.

main()
{
    // the game's own pairs of body and head for this mission: Yuri as the others see him, and one of the loyalists
    level.player maps\_cw3::body( "body_sp_russian_loyalist_d", "head_sp_loyalist_tom_hat_body_d" );
    level.player2 maps\_cw3::body( "body_pmc_africa_assault_a", "head_pmc_africa_c" );

    // the pistol of a player who is down: the usual one is not loaded in this mission, player one carries this one
    level.coop_incap_weapon = "deserteagle";
    nobody_ran_back();
    level thread after_load();
}

after_load()
{
    level waittill( "load_finished" );
    level thread keep_revive();
    level thread up_for_scenes();
    level thread copy_fades( "black" ); // the opening, before Yuri can see
    level thread copy_fades( "white" ); // the end, out of the river
    level thread find_scene_hands( "player_rig" );
    level thread last_street();
    level thread robot();
    level thread slide();
}

// The helicopter over the last street kills player one if he is not in that street a second after it came, and also as soon as
// anybody walks through the way in behind it. That is meant for a player who runs back. With two it is mostly the other one, who
// is still on his way. So the way in gets another flag, and the helicopter waits with its fire until player one is there.
nobody_ran_back()
{
    foreach ( name in [ "regroup_ending_player_kill", "regroup_mi28_5_inposition" ] )
    {
        if ( !common_scripts\utility::flag_exist( name ) )
            common_scripts\utility::flag_init( name ); // the mission goes on asking for them
    }

    foreach ( zone in getentarray( "trigger_multiple_flag_set", "classname" ) )
    {
        if ( isdefined( zone.script_flag ) && zone.script_flag == "regroup_ending_player_kill" )
            zone.script_flag = "cw3_ran_back";
    }
}

last_street()
{
    level endon( "cw3_over" );

    if ( !isdefined( level.struct_class_names ) )
        return; // the level has no marks

    stop = common_scripts\utility::getstruct( "pf12_auto5060", "targetname" ); // here the helicopter stops

    if ( !isdefined( stop ) || !isdefined( stop.script_flag_set ) )
        return;

    common_scripts\utility::flag_init( "cw3_helicopter_there" );
    stop.script_flag_set = "cw3_helicopter_there";
    common_scripts\utility::flag_wait( "cw3_helicopter_there" );

    while ( !( level.player is_in_the_last_street() ) )
        wait 0.05;

    common_scripts\utility::flag_set( "regroup_mi28_5_inposition" );
}

// The mission asks for two zones, the street and the way in. Who is in the street can't be out of both a second later.
is_in_the_last_street()
{
    foreach ( zone in getentarray( "regroup_ending_player_in_area", "targetname" ) )
    {
        if ( zone.origin[0] < -4700 && self istouching( zone ) )
            return 1;
    }

    return 0;
}

// The robot has one seat. Player one steers it from the desk, player two stays on his own feet and fights beside it.
// The mission ties player one to the robot's gun, so _cw3 must not take player two along.
// The door of the shed shuts for good as soon as somebody sits down there; the way out is the gate the robot leaves by. Who is
// not inside by then would be locked out until the robot is lost. And when it is lost, player one is back at the desk, a long way
// behind: both start the run to the helicopter there.
robot()
{
    level endon( "cw3_over" );
    when( "maars_control_player_controlling_maars" );
    lead = level.player;
    partner = level.player2;
    get_up();
    take_over( lead );

    if ( distance( partner.origin, lead.origin ) < 30 )
        partner step_back();

    partner be_at_the_desk();
    partner maps\_cw3::release();
    partner fill_up(); // out there nobody drops a gun
    save_from_bullets( lead ); // the robot has its own health, and the mission fails when that is gone
    save_from_bullets( partner ); // nobody can come to revive him
    maps\_cw3::say( "player one steers the robot" );
    level thread some_fight_player_two();
    level thread robot_takes_no_harm_from( partner );

    while ( !isdefined( level.player_drone ) ) // Yuri at the desk; he is there exactly as long as player one is away
        wait 0.05;

    lost = 0;

    while ( isdefined( level.player_drone ) )
    {
        lead hide(); // or he would stand on the robot
        partner does_not_see_the_targets();

        if ( !lost && is_set( "maars_control_uav_complete" ) )
        {
            lost = 1;
            partner be_at_the_desk();
        }

        wait 0.05;
    }

    level notify( "cw3_robot_over" );

    while ( lead islinked() )
        wait 0.05;

    wait 0.1; // back at the desk
    lead show();
    lead.saved_by_armor = undefined;
    partner.saved_by_armor = undefined;
    give_back( lead );
    maps\_cw3::say( "player one is back from the robot" );
}

// All harm to player one is taken from the robot's health, whoever did it: player two's bullets destroyed it as well. What he does is given back.
robot_takes_no_harm_from( partner )
{
    level endon( "cw3_over" );
    level endon( "cw3_robot_over" );

    for ( ;; )
    {
        level.player waittill( "damage", amount, attacker );

        if ( !isdefined( attacker ) || attacker != partner || !isdefined( level.player_ugv_health ) )
            continue;

        level.player_ugv_health += amount;

        if ( level.player_ugv_health > level.player_ugv_health_max_health )
            level.player_ugv_health = level.player_ugv_health_max_health;
    }
}

// The mission orders every enemy to shoot at the robot only: nobody looked at player two (OBSERVED by two people). The three nearest to him fight him.
some_fight_player_two()
{
    level endon( "cw3_over" );
    level endon( "cw3_robot_over" );
    partner = level.player2;

    for ( ;; )
    {
        wait 1;
        setsaveddvar( "ammoCounterHide", "0" ); // the mission hides it for both, but player two has a gun of his own
        men = getaiarray( "axis" );
        near = maps\_utility::get_array_of_closest( partner.origin, men, undefined, 3, 1500 );

        foreach ( man in men )
        {
            his = 0;

            foreach ( other in near )
            {
                if ( other == man )
                    his = 1;
            }

            if ( his && !isdefined( man.cw3_fights_two ) && isdefined( man.favoriteenemy ) && man.favoriteenemy == level.player )
            {
                man.cw3_fights_two = 1;
                man clearentitytarget();
                man.favoriteenemy = partner;
            }
            else if ( !his && isdefined( man.cw3_fights_two ) )
            {
                man.cw3_fights_two = undefined;
                man.favoriteenemy = level.player;

                if ( isdefined( level.player_ugv_target ) )
                    man setentitytarget( level.player_ugv_target );
            }
        }
    }
}

// The red and green boxes of the robot's picture. (Its lines and numbers are player one's alone by content/patches/intro_maars.json.)
does_not_see_the_targets()
{
    if ( isdefined( level.maars_targets ) )
    {
        foreach ( thing in level.maars_targets )
        {
            if ( !isdefined( thing ) || !isdefined( thing.has_target_shader ) || !thing.has_target_shader )
                continue;

            if ( isdefined( thing.target_box_model ) )
                target_hidefromplayer( thing.target_box_model, self );
            else
                target_hidefromplayer( thing, self );
        }
    }
}

// self came to the desk in player one's scene and stands exactly where Yuri sits now.
step_back()
{
    angles = self getplayerangles();
    from = self.origin + ( 0, 0, 16 );
    spot = playerphysicstrace( from, from - anglestoforward( ( 0, angles[1], 0 ) ) * 48 );
    self maps\_cw3::set_down( playerphysicstrace( spot, spot - ( 0, 0, 60 ) ) );
}

// self: player two. Behind the chair, looking at the desk, if he is not in that room already.
be_at_the_desk()
{
    if ( !isdefined( level.struct_class_names ) )
        return; // the level has no marks

    desk = common_scripts\utility::getstruct( "maars_control_mount_zoom_out", "targetname" ); // here player one gets up later
    at = self.origin;
    inside = at[0] > -5660 && at[0] < -5040 && at[1] > 3530 && at[1] < 3896 && at[2] < -390; // the floor of the house above is at -388

    if ( inside && distance( ( at[0], at[1], 0 ), ( desk.origin[0], desk.origin[1], 0 ) ) > 60 )
        return;

    from = desk.origin + ( 0, 0, 16 );
    spot = playerphysicstrace( from, from - anglestoforward( desk.angles ) * 64 );
    self maps\_cw3::set_down( playerphysicstrace( spot, spot - ( 0, 0, 60 ) ) );
    self setplayerangles( desk.angles );
    maps\_cw3::say( "player two is put beside the desk" );
}

fill_up()
{
    foreach ( weapon in self getweaponslistprimaries() )
        self givemaxammo( weapon );
}

// Whoever reaches the building first brings it down; the mission pulls player one into that scene from wherever he is, and _cw3
// takes player two along. In the middle of the fall player one leaves the scene for some seconds and slides by himself between
// the pipes. Player two slides with him: tied to player one, not to the scene's hands, which go on without them.
slide()
{
    level endon( "cw3_over" );
    lead = level.player;
    partner = level.player2;

    while ( !isdefined( lead.slidemodel ) )
        wait 0.05;

    save_from_bullets( lead ); // the pipes stop him, but he can't go down in the middle of the scene
    take_over( partner );
    partner maps\_cw3::hold();
    partner maps\_cw3::set_down( lead.origin );
    partner setplayerangles( lead getplayerangles() );
    partner playerlinktodelta( lead, "", 0, 30, 30, 20, 20 );
    maps\_cw3::say( "slides with player one" );
    lead waittill( "stop_sliding" );

    // a pipe ends his slide too, but he goes back to the scene only when its time has come
    for ( ;; )
    {
        wait 0.05;

        if ( isdefined( level.player_rig ) && lead islinked() && distance( level.player_rig gettagorigin( "tag_player" ), lead.origin ) < 20 )
            break;
    }

    partner unlink();
    level.player_arms = level.player_rig;
    partner maps\_cw3::join_ride( lead );
    give_back( partner );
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
