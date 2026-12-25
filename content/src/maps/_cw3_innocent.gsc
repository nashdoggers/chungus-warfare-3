// Davis Family Vacation (innocent): what this mission needs so that two can play it to the end.
//
// The general part (body, weapons, a place beside player one, revive) is maps\_cw3, which calls main() below in the first
// frame, before the mission's _load. Everything here runs beside the mission's own scripts; none of them is changed.
// Both PCs run this in the same step: nothing in here may depend on which PC it is. More: docs/missions/INNOCENT.md.
//
// The level begins with the end of Mind the Gap: out of the wrecked train and through Westminster station, a normal fight.
// Only then comes the home video. Player one is the father with the camera, player two walks along with a camera of his own, and
// neither is in the other's picture. From the explosion on both see the picture of player one's camera.

main()
{
    maps\_cw3::can_begin_at( "west_ending", "reached_station_exit" );
    maps\_cw3::can_begin_at( "innocent", "do_innocent" );

    // for the video; registered now, put on later
    level.player maps\_cw3::body( "body_london_male_b", "head_london_male_a" );
    level.player2 maps\_cw3::body( "body_london_male_c", "head_london_male_b" );

    foreach ( player in level.players )
    {
        player.cw3_family_body = player.cw3_body;
        player.cw3_family_head = player.cw3_head;
    }

    // for the fight, the same two as in Mind the Gap
    level.player maps\_cw3::body( "body_sas_urban_assault", "head_sas_a" );
    level.player2 maps\_cw3::body( "body_sas_urban_smg", "head_sas_b" );
    level thread run();
}

run()
{
    level endon( "cw3_over" );
    level waittill( "load_finished" );

    if ( level.start_point != "innocent" )
        westminster();

    video();
}

say( text )
{
    maps\_cw3::say( text );
}

// Some flags are made only when their part of the mission begins, and asking for one that does not exist is a script error.
is_set( name )
{
    return common_scripts\utility::flag_exist( name ) && common_scripts\utility::flag( name );
}

// ---- Westminster --------------------------------------------------------------------------------

// Ends when the mission goes over to the video.
westminster()
{
    if ( level.start_point == "train_crash_end" || level.start_point == "default" )
        level thread out_of_the_wreck();

    level thread same_steps();
    level thread held_soldiers();

    while ( !is_set( "do_innocent" ) )
        wait 0.05;
}

// Player one wakes up in the wreck, tied to a pair of arms, on a black screen that clears slowly. Then he limps.
out_of_the_wreck()
{
    level endon( "cw3_over" );
    level endon( "do_innocent" );
    two = level.player2;
    two thread wakes_up();

    for ( time = 0; time < 10 && !isdefined( level.player_rig_tunnel_crash_teleport ); time += 0.05 )
        wait 0.05;

    level.player_arms = level.player_rig_tunnel_crash_teleport; // so maps\_cw3 takes it for a scene: player one's eyes

    while ( !is_set( "train_crashed" ) )
        wait 0.05;

    level.player_arms = undefined;
    two allowsprint( 0 );
    two allowjump( 0 );
    wait 0.5;

    // it takes player one 300 steps; if he stands still, player two need not
    for ( time = 0; time < 40 && is_set( "limp" ); time += 0.05 )
        wait 0.05;

    two.cw3_recovered = 1;
    two allowsprint( 1 );
    two allowjump( 1 );
    say( "limps no more" );
}

// self: player two. The same black as on player one's screen, as long.
wakes_up()
{
    level endon( "cw3_over" );
    black = maps\_hud_util::create_client_overlay( "black", 1, self );
    black.sort = -1;
    black.foreground = 0;
    wait 2;
    black fadeovertime( 5 );
    black.alpha = 0;
    wait 5;
    black destroy();
}

// The mission slows player one down: when he limps, and later in the street.
same_steps()
{
    level endon( "cw3_over" );
    level endon( "do_innocent" );
    two = level.player2;
    last = 1;

    for ( ;; )
    {
        wait 0.05;
        speed = 1;

        if ( isdefined( level.player.movespeedscale ) )
            speed = level.player.movespeedscale;
        else if ( is_set( "limp" ) )
            speed = 0.3; // the mission writes it down only at his first step

        if ( is_set( "limp" ) && isdefined( two.cw3_recovered ) )
            speed = 1;

        if ( speed == last )
            continue;

        last = speed;
        two setmovespeedscale( speed );
    }
}

// The police hold three soldiers at the way out of the station. Only player one's bullets can kill them, player two's do nothing
// (takedown_sequence_damage in maps/london_west_code). So each of his hits counts as one of player one's.
held_soldiers()
{
    level endon( "cw3_over" );
    level endon( "do_innocent" );

    while ( !is_set( "enemy_takedown" ) ) // somebody comes down into the ticket hall
        wait 0.05;

    for ( ;; )
    {
        wait 0.5;

        foreach ( guy in getaiarray( "axis" ) )
        {
            if ( isdefined( guy.takedown_ender ) && !isdefined( guy.cw3_two_counts ) )
            {
                guy.cw3_two_counts = 1;
                guy thread two_counts();
            }
        }
    }
}

// self: one of the three
two_counts()
{
    self endon( "death" );

    for ( ;; )
    {
        self waittill( "damage", amount, attacker );

        if ( !isdefined( attacker ) || !isplayer( attacker ) || attacker != level.player2 )
            continue;

        wait 0.05; // the mission's own answer to this hit comes first
        self dodamage( 100, self.origin, level.player );
    }
}

// ---- the video ----------------------------------------------------------------------------------

