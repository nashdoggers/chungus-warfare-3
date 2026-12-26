// Goalpost (hamburg): what this mission needs so that two can play it to the end.
//
// maps\_cw3 has the general part and calls main() below in the first frame, before the mission's _load. Everything here runs
// beside the mission's own scripts; none of them is changed. Both PCs run this in the same step: nothing in here may depend on
// which PC it is. The list of what stands in the way of two players, and what was seen working: docs/missions/HAMBURG.md.

main()
{
    maps\_cw3::can_begin_at( "hamburg_garage", "tanks_entered_garage" );
    maps\_cw3::can_begin_at( "hamburg_garage_pre_ramp", "garage_rpgers_flanked" );

    level.cw3_big_gun = 1; // on the tank player two fires its big gun. 0: he keeps his own gun there, as before
    level.player maps\_cw3::body( "body_rangers_bdu_assault_a", "head_rangers_a" );
    level.player2 maps\_cw3::body( "body_rangers_bdu_assault_a", "head_rangers_b" );
    level.coop_incap_weapon = "usp"; // a downed player's pistol; the usual one is not loaded here
    level.player2.no_mans_land_ai = 1; // who strays between the tanks on the beach makes player one the target: not player two
    level thread run();
}

run()
{
    level endon( "cw3_over" );
    level waittill( "load_finished" );
    names = [];
    names["player_rig"] = 1;
    level thread follow_scenes( names, ::by_the_mission );
    level thread shield( ::on_the_gun );
    level thread no_gun_yet();
    level thread spare_him_too();
    level thread own_tanks();
    level thread street_tank();
    level thread loose_for_a_moment();
    level thread blackout();
    level thread ammunition();
    level thread ramp();
    level thread own_side();
    level thread barrage();
    level thread breach();

    if ( level.cw3_big_gun )
    {
        level thread big_gun();
        level thread no_cross_at_the_end();
    }
}

// Between two scenes the mission lets player one go for a moment: he is not standing anywhere then. And in the last breach it
// moves both players by itself.
by_the_mission( tied, mode )
{
    if ( isdefined( level.cw3_breach ) )
        return "free";

    if ( !tied && ( is_stunned() || is_set( "ramp_crash" ) && !isdefined( level.cw3_climbs_out ) ) )
        return "wait";

    return "";
}

// ---- the landing ---------------------------------------------------------------------------------

// In the helicopter player one gets his gun when they are over the ships. Player two would have his from the first second: a burst
// into Sandman beside him, and the mission fails for both.
no_gun_yet()
{
    level endon( "cw3_over" );
    two = level.player2;

    if ( level.start_point != "ride_in" && level.start_point != "default" )
        return;

    while ( !is_set( "over_hovercrafts" ) && !is_set( "player_unloaded" ) )
    {
        if ( isdefined( two.cw3_ride ) )
            two disableweapons();

        wait 0.05;
    }

    if ( !isdefined( two.cw3_held ) && !maps\_cw3::is_down( two ) )
        two enableweapons();
}

// ---- shells --------------------------------------------------------------------------------------

// A shell of a tank kills within 500 units. The mission spares player one: he can't be hurt while a tank of his own side fires, and
// what an enemy's hits does nothing to him. It asks for player one alone. All tanks that choose their targets themselves fire
// through this one function of the mission.
spare_him_too()
{
    level endon( "cw3_over" );

    while ( !isdefined( level.protect_player_on_fire ) )
        wait 0.05;

    level.cw3_fire = level.protect_player_on_fire;
    level.protect_player_on_fire = ::fire;
}

// self: the tank. The mission's gunner wants to fire.
fire()
{
    if ( isdefined( self.cw3_manned ) )
        return; // player two has the gun, see below: this is the last shot the other one had in mind

    self shell();
}

// self: the tank
shell()
{
    level.player2 setcanradiusdamage( 0 );
    self [[ level.cw3_fire ]]();
    waittillframeend; // the shell has hit by then, the mission counts on that too
    level.player2 setcanradiusdamage( 1 );
}

