// Down the Rabbit Hole (rescue_2): what this mission needs so that two can play it to the end.
//
// The general part (body, weapons, a place beside player one, revive) is maps\_cw3, which calls main() below in the first
// frame, before the mission's _load. Everything here runs beside the mission's own scripts; none of them is changed.
// Both PCs run this in the same step: nothing in here may depend on which PC it is. The mission's course, its start points
// and what was seen working: docs/missions/RESCUE_2.md.
//
// The numbers of places are world coordinates of the mission's own doors.

main()
{
    maps\_cw3::can_begin_at( "yard_one", "start_yard_one" );
    maps\_cw3::can_begin_at( "cavern_breach", "cavern_drop_down" );

    level.cw3_both_fly = 1; // 0: only player one steers the drone, as in the campaign
    level.player maps\_cw3::body( "body_delta_elite_snow_assault_ab", "head_delta_elite_b" );
    level.player2 maps\_cw3::body( "body_delta_elite_snow_assault_aa", "head_delta_elite_d" );
    precacheitem( "usp" );
    level.coop_incap_weapon = "usp"; // the pistol of a downed player; the usual one is not loaded here

    // The mission makes this black screen when it needs it first, for player one alone. This one is for both.
    precacheshader( "black" );
    level.black_overlay = maps\_hud_util::create_client_overlay( "black", 0 );
    level.cw3_camera = 0;
    level thread run();
}

run()
{
    level endon( "cw3_over" );
    level waittill( "load_finished" );
    level thread lift_ride();
    wait 0.05; // the mission makes its flags right after this
    level thread colours();
    level thread cameras();
    level thread same_enemies();
    level thread bay_door();
    level thread hangar_doors();
    level thread goggles();
    level thread count_for_both();
    level thread drone();
    level thread door_breach();
    level thread rope();
    level thread mounted_gun();
    level thread last_stand();
    level thread upstairs();
    level thread ending();
    level thread checkpoints();
    level thread balcony();
    level thread no_way_back();
    level thread floor_breach();
    level thread close_enough();
    level thread mark_on_price();
}

// Begun in the yard nobody has come down with the lift, and at its end the mission gives its objective and the mark on Price. The word
// for that would start the lift's own work as well, so here only the objective, as objectives() in maps/rescue_2_code does it.
// The mission's cavern_setup looks whether it is there already.
mark_on_price()
{
    while ( !isdefined( level.start_point ) )
        wait 0.05;

    if ( level.start_point != "yard_one" )
        return;

    while ( !isdefined( level.price ) )
        wait 0.05;

    wait 1;

    if ( isdefined( level.obj_array ) && isdefined( level.obj_array["open"] ) )
        return;

    objective_add( maps\_utility::obj( "open" ), "active", &"RESCUE_2_OBJ_110" );
    objective_current( maps\_utility::obj( "open" ) );
    objective_onentity( maps\_utility::obj( "open" ), level.price, ( 0, 0, 35 ) );
}

