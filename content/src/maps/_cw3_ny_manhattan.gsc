// Black Tuesday (sp_ny_manhattan): what this mission needs so that two can play it to the end.
//
// The general part (body, weapons, a place beside player one, revive) is maps\_cw3, which calls main() below in the first
// frame, before the mission's _load. Everything here runs beside the mission's own scripts; none of them is changed.
// Both PCs run this in the same step: nothing in here may depend on which PC it is. Table of the start points and what was
// seen working: docs/missions/BLACK-TUESDAY.md.
//
// The numbers of places are world coordinates of the mission's own zones.

main()
{
    maps\_cw3::can_begin_at( "15 broad", "obj_follow_through_buildings_given" );
    maps\_cw3::can_begin_at( "stock exchange", "obj_follow_to_roof_given" );
    maps\_cw3::can_begin_at( "jammer", "obj_jammer_given" );
    maps\_cw3::can_begin_at( "hind ride", "entering_hind" );

    level.no_friendly_fire_penalty = 1; // the mission counts hits on friends for player one only; Spec Ops switches it off too
    remove_backtrack_zones();
    take_zone( "backtrack_warn" ); // "turn around": the mission tells player one, also when the other one has run ahead. This zone tells nobody now, and nothing happens to who goes there. On the roof nobody_leaves_the_roof() raises the flag
    level.cw3_street = take_zone( "broad_player_kill" );
    level.cw3_burn = take_zone( "thermite_burn" );
    level.cw3_collapse = take_zone( "jammer_destruct_kill" );

    level thread run();
}

run()
{
    level endon( "cw3_over" );
    level waittill( "load_finished" );
    same_hints();
    crash();

    if ( level.start_point == "intro" || level.start_point == "default" )
        level thread opening();

    maps\_utility::array_spawn_function_targetname( "tiff_guys", ::pick_an_enemy );

    foreach ( player in level.players )
    {
        player thread street_fire();
        player thread thermite_burns();
    }

    level thread helicopters();
    level thread won_is_won();
    level thread tower_falls();
    level thread refill_flashbangs();
    level thread refill_grenade_launcher();
    level thread charge();
    level thread drone();
    level thread jump_aboard();
    level thread ride();
    level thread finale();

    // The points of no return, with the middle of each zone. Whoever is far behind then is brought along. The first two are for the street, which
    // is 4500 units long: 3000 away from a player one who stands still _cw3 would take player two back to him, again and again.
    level thread gather( "start_banker_massacre", ( -4328, -540, -56 ), 1500, 1 );
    level thread gather( "broad_squad_moveup", ( -4300, 500, -64 ), 1500, 1 );
    level thread gather( "15_broad_breach_go", ( -3396, -1380, 112 ), 900 );
    level thread gather( "flashbang_start", ( -2296, -1640, 20 ), 900 );
    level thread gather( "tiff_hummer_spawn", ( -956, -2756, 0 ), 1200 );
    level thread gather( "give_xm25", ( -424, 1696, -24 ), 1000 );
    level thread gather( "skip_paw", ( -336, 2144, 100 ), 1000 );
    level thread gather( "dialog_head_up_top", ( -2424, 2655, 170 ), 1000 );
    level thread gather( "dialog_second_tier", ( -1976, 2748, 1322 ), 500 );
    level thread gather( "thermite_planted", ( -2100, 1500, 1552 ), 600 );
}

say( text )
{
    maps\_cw3::say( text );
}

// ---- before the mission starts -------------------------------------------------------------------

// Zones behind the players that fail the mission as soon as anybody walks back into them: also the one who is still on his way.
remove_backtrack_zones()
{
    foreach ( zone in getentarray( "player_backtracked", "targetname" ) )
        zone delete();
}

// Zones that hurt player one, whoever stands in them. The zone gets another name, so the mission never sees anybody in it, and
// the functions below hurt the one who is really there.
take_zone( name )
{
    if ( !common_scripts\utility::flag_exist( name ) )
        common_scripts\utility::flag_init( name ); // the mission goes on asking for it

    foreach ( zone in getentarray( "trigger_multiple_flag_set_touching", "classname" ) )
    {
        if ( isdefined( zone.script_flag ) && zone.script_flag == name )
        {
            zone.script_flag = "cw3_" + name;
            return zone;
        }
    }

    say( "zone " + name + " not found" );
    return undefined;
}