// The tank at the end of the street is fired by the mission itself, at player one's place, as soon as its gun points there. Waiting for its
// gun as well comes too late: of all that wait for the same thing the game wakes the newest first, and that is the mission. So the shells of
// this one tank do their damage from here, with the mission's own functions (shoot_explode in maps\hamburg_code).
street_tank()
{
    level endon( "cw3_over" );

    while ( !isdefined( level.end_enemytank ) )
        wait 0.05;

    tank = level.end_enemytank;
    tank notify( "new_shoot_explode" ); // ends the mission's
    tank endon( "new_shoot_explode" );
    tank endon( "death" );

    for ( ;; )
    {
        tank waittill( "weapon_fired" );
        tank maps\_vehicle::vehicle_ai_event( "turret_fire" );
        tank maps\hamburg_code::shoot_anim();
        hit = tank maps\hamburg_code::tank_play_traced_effect();
        level.player2 setcanradiusdamage( 0 );
        tank maps\hamburg_code::tank_do_fake_damage( hit );
        level.player2 setcanradiusdamage( 1 );
    }
}

// The shells on the street: after the fourth every one falls on player one until he is inside. When he goes down out there, that
// hits whoever comes to help him, and both down is the end. So as long as one of the two is down they fall on their marks again
// and don't hurt the other one.
barrage()
{
    level endon( "cw3_over" );
    spared = 0;

    while ( !isdefined( level.streets_mortars ) ) // the mission sets it when these shells begin
        wait 0.05;

    while ( spared || !is_set( "rooftop_javs_dead" ) )
    {
        wait 0.05;
        down = maps\_cw3::is_down( level.player ) || maps\_cw3::is_down( level.player2 );

        if ( down )
            level.outside_count = 0;

        if ( !down && !spared )
            continue;

        spared = down;

        foreach ( player in level.players )
            player setcanradiusdamage( !spared ); // in every step: the shell of a tank gives it back to him
    }
}

// ---- our own tanks -------------------------------------------------------------------------------

// The game kills who lies shot down as soon as a moving vehicle touches him (maps\_laststand), and one dead is the end for both. Our own
// tanks drive where the two fight: over the beach, through the alley, and down the last street up to player one. Who lies there can't get
// out of the way. With this mark they do nothing to him, and who stands in the way goes down and does not die at once. Only maps\_laststand
// asks for it. The enemy's tanks don't get it. READ in the scripts, not seen in the game.
own_tanks()
{
    level endon( "cw3_over" );

    for ( ;; )
    {
        foreach ( vehicle in vehicle_getarray() )
        {
            if ( isdefined( vehicle.script_team ) && vehicle.script_team == "allies" )
                vehicle.dont_crush_player = 1;
        }

        wait 0.5; // new ones come all the time
    }
}

// ---- the streets ---------------------------------------------------------------------------------

// Who is inside the shops and who is in the street don't fight each other: the mission sorts everybody into groups for that.
// maps\_cw3 gives player two the group of player one again and again. From here on he has the one of the side where he is.
// The two triggers are thin lines along the shops, about 50 units apart: the last one he touched tells the side.
// The mission does the same with player one. When he uses the jump key to get to player two in the shops, he touches no line: he stood under
// the roof, the shells went on falling on him, and the mission waited for him to come in, for good (READ in the scripts). So after a jump
// he counts as being where player two is, or on the other side when one of the lines is between the two.
own_side()
{
    level endon( "cw3_over" );
    one = level.player;
    two = level.player2;

    while ( !is_a_side( one getthreatbiasgroup() ) )
        wait 0.05;

    inside = getent( "streets_inside_border", "targetname" );
    outside = getent( "streets_outside_border", "targetname" );
    side = one getthreatbiasgroup();
    in_street = level.streets_player_outside; // begun at the corner, player one is in the shops and has the group of the street
    one_was = one.origin;
    two_was = two.origin;

    for ( ;; )
    {
        // More than 40 units in one step is a jump: who runs comes 14 far, and the jump key takes nobody less than 54, from 150 away to a spot
        // 96 beside the other one.
        if ( distance( two.origin, two_was ) > 40 ) // he was put beside player one
        {
            side = one getthreatbiasgroup();
            in_street = two is_in_street( one, level.streets_player_outside, inside, outside );

            if ( in_street && !level.streets_player_outside )
                side = "ally_outside";
            else if ( !in_street && level.streets_player_outside )
                side = "ally_inside";
        }
        else if ( two istouching( inside ) )
        {
            side = "ally_inside";
            in_street = 0;
        }
        else if ( two istouching( outside ) )
        {
            side = "ally_outside";
            in_street = 1;
        }

        if ( distance( one.origin, one_was ) > 40 && distance( one.origin, two.origin ) < 150 ) // he was put beside player two
            count_player_one( one is_in_street( two, in_street, inside, outside ) );

        one_was = one.origin;
        two_was = two.origin;

        waittillframeend; // after maps\_cw3

        if ( two getthreatbiasgroup() != side )
            two setthreatbiasgroup( side );

        wait 0.05;
    }
}