say( text )
{
    maps\_cw3::say( text );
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

// Player one is tied to a pair of arms for the scenes. maps\_cw3 shows a scene to both when it finds the arms in
// level.player_arms, else player two sits where player one sits, with his own eyes and his own gun. level.cw3_camera says
// which of the two it is. He changes over when the mission moves player one from one pair to the other. While he does a scene by
// himself (cw3_turn) nobody moves him from here.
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

        if ( !( lead islinked() ) || !level.cw3_camera )
        {
            level.player_arms = undefined;
            step = 0;

            if ( lead islinked() && !isdefined( partner.cw3_turn ) && isdefined( partner.cw3_ride ) && partner.cw3_ride == "scene" && is_up( lead ) && is_up( partner ) )
                partner maps\_cw3::join_ride( lead );

            continue;
        }

        if ( step % 5 == 0 )
            all = all_arms();

        step++;
        before = level.player_arms;
        level.player_arms = nearest_arms( all, lead, before );

        if ( !isdefined( level.player_arms ) || isdefined( partner.cw3_turn ) || !isdefined( partner.cw3_ride ) || !is_up( lead ) || !is_up( partner ) )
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
        if ( isdefined( model.animname ) && model.animname == "player_rig" )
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

    return helped;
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

// The enemies leave player one alone in some scenes. Then they leave player two alone as well.
same_enemies()
{
    level endon( "cw3_over" );

    for ( ;; )
    {
        wait 0.1;

        if ( is_up( level.player ) && is_up( level.player2 ) && level.player2.ignoreme != level.player.ignoreme )
            level.player2.ignoreme = level.player.ignoreme;
    }
}

// The mission reads the name of its colours from a setting that scripts couldn't see in co-op: it got nothing and set nothing.
// src/scripts.c lets them see it now, so this has nothing to do unless the name is lost all the same. Then the last one is put back.
colours()
{
    level endon( "cw3_over" );
    last = "rescue_2";

    for ( ;; )
    {
        if ( isdefined( level.lvl_visionset ) )
        {
            if ( level.lvl_visionset != "" )
                last = level.lvl_visionset;
            else
            {
                visionsetnaked( last, 0 );
                level.lvl_visionset = last;
                say( "colours " + last );
            }
        }

        wait 0.05;
    }
}

// ---- the lift down --------------------------------------------------------------------------------

// The lift jumps 3000 units up while the screen is black, goes down, is hit and falls. Player two has to stay in it.
lift_ride()
{
    level endon( "cw3_over" );

    if ( level.start_point != "default" && level.start_point != "elevator_down" )
        return;

    two = level.player2;
    two allowjump( 0 );
    begin = gettime();
    let_go = 0;
    hit = 0;
    wait 0.05;

    while ( !common_scripts\utility::flag( "elevator_one_done_moving" ) )
    {
        if ( gettime() - begin < 6400 )
        {
            keep_still(); // player one is frozen as long
        }
        else if ( !let_go )
        {
            let_go = 1;
            two maps\_cw3::release();
        }

        if ( !hit && common_scripts\utility::flag( "elevator_one_ambush" ) )
        {
            hit = 1;
            get_up();
        }

        if ( hit )
            nobody_is_hurt();

        if ( let_go && abs( level.player.origin[2] - two.origin[2] ) > 150 && two maps\_cw3::move_beside( level.player ) )
            say( "back in the lift" );

        wait 0.05;
    }

    two allowjump( 1 );
    two_can_be_hurt();
}

// ---- doors that shut for good ---------------------------------------------------------------------

// A runner shuts the small door to the vehicle hall about seven seconds after he was seen. The mission opens it again only
// when player one comes, so nobody may be locked in behind it.
bay_door()
{
    level endon( "cw3_over" );

    if ( common_scripts\utility::flag( "cave_runner_close_door" ) )
        return;

    common_scripts\utility::flag_wait( "cave_runner_close_door" );
    wait 7.3;
    fetch_back( level.player.origin[1] > -9748, level.player2.origin[1] > -9748, "locked in the hall" );
}

// The big doors of the hall shut behind the snowmobiles. The way out for the players is up the stairs.
hangar_doors()
{
    level endon( "cw3_over" );

    if ( common_scripts\utility::flag( "start_bay_combat" ) )
        return;

    common_scripts\utility::flag_wait( "start_bay_combat" );
    wait 13.3;
    fetch_back( is_outside( level.player ), is_outside( level.player2 ), "locked out of the hall" );
}

is_outside( player )
{
    return player.origin[1] > -7440 && player.origin[2] < -8380;
}

fetch_back( one, two, why )
{
    if ( one == two )
        return;

    lost = level.player2;

    if ( one )
        lost = level.player;

    say( lost.unique_id + " was " + why );
    bring( lost, partner_of( lost ) );
}

bring( lost, other )
{
    for ( tries = 0; tries < 200; tries++ )
    {
        if ( is_up( other ) && lost maps\_cw3::move_beside( other ) )
            return 1;

        wait 0.1;
    }

    return 0;
}

// The mission takes the goggles away in the hall, from player one alone.
goggles()
{
    level endon( "cw3_over" );
    zone = getent( "ai_use_red_cnodes_r9", "targetname" );

    if ( !isdefined( zone ) )
        return;

    zone waittill( "trigger" );
    wait 17;
    two = level.player2;

    if ( isdefined( two.nightvision_enabled ) )
        two nightvisiongogglesforceoff();

    two setactionslot( 1, "" );
}

// ---- the yard -------------------------------------------------------------------------------------

// Two slides go down to it from the balcony, and nobody walks up a slide. The only other way up is in the east: beside the slide onto the containers,
// and from there up another 44 to 75 units. A jump makes 39, more needs a place to climb. READ in the level's walls; nobody has tried it in the
// game, and nothing shows that way. So who lies up there, or behind it on the way from the hall, while the other one has been down here for 30
// seconds, half of the shortest time to bleed out, gets up by himself and is put beside him. If the way can be climbed, a partner who comes back up
// is with him long before that.
balcony()
{
    level endon( "cw3_over" );

    if ( common_scripts\utility::flag( "cavern_drop_down" ) )
        return;

    level endon( "cavern_drop_down" ); // from there on no_way_back does it
    alone = 0;

    for ( ;; )
    {
        wait 0.5;
        player = who_lies_up_there();

        if ( !isdefined( player ) )
        {
            alone = 0;
            continue;
        }

        other = partner_of( player );

        if ( !is_up( other ) || !( other is_in_the_yard() ) )
            continue;

        alone += 0.5;

        if ( alone < 30 && player.laststand_info.bleedout_time > 10 ) // the other one may have gone down long after he was hit
            continue;

        player maps\_laststand::player_laststand_revive_self();
        say( player.unique_id + " lies above the yard and nobody comes up to him, gets up" );
        wait 0.2;

        // Not beside one who steers the drone, slides or is in the air. He is on his feet and can go down himself.
        if ( maps\_cw3::is_free( player ) && maps\_cw3::is_free( other ) && player maps\_cw3::move_beside( other ) )
            player.cw3_jumped = 1; // else maps\_cw3 takes it for a jump of player one and moves player two as well
    }
}

who_lies_up_there()
{
    foreach ( player in level.players )
    {
        if ( isalive( player ) && !is_up( player ) && !( player is_in_the_yard() ) )
            return player;
    }

    return undefined;
}

// Everything but the balcony, with the upper ends of its slides, and what lies behind it: the corridor, the stairs and the hall. The balcony's floor is
// at -8248, the yard goes on below it, lower than -8300. In front of the shut doors of the hall nobody gets further back than -7383, behind them
// nobody further forward than -7439. The containers beside the balcony reach back to -7600: he may stand there and not get any higher.
is_in_the_yard()
{
    if ( self.origin[0] > 6410 )
        return self.origin[1] > -7600;

    return self.origin[1] > -7411 && !( self.origin[0] > 5640 && self.origin[1] < -7100 && self.origin[2] > -8300 );
}

// Three enemies hit by player one bring the drone. Player two's count as well. The mission waits for exactly three.
count_for_both()
{
    level endon( "cw3_over" );
    maps\_utility::array_spawn_function_targetname( "road_fighters", ::hit_by_player_two );

    while ( !common_scripts\utility::flag( "hard_targets_dead" ) )
    {
        if ( level.player_killed_ai_count > 3 )
            level.player_killed_ai_count = 3;

        wait 0.05;
    }
}

hit_by_player_two()
{
    self waittill( "damage", amount, attacker );

    if ( isdefined( attacker ) && attacker == level.player2 && level.player_killed_ai_count < 3 )
        level.player_killed_ai_count++;
}

// ---- the drone ------------------------------------------------------------------------------------

// In the yard player one gets a drone with missiles on a key. Player two gets the same, as in Black Tuesday: one of them steers, the other one keeps
// the enemies off him, because any hit throws him out of the picture. The drone, its missiles, the twelve seconds between two of them and its
// end, when the last cars come, are the mission's own. Nothing waits for either of them.
//
// Two things in the mission look as if they were in the way (rescue_2_code): reaper_player_model has a body that stands where player one stands, whoever
// steers, and predator_shoot_hint looks at player one's fire key. Both wait for the flag uav_in_use. Nobody calls the functions that set it, so
// neither is ever seen. The words here say what the hint was meant to say.
drone()
{
    level endon( "cw3_over" );

    if ( !level.cw3_both_fly )
        return;

    while ( !common_scripts\utility::flag_exist( "player_has_predator_drones" ) )
        wait 0.05;

    common_scripts\utility::flag_wait( "player_has_predator_drones" );
    wait 0.05; // the mission gives it to player one right after this

    if ( isdefined( level.uav_is_destroyed ) )
        return; // they were faster than the drone

    two = level.player2;
    two maps\_remotemissile::give_remotemissile_weapon( "remote_missile_detonator" );
    two thread maps\_remotemissile_utility::setup_remote_missile_target(); // marks him in the drone's picture, like player one
    say( "can call the drone" );
    level.cw3_steered = -2000;
    maps\_utility::add_extra_autosave_check( "cw3_drone", ::nobody_steered, "somebody steers the drone" );
    maps\_cw3::drone_calls( maps\_remotemissile::restore_uav_weapon, maps\_remotemissile::remove_uav_weapon, maps\_remotemissile::switchbacktomainweapon );
    level thread one_at_a_time();
    level thread maps\_cw3::key_given_back();

    foreach ( player in level.players )
    {
        player thread drone_words();
        player thread maps\_cw3::puts_it_away();
    }
}

one_at_a_time()
{
    level endon( "cw3_over" );
    pilot = undefined;
    since = 0;

    for ( ;; )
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
                since = gettime();
                say( pilot.unique_id + " steers the drone" );
            }
            else if ( player != pilot )
                player notify( "force_out_of_uav" ); // both pressed at the same time
        }

        if ( isdefined( pilot ) )
        {
            level.cw3_steered = gettime();

            // Nobody keeps it for himself: after a minute without a missile the other one can have it.
            if ( isdefined( pilot.is_controlling_uav ) && !isdefined( pilot.is_flying_missile ) && gettime() - since > 60000 )
                pilot notify( "force_out_of_uav" );
        }

        open = !common_scripts\utility::flag( "uav_reloading" ) && !isdefined( pilot ) && !isdefined( level.uav_is_destroyed ) && common_scripts\utility::flag( "uav_enabled" );

        foreach ( player in level.players )
            player maps\_cw3::drone_key( open );

        if ( isdefined( level.uav_is_destroyed ) && !isdefined( pilot ) )
            break;
    }

    say( "the drone is gone" );
}

