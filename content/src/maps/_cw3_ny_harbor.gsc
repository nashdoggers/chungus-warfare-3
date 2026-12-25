// Hunter Killer (ny_harbor) for two players. What is in the way and why: docs/missions/NY_HARBOR.md.
// maps\_cw3 calls main() in the first frame of the level. Both PCs run this: never ask who sits at this keyboard.
// Names like _id_692e are the mission's own: the game stores only numbers for them.

main()
{
    maps\_cw3::can_begin_at( "plant_mine_on_sub", "tunnel_exit" );
    maps\_cw3::can_begin_at( "capture_sub", "get_onto_sub" );
    maps\_cw3::can_begin_at( "bridge_breach", "sub_breach_sandman_to_postion" );
    maps\_cw3::can_begin_at( "escape_on_zodiacs", "obj_capturesub_complete" );

    // the divers of this mission. Sandman's own head stays Sandman's.
    level.player maps\_cw3::body( "body_hero_sandman_seal_udt_b", "head_seal_udt_e_iw5" );
    level.player2 maps\_cw3::body( "body_hero_sandman_seal_udt", "head_seal_udt_e_iw5" );

    // the pistol of a player who is down: the usual one is not loaded in this mission, player one carries this one
    level.coop_incap_weapon = "usp_no_knife";
    remove_backtrack_zones();
    level thread after_load();
}

after_load()
{
    level waittill( "load_finished" );
    level thread keep_revive();
    level thread up_for_scenes();
    level thread copy_fades( "black" );
    level thread scene_hands();
    level thread colours();
    level thread sled();
    level thread bring_along( "sub_objective_breach", ( -37656, -23862, -400 ) );
    level thread bring_along( "vo_missile_room_2", ( -36766, -23855, -300 ) );
    level thread breach();
    level thread second_key();
    level thread boat();
    level thread helicopter();
}

// Two zones on the way out of the submarine fail the mission as soon as anybody is in them after the first one has left:
// also the one who is still on his way. They get another flag. There are 15 seconds to reach the boat anyway.
remove_backtrack_zones()
{
    if ( !common_scripts\utility::flag_exist( "player_sub_backtrack" ) )
        common_scripts\utility::flag_init( "player_sub_backtrack" ); // the mission goes on asking for it

    foreach ( zone in getentarray( "trigger_multiple_flag_set", "classname" ) )
    {
        if ( isdefined( zone.script_flag ) && zone.script_flag == "player_sub_backtrack" )
            zone.script_flag = "cw3_backtrack";
    }
}

// All scenes of this mission use the same pair of hands. On the boat player one drives with them, there player two has his seat.
scene_hands()
{
    level endon( "cw3_over" );

    for ( ;; )
    {
        if ( isdefined( level.cw3_on_boat ) )
            level.player_arms = undefined;
        else
            level.player_arms = level.sdv_player_arms;

        wait 0.05;
    }
}

// Player one's sled has one seat. Player two sees the dive from there, from the black start until both climb onto the submarine,
// except for the drive from the tunnel to the mine: there he has a sled of his own.
sled()
{
    level endon( "cw3_over" );

    if ( level.start_point != "default" && level.start_point != "rendezvous_with_seals" && level.start_point != "plant_mine_on_sub" )
        return;

    partner = level.player2;
    take_over( partner );
    partner maps\_cw3::hold();

    while ( !isdefined( level.sdv_player_arms ) )
        wait 0.05;

    partner share_the_seat();
    maps\_cw3::say( "on the sled with player one" );
    level thread mine_begins();
    level thread water_color();
    partner own_sled();
    when( "sub_breach_finished" );
    partner unlink();
    give_back( partner ); // _cw3 puts him next to player one
    maps\_cw3::say( "on the submarine" );
}

// self: player two
share_the_seat()
{
    self playerlinktodelta( level.sdv_player_arms, "tag_player", 1, 20, 20, 30, 20, 1 ); // as player one while he drives
}

// The mission takes the real sled away a moment later and shows player one planting the mine: a scene for both again.
mine_begins()
{
    level endon( "cw3_over" );
    level waittill( "entering_mine_plant" );
    level.cw3_mine = 1;
}