// self was put beside the other one, of whom in_street tells the side. Where that one stands in a door, the free spot behind him is on the other
// side, and between the lines nothing tells from where he came. So a point goes the straight way from him to self and touches what is between them.
// The mission asks with such a point too (delete_vehicle_corpses_in_volumes in maps\hamburg_code). The lines run along the whole front of
// the shops and are 5 and 8 units thick (OBSERVED in the map), the point goes less than 4 at a time.
is_in_street( other, in_street, inside, outside )
{
    way = self.origin - other.origin;

    if ( length( way ) >= 150 )
        return in_street; // the mission has moved him somewhere

    point = spawn( "script_origin", other.origin );

    for ( i = 0; i <= 40; i++ )
    {
        point.origin = other.origin + way * ( i * 0.025 ) + ( 0, 0, 30 );

        if ( point istouching( inside ) )
            in_street = 0;
        else if ( point istouching( outside ) )
            in_street = 1;
    }

    point delete();
    return in_street;
}

// With the mission's own functions: his group, whom the shells look for, and whether there may be a checkpoint.
count_player_one( in_street )
{
    if ( in_street && !level.streets_player_outside )
    {
        maps\hamburg_end_streets::setplayeroutside();
        say( "player one jumped out into the street" );
    }
    else if ( !in_street && level.streets_player_outside )
    {
        maps\hamburg_end_streets::setplayerinside();
        say( "player one jumped into the shops" );
    }
}

is_a_side( group )
{
    return isdefined( group ) && ( group == "ally_inside" || group == "ally_outside" );
}

// ---- the tank ------------------------------------------------------------------------------------

// Player one has the minigun on the tank, player two sits with him and fires the big gun (below). Nobody can be hurt from there on
// to the crash.
on_the_gun()
{
    on = isdefined( level.player_tank ) && isdefined( level.player_tank.turret_mini );

    if ( on )
        level.player.stayinvulnerable = 1; // the mission's own switch, else it makes him mortal again
    else if ( isdefined( level.cw3_gun ) && level.cw3_gun )
        level.player.stayinvulnerable = undefined;

    if ( on && !isdefined( level.cw3_gun ) )
        say( "on the tank: nobody can be hurt" );

    level.cw3_gun = on;
    return on;
}

is_stunned()
{
    return isdefined( level.player_tank ) && level.player_tank maps\_utility::ent_flag_exist( "stunned_tank" ) && level.player_tank maps\_utility::ent_flag( "stunned_tank" );
}

// Two times the mission lets player one go for a moment: when the rockets hit (half a second) and when the tank has come down (two steps).
// maps\_cw3 would take player two out of his ride one step later and put him down beside the tank. So it has to know in this very step.
loose_for_a_moment()
{
    level endon( "cw3_over" );
    level endon( "player_on_his_way_out" );

    for ( ;; )
    {
        wait 0.05;
        waittillframeend;

        if ( by_the_mission( level.player islinked(), "" ) == "wait" )
            level.player2.is_flying_missile = 1; // follow_scenes takes it back
    }
}

// A rocket hits the tank, player one wakes up inside of it.
blackout()
{
    level endon( "cw3_over" );

    while ( !is_stunned() )
        wait 0.05;

    level.player2 shellshock( "hamburg_blackout", 9 );
    say( "the tank is hit" );
}

// On the tank player two shoots for minutes, and there is nothing to pick up. With empty guns he has nothing to do, and the game
// makes no checkpoint. In the crash player one loses his guns, and he climbs out with a full set.
ammunition()
{
    level endon( "cw3_over" );
    level thread full_after_the_crash();
    two = level.player2;

    for ( ;; )
    {
        wait 1;

        if ( !isdefined( level.cw3_gun ) || !level.cw3_gun || maps\_cw3::is_down( two ) )
            continue;

        foreach ( weapon in two getweaponslistprimaries() )
        {
            if ( weapon != "smaw_nolock" && two getfractionmaxammo( weapon ) < 0.25 )
                two givemaxammo( weapon );
        }
    }
}