// No checkpoint in the drone's picture. The game asks 1.3 seconds after it has written one down, so it counts what was true then.
nobody_steered()
{
    return gettime() - level.cw3_steered > 1400;
}

// self: a player. What his keys do, on his screen alone: long the first time, short after that.
drone_words()
{
    level endon( "cw3_over" );
    shown = "";
    until = 0;
    known = [];

    while ( !isdefined( level.uav_is_destroyed ) )
    {
        text = self what_the_keys_do();

        if ( text != shown )
        {
            self take_back( shown );
            shown = text;

            if ( text != "" )
            {
                self maps\_cw3::words( text );
                until = gettime() + 3000;

                if ( !isdefined( known[text] ) )
                    until = gettime() + 8000;

                known[text] = 1;
            }
        }
        else if ( gettime() >= until )
            self take_back( shown );

        wait 0.05;
    }

    self take_back( shown );
}

what_the_keys_do()
{
    if ( !is_up( self ) )
        return "";

    if ( maps\_cw3::is_steering( self ) )
    {
        // the mark is set from the key on until he fires or leaves, the other one from the first look through the drone until he is back
        if ( isdefined( self.is_controlling_uav ) && self maps\_utility::ent_flag( "controlling_UAV" ) )
            return "^3[{+attack}]^7: fire a missile and steer it    ^3[{+gostand}]^7: leave the drone";

        return "";
    }

    if ( maps\_cw3::is_steering( partner_of( self ) ) )
        return "Your partner steers the drone: keep the enemies off him";

    if ( isdefined( self.cw3_drone ) && self.cw3_drone )
        return "^3[{+actionslot " + self.remotemissile_actionslot + "}]^7: steer a missile from the drone";

    return "";
}