// The crashed Humvee and its dead soldier get their pose only in the intro. With every other start point he stands in the air with
// spread arms, and the car stands somewhere else. Pale blocks that belong to the map and not to the car, hidden inside it otherwise,
// then hang in the air without it. This is what the intro does with both; the wreck is as it is at its end. What the intro hides is
// hidden too.
crash()
{
    man = getent( "humvee_deadguy", "targetname" );
    wreck = getent( "intro_humvee", "targetname" );
    place = getent( "sewer_exit_scripted_node", "targetname" );

    if ( level.start_point == "intro" || level.start_point == "default" || !isdefined( place ) )
        return;

    if ( isdefined( wreck ) )
    {
        wreck.animname = "intro_humvee";
        wreck maps\_utility::assign_animtree();
        place maps\_anim::anim_last_frame_solo( wreck, "ny_intro" );
    }

    foreach ( name in [ "intro_knife", "intro_m4" ] )
    {
        thing = getent( name, "targetname" );

        if ( isdefined( thing ) )
            thing hide(); // they hang in the air: the knife over a car near the start, the rifle over the street
    }

    if ( !isdefined( man ) )
        return;

    man.animname = "humvee_deadguy";
    man maps\_utility::assign_animtree();
    man attach( "head_rangers_b", "" );
    place thread maps\_anim::anim_first_frame_solo( man, "dead_idle" );
}

// ---- the opening -----------------------------------------------------------------------------------

// The 46 seconds in and beside the crashed car, for two: with Host, after the Prologue and with Switch. Seen in the real game.
// opening = 0 on the host's PC (src/launch.c) begins on the street instead.
//
// Player two has the driver's seat. The dead soldier sits there, so player two alone does not see him. He looks around as he likes:
// Sandman cuts himself loose above him, player one climbs past behind him and out of the upper door, where the sky is. Player one's
// scene ends on the street behind the car, which nobody sees from inside. So shortly after player one's jump he is out there too,
// where maps\_cw3 puts him in the end anyway. All places and times are out of the mission's animations.
opening()
{
    level endon( "cw3_over" );
    two = level.player2;
    man = getent( "humvee_deadguy", "targetname" );
    two.cw3_ride = "opening";
    two.cw3_own_way = 1; // only this function moves him
    two maps\_cw3::hold();
    two setstance( "stand" );
    two allowcrouch( 0 ); // his eyes would go down with him
    two allowprone( 0 );
    seat = common_scripts\utility::spawn_tag_origin();
    two look_from( seat, ( -4258.5, -3627, -96 ), ( -68, -30, 0 ), 85, 60 ); // at Sandman's face; the upper door is in the same picture

    if ( isdefined( man ) )
        man hideonclient( two );

    say( "player two sits in the crashed car" );
    level thread skip_key();
    wait 0.05; // not before: at the end of the step in which the level loads, _load writes its list of all start points into this setting
    setdvar( "start", "manhattan skip briefing" ); // from here on every new start of this level begins on the street: after the key below and after a failure
    common_scripts\utility::flag_wait( "obj_follow_to_hind_given" );
    wait 0.6; // the mission shows them to everybody after 0.5
    level.player_legs hideonclient( two ); // legs without a body; they stay in the car when player one is long out of it
    level.player_arms waittillmatch( "single anim", "start_missiles" );
    wait 12.3; // player one lands on the street after 11, Sandman jumps down after 13.4
    black = maps\_hud_util::create_client_overlay( "black", 0, two );
    black fadeovertime( 0.3 );
    black.alpha = 1;
    wait 0.35;
    two look_from( seat, ( -4129, -3612, -56 ), ( 5, 165, 0 ), 60, 45 );

    if ( isdefined( man ) )
        man showonclient( two );

    say( "player two is out of the car" );
    wait 0.1;
    black fadeovertime( 0.6 );
    black.alpha = 0;
    common_scripts\utility::flag_wait( "out_of_sewer" ); // player one is free
    level notify( "cw3_opening_over" );
    black destroy();

    foreach ( player in level.players )
        player maps\_cw3::no_words();

    two allowcrouch( 1 );
    two allowprone( 1 );
    two unlink();
    seat delete();
    two.cw3_own_way = undefined; // maps\_cw3 puts him beside player one now and gives him his weapons
    say( "the opening is over" );
}