// Out of the tunnel the mission colors player one's picture by his depth and by where he looks, until the mine is planted. The zones in the
// tunnel color the picture of whoever goes through: without this, player two would take their pale fog along into the open water.
water_color()
{
    level endon( "cw3_over" );

    while ( !isdefined( level.player.viewdependent_vision_enabled ) ) // the mission's mark that it has begun
        wait 0.05;

    time = 0;

    if ( is_set( "leaving_tunnel_visionchange" ) )
        time = 5; // slowly, as for player one. At the start point near the submarine there is no tunnel

    level.player2 thread maps\ny_harbor_code_sdv::viewdependent_fog_vision_update( time );
    when( "submine_planted" ); // from here on one color for both again
    level.player2 notify( "stop_dpfog" );
}

// A flash of the mission ends with the colours from before it. Their name is in a setting that scripts couldn't see in co-op: the mission got
// nothing, set nothing, and the flash stayed. After the welding torch both saw only white for more than half a minute, until a zone in the
// tunnel colored their picture anew. src/scripts.c lets scripts see it now; this sets the same name once more. It is in level.lvl_visionset too.
colours()
{
    level endon( "cw3_over" );
    level endon( "player_through_water" ); // new colours for both, and no flash after it

    while ( !isdefined( level._audio ) )
        wait 0.05;

    maps\_audio::aud_register_msg_handler( ::torch_flashes );
    when( "submine_planted" ); // before that, in the open water, the mission sets the colours again in every step

    for ( ;; )
    {
        while ( !in_a_flash() )
            wait 0.05;

        while ( in_a_flash() )
            wait 0.05;

        visionsetnaked( level.lvl_visionset, 0.1 );
    }
}

// The explosions under the submarine and the way out of the water switch this mark off, and on again when they are over.
in_a_flash()
{
    return isdefined( level.player.viewdependent_vision_enabled ) && !level.player.viewdependent_vision_enabled;
}

// The torch has no such mark, but it tells the sound script of each flash.
torch_flashes( message, about )
{
    if ( message == "torch_screen_flash" )
        level thread after_the_torch();

    return 0; // the sound script has to answer it, not this one
}

after_the_torch()
{
    wait 0.05; // as long as the mission shows it
    waittillframeend;
    visionsetnaked( level.lvl_visionset, 0.4 );
}

// self: player two. A sled that follows exactly where player one's has been, so it hits no wall and no sea mine. Player two looks around
// freely, but does not steer: the game's settings for a driven sled exist only once. All of it is for his eyes only, player one sees the
// same as without it. Comes back when the mine is there, or whatever else ends the drive.
own_sled()
{
    level endon( "cw3_over" );
    ride = undefined;

    for ( ;; )
    {
        wait 0.05;
        waittillframeend; // _cw3 shows the two to each other as soon as they are apart: hide them after that
        lead = level.player_sdv;
        over = isdefined( level.cw3_mine ) || is_set( "submine_planted" ) || is_set( "sub_breach_finished" );

        if ( isdefined( ride ) )
        {
            newest = ride.track[ride.last];

            if ( over || !isdefined( lead ) || distance( lead.origin, newest.origin ) > 300 || isdefined( ride.sled ) && !( self islinked() ) )
            {
                self leave_own_sled( ride );
                ride = undefined;
            }
        }

        if ( over )
            return;

        if ( !isdefined( lead ) || !is_set( "player_sdv_moving" ) )
            continue;

        if ( !isdefined( ride ) )
        {
            ride = spawnstruct();
            ride track_from( lead );
        }

        moved = ride follow( lead );

        if ( isdefined( ride.sled ) )
        {
            if ( moved )
            {
                turn = ride.facing - ride.sled.angles; // the short way round
                turn = ( clamp( angleclamp180( turn[0] ), -20, 20 ), clamp( angleclamp180( turn[1] ), -20, 20 ), clamp( angleclamp180( turn[2] ), -20, 20 ) );
                ride.sled moveto( ride.at, 0.1 );
                ride.sled rotateto( ride.sled.angles + turn, 0.1 );
            }
        }
        else if ( moved )
        {
            self take_own_sled( ride, lead );
        }

        if ( !isdefined( ride.sled ) )
            continue;

        self hideonclient( level.player );
        level.player hideonclient( self );
        level.sdv_player_arms hideonclient( self );
        ride diver_moves( lead );
    }
}