// self: a player. Somebody else may have written something in the same line since.
take_back( text )
{
    if ( text != "" && isdefined( self.cw3_line ) && self.cw3_says == text )
        self maps\_cw3::no_words();
}

// ---- checkpoints ----------------------------------------------------------------------------------

// The mission asks for a checkpoint at a good moment, but the game makes it when both are well and no enemy is near. With two that can be
// much later: with two seconds left on a clock, or beside the door that is about to be blown up. Every restart from there would fail.
checkpoints()
{
    level endon( "cw3_over" );
    level.cw3_trap = -2000;
    maps\_utility::add_extra_autosave_check( "cw3_rescue_2", ::is_no_trap, "a restart from here would fail" );

    for ( ;; )
    {
        if ( is_a_trap() )
            level.cw3_trap = gettime();

        wait 0.05;
    }
}

// The game asks 1.3 seconds after it has written the checkpoint down. By then the next stretch may have begun, but what is in the checkpoint is
// the old clock with its last seconds. So it counts what was true then.
is_no_trap()
{
    return gettime() - level.cw3_trap > 1400;
}

is_a_trap()
{
    // The hunt for the president: each stretch has its clock, the mission itself asks for nothing in the second half of one.
    if ( common_scripts\utility::flag( "start_chase" ) && !common_scripts\utility::flag( "bottom_breach_started" ) && !common_scripts\utility::flag( "lots_of_time" ) )
        return 1;

    // The door to the cavern kills player one within 650 units.
    if ( common_scripts\utility::flag( "spawn_in_last_subs" ) && !common_scripts\utility::flag( "cavern_door_open" ) && distance2d( level.player.origin, ( 8974, -1151, 0 ) ) < 800 )
        return 1;

    // Player one has gone too far from the president, see close_enough.
    return is_too_far();
}

