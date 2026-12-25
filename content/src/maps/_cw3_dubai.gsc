// Dubai (sp_dubai): what this mission needs so that two can play it to the end.
//
// The general part (body, weapons, a place beside player one, revive) is maps\_cw3, which calls main() below in the first
// frame, before the mission's _load. Everything here runs beside the mission's own scripts; none of them is changed.
// Both PCs run this in the same step: nothing in here may depend on which PC it is. The mission's course, its start points
// and what was seen working: docs/missions/DUBAI.md.
//
// The numbers of places are world coordinates of the mission's own zones.

// Player two is Yuri from the first second to the last. Each part stands on its own: 0 instead of 1 takes it out, and the mission goes on there as it did before.
parts()
{
    level.cw3_parts = [];
    level.cw3_parts["van"] = 1; // he sits in Yuri's head in the van, walks out as Yuri and is free where Yuri stands then
    level.cw3_parts["ghost_street"] = 1; // from the van to the hit: the mission's Yuri does his work unseen, and player two is the one who is there
    level.cw3_parts["pace"] = 1; // with "ghost_street": nobody is slowed down for running ahead of somebody he can't see; the unseen one hurries instead
    level.cw3_parts["button"] = 1; // with "ghost_street": player two's key presses the button in the lift
    level.cw3_parts["jump"] = 1; // from the hit to the second lift he sits in Yuri's head: the armour comes off, he jumps across, Price comes after him
    level.cw3_parts["glass"] = 1; // with "jump": his click shoots the glass of the second lift away
    level.cw3_parts["ghost_top"] = 1; // from the second lift to the falling restaurant: unseen again; and player two has Yuri's face
    level.cw3_parts["grenade"] = 1; // with "ghost_top": he is asked to throw a grenade of his own out of the lift
}

part( name )
{
    return isdefined( level.cw3_parts[name] ) && level.cw3_parts[name];
}

main()
{
    maps\_cw3::can_begin_at( "lobby", "update_obj_pos_lobby_upper_floor" );
    maps\_cw3::can_begin_at( "elevator", "lobby_yuri_to_elevator" );
    maps\_cw3::can_begin_at( "top_floor", "player_at_top_floor" );
    maps\_cw3::can_begin_at( "restaurant_entrance", "update_obj_pos_restaurant_entrance" );
    maps\_cw3::can_begin_at( "restaurant_destruction", "update_obj_pos_restaurant_makarov_escaped" );
    maps\_cw3::can_begin_at( "finale_crash_site", "finale_chopper_crash_complete" );

    parts();

    // Both wear the armour until the lift is hit. fullbody_juggernaut has its own head.
    level.player maps\_cw3::body( "fullbody_juggernaut" );
    level.player2 maps\_cw3::body( "fullbody_juggernaut" );
    precachemodel( with_all_joints( "body_juggernaut_nogear" ) );
    precachemodel( "head_price_africa" );
    precachemodel( "head_fso_a" );
    precachemodel( "head_hero_yuri_a" ); // player two is Yuri
    precacheitem( "usp" );
    level.coop_incap_weapon = "usp"; // the pistol of a downed player; the usual one is not loaded here

    // The mission makes this black screen when it needs it first, for player one alone. This one is for both.
    precacheshader( "black" );
    level.black_overlay = maps\_hud_util::create_client_overlay( "black", 0 );
    level thread run();
}

run()
{
    level endon( "cw3_over" );
    level waittill( "load_finished" );
    level thread clock();
    level thread top_floor_checkpoints();
    level thread colours();
    level thread cameras();
    level thread restaurant();
    level thread chase();
    level thread roof();
    level thread yuri();
    level thread ghost_at_the_top();
    level thread throws_a_grenade();
    level thread no_names();
    level thread last_picture();

    if ( !starts_in_armour() )
    {
        without_armour();
        return;
    }

    level thread opening();
    level thread in_the_van();
    level thread ghost_in_the_street();
    level thread shows_the_way();
    level thread one_man_waits();
    level thread not_waited_for( "exterior_juggernaut_paired_setup", "exterior_juggernaut_paired_start", "exterior_juggernaut_paired_node", "exterior_juggernaut_paired", 15 );
    level thread not_waited_for( "lobby_yuri_to_elevator", "yuri_in_elevator", "elevator_button_anim_node", "elevator_enter", 6 );
    level thread presses_the_button();
    level thread in_the_crash();
    level thread armour();
    level thread dont_leave();
    level thread nobody_left_behind();
    level thread checkpoint_at( "lobby_combat_top" );
    level thread no_checkpoint_in_the_lift();
    level thread into_the_lift();
    level thread out_of_yuris_way();
    level thread helicopter_wins();
    level thread lift_crash();
    level thread jumped_too_late();
}

say( text )
{
    maps\_cw3::say( text );
}

starts_in_the_van()
{
    return level.start_point == "default" || level.start_point == "intro";
}