// self: the ride. The way of player one's sled: points 12 units apart, the last one the newest.
track_from( thing )
{
    self.track = [];
    self.first = 0;
    self.last = 0;
    self.track[0] = place_of( thing );
}

place_of( thing )
{
    place = spawnstruct();
    place.origin = thing.origin;
    place.angles = thing.angles;
    return place;
}

// self: the ride. Finds the place on the track from where player one is 130 units ahead, in self.at and self.facing. Gives back 0 while
// he is nearer: when he begins, stops, or turns round.
follow( lead )
{
    gap = 130;
    newest = self.track[self.last];

    if ( distance( lead.origin, newest.origin ) >= 12 )
    {
        self.last++;
        self.track[self.last] = place_of( lead );
    }

    start = self.track[self.first];
    near = distance( start.origin, lead.origin ) <= gap;

    if ( near && self.last - self.first > 1 || self.last - self.first > 300 ) // he goes round near player two: not every circle after him
    {
        if ( isdefined( self.sled ) )
            start = self.sled;

        self track_from( start );
        self.track[1] = place_of( lead );
        self.last = 1;
    }

    while ( self.first + 1 < self.last && distance( self.track[self.first + 1].origin, lead.origin ) > gap )
    {
        self.track[self.first] = undefined;
        self.first++;
    }

    if ( self.first == self.last )
        return 0;

    from = self.track[self.first];
    to = self.track[self.first + 1];
    before = distance( from.origin, lead.origin );
    after = distance( to.origin, lead.origin );

    if ( before <= gap )
        return 0;

    part = 1;

    if ( after < gap )
        part = ( before - gap ) / ( before - after );

    self.at = from.origin + ( to.origin - from.origin ) * part;
    self.facing = to.angles;
    return 1;
}

// self: player two
take_own_sled( ride, lead )
{
    sled = spawn( "script_model", ride.at );
    sled.angles = ride.facing;
    sled setmodel( "vehicle_blackshadow_730_viewmodel" );
    ride.sled = sled;
    hands = maps\_utility::spawn_anim_model( "player_sdv_rig", ride.at );
    hands.animname = "cw3_sled"; // the mission must not take them for player one's
    hands linkto( sled, "tag_player", ( 0, 0, 0 ), ( 0, 0, 0 ) );
    hands setanimknob( level.scr_anim["player_sdv_rig"]["sdv_idle"][0], 1, 0, 1 );
    ride.hands = hands;
    ride diver_on( lead );

    foreach ( model in ride_models( ride ) )
    {
        model hide();
        model dontcastshadows();
        model showonclient( self );
    }

    self unlink();
    self setplayerangles( ( ride.facing[0], ride.facing[1], 0 ) ); // a lean given here would stay: the picture is turned with the sled anyway
    self playerlinktodelta( hands, "tag_player", 1, 110, 110, 60, 45, 1 );
    self freezecontrols( 0 ); // else he could not look around
    self setstance( "stand" ); // crouched his eyes would be inside the sled
    self allowcrouch( 0 );
    self allowprone( 0 );
    ride.contents = self setcontents( 0 ); // player one does not see him: when he turns round he must not bump into him
    maps\_cw3::say( "on his own sled" );
}

ride_models( ride )
{
    models = [];
    models[0] = ride.sled;
    models[1] = ride.hands;
    models[2] = ride.diver;
    return models;
}

leave_own_sled( ride )
{
    if ( !isdefined( ride.sled ) )
        return;

    self setcontents( ride.contents );
    self unlink();
    self share_the_seat();
    self freezecontrols( 1 );
    self allowcrouch( 1 );
    self allowprone( 1 );
    level.sdv_player_arms showonclient( self );

    foreach ( model in ride_models( ride ) )
    {
        if ( isdefined( model ) )
            model delete();
    }

    maps\_cw3::say( "back on player one's sled" );
}

#using_animtree( "generic_human" );