full_after_the_crash()
{
    level endon( "cw3_over" );
    level waittill( "player_on_his_way_out" );
    level.cw3_climbs_out = 1;

    foreach ( weapon in level.player2 getweaponslistall() )
    {
        level.player2 givemaxammo( weapon );
        level.player2 setweaponammoclip( weapon, weaponclipsize( weapon ) );
    }

    say( "out of the wreck with full guns" );
}

// The ramp breaks, the tank falls. Both see it with player one's eyes, and one of the two has to press use to climb out.
ramp()
{
    level endon( "cw3_over" );

    while ( !is_set( "ramp_crash" ) && !is_set( "tank_crash_exit" ) )
        wait 0.05;

    level.cw3_arms_names["m1a1_player_hands"] = 1; // before that these hands hold the gun

    if ( is_set( "ramp_crash" ) )
        say( "the tank falls" );

    wait_until_set( "tank_crash_exit" );

    if ( is_set( "ramp_crash" ) )
        level.player2 shellshock( "hamburg_garage_crash", 4 ); // not when the mission was started behind it

    level endon( "player_on_his_way_out" );
    level.player2 notifyonplayercommand( "cw3_climb_out", "+activate" );
    level.player2 notifyonplayercommand( "cw3_climb_out", "+usereload" );

    for ( ;; )
    {
        level.player2 waittill( "cw3_climb_out" );
        level.player notify( "exit_tank_button" );
    }
}

// ---- the big gun ---------------------------------------------------------------------------------

// On the ride the big gun of the tank is player two's: it turns to where he looks, and his fire key sends a shell there. Until he presses it for
// the first time, and whenever he has not for 10 seconds, the mission's own gunner aims and fires as ever. So nothing waits for player two.
//
// All that gunner does hangs on one switch of the tank, script_turret. The mission starts him anew in many places (when they climb on, after the
// rockets, in the car park), but none of them touches the switch once it is set: with 0 every new one waits too. Only one shot can still come,
// when he was about to fire: fire() above swallows it. The shell is the mission's own (shoot_explode in maps\hamburg_code waits only for
// the gun to fire): the picture, the sound, the damage, and a T90 it hits is gone.
big_gun()
{
    level endon( "cw3_over" );
    two = level.player2;
    gun = spawnstruct();
    on = 0;
    unarmed = 0;

    for ( ;; )
    {
        wait 0.05;

        if ( has_a_big_gun() )
        {
            if ( !on )
                two sits_at( gun, level.player_tank );

            on = 1;
            unarmed = 1;
            two works( gun, level.player_tank );
            continue;
        }

        if ( on )
            two gets_up( gun );

        on = 0;

        // his own guns come back; in the daze after the rockets and in a scene nobody has one
        if ( unarmed && !is_stunned() && !isdefined( two.cw3_held ) && !maps\_cw3::is_down( two ) )
        {
            unarmed = 0;
            two enableweapons();
        }
    }
}

// Only while both sit up there: not before player one has the minigun, not while the rockets have them, and not from the ramp on that breaks.
// There the mission turns the gun itself.
has_a_big_gun()
{
    tank = level.player_tank;
    two = level.player2;

    if ( !isdefined( level.cw3_fire ) || !isdefined( tank ) || !isalive( tank ) || !isdefined( tank.turret_mini ) || is_stunned() )
        return 0;

    if ( isdefined( tank.modeldummyon ) && tank.modeldummyon || is_set( "prep_garage_ramp" ) || is_set( "ramp_crash" ) )
        return 0;

    if ( !isdefined( two.cw3_ride ) || two.cw3_ride != "ride" || isdefined( two.cw3_held ) || !two islinked() || !level.player islinked() )
        return 0;

    return !maps\_cw3::is_down( two ) && !maps\_cw3::is_down( level.player );
}

// self: player two
sits_at( gun, tank )
{
    gun.tank = tank;
    gun.minigun = tank.turret_mini;
    gun.loaded = gettime();
    gun.pressed = 1; // a key he already holds does not count
    gun.wish = 0;
    gun.tried = 0;
    gun.off = 180;
    gun.way = ( 0, 0, 0 );
    gun.still = 0;
    gun.stood = tank.origin;
    gun.since = gettime();
    gun.helped = 0;
    gun.zoom = 0;
    gun.shells = 0;
    gun.text = "";

    cross = newclienthudelem( self );
    cross.x = 0;
    cross.y = 0;
    cross.alignx = "center";
    cross.aligny = "middle";
    cross.horzalign = "center";
    cross.vertalign = "middle";
    cross.fontscale = 2;
    cross.sort = 5;
    cross settext( "+" );
    self.cw3_cross = cross;
    say( "player two sits at the big gun" );
}

