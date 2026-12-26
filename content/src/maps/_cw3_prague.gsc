// Prague (sp_prague): what this mission needs so that two can play it to the end.
//
// The general part (body, weapons, a place beside player one, revive) is maps\_cw3, which calls main() below in the first
// frame, before the mission's _load. Everything here runs beside the mission's own scripts; none of them is changed.
// Both PCs run this in the same step: nothing in here may depend on which PC it is. How the mission goes, and what was and
// was not seen in the game: docs/missions/PRAGUE.md.

main()
{
    maps\_cw3::can_begin_at( "courtyard", "start_courtyard" );

    level.player maps\_cw3::body( "body_price_europe_assault_cc", "head_prague_civ_hero_male_a" );
    level.player2 maps\_cw3::body( "body_hero_kamarov_lmg_a", "head_prague_civ_hero_male_c" );
    level.coop_incap_weapon = "usp_silencer"; // a downed player's pistol; the usual one is not loaded here
    common_scripts\utility::array_thread( take_zones( "damage_trigger" ), ::hurts_who_is_in_it );
    common_scripts\utility::array_thread( take_zones( "death_trigger" ), ::kills_who_walks_in );
    level thread run();
}

// Begun at the courtyard nobody has met the resistance in the sewers. Only there the mission gives this word, and without it Soap, the
// rocket launcher and the way through the flats have no mark for the rest of the mission. Nothing else waits for it.
marks_after_the_sewers()
{
    while ( !isdefined( level.start_point ) || !common_scripts\utility::flag_exist( "start_follow_soap_icon" ) )
        wait 0.05;

    if ( level.start_point == "courtyard" )
        common_scripts\utility::flag_set( "start_follow_soap_icon" );
}

run()
{
    level endon( "cw3_over" );
    level waittill( "load_finished" );
    level thread scene_rigs();
    level thread canal();
    level thread ignored();
    level thread loud_gun();
    level thread rockets();
    level thread water_behind_us();
    level thread sewer_gate();
    level thread rooftop_sniper();
    level thread square_behind_us();
    level thread cars_behind_us();
    level thread marks_after_the_sewers();
    wait 0.05;
    level.player2 thread maps\_stealth_utility::stealth_default(); // the mission starts it for player one only
}

say( text )
{
    maps\_cw3::say( text );
}

is_up( player )
{
    return isalive( player ) && !maps\_cw3::is_down( player );
}

// Some flags are made only when their part of the mission begins.
wait_for( flag )
{
    while ( !common_scripts\utility::flag_exist( flag ) )
        wait 0.1;

    common_scripts\utility::flag_wait( flag );
}

// ---- scenes -------------------------------------------------------------------------------------

// maps\_cw3 shows player two a scene when player one hangs on level.player_arms. This mission calls its hands otherwise.
scene_rigs()
{
    level endon( "cw3_over" );

    for ( ;; )
    {
        wait 0.1;

        if ( level.player islinked() && !carries_player_one( level.player_arms ) && carries_player_one( level.player_rig ) )
            level.player_arms = level.player_rig;
    }
}

carries_player_one( rig )
{
    return isdefined( rig ) && distance( rig gettagorigin( "tag_player" ), level.player.origin ) < 48;
}

// ---- the canal ----------------------------------------------------------------------------------