// self: player two. His eyes go to this place, 60 units above his feet. He turns all the way round, up and down as far as given.
look_from( seat, eye, look, up, down )
{
    self unlink();
    seat.origin = eye - ( 0, 0, 60 );
    seat.angles = ( 0, look[1], 0 );
    self maps\_cw3::set_down( seat.origin );
    self setplayerangles( look );
    self playerlinktodelta( seat, "tag_origin", 1, 180, 180, up, down );
    self freezecontrols( 0 ); // tied he can't walk, and maps\_cw3 keeps his weapon away
}

// Both hold the use key for a second: the level starts again, on the street. One alone changes nothing. The key arrives here also
// while the mission has frozen player one (the exe, 11FE37).
skip_key()
{
    level endon( "cw3_over" );
    level endon( "cw3_opening_over" );
    steps = 0;
    told = gettime() + 20000;

    while ( steps < 20 )
    {
        wait 0.05;
        waittillframeend; // whoever holds melee too has the jump key of maps\_cw3 on the same line: the last one to write counts
        holding = 0;

        foreach ( player in level.players )
        {
            if ( player usebuttonpressed() )
                holding += 1;
        }

        if ( holding == 2 )
            steps += 1;
        else
            steps = 0;

        foreach ( player in level.players )
            player skip_line( holding, gettime() < told );
    }

    level thread skip_opening(); // by itself: the opening may end while it waits, and that ends this function
}

skip_line( holding, told )
{
    if ( holding == 2 )
        self maps\_cw3::words( "Skipping the opening" );
    else if ( holding == 1 && self usebuttonpressed() )
        self maps\_cw3::words( "Waiting for your partner to hold ^3[{+activate}]^7 too" );
    else if ( holding == 1 )
        self maps\_cw3::words( "Your partner wants to skip this: hold ^3[{+activate}]^7 too" );
    else if ( told )
        self maps\_cw3::words( "Both hold ^3[{+activate}]^7 to skip" );
    else
    {
        self maps\_cw3::no_words();
        return;
    }

    self.cw3_line.foreground = 1; // or the mission's black screen covers it
    self.cw3_line.y = 75; // above the title of the mission, which stands at the left below
}

// The host's PC sees the setting and starts the level again (src/launch.c), the game takes the partner along. What the mission has
// changed for its opening is a matter of the game's settings, so it is put back first.
skip_opening()
{
    level endon( "cw3_over" );
    say( "both skip the opening" );
    black = [];

    foreach ( player in level.players )
    {
        player maps\_cw3::no_words();
        black[black.size] = maps\_hud_util::create_client_overlay( "black", 1, player );
    }

    setsaveddvar( "compass", 1 );
    setsaveddvar( "ammoCounterHide", 0 );
    setsaveddvar( "hud_showstance", 1 );
    setsaveddvar( "actionSlotsHide", 0 );
    setsaveddvar( "sm_spotlimit", 1 );
    setblur( 0, 0 );
    setdvar( "cw3_skip", "1" );
    wait 5;
    say( "nobody has started the level again, the opening goes on" );

    foreach ( screen in black )
        screen destroy();
}

// The hint about aiming names a key and depends on whether this PC holds or toggles it. The two games would not show the same,
// so nobody gets it.
same_hints()
{
    foreach ( hint in [ "hint_ads", "hint_ads_toggle", "hint_ads_empty" ] )
        level.trigger_hint_func[hint] = ::always;

    level.trigger_hint_string["cw3_detonate"] = level.trigger_hint_string["hint_thermite_detonate"];
    level.trigger_hint_func["cw3_detonate"] = ::no_charge_in_hand;
    level.trigger_hint_func["hint_thermite_switch"] = ::no_switch_needed; // the mission asks player one only, also when he has no detonator
    level.trigger_hint_func["hint_hind_dmg_predator"] = ::turn_back_comes_first;
}

always()
{
    return 1;
}

// self: the player who sees the hint
no_charge_in_hand()
{
    return common_scripts\utility::flag( "thermite_detonated" ) || self getcurrentweapon() != level.c4_weaponname;
}

// self: the player who sees the hint. Only the one who planted the charge can take the detonator in his hand, and not while he is down.
no_switch_needed()
{
    return common_scripts\utility::flag( "thermite_detonated" ) || !is_up( self ) || !self hasweapon( level.c4_weaponname ) || self getcurrentweapon() == level.c4_weaponname;
}

// Player one shoots at the helicopter with his rifle: the mission tells him for up to 30 seconds to use the drone, and no other line comes onto
// his screen meanwhile. On the stairs behind the roof he has only ten (READ).
turn_back_comes_first()
{
    return common_scripts\utility::flag( "backtrack_warn" ) || maps\ny_manhattan::should_break_hind_dmg_hint();
}

