// Blood Brothers (prague_escape): what this mission needs so that two can play it to the end.
//
// The general part (body, weapons, a place beside player one, revive) is maps\_cw3, which calls main() below in the first
// frame, before the mission's _load. Everything here runs beside the mission's own scripts; none of them is changed.
// Both PCs run this in the same step: nothing in here may depend on which PC it is. How the mission goes, and what was and
// was not seen in the game: docs/missions/PRAGUE_ESCAPE.md.
//
// Player one has the rifle in the tower and carries Soap. Player two is the second sniper, then the armed escort. In five
// scenes he walks about beside player one; the others and the memories at the end are seen by both through player one's eyes.

main()
{
    maps\_cw3::can_begin_at( "medic", "soap_on_table" );

    level.player maps\_cw3::body( "body_price_europe_assault_cc", "head_prague_civ_hero_male_a" );
    level.player2 maps\_cw3::body( "body_tf141_assault_a", "head_prague_civ_hero_male_c" );
    level.coop_incap_weapon = "p99"; // a downed player's pistol; the usual one is not loaded here
    precacheitem( "rsass_hybrid_silenced" ); // the second sniper's rifle
    level.cw3_kill_zones = take_zones( "soap_carry_death_trig" );
    level.cw3_grenade_zones = take_zones( "soap_carry_grenade_death_trig" );
    level.cw3_fire_zones = take_zones( "soap_carry_damage_trig" );
    level thread run();
}