// ---- the cavern -----------------------------------------------------------------------------------

// It begins with a drop of 128 units, and nobody gets up there again. Who lies on the ground up there gets up by himself and is put
// beside the one below. From the hunt on both are through a door that they opened together.
no_way_back()
{
    level endon( "cw3_over" );

    if ( common_scripts\utility::flag( "start_chase" ) )
        return;

    level endon( "start_chase" );
    common_scripts\utility::flag_wait( "cavern_drop_down" );

    for ( ;; )
    {
        wait 0.5;

        foreach ( player in level.players )
        {
            other = partner_of( player );

            if ( !isalive( player ) || is_up( player ) || !is_up( other ) || !( player is_above_the_drop() ) || other is_above_the_drop() )
                continue;

            player maps\_laststand::player_laststand_revive_self();
            say( player.unique_id + " lies where nobody can get to him, gets up" );
            wait 0.2;
            bring( player, other );
        }
    }
}

// The rim runs around the hole, and the floor below reaches under it: only the height tells the two apart. Above it is -8740 or more, below -8761 or less.
// The yard on both sides of the cavern door is as low as the floor below, but down there nobody gets that far to the side (8928 to 9328).
// West of 7700 are the rooms behind the breached door, all of them below.
is_above_the_drop()
{
    return self.origin[1] < -850 || self.origin[1] < -150 && self.origin[0] > 7700 && ( abs( self.origin[0] - 9050 ) > 350 || self.origin[2] > -8750 );
}

// The game's own door breach for two gives each player his place at the door. maps\_cw3 would tie player two to player one, so
// it is told to keep away in the way it knows: as if he steered a missile.
door_breach()
{
    level endon( "cw3_over" );

    for ( ;; )
    {
        level waittill( "breaching" );
        level.player2.is_flying_missile = 1;
        say( "both open the door" );
        level waittill( "sp_slowmo_breachanim_done" );
        wait 0.3; // player one is let go a little later
        level.player2.is_flying_missile = undefined;
    }
}

// Down the rope: player two goes after player one, with his own hands. Only when that is not possible both look through player one's
// eyes. The jump through the floor that follows is a ride: there both can shoot.
rope()
{
    level endon( "cw3_over" );
    common_scripts\utility::flag_wait( "player_mount_rappel" );
    level.cw3_camera = 1;
    get_up();
    level thread two_takes_the_rope();

    while ( !common_scripts\utility::flag( "player_starts_rappel" ) || level.player islinked() )
    {
        level.player holds_the_rope();
        wait 0.05;
    }

    level.cw3_camera = 0;
}

// self: player one. Nobody can help him on the rope, so he gets up at once when he is shot down. The game gives him a gun each time he
// gets up, also when he was down before and player two took the rope for him. It is taken again; the mission gives it back at the bottom.
holds_the_rope()
{
    if ( !( self islinked() ) )
        return;

    if ( isalive( self ) && maps\_utility::is_player_down( self ) )
    {
        self maps\_laststand::player_laststand_revive_self();
        say( self.unique_id + " gets up on the rope" );
    }

    self disableweapons();
}