// self: a player
is_in( zone )
{
    return isdefined( zone ) && isalive( self ) && !maps\_cw3::is_flying( self ) && self istouching( zone );
}

// self: a player who is down, but not dead
lies_in( zone )
{
    return self is_in( zone ) && maps\_cw3::is_down( self );
}

is_up( player )
{
    return isalive( player ) && !maps\_cw3::is_down( player );
}

partner_of( player )
{
    if ( player == level.player )
        return level.player2;

    return level.player;
}

// ---- the street ----------------------------------------------------------------------------------

// The street in front of the exchange before its guards are dead: after three seconds a rocket and steady damage. In the mission nobody
// survives that. Here it stops for one who gets out, and it does not begin while his partner lies there: nobody could help him up.
street_fire()
{
    level endon( "cw3_over" );
    inside = 0;

    for ( ;; )
    {
        wait 0.1;

        if ( !is_up( self ) || !self is_in( level.cw3_street ) || partner_of( self ) lies_in( level.cw3_street ) )
        {
            inside = 0;
            continue;
        }

        inside += 0.1;

        if ( inside < 3 )
            continue;

        if ( inside < 3.1 )
        {
            say( self.unique_id + " stays in the open street" );
            magicbullet( "rpg_straight", self.origin + ( 0, 0, 8 ), self.origin + ( 0, 16, 6 ) );
        }

        self dodamage( 10, self.origin );
    }
}

// self: a guard of the exchange. The mission sends all of them after player one; every second one goes for player two.
pick_an_enemy()
{
    self endon( "death" );
    level endon( "cw3_over" );

    if ( !isdefined( level.cw3_guards ) )
        level.cw3_guards = 0;

    level.cw3_guards++;
    mine = level.players[level.cw3_guards % 2];

    for ( ;; )
    {
        wait 0.5; // the first time: after the mission's own choice

        if ( is_up( mine ) )
            self.favoriteenemy = mine;
        else
            self.favoriteenemy = partner_of( mine );
    }
}

helicopters()
{
    level endon( "cw3_over" );

    for ( ;; )
    {
        wait 0.5;

        if ( isdefined( level.broad_hind_fly ) && !isdefined( level.broad_hind_fly.cw3_both ) )
            level.broad_hind_fly thread hunts_both( "street" );

        if ( isdefined( level.predator_hind ) && !isdefined( level.predator_hind.cw3_both ) )
            level.predator_hind thread hunts_both( "roof" );
    }
}

// self: an enemy helicopter. The mission aims it at player one. Every other turn it goes for player two: the gun sweeps the
// ground around him and a rocket lands near him.
hunts_both( place )
{
    self.cw3_both = 1;
    self endon( "death" );
    self endon( "stop_missiles" );
    level endon( "cw3_over" );
    aim = spawn( "script_origin", level.player2.origin );
    self thread tidy_up( aim );
    theirs = undefined;
    turn = 0;

    for ( ;; )
    {
        wait randomfloatrange( 5, 8 );

        if ( !isdefined( self.main_turret ) || !isdefined( self.main_turret["target"] ) )
            continue;

        if ( self.main_turret["target"] != aim )
            theirs = self.main_turret["target"];

        turn = !turn;
        two = level.player2;

        if ( !is_up( two ) || maps\_cw3::is_flying( two ) || !turn && is_up( level.player ) || !bullettracepassed( self.origin - ( 0, 0, 120 ), two geteye(), 0, self ) )
        {
            if ( self.main_turret["target"] == aim && isdefined( theirs ) )
                self.main_turret["target"] = theirs;

            continue;
        }

        if ( !isdefined( self.cw3_said ) )
        {
            self.cw3_said = 1;
            say( "the helicopter over the " + place + " goes for player two" );
        }

        side = anglestoright( ( 0, vectortoangles( two.origin - self.origin )[1], 0 ) );
        aim.origin = two.origin + side * randomfloatrange( 120, 240 );
        self.main_turret["target"] = aim;
        aim moveto( two.origin - side * randomfloatrange( 60, 240 ), randomfloatrange( 3, 5 ), 0.2, 0.2 );
        spot = two.origin + side * randomfloatrange( 220, 420 );

        if ( randomint( 2 ) )
            spot = two.origin - side * randomfloatrange( 220, 420 );

        wait 1;
        magicbullet( "rpg_cheap", self gettagorigin( "tag_missile_left" ), spot );
    }
}

