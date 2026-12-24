// A test for one run, not part of the mod. "node tools/pair.js checkpoint --script" puts it into both copies as maps/_cw3_main:
// the DLL starts its main() with the mission, and both PCs run it in the same steps.
//   - It brings both players into the zone of the mission's next checkpoint when the test players do not get there by themselves,
//     and says every few seconds what keeps the mission from saving.
//   - "cw3_god 0" in the console: both players die, player two first. From then on nobody can die again.
// What it does itself is in the log as "TEST ...": tools/pair.js reads "TEST moved" and "TEST checks off".
main()
{
    if ( !isdefined( level.player2 ) )
        return;

    level thread deaths();
    level thread checkpoint();
}

note( text )
{
    logprint( "TEST " + text + ", at " + gettime() + " ms" );
}

place( player )
{
    return player.unique_id + " at " + int( player.origin[0] ) + " " + int( player.origin[1] ) + " " + int( player.origin[2] ) + " health " + player.health;
}

// ---- the way to the checkpoint -----------------------------------------------------------------------

checkpoint()
{
    // The zone, a free place in it, and how long the test players may take for the way.
    if ( level.script == "sp_dubai" && level.start_point == "exterior" )
    {
        low = ( 5120, -512, -96 );
        high = ( 5760, 288, 256 );
        spot = ( 5560, -200, 0 );
        patience = 50;
    }
    else if ( level.script == "sp_ny_manhattan" && level.start_point == "manhattan skip briefing" )
    {
        low = ( -4768, -368, -160 );
        high = ( -3888, 400, 100 );
        spot = ( -4241, -345, -120 );
        patience = 80;
    }
    else
    {
        note( "nothing known about a checkpoint after the start point " + level.start_point );
        return;
    }

    until = gettime() + patience * 1000;

    while ( !inside( level.player, low, high ) && !inside( level.player2, low, high ) && gettime() < until )
        wait 0.05;

    if ( gettime() >= until )
    {
        note( "moved: the test players did not reach the zone in " + patience + " s, " + place( level.player ) + ", " + place( level.player2 ) );
        level.player thread slide( spot );
        level.player2 slide( spot + ( 0, 60, 0 ) );
    }

    note( "in the zone: " + place( level.player ) + ", " + place( level.player2 ) );
    wait 0.5;
    saved = last_save();
    until = gettime() + 40000;
    next = gettime();

    while ( last_save() == saved )
    {
        if ( gettime() >= next )
        {
            next = gettime() + 3000;
            note( "no checkpoint yet: " + in_the_way() );
        }

        if ( gettime() >= until )
        {
            note( "checks off: the mission found no quiet moment in 40 s, from now on it does not look for enemies and shooting" );
            level.autosave_threat_check_enabled = 0;
            level.dopickyautosavechecks = 0;
            until = gettime() + 1000000;
        }

        wait 0.25;
    }

    note( "the mission has saved or gone back" );
}

inside( player, low, high )
{
    at = player.origin;
    return at[0] > low[0] && at[0] < high[0] && at[1] > low[1] && at[1] < high[1] && at[2] > low[2] && at[2] < high[2];
}

// Set by maps\_autosave: the first when a checkpoint is finished, the second when the players came back to one.
last_save()
{
    last = 0;

    if ( isdefined( level.lastsavetime ) )
        last = level.lastsavetime;

    if ( isdefined( level.lastautosavetime ) )
        last += level.lastautosavetime;

    return last;
}

// The same questions as maps\_autosave::autosavecheck, one after the other.
in_the_way()
{
    if ( common_scripts\utility::flag( "disable_autosaves" ) )
        return "checkpoints are switched off";

    if ( !common_scripts\utility::flag( "can_save" ) )
        return "the mission does not want one now";

    if ( !common_scripts\utility::flag( "game_saving" ) )
        return "the mission is not trying";

    picky = level.dopickyautosavechecks;

    foreach ( player in level.players )
    {
        if ( !player maps\_autosave::autosavehealthcheck() )
            return player.unique_id + " is hurt or down";

        if ( picky && !player maps\_autosave::autosaveammocheck() )
            return player.unique_id + " has too little ammo";

        if ( !player maps\_autosave::autosaveplayercheck( picky ) )
            return player.unique_id + " shoots, throws or is dazed";
    }

    if ( level.autosave_threat_check_enabled && !maps\_autosave::autosavethreatcheck( picky ) )
        return "an enemy or a grenade is too close";

    if ( maps\_autosave::extra_autosave_checks_failed() )
        return "a rule of this mission";

    if ( !issavesuccessful() )
        return "the last save failed";

    return "nothing that the game itself asks for, so maps/_cw3 or the mission says no";
}

// In small steps, so that maps\_cw3 does not take it for a teleport of the mission.
slide( spot )
{
    from = self.origin;
    steps = int( distance( from, spot ) / 220 ) + 1;

    for ( i = 1; i < steps; i++ )
    {
        self setorigin( from + ( spot - from ) * ( i / steps ) );
        wait 0.1;
    }

    self setorigin( playerphysicstrace( spot + ( 0, 0, 40 ), spot - ( 0, 0, 300 ) ) );
}

// ---- the deaths ----------------------------------------------------------------------------------------

deaths()
{
    while ( getdvar( "cw3_god" ) != "1" )
        wait 0.1;

    while ( getdvar( "cw3_god" ) == "1" )
        wait 0.1;

    note( "both die: " + place( level.player ) + ", " + place( level.player2 ) );

    // The first hit takes player two down, then player one gets his; a second one goes down only after a moment.
    for ( i = 0; i < 20 && !isdefined( level.cw3.over ); i++ )
    {
        player = level.player2;

        if ( !isalive( player ) || maps\_utility::is_player_down( player ) )
            player = level.player;

        player disableinvulnerability();
        player dodamage( player.health + 5000, player.origin + ( 0, 0, 40 ) );
        wait 0.5;
    }

    if ( !isdefined( level.cw3.over ) )
    {
        note( "killed outright: ten seconds of damage did not end it" );

        foreach ( player in level.players )
        {
            if ( isalive( player ) )
                player kill();
        }
    }

    // After the load this script waits here again, as it did when the checkpoint was made. This setting is not part of a checkpoint.
    setdvar( "cw3_god", "1" );
    note( "nobody can die any more" );
}
