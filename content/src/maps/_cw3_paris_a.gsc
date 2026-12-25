// Bag and Drag (paris_a) for two players. What is in the way and why: docs/missions/PARIS_A.md.
// maps\_cw3 calls main() in the first frame of the level. Both PCs run this: never ask who sits at this keyboard.

main()
{
    maps\_cw3::can_begin_at( "restaurant_approach", "flag_bookstore_exit_start" );

    // the game's own pairs of body and head for this mission, both with the gas mask
    level.player maps\_cw3::body( "body_delta_elite_shotgun_a", "head_hero_grinch_gasmask_delta" );
    level.player2 maps\_cw3::body( "body_hero_sandman_delta", "head_hero_sandman_gasmask" );
    level thread after_load();
}

after_load()
{
    level waittill( "load_finished" );
    level thread keep_revive();
    level thread find_scene_hands();
    level thread up_for_scenes();
    level thread mask();
    level thread rooftops();
    level thread shots_wake_them();
    level thread air_strikes();
}

// Many flags only come into being while the level starts.
when( name )
{
    while ( !common_scripts\utility::flag_exist( name ) )
        wait 0.05;

    common_scripts\utility::flag_wait( name );
}

// Revive needs each player's death shield. The missions switch player one's off after their own protected moments; from then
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

        for ( i = 0; i < 12 && !isdefined( level.player_arms ); i++ )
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
    foreach ( model in getentarray( "script_model", "classname" ) )
    {
        if ( isdefined( model.animname ) && model.animname == "player_rig" && distance( model gettagorigin( "tag_player" ), level.player.origin ) < 48 )
            return model;
    }

    return undefined;
}

// The manhole takes player one from wherever he stands, and the next mission follows. If player two lies on the ground then, nobody can
// revive him any more, he could bleed to death in this last scene, and _cw3 takes nobody along who is down. So he gets up.
up_for_scenes()
{
    level endon( "cw3_over" );

    for ( ;; )
    {
        wait 0.05;

        if ( !( level.player islinked() ) || !isalive( level.player2 ) || !maps\_utility::is_player_down( level.player2 ) )
            continue;

        level.player2 maps\_laststand::player_laststand_revive_self();
        maps\_cw3::say( level.player2.unique_id + " gets up for a scene" );
    }
}

// The edge of the gas mask on player two's screen. The mission draws it for player one only and never takes it off.
mask()
{
    level endon( "cw3_over" );

    while ( !isdefined( level.player.gasmask_hud_elem ) )
        wait 0.05;

    level.player2 mask_part( "gasmask_overlay_delta2_top", 0 );
    level.player2 mask_part( "gasmask_overlay_delta2_bottom", 352 );
}

mask_part( picture, y )
{
    part = newclienthudelem( self );
    part.x = 0;
    part.y = y;
    part.horzalign = "fullscreen";
    part.vertalign = "fullscreen";
    part.foreground = 0;
    part.sort = -1;
    part setshader( picture, 650, 138 );
    part.alpha = 1;
}

rooftops()
{
    level endon( "cw3_over" );

    if ( level.start_point != "default" && level.start_point != "rooftops" )
        return;

    // on the roofs player one walks at 70 percent; the squad's pace is made for that
    level.player2 setmovespeedscale( 0.7 );

    // in the helicopter player one has no gun in his hands until it has landed
    while ( !isdefined( level.player2.cw3_ride ) )
        wait 0.05;

    level.player2 disableweapons();
    when( "flag_little_bird_landed" );
    wait 1.5;
    level.player2 enableweapons();
    when( "flag_bookstore_spray_moment" );
    level.player2 setmovespeedscale( 1 );
}

// Until the first shot the Russians ignore everybody. The mission only listens for player one's shots.
shots_wake_them()
{
    maps\_utility::add_global_spawn_function( "axis", ::tell_when_hit );

    foreach ( enemy in getaiarray( "axis" ) )
        enemy thread tell_when_hit();

    when( "flag_bookstore_spray_moment" );
    maps\_utility::remove_global_spawn_function( "axis", ::tell_when_hit );
}

tell_when_hit()
{
    level endon( "damaged_by_player" );

    for ( ;; )
    {
        self waittill( "damage", amount, attacker );

        if ( isdefined( attacker ) && attacker == level.player2 )
            level notify( "damaged_by_player" );
    }
}

// The smoke markers that call the AC-130: player two gets his own, with his own waiting time.
air_strikes()
{
    level endon( "cw3_over" );
    when( "flag_dialogue_ac130_player_has_strobe" );
    level.player2 maps\_air_support_strobe::enable_strobes_for_player();
    when( "flag_courtyard_2_combat_finished" );
    level.player2 maps\_air_support_strobe::disable_strobes_for_player();
}