tidy_up( thing )
{
    self common_scripts\utility::waittill_any( "death", "stop_missiles" );

    if ( isdefined( self ) && isdefined( self.main_turret ) && isdefined( self.main_turret["target"] ) && self.main_turret["target"] == thing )
        self.main_turret["target"] = level.player;

    thing delete();
}

// ---- ammunition ----------------------------------------------------------------------------------

// The mission fills up player one before the two places that need it. The same for player two, under the same conditions.
refill_flashbangs()
{
    level endon( "cw3_over" );
    common_scripts\utility::flag_wait( "flashbang_start" );
    placed();

    if ( level.player2 getammocount( "ninebang_grenade" ) <= 1 )
    {
        level.player2 giveweapon( "ninebang_grenade" );
        say( "has new flashbangs" );
    }
}

refill_grenade_launcher()
{
    level endon( "cw3_over" );
    common_scripts\utility::flag_wait( "tiff_fight_02" );
    placed();

    if ( level.player2 hasweapon( "xm25" ) && level.player2 getammocount( "xm25" ) <= 1 )
    {
        level.player2 giveweapon( "xm25" );
        level.player2 setweaponammoclip( "xm25", 4 );
        say( "has new grenades" );
    }
}

// Player two stands in the world with weapons.
placed()
{
    while ( isdefined( level.player2.cw3_held ) )
        wait 0.1;
}

// ---- nobody stays behind -------------------------------------------------------------------------

// Somebody passed a point of no return. The one nearer to it is ahead, the other one is put next to him when he is too far
// away to come by himself. It works both ways, and also for one who is down: his partner can revive him there.
gather( flag, place, far, way_back )
{
    level endon( "cw3_over" );
    level endon( "entering_hind" );
    placed();

    while ( !common_scripts\utility::flag_exist( flag ) )
        wait 0.05;

    if ( common_scripts\utility::flag( flag ) )
        return; // the mission was started further on

    common_scripts\utility::flag_wait( flag );
    ahead = level.player;

    if ( distance( level.player2.origin, place ) < distance( level.player.origin, place ) )
        ahead = level.player2;

    behind = partner_of( ahead );

    if ( maps\_cw3::is_flying( behind ) )
        return;

    if ( isdefined( way_back ) && maps\_cw3::is_down( behind ) )
        return; // his partner can walk back and help him up

    apart = distance( ahead.origin, behind.origin );
    say( flag + ": " + ahead.unique_id + " is there, the other one " + int( apart ) + " units away" );

    if ( apart > far )
        bring( behind, ahead );
}

bring( behind, ahead )
{
    for ( tries = 0; tries < 200; tries++ )
    {
        if ( is_up( ahead ) && !maps\_cw3::is_flying( ahead ) && behind maps\_cw3::move_beside( ahead ) )
        {
            if ( behind == level.player )
                behind.cw3_jumped = 1; // else _cw3 would put player two, who is ahead, next to him once more

            say( behind.unique_id + " brought along" );
            return 1;
        }

        wait 0.1;
    }

    return 0;
}

// ---- the roof ------------------------------------------------------------------------------------

// The one who planted the charge has the detonator. Without it the mission can't go on.
charge()
{
    level endon( "cw3_over" );
    level endon( "thermite_detonated" );
    common_scripts\utility::flag_wait( "thermite_planted" );
    wait 0.05;

    if ( isdefined( level.rooftop_playerclip ) )
        level.rooftop_playerclip notsolid(); // closes the way up behind player one

    planter = undefined;

    foreach ( player in level.players )
    {
        if ( player hasweapon( level.c4_weaponname ) )
            planter = player;
    }

    if ( !isdefined( planter ) )
        return; // a start point behind it

    say( planter.unique_id + " planted the charge" );

    if ( planter == level.player2 )
    {
        planter setweaponhudiconoverride( "actionslot2", "dpad_thermite_bomb_static" );
        planter thread no_charge_icon();
        planter thread how_to_detonate(); // the mission tells player one only
    }

    for ( ;; )
    {
        wait 0.5;

        if ( is_up( planter ) && !planter hasweapon( level.c4_weaponname ) )
        {
            planter maps\_c4::switch_to_detonator();
            say( planter.unique_id + " got the detonator back" );
        }
    }
}