// self: player two. The mission has the gun again, and he his eyes.
gets_up( gun )
{
    if ( isdefined( gun.tank ) )
        gives_back( gun );

    if ( isdefined( gun.minigun ) )
        gun.minigun showonclient( self );

    if ( gun.zoom )
        self lerpfov( 65, 0.2 );

    if ( isdefined( self.cw3_cross ) )
        self.cw3_cross destroy();

    self maps\_cw3::no_words();
    say( "player two leaves the big gun after " + gun.shells + " shells" );
}

// self: player two, in every step
works( gun, tank )
{
    now = gettime();
    self disableweapons(); // in every step: maps\_cw3 gives them back when he joins the ride
    gun.minigun hideonclient( self ); // he shares player one's seat, and player one's gun and hands are before his eyes. The mission shows them again
    self zooms( gun );

    // One press counts for four seconds: until the shell is in and the gun has turned.
    press = self attackbuttonpressed();
    fresh = press && !gun.pressed;
    gun.pressed = press;

    if ( press )
        gun.wish = now + 4000;

    if ( fresh )
        gun.tried = now;

    helped = is_stuck( gun, tank );

    if ( isdefined( tank.cw3_manned ) && ( helped || now - gun.tried > 10000 ) )
    {
        gives_back( gun );
        tank clearturrettarget();
    }
    else if ( !isdefined( tank.cw3_manned ) && fresh && !helped )
        takes( gun, tank );

    if ( !isdefined( tank.cw3_manned ) )
    {
        self shows( gun, 0.4, ( 1, 1, 1 ), help_text( gun, helped ) );
        return;
    }

    aim = self looks_at( tank );
    tank setturrettargetvec( aim );
    ready = has_turned( gun, tank, aim );

    // The mission's rule for all shells of our side: none falls within 500 units of our soldiers.
    if ( tank maps\hamburg_tank_ai::troops_to_close( aim ) || ready && !may_hit( tank ) )
    {
        self shows( gun, 1, ( 1, 0.2, 0.2 ), "Too close to our own soldiers" );
        return;
    }

    if ( now < gun.loaded || !ready )
    {
        self shows( gun, 0.4, ( 1, 1, 1 ), help_text( gun, 0 ) );
        return;
    }

    self shows( gun, 1, ( 0.4, 1, 0.4 ), help_text( gun, 0 ) );

    if ( now > gun.wish )
        return;

    gun.wish = 0;
    gun.tried = now;
    gun.shells += 1;
    gun.loaded = now + 4500 + randomint( 1000 ); // as long as the mission's gunner needs
    tank thread shell();
}

help_text( gun, helped )
{
    if ( helped )
        return "The tank's crew helps with this one";

    if ( isdefined( gun.tank.cw3_manned ) && gun.shells >= 3 )
        return ""; // he knows by now

    return "^3[{+attack}]^7: fire the tank's big gun where you look. Aim to zoom in";
}

shows( gun, alpha, color, text )
{
    self.cw3_cross.alpha = alpha;
    self.cw3_cross.color = color;

    // not in every step: when he holds the keys for a jump, maps\_cw3 answers him in the same line
    if ( gun.text != text || !isdefined( self.cw3_line ) )
        self maps\_cw3::words( text );

    gun.text = text;
}

// Aiming with his own gun brings the far end of the street closer; so it does here.
zooms( gun )
{
    zoom = self adsbuttonpressed();

    if ( zoom == gun.zoom )
        return;

    gun.zoom = zoom;

    if ( zoom )
        self lerpfov( 30, 0.2 );
    else
        self lerpfov( 65, 0.2 );
}

takes( gun, tank )
{
    tank.cw3_manned = 1;
    tank.script_turret = 0;

    // the shell the other one has just fired has to be made up for
    if ( isdefined( tank.turretfiretimer ) && tank.turretfiretimer > gun.loaded )
        gun.loaded = tank.turretfiretimer;

    say( "player two has the big gun" );
}