// self: the ride. From behind, player one's own body would stand upright on his sled. Instead player two sees a diver there, as on the
// sleds of the others.
diver_on( lead )
{
    diver = spawn( "script_model", lead.origin );
    diver setmodel( level.player.cw3_body );
    diver attach( level.player.cw3_head, "", 1 );
    diver useanimtree( #animtree );
    diver linkto( lead, "tag_npc_origin", ( 0, 0, 0 ), ( 0, 0, 0 ) );
    self.diver = diver;
    self.swims = undefined;
    self diver_moves( lead );
}

// self: the ride. He lies on his sled with straight legs, and kicks slower while it stands. The mission has another pose for a sled that
// stands: knees bent, feet up in the air. Player two comes from right behind, and from there that diver looks as if he hung head down.
diver_moves( lead )
{
    swims = lead.veh_speed > 1;

    if ( isdefined( self.swims ) && self.swims == swims )
        return;

    self.swims = swims;
    speed = 0.3;

    if ( swims )
        speed = 1;

    move = level.scr_anim["generic"]["wetsub_fwd"];

    if ( isarray( move ) )
        move = move[0];

    self.diver setanimknob( move, 1, 0.5, speed );
}

// Inside the submarine it is 3600 units from the ladder to the bridge. 3000 away from a player one who stands still _cw3 would take player two
// back to him, again and again. So at two places on the way whoever is far behind is put next to the one who got there first: player one too.
// The door of the bridge takes both along anyway.
bring_along( name, place )
{
    level endon( "cw3_over" );
    level endon( "breach_started" );
    when( name );
    ahead = level.player;
    behind = level.player2;

    if ( distance( behind.origin, place ) < distance( ahead.origin, place ) )
    {
        ahead = level.player2;
        behind = level.player;
    }

    while ( distance( ahead.origin, behind.origin ) > 1500 )
    {
        wait 0.05;

        if ( maps\_cw3::is_down( ahead ) || maps\_cw3::is_down( behind ) || behind islinked() || !( behind maps\_cw3::move_beside( ahead ) ) )
            continue; // his partner is on the way to him, or a scene has him

        if ( behind == level.player )
            behind.cw3_jumped = 1; // else _cw3 would put player two, who is ahead, next to him once more

        maps\_cw3::say( behind.unique_id + " brought along" );
    }
}

// The door of the bridge. The mission waits until player one has put his gun away; that never happens when he has none in his
// hands. Then the guards shoot very well, while the mission protects only player one.
breach()
{
    level endon( "cw3_over" );
    when( "breach_started" );
    get_up();
    partner = level.player2;
    partner thread protected_until( "breach_done" );
    wait 2;

    if ( !( level.player islinked() ) )
        level.player notify( "weapon_change" );
}

// self: a player
protected_until( name )
{
    level endon( "cw3_over" );
    self endon( "death" );

    while ( !is_set( name ) )
    {
        self enableinvulnerability();
        wait 0.05;
    }

    if ( !isdefined( self.cw3_held ) && !maps\_cw3::unkillable() )
        self disableinvulnerability();
}

// Sandman throws player one a key, both turn theirs at the same moment, 112 units apart. Here player two turns Sandman's. He sees hands
// of his own, those of player one's animation moved over to the second keyhole, and no Sandman; player one sees the scene as always.
// The mission does not know of it and goes on by its own clock: a key that player two does not turn turns by itself.
second_key()
{
    level endon( "cw3_over" );
    when( "player_at_controls" );
    two = level.player2;
    two.cw3_own_way = 1; // he watches the throw from where he stands
    move = level.scr_anim["player_sdv_rig"]["sub_turn_key"];
    his = level.sdv_player_arms;

    for ( tries = 0; tries < 80 && his getanimtime( move ) <= 0; tries++ )
        wait 0.05;

    if ( his getanimtime( move ) <= 0 )
    {
        maps\_cw3::say( "no second key: player one's hands do not move" );
        two.cw3_own_way = undefined; // then he sees the scene through player one's eyes
        return;
    }

    zero = gettime() - int( his getanimtime( move ) * getanimlength( move ) * 1000 );

    while ( gettime() - zero < 1900 )
        wait 0.05;

    node = getent( "bridge_breach_loc", "targetname" );
    place = spawnstruct();
    place.angles = node.angles;
    place.origin = node.origin + anglestoforward( node.angles ) * 2.6 - anglestoright( node.angles ) * 111.9 + ( 0, 0, 0.6 );
    turn = maps\_cw3_turn::prepare( place, "player_sdv_rig" );
    step = turn maps\_cw3_turn::plays( "sub_turn_key" );
    turn maps\_cw3_turn::looks( 120, 60, 45, 30 ); // to the right stands player one
    turn.start = "now";
    turn.after = 0.2; // at_the_key() has to have his hands before he is tied to them
    turn.with[0] = "missile_key_player";
    turn.words = "Press [{+activate}] to turn the key";
    two thread at_the_key( turn, step, move, zero );
    did_it = two maps\_cw3_turn::take( turn );
    two.cw3_own_way = undefined;
    level.sandman showonclient( two );

    foreach ( key in getentarray( "script_model", "classname" ) )
    {
        if ( isdefined( key.animname ) && ( key.animname == "missile_key_player" || key.animname == "missile_key_sandman" ) )
            key showonclient( two );
    }

    if ( !did_it ) // he is beside player one, or sees the rest through his eyes
        return;

    two.cw3_own_way = 1; // player one is still at his button: no scene to share any more

    for ( tries = 0; tries < 100 && level.player islinked(); tries++ )
        wait 0.05;

    two.cw3_own_way = undefined;
}

// self: player two. Keeps his hands and his key in time with player one's. now: seconds since player one's animation began (zero).
// Its hand holds the key from 2.2 to 6.7. From 3.6 to 5.87 it only looks over to Sandman and back to the same picture, so here the
// hands wait at 3.6 and go on at 5.87. That is when player one turns his key, or later, when player two presses the key for it.
at_the_key( turn, step, move, zero )
{
    turn endon( "done" );
    length = getanimlength( move );
    turned = undefined;
    ready = undefined;
    pressed = undefined;
    speed = 1;

    while ( !isdefined( turn.hands ) )
        wait 0.05;

    turn maps\_cw3_turn::play( turn.hands, move, "cw3_turn" ); // nobody sees them yet; so he is led to where they are by then

    for ( ;; )
    {
        now = ( gettime() - zero ) * 0.001;

        if ( isdefined( turn.went ) )
        {
            self hideonclient( level.player ); // he stands where player one sees Sandman
            level.sandman hideonclient( self );
        }

        if ( isdefined( turn.tied ) && !isdefined( turned ) && now >= 4.2 ) // Sandman counts: 3, 2, 1, turn
        {
            if ( !( self usebuttonpressed() ) )
                ready = 1;
            else if ( isdefined( ready ) )
                pressed = 1;

            if ( isdefined( pressed ) )
                turn maps\_cw3_turn::no_words();
            else
                self maps\_cw3_turn::show_words( turn, turn maps\_cw3_turn::words_of_the_key() );

            if ( now >= 5.87 && isdefined( pressed ) || now >= 7.5 )
            {
                turned = now;
                turn maps\_cw3_turn::no_words();

                if ( isdefined( pressed ) )
                    maps\_cw3::say( "turned the second key" );
                else
                    maps\_cw3::say( "the second key turned by itself" );

                if ( now > 6.2 && soundexists( "harb_se_missilekeyturn" ) ) // else player one's key makes it
                    turn.hands playsound( "harb_se_missilekeyturn" );
            }
        }

        want = now;
        rest = 3.6;

        if ( isdefined( turned ) )
        {
            want = 5.87 + now - turned;
            rest = 6.7;
            turn.ends_at = self.origin - anglestoforward( turn.place.angles ) * 26; // his hands hold him 21 units inside the console, where nobody can stand
        }

        moves = want < rest;

        if ( !moves )
            want = rest;

        if ( moves != speed || abs( turn.hands getanimtime( move ) * length - want ) > 0.1 )
        {
            speed = moves;
            turn at_second( want / length, speed );
        }

        step.part = ( 8.5 - now ) / length; // read when his hands begin: however late that is, all is over at 8.5. Sandman has left by 8

        if ( step.part < 0.01 )
            step.part = 0.01;

        wait 0.05;
        waittillframeend; // the turn begins his animation from its start: put it right in the same step
    }
}

// self: the turn. His hands and his key: this part of their animation, and whether they move on from there.
at_second( part, speed )
{
    move = level.scr_anim[self.arms]["sub_turn_key"];
    self.hands setflaggedanim( "cw3_turn", move, 1, 0, speed );
    self.hands setanimtime( move, part );

    foreach ( thing in self.things )
    {
        if ( !isdefined( thing.seen ) || !isdefined( thing.model ) )
            continue;

        move = level.scr_anim[thing.name]["sub_turn_key"];
        thing.model setflaggedanim( "cw3_thing", move, 1, 0, speed );
        thing.model setanimtime( move, part );
    }
}

// Player one drives. Player two sits on the free seat behind him, looks around and shoots. In the crash with the patrol boat
// the mission puts player one on a copy of the boat for some seconds; player two changes over with him.
boat()
{
    level endon( "cw3_over" );
    level endon( "chinook_success" );
    when( "player_on_boat" );
    partner = level.player2;
    level.cw3_on_boat = 1;
    level.player_arms = undefined;
    get_up();
    take_over( partner );
    save_from_bullets( partner ); // nobody could revive him here
    level.player.cw3_dies = 1; // nor player one: he dies as when playing alone, and both start again
    level.player enabledeathshield( 0 );
    partner maps\_cw3::release();
    partner setstance( "stand" ); // crouched he looked up at the driver's hands from the bottom of the boat ("a bit too low": OBSERVED by two people)
    partner allowprone( 0 );
    seat = undefined;
    under_him = spawn( "script_model", partner.origin );
    under_him setmodel( "tag_origin" );
    level thread no_harm_to_the_driver();

    for ( ;; )
    {
        boat = level.escape_zodiac;

        if ( !drives_boat( level.player ) && isdefined( level.escape_zodiac_fx ) )
            boat = level.escape_zodiac_fx;

        if ( !isdefined( seat ) || seat != boat || !( partner islinked() ) )
        {
            seat = boat;
            partner unlink();
            under_him unlink();
            under_him.origin = boat gettagorigin( "tag_passenger" );
            under_him linkto( boat, "tag_passenger", ( 0, 0, 6 ), ( 0, 0, 0 ) ); // the hands are 54 above the bottom, his eyes 66
            partner maps\_cw3::set_down( boat gettagorigin( "tag_passenger" ) );
            partner playerlinktodelta( under_him, "tag_origin", 0, 180, 180, 75, 60 );
            maps\_cw3::say( "sits in the boat" );
        }

        // The driver's body stands upright 24 units in front of him and covers half of his picture (OBSERVED, run 2026-12-24-04-51-17).
        // In every step: _cw3 shows both again when their eyes come apart. His two hands stay: they are attached to the boat itself.
        level.player hideonclient( partner );
        wait 0.05;
    }
}

// The driver sits right in front of player two, who does not even see his body and shot him dead (OBSERVED by two people). As long as player two aims
// at him the bullets fly through him. Only then: at any other time the enemies on the other boats have to be able to hit him.
no_harm_to_the_driver()
{
    level endon( "cw3_over" );
    level thread driver_solid_again();
    level endon( "chinook_success" );
    lead = level.player;

    for ( ;; )
    {
        if ( aims_at( level.player2, lead ) )
        {
            was = lead setcontents( 0 );

            if ( was != 0 )
                lead.cw3_driver_solid = was;
        }
        else
            solid_driver();

        wait 0.05;
    }
}

driver_solid_again()
{
    level endon( "cw3_over" );
    when( "chinook_success" );
    solid_driver();
}

solid_driver()
{
    if ( isdefined( level.player.cw3_driver_solid ) )
        level.player setcontents( level.player.cw3_driver_solid );

    level.player.cw3_driver_solid = undefined;
}

// Does the line of his gun come nearer to the other one than 22? A player is 15 wide to each side, and bullets stray a little.
aims_at( shooter, other )
{
    angles = shooter getplayerangles();
    ahead = anglestoforward( ( 0, angles[1], 0 ) );
    away = other.origin - shooter.origin;
    away = ( away[0], away[1], 0 );

    if ( length( away ) < 22 )
        return 1;

    along = vectordot( away, ahead );
    return along > 0 && length( away - ahead * along ) < 22;
}

drives_boat( player )
{
    return isdefined( player._id_692e ) && player._id_692e;
}

// The boat reaches the helicopter: the last scene, for both, until the screen goes black.
helicopter()
{
    level endon( "cw3_over" );
    when( "chinook_success" );
    partner = level.player2;
    take_over( partner );
    partner maps\_cw3::hold();
    level.cw3_on_boat = undefined;

    while ( drives_boat( level.player ) || !( level.player islinked() ) )
        wait 0.05;

    wait 0.1;
    partner allowprone( 1 );
    partner setstance( "stand" );
    partner unlink();
    level.player_arms = level.sdv_player_arms;
    partner maps\_cw3::join_ride( level.player );
    give_back( partner );
    level.player.cw3_dies = undefined;
    when( "view_8" );
    wait 6;
    black = maps\_hud_util::create_client_overlay( "black", 0, partner ); // the mission's own is for player one only
    black fadeovertime( 2 );
    black.alpha = 1;
}

// ---- the same in _cw3_intro, _cw3_ny_harbor and _cw3_hijack --------------------------------------

// Many flags only come into being while the level runs.
when( name )
{
    while ( !common_scripts\utility::flag_exist( name ) )
        wait 0.05;

    common_scripts\utility::flag_wait( name );
}

is_set( name )
{
    return common_scripts\utility::flag_exist( name ) && common_scripts\utility::flag( name );
}

// Revive needs each player's death shield. The mission switches player one's off after its own protected moments; from then
// on he would die at once instead of going down. A player with cw3_dies is meant to die at once, as when playing alone.
keep_revive()
{
    level endon( "cw3_over" );

    for ( ;; )
    {
        wait 0.2;

        foreach ( player in level.players )
        {
            if ( isalive( player ) && !isdefined( player.cw3_dies ) && player maps\_utility::ent_flag_exist( "laststand_proc_running" ) && player maps\_utility::ent_flag( "laststand_proc_running" ) )
                player enabledeathshield( 1 );
        }
    }
}

// A scene takes both along. Who lies on the ground when it starts gets up: nobody could revive him in there.
up_for_scenes()
{
    level endon( "cw3_over" );

    for ( ;; )
    {
        wait 0.05;

        if ( level.player islinked() && !isdefined( level.player.slidemodel ) )
            get_up();
    }
}

get_up()
{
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

// Getting up puts the gun back in his hands; in a scene they belong to the scene.
hands_empty_again()
{
    self endon( "death" );
    wait 0.1;

    if ( self islinked() && isdefined( level.player_arms ) )
        self disableweapons();
}

// For a part that this file runs by itself. _cw3 leaves both players where they are as long as one of them has this mark.
take_over( player )
{
    player.is_controlling_uav = 1;
    partner = level.player2;

    if ( isdefined( partner.cw3_ride ) )
        partner maps\_cw3::leave_ride();
}

give_back( player )
{
    player.is_controlling_uav = undefined;
}

// Bullets can't bring him down: where nobody could come to revive him.
save_from_bullets( player )
{
    player.saved_by_armor = 1;
}

// self: player two, not tied to anything any more, still held
stand_beside_player_one()
{
    level endon( "cw3_over" );

    while ( !self maps\_cw3::move_beside( level.player ) )
        wait 0.05;

    self maps\_cw3::release();
}

// The mission's fades cover only player one's screen.
copy_fades( color )
{
    level endon( "cw3_over" );
    mine = maps\_hud_util::create_client_overlay( color, 0, level.player2 );
    mine.sort = -1;
    mine.foreground = 0;
    seen = 0;

    for ( ;; )
    {
        wait 0.05;
        his = level.black_overlay;

        if ( color == "white" )
            his = level.white_overlay;

        if ( !isdefined( his ) || maps\_cw3::is_flying( level.player ) || his.alpha == seen )
            continue;

        time = 0.1;

        if ( his.alpha < seen || isdefined( level.cw3_slow_fades ) )
            time = 2;

        seen = his.alpha;
        mine fadeovertime( time );
        mine.alpha = seen;
    }
}

// _cw3 lets player two share a scene when it finds the scene's hands in level.player_arms. Often only the scene itself knows
// them, so look for them as long as player one is tied to something.
find_scene_hands( name )
{
    level endon( "cw3_over" );

    for ( ;; )
    {
        wait 0.05;

        if ( !( level.player islinked() ) )
            level.player_arms = undefined;
        else if ( !isdefined( level.player_arms ) )
            level.player_arms = hands_near_player_one( name );
    }
}

hands_near_player_one( name )
{
    foreach ( model in getentarray( "script_model", "classname" ) )
    {
        if ( isdefined( model.animname ) && model.animname == name && distance( model gettagorigin( "tag_player" ), level.player.origin ) < 48 )
            return model;
    }

    return undefined;
}