// Four seconds later. By then player one climbs over the rail and the two do not stand in each other. And player two's gun is away
// before the president comes out below: he counts as an ally there, killing him would fail the mission.
two_takes_the_rope()
{
    level endon( "cw3_over" );

    if ( !isdefined( level.struct_class_names ) )
        return; // the level has no marks

    mark = common_scripts\utility::getstruct( "player_rappel_node", "targetname" );
    turn = maps\_cw3_turn::prepare( mark, "player_rig" );
    turn maps\_cw3_turn::plays( "rappel_1" ); // hooks himself in and climbs over the rail
    way_down = turn maps\_cw3_turn::plays( "rappel_2", 0.9 ); // the mission drops player one at 0.865, 90 units up; the hands touch down at 0.884
    way_down maps\_cw3_turn::looks( 20, 20, 40, 40 );
    turn.with = [ "carabiner", "player_legs" ];
    turn.ropes = [ "rope" ];
    turn.after = 4;
    turn.apart = 2000; // player one may be ahead in the fight; that is no reason to pull player two out of his landing
    level thread soldier_on_the_rope( turn, mark );
    level thread no_grenades( turn );
    level.player2 maps\_cw3_turn::take( turn );

    if ( !isdefined( level.player2.cw3_held ) ) // else he gets them back when he is let go
        level.player2 enableoffhandweapons();
}

// One that he throws from the rail goes off 3.5 seconds later at the foot of the rope, and there the president comes out. Again and
// again, because the game allows them when he gets up.
no_grenades( turn )
{
    level endon( "cw3_over" );
    turn endon( "done" );

    for ( ;; )
    {
        level.player2 disableoffhandweapons();
        wait 0.05;
    }
}

// From below player one sees a soldier with player two's body slide down as the squad does, not a standing man. The animation is for
// the way down alone, so it begins with the second one of the hands. The turn removes him.
soldier_on_the_rope( turn, mark )
{
    turn endon( "done" );
    turn waittill( "started" );
    wait getanimlength( level.scr_anim["player_rig"]["rappel_1"] );

    if ( isdefined( turn.why ) )
        return; // it was cut short

    place = spawnstruct();
    place.origin = mark.origin - ( 60, 30, 0 ); // the rope is as far in front of him as the squad's, and he lands where the hands land
    place.angles = ( 0, 0, 0 );
    turn maps\_cw3_turn::seen_as( "generic", "rappel", place );
    turn maps\_cw3_turn::make_body( level.player2 );

    if ( isdefined( turn.body ) )
        turn.body setflaggedanim( "cw3_body", level.scr_anim["generic"]["rappel"], 1, 0, 1 ); // as fast as the squad
}

// Through the floor onto the president. Either one starts it and player one falls, also when he lies on the ground: he would be down
// there with one pistol, and player two still up here. The president has 1 health.
// It also ends the last clock. The mission asks for its last two checkpoints only while lots_of_time is set, and in the second half of a
// clock that is cleared: after a late breach there would be none any more.
floor_breach()
{
    level endon( "cw3_over" );
    common_scripts\utility::flag_wait( "bottom_breach_started" );
    common_scripts\utility::flag_set( "lots_of_time" );

    if ( get_up() )
        level.player disableweapons(); // the mission gives him his gun in the fall
}

// Whoever uses this gun, the mission puts player one behind it.
mounted_gun()
{
    level endon( "cw3_over" );
    gun = getent( "cavern_turret", "script_noteworthy" );

    if ( !isdefined( gun ) )
        return;

    while ( !isdefined( gun.usable_turret_trigger ) )
        wait 0.5;

    gun maps\_dshk_player_rescue::dshk_turret_disable();
}

// Two zones in front of the president's cover: one hurts, the one behind it kills. The mission does that to player one, whoever
// stands there. The zone gets another name and the mission watches an empty thing instead; the one who is there is hurt here.
last_stand()
{
    level endon( "cw3_over" );
    level endon( "cavern_run_to_heli" );
    hurts = take_zone( "defend_player_damage_trigger" );
    kills = take_zone( "defend_player_kill_trigger" );
    common_scripts\utility::flag_wait( "start_bottom_defend" );

    for ( ;; )
    {
        foreach ( player in level.players )
        {
            if ( player is_in( kills ) )
                player turn_back( kills );
            else if ( player is_in( hurts ) )
                player dodamage( 60, player.origin + anglestoforward( player.angles ) );
        }

        wait 1;
    }
}