gives_back( gun )
{
    tank = gun.tank;

    if ( !isdefined( tank.cw3_manned ) )
        return;

    tank.cw3_manned = undefined;
    tank.script_turret = 1;
    tank.turretfiretimer = gun.loaded;
    say( "the crew has the big gun" );
}

// At some places the tank waits until a certain T90 is gone. A player two who only shoots at windows would keep it there for ever. So when it has
// not moved for 25 seconds while he has the gun, and an enemy tank is there, the crew gets it for 15.
is_stuck( gun, tank )
{
    now = gettime();

    if ( distance( tank.origin, gun.stood ) > 100 )
    {
        gun.stood = tank.origin;
        gun.since = now;
        gun.helped = 0;
    }

    if ( now < gun.helped )
        return enemy_tanks( tank ) > 0;

    if ( !isdefined( tank.cw3_manned ) )
        gun.since = now;

    if ( now - gun.since < 25000 || enemy_tanks( tank ) == 0 )
        return 0;

    gun.helped = now + 15000;
    say( "the tank does not move on, the crew helps" );
    return 1;
}

enemy_tanks( tank )
{
    if ( !isdefined( level.tanks ) )
        return 0;

    enemies = tank maps\hamburg_tank_ai::getallenemies();
    return enemies.size;
}

// self: player two. The place he looks at; from a little before his eyes on, as the mission does it for player one: there is the tank.
looks_at( tank )
{
    eye = self geteye();
    way = anglestoforward( self getplayerangles() );
    hit = bullettrace( eye + way * 250, eye + way * 30000, 1, tank );
    return hit["position"];
}

// Whether the barrel points there. It turns by 30 degrees a second, and goes 30 degrees up and 15 down: who looks a little higher gets his shell
// too, when he and the barrel have been still for half a second.
has_turned( gun, tank, aim )
{
    way = vectornormalize( aim - tank gettagorigin( "tag_flash" ) );
    off = acos( clamp( vectordot( anglestoforward( tank gettagangles( "tag_flash" ) ), way ), -1, 1 ) );

    if ( abs( off - gun.off ) < 0.1 && distance( way, gun.way ) < 0.01 )
        gun.still += 1;
    else
        gun.still = 0;

    gun.off = off;
    gun.way = way;
    return off < 1 || off < 12 && gun.still >= 10;
}

// The barrel is not where his eyes are: what counts is where the shell will really hit. This is how the mission finds that place.
may_hit( tank )
{
    hit = bullettrace( tank gettagorigin( "tag_flash" ), tank common_scripts\utility::tag_project( "tag_flash", 99999 ), 1, tank );

    if ( isdefined( hit["entity"] ) && isdefined( hit["entity"].script_team ) && hit["entity"].script_team == tank.script_team )
        return 0;

    return !( tank maps\hamburg_tank_ai::troops_to_close( hit["position"] ) );
}

// When the mission is over the reason stands on his screen, without the cross.
no_cross_at_the_end()
{
    level waittill( "cw3_over" );

    if ( isdefined( level.player2.cw3_cross ) )
        level.player2.cw3_cross destroy();
}

// ---- the end -------------------------------------------------------------------------------------

// The game's breach is made for two: both stand at the door, one plants the charge, both go in.
breach()
{
    level endon( "cw3_over" );
    level waittill( "breaching" );
    level.cw3_breach = 1;
    say( "the last door" );
    level waittill( "sp_slowmo_breachanim_done" );
    wait 0.2;
    level.cw3_breach = undefined;
    say( "through the last door" );
}

// ---- scenes and rides (the same text in _cw3_warlord, _cw3_london and _cw3_hamburg) --------------