video()
{
    two = level.player2;
    level.player_arms = undefined;
    two allowcrouch( 0 );
    two allowsprint( 0 );
    two allowprone( 0 );
    two allowjump( 0 );
    two setcanradiusdamage( 0 );

    foreach ( player in level.players )
    {
        player help_up();
        player.cw3_body = player.cw3_family_body;
        player.cw3_head = player.cw3_family_head;
        player notify( "player_update_model" ); // maps\_loadout dresses him again
    }

    level thread nobody_in_the_picture();
    level thread his_camera( level.ground_ref_ent );
    level thread his_steps();
    level thread explosion();

    // The title: black, nobody moves, and the mission takes player one to the street. maps\_cw3 brings player two along.
    black = maps\_hud_util::create_client_overlay( "black", 0, two );
    black.sort = -10;
    black.foreground = 0;
    black fadeovertime( 0.1 );
    black.alpha = 1;

    for ( time = 0; time < 30 && !is_set( "splashscreen_off" ); time += 0.05 )
    {
        harmless();

        if ( !isdefined( two.cw3_held ) )
            two maps\_cw3::hold();

        two setstance( "stand" ); // also when he lay on the ground
        wait 0.05;
    }

    two maps\_cw3::release();
    black fadeovertime( 0.4 );
    black.alpha = 0;
    say( "walks along with a camera of his own" );

    for ( ;; )
    {
        harmless();
        wait 0.05;
    }
}

// A family of three, filmed by the father: nobody else belongs there, and a body without a gun stands as if it held one (seen in a run).
// maps\_cw3 shows both again when they part, so this comes after it in every step. A man nobody sees is in nobody's way: the mission does
// that for player one too, but only after the family's first stop. Until then player two would walk into somebody he can't see, who stands
// 37 units straight ahead of him when the title ends (places of run 2026-12-23 23:25).
nobody_in_the_picture()
{
    level endon( "cw3_over" );

    for ( ;; )
    {
        // the sign that points at the partner; maps\_cw3 switches it on, after this when the level starts with the video
        if ( is_set( "coop_show_constant_icon" ) )
            common_scripts\utility::flag_clear( "coop_show_constant_icon" );

        foreach ( player in level.players )
        {
            player hide();
            player setcontents( 0 );
        }

        wait 0.05;
        waittillframeend;
    }
}

// self: a player. Nobody is left lying in Westminster.
help_up()
{
    if ( !isalive( self ) || !maps\_utility::is_player_down( self ) )
        return;

    say( self.unique_id + " is helped up, the mission moves on" );
    self maps\_laststand::player_laststand_revive_self();
}

// Nobody fights in the video. The mission takes player one's guns and makes him safe, once; a revive gives both back a moment
// later. So this is done again and again, for both.
harmless()
{
    foreach ( player in level.players )
    {
        player enableinvulnerability();

        if ( player getweaponslistall().size > 0 )
            player takeallweapons();
    }
}

// The hand that shakes is the same one, the zoom is his own. limp: what the mission shook player one's view with before.
his_camera( limp )
{
    level endon( "cw3_over" );
    level endon( "truck_explodes" );
    two = level.player2;

    while ( !isdefined( level.ground_ref_ent ) || isdefined( limp ) && level.ground_ref_ent == limp )
        wait 0.05;

    two playersetgroundreferenceent( level.ground_ref_ent );
    two lerpfov( 55, 0.5 );
    close = 0;

    for ( ;; )
    {
        wait 0.05;
        wants = two adsbuttonpressed();

        if ( wants == close )
            continue;

        close = wants;

        if ( close )
            two lerpfov( 35, 0.5 );
        else
            two lerpfov( 55, 0.5 );
    }
}

// The mission makes player one slower the closer he gets to his wife, down to a stop, with a setting that counts for both: a
// quarter of the usual speed times his share. Player two would stick to the ground whenever player one waits. So the setting
// stays at the quarter, and each gets his own share. For player one that is the same speed as before.
his_steps()
{
    level endon( "cw3_over" );
    level endon( "truck_explodes" );
    full = 1;

    if ( isdefined( level.player.movespeedscale ) )
        full = level.player.movespeedscale; // from the street in Westminster

    for ( ;; )
    {
        wait 0.05;
        waittillframeend; // after the mission's own step

        if ( !isdefined( level.wife ) || !isdefined( level.dist_from_wife ) || !isdefined( level.player.g_speed ) )
            continue;

        setsaveddvar( "g_speed", int( level.player.g_speed * 0.25 ) );

        foreach ( player in level.players )
            player setmovespeedscale( full * share_of_speed( player ) );
    }
}

// 1: far enough behind her, 0: as close as the mission wants it
share_of_speed( player )
{
    from = common_scripts\utility::getstruct( "dot_line", "targetname" );
    to = common_scripts\utility::getstruct( from.target, "targetname" );
    street = vectornormalize( to.origin - from.origin );
    behind = vectordot( level.wife.origin - player.origin, street );
    return clamp( ( behind - level.dist_from_wife ) * 0.01, 0, 1 );
}

// Player one's camera is thrown to the ground and films to the end. That picture is for both.
explosion()
{
    level endon( "cw3_over" );

    while ( !is_set( "truck_explodes" ) )
        wait 0.05;

    level.cw3_flights = 1;
    two = level.player2;
    two lerpfov( 55, 0.2 );
    two maps\_utility::vision_set_fog_changes( "innocent_explosion", 0.2 );
    wait 1;
    two maps\_utility::vision_set_fog_changes( "innocent_post_explosion", 10 );
}