run()
{
    level endon( "cw3_over" );
    level waittill( "load_finished" );
    level thread scene_rigs();
    level thread ignored();
    level thread keeps_revive();
    level thread tower();
    level thread at_the_rifle();
    level thread under_the_scaffold();
    level thread escort();
    level thread soap_is_waiting();
    level thread last_scenes();
    level thread free_in_the_bar();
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

starts_at( first, second )
{
    return level.start_point == first || level.start_point == second;
}

// ---- scenes -------------------------------------------------------------------------------------

// maps\_cw3 shows player two a scene when player one hangs on level.player_arms. This mission makes new hands for each scene
// and tells nobody. They are found by their model and by player one hanging on them.
scene_rigs()
{
    level endon( "cw3_over" );

    for ( ;; )
    {
        wait 0.1;

        if ( !level.player islinked() || carries_player_one( level.player_arms ) )
            continue;

        foreach ( thing in getentarray( "script_model", "classname" ) )
        {
            if ( isdefined( thing.model ) && issubstr( thing.model, "viewhands_player" ) && carries_player_one( thing ) )
            {
                level.player_arms = thing;
                break;
            }
        }
    }
}

carries_player_one( rig )
{
    return isdefined( rig ) && distance( rig gettagorigin( "tag_player" ), level.player.origin ) < 48;
}

// Where the mission makes the enemies overlook player one, they overlook player two as well.
ignored()
{
    level endon( "cw3_over" );

    for ( ;; )
    {
        wait 0.1;

        if ( is_up( level.player ) && is_up( level.player2 ) && level.player2.ignoreme != level.player.ignoreme )
            level.player2.ignoreme = level.player.ignoreme;
    }
}

// ---- revive -------------------------------------------------------------------------------------

// Going down instead of dying hangs on the death shield. The mission takes player one's away after Soap's cough.
keeps_revive()
{
    level endon( "cw3_over" );

    for ( ;; )
    {
        wait 0.5;

        if ( !common_scripts\utility::flag( "laststand_on" ) )
            continue;

        foreach ( player in level.players )
        {
            if ( is_up( player ) && player maps\_utility::ent_flag( "laststand_proc_running" ) )
                player enabledeathshield( 1 );
        }
    }
}

// ---- the tower ----------------------------------------------------------------------------------

// There is one rifle on its stand, for player one. Player two gets one in his hands and looks through it from the start; he can
// fire when player one has opened fire, as the mission counts only player one's first shot.
tower()
{
    level endon( "cw3_over" );
    two = level.player2;

    if ( !starts_at( "default", "sniper" ) )
        return;

    wait 11; // until maps\_cw3 no longer gives him what player one has

    while ( isdefined( two.cw3_held ) || !is_up( two ) )
        wait 0.1;

    two takeallweapons();
    two giveweapon( "rsass_hybrid_silenced" );
    two givemaxammo( "rsass_hybrid_silenced" );
    two allowfire( 0 );
    two maps\_cw3::raise_weapon( "rsass_hybrid_silenced" );
    say( "is the second sniper" );
    wait_for( "balcony_player_fired" );
    two allowfire( 1 );
    say( "may fire" );
}

// On the rifle player one is not tied to anything, so maps\_cw3 would put player two beside him. The only free floor there lies behind a
// wall and at the edge of a shaft 400 deep, and player one can't leave the rifle to help him up. So he keeps player one's place, looks
// and shoots from there and can't be hurt, until the next scene has player one.
at_the_rifle()
{
    level endon( "cw3_over" );
    two = level.player2;
    gun = getent( "bell_tower_sniper_rifle", "targetname" );

    if ( !starts_at( "default", "sniper" ) )
        return;

    while ( isdefined( gun ) && !isdefined( gun getturretowner() ) )
        wait 0.05;

    if ( !isdefined( gun ) || !isalive( two ) )
        return;

    two.cw3_own_way = 1;
    two maps\_cw3::join_ride( level.player );
    two enableinvulnerability();

    while ( !( level.player islinked() ) )
    {
        wait 0.05;
        two holds_a_gun();
    }

    wait 0.6; // by then he is where the scene wants him, as in maps\_cw3
    two maps\_cw3::join_ride( level.player );
    two.cw3_own_way = undefined;
}

// self: player two, asked again and again. His PC chooses the weapon in his hands and can undo a switch from here. maps\_cw3 mends that,
// but not while he goes his own way, as in the tower and beside Soap.
holds_a_gun()
{
    if ( !is_up( self ) || self getcurrentweapon() != "none" )
    {
        self.cw3_empty_since = undefined;
        return;
    }

    if ( !isdefined( self.cw3_empty_since ) )
        self.cw3_empty_since = gettime();

    if ( gettime() - self.cw3_empty_since < 1000 )
        return;

    self.cw3_empty_since = undefined;
    self maps\_cw3::raise_weapon( "none" ); // his first gun
}

// ---- Soap is carried ----------------------------------------------------------------------------

// While player one carries Soap he hangs on the hands of the mission all the way and can't shoot. Player two walks free with a
// rifle and keeps the way clear.
escort()
{
    level endon( "cw3_over" );

    while ( !isdefined( level.m_carry_rig ) )
        wait 0.1;

    two = level.player2;

    if ( !is_up( two ) && isalive( two ) )
        two maps\_laststand::player_laststand_revive_self();

    two.is_controlling_uav = 1; // maps\_cw3 leaves him alone: he must not hang on player one
    walks = !isdefined( two.cw3_ride ) && !( two islinked() ); // about under the scaffold: he stays where he is

    if ( isdefined( two.cw3_ride ) )
        two maps\_cw3::leave_ride();

    two unlink();

    if ( !walks || distance( two.origin, level.player.origin ) > 700 )
        two stand_beside( level.player );

    two maps\_cw3::hold();
    two maps\_cw3::release();
    two allowfire( 1 );
    two takeallweapons();
    two maps\_cw3::same_hands();
    two giveweapon( "m4m203_reflex" );
    two givemaxammo( "m4m203_reflex" );
    two giveweapon( "deserteagle" );
    two givemaxammo( "deserteagle" );
    two giveweapon( "fraggrenade" );
    two maps\_cw3::raise_weapon( "m4m203_reflex" );
    say( "is the escort" );
    level thread zones();
    level thread only_player_one();
    away = 0;
    down = 0;

    while ( !common_scripts\utility::flag( "event_soap_carry_done" ) )
    {
        wait 0.1;

        if ( !isalive( two ) )
            continue;

        // The hands player one hangs on are for his own eyes: beside his body they would float in the air. The mission shows them to
        // all again after Soap's cough; maps\_cw3 does when player two looks through them himself. For the cough it takes other hands at
        // the same place, and level.player_arms stays with the first ones.
        if ( level.player islinked() )
        {
            two does_not_see( level.player_arms );
            two does_not_see( level.m_cough_rig );
        }

        // At the cough the mission takes the guns of both players (enableplayerweapons) and gives them back when Soap lies behind the
        // dumpster. Player two needs his in between. Player one has none all the way, but whoever is helped up gets his gun back.
        if ( is_up( level.player ) && is_up( two ) )
        {
            two enableweapons();

            if ( level.player islinked() )
                level.player disableweapons();
        }

        two holds_a_gun();

        // player one has no free hand to revive him
        if ( is_up( two ) )
            down = 0;
        else
            down += 0.1;

        if ( down >= 5 )
        {
            down = 0;
            two maps\_laststand::player_laststand_revive_self();
            say( "gets up by himself" );
        }

        // he may not run far ahead
        if ( distance( two.origin, level.player.origin ) > 700 )
            away += 0.1;
        else
            away = 0;

        if ( away >= 3 )
        {
            away = 0;
            two stand_beside( level.player );
            say( "was too far from player one" );
        }
    }

    two.is_controlling_uav = undefined;
    say( "the escort is over" );
}

does_not_see( hands )
{
    if ( !isdefined( hands ) )
        return;

    hands hideonclient( self );
    hands.cw3_unseen = 1;
}

// self goes behind or beside the other one, who hangs on something. maps\_cw3::move_beside wants him on his own feet.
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

// The zones beside the way shoot at player one whoever walks into them. They get another name before the mission looks for them,
// and only player one sets them off.
take_zones( name )
{
    zones = getentarray( name, "targetname" );

    foreach ( zone in zones )
        zone.targetname = "cw3_" + name;

    return zones;
}

zones()
{
    level endon( "cw3_over" );
    level endon( "event_soap_carry_done" );
    killer = spawnstruct();
    killer thread maps\prague_escape_soap_carry::soap_carry_kill_trig_think();
    grenade = spawnstruct();
    grenade thread maps\prague_escape_soap_carry::soap_carry_grenade_damage_trig_think();
    shots = spawnstruct();
    shots thread maps\prague_escape_soap_carry::soap_carry_damage_trig_think();

    for ( ;; )
    {
        wait 0.1;

        if ( is_in( level.cw3_kill_zones ) )
            killer notify( "trigger", level.player );

        if ( is_in( level.cw3_grenade_zones ) )
            grenade notify( "trigger", level.player );

        if ( is_in( level.cw3_fire_zones ) )
            shots notify( "trigger", level.player );
    }
}

is_in( zones )
{
    foreach ( zone in zones )
    {
        if ( isdefined( zone ) && level.player istouching( zone ) )
            return 1;
    }

    return 0;
}

// Three places of the way start player one's cough scene, the hole in the wall and the end of the way, the last one also shuts the house
// behind it. The mission takes any player for that, and with player two ahead player one stood outside for good. A fourth shoots at player
// one once a second after the smoke. So they are off until player one stands there himself. They keep their names, because the mission goes
// on at once when it does not find one. soap_carry_rpg_fired is none of them: only Price sets it off.
only_player_one()
{
    level endon( "cw3_over" );
    level endon( "event_soap_carry_done" );
    places = [];
    places[0] = place( "trig_price_throw_smoke", ( 18030, 13909, 0 ), ( 18909, 14201, 0 ) );
    places[1] = place( "trig_price_blows_hole_in_wall", ( 18752, 14272, 0 ), ( 19536, 14848, 0 ) );
    places[2] = place( "trig_set_down_soap", ( 20114, 15078, 0 ), ( 20174, 15254, 0 ) );
    places[3] = place( "soap_carry_after_smoke_trig", ( 17840, 13920, 0 ), ( 19152, 15232, 0 ) );

    for ( ;; )
    {
        foreach ( place in places )
        {
            if ( !isdefined( place.zone ) )
                continue; // used up

            if ( isdefined( place.zone.trigger_off ) && !isdefined( place.off ) )
                continue; // the mission itself has it off for now

            if ( place is_place_of( level.player ) )
            {
                if ( isdefined( place.off ) )
                    place.zone common_scripts\utility::trigger_on();

                place.off = undefined;
            }
            else if ( !isdefined( place.off ) )
            {
                place.zone common_scripts\utility::trigger_off();
                place.off = 1;
            }
        }

        wait 0.05;
    }
}

// low, high: the corners of the zone in the level file.
place( name, low, high )
{
    place = spawnstruct();
    place.zone = getent( name, "targetname" );
    place.low = low;
    place.high = high;
    return place;
}

// A player is 30 wide and touches the zone with his side.
is_place_of( player )
{
    at = player.origin;
    return at[0] > self.low[0] - 15 && at[0] < self.high[0] + 15 && at[1] > self.low[1] - 15 && at[1] < self.high[1] + 15;
}

// ---- Soap is waiting ------------------------------------------------------------------------------

// The mission fails when player one is too far from Soap for about 17 seconds, and when he is not in the bar 20 seconds after Soap was put
// on the table there. It does not know that he may lie on the ground. So the first clock stands still while he does, and from the
// moment Soap is carried to the bar he gets up by himself. A checkpoint made in the last seconds of a clock would fail each time it is
// loaded: none is made while one runs. The mission stops the first clock several times (end_fail_monitor) and leaves its flag as it is.
soap_is_waiting()
{
    level endon( "cw3_over" );

    while ( !common_scripts\utility::flag_exist( "soap_on_table" ) || !common_scripts\utility::flag_exist( "outof_range" ) )
        wait 0.1;

    level thread first_clock_stops();
    one = level.player;
    down = 0;
    inside = 0;

    while ( !common_scripts\utility::flag( "FLAG_soap_death_started" ) )
    {
        wait 0.1;
        runs = common_scripts\utility::flag( "outof_range" );

        if ( !runs )
            level.cw3_clock_stopped = undefined; // the next time it is a new clock
        else if ( isdefined( level.cw3_clock_stopped ) )
            runs = 0;

        if ( common_scripts\utility::flag( "soap_on_table" ) )
        {
            if ( inside > 0 || one istouching( getent( "soap_death_mission_fail_trigger", "targetname" ) ) )
                inside += 0.1;

            if ( inside == 0 || inside > 8 ) // in the bar he has 20 seconds more to get to the table
                runs = 1;
        }

        level.cansave = 1 - runs;

        if ( !isalive( one ) || is_up( one ) )
        {
            down = 0;
            continue;
        }

        down += 0.1;
        level notify( "in_range" ); // ends the clock for the distance; the next one begins after he was near again

        if ( down >= 5 && common_scripts\utility::flag( "soap_pickedup" ) )
        {
            down = 0;
            one maps\_laststand::player_laststand_revive_self();
            say( "player one gets up by himself, Soap is waiting" );
        }
    }

    level.cansave = 1;
}

first_clock_stops()
{
    level endon( "cw3_over" );
    level endon( "FLAG_soap_death_started" );

    for ( ;; )
    {
        level waittill( "end_fail_monitor" );
        level.cw3_clock_stopped = 1;
    }
}

// ---- from Soap's death to the end ---------------------------------------------------------------

// These scenes hurt player one so badly that he would go down. Nobody goes down from here on; the shield keeps both alive, as
// the mission has it for player one.
last_scenes()
{
    level endon( "cw3_over" );
    late = starts_at( "to_cellar", "flashback_sniper" ) || starts_at( "flashback_nuke", "flashback_airport" ) || level.start_point == "outro";

    if ( !late )
        wait_for( "FLAG_soap_death_started" );

    foreach ( player in level.players )
    {
        if ( isalive( player ) && !is_up( player ) )
            player maps\_laststand::player_laststand_revive_self();
    }

    common_scripts\utility::flag_clear( "laststand_on" );
    level thread shields();
    level thread in_the_garage();
    level thread in_the_cellar();
    say( "nobody goes down any more" );

    if ( !late )
        wait_for( "player_opened_door" );

    level thread guns_as_player_one();
    level thread black_for_both();
}

shields()
{
    level endon( "cw3_over" );

    for ( ;; )
    {
        wait 0.1;

        foreach ( player in level.players )
            player enabledeathshield( 1 );
    }
}

// Some scenes are player one's alone. In the bar Soap dies, and behind the door Price hits him. Player two walks about in them, looks at them from
// where he likes, and player one sees him. (Tied to player one's hands he had an arm in his face: OBSERVED by the owner, 2026-12-24.)
free_in_the_bar()
{
    level endon( "cw3_over" );

    if ( starts_at( "flashback_sniper", "flashback_nuke" ) || starts_at( "flashback_airport", "outro" ) )
        return;

    if ( level.start_point != "to_cellar" )
    {
        wait_for( "FLAG_soap_death_started" );
        level.player2 runs_around( getent( "trigger_in_safehouse", "targetname" ) );
    }

    wait_for( "player_opened_door" );
    level.player2 runs_around();
}

// The airport: Makarov shoots player one in the garage, 41 seconds. Player one comes from the desert, far away. The scene ends when the mission
// says so and at no other moment: in the same step player one hangs on the next hands, which crawl to the lift, and there maps\_cw3 gives player
// two his seat again. Until he has it he stays unarmed and safe.
in_the_garage()
{
    level endon( "cw3_over" );
    two = level.player2;
    wait_for( "start_betray_me_scene" );
    wait_for_scene_at( ( 4220, 5780, -240 ) );
    two starts_walking();

    while ( !common_scripts\utility::flag( "FLAG_betray_me_scene_finished" ) )
    {
        two keeps_walking( 700, 3 );
        wait 0.1;
    }

    two done_walking();
    two.is_controlling_uav = undefined;
}

// Under the scaffold: player one lies on his back, Soap is hurt, Price comes, 22 seconds. Player one never gets up: he hangs on the same hands
// until he has Soap on his shoulder. So player two walks about until escort() gives him his guns. A tank drives past 650 units away: he
// has to stay near.
under_the_scaffold()
{
    level endon( "cw3_over" );
    two = level.player2;
    wait_for( "scaffold_use_limp_a" );
    wait_for_scene_at( ( 15465, 11845, -80 ) );

    if ( isalive( two ) && !is_up( two ) )
        two maps\_laststand::player_laststand_revive_self();

    two starts_walking();

    while ( !isdefined( level.m_carry_rig ) )
    {
        two keeps_walking( 250, 1 );
        wait 0.05; // every step: one second after he was helped up the game gives him his guns and makes him mortal
    }

    two done_walking(); // nothing else: escort() may have been here in this very step
}

// The last scene, 14 seconds: Price holds the pistol to player one's head, in the cellar below the bar. The mission ends with it. He stays in the
// cellar: the bar upstairs is full of places that did their work long ago.
in_the_cellar()
{
    level endon( "cw3_over" );
    two = level.player2;
    wait_for( "begin_outro_anim" );
    wait_for_scene_at( ( 26330, 18680, -220 ) );
    two starts_walking();

    for ( ;; )
    {
        two keeps_walking( 400, 1 );
        wait 0.1;
    }
}

// The mission sets its flag first and moves player one after it. He may already be near, then he is moved one step later.
wait_for_scene_at( spot )
{
    while ( !( level.player islinked() ) || distance( level.player.origin, spot ) > 300 )
        wait 0.05;

    wait 0.1;
}

// self: player two, until player one is on his own feet again or somewhere else altogether. room: whose door shuts now, he has to be in it.
//
// Either of them can lay Soap on the table, and the mission calls out before it pulls player one there, a quarter of a second later. Asked at
// once, a player two at the table was too far from the place player one was just leaving, and was put back to it, in front of the shut door.
runs_around( room )
{
    level endon( "cw3_over" );
    one = level.player;
    outside = isdefined( room ) && !( self istouching( room ) );

    if ( outside || distance( self.origin, one.origin ) > 700 )
    {
        self.is_controlling_uav = 1;
        self enableinvulnerability();

        if ( is_up( self ) )
            self disableweapons();

        wait 0.4;
    }

    if ( outside )
        self starts_walking();
    else
        self starts_walking( 700 );

    began = one.origin;
    tied = 0;
    time = 0;

    for ( ;; )
    {
        wait 0.1;
        time += 0.1;

        if ( time < 1 ) // the scene pulls him to its place, wherever he was
            began = one.origin;

        if ( distance( one.origin, began ) > 1000 )
            break;

        if ( one islinked() )
            tied = 1;
        else if ( tied || time > 3 )
            break;

        self keeps_walking( 700, 3 );
    }

    self done_walking();
    self enableweapons();
    self disableinvulnerability();
    self.is_controlling_uav = undefined;
}

// self: player two leaves the scene and walks about in it. He is put beside player one: always, or only when he is farther away than this.
starts_walking( far )
{
    self.is_controlling_uav = 1; // maps\_cw3 leaves him alone: no seat in the scene

    if ( isdefined( self.cw3_ride ) )
        self maps\_cw3::leave_ride();

    self notify( "cw3_let_go" ); // out of a scene maps\_cw3::stays_held would take his guns for good. The mark cw3_held stays as it is

    while ( isalive( self ) && !is_up( self ) )
        wait 0.05; // last_scenes() helps him up

    if ( !isdefined( far ) || distance( self.origin, level.player.origin ) > far )
        self stand_beside( level.player );

    self.cw3_walks_from = self.origin;
    self.cw3_one_was = level.player.origin;
    self.cw3_far_since = undefined;
    self freezecontrols( 0 );
    self thread maps\_cw3::words( "You can walk around. Your partner sees you." );
    self.cw3_told = gettime();
    say( "walks about in the scene" );
}

// self: player two, asked again and again. His gun stays down: a shot at Price would end the mission. When he is too far away for so many
// seconds he is put back to where he began.
keeps_walking( far, seconds )
{
    self disableweapons();
    self enableinvulnerability();
    self does_not_see( level.player_arms ); // made for player one's eyes. The mission shows them to all a moment after the beginning

    // A scene pulls player one to his place in its first moments. Under the scaffold that was the spot where player two had just been put: he looked
    // out of player one's body (OBSERVED, run 2026-12-24-21-35-49).
    if ( isdefined( self.cw3_told ) && distance( self.origin, level.player.origin ) < 40 && distance( level.player.origin, self.cw3_one_was ) > 40 )
    {
        self stand_beside( level.player );
        self.cw3_walks_from = self.origin;
        self.cw3_one_was = level.player.origin;
    }

    if ( isdefined( self.cw3_told ) && gettime() - self.cw3_told >= 5000 )
    {
        self.cw3_told = undefined;
        self maps\_cw3::no_words();
    }

    if ( distance( self.origin, level.player.origin ) <= far )
        self.cw3_far_since = undefined;
    else if ( !isdefined( self.cw3_far_since ) )
        self.cw3_far_since = gettime();
    else if ( gettime() - self.cw3_far_since >= seconds * 1000 )
    {
        self.cw3_far_since = undefined;
        self maps\_cw3::set_down( self.cw3_walks_from );
    }
}

done_walking()
{
    self.cw3_walks_from = undefined;
    self.cw3_told = undefined;
    self maps\_cw3::no_words();
    say( "the scene is over" );
}

// In the memories player one has no gun until the airport. The same for player two; the mark cw3_held keeps maps\_cw3 from
// finding his hands empty.
guns_as_player_one()
{
    level endon( "cw3_over" );
    two = level.player2;
    armed = 1;

    for ( ;; )
    {
        wait 0.1;

        if ( level.player getweaponslistprimaries().size == 0 )
        {
            if ( two getweaponslistall().size > 0 )
                two takeallweapons();

            two.cw3_held = 1;
            armed = 0;
            continue;
        }

        if ( armed || isdefined( two.cw3_ride ) || isdefined( two.cw3_walks_from ) )
            continue;

        armed = 1;
        two maps\_cw3::release();
        two maps\_cw3::same_hands();
        two maps\_cw3::same_weapons( level.player );
        two maps\_cw3::raise_weapon( "none" );
        say( "is armed again, " + two getweaponslistprimaries().size + " guns" );
    }
}

// In the airport the mission makes only player one's screen black while it moves the lift and the hands. Player two shares that scene.
black_for_both()
{
    level endon( "cw3_over" );
    black = undefined;
    seen = 0;

    for ( ;; )
    {
        wait 0.05;
        alpha = 0;

        if ( isdefined( level.black_overlay ) && isdefined( level.player2.cw3_ride ) )
            alpha = level.black_overlay.alpha;

        if ( alpha == seen )
            continue;

        if ( !isdefined( black ) )
        {
            black = maps\_hud_util::create_client_overlay( "black", 0, level.player2 );
            black.sort = -1;
        }

        seen = alpha;
        black fadeovertime( 0.5 );
        black.alpha = alpha;
    }
}