// maps\_cw3 takes player two along when player one is tied to something: into a scene (player one's camera, nothing to do) when
// level.player_arms is the pair of arms that holds player one, else on a ride (player one's seat, free view, his own gun).
// These missions keep the arms in variables of their own, so they are looked for here, by the names they are made with.
// special: a function of the mission that may decide otherwise. It gets whether player one is tied and the last mode, and
// returns "free" (player two stays on his feet), "wait" (nobody moves him for now) or "" (as usual).
follow_scenes( names, special )
{
    level endon( "cw3_over" );
    lead = level.player;
    two = level.player2;
    level.cw3_arms_names = names;
    level.cw3_next_look = 0;
    mode = "none";
    arms = undefined;
    since = 0;
    helped = 0;
    wrong = 0;

    for ( ;; )
    {
        wait 0.05;
        before = mode;
        mode = "";

        if ( isdefined( special ) )
            mode = [[ special ]]( lead islinked(), before );

        if ( mode == "" )
            mode = what_holds( lead );

        if ( mode != before )
        {
            since = gettime();
            helped = 0;
            wrong = 0;
            arms = undefined;
        }

        if ( mode == "free" )
            level.player_arms = undefined;

        if ( mode == "free" && isdefined( two.cw3_ride ) )
        {
            two maps\_cw3::leave_ride();
            two maps\_cw3::release();
        }

        // maps\_cw3 leaves player two alone as long as this is defined
        if ( mode == "free" || mode == "wait" )
        {
            two.is_flying_missile = 1;
            continue;
        }

        two.is_flying_missile = undefined;

        if ( mode == "none" )
            continue;

        // nobody is left behind lying on the ground; not for the short moments in which the mission only turns the camera
        if ( !helped && gettime() - since >= 500 )
        {
            helped = 1;
            help_up();
        }

        if ( !isdefined( two.cw3_ride ) || maps\_cw3::is_down( lead ) || maps\_cw3::is_down( two ) )
            continue;

        if ( mode == "scene" && !isdefined( arms ) )
            arms = level.player_arms;

        if ( two.cw3_ride != mode || !two islinked() || mode == "scene" && arms != level.player_arms )
            wrong += 0.05;
        else
            wrong = 0;

        if ( wrong > 0.2 )
        {
            wrong = 0;
            arms = undefined;
            two maps\_cw3::join_ride( lead );
        }

        if ( two.cw3_ride == "scene" )
        {
            two enableinvulnerability();

            if ( two getstance() != lead getstance() )
                two setstance( lead getstance() ); // else he looks from another height
        }
    }
}

what_holds( player )
{
    if ( !player islinked() )
    {
        level.player_arms = undefined;
        return "none";
    }

    if ( isdefined( level.player_arms ) && holds( level.player_arms, player ) )
        return "scene";

    level.player_arms = undefined;

    if ( gettime() < level.cw3_next_look )
        return "ride";

    level.cw3_next_look = gettime() + 200;

    foreach ( thing in getentarray( "script_model", "classname" ) )
    {
        if ( !isdefined( thing.animname ) || !isdefined( level.cw3_arms_names[thing.animname] ) || !holds( thing, player ) )
            continue;

        level.player_arms = thing;
        return "scene";
    }

    return "ride";
}

holds( arms, player )
{
    return distance( arms gettagorigin( "tag_player" ), player.origin ) < 40;
}

help_up()
{
    foreach ( player in level.players )
    {
        if ( isalive( player ) && maps\_utility::is_player_down( player ) )
        {
            say( player.unique_id + " is helped up, the mission moves on" );
            player maps\_laststand::player_laststand_revive_self();
        }
    }
}

// Revive knows nothing about scenes and mounted guns: a player who goes down in one stays stuck in it. So nobody can be hurt in
// a scene, and where the mission's own function says so. special: called on a player, returns 1 or 0. It is asked again and
// again, because the missions make player one mortal again at times.
shield( special )
{
    level endon( "cw3_over" );

    for ( ;; )
    {
        wait 0.1;

        foreach ( player in level.players )
            player unhurt( isdefined( level.player_arms ) || player [[ special ]]() );
    }
}

unhurt( on )
{
    if ( on )
    {
        self enableinvulnerability();
        self.cw3_unhurt = 1;
    }
    else if ( isdefined( self.cw3_unhurt ) )
    {
        self.cw3_unhurt = undefined;

        if ( !isdefined( self.cw3_held ) && !maps\_cw3::is_down( self ) && !maps\_cw3::unkillable() )
            self disableinvulnerability();

        // Some scenes take this from player one when they end. Without it he would die at once instead of going down.
        if ( is_set( "laststand_on" ) )
            self enabledeathshield( 1 );
    }
}

// The missions make some of their flags late, and asking for one that does not exist is a script error.
is_set( name )
{
    return common_scripts\utility::flag_exist( name ) && common_scripts\utility::flag( name );
}

wait_until_set( name )
{
    while ( !is_set( name ) )
        wait 0.05;
}

say( text )
{
    maps\_cw3::say( text );
}