// Player one waits crouched in the canal, swims without a gun and is pulled out at the sewer. The same for player two.
canal()
{
    level endon( "cw3_over" );

    if ( level.start_point != "default" && level.start_point != "new_intro" )
        return;

    two = level.player2;
    two allowsprint( 0 );
    two allowstand( 0 );
    two allowprone( 0 );
    two setstance( "crouch" );
    two thread no_gun_in_the_water();

    while ( !isdefined( level.ground_ref_ent ) ) // the mission makes it when somebody reaches the water
        wait 0.05;

    two playersetgroundreferenceent( level.ground_ref_ent ); // the view rocks with the waves
    two allowstand( 1 );
    two allowjump( 0 );
    two allowcrouch( 0 );
    two allowmelee( 0 );
    two shellshock( "prague_swim", 999999 );
    two thread maps\prague_new_intro::custom_waterfx( "player_out_of_water" );
    say( "swims" );

    wait_for( "player_out_of_water" );
    two playersetgroundreferenceent( undefined );
    two allowjump( 1 );
    two allowmelee( 1 );
    two allowsprint( 1 );
    two stopshellshock();

    while ( level.player getweaponslistprimaries().size == 0 || isdefined( two.cw3_ride ) )
        wait 0.1; // the mission took player one's weapons in the scene and gives them back a few seconds later

    wait 0.2;
    two allowcrouch( 1 );
    two allowprone( 1 );
    two maps\_cw3::release();
    two maps\_cw3::same_weapons( level.player );
    two enableweapons();
    two maps\_cw3::raise_weapon( level.player getcurrentweapon() );
    say( "is out of the water, " + two getweaponslistprimaries().size + " guns" );
}

// self: player two. maps\_cw3 hands him his gun whenever it puts him somewhere. The mark cw3_held keeps it from finding his
// hands empty; release() takes it away.
no_gun_in_the_water()
{
    level endon( "cw3_over" );

    while ( !common_scripts\utility::flag( "player_out_of_water" ) )
    {
        self disableweapons();
        self.cw3_held = 1;
        wait 0.1;
    }
}

// ---- whoever is behind --------------------------------------------------------------------------

// Under the docks they swim slowly and one behind the other. Four seconds after the first one is past the dog, the water behind him becomes
// deadly: whoever is still in it, it is player one who dies. So it waits until both are past (READ).
// The dog gives the same word when somebody stays before it for too long. If nobody is past it by then, it goes as for one alone.
// One alone is some 180 units further on by then. The second one may stop right behind the first, at the rim: so not before both have some room.
water_behind_us()
{
    level endon( "cw3_over" );
    wait_for( "docks_get_down" );
    zone = getent( "dog_spotted_trigger", "targetname" );

    if ( !isdefined( zone ) || !isdefined( zone.realorigin ) || zone.origin == zone.realorigin )
        return;

    // The mission switches it on after four seconds by putting it back to its place, and whoever is in it is seen in that very step: to switch
    // it off again in the same step came too late (OBSERVED, run 2026-12-26-11-20-33). So the mission is told that its place is where it lies now, far below.
    place = zone.realorigin;
    zone.realorigin = zone.origin;
    wait 4.05;

    if ( level.player is_past( 3816 ) || level.player2 is_past( 3816 ) )
    {
        while ( !( level.player is_past( 3840 ) ) || !( level.player2 is_past( 3840 ) ) )
            wait 0.05;
    }

    zone.realorigin = place;
    zone common_scripts\utility::trigger_on();
}

// self: a player. The water ends at 3800, and it touches a player until he is 15 further on.
is_past( x )
{
    return self.origin[0] > x;
}

// Once Soap is through the gate in the sewer, it shuts behind the first player who reaches the exit, far ahead of it. There is no way round.
// Whoever is still in the sewer would stay there, and player two would even be fetched back to a player one who is. So it opens again until
// both are through.
sewer_gate()
{
    level endon( "cw3_over" );
    gate = getent( "sewer_gate", "targetname" );
    exit = getent( "player_at_sewer_exit", "script_noteworthy" );

    if ( !isdefined( gate ) || !isdefined( exit ) )
        return;

    wait_for( "spawn_alcove_guys" );
    wait_for( "sandman_past_sewer_gate" );
    exit waittill( "trigger" );
    wait 0.05; // the mission shuts it in this step

    if ( !somebody_in_the_sewer() )
        return;

    say( "the sewer gate opens again, somebody is still behind it" );
    gate notsolid();
    gate hide();
    gate connectpaths();

    while ( somebody_in_the_sewer() )
        wait 0.25;

    gate solid();
    gate show();
    gate disconnectpaths();
}

