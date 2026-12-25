// Iron Lady (paris_ac130): what this mission needs so that two can play it to the end.
//
// The general part (body, weapons, a place beside player one, revive) is maps\_cw3, which calls main() below in the first
// frame, before the mission's _load. Everything here runs beside the mission's own scripts; none of them is changed.
// Both PCs run this in the same step: nothing in here may depend on which PC it is. How the mission goes, and what was and
// was not seen in the game: docs/missions/PARIS_AC130.md.
//
// The gunship has one seat. Player two gets a second one behind it, with his own aim, zoom, view and cooldown for the same
// three guns. His shells are fired in player one's name: only those count for the mission.

main()
{
    maps\_cw3::can_begin_at( "start_ac130", "FLAG_start_ac130" );

    level.player maps\_cw3::body( "body_delta_elite_assault_aa", "head_delta_elite_a" );
    level.player2 maps\_cw3::body( "body_delta_elite_assault_bb", "head_delta_elite_c" );
    level.coop_incap_weapon = "usp_no_knife"; // a downed player's pistol; the usual one is not loaded here
    level thread run();
}

run()
{
    level endon( "cw3_over" );
    level waittill( "load_finished" );
    level thread gunner();
    level thread hears_the_crew();
    level thread carried_away();
    level thread last_ride();
    level thread armed_again();
    level thread tanks();
    level thread only_one_fall();
    level thread every_hit_counts();
    level thread shells_on_houses();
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
is_set( flag )
{
    return common_scripts\utility::flag_exist( flag ) && common_scripts\utility::flag( flag );
}

wait_for( flag )
{
    while ( !common_scripts\utility::flag_exist( flag ) )
        wait 0.1;

    common_scripts\utility::flag_wait( flag );
}

// Says whether it had to. In the same step, but after us, the game then gives him his gun back and lets him move: what is meant to
// last has to wait for that.
help_up( player )
{
    if ( !isalive( player ) || !maps\_utility::is_player_down( player ) )
        return 0;

    say( player.unique_id + " is helped up, the mission moves on" );
    player maps\_laststand::player_laststand_revive_self();
    return 1;
}

// ---- when player one is carried away --------------------------------------------------------------

// Up to the gunship, in it and in the little helicopter nobody can reach a player who is down: he would bleed to death there, and
// player two would stay behind. So both are helped up at once. And player two flies along with the very same picture.
carried_away()
{
    level endon( "cw3_over" );
    two = level.player2;
    carried = 0;

    for ( ;; )
    {
        wait 0.05;
        two.cw3_own_way = undefined;

        if ( !is_carried( level.player, carried ) )
        {
            // the mission does the same for player one; while player two is held, maps\_cw3 does it when it lets him go
            if ( carried && !isdefined( two.cw3_held ) && is_up( two ) && !maps\_cw3::unkillable() )
                two disableinvulnerability();

            carried = 0;

            // Climbing to the machine gun in the courtyard, player one is tied to it for two seconds. That is no scene: maps\_cw3 would
            // fetch player two for it, out of his own fight.
            if ( is_set( "player_on_dshk_turret" ) && !isdefined( two.cw3_ride ) )
                two.cw3_own_way = 1;

            continue;
        }

        carried = 1;
        nobody_can_fall();

        // The gunship has its own rules, see gunner(). In the little helicopter both look around freely: a ride as in every mission.
        if ( isdefined( two.is_controlling_uav ) || is_set( "FLAG_ac130_player_in_ac130" ) || is_set( "slamzoom_complete" ) )
            continue;

        if ( isdefined( two.cw3_ride ) )
            continue;

        two visionsetnakedforplayer( "paris_ac130_enhanced", 2 ); // the mission does this for player one only
        two flies_along( 100, 3 ); // up, slowly at first
    }
}

// The mission takes all of player one's weapons whenever it carries him away, and only then. On the machine gun he keeps them. A
// revive on the way may give him one back, so once carried he is until he is let go.
is_carried( player, already )
{
    if ( is_set( "FLAG_ac130_player_in_ac130" ) )
        return 1;

    return player islinked() && ( already || player getweaponslistall().size == 0 );
}

// A revive makes a player mortal again one second later, so this is done with every step.
nobody_can_fall()
{
    foreach ( player in level.players )
    {
        help_up( player );
        player enableinvulnerability();
    }
}

// self: player two. The camera flies: the mission ties player one to an invisible model and moves that. Player two is tied to the
// same one until player one is let go, or sits in the gunship. If none is found, maps\_cw3 takes him along as on any ride.
flies_along( radius, least )
{
    carrier = undefined;

    for ( tries = 0; tries < 5 && !isdefined( carrier ); tries++ )
        carrier = the_one_that_moves( radius, least );

    if ( !is_flying_on( carrier ) )
        return;

    if ( isdefined( self.cw3_ride ) )
        self maps\_cw3::leave_ride();

    self.cw3_own_way = 1;
    self maps\_cw3::hold();
    self hideviewmodel();
    self setstance( "stand" );
    self maps\_cw3::set_down( carrier.origin );
    self playerlinktoabsolute( carrier, "tag_origin" );
    self.cw3_ride = "flight";
    self.cw3_carrier = carrier;
    say( "flies along" );

    // a second or two; on the way to the bridge six more, for the way out of the car
    for ( time = 0; time < 15 && is_flying_on( carrier ); time += 0.05 )
    {
        nobody_can_fall();
        wait 0.05;
    }
}

is_flying_on( carrier )
{
    return isdefined( carrier ) && level.player islinked() && !is_set( "FLAG_ac130_player_in_ac130" );
}

// Takes one step: which of the invisible models near player one moved farthest? The nearest one is not good enough. Around the
// gunship hang four more. And in a script player one's own place is one step behind his carrier, because the players move first, then
// the models, then the scripts run: several hundred units on the way down.
the_one_that_moves( radius, least )
{
    models = [];
    places = [];

    foreach ( model in getentarray( "script_model", "classname" ) )
    {
        if ( !isdefined( model.model ) || model.model != "tag_origin" || hangs_on_a_player( model ) )
            continue;

        if ( distance( model.origin, level.player.origin ) > radius )
            continue;

        models[models.size] = model;
        places[places.size] = model.origin;
    }

    wait 0.05;
    best = undefined;

    for ( i = 0; i < models.size; i++ )
    {
        if ( !isdefined( models[i] ) )
            continue;

        way = distance( models[i].origin, places[i] );

        if ( way > least )
        {
            least = way;
            best = models[i];
        }
    }

    return best;
}

// These move as he does, but turn otherwise: the gunship's sound, left on player one for the rest of the mission, and the two places
// where a player is revived.
hangs_on_a_player( model )
{
    if ( isdefined( level.ac130_weapon_sound_tag ) && model == level.ac130_weapon_sound_tag )
        return 1;

    if ( !isdefined( level.revive_ents ) )
        return 0;

    foreach ( place in level.revive_ents )
    {
        if ( isdefined( place ) && model == place )
            return 1;
    }

    return 0;
}

// In the little helicopter at the end both look around freely.
last_ride()
{
    level endon( "cw3_over" );
    wait_for( "player_on_board_littlebird" );
    level.player2 maps\_utility::vision_set_fog_changes( "paris_ac130_bridge_takeoff", 8 );
}

// self: player two. For the way out of the car on the bridge the mission lowers the car's shell, and puts it back when player one
// is 130 units away. Whoever still stands there would be stuck in it.
out_of_the_car()
{
    level endon( "cw3_over" );
    car = getent( "hummer_exit", "targetname" );

    if ( !isdefined( car ) )
        return;

    while ( level.player islinked() || distance( car.origin, level.player.origin ) < 130 )
        wait 0.1;

    wait 0.6; // the mission looks every half second

    while ( !is_up( self ) || isdefined( self.cw3_held ) )
        wait 0.1;

    if ( distance( car.origin, self.origin ) < 130 && self maps\_cw3::move_beside( level.player ) )
        say( "is out of the car" );
}

// ---- the gunship --------------------------------------------------------------------------------

gunner()
{
    level endon( "cw3_over" );

    for ( ;; )
    {
        wait_for( "FLAG_ac130_player_in_ac130" );
        level.player2 take_the_second_seat();
        level.player2 at_the_guns();
        level.player2 leave_the_seat();
        level.player2 flies_along( 2500, 100 ); // down, some hundred units with every step
        level.player2.cw3_seat delete();
        level.player2.is_controlling_uav = undefined; // from here maps\_cw3 looks after him: a place beside player one, his guns

        if ( is_set( "slamzoom_complete" ) )
            level.player2 thread out_of_the_car();
    }
}

// self: player two
take_the_second_seat()
{
    self.is_controlling_uav = 1; // maps\_cw3 leaves a player alone who steers something far away

    if ( help_up( self ) )
        wait 0.2; // his gun comes back first, then he is held

    if ( isdefined( self.cw3_ride ) )
        self maps\_cw3::leave_ride();

    self maps\_cw3::hold(); // no gun, can't be hurt
    self.cw3_ride = "gunship"; // hides both bodies
    self hideviewmodel();
    self setstance( "stand" );
    self allowcrouch( 0 );
    self allowprone( 0 );

    // behind player one's seat: in the same spot each would shoot the other one's body
    seat = common_scripts\utility::spawn_tag_origin();
    seat.origin = level.ac130_player_view_controller gettagorigin( "tag_player" );
    seat.angles = level.ac130_player_view_controller gettagangles( "tag_player" );
    seat linkto( level.ac130_player_view_controller, "tag_player", ( -120, 0, 0 ), ( 0, 0, 0 ) );
    self.cw3_seat = seat;
    self unlink();
    self playerlinktodelta( seat, "tag_origin", 1, 0, 0, 0, 0, 1 );
    self freezecontrols( 0 ); // he looks around and shoots
    say( "is the second gunner" );
}

// self: player two
leave_the_seat()
{
    self notify( "cw3_seat_left" );
    self.cw3_crosshair destroy();
    wipe( self.cw3_screen );
    self.cw3_screen = undefined;
    self sees_no_frames();
    self common_scripts\utility::stop_loop_sound_on_entity( "ac130_25mm_fire_loop" );
    self stopshellshock();
    self thermalvisionoff();
    self setblurforplayer( 0, 0 );
    self lerpfov( level.ac130_default_fov, 0.05 );
    self showviewmodel();
    self allowcrouch( 1 );
    self allowprone( 1 );
    self.ignoreme = 0;
    self thread ground_view();
    say( "leaves the guns after " + self.cw3_shells + " shells" );
}

// The light blinds player one on the way down, then he gets the picture of the ground. Player two would keep the one of the gunship.
ground_view()
{
    level endon( "cw3_over" );
    wait 0.5;
    self visionsetnakedforplayer( "coup_sunblind", 1.3 );
    wait 1.1;
    picture = "paris_ac130_bridge";

    if ( !common_scripts\utility::flag( "FLAG_courtyard_slamzoom_out_finished" ) )
        picture = "paris_ac130_courtyard";

    self maps\_utility::vision_set_fog_changes( picture, 1 );
}

// self: player two. Runs until player one leaves the gunship.
at_the_guns()
{
    self.cw3_shells = 0;
    self.cw3_gun = 1; // he starts with the 40 mm gun, player one with the 105
    self.cw3_hot = 0;
    self.cw3_wants_gun = 0;
    self.cw3_wants_view = 0;
    self.cw3_ready = [];
    self.cw3_left = [];

    for ( gun = 0; gun < 3; gun++ )
    {
        self.cw3_ready[gun] = 0;
        self.cw3_left[gun] = magazine( gun );
    }

    hud = newclienthudelem( self );
    hud.x = 0;
    hud.y = 0;
    hud.alignx = "center";
    hud.aligny = "middle";
    hud.horzalign = "center";
    hud.vertalign = "middle";
    hud.sort = -2;
    hud.alpha = 1;
    self.cw3_crosshair = hud;
    self draws_the_screen();
    self show_gun();
    self show_view();
    self thread asks_for( "LISTEN_switch_weapons" );
    self thread asks_for( "LISTEN_ac130_change_vision" );
    fov = level.ac130_default_fov;
    base = level.ac130_current_fov;
    arcs = "";
    loud = 0;

    while ( common_scripts\utility::flag( "FLAG_ac130_player_in_ac130" ) )
    {
        self.ignoreme = 1; // a revive on the way up ends this a moment later

        // as far as the mission lets player one turn
        right = level.ac130_current_right_arc;
        left = level.ac130_current_left_arc;

        if ( arcs != right + " " + left )
        {
            arcs = right + " " + left;

            if ( right + left > 0 )
                self lerpviewangleclamp( 0.5, 0.2, 0.2, right, left, 45, 65 );
            else
                self lerpviewangleclamp( 0, 0, 0, 0, 0, 0, 0 );
        }

        if ( self.cw3_wants_gun )
        {
            self.cw3_wants_gun = 0;
            self.cw3_gun = ( self.cw3_gun + 1 ) % 3;
            self show_gun();
            self thread maps\_utility::play_sound_on_entity( "ac130_weapon_switch" );
        }

        if ( self.cw3_wants_view )
        {
            self.cw3_wants_view = 0;
            self.cw3_hot = !self.cw3_hot;
            self show_view();
            self thread maps\_utility::play_sound_on_entity( "ui_ac130_view_switch" );
        }

        // forward and back: closer and farther, the whole way in one and a quarter seconds as for player one
        wanted = fov - self getnormalizedmovement()[0] * 1.92;

        if ( wanted < 7 )
            wanted = 7;

        if ( wanted > 55 )
            wanted = 55;

        if ( wanted != fov || base != level.ac130_current_fov ) // player one's zoom changes a setting that counts for both
        {
            fov = wanted;
            base = level.ac130_current_fov;
            self lerpfov( fov, 0.05 );
        }

        fires = self attackbuttonpressed() && common_scripts\utility::flag( "FLAG_ac130_clear_to_engage" ) && gettime() >= self.cw3_ready[self.cw3_gun];

        if ( fires )
            self fire();

        self.cw3_crosshair.alpha = screen_is_on() * ( 1 - 0.7 * is_reloading( self.cw3_gun, self.cw3_ready[self.cw3_gun] ) );
        self keeps_the_screen( fov );
        self sees_the_frames();
        loud = self rattle( loud );
        wait 0.05;
    }
}

// self: player two. His presses are counted here and answered in at_the_guns(), so that none gets lost.
asks_for( what )
{
    level endon( "cw3_over" );
    self endon( "cw3_seat_left" );

    for ( ;; )
    {
        self waittill( what );

        if ( what == "LISTEN_switch_weapons" )
            self.cw3_wants_gun = common_scripts\utility::flag( "FLAG_ac130_change_weapons_enabled" );
        else
            self.cw3_wants_view = common_scripts\utility::flag( "FLAG_ac130_change_vision_enabled" );

        wait 0.1; // two keys give the same signal
    }
}

// The guns as in level.ac130_weapon: 0 is the 105, 1 the 40 and 2 the 25 mm gun.
magazine( gun )
{
    if ( gun == 0 )
        return 1;

    if ( gun == 1 )
        return 12;

    return 75;
}

time_between_shells( gun )
{
    if ( gun == 1 )
        return 450;

    return 50;
}

time_to_reload( gun )
{
    if ( gun == 0 )
        return 5950;

    if ( gun == 1 )
        return 3500;

    return 2500;
}

is_reloading( gun, ready )
{
    return ready - gettime() > time_between_shells( gun );
}

show_gun()
{
    gun = level.ac130_weapon[self.cw3_gun];
    self.cw3_crosshair.y = 0;

    if ( self.cw3_gun == 2 )
        self.cw3_crosshair.y = 64; // the 25 mm gun hits at the upper end of its picture

    self.cw3_crosshair setshader( gun.overlay, gun.shader_width, gun.shader_height );
}

// self: player two. Each chooses his own view, the bright one or the one that shows heat.
show_view()
{
    self stopshellshock();

    if ( self.cw3_hot )
    {
        self shellshock( level.ac130_thermal_shock, 60000 );
        self setblurforplayer( level.ac130_thermal_blur, 0 );
        self visionsetthermalforplayer( level.ac130_thermal_vision_set, 0 );
        self thermalvisionon();
        return;
    }

    self shellshock( level.ac130_enhanced_shock, 60000 );
    self setblurforplayer( level.ac130_enhanced_blur, 0 );
    self thermalvisionoff();
    self maps\_utility::vision_set_fog_changes( level.ac130_enhanced_vision_set, 0 );
}

// ---- the rest of his screen: names of the guns, ammunition, zoom, frames around men and tanks. Two people: "I just have JPEGs in the front of my
// screen". ----

// self: player two. The mission's own function draws the screen of the gunship for the player it is given and keeps it in level.huditem. Player one's
// is there, or will be in a moment, so that is put back at once. Everything is drawn unseen, keeps_the_screen() shows it.
draws_the_screen()
{
    his = level.huditem;
    level.huditem = [];
    vehicle_scripts\_ac130::hud_init( self );
    self.cw3_screen = level.huditem;
    self.cw3_look = "";
    self.cw3_next_frame = 0;
    level.huditem = his;
    wipe( screen_parts( self.cw3_screen ) );
}

// Not needed: he has a cross-hair already, and nothing locks on to him.
screen_parts( screen )
{
    return [ screen["crosshairs"], screen["lock_on"] ];
}

wipe( things )
{
    if ( !isdefined( things ) )
        return;

    foreach ( thing in things )
    {
        if ( isarray( thing ) )
            wipe( thing );
        else if ( isdefined( thing ) )
            thing destroy();
    }
}

// Once the mission takes the whole screen away for two seconds.
screen_is_on()
{
    return !common_scripts\utility::flag_exist( "FLAG_ac130_hud_on" ) || common_scripts\utility::flag( "FLAG_ac130_hud_on" );
}

// self: player two. In every step.
keeps_the_screen( fov )
{
    screen = self.cw3_screen;
    on = screen_is_on();
    gun = self.cw3_gun;
    look = on + " " + gun + " " + self.cw3_hot;

    if ( look != self.cw3_look )
    {
        self.cw3_look = look;

        foreach ( corner in screen["crosshair_corner"] )
            corner.alpha = on;

        for ( i = 0; i < 3; i++ )
            screen["weapon_text"][i].alpha = on * ( 0.2 + 0.8 * ( i == gun ) );

        foreach ( digit in screen["zoom"] )
            digit.alpha = on * 0.5;

        foreach ( part in screen["ammo"] )
            part.alpha = on * 0.5;

        screen["zoom_x"].alpha = on * 0.5;
        screen["bar_1"].alpha = on;
        screen["bar_2"].alpha = on;
        screen["flir"].alpha = on * ( 0.2 + 0.8 * self.cw3_hot );
        screen["enhanced"].alpha = on * ( 1 - 0.8 * self.cw3_hot );
        screen["grain"].alpha = level.ac130_enhanced_grain;

        if ( self.cw3_hot )
            screen["grain"].alpha = level.ac130_thermal_grain;

        screen["static"].alpha = 0;
    }

    zoom = int( 100 + ( 55 - fov ) / 48 * 400 + 0.5 ); // 1 to 5, as the mission counts it
    screen["zoom"]["ones"] setvalue( int( zoom / 100 ) );
    screen["zoom"]["tenths"] setvalue( int( zoom / 10 ) % 10 );
    screen["zoom"]["hundredths"] setvalue( zoom % 10 );
    left = self.cw3_left[gun];
    screen["reloading"].alpha = 0;

    if ( is_reloading( gun, self.cw3_ready[gun] ) )
    {
        left = 0;
        screen["reloading"].alpha = on * ( int( gettime() / 200 ) % 2 );
    }

    screen["ammo"]["rounds"] setvalue( left );
    his = level.huditem; // what moves on player one's screen, moves on this one too

    if ( !isdefined( his ) || !isdefined( his["bar_1"] ) )
        return;

    foreach ( bar in [ "bar_1", "bar_2" ] )
    {
        screen[bar] moveovertime( 0.05 );
        screen[bar].y = his[bar].y;
    }

    screen["recording"].alpha = his["recording"].alpha;

    if ( !on )
    {
        screen["static"].alpha = his["static"].alpha;
        screen["grain"].alpha = his["grain"].alpha;
    }
}

// self: player two. The mission has a frame around everybody, but shows it to player one only, and some only in the bright view or in the one of
// heat. Player two has a view of his own. Twelve in one step, as the mission does it.
sees_the_frames()
{
    all = target_getarray();

    for ( i = 0; i < 12 && i < all.size; i++ )
    {
        if ( self.cw3_next_frame >= all.size )
            self.cw3_next_frame = 0;

        framed = all[self.cw3_next_frame];
        self.cw3_next_frame++;

        if ( !isdefined( framed ) || !isdefined( framed._id_5c98 ) )
            continue;

        if ( framed._id_5c98 == "both" || ( framed._id_5c98 == "thermal" ) == self.cw3_hot )
            target_showtoplayer( framed, self );
        else
            target_hidefromplayer( framed, self );
    }
}

sees_no_frames()
{
    foreach ( framed in target_getarray() )
    {
        if ( isdefined( framed._id_5c98 ) )
            target_hidefromplayer( framed, self );
    }
}

// The crew speaks to player one's ears only. content/patches/23806.json tells every voice here, in the step in which it starts.
hears_the_crew()
{
    level endon( "cw3_over" );

    for ( ;; )
    {
        level waittill( "cw3_radio", voice );

        if ( isdefined( voice ) )
            level.player2 playlocalsound( voice );
    }
}

// self: player two
fire()
{
    if ( is_set( "humvee_crashed" ) )
    {
        waittillframeend; // player one may shoot in this very step, see only_one_fall()

        if ( isdefined( the_tank_that_was_hit() ) )
            return;
    }

    gun = self.cw3_gun;
    weapon = level.ac130_weapon[gun].weapon;
    tag = "tag_flash_105mm1";
    flash = "FX_ac130_coop_muzzleflash_105mm";
    sound = "ac130_105mm_fire";

    if ( gun == 1 )
    {
        tag = "tag_flash_40mm";
        flash = "FX_ac130_coop_muzzleflash_40mm";
        sound = "ac130_40mm_fire";
    }
    else if ( gun == 2 )
    {
        tag = "tag_flash_25mm";
        flash = "FX_ac130_coop_muzzleflash_25mm";
        sound = "ac130_25mm_fire";
    }

    ahead = anglestoforward( self getplayerangles() );
    eye = self geteye();
    aim = eye + ahead * 15000;
    hit = bullettrace( eye + ahead * 250, eye + ahead * 60000, 1, self ); // from in front of player one

    if ( isdefined( hit["position"] ) )
        aim = hit["position"];

    self.cw3_shells++;
    self.cw3_left[gun]--;
    self.cw3_ready[gun] = gettime() + time_between_shells( gun );

    if ( self.cw3_left[gun] <= 0 )
    {
        self.cw3_left[gun] = magazine( gun );
        self.cw3_ready[gun] = gettime() + time_to_reload( gun );
    }

    playfxontag( common_scripts\utility::getfx( flash ), level.coop_ac130_vehicle, tag );
    shell = magicbullet( weapon, level.coop_ac130_vehicle gettagorigin( tag ), aim, level.player );

    if ( isdefined( shell ) )
    {
        shell.cw3_two = 1;
        level.player notify( "missile_fire", shell, weapon ); // the two places where a shell brings the gunners down wait for this
    }

    self playrumbleonentity( sound );

    if ( gun < 2 )
        self thread maps\_utility::play_sound_on_entity( sound );
}

// The first shell near one of the three tanks at the bridge brings the crew down. The mission stops player one's gun three steps after
// it, soon enough for one gunner. The other one can hit a second tank in that time: two falls at once, and one tank too few later.
only_one_fall()
{
    level endon( "cw3_over" );
    wait_for( "humvee_crashed" );
    tank = undefined;

    while ( !isdefined( tank ) )
    {
        level.player waittill( "missile_fire" );
        waittillframeend; // the mission looks first where it goes
        tank = the_tank_that_was_hit();
    }

    common_scripts\utility::flag_clear( "FLAG_ac130_clear_to_engage" );
    say( "a tank is hit, the guns are silent" );
    wait 2.5;

    // The mission waits for this tank to die. If it was a wreck already, by a shell from before, it would wait for ever and then fail.
    if ( !common_scripts\utility::flag( "player_shot_tank" ) )
    {
        say( "it was a wreck, the mission moves on" );
        common_scripts\utility::flag_set( "player_shot_tank" );
    }
}

// The mission gives it this health in the step of the shot.
the_tank_that_was_hit()
{
    foreach ( tank in maps\_utility::get_vehicle_array( "bridge_tanks", "script_noteworthy" ) )
    {
        if ( tank.health == 10000 )
            return tank;
    }

    return undefined;
}

// The tanks and armoured cars down there die only when the mission hears where a shell has landed; trucks and men feel the blast as
// well. Of the shells that land in one step it hears only the first. Alone that is rare. But the 25 mm gun of one gunner has a shell in
// nearly every step and would swallow big shells of the other one: a hit on a tank, and nothing happens. So each big shell is followed,
// and a hit that went unheard is told again.
every_hit_counts()
{
    level endon( "cw3_over" );
    level.cw3_heard = [];
    level.cw3_heard_at = 0;
    level.cw3_told_at = 0;
    level thread hears_as_the_mission();

    for ( ;; )
    {
        level.player waittill( "missile_fire", shell, weapon );

        if ( isdefined( shell ) && isdefined( weapon ) && issubstr( weapon, "ac130_" ) && !issubstr( weapon, "25mm" ) )
            level thread lands( shell, weapon );
    }
}

// Waits for the same signal as the mission's tanks and cars, so it hears and misses the same shells.
hears_as_the_mission()
{
    level endon( "cw3_over" );

    for ( ;; )
    {
        level.player waittill( "projectile_impact", weapon, place );

        if ( level.cw3_heard_at != gettime() )
            level.cw3_heard = [];

        level.cw3_heard_at = gettime();
        hit = spawnstruct();
        hit.weapon = weapon;
        hit.place = place;
        level.cw3_heard[level.cw3_heard.size] = hit;
    }
}

// The shell itself gives the same place in the same step, and nobody else's signal gets in its way.
lands( shell, weapon )
{
    level endon( "cw3_over" );
    gunner = level.player;

    if ( isdefined( shell.cw3_two ) )
        gunner = level.player2;

    shell waittill( "explode", place );
    gunner.cw3_landed = gettime(); // see shells_on_houses
    waittillframeend; // everybody who heard something has looked at it and listens again

    if ( was_heard( weapon, place ) )
        return;

    while ( level.cw3_told_at == gettime() ) // one in a step, or the second one is lost again
    {
        wait 0.05;
        waittillframeend;
    }

    level.cw3_told_at = gettime();
    say( "a hit went unheard, told again" );
    level.player notify( "projectile_impact", weapon, place );
}

was_heard( weapon, place )
{
    if ( level.cw3_heard_at != gettime() )
        return 0;

    foreach ( hit in level.cw3_heard )
    {
        if ( hit.weapon == weapon && distance( hit.place, place ) < 1 )
        {
            hit.weapon = ""; // it was one shell: the other gunner's may have hit the same spot
            return 1;
        }
    }

    return 0;
}

// Shells on houses that must not be hit add up: a third of the limit for a 105 mm one, a seventh for a 40 mm one, less again for every
// enemy who dies, nothing after six seconds without a change. At the limit the mission fails. It has one count, and two gunners fill it
// twice as fast. So each gets a count of his own by the same rules: the mission's is ended, and what it would have counted in a step
// goes to the gunner whose big shell came down last. Whose shot killed an enemy nobody knows, so that helps both.
shells_on_houses()
{
    level endon( "cw3_over" );

    foreach ( gunner in level.players )
    {
        gunner.cw3_landed = 0;
        gunner.cw3_points = 0;
        gunner.cw3_points_at = 0;
    }

    wait_for( "FLAG_building_trigger_mission_failed_on" );

    while ( !is_set( "FLAG_chase_started" ) ) // from there on the mission does not count any more
    {
        level notify( "LISTEN_end_monitor_mission_fail_points" ); // each time: it begins a little earlier or later than we do
        points = level.mission_fail_points;
        level.mission_fail_points = 0;
        one = points;
        two = points;

        if ( points > 0 && level.player.cw3_landed == level.player2.cw3_landed )
        {
            one = points / 2; // both came down in this step
            two = points / 2;
        }
        else if ( points > 0 && level.player.cw3_landed > level.player2.cw3_landed )
        {
            two = 0;
        }
        else if ( points > 0 )
        {
            one = 0;
        }

        level.player adds_up( one );
        level.player2 adds_up( two );
        wait 0.05;
        waittillframeend; // by now all shells of this step have been counted
    }
}

// self: a gunner. The rules are those of the mission's monitor_mission_fail_points.
adds_up( points )
{
    before = self.cw3_points;
    self.cw3_points += points;

    if ( self.cw3_points < 0 )
        self.cw3_points = 0;

    if ( self.cw3_points > level.max_mission_fail_points - 1 ) // six halves of a third are not quite the whole
    {
        say( self.unique_id + " hit too many houses" );
        maps\_utility_chetan::_mission_failed( "@PARIS_AC130_MISSION_FAIL_BUILDING" );
    }

    if ( self.cw3_points != before )
    {
        self.cw3_points_at = gettime();
    }
    else if ( gettime() - self.cw3_points_at > 6000 )
    {
        self.cw3_points = 0;
    }
}

// self: player two. The 25 mm gun has one long sound.
rattle( loud )
{
    fires = self.cw3_gun == 2 && self attackbuttonpressed() && common_scripts\utility::flag( "FLAG_ac130_clear_to_engage" ) && !is_reloading( 2, self.cw3_ready[2] );

    if ( fires == loud )
        return loud;

    if ( fires )
    {
        self thread common_scripts\utility::play_loop_sound_on_entity( "ac130_25mm_fire_loop" );
    }
    else
    {
        self common_scripts\utility::stop_loop_sound_on_entity( "ac130_25mm_fire_loop" );
        self thread maps\_utility::play_sound_on_entity( "ac130_25mm_fire_loop_cooldown" );
    }

    return fires;
}

// ---- on the ground ------------------------------------------------------------------------------

// The mission takes player one's guns on the way up and arms him again on the way down. Then player two gets the same ones.
armed_again()
{
    level endon( "cw3_over" );
    two = level.player2;
    empty = 0;

    for ( ;; )
    {
        wait 0.25;

        if ( level.player getweaponslistprimaries().size == 0 )
        {
            empty = 1;
            continue;
        }

        if ( !empty || isdefined( two.cw3_held ) || maps\_cw3::is_flying( two ) || !is_up( two ) || !is_up( level.player ) )
            continue;

        empty = 0;
        wait 0.3; // he gets one after the other
        two maps\_cw3::same_hands();
        two maps\_cw3::same_weapons( level.player );
        two maps\_cw3::raise_weapon( level.player getcurrentweapon() );
        say( "is armed again, " + two getweaponslistprimaries().size + " guns" );
    }
}

// The tanks on the bridge die only from player one's Javelin. Anybody can pick one up.
tanks()
{
    level endon( "cw3_over" );
    wait_for( "slamzoom_complete" );
    wait 0.05;

    foreach ( tank in maps\_utility::get_vehicle_array( "bridge_tanks", "script_noteworthy" ) )
    {
        if ( isalive( tank ) )
            tank thread dies_from_player_two();
    }

    if ( is_set( "1_tank_left" ) && !is_set( "2_tanks_left" ) )
        the_last_tank();
}

// The mission counts on two tanks here. If a late shell of the other gunner has destroyed one more, it sees that one is left, but looks
// for it among none and waits for its end for ever. So this one gets what the mission gives to each.
the_last_tank()
{
    wait 0.6; // the mission takes half a second itself

    foreach ( tank in maps\_utility::get_vehicle_array( "bridge_tanks", "script_noteworthy" ) )
    {
        if ( isalive( tank ) )
        {
            say( "one tank is left, not two" );
            tank thread maps\paris_ac130_slamzoom::make_me_javelin_target();
            tank thread maps\paris_ac130_slamzoom::tank_attack();
            tank thread maps\paris_ac130_slamzoom::bridge_tank_mg_turret_logic();
            return;
        }
    }

    say( "no tank is left" );
    level notify( "tank_death" );
}

dies_from_player_two()
{
    self endon( "death" );
    level endon( "cw3_over" );

    for ( ;; )
    {
        self waittill( "damage", amount, attacker, direction, point, type, model, tag, part, flags, weapon );

        if ( isdefined( attacker ) && attacker == level.player2 && isdefined( weapon ) && weapon == "javelin" )
        {
            waittillframeend; // the mission gives the tank its health back first

            if ( !isalive( self ) )
                return;

            say( "destroyed a tank" );
            self maps\_utility::die();
            return;
        }
    }
}
