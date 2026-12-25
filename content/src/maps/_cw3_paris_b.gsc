// Bag and Drag, part 2 (paris_b: catacombs and the van chase) for two players. Why each part is here: docs/missions/PARIS_B.md.
// maps\_cw3 calls main() in the first frame of the level. Both PCs run this: never ask who sits at this keyboard.

main()
{
    maps\_cw3::can_begin_at( "chase", "flag_ai_boiler_room_exit" );

    // the game's own pairs of body and head for this mission, without the gas mask
    level.player maps\_cw3::body( "body_delta_elite_assault_bb", "head_hero_grinch_delta" );
    level.player2 maps\_cw3::body( "body_hero_sandman_delta", "head_hero_sandman_noglasses" );
    level thread after_load();
}

after_load()
{
    level waittill( "load_finished" );
    level thread keep_revive();
    level thread find_scene_hands();
    level thread up_for_scenes();
    level thread clocks();
    level thread van();
    level thread climber();
    level thread last_crash();
    level thread ending();
}

// Many flags only come into being while the level runs.
when( name )
{
    while ( !common_scripts\utility::flag_exist( name ) )
        wait 0.05;

    common_scripts\utility::flag_wait( name );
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

// A scene takes both along, and in the van player one stays tied until the end of the ride. Who lies on the ground when it starts gets
// up: nobody could revive him, and _cw3 takes nobody along as long as one of them is down.
up_for_scenes()
{
    level endon( "cw3_over" );

    for ( ;; )
    {
        wait 0.05;

        if ( !( level.player islinked() ) )
            continue;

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
}

// Getting up puts the gun back in his hands; in a scene they belong to the scene. And one second after it the game lets him be hurt again.
// On the way into the van the mission protects him, until 3 seconds after it.
hands_empty_again()
{
    level endon( "cw3_over" );
    self endon( "death" );
    wait 0.1;

    if ( self islinked() )
        self disableweapons();

    wait 1.1;

    if ( isdefined( level.player_link_ent ) && isdefined( level.player_arms ) )
        self enableinvulnerability();
}

// Three times the mission starts a clock (30, 50 and 45 seconds). With the last two it asks for a checkpoint in the same moment, and one from
// before may still wait at the first. It waits until both are well: after a revive it would come with only seconds left, and then every try
// from there fails. So there is none late in a clock: what still waits is made at the start of the next one.
clocks()
{
    level endon( "cw3_over" );

    for ( ;; )
    {
        level waittill( "escape_timer_countdown_stop" ); // the mission says this before each clock, and when somebody opens the van

        if ( common_scripts\utility::flag( "flag_player_in_truck" ) )
            break;

        level.savehere = undefined;
        level thread no_late_checkpoint();
    }

    // Now the mission makes two at once, in the seat and one second after the climber, and looks at each again two seconds later. One that still
    // waits would stop them, or come in between and make them worthless. These two don't look at savehere, and there is no other one until then.
    level.savehere = 0;
    common_scripts\utility::flag_clear( "game_saving" );
    when( "flag_van_climb_paired_done" );
    wait 4;
    level.savehere = undefined;
}

no_late_checkpoint()
{
    level endon( "cw3_over" );
    level endon( "escape_timer_countdown_stop" );
    seconds = 10; // of 30, for a way of about 11

    if ( common_scripts\utility::flag_exist( "flag_volk_boiler_room_escape" ) && common_scripts\utility::flag( "flag_volk_boiler_room_escape" ) )
        seconds = 20; // of 50 and 45

    wait seconds;
    level.savehere = 0;
}

// In the van both have the same seat. Nobody could be revived there, so nobody goes down: a deadly hit leaves him with the
// last bit of health, as the game does for a player whose armor saved him.
van()
{
    level endon( "cw3_over" );

    while ( !isdefined( level.player_link_ent ) )
        wait 0.05;

    foreach ( player in level.players )
        player.saved_by_armor = 1;

    level.player2.health = level.player2.maxhealth; // as the mission does for player one: hurt he would cost both the checkpoint in the seat

    // the mission makes the enemies hit player one with only 18 percent of their shots; here for player two
    level.player2 maps\_utility::set_player_attacker_accuracy( level.player2.gs.player_attacker_accuracy * 0.18 );

    while ( isdefined( level.player_link_ent ) )
    {
        // same height of the eyes on the same seat, else player two looks through the roof
        if ( isdefined( level.player2.cw3_ride ) && level.player2 getstance() != level.player getstance() )
            level.player2 setstance( level.player getstance() );

        // the way in is over, its hands are gone, and player one shoots from the seat. _cw3 would notice only when the van has left
        if ( isdefined( level.player2.cw3_ride ) && level.player2.cw3_ride == "scene" && !isdefined( level.player_arms ) && level.player islinked() )
        {
            level.player2 maps\_cw3::join_ride( level.player );
            level.player2 thread safe_for( 3 ); // as player one
        }

        wait 0.25;
    }

    foreach ( player in level.players )
        player.saved_by_armor = undefined;
}

// The man who climbs into the van only dies from player one's shots.
climber()
{
    level endon( "cw3_over" );
    when( "flag_van_climb_paired_moment" );
    wait 1.9;

    foreach ( enemy in getaiarray( "axis" ) )
    {
        if ( isdefined( enemy.script_noteworthy ) && enemy.script_noteworthy == "van_climb_paired_guy" )
            enemy thread count_for_player_one();
    }

    // one second after him the mission heals player one, protects him and saves, once. With player two hurt there would be no checkpoint
    when( "flag_van_climb_paired_done" );
    level.player2.health = level.player2.maxhealth;
    level.player2 safe_for( 4 );
}

// self: player two
safe_for( seconds )
{
    level endon( "cw3_over" );
    self enableinvulnerability();
    wait seconds;

    if ( !isdefined( self.cw3_held ) && !maps\_cw3::unkillable() )
        self disableinvulnerability();
}

// Volk's car has to be hit before the crash, and only player one's shots count: without this the mission fails.
last_crash()
{
    level endon( "cw3_over" );

    while ( !isdefined( level.escape_sedan ) )
        wait 0.05;

    level.escape_sedan thread count_for_player_one();
}

// self: something that only player one may hit. A hit of player two is reported once more in his name.
count_for_player_one()
{
    level endon( "cw3_over" );
    self endon( "death" );

    for ( ;; )
    {
        self waittill( "damage", amount, attacker, direction, point, type, model, tag );

        if ( isdefined( attacker ) && attacker == level.player2 )
            self notify( "damage", amount, level.player, direction, point, type, model, tag );
    }
}

// From the van seat straight into the last scene. Player one stays tied the whole time, so _cw3 can't notice.
ending()
{
    level endon( "cw3_over" );
    when( "flag_final_crash_guards_dead" );
    level.player2 disableweapons(); // as player one
    when( "flag_volk_ending_start" );
    began = gettime();
    level.player_arms = undefined;
    wait 0.3; // by then he has reached the new hands and the old ones are gone

    for ( i = 0; i < 40 && !isdefined( level.player_arms ); i++ )
    {
        wait 0.05;
        level.player_arms = scene_hands();
    }

    if ( isdefined( level.player_arms ) && level.player islinked() )
        level.player2 maps\_cw3::join_ride( level.player );

    if ( !isalive( level.volk ) )
        return; // then the mission has failed already

    // When the screen is black the mission takes player one's gun. Volk still stands there: a shot of player two in the dark would kill him,
    // and the mission would have failed.
    black = began + ending_seconds() * 1000;

    while ( gettime() < black )
        wait 0.05;

    level.player2 maps\_cw3::hold();
}

// From the start of the last scene until the screen is black: its two parts, as long as the shorter one of Volk and his car, and the black
// begins 2 seconds before the end and takes 2 seconds.
ending_seconds()
{
    first = getanimlength( level.volk maps\_utility::getanim( "chase_ending_start" ) );
    car = getanimlength( level.escape_sedan_model maps\_utility::getanim( "chase_ending_start" ) );

    if ( car < first )
        first = car;

    return first + getanimlength( level.volk maps\_utility::getanim( "chase_ending_end" ) );
}