// The gate stands at 7494. The street above the sewer is higher than -200.
somebody_in_the_sewer()
{
    foreach ( player in level.players )
    {
        if ( player.origin[0] < 7520 && player.origin[2] < -200 )
            return 1;
    }

    return 0;
}

// When the first player stands at the gate that Soap has kicked open, the square becomes deadly, and whoever walks there, it is player one who
// dies. One of the three zones lies right before that gate: the second player has to cross it. So they wait until both are in the house.
square_behind_us()
{
    level endon( "cw3_over" );
    level waittill( "turn_death_trigger_on" );
    waittillframeend; // the mission switches them on in this step, and nobody moves before the next
    common_scripts\utility::array_thread( getentarray( "courtyard_death_trigger", "targetname" ), common_scripts\utility::trigger_off );

    while ( !( level.player is_in_the_house() ) || !( level.player2 is_in_the_house() ) )
        wait 0.1;

    // the mission has removed them when somebody is upstairs already
    common_scripts\utility::array_thread( getentarray( "courtyard_death_trigger", "targetname" ), common_scripts\utility::trigger_on );
}

// self: a player. In the passage behind the gate, or in the rooms at its end. The zone before it ends at -12192, and it touches a player
// until he stands 15 further on.
is_in_the_house()
{
    at = self.origin;
    return at[1] > -11735 || ( at[1] > -12160 && at[0] > 14185 && at[0] < 14357 );
}

// The last street, behind Soap. An armoured car that comes within 1000 units of player one hurts him every second until he is dead. With revive
// he never is: his partner helps him up, and he goes down again (READ). So the cars get another name before the mission looks for them, and
// here they do the same until he has gone down once.
cars_behind_us()
{
    level endon( "cw3_over" );
    wait_for( "ai_run_into_the_church_from_outside" );

    foreach ( car in getentarray( "back_up_vehicle", "script_noteworthy" ) )
        car.script_noteworthy = "cw3_back_up_vehicle"; // also what they are made from, some may still come

    level.sandman waittill( "exposed_crouch_idle_twitch" ); // the end of a short scene: in this step the mission looks for them

    foreach ( car in maps\_utility::get_vehicle_array( "cw3_back_up_vehicle", "script_noteworthy" ) )
        car thread hurts_who_hangs_back();
}

// self: a car
hurts_who_hangs_back()
{
    level endon( "cw3_over" );
    level.player endon( "player_downed" ); // maps\_laststand says it, and no other car begins after that

    while ( distance( level.player.origin, self.origin ) >= 1000 )
        wait 0.05;

    while ( is_up( level.player ) )
    {
        level.player dodamage( 70, level.player.origin + common_scripts\utility::randomvector( 1 ) );
        wait 1;
    }
}

// ---- forbidden places ---------------------------------------------------------------------------

// Zones that hurt, and behind them zones that kill, as in the side streets before the church. The mission does it to player one, whoever is
// in them: he went down where he lay, and the one who had to turn back felt nothing (READ). So they get another name before the mission
// looks for them, and it happens here to the one who is there. The mission switches some of them on and off, by a name they keep.
take_zones( name )
{
    zones = getentarray( name, "targetname" );

    foreach ( zone in zones )
        zone.targetname = "cw3_" + name;

    return zones;
}

// self: a zone. Both may be in it, and the word "trigger" tells of one of them only. While one of the two lies on the ground it hurts nobody:
// whoever comes to help him up has done nothing wrong, and with both down the mission is over.
hurts_who_is_in_it()
{
    level endon( "cw3_over" );

    for ( ;; )
    {
        self waittill( "trigger" );
        maps\_utility::script_delay();

        if ( is_up( level.player ) && is_up( level.player2 ) )
        {
            foreach ( player in level.players )
            {
                if ( player istouching( self ) )
                    player dodamage( 50, player.origin + anglestoforward( player.angles ) );
            }
        }

        wait 1;
    }
}