// self: player two, when he planted it. Without this both could wait for each other: how to set the charge off, and how to get the
// detonator back into his hand when he took another weapon.
how_to_detonate()
{
    level endon( "cw3_over" );
    level endon( "thermite_detonated" );

    for ( ;; )
    {
        wait 5;
        self maps\_utility::display_hint( "cw3_detonate" );

        while ( self getcurrentweapon() == level.c4_weaponname )
            wait 0.1;

        for ( seconds = 0; self getcurrentweapon() != level.c4_weaponname; seconds++ )
        {
            wait 1;

            if ( !is_up( self ) )
                seconds = -1; // told as soon as he is up again
            else if ( seconds % 40 == 0 ) // it stays for 30 seconds
                self maps\_utility::display_hint( "hint_thermite_switch" );
        }
    }
}

no_charge_icon()
{
    common_scripts\utility::flag_wait( "thermite_detonated" );
    wait 3;
    self setweaponhudiconoverride( "actionslot2", "none" );
}

// self: a player who stands in the burning thermite
thermite_burns()
{
    level endon( "cw3_over" );
    level endon( "entering_hind" );
    common_scripts\utility::flag_wait( "thermite_detonated" );
    tower = getent( "jamming_tower", "targetname" );

    for ( ;; )
    {
        wait 0.05;

        if ( !is_up( self ) || !self is_in( level.cw3_burn ) )
            continue;

        self dodamage( 40, tower.origin );
        self thread maps\_utility::play_sound_on_entity( "breathing_hurt_start" );
        self playrumbleonentity( "damage_light" );
        wait 0.5;
    }
}

// The tower comes down. Who stands under it goes down, and lies beside his partner instead of inside the wreck, so that he can
// be revived. Both under it: the mission fails.
tower_falls()
{
    level endon( "cw3_over" );
    common_scripts\utility::flag_wait( "thermite_detonated" );
    wait 2;
    wait getanimlength( maps\_utility::getanim_from_animname( "collapse", "tower" ) ) - 3;
    hit = [];

    foreach ( player in level.players )
    {
        if ( player is_in( level.cw3_collapse ) )
            hit[hit.size] = player;
    }

    foreach ( player in hit )
    {
        say( player.unique_id + " stood under the tower" );

        if ( hit.size == 1 )
            bring( player, partner_of( player ) );

        if ( is_up( player ) )
            player dodamage( player.health + 500, player.origin );
    }
}

// ---- the drone -----------------------------------------------------------------------------------

// Both can call the drone, one at a time. The mission's own watch over the roof fails for one player who walks away, and its
// stand-in body always stands at player one: both are ended here and replaced where needed.
drone()
{
    level endon( "cw3_over" );
    common_scripts\utility::flag_wait( "give_predator" );
    wait 0.05;

    if ( common_scripts\utility::flag( "entering_hind" ) )
        return;

    placed();
    two = level.player2;
    two maps\_remotemissile::give_remotemissile_weapon( "remote_missile_detonator" );
    two thread maps\_remotemissile_utility::setup_remote_missile_target(); // marks him in the drone's picture, like player one
    two thread maps\ny_manhattan_code_downtown::predator_keep_safe_view();
    say( "can call the drone" );
    two maps\_utility::display_hint( "hint_predator" );
    maps\_cw3::drone_calls( maps\_remotemissile::restore_uav_weapon, maps\_remotemissile::remove_uav_weapon, maps\_remotemissile::switchbacktomainweapon );
    level thread one_at_a_time();
    level thread maps\_cw3::key_given_back();
    level thread end_of_mission_watch();
    level thread nobody_leaves_the_roof();

    foreach ( player in level.players )
        player thread maps\_cw3::puts_it_away();
}

one_at_a_time()
{
    level endon( "cw3_over" );
    pilot = undefined;

    while ( !common_scripts\utility::flag( "predator_defend_complete" ) )
    {
        wait 0.05;

        if ( isdefined( pilot ) && !maps\_cw3::is_steering( pilot ) )
        {
            say( pilot.unique_id + " left the drone" );
            pilot = undefined;
        }

        foreach ( player in level.players )
        {
            if ( !maps\_cw3::is_steering( player ) )
                continue;

            if ( !isdefined( pilot ) )
            {
                pilot = player;
                say( pilot.unique_id + " calls the drone" );
            }
            else if ( player != pilot )
            {
                player notify( "force_out_of_uav" ); // both pressed at the same time
                level.uav_user = pilot;
            }
        }

        open = !isdefined( pilot ) && !common_scripts\utility::flag( "uav_reloading" ) && common_scripts\utility::flag( "uav_enabled" );

        foreach ( player in level.players )
        {
            if ( player hasweapon( "remote_missile_detonator" ) )
                player maps\_cw3::drone_key( open );
        }
    }

    wait 0.1;

    foreach ( player in level.players )
    {
        if ( isdefined( player.remotemissile_actionslot ) )
            player maps\_remotemissile::remove_uav_weapon();
    }

    say( "the drone is done" );
}