// Player one has to stay within 350 units of the president or a soldier. Else Price calls him twice and the president dies, some 16
// seconds later. Not while one of the two lies on the ground: he can't come, or he helps.
close_enough()
{
    level endon( "cw3_over" );
    level endon( "kill_rescue_heli" );
    common_scripts\utility::flag_wait( "cavern_defend_wave_1" );

    for ( ;; )
    {
        wait 0.5;

        if ( is_too_far() && !( is_up( level.player ) && is_up( level.player2 ) ) )
        {
            common_scripts\utility::flag_set( "player_close_to_president" ); // ends the calls; the mission counts anew when he was back once
            say( "somebody is down, the president waits" );
        }
    }
}

is_too_far()
{
    return common_scripts\utility::flag_exist( "player_close_to_president" ) && !common_scripts\utility::flag( "player_close_to_president" ) && !common_scripts\utility::flag( "kill_rescue_heli" );
}

// The room they came from is given up when the helicopter goes down.
upstairs()
{
    level endon( "cw3_over" );
    level endon( "begin_player_shellshock" );
    common_scripts\utility::flag_wait( "start_bottom_defend" );
    zone = take_zone( "cavern_bottom_player_upstairs" );
    common_scripts\utility::flag_wait( "kill_rescue_heli" );

    for ( ;; )
    {
        foreach ( player in level.players )
        {
            if ( player is_in( zone ) )
                player turn_back( zone );
        }

        wait 0.5;
    }
}

take_zone( name )
{
    zone = getent( name, "targetname" );

    if ( !isdefined( zone ) )
    {
        say( "zone " + name + " not found" );
        return undefined;
    }

    zone.targetname = "cw3_" + name;
    empty = spawn( "script_origin", zone.origin );
    empty.targetname = name;
    return zone;
}

// self: a player
is_in( zone )
{
    return isdefined( zone ) && is_up( self ) && self istouching( zone );
}

// Too far. Back beside the partner, or down when he is no help.
turn_back( zone )
{
    other = partner_of( self );

    if ( is_up( other ) && !( other istouching( zone ) ) )
    {
        if ( self maps\_cw3::move_beside( other ) )
            say( self.unique_id + " went too far, back beside the other one" );

        return; // else the other one is in the air just now: the next time
    }

    self dodamage( self.health + 500, self.origin );
}

// ---- the end --------------------------------------------------------------------------------------

// Player one is hit, dragged away, defends the way to the helicopter with one gun and flies out. All of it on rails. First both
// see the same picture; from the gun on each looks and shoots for himself.
ending()
{
    level endon( "cw3_over" );
    common_scripts\utility::flag_wait( "rescue_backup_heli_dead" );
    get_up();
    common_scripts\utility::flag_wait( "begin_player_shellshock" );
    level.cw3_camera = 1;

    if ( get_up() )
        level.player disableweapons();

    level thread safe_to_the_end();
    level thread white_out();
    say( "the end begins" );

    while ( !common_scripts\utility::flag( "start_delta_retreat" ) )
    {
        keep_still();
        wait 0.05;
    }

    level.cw3_camera = 0;
    wait 0.5; // player one has his gun by then
    two = level.player2;
    two maps\_cw3::same_weapons( level.player );
    two maps\_cw3::raise_weapon( level.player getcurrentweapon() );
    say( "shoots from the ground" );
    common_scripts\utility::flag_wait( "cavern_player_gets_on_heli" );
    two disableweapons();
    wait 6;
    two enableweapons();
}

safe_to_the_end()
{
    level endon( "cw3_over" );

    for ( ;; )
    {
        nobody_is_hurt();
        wait 0.05;
    }
}

// The mission's last picture fades to white for player one alone.
white_out()
{
    level endon( "cw3_over" );
    common_scripts\utility::flag_wait( "cavern_restart_snow" );
    wait 5;
    white = maps\_hud_util::create_client_overlay( "white", 0, level.player2 );
    white.sort = -1;
    white.foreground = 0;
    white fadeovertime( 1 );
    white.alpha = 1;
}