starts_in_armour()
{
    switch ( level.start_point )
    {
        case "default":
        case "intro":
        case "exterior":
        case "exterior_circle":
        case "lobby":
        case "elevator":
            return 1;
    }

    return 0;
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

// ---- scenes ---------------------------------------------------------------------------------------

// This mission ties player one to a pair of arms made for each scene. maps\_cw3 shows a scene to both when it finds the arms in
// level.player_arms, so the pair player one hangs on is kept there. Player two changes over when player one does.
cameras()
{
    level endon( "cw3_over" );
    lead = level.player;
    partner = level.player2;
    all = [];
    step = 0;

    for ( ;; )
    {
        wait 0.05;

        if ( !( lead islinked() ) )
        {
            level.player_arms = undefined;
            step = 0;
            continue;
        }

        if ( step % 5 == 0 )
            all = all_arms();

        step++;
        before = level.player_arms;
        level.player_arms = nearest_arms( all, lead, before );

        if ( !isdefined( level.player_arms ) || !isdefined( partner.cw3_ride ) || !is_up( lead ) || !is_up( partner ) )
            continue;

        if ( partner.cw3_ride != "scene" || !( partner islinked() ) || isdefined( before ) && before != level.player_arms )
            partner maps\_cw3::join_ride( lead );
    }
}

all_arms()
{
    all = [];

    foreach ( model in getentarray( "script_model", "classname" ) )
    {
        if ( isdefined( model.animname ) && ( model.animname == "player_rig" || model.animname == "player_rig_juggernaut" ) )
            all[all.size] = model;
    }

    return all;
}

// The pair at player one's own place. The one in use wins a tie.
nearest_arms( all, lead, now )
{
    best = undefined;
    near = 48;

    foreach ( arms in all )
    {
        if ( !isdefined( arms ) )
            continue;

        apart = distance( arms gettagorigin( "tag_player" ), lead.origin );

        if ( isdefined( now ) && arms == now )
            apart -= 4;

        if ( apart < near )
        {
            near = apart;
            best = arms;
        }
    }

    return best;
}

// Player two can do nothing and can't be hurt, also when maps\_cw3 has just let him go.
keep_still()
{
    if ( !isdefined( level.player2.cw3_held ) )
        level.player2 maps\_cw3::hold();
}

// A long scene begins. Nobody could help the one who is down, and he would bleed out in the middle of it.
get_up()
{
    helped = 0;

    foreach ( player in level.players )
    {
        if ( isalive( player ) && maps\_utility::is_player_down( player ) )
        {
            player maps\_laststand::player_laststand_revive_self();
            say( player.unique_id + " gets up for the scene" );
            helped = 1;
        }
    }

    if ( helped )
        wait 0.2; // the game gives him his weapons back
}

// self: nobody bumps into him. Asked in every step, because maps\_cw3::never_wedged may have made him solid again.
no_obstacle()
{
    was = self setcontents( 0 );

    if ( was != 0 )
        self.cw3_was_solid = was;
}

solid_again()
{
    if ( isdefined( self.cw3_was_solid ) )
        self setcontents( self.cw3_was_solid );

    self.cw3_was_solid = undefined;
}

nobody_is_hurt()
{
    foreach ( player in level.players )
        player enableinvulnerability();
}

two_can_be_hurt()
{
    if ( !isdefined( level.player2.cw3_held ) && !maps\_cw3::unkillable() )
        level.player2 disableinvulnerability();
}

// ---- the street and the lobby ---------------------------------------------------------------------

// Player one stands frozen in the van for the first 15 seconds and is tied up only then. (Then player two is Yuri, see in_the_van().)
opening()
{
    level endon( "cw3_over" );

    if ( !starts_in_the_van() )
        return;

    while ( !common_scripts\utility::flag( "intro_complete" ) )
    {
        if ( !isdefined( level.player2.cw3_own_way ) )
            keep_still();

        wait 0.05;
    }
}

// The rules of the heavy suit: no jumping, no lying down, slow steps, quick healing, the view through the helmet.
armour()
{
    level endon( "cw3_over" );
    common_scripts\utility::flag_wait( "player_dynamic_move_speed" );
    two = level.player2;
    heal_delay = two.gs.playerhealth_regularregendelay;
    heal_time = two.gs.longregentime;
    two allowjump( 0 );
    two allowprone( 0 );
    two setviewkickscale( 0.3 );
    helmet = maps\_hud_util::create_client_overlay( "juggernaut_overlay_half", 1, two );
    helmet.foreground = 0;
    helmet setshader( "juggernaut_overlay_half", 640, 240 );
    broken = 0;
    speed = 0.5;
    say( "wears the armour" );

    while ( !common_scripts\utility::flag( "remove_player_juggernaut" ) )
    {
        // In every step: whenever somebody goes down or gets up, the game writes its usual numbers for both. The mission sets player one's only once.
        foreach ( player in level.players )
        {
            player.gs.playerhealth_regularregendelay = heal_delay / 4;
            player.gs.longregentime = heal_time / 5;
        }

        goal = two speed_beside_yuri();

        if ( speed < goal )
            speed = min( speed + 0.0075, goal );
        else
            speed = max( speed - 0.0075, goal );

        if ( is_up( two ) )
            two setmovespeedscale( speed );

        if ( !broken && common_scripts\utility::flag( "elevator_chopper_crash_done" ) )
        {
            broken = 1;
            helmet destroy();
            helmet = maps\_hud_util::create_client_overlay( "juggernaut_damaged_overlay", 1, two );
            helmet.foreground = 0;
        }

        wait 0.05;
    }

    helmet destroy();
    two.gs.playerhealth_regularregendelay = heal_delay;
    two.gs.longregentime = heal_time;
    two allowjump( 1 );

    if ( !isdefined( two.cw3_own_way ) ) // in Yuri's head he stands until the scene is over: his picture is taken 60 units over his feet, see goes_with_the_head()
        two allowprone( 1 );

    two setviewkickscale( 1 );
    two setmovespeedscale( 1 );
    without_armour();

    if ( two hasweapon( level.secondaryweapon ) )
        two switchtoweapon( level.secondaryweapon ); // as the mission does with player one: the heavy gun goes with the armour
}

// self: a player in the armour. The mission slows player one down when he runs ahead of Yuri. The same numbers for player two, and for the place
// where he is himself: the two are often far apart. The street goes west. Nobody is slowed down for a Yuri who can't be seen.
speed_beside_yuri()
{
    if ( !common_scripts\utility::flag( "player_dynamic_move_speed" ) || !isdefined( level.yuri ) || is_ghost( level.yuri ) && part( "pace" ) )
        return 0.5;

    ahead = level.yuri.origin[0] + 200 - self.origin[0];

    if ( ahead > 100 )
        return 0.275;

    if ( ahead > -50 )
        return 0.39;

    return 0.5;
}

without_armour()
{
    level.player change_body( "body_juggernaut_nogear", "head_price_africa" );
    level.player2 change_body( "body_juggernaut_nogear", face_of_two() );
}

// Yuri's face as long as no second Yuri stands beside him. (One does when player two was down as the helicopter hit the lift, see in_the_crash(). Then ghost_at_the_top()
// gives him the face after the jump.)
face_of_two()
{
    if ( isdefined( level.player2.cw3_not_yuri ) )
        return "head_fso_a";

    if ( part( "ghost_top" ) && ( part( "jump" ) || !starts_in_armour() ) )
        return "head_hero_yuri_a";

    return "head_fso_a";
}

change_body( model, head )
{
    self.cw3_body = with_all_joints( model );
    self.cw3_head = head;
    self notify( "player_update_model" ); // the game takes the old one off and puts this one on
}

// The same copy of a body that maps\_cw3::body() asks for.
with_all_joints( model )
{
    if ( getdvar( "cw3_bodies" ) == "1" )
        return "cw3_" + model;

    return model;
}

// Leaving the street fails the mission for both. The mission warns player one alone.
dont_leave()
{
    level endon( "cw3_over" );
    level endon( "player_in_elevator" );

    for ( ;; )
    {
        common_scripts\utility::flag_wait( "player_leaving_map" );

        if ( isdefined( level.yuri ) && is_ghost( level.yuri ) )
            level.player2 thread hint( "Go back to the street and to Price.", 5 ); // the mission's own words are "return to Yuri"
        else
            level.player2 maps\_utility::display_hint_timeout( "hint_dont_leave_yuri", 5 );

        wait 5;
    }
}

// In the armour nobody catches up any more. Whoever is far behind the other one on the way west is put next to him, either of them. Earlier than
// maps\_cw3 does it: that one looks at the distance alone and moves player two, also back to player one when he is the one ahead.
nobody_left_behind()
{
    level endon( "cw3_over" );
    level endon( "player_in_elevator" );
    common_scripts\utility::flag_wait( "player_dynamic_move_speed" );
    apart = 0;

    for ( ;; )
    {
        wait 0.25;
        ahead = level.player;

        if ( level.player2.origin[0] < level.player.origin[0] )
            ahead = level.player2;

        behind = partner_of( ahead );

        if ( !maps\_cw3::is_free( ahead ) || !maps\_cw3::is_free( behind ) || behind.origin[0] - ahead.origin[0] < 2500 )
        {
            apart = 0;
            continue;
        }

        apart += 0.25;

        if ( apart < 6 || !( behind maps\_cw3::move_beside( ahead ) ) )
            continue;

        if ( behind == level.player )
            behind.cw3_jumped = 1; // else maps\_cw3 takes it for a jump of player one and moves player two too

        apart = 0;
        say( behind.unique_id + " brought along" );
    }
}

// ---- checkpoints ----------------------------------------------------------------------------------

// The mission asks for its checkpoints at the right places, but for one player: some are lost when two people never hold their fire together, and some
// are written much later, when there is no time left to do anything with them. The game itself writes one only while both are well and nobody shoots.

// One more at a place (a flag) of the mission, unless one was made since then. since: ms, or nothing for "since he came there".
checkpoint_at( place, since )
{
    level endon( "cw3_over" );
    level endon( "chopper_restaurant_strafe_run" );
    common_scripts\utility::flag_wait( place );

    if ( !isdefined( since ) )
        since = gettime();

    wait 3; // the mission's own goes first
    common_scripts\utility::flag_waitopen( "game_saving" );

    if ( isdefined( level.lastsavetime ) && level.lastsavetime >= since )
        return;

    say( "asks for a checkpoint, " + place );
    maps\_utility::autosave_by_name( "cw3_" + place );
}

// None while the helicopter shoots at the lift, and none in the few seconds in which player one has to jump: whoever comes back there has lost already.
// Before the helicopter the lift goes up for 15 quiet seconds: there the one that was asked for before the doors may still be made.
no_checkpoint_in_the_lift()
{
    level endon( "cw3_over" );
    common_scripts\utility::flag_wait( "elevator_chopper_preattack" );
    level.savehere = 0;
    common_scripts\utility::flag_wait( "elevator_chopper_killed" );
    level.savehere = undefined;
    common_scripts\utility::flag_wait( "replacement_elevator_in_position" );
    level.savehere = 0;
    common_scripts\utility::flag_wait( "player_finished_jump_to_replacement_elevator" );
    level.savehere = undefined;
}

// Up here Makarov's clock runs, and a checkpoint keeps the time that was left. The mission looks at the clock when it asks for one (180, 90 and 30
// seconds), but not when the game writes it.
top_floor_checkpoints()
{
    level endon( "cw3_over" );
    common_scripts\utility::flag_wait( "top_floor_countdown_start" );
    level thread checkpoint_at( "player_at_top_floor", gettime() );
    level thread lounge_checkpoint();
    level thread checkpoint_at( "top_floor_lounge_clear" ); // the mission's own is lost when the one of the last wave is only 8 or 9 seconds old

    while ( !isdefined( level.stopwatch ) || level.stopwatch <= 0 ) // clock() may have to start it
        wait 0.05;

    over = gettime() + level.stopwatch * 1000;

    while ( !common_scripts\utility::flag( "chopper_restaurant_strafe_run" ) )
    {
        needed = 120;

        if ( common_scripts\utility::flag( "top_floor_lounge_clear" ) || level.start_point == "restaurant_entrance" ) // (that one begins with 60 seconds, behind the lounge)
            needed = 30;
        else if ( common_scripts\utility::flag( "top_floor_lounge_combat_3" ) )
            needed = 90;

        if ( over - gettime() < needed * 1000 )
            level.savehere = 0;
        else
            level.savehere = undefined;

        wait 0.05;
    }

    level.savehere = undefined;
}

// Whoever comes to the lounge after more than a minute gets none there from the mission.
lounge_checkpoint()
{
    level endon( "cw3_over" );
    common_scripts\utility::flag_wait( "top_floor_lounge_combat_1" );
    checkpoint_at( "top_floor_lounge_combat_2", gettime() );
}

// ---- the lifts ------------------------------------------------------------------------------------

// The first of the two in the lift shuts it. The other one would stay outside, or stop the door and with it the mission. The doors shut some seconds
// after that (see presses_the_button()): until then nobody walks out again.
into_the_lift()
{
    level endon( "cw3_over" );
    common_scripts\utility::flag_wait( "player_in_elevator" );
    over = gettime() + 12000;

    do
    {
        foreach ( player in level.players )
        {
            if ( player is_in_the_lift() || player islinked() )
                continue;

            if ( player == level.player )
                player.cw3_jumped = 1; // to player two: maps\_cw3 need not move that one as well

            player maps\_cw3::set_down( place_in_the_lift( partner_of( player ) ) );
            say( player.unique_id + " put into the lift" );
        }

        wait 0.05;
    }
    while ( gettime() < over && !common_scripts\utility::flag( "elevator_doors_closed" ) );
}

is_in_the_lift()
{
    spot = self.origin;
    return spot[0] > -720 && spot[0] < -558 && spot[1] > 36 && spot[1] < 244 && spot[2] > 270 && spot[2] < 440;
}

// The free spot with the most room to Yuri and to the other player.
place_in_the_lift( other )
{
    best = other.origin; // no room: share his spot, maps\_cw3::never_wedged lets them walk apart
    room = 0;

    for ( x = -680; x <= -600; x += 40 )
    {
        for ( y = 90; y <= 190; y += 25 )
        {
            floor = playerphysicstrace( ( x, y, 330 ), ( x, y, 280 ) );

            if ( floor[2] > 304 || floor[2] < 284 || maps\_cw3::is_boxed_in( floor ) )
                continue;

            space = distance( floor, other.origin );

            if ( isdefined( level.yuri ) && !is_ghost( level.yuri ) && distance( floor, level.yuri.origin ) < space )
                space = distance( floor, level.yuri.origin );

            if ( space > room )
            {
                room = space;
                best = floor;
            }
        }
    }

    return best;
}

// Yuri walks about in the lift and makes room for nobody. The mission pushes player one away from him; the same for player two.
out_of_yuris_way()
{
    level endon( "cw3_over" );
    level endon( "player_at_top_floor" );
    common_scripts\utility::flag_wait( "player_in_elevator" );
    two = level.player2;

    for ( ;; )
    {
        wait 0.05;

        if ( !isdefined( level.yuri ) || is_ghost( level.yuri ) || !maps\_cw3::is_free( two ) )
            continue;

        apart = two.origin - level.yuri.origin;
        flat = ( apart[0], apart[1], 0 );

        if ( length( flat ) < 40 && apart[2] > -4 && apart[2] < 72 )
            two setvelocity( vectornormalize( flat ) * ( 40 - length( flat ) ) * 10 );
    }
}

// Whoever has not shot the helicopter down when the lift is at 5120 can't do it any more, and it shoots player one until he is dead. With two he only
// goes down: helped up, he is shot down again, and the lift goes nowhere. So the mission ends there, as it does for one player.
helicopter_wins()
{
    level endon( "cw3_over" );
    level endon( "elevator_chopper_killed" );
    common_scripts\utility::flag_wait( "player_in_elevator" );

    while ( !isdefined( level.yuri ) || level.yuri.origin[2] < 5120 )
        wait 0.25;

    wait 0.5; // the mission looks at it four times a second

    while ( is_up( level.player ) )
        wait 0.05;

    say( "the helicopter was not shot down in time" );
    maps\_utility::missionfailedwrapper();
}

// The helicopter hits the lift, the armour comes off, player one jumps into the next lift. From the hit to the open doors at
// the top the mission lets nobody hurt player one. The same for player two, and he can't get lost in the shaft.
lift_crash()
{
    level endon( "cw3_over" );
    common_scripts\utility::flag_wait( "elevator_chopper_killed" );
    get_up();
    level thread doors_at_the_top();
    no_gun = 0;

    while ( !isdefined( level.cw3_at_the_top ) )
    {
        nobody_is_hurt();

        if ( isdefined( level.player2.cw3_own_way ) ) // he is in Yuri's head, see in_the_crash()
        {
            wait 0.05;
            continue;
        }

        // For the jump player one has a few steps to run up and 7 seconds. The mission makes its Yuri no obstacle then; player two is none either.
        if ( common_scripts\utility::flag( "elevator_chopper_crash_done" ) && !common_scripts\utility::flag( "player_jumped_to_replacement_elevator" ) && !( level.player islinked() ) )
        {
            level.player2 no_obstacle();
            level.player2 disableweapons(); // player one has none here, and with one shot of his the checkpoint before the jump is not made
            no_gun = 1;
        }
        else
        {
            level.player2 solid_again();

            if ( no_gun && !isdefined( level.player2.cw3_held ) )
            {
                level.player2 enableweapons();
                no_gun = 0;
            }
        }

        // He may have crouched when the scene began. Player one can't, and both see it from the same place.
        if ( isdefined( level.player2.cw3_ride ) && level.player2.cw3_ride == "scene" && level.player2 getstance() != "stand" )
            level.player2 setstance( "stand" );

        fall = level.player.origin[2] - level.player2.origin[2];

        if ( fall > 150 && !( level.player2 islinked() ) && level.player2 maps\_cw3::move_beside( level.player ) )
            say( "fell down the shaft, back beside player one" );

        wait 0.05;
    }

    two_can_be_hurt();
}

doors_at_the_top()
{
    level endon( "cw3_over" );
    common_scripts\utility::flag_wait( "player_jumped_to_replacement_elevator" );
    level waittill( "elevator_doors_opening" );
    level.cw3_at_the_top = 1;
}

// The mission's own gap: when the first lift lets go in the very moment in which player one leaps, the mission takes the leap for a good one, stops looking and does nothing
// more with him. He falls, nobody can hurt him, and nothing ends it. The mission fails by itself after 3 to 7 seconds when he does not leap at all, so this comes later. After a
// good leap the lift lets go two seconds after it: then there is nothing to do here.
jumped_too_late()
{
    level endon( "cw3_over" );
    level endon( "player_finished_jump_to_replacement_elevator" );
    common_scripts\utility::flag_wait( "drop_player_elevator" );

    if ( common_scripts\utility::flag( "update_obj_pos_elevator_jump_complete" ) )
        return;

    wait 8;
    say( "player one jumped too late" );
    common_scripts\utility::flag_set( "player_falling_kill_in_progress" ); // as the mission does it for a fall; maps\_cw3 gives the reason for it
    maps\_utility::missionfailedwrapper();
}

// ---- the clock on the top floor -------------------------------------------------------------------

// Makarov escapes after 4 minutes. The mission reads that number from the setting makarov_escaping_time_left, and src/scripts.c lets it: then nothing of
// this happens, the clock is the mission's own. Only if the setting can't be read (0: it would fail at once), that failure is let pass and the clock runs from here.
clock()
{
    level endon( "cw3_over" );

    if ( getdvarfloat( "makarov_escaping_time_left" ) > 0 )
        return;

    minutes = 4;

    if ( level.start_point == "top_floor" )
        minutes = 3.5;
    else if ( level.start_point == "restaurant_entrance" )
        minutes = 1;
    else
    {
        common_scripts\utility::flag_wait( "player_finished_jump_to_replacement_elevator" );
        wait 3.5; // the mission starts its clock half a second later
    }

    if ( level.missionfailed )
        return; // for another reason

    level.missionfailed = 1; // so it can't fail a second time

    while ( !isdefined( level.stopwatch ) )
        wait 0.05;

    wait 0.1;
    level.missionfailed = 0;
    setblur( 0, 0.1 );
    setdvar( "ui_deadquote", "" );

    if ( level.stopwatch > 0 )
        return;

    level endon( "chopper_restaurant_strafe_run" );
    level.stopwatch = minutes * 60;
    say( "the clock runs, " + level.stopwatch + " seconds" );
    level.hudelem = maps\_hud_util::get_countdown_hud(); // the mission takes it away when the restaurant is hit
    level.hudelem.label = &"DUBAI_MAKAROV_ESCAPING";
    level.hudelem settenthstimer( level.stopwatch );
    wait level.stopwatch;
    maps\dubai_finale::finale_makarov_escaped();
}

// The name of the colours in use was in a hidden setting as well: after the big explosion the mission would have gone back to none.
// src/scripts.c lets scripts see it now; then this stays out.
colours()
{
    level endon( "cw3_over" );
    common_scripts\utility::flag_wait( "restaurant_destruction" );
    wait 3;

    if ( getdvar( "vision_set_current" ) == "" && isdefined( level.lvl_visionset ) && level.lvl_visionset != "" )
        visionsetnaked( level.lvl_visionset, 0.7 );
}

// ---- the restaurant -------------------------------------------------------------------------------

// The helicopter shoots the floor away. The mission pulls player one into this scene wherever he is, and maps\_cw3 brings
// player two along. Only player one's key keeps them from falling.
restaurant()
{
    level endon( "cw3_over" );
    common_scripts\utility::flag_wait( "chopper_restaurant_strafe_run" );
    get_up();

    while ( !common_scripts\utility::flag( "restaurant_sequence_complete" ) )
    {
        nobody_is_hurt();
        level.player2 disableweapons();

        // After each checkpoint in the lounge the mission allows none for two seconds. That must not hit the one it wants in the middle of this scene.
        if ( !common_scripts\utility::flag( "can_save" ) && !common_scripts\utility::flag( "restaurant_player_falling_to_death" ) )
            common_scripts\utility::flag_set( "can_save" );

        wait 0.05;
    }

    if ( !isdefined( level.player2.cw3_own_way ) )
        two_can_be_hurt();
}

// Up the stairs without guns. With a gun player two could shoot the people of the last scene before it begins.
chase()
{
    level endon( "cw3_over" );
    level endon( "cw3_finale" );

    while ( !( level.player hasweapon( "freerunner" ) ) )
        wait 0.05;

    two = level.player2;

    for ( ;; )
    {
        if ( is_up( two ) && !isdefined( two.cw3_held ) && !isdefined( two.cw3_own_way ) && two getcurrentweapon() != "freerunner" )
        {
            two takeallweapons();
            two giveweapon( "freerunner" );
            two switchtoweapon( "freerunner" );
            two disableweaponswitch();
            two enableweapons();
        }

        wait 1; // his PC needs a moment to change hands
    }
}

// The helicopter leaves when the first one comes near, and only player one can jump onto it.
roof()
{
    level endon( "cw3_over" );
    level endon( "cw3_finale" );
    common_scripts\utility::flag_wait( "finale_sequence_begin" );

    if ( distance( level.player.origin, level.player2.origin ) < 100 )
        return; // (it is gone after four seconds: a few steps behind is too late)

    if ( distance( level.player.origin, ( 296, 354, 8072 ) ) < distance( level.player2.origin, ( 296, 354, 8072 ) ) )
        return;

    for ( tries = 0; tries < 20; tries++ )
    {
        if ( is_up( level.player ) && level.player maps\_cw3::move_beside( level.player2 ) )
        {
            say( "player one brought to the roof" );
            return;
        }

        wait 0.05;
    }
}

// ---- player two is Yuri: from the van to the restaurant ----------------------------------------------
//
// The mission can't do without its Yuri: cars, doors, the lift and two checkpoints wait until he has come to a place. So he goes on doing all that, but
// nobody sees him, bumps into him or shoots at him, and he shoots at nobody. Player two is the Yuri everybody sees. Where something happens to Yuri that a
// player can't do (the van, the armour that comes off, the jump into the other lift) player two sits in that Yuri's head, and that one is seen instead of him.
// There is never a second Yuri. The mission waits for player two nowhere; the only thing that takes longer than before is the button in the lift, three seconds.
// Which part does what, and how to take one out: parts(), at the top.

is_ghost( man )
{
    return isdefined( man.cw3_ghost );
}

// self: the mission's Yuri. Asked in every step: the mission gives some of this back in its scenes.
is_not_seen()
{
    self hide();
    self no_obstacle(); // bullets go through him, too
    self.ignoreme = 1;
    self.ignoreall = 1;
    self.no_friendly_fire_penalty = 1;
    self.cw3_ghost = 1;
}

is_seen_again()
{
    if ( !is_ghost( self ) )
        return;

    self.cw3_ghost = undefined;
    self show();
    self solid_again();
}

// The mission takes this Yuri away when the helicopter hits the lift, and makes a new one without the armour.
ghost_in_the_street()
{
    level endon( "cw3_over" );
    level endon( "elevator_chopper_crash_done" );

    if ( !part( "ghost_street" ) )
        return;

    while ( !isdefined( level.yuri ) )
        wait 0.05;

    if ( starts_in_the_van() )
        level.yuri waittill( "anim_complete" ); // he has walked out of the van, for player two see in_the_van()

    say( "the mission's Yuri is a ghost" );
    level thread pushed_again();

    for ( ;; )
    {
        if ( isdefined( level.yuri ) )
        {
            level.yuri is_not_seen();

            if ( common_scripts\utility::flag( "elevator_chopper_preattack" ) )
                level.yuri clearentitytarget(); // the helicopter is the players'

            if ( part( "pace" ) )
                level.yuri keeps_up();
        }

        level.player notify( "done_player_keep_away_from_yuri" ); // the mission pushes player one away from him in the lift

        if ( part( "pace" ) && common_scripts\utility::flag( "player_dynamic_move_speed" ) )
            level.player setmovespeedscale( 0.5 ); // the speed of the armour. The mission writes its own in every step

        wait 0.05;
        waittillframeend; // after the mission has written it
    }
}

// The new one can be seen until he has jumped, so player one is pushed away from him as the mission wants it.
pushed_again()
{
    level endon( "cw3_over" );
    common_scripts\utility::flag_wait( "yuri_no_juggernaut_spawned" );
    level.player thread maps\dubai_code::keep_player_away_from_yuri( 40 );
}

// self: the unseen Yuri. He walks a little slower than the two, and nothing holds them back any more. When one of them is well ahead he walks as fast as the
// mission lets him on stairs.
keeps_up()
{
    first = min( level.player.origin[0], level.player2.origin[0] );

    if ( self.origin[0] > first + 300 )
    {
        self.moveplaybackrate = 1.6666666;
        self.cw3_hurries = 1;
    }
    else if ( isdefined( self.cw3_hurries ) && ( !isdefined( self.stairsstate ) || self.stairsstate == "none" ) )
    {
        self.moveplaybackrate = 0.9;
        self.cw3_hurries = undefined;
    }
}

// The mission's marker hangs on its Yuri. Where nobody is to be seen it says nothing: it shows the hotel's lobby instead, until the mission moves it to the
// floor above. (Not on player two: he sees the same marker. Each player has the arrow to his partner.)
shows_the_way()
{
    level endon( "cw3_over" );
    level endon( "update_obj_pos_lobby_upper_floor" );

    if ( !part( "ghost_street" ) || common_scripts\utility::flag( "update_obj_pos_lobby_upper_floor" ) )
        return;

    common_scripts\utility::flag_wait( "update_obj_pos_exterior_on_yuri" );
    wait 0.05;
    lobby = getent( "obj_pos_lobby", "targetname" );

    if ( isdefined( lobby ) )
        objective_position( 1, lobby.origin );
}

// On the street the mission's Yuri knocks a man down. Player two can do that himself. When the unseen one gets there first the man falls as if he was shot: nobody
// is thrown about by somebody who isn't there. The mission has that case, too: then it leaves its scene out.
one_man_waits()
{
    level endon( "cw3_over" );
    level endon( "exterior_juggernaut_paired_complete" );

    if ( !part( "ghost_street" ) || common_scripts\utility::flag( "exterior_juggernaut_paired_complete" ) )
        return;

    common_scripts\utility::flag_wait( "exterior_juggernaut_paired_setup" );
    node = getent( "exterior_juggernaut_paired_node", "targetname" );
    told = 0;

    for ( ;; )
    {
        wait 0.05;
        man = who_waits_at( node );

        if ( !isdefined( man ) )
            continue;

        if ( !told && distance( level.player2.origin, man.origin ) < 350 )
        {
            told = 1;
            level.player2 thread hint( "Knock him down: [{+melee}]", 3 );
        }

        if ( !isdefined( level.yuri ) || !is_ghost( level.yuri ) || distance( level.yuri.origin, start_of( node, "yuri", "exterior_juggernaut_paired" ) ) > 150 )
            continue;

        say( "the man on the street falls by himself" );
        man maps\dubai_utils::bloody_death();
        return;
    }
}

who_waits_at( node )
{
    foreach ( man in getaiarray( "axis" ) )
    {
        if ( isalive( man ) && isdefined( man.animname ) && man.animname == "generic" && distance( man.origin, node.origin ) < 250 )
            return man;
    }

    return undefined;
}

// Two things wait until the mission's Yuri has walked to a place: the cars on the street, and the lift. Nobody sees him walk, so nobody has to wait for him: after some
// seconds he is put there. And when he is near it twice in a row and still not there, somebody he can't push away stands on it: the mission waits for his "goal" without
// an end, so he gets it. Its scene puts him in the right place then. (If he is in that scene already nobody listens to the "goal" any more.)
not_waited_for( asked, there, place, scene, seconds )
{
    level endon( "cw3_over" );
    level endon( there );
    common_scripts\utility::flag_wait( asked );
    near = 0;

    while ( !common_scripts\utility::flag( there ) )
    {
        wait seconds;

        if ( common_scripts\utility::flag( there ) || !isdefined( level.yuri ) || !is_ghost( level.yuri ) )
            continue;

        node = getent( place, "targetname" );
        spot = start_of( node, "yuri", scene );

        if ( distance( level.yuri.origin, spot ) < 260 ) // he comes, is stuck, or is in the scene already
        {
            near = near + 1;

            if ( near > 1 )
            {
                say( "the ghost is taken as arrived, " + scene );
                level.yuri notify( "goal" );
            }

            continue;
        }

        level.yuri forceteleport( spot, level.yuri.angles );
        near = 0;
        say( "the ghost is put where the mission waits for him, " + scene );
    }
}

// The mission's Yuri presses the button as soon as somebody is in the lift, after 0.87 seconds. Now his hand is slow: there are three seconds in which player two can do
// it with his key. After that, or when this never runs to its end, the button is pressed all the same.
presses_the_button()
{
    level endon( "cw3_over" );
    common_scripts\utility::flag_wait( "player_in_elevator" );

    if ( !part( "button" ) || !isdefined( level.yuri ) || !is_ghost( level.yuri ) )
        return;

    wait 0.1; // the mission begins the scene, one step late if his last one has only just begun
    yuri = level.yuri;
    two = level.player2;
    maps\_anim::anim_set_rate_single( yuri, "elevator_press_button", 0.2 );
    two thread hint( "You are Yuri. Press [{+activate}] for the top floor.", 3 );
    until = gettime() + 3000;
    before = 1;
    pressed = 0;

    while ( gettime() < until && !pressed && !common_scripts\utility::flag( "elevator_button_pressed" ) )
    {
        wait 0.05;
        now = two usebuttonpressed();
        pressed = now && !before && is_up( two );
        before = now;
    }

    if ( pressed )
        say( "presses the button" );

    two thread hint( "", 0.05 );

    if ( isdefined( yuri ) )
        maps\_anim::anim_set_rate_single( yuri, "elevator_press_button", 1 );
}

// ---- in Yuri's head

// self: player two. While the mission's Yuri does something for him he sees with that one's eyes. The picture stays upright, turns with the head, but gently, and he can look
// around himself. target: where he looks first, or nothing for straight ahead.
sees_with( man, target )
{
    self notify( "cw3_new_view" );
    self unlink();
    self setstance( "stand" );
    self allowcrouch( 0 );
    self allowprone( 0 );
    look = self wants_to_see( man );
    eyes = common_scripts\utility::spawn_tag_origin();
    eyes.angles = ( 0, look[1], 0 );
    eyes.origin = before_the_eyes( man, eyes.angles ) - anglestoup( eyes.angles ) * 60;
    self maps\_cw3::set_down( eyes.origin );

    if ( isdefined( target ) )
        self setplayerangles( vectortoangles( target - man gettagorigin( "tag_eye" ) ) );
    else
        self setplayerangles( eyes.angles );

    self playerlinktodelta( eyes, "tag_origin", 1, 60, 60, 35, 40 );
    self freezecontrols( 0 );

    if ( isdefined( self.cw3_eyes ) )
        self.cw3_eyes delete();

    self.cw3_eyes = eyes;
    self thread goes_with_the_head( man, eyes );
    self thread clear_view( man );
}

// Sometimes the mission changes Yuri's pose from one step to the next: 4.4 seconds after player one's jump his head is 36 units away at once. The picture glides there. The fastest
// real movement is 13.8 units a step, his jump; while he looks back at player one it is 3, and one more for the turning.
goes_with_the_head( man, eyes )
{
    level endon( "cw3_over" );
    self endon( "cw3_new_view" );
    picture = before_the_eyes( man, eyes.angles );

    while ( isdefined( man ) && isdefined( eyes ) )
    {
        look = self wants_to_see( man );
        eyes.angles = ( turned( eyes.angles[0], angleclamp180( look[0] ) * 0.6 ), turned( eyes.angles[1], look[1] ), 0 );
        most = 15;

        if ( isdefined( self.cw3_watches ) )
            most = 4;

        way = before_the_eyes( man, eyes.angles ) - picture;

        if ( length( way ) > most )
            way = vectornormalize( way ) * most;

        picture += way;
        eyes.origin = picture - anglestoup( eyes.angles ) * 60; // 60: see feet_under_the_eyes()
        self hide(); // there is one Yuri only
        self no_obstacle();
        self enableinvulnerability();
        wait 0.05;
    }
}

// self: player two. Where Yuri's head points, unless the scene has something better: a direction (cw3_faces), or player one (cw3_watches).
wants_to_see( man )
{
    if ( isdefined( self.cw3_faces ) )
        return ( 5, self.cw3_faces, 0 );

    if ( isdefined( self.cw3_watches ) )
        return vectortoangles( self.cw3_watches geteye() - man gettagorigin( "tag_eye" ) );

    return man gettagangles( "tag_eye" );
}

// The picture lags behind the head, so it is taken in front of the eyes in the direction of the picture and not of the head: otherwise he would look into his own head
// whenever Yuri looks over his shoulder.
before_the_eyes( man, angles )
{
    return man gettagorigin( "tag_eye" ) + anglestoforward( ( 0, angles[1], 0 ) ) * 9;
}

// A head jerks about, and whoever sees through its eyes gets sick. The first 8 degrees are left out, the rest takes its time: at most 120 degrees a second. It counts from those 8 on,
// so that a turn begins and ends softly: else each one starts with a jolt.
turned( from, to )
{
    way = angleclamp180( to - from );
    step = min( 6, ( abs( way ) - 8 ) * 0.15 );

    if ( step <= 0 )
        return from;

    if ( way < 0 )
        return from - step;

    return from + step;
}

// self: player two. What the mission made for player one's eyes alone, and helmets that are over Yuri's face or right in front of it.
clear_view( man )
{
    level endon( "cw3_over" );
    self endon( "cw3_new_view" );
    things = [];
    step = 0;

    while ( isdefined( man ) )
    {
        if ( step % 5 == 0 )
            things = things_in_the_way();

        step++;

        foreach ( thing in things )
        {
            if ( !isdefined( thing ) )
                continue;

            if ( self may_be_seen( thing, man gettagorigin( "tag_eye" ) ) )
                thing showonclient( self );
            else
                thing hideonclient( self );
        }

        wait 0.05;
    }
}

things_in_the_way()
{
    things = all_arms();

    foreach ( model in getentarray( "script_model", "classname" ) )
    {
        if ( model.model == "dub_juggernaut_helmet" || isdefined( model.animname ) && ( model.animname == "player_body_jugg" || model.animname == "intro_player_gun" ) )
            things[things.size] = model;
    }

    return things;
}

// self: player two
may_be_seen( thing, eyes )
{
    if ( !isdefined( thing.animname ) )
        return distance( thing.origin, eyes ) > 24; // the helmet in Yuri's hand in the lift, first his own and then Price's. It is 9 units wide to each side, the picture 9 in front of the eyes

    switch ( thing.animname )
    {
        case "intro_yuri_helmet": // he puts it on in the van
            return distance( thing.origin, eyes ) > 14;
        case "player_body_jugg": // player one looks down at it in the van. From the side it is a man who is folded over backwards
            return 0;
        case "intro_player_gun": // it lies on Price's knees. From the doors on player one has his own
            return !common_scripts\utility::flag( "intro_truck_left" );
    }

    return isdefined( self.cw3_price_lies ); // player one's arms: for everybody else they hang in the air
}

// self: player two. The scene is over: he stands where that Yuri stands, and is free. unseen: that Yuri is a ghost from now on.
walks_on( man, unseen )
{
    self notify( "cw3_scene_over" );
    facing = self getplayerangles();
    spot = room_in_the_lift( man.origin );
    self out_of_yuris_place();
    self.cw3_faces = undefined;
    self.cw3_watches = undefined;
    self.cw3_price_lies = undefined;
    self.cw3_own_way = undefined;
    level.player.cw3_jumped = 1; // maps\_cw3 has not looked since the scene began: how far player one came in it is no jump
    level.player showonclient( self );
    self show();
    self showviewmodel();
    self freezecontrols( 0 );
    self enableweapons();

    if ( starts_in_armour() && !common_scripts\utility::flag( "remove_player_juggernaut" ) )
        self allowprone( 0 ); // see armour()

    if ( !unseen )
        man showonclient( self );

    if ( unseen || !( self maps\_cw3::move_beside( level.player ) ) )
        self maps\_cw3::set_down( spot );

    self setplayerangles( ( 0, facing[1], 0 ) );
}

// In the second lift the mission's Yuri stands with his feet in the wall beside the door (x -554, the wall begins at -544; an actor may do that). A player is 15 units wide to each
// side and would be stuck in it. The walls: x -696 to -544, y -220 to -68. Any other spot stays as it is.
room_in_the_lift( spot )
{
    if ( spot[0] < -720 || spot[0] > -530 || spot[1] < -240 || spot[1] > -50 )
        return spot;

    return ( max( -677, min( -563, spot[0] ) ), max( -201, min( -87, spot[1] ) ), spot[2] + 1 );
}

// The scene in the van, 30 seconds. Yuri sits beside Price, puts his helmet on, rams the doors open and walks out firing. From the doors on the gun is player two's own: he
// aims and fires himself. (That Yuri fires too, for player one's eyes.)
in_the_van()
{
    level endon( "cw3_over" );

    if ( !part( "van" ) || !starts_in_the_van() )
        return;

    while ( !isdefined( level.yuri ) || !( level.player islinked() ) )
    {
        if ( common_scripts\utility::flag( "intro_complete" ) )
            return;

        wait 0.05;
    }

    two = level.player2;
    man = level.yuri;
    two on_his_own();
    two disableweapons();
    two hideviewmodel();
    price = price_in_the_van();
    two sees_with( man, level.player geteye() );
    two thread van_from_inside( man, price );
    two thread not_the_inside_of_the_helmet( man );
    say( "is Yuri, in the van" );
    man waittill( "anim_complete" );
    two walks_on( man, part( "ghost_street" ) );

    if ( !part( "ghost_street" ) )
    {
        man solid_again();
        man.no_friendly_fire_penalty = undefined;
    }

    two_can_be_hurt();
    two thread hint( "Lead the way to the hotel. Price follows you.", 6 );
    level.player thread hint( "Follow Yuri. He is your partner.", 6 );
    say( "walks on as Yuri" );
}

// The mission has nobody in the van who looks like Price from the side: its body there is for player one's eyes alone, and he himself is thrown about in the scene, once right through
// the wall. So a body in the armour sits in his place, for player two alone: Yuri's own way to sit, turned round to the other bench. Its eyes are 4 units from player one's (OBSERVED in the
// animations). It begins in the middle, where Yuri sits quietly, and slowly, so that the two don't move alike.
price_in_the_van()
{
    way = level.scr_anim["yuri"]["intro_yuri"];
    price = maps\_utility::spawn_anim_model( "player_body_jugg", ( 6592, -274, 46 ) );
    price.animname = "cw3_price";
    price hideonclient( level.player );
    price animscripted( "cw3_price", ( 6930.5, -137.1, 7 ), ( 0, 175, 0 ), way );
    price setanimtime( way, 0.42 );
    price setflaggedanim( "cw3_price", way, 1, 0, 0.3 );
    return price;
}

// self: player two. When the doors fly open the mission shows its Yuri, with the helmet on, in the middle of a step. van_from_inside() would hide him one step later.
not_the_inside_of_the_helmet( man )
{
    level endon( "cw3_over" );
    self endon( "cw3_scene_over" );
    man waittillmatch( "single anim", "ram_door" );
    waittillframeend;
    man hideonclient( self );
}

// self: player two. price: who sits in player one's place until the doors open.
van_from_inside( man, price )
{
    level endon( "cw3_over" );
    self endon( "cw3_scene_over" );
    begun = gettime();
    told = 0;
    armed = 0;

    for ( ;; )
    {
        if ( isdefined( price ) )
            level.player hideonclient( self );
        else
            level.player showonclient( self );

        if ( !told && gettime() - begun > 2500 ) // until then it is dark
        {
            told = 1;
            self thread hint( "You are Yuri. The man next to you is Price.", 6 );
        }

        if ( common_scripts\utility::flag( "intro_truck_left" ) )
        {
            man hideonclient( self ); // this body has the helmet on, and he would look at it from the inside
            man no_obstacle(); // he fires from the middle of it
            man.no_friendly_fire_penalty = 1;
            self.cw3_faces = man.angles[1]; // the head looks here and there, and nobody can aim like that

            if ( !armed )
            {
                armed = 1;

                if ( isdefined( price ) )
                    price delete(); // player one gets up now and walks out himself

                level.player showonclient( self );
                self showviewmodel();
                self enableweapons();
                self thread hint( "Fire: [{+attack}]", 3 );
            }
        }

        wait 0.05;
    }
}

// The helicopter hits the lift: 35 seconds to the end of Price's jump. Yuri burns, gets rid of his armour, calls the second lift, shoots its glass away, jumps, and turns round to
// Price, who comes after him. If player one misses, the mission fails as before.
in_the_crash()
{
    level endon( "cw3_over" );

    if ( !part( "jump" ) )
        return;

    common_scripts\utility::flag_wait( "yuri_no_juggernaut_spawned" );
    two = level.player2;

    if ( !isdefined( level.yuri ) || !is_up( two ) )
    {
        two.cw3_not_yuri = 1;
        say( "can't be Yuri in the lift" ); // he sees Price's scene with him, as before
        return;
    }

    man = level.yuri;
    two on_his_own();
    two hide();
    two disableweapons();
    two hideviewmodel();
    two thread fade( 1, 0.05 ); // the hit
    wait 0.15; // the mission puts its new Yuri into the first pose
    two sees_with( man );
    two thread fade( 0, 0.4 );
    two thread hint( "You are Yuri. Your armour is burning!", 4 );
    two thread price_on_the_floor( man );
    two thread to_the_other_lift( man );
    say( "is Yuri, in the broken lift" );
    common_scripts\utility::flag_wait( "player_finished_jump_to_replacement_elevator" );
    wait 0.1; // the mission makes the second lift and its Yuri solid again
    two walks_on( man, part( "ghost_top" ) );
    say( "stands in the second lift as Yuri" );
}

// self: player two. The second lift is south of the first one. Yuri looks back over his shoulder while he is still in the air; player two sees where he jumps to, and then
// turns round to player one.
to_the_other_lift( man )
{
    level endon( "cw3_over" );
    self endon( "cw3_scene_over" );
    common_scripts\utility::flag_wait( "elevator_initial_short_drop" );
    self thread hint( "This lift won't hold. You jump first!", 2.5 );

    if ( part( "glass" ) )
        self thread shoots_the_glass( man );

    wait 2;
    self.cw3_faces = -85;
    common_scripts\utility::flag_wait( "elevator_initial_big_drop" ); // he is in the air
    wait 0.9;
    self.cw3_faces = undefined;
    self.cw3_watches = level.player;

    if ( !common_scripts\utility::flag( "update_obj_pos_elevator_jump_complete" ) ) // he may leap as soon as the second lift is there, before Yuri does
        self thread hint( "You made it. Now Price has to jump!", 5 );
}

// self: player two. For half of the scene Price lies on his back while Yuri takes the armour off him. Player one's body can't lie: it stands up to 40 units deep in the floor,
// and beside the place where Yuri's hands are. As long as he lies there player two sees the arms of the scene and the chest plate instead.
price_on_the_floor( man )
{
    level endon( "cw3_over" );
    self endon( "cw3_scene_over" );

    while ( isdefined( man ) )
    {
        if ( lies_on_the_floor( man.origin[2] ) )
        {
            self.cw3_price_lies = 1;
            level.player hideonclient( self );
        }
        else
        {
            self.cw3_price_lies = undefined;
            level.player showonclient( self );
        }

        wait 0.05;
    }
}

// Where player one's picture is taken: 60 units over the thing he is tied to, along its tilt.
lies_on_the_floor( floor )
{
    arms = level.player_arms; // cameras() keeps the pair he hangs on there

    if ( !isdefined( arms ) || !( level.player islinked() ) || common_scripts\utility::flag( "replacement_elevator_in_position" ) )
        return 0;

    head = arms gettagorigin( "tag_player" ) + anglestoup( arms gettagangles( "tag_player" ) ) * 60;
    return head[2] < floor + 45;
}

// self: player two. His click fires Yuri's pistol, and the glass of the second lift breaks as soon as that lift is there. Without it Yuri breaks it when he jumps.
shoots_the_glass( man )
{
    level endon( "cw3_over" );
    level endon( "elevator_break_glass" );
    self endon( "cw3_scene_over" );
    wait 2.5; // Yuri takes his pistol
    self thread hint( "Shoot the glass away: [{+attack}]", 3 );
    self clicks();
    self fires( man );
    common_scripts\utility::flag_wait( "replacement_elevator_in_position" );
    say( "shoots the glass away" );
    level notify( "elevator_break_glass" );
}

// ---- the second lift and the top floor

ghost_at_the_top()
{
    level endon( "cw3_over" );

    if ( !part( "ghost_top" ) || first_part() > 0 )
        return;

    if ( starts_in_armour() )
    {
        common_scripts\utility::flag_wait( "player_finished_jump_to_replacement_elevator" );
        wait 0.1; // the mission makes him solid again
    }

    if ( !isdefined( level.player2.cw3_head ) || level.player2.cw3_head != "head_hero_yuri_a" )
        level.player2 change_body( "body_juggernaut_nogear", "head_hero_yuri_a" );

    // When the restaurant falls the mission puts its Yuri under the steel bar. He is seen again as soon as player two is out of sight, in player one's scene.
    while ( !common_scripts\utility::flag( "restaurant_destruction_player_over_ledge" ) && !( common_scripts\utility::flag( "restaurant_destruction" ) && isdefined( level.player2.cw3_ride ) ) )
    {
        if ( isdefined( level.yuri ) )
            level.yuri is_not_seen();

        level.player notify( "done_player_keep_away_from_yuri" );
        wait 0.05;
    }

    if ( isdefined( level.yuri ) )
        level.yuri is_seen_again();
}

// The doors open at the top and Yuri throws a grenade out. The mission's one flies in any case; player two can throw one of his own.
throws_a_grenade()
{
    level endon( "cw3_over" );

    if ( !part( "ghost_top" ) || !part( "grenade" ) )
        return;

    common_scripts\utility::flag_wait( "top_floor_yuri_grenade_start" );
    two = level.player2;

    if ( maps\_cw3::is_free( two ) )
    {
        if ( !( two hasweapon( "fraggrenade" ) ) )
            two giveweapon( "fraggrenade" );

        two thread hint( "Throw a grenade out of the lift: [{+frag}]", 4 );
    }

    // The one in the unseen Yuri's hand would hang in the air.
    while ( !common_scripts\utility::flag( "top_floor_yuri_grenade_thrown" ) )
    {
        foreach ( model in getentarray( "script_model", "classname" ) )
        {
            if ( model.model == "projectile_m67fraggrenade" )
                model hide();
        }

        wait 0.05;
    }
}

// ---- the split and the end ------------------------------------------------------------------------
//
// The helicopter shoots the restaurant's floor away, a steel bar pins Yuri down and Price has to go on without him. From there
// on player two is Yuri: he lies there and sees Price leave, pulls himself free, drags himself up the stairs after him, comes
// just in time to shoot at Makarov, and is shot himself. The rest he sees through Price's eyes, and his keys help Price.
// The mission never waits for player two: whatever he does, each part ends when Price gets to the next one.

yuri()
{
    level endon( "cw3_over" );
    two = level.player2;
    part = first_part();

    if ( part == 0 )
    {
        common_scripts\utility::flag_wait( "restaurant_destruction_player_over_ledge" );

        if ( isdefined( level.yuri ) )
        {
            level.yuri is_seen_again();
            two pinned();
            two pulls_free();
        }
        else
        {
            common_scripts\utility::flag_wait( "restaurant_sequence_complete" );
        }
    }

    if ( part <= 1 )
        two after_price();

    if ( part <= 2 )
        two showdown();

    two through_prices_eyes();
}

// Where the level starts: 0 before the split, 1 after it, 2 at the crash site, 3 when Yuri is dead.
first_part()
{
    switch ( level.start_point )
    {
        case "restaurant_exit":
        case "finale_chopper_sequence":
            return 1;
        case "finale_crash_site":
            return 2;
        case "finale_beatdown":
        case "finale_ending":
            return 3;
    }

    return 0;
}

// self: player two. A line in the middle of his screen; the new one takes the place of the old one.
// When a checkpoint is loaded the game sends his PC only texts that were not there at the checkpoint: a line that stood there is gone for good (seen in the
// run 2026-12-24-16-36-48). So it is written again every 2 seconds, each time with other colours in front of it, which nobody sees.
hint( words, seconds )
{
    self notify( "cw3_hint" );
    self endon( "cw3_hint" );

    if ( !isdefined( self.cw3_hint ) )
    {
        line = newclienthudelem( self );
        line.alignx = "center";
        line.aligny = "middle";
        line.horzalign = "center";
        line.vertalign = "middle";
        line.y = 90;
        line.fontscale = 1.6;
        line.sort = 5;
        self.cw3_hint = line;
    }

    self.cw3_hint settext( words );
    self.cw3_hint.alpha = 1;

    for ( n = 1; seconds > 2; n++ )
    {
        wait 2;
        seconds -= 2;
        self.cw3_hint settext( unseen( n ) + words );
    }

    wait seconds;
    self.cw3_hint fadeovertime( 0.5 );
    self.cw3_hint.alpha = 0;
}

// A number as colours: 12 is ^1^2, and ^7 (white) after it.
unseen( number )
{
    digits = "" + number;
    colours = "";

    for ( i = 0; i < digits.size; i++ )
        colours += "^" + getsubstr( digits, i, i + 1 );

    return colours + "^7";
}

// self: player two. His screen alone goes black, or comes back.
fade( alpha, seconds )
{
    if ( !isdefined( self.cw3_black ) )
    {
        self.cw3_black = maps\_hud_util::create_client_overlay( "black", 0, self );
        self.cw3_black.sort = 2;
    }

    self.cw3_black fadeovertime( seconds );
    self.cw3_black.alpha = alpha;
    wait seconds;
}

pain( strength )
{
    self thread maps\dubai_finale::play_fullscreen_blood_splatter_alt( 3, 0.2, 2, strength );
    self playlocalsound( "breathing_hurt" );
}

// self: player two. From here maps\_cw3 leaves him alone, and nobody can hurt him.
on_his_own()
{
    self.cw3_own_way = 1;

    if ( isdefined( self.cw3_ride ) )
        self maps\_cw3::leave_ride();

    self unlink();
    self.cw3_held = undefined;
    self enableinvulnerability();
}

// self: player two. He sees with Yuri's eyes and looks around himself, as far as the arcs around "ahead" let him; first he looks
// at "target". The camera stays upright and a little in front of the face, so that he sees his body and not the inside of his
// head. floor: where that Yuri has to stand; player two is there too when Yuri is somewhere else.
in_yuris_place( man, ahead, target, side, up, down, floor )
{
    self notify( "cw3_new_view" );
    self unlink();
    self setstance( "stand" );
    self allowcrouch( 0 );
    self allowprone( 0 );
    eyes = common_scripts\utility::spawn_tag_origin();
    eyes.origin = feet_under_the_eyes( man, floor, ( 0, 0, 0 ) );
    facing = vectortoangles( ahead - eyes.origin );
    eyes.angles = ( 0, facing[1], 0 );
    self maps\_cw3::set_down( eyes.origin );
    self setplayerangles( vectortoangles( target - ( eyes.origin + ( 0, 0, 60 ) ) ) );
    self playerlinktodelta( eyes, "tag_origin", 1, side, side, up, down );
    self freezecontrols( 0 );

    if ( isdefined( self.cw3_eyes ) )
        self.cw3_eyes delete();

    self.cw3_eyes = eyes;
    self thread follow_the_head( man, eyes, floor );
}

// A little in front of the face, so that he does not see the inside of the head.
face_of( man )
{
    face = man gettagorigin( "tag_eye" ) + anglestoforward( man gettagangles( "tag_eye" ) ) * 8;

    if ( isdefined( man.cw3_aims ) ) // the arm with the pistol goes up right in front of his face: over it, or the sleeve fills the picture
        face += ( 0, 0, 9 );

    return face;
}

// The camera is 60 units above the feet, along the tilt of the thing he is tied to and not straight up: seen in the run 2026-12-24-15-34-29, up to 40
// units beside the head when that was forgotten.
feet_under_the_eyes( man, floor, tilt )
{
    feet = face_of( man ) - anglestoup( tilt ) * 60;

    if ( isdefined( floor ) && distance( feet, floor ) > 250 )
        return floor;

    return feet;
}

// in_his_head: the view turns with it, too. Place and tilt then change in the same step, or the camera swings around the head.
follow_the_head( man, eyes, floor, in_his_head )
{
    level endon( "cw3_over" );
    self endon( "cw3_new_view" );

    while ( isdefined( man ) && isdefined( eyes ) )
    {
        if ( !isdefined( in_his_head ) )
        {
            eyes moveto( feet_under_the_eyes( man, floor, ( 0, 0, 0 ) ), 0.1 );
        }
        else if ( isdefined( level.makarov ) )
        {
            eyes.angles = self yuris_look( man );
            eyes.origin = feet_under_the_eyes( man, floor, eyes.angles );
        }

        self hide(); // there is one Yuri only
        self no_obstacle(); // under the rubble he would be an unseen pillar in Price's straight way out
        self enableinvulnerability();
        wait 0.05;
    }
}

out_of_yuris_place()
{
    self notify( "cw3_new_view" );
    self unlink();
    self solid_again();

    if ( isdefined( self.cw3_eyes ) )
        self.cw3_eyes delete();

    self.cw3_eyes = undefined;
    self allowcrouch( 1 );
    self allowprone( 1 );
}

// self: player two. Price climbs down to him, they talk, Price leaves.
pinned()
{
    self on_his_own();
    self thread fade( 1, 0.25 );
    wait 0.3;
    self disableweapons();
    self hideviewmodel();
    self in_yuris_place( level.yuri, level.player.origin, level.player geteye(), 70, 50, 40 );
    self change_body( "body_juggernaut_nogear", "head_hero_yuri_a" );
    say( "is Yuri now, pinned down" );
    self thread fade( 0, 0.7 );
    self thread hint( "You are Yuri. A steel bar pins you down.", 6 );

    while ( !common_scripts\utility::flag( "restaurant_sequence_complete" ) )
    {
        // Price's scene shows only his arms and legs, which float in the air for everybody else. Player two sees the whole man.
        foreach ( model in getentarray( "script_model", "classname" ) )
        {
            if ( isdefined( model.animname ) && ( model.animname == "player_rig" || model.animname == "player_body" ) )
                model hideonclient( self );
        }

        self disableweapons();
        wait 0.05;
    }

    self.cw3_way_out = level.player.origin; // he stood there, so there is room
}

// self: player two
pulls_free()
{
    level.player thread runs_alone();
    self thread hint( "Price has to go on without you.", 3 );
    wait 3;
    self thread hint( "Press [{+activate}] again and again to pull yourself free", 600 ); // as long as he lies there
    pulled = 0;
    before = 1;

    while ( pulled < 16 && !too_late_for_the_stairs() )
    {
        wait 0.05;
        self disableweapons();
        now = self usebuttonpressed();

        if ( now && !before )
        {
            pulled += 1; // (not ++: it is no whole number any more, and the game only counts whole numbers up)
            self viewkick( 6, self.origin + ( 0, 0, 20 ) );

            if ( int( pulled ) % 5 == 0 )
                self thread pain( 0.7 );
        }
        else if ( pulled > 0.04 )
        {
            pulled -= 0.04;
        }

        before = now;
    }

    say( "pulled himself free" );
    self thread hint( "", 0.05 );
    self fade( 1, 0.4 );
    self out_of_yuris_place();
    level.yuri hide(); // from here player two is the one who walks around
    level.yuri setcontents( 0 ); // and nobody bumps into the one he can't see
    self maps\_cw3::set_down( self.cw3_way_out );
    self setplayerangles( ( 0, 45, 0 ) );
}

// self: player one. He has ten seconds for each part of the way, and nobody told him that the other one can't come yet.
runs_alone()
{
    level endon( "cw3_over" );
    self maps\_cw3::words( "Yuri can't come yet. Run, up to the roof!" );
    wait 4;
    self maps\_cw3::no_words();
}

too_late_for_the_stairs()
{
    return common_scripts\utility::flag( "player_started_draw" ) || common_scripts\utility::flag( "end_finale_showdown" );
}

// self: player two. Wounded, without a gun, up the stairs to the roof. There he sees the helicopter with Price come down.
after_price()
{
    level endon( "cw3_over" );

    while ( isdefined( self.cw3_held ) || !isalive( self ) ) // (a later start point: maps\_cw3 has to place him first)
        wait 0.05;

    self on_his_own();

    if ( level.start_point == "restaurant_exit" )
        self.cw3_way_out = ( -1139, -174, 7608 ); // the same place, see pinned()

    self change_body( "body_juggernaut_nogear", "head_hero_yuri_a" );
    self show();
    self showviewmodel();
    self freezecontrols( 0 );
    self allowsprint( 0 );
    self setmovespeedscale( 0.75 );
    self thread fade( 0, 1 );
    self thread hint( "Follow Price up to the roof. [{+gostand}] climbs.", 15 ); // on the way is a ledge nobody gets over without that key
    say( "goes after Price" );
    self.cw3_hands_at = 0;
    ground = spawnstruct();
    ground.first_at = self.origin;
    hurts = gettime() + 6000;
    unseen = 0;
    dark = 0;

    while ( !too_late_for_the_stairs() )
    {
        self enableinvulnerability();
        self no_obstacle(); // he is slow, the way is narrow, and Price has ten seconds for each part of it

        // The mission's black screen is there for both. Nobody walks around on a roof while he sees nothing.
        if ( ( level.black_overlay.alpha > 0.5 ) != dark )
        {
            dark = !dark;
            self freezecontrols( dark );
        }

        if ( self getcurrentweapon() != "freerunner" && self.cw3_hands_at < gettime() )
            self empty_hands();

        if ( gettime() > hurts )
        {
            hurts = gettime() + 12000;
            self thread pain( 0.5 );
        }

        // Price must not find him walking through the pictures of the crash site
        if ( !unseen && common_scripts\utility::flag( "finale_chopper_crash_complete" ) )
        {
            unseen = 1;
            self hideonclient( level.player );
        }

        // Falling off would set off the mission's own trap, and that one kills Price.
        if ( self is_under_the_floor() )
            fell = self back_from_below( ground );
        else
            fell = self maps\_cw3::keep_from_falling( ground, 90 );

        if ( fell )
            say( "fell, back on firm ground" );

        if ( fell == 2 )
            self thread maps\_cw3::stand_still( 3 );

        wait 0.05;
    }

    self notify( "cw3_stand_still" ); // the last fight decides itself when his keys count
    self solid_again();
    self allowsprint( 1 );
    self setmovespeedscale( 1 );
}

// The restaurant's floor hangs down to the west. Price leaves it from its lower edge, at 7608, and from there it only goes up. Whoever steps
// off that edge is in the mission's trap (below 7584) long before the usual depth, and beside it is a pit (7592) without a way out.
is_under_the_floor()
{
    if ( !isdefined( self.cw3_way_out ) )
        return 0; // a later start point

    speed = self getvelocity();
    return self.origin[2] + speed[2] * 0.05 < self.cw3_way_out[2] - 15; // where he is in the next step. Two steps ahead a jump on the spot was a fall
}

back_from_below( ground )
{
    spot = ground.first_at;

    if ( isdefined( ground.firm_at ) )
        spot = ground.firm_at;

    self maps\_cw3::set_down( spot );
    ground.was_at = undefined;
    return ground maps\_cw3::fell_again();
}

empty_hands()
{
    self takeallweapons();
    self giveweapon( "freerunner" );
    self switchtoweapon( "freerunner" );
    self enableweapons();
    self.cw3_hands_at = gettime() + 1000; // his PC needs a moment to change hands
}

// self: player two. Makarov walks up to Price to shoot him. The mission's Yuri steps in, and player two is that Yuri: he aims
// and shoots himself. When Makarov shoots back and how it ends is the mission's own scene.
// He sees Makarov with Yuri's eyes, and Yuri's own arms with the pistol.
in_yuris_head( man, floor )
{
    man.cw3_aims = 1;
    self notify( "cw3_new_view" );
    self unlink();
    self setstance( "stand" );
    self allowcrouch( 0 );
    self allowprone( 0 );
    eyes = common_scripts\utility::spawn_tag_origin();
    eyes.angles = self yuris_look( man );
    eyes.origin = feet_under_the_eyes( man, floor, eyes.angles );
    self maps\_cw3::set_down( eyes.origin );
    self setplayerangles( eyes.angles );
    self playerlinktoabsolute( eyes, "tag_origin" );
    self freezecontrols( 0 ); // tied like this he can't turn, but his click arrives

    if ( isdefined( self.cw3_eyes ) )
        self.cw3_eyes delete();

    self.cw3_eyes = eyes;
    self thread follow_the_head( man, eyes, floor, 1 );
}

// At Makarov: he must see whom he shoots, and in the ten seconds before the scene the head of the waiting Yuri hangs down to one side. When he is hit, where the head points.
yuris_look( man )
{
    if ( isdefined( self.cw3_falls ) )
        return man gettagangles( "tag_eye" );

    return vectortoangles( level.makarov gettagorigin( "tag_eye" ) - face_of( man ) );
}

// Shortly before the two shoot, time slows down for both players and he is asked to shoot. The scene waits for nobody: without his
// click the mission's Yuri fires by himself.
shoots_first( man )
{
    level endon( "start_finale_showdown" );

    if ( common_scripts\utility::flag( "start_finale_showdown" ) )
        return;

    scene = level.scr_anim["player_rig"]["finale_draw"];
    seconds = getanimlength( scene );

    while ( !isdefined( level.player_rig ) || level.player_rig getanimtime( scene ) * seconds < seconds - 1 )
        wait 0.05;

    level thread time_slows();
    self thread hint( "Press [{+attack}] to shoot!", 2 );
    say( "is asked to shoot" );
    self clicks();
    level notify( "cw3_shot" );
    man showonclient( level.player );
    self fires( man );
    self thread hint( "", 0 );
    say( "shoots first" );
}

time_slows()
{
    maps\_utility::slowmo_setspeed_slow( 0.4 );
    maps\_utility::slowmo_setlerptime_in( 0.1 );
    maps\_utility::slowmo_setlerptime_out( 0.1 );
    maps\_utility::slowmo_lerp_in();
    level common_scripts\utility::waittill_any( "cw3_shot", "start_finale_showdown", "cw3_over" );
    maps\_utility::slowmo_lerp_out();
}

// Until he is hit, every further click is a shot too.
shoots_on( man )
{
    level endon( "cw3_over" );
    self endon( "cw3_hit" );

    for ( ;; )
    {
        self clicks();
        self fires( man );
    }
}

// A new press, not one that is still held from before.
clicks()
{
    while ( self attackbuttonpressed() )
        wait 0.05;

    while ( !self attackbuttonpressed() )
        wait 0.05;
}

fires( man )
{
    playfxontag( common_scripts\utility::getfx( "yuri_muzzle_flash" ), man, "TAG_FLASH" );

    foreach ( player in level.players )
        player playlocalsound( "weap_usp45_fire_plr" );
}

showdown()
{
    self on_his_own();
    self freezecontrols( 1 );
    self fade( 1, 0.4 );

    // When the level starts at the crash site the two men come some seconds later. Until then he stays where the level put him, far
    // below in the street, and must not walk into the mission's triggers there. He does not wait on the roof: the command that
    // waits_for_his_scene() is about also has to bring Makarov to his place.
    while ( !isdefined( level.makarov ) || !isdefined( level.yuri ) )
    {
        if ( common_scripts\utility::flag( "end_finale_showdown" ) )
            return;

        self freezecontrols( 1 );
        wait 0.05;
    }

    wait 0.2; // the mission has given both their first orders

    if ( isdefined( level.player_rig ) )
        level.player_rig hideonclient( self ); // Price's arms, made for his own eyes. In front of anybody else they hang in the air

    node = getent( "finale_scripted_node", "targetname" );
    floor = start_of( node, "yuri", "finale_showdown" );
    man = level.yuri;
    man hide(); // Price sees nobody there before the scene begins
    man waits_for_his_scene( node, "finale_showdown" );
    wait 0.1; // he takes up the pose
    self takeallweapons(); // the pistol is in Yuri's own hand
    self hideviewmodel();
    self in_yuris_head( man, floor );
    man show();
    man hideonclient( level.player );
    self thread fade( 0, 0.6 );
    self thread hint( "You are Yuri. Get ready to shoot Makarov!", 6 );
    say( "is in Yuri's place for the last scene, " + int( distance( self.origin, floor ) ) + " units from its start, Makarov " + int( distance( self.origin, level.makarov.origin ) ) + " away" );
    self shoots_first( man );
    common_scripts\utility::flag_wait( "start_finale_showdown" );
    man showonclient( level.player );
    self thread shoots_on( man );
    wait 2.2; // Makarov's first shot hits him
    self notify( "cw3_hit" );
    self.cw3_falls = 1;
    self thread pain( 1 );
    wait 0.8; // and the second
    self thread pain( 1 );
    say( "is shot" );
    wait 1.9; // the third one hits his head, and he falls on his back
    self fade( 1, 0.1 );
    wait 0.1;
    self.cw3_falls = undefined;
}

start_of( node, who, scene )
{
    return getstartorigin( node.origin, node.angles, level.scr_anim[who][scene] );
}

// self: an actor of the mission. He goes to the place where his scene begins and stands there in its first pose. The mission sends
// him there too, but its command does nothing while one of the two players has a free line to the actor or to the place, wherever
// he looks. For one player that did not matter: the scene itself brings the actor to the right place when it begins.
waits_for_his_scene( node, scene )
{
    self.remove_from_animloop = 1; // since the split he lies in the restaurant, in a loop without an end
    self stopanimscripted();
    node maps\_anim::anim_first_frame_solo( self, scene );
}

// From the crash on each sees scenes made like a film. The arrow to the partner would hang in the picture, and the names of the soldiers. (Not the partner's own
// name: that is drawn wherever he is drawn, see showdown().)
no_names()
{
    level endon( "cw3_over" );

    if ( first_part() < 3 ) // the last start points begin after the crash and never set this
        common_scripts\utility::flag_wait( "finale_chopper_crash_complete" );

    setsaveddvar( "g_friendlyNameDist", 0 ); // as the mission does in its other scenes

    for ( ;; )
    {
        if ( common_scripts\utility::flag( "coop_show_constant_icon" ) )
            common_scripts\utility::flag_clear( "coop_show_constant_icon" ); // maps\_cw3::see_each_other shows it now and then

        wait 0.05;
    }
}

// self: player two. Yuri is dead. The last fight is Price's, and both see it through his eyes.
through_prices_eyes()
{
    level notify( "cw3_finale" );
    get_up();
    self out_of_yuris_place();
    self.cw3_own_way = undefined;
    self takeallweapons();

    if ( isdefined( level.player_rig ) )
        level.player_rig showonclient( self );

    self thread hint( "Yuri is dead. Now you see with Price's eyes.", 4 );
    self thread keys_for_price();
    say( "watches the end" );
    seen = 0;

    for ( ;; )
    {
        keep_still();

        if ( isdefined( self.cw3_ride ) )
        {
            self freezecontrols( 0 ); // tied to the scene he can't move, but his keys arrive

            if ( !seen && isdefined( self.cw3_black ) )
                self thread fade( 0, 1 );

            seen = 1;
        }
        else
        {
            self freezecontrols( 1 );
        }

        wait 0.05;
    }
}

// The last fight asks for keys. Two moments take player two's keys as well: use, twice, when Price has begun to get up, and aim
// and fire again and again while he strangles Makarov. The first two presses of use, which begin it, and the single one in each of
// the two punches (use at once, or Makarov shoots) are read from player one alone.
keys_for_price()
{
    level endon( "cw3_over" );
    self thread helps_to_hold();
    presses = 0;
    before = 1;
    told = 0;
    told_him = 0;

    while ( !common_scripts\utility::flag( "beatdown_tackle_start" ) )
    {
        wait 0.05;
        now = self usebuttonpressed();

        if ( isdefined( level.use_hint_active ) && !isdefined( level.player_beatdown_started ) )
        {
            if ( !told_him )
                self thread hint( "Price has to get up. Tell him to press use!", 3 );

            told_him = 1;
        }
        else if ( isdefined( level.use_hint_active ) )
        {
            if ( !told )
                self thread hint( "Help Price up: press [{+activate}] again and again", 3 );

            told = 1;

            if ( now && !before )
                presses++;
        }

        before = now;

        if ( presses < 2 )
            continue;

        presses = 0;
        common_scripts\utility::flag_set( "beatdown_start_success" );
    }
}

helps_to_hold()
{
    level endon( "cw3_over" );
    aimed = 1;
    fired = 1;
    told = 0;

    for ( ;; )
    {
        level waittill( "sample_button_mash" ); // in every step of the fight, long before it asks for these keys
        waittillframeend; // after the mission has looked at player one's keys
        aims = self adsbuttonpressed();
        fires = self attackbuttonpressed();

        if ( isdefined( level.choke_hint_active ) && isdefined( level.buttonmashhits ) )
        {
            if ( !told )
                self thread hint( "Help Price hold him: aim and fire, again and again", 4 );

            told = 1;

            if ( aims && !aimed )
            {
                level.buttonmashhits |= 1;
                level.buttonmashpressed = 1;
            }

            if ( fires && !fired )
            {
                level.buttonmashhits |= 2;
                level.buttonmashpressed = 1;
            }
        }

        aimed = aims;
        fired = fires;
    }
}

// ---- the end --------------------------------------------------------------------------------------

// After the credits a picture waits for player one's jump key, without an end. Player two gets the same line, his key counts too, and after half a minute
// it goes on by itself.
last_picture()
{
    level endon( "cw3_over" );
    common_scripts\utility::flag_wait( "end_of_credits" );
    two = level.player2;
    two notifyonplayercommand( "cw3_go_on", "+gostand" );
    wait 6.5; // the mission shows another picture first
    line = two maps\_hud_util::createclientfontstring( "hudbig", 1.0 );
    line.x = 0;
    line.y = 190;
    line.alignx = "center";
    line.aligny = "middle";
    line.horzalign = "center";
    line.vertalign = "middle";
    line.sort = 1;
    line.foreground = 1;
    line settext( &"MENU_SP_CONTINUE_TO_SPECIAL_OPS_CAPS" );
    two common_scripts\utility::waittill_any_timeout( 30, "cw3_go_on" );
    level.player notify( "tospecops" );
    line destroy();
}