// Only the two functions named above end at this signal, everything else also asks whether the flag is really set.
end_of_mission_watch()
{
    level endon( "cw3_over" );
    level endon( "entering_hind" );
    common_scripts\utility::flag_wait( "obj_predator_given" );
    wait 0.05;
    level notify( "predator_defend_complete" );

    while ( !isdefined( level.remote_missile_targets[level.player.unique_id] ) )
        wait 0.05;

    wait 0.05;

    if ( !common_scripts\utility::flag( "predator_defend_complete" ) )
        level notify( "predator_defend_complete" );
}

// The rule of the mission: who leaves the roof has ten seconds to come back. One is brought back, both fail. Both read the mission's
// "Turn back" from the first moment they are down there together, as one who plays alone does. Its own watch, which raised this flag, is ended above (READ).
nobody_leaves_the_roof()
{
    level endon( "cw3_over" );
    told = 0;
    gone = [];
    gone[0] = 0;
    gone[1] = 0;

    while ( !common_scripts\utility::flag( "predator_defend_complete" ) )
    {
        wait 0.5;

        if ( common_scripts\utility::flag( "predator_defend_complete" ) )
            break; // won in this half second: nobody fails any more

        common_scripts\utility::flag_clear( "predator_player_ranaway" );

        for ( i = 0; i < 2; i++ )
        {
            if ( has_left_the_roof( level.players[i] ) )
                gone[i] += 0.5;
            else
                gone[i] = 0;
        }

        if ( gone[0] == 0 || gone[1] == 0 )
        {
            told = 0;
            common_scripts\utility::flag_clear( "backtrack_warn" ); // the words go from both screens
        }
        else if ( !told ) // not the flag: the mission's watch may have raised it in the moment before it was ended, and tells player one alone
        {
            told = 1;
            common_scripts\utility::flag_set( "backtrack_warn" ); // the mission shows them to player one
            level.player2 maps\_utility::display_hint( "hint_backtrack" );
        }

        if ( gone[0] >= 10 && gone[1] >= 10 )
        {
            say( "both left the roof" );
            common_scripts\utility::flag_clear( "backtrack_warn" );
            setdvar( "ui_deadquote", &"NY_MANHATTAN_BRAVO_KILLED" );
            maps\_utility::missionfailedwrapper();
            return;
        }

        for ( i = 0; i < 2; i++ )
        {
            if ( gone[i] >= 10 && gone[1 - i] == 0 && bring( level.players[i], level.players[1 - i] ) )
                gone[i] = 0;
        }
    }

    common_scripts\utility::flag_clear( "backtrack_warn" ); // the way down is free now
}

// The way back down starts north of the roof.
has_left_the_roof( player )
{
    return !maps\_cw3::is_flying( player ) && player.origin[1] > 2400;
}

// ---- the helicopter ------------------------------------------------------------------------------

// Player one can also jump into the helicopter instead of pressing use. The same for player two.
jump_aboard()
{
    level endon( "cw3_over" );
    level endon( "entering_hind" );
    common_scripts\utility::flag_wait( "player_can_board_blackhawk" );
    zone = getent( "player_at_hind", "targetname" );
    level.player2 notifyonplayercommand( "cw3_jump", "+gostand" );

    for ( ;; )
    {
        level.player2 waittill( "cw3_jump" );

        if ( is_up( level.player2 ) && level.player2 is_in( zone ) && common_scripts\utility::flag( "player_can_board_blackhawk" ) )
            maps\_utility::activate_trigger_with_targetname( "player_at_hind" );
    }
}