// self: a zone
kills_who_walks_in()
{
    level endon( "cw3_over" );
    self waittill( "trigger", who );
    maps\_utility::script_delay();
    who disableinvulnerability();
    who kill();
}

// ---- stealth ------------------------------------------------------------------------------------

// Where the mission makes the enemies overlook player one, they overlook player two as well. Its hiding places work for the one
// who is in them.
ignored()
{
    level endon( "cw3_over" );
    two = level.player2;
    places = getentarray( "player_ignore_trigger", "targetname" );

    for ( ;; )
    {
        wait 0.1;

        if ( !is_up( level.player ) || !is_up( two ) )
            continue; // who is down is ignored anyway

        hidden = level.player.ignoreme;

        if ( !hidden && !common_scripts\utility::flag( "_stealth_spotted" ) )
        {
            foreach ( place in places )
            {
                if ( isdefined( place ) && two istouching( place ) )
                    hidden = 1;
            }
        }

        if ( two.ignoreme != hidden )
            two.ignoreme = hidden;
    }
}

// Soap wants the sniper on the roof dead. The mission waits until player one has aimed at him for a moment: then a friend stabs the man, and
// the attack begins. A shot before that counts as being discovered, and player one dies for it. Player two hears the same order and has the
// same rifle, so his aim counts too. The friend comes for player one only; player two shoots the man himself.
rooftop_sniper()
{
    level endon( "cw3_over" );
    wait_for( "pre_courtyard_ally_clean_up" );
    level endon( "kill_sniper_nag_lines" );
    level endon( "_stealth_spotted" ); // discovered: the attack begins without this

    while ( !isdefined( level.victim_roof ) )
        wait 0.1;

    sniper = level.victim_roof;

    while ( isalive( sniper ) && !( sniper holds( "weapon_binocular" ) ) )
        wait 0.1; // he walks to his place

    wait 1.3; // now Soap gives the order
    aims = 0;

    while ( isalive( sniper ) && aims < 12 )
    {
        wait 0.05;

        if ( is_up( level.player2 ) && level.player2 maps\_utility::isads() && level.player2 maps\_utility::player_looking_at( sniper geteye(), 0.9 ) )
            aims++;
        else
            aims = 0;
    }

    if ( !isdefined( level.attacker ) )
        level.attacker = spawnstruct(); // the friend: the mission gives him a name later on, whether he came or not

    say( "has the sniper on the roof" );
    common_scripts\utility::flag_set( "kill_sniper_nag_lines" );
}

// self: a soldier
holds( model )
{
    for ( i = 0; i < self getattachsize(); i++ )
    {
        if ( self getattachmodelname( i ) == model )
            return 1;
    }

    return 0;
}

// The mission waits at the end of the apartments until player one has picked up a loud gun.
loud_gun()
{
    level endon( "cw3_over" );
    wait_for( "start_apartments" );

    while ( !common_scripts\utility::flag( "start_apartment_fight" ) )
    {
        wait 0.5;

        if ( !is_up( level.player2 ) )
            continue;

        gun = level.player2 getcurrentprimaryweapon();

        if ( isdefined( gun ) && gun != "none" && !issubstr( gun, "silence" ) )
            level notify( "nonsilenced_weapon_pickup" );
    }
}

// The square: whoever takes the rocket launcher has a rocket until the armoured car is destroyed.
rockets()
{
    level endon( "cw3_over" );
    wait_for( "player_take_out_btr" );
    two = level.player2;

    while ( !common_scripts\utility::flag( "btr_dead_now" ) )
    {
        wait 0.2;
        gun = two getcurrentprimaryweapon();

        if ( !isdefined( gun ) || !issubstr( gun, "rpg" ) )
            continue;

        if ( !common_scripts\utility::flag( "player_has_rpg" ) )
        {
            common_scripts\utility::flag_set( "player_has_rpg" ); // ends the reminders to fetch one
            say( "has the rocket launcher" );
        }

        if ( two getweaponammostock( gun ) < 1 )
            two setweaponammostock( gun, 1 );
    }
}