// One gets in, both are in. Player one takes the door gun, player two stands beside him with his own weapons.
ride()
{
    level endon( "cw3_over" );
    common_scripts\utility::flag_wait( "entering_hind" );
    two = level.player2;

    foreach ( player in level.players )
    {
        if ( isalive( player ) && maps\_utility::is_player_down( player ) )
            player maps\_laststand::player_laststand_revive_self();
    }

    two.cw3_ride = "helicopter";
    two.cw3_own_way = 1; // from here to the end only this file moves him: player one swings around with his gun, up to 104 units away, and
                         // maps\_cw3 took that for a new ride and tied player two to him, with the back of the gun before his eyes
    two maps\_cw3::hold();
    two unlink();
    two maps\_cw3::set_down( level.player.origin );
    say( "both get into the helicopter" );
    common_scripts\utility::flag_clear( "laststand_on" ); // nobody can be revived on the door gun: only the helicopter can be lost
    level thread nobody_is_hurt();
    wait 0.05;

    if ( !common_scripts\utility::flag( "player_on_hindgun" ) && level.player islinked() && isdefined( level.player_arms ) )
        two playerlinktoblend( level.player_arms, "tag_player", 0.2 );

    common_scripts\utility::flag_wait( "player_on_hindgun" );
    wait 0.05;
    two unlink();
    two setstance( "stand" );
    two allowprone( 0 );
    two allowsprint( 0 );
    two allowjump( 0 ); // but he may crouch: the edge of the door is close above his eyes, and an enemy can be higher
    seat = common_scripts\utility::spawn_tag_origin();
    seat.origin = level.player.origin;
    seat linkto( level.player_hind, "tag_player", ( -32, 0, -7 ), ( 0, 0, 0 ) );
    wait 0.05;
    two take_seat( seat );
    two maps\_cw3::release();

    foreach ( weapon in two getweaponslistprimaries() )
        two givemaxammo( weapon );

    two maps\_cw3::raise_weapon( "none" );
    say( "sits in the helicopter, " + int( distance( two.origin, level.player.origin ) ) + " units from player one" );

    empty = 0;

    while ( !common_scripts\utility::flag( "hind_finale_start" ) )
    {
        wait 0.25;

        if ( !two islinked() )
        {
            two take_seat( seat );
            say( "back in his seat" );
        }

        if ( two getcurrentweapon() != "none" )
            empty = 0;
        else
            empty += 0.25;

        if ( empty >= 1 ) // as in maps\_cw3: his PC can undo a switch from here
        {
            empty = 0;
            two maps\_cw3::raise_weapon( "none" );
            say( "had empty hands" );
        }
    }
}

// The middle of the cabin, behind the gun. He looks over player one out of the same door, 45 degrees to each side, and can hit what
// player one shoots at. There is no second gun, and the enemies are on this side. The three soldiers sit in the corners.
// His view turns with the helicopter (1), which keeps the enemy in front of this door.
take_seat( seat )
{
    self setplayerangles( ( seat.angles[0], seat.angles[1], 0 ) ); // a lean of the helicopter would stay in his picture
    self playerlinktodelta( seat, "tag_origin", 1, 60, 60, 30, 35 );
}

nobody_is_hurt()
{
    level endon( "cw3_over" );

    for ( ;; )
    {
        foreach ( player in level.players )
            player enableinvulnerability();

        wait 0.25;
    }
}

// ---- the end -------------------------------------------------------------------------------------

// In front of the last building the enemy has to be hit once within about 5 seconds, by either of them. After that his missiles come and
// player one's helicopter can be lost. One that is still in the air when he is hit would end the mission in the middle of the last scene.
won_is_won()
{
    level endon( "cw3_over" );
    level waittill( "finale_playing" );
    level.player_hind.godmode = 1;
    say( "the last helicopter is hit" );
}

// Player two sees the crash and the last scene with player one's eyes, and both screens go black.
finale()
{
    level endon( "cw3_over" );
    common_scripts\utility::flag_wait( "hind_finale_start" );
    two = level.player2;
    two.cw3_ride = "finale";
    two maps\_cw3::hold();
    two unlink();
    two setstance( "stand" ); // his eyes have to be where player one's are
    two allowcrouch( 0 );
    two playerlinktoblend( level.player_arms, "tag_player", 0 );
    say( "is in the last scene" );
    level thread last_fade();
    wait 27;
    two freezecontrols( 0 );
    two playerlinktodelta( level.player_arms, "tag_player", 1, 0, 0, 0, 0, 1 );
    wait 0.05;
    two lerpviewangleclamp( 2, 1, 0.25, 20, 15, 20, 10 );
}

last_fade()
{
    level endon( "cw3_over" );
    level.player_arms waittillmatch( "single anim", "fade_out" );
    black = maps\_hud_util::create_client_overlay( "black", 0, level.player2 );
    black fadeovertime( 5 );
    black.alpha = 1;
    say( "the mission ends" );
}
