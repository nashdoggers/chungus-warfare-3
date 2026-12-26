// Scorched Earth (sp_berlin) for two players. What is in the way and why: docs/missions/BERLIN.md.
// maps\_cw3 calls main() in the first frame of the level. Both PCs run this: never ask who sits at this keyboard.

main()
{
    level.cw3_pilot = 1; // 0: player two is not asked to fly the plane

    maps\_cw3::can_begin_at( "sniper", "player_on_roof" );
    maps\_cw3::can_begin_at( "rappel", "sniper_complete" );
    maps\_cw3::can_begin_at( "clear_bridge", "rappel_complete" );
    maps\_cw3::can_begin_at( "last_stand", "emerge_hotel_in_view" );

    level.player maps\_cw3::body( "body_delta_elite_assault_aa", "head_delta_elite_a" );
    level.player2 maps\_cw3::body( "body_delta_elite_assault_bb", "head_delta_elite_c" );
    level.coop_incap_weapon = "usp"; // a downed player's pistol; the usual one is not loaded here
    precacheitem( level.coop_incap_weapon );
    level thread after_load();
}

after_load()
{
    level waittill( "load_finished" );
    level thread keep_revive();
    level thread watch_scenes();
    level thread ruin();
    level thread flight();
    level thread strikes();
    level thread pilot();
    level thread goggles();
    level thread fall();
    level thread rope();
    level thread launcher();
    level thread tank_flag();
    level thread tank_zone( "trig_bridge_kill_player", ( 1040, -312, -96 ), ( 1984, -64, 80 ) );
    level thread collapse();
    level thread ambush();
    level thread tank_zone( "last_stand_kill_player_trig", ( 29824, 8856, 8 ), ( 30144, 9112, 176 ), [ ( 0.4789, 0.8779, 0 ), ( -0.8944, 0.4472, 0 ), ( 0.8682, -0.4961, 0 ) ], [ -1.9, 0, -3.5 ], [ 64.5, 150.3, 150.3 ] );
    level thread last_door();
}

say( text )
{
    maps\_cw3::say( text );
}

// ---- revive --------------------------------------------------------------------------------------

// Revive needs each player's death shield. The mission switches player one's off three seconds after the helicopter has put him
// down; from then on he would die at once instead of going down.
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

// Nobody can be revived in a scene. So whoever is down gets up when it starts.
everybody_up()
{
    foreach ( player in level.players )
    {
        if ( isalive( player ) && maps\_utility::is_player_down( player ) )
        {
            player maps\_laststand::player_laststand_revive_self();
            say( player.unique_id + " gets up for the scene" );
        }
    }
}

can_be_hurt_again()
{
    if ( !isdefined( self.cw3_held ) && !maps\_cw3::unkillable() )
        self disableinvulnerability();
}

// ---- scenes --------------------------------------------------------------------------------------

// _cw3 lets player two share a scene when level.player_arms holds the scene's hands. Here only the scene itself knows them, so
// look for them all the time while player one is tied to something.
watch_scenes()
{
    level endon( "cw3_over" );
    two = level.player2;
    used = undefined;

    for ( ;; )
    {
        wait 0.05;

        if ( !level.player islinked() )
        {
            level.player_arms = undefined;
            used = undefined;
            continue;
        }

        if ( !fits( level.player_arms ) )
            level.player_arms = scene_hands();

        if ( isdefined( level.player_arms ) )
        {
            if ( isdefined( used ) && used == level.player_arms )
                continue;

            used = level.player_arms;
            everybody_up();
        }
        else if ( isdefined( used ) || !isdefined( two.cw3_ride ) || two.cw3_ride != "scene" )
        {
            continue;
        }

        // Straight from a ride into a scene, from one scene into the next, or from a scene into a seat (its hands are deleted and
        // player one is still tied). When it is the first one, _cw3 brings him in by itself.
        // On his own way down the rope he is left alone.
        if ( isdefined( two.cw3_ride ) && !isdefined( two.cw3_turn ) )
            two maps\_cw3::join_ride( level.player );
    }
}

fits( hands )
{
    return isdefined( hands ) && distance( hands gettagorigin( "tag_player" ), level.player.origin ) < 48;
}

scene_hands()
{
    foreach ( model in getentarray( "script_model", "classname" ) )
    {
        if ( isdefined( model.animname ) && ( model.animname == "player_rig" || model.animname == "player_rig_bloody" ) && fits( model ) )
            return model;
    }

    return undefined;
}

// ---- player two walks about in a scene of player one (the same text in _cw3_warlord and _cw3_berlin) -----

// As in _cw3_prague_escape: player one is in his scene, player two walks about meanwhile, and player one sees him. No gun, no knife, no enemy
// looks at him, nobody can hurt him. No checkpoint either: one made now would be loaded in the middle of it.
// self: player two. leash: how far he gets from player one. over: what the mission calls out when player one is on his own feet again; a flag
// calls out its name. dark: for so many seconds the screens are black at first. things: what the mission makes for player one's eyes, by name.
// Whoever calls this helps him up before, and after it makes him mortal again.
walks_about( leash, over, dark, things )
{
    level endon( "cw3_over" );
    one = level.player;
    scene = spawnstruct();
    scene thread ends_with( over );
    level.cw3_walks = 1; // for the file of the mission
    level.cw3_turn = spawnstruct(); // no checkpoint, see is_bad_moment in maps\_cw3
    self.cw3_turn = 1; // when it is over he stays where he is, see together there
    self.cw3_own_way = 1;
    brought = isdefined( self.cw3_held ) || distance( self.origin, one.origin ) > leash;

    if ( isdefined( self.cw3_ride ) )
        self maps\_cw3::leave_ride();

    self maps\_cw3::release();

    if ( brought )
        self stand_beside( one );

    say( "walks about in the scene" );
    last = self.origin;
    began = gettime();
    told = 0;

    while ( !isdefined( scene.over ) )
    {
        // every step: a second after a revive the game gives him all of it back
        self disableweapons();
        self disableoffhandweapons();
        self allowmelee( 0 );
        self enableinvulnerability();
        self.ignoreme = 1;
        time = gettime() - began;

        if ( time % 200 == 0 )
            self does_not_see( things ); // again and again: the mission shows them to everybody a moment after it made them

        if ( told == 0 && time >= dark * 1000 )
        {
            told = 1;
            self maps\_cw3::words( "You can walk around. Your partner sees you." );
        }
        else if ( told == 1 && time >= dark * 1000 + 5000 )
        {
            told = 2;
            self maps\_cw3::no_words();
        }

        // Like a wall: back to where he stood last. He may always come nearer, also when player one was moved away from him.
        far = distance( self.origin, one.origin );

        if ( far > leash && far > distance( last, one.origin ) )
            self maps\_cw3::set_down( last );
        else if ( maps\_cw3::is_standing( self ) ) // not in the air: he would hang there
            last = self.origin;

        wait 0.05;
    }

    level.cw3_walks = undefined;
    level.cw3_turn = undefined;
    level.cw3_turn_over = gettime();
    self.cw3_turn = undefined;
    self.cw3_own_way = undefined;
    self.ignoreme = 0; // not what it was before: who was helped up in this very step is still overlooked, and would be for good
    self maps\_cw3::no_words();
    self allowmelee( 1 );
    self enableoffhandweapons();
    self enableweapons();
    say( "the scene is over" );
}

// self: a spawnstruct()
ends_with( over )
{
    level endon( "cw3_over" );
    level waittill( over );
    self.over = 1;
}

// self: player two. Player one's hands and what they hold would hang in the air for him.
does_not_see( things )
{
    foreach ( model in getentarray( "script_model", "classname" ) )
    {
        if ( !isdefined( model.animname ) || !isdefined( things[model.animname] ) )
            continue;

        model hideonclient( self );
        model.cw3_unseen = 1; // maps\_cw3 shows them to him if he ever shares them
    }
}

// self goes beside or behind the other one, who is tied to his scene. maps\_cw3::move_beside wants him on his own feet.
stand_beside( other )
{
    angles = other getplayerangles();
    facing = ( 0, angles[1], 0 );
    back = anglestoforward( facing ) * -1;
    right = anglestoright( facing );
    offsets = [];
    offsets[0] = right * -64;
    offsets[1] = right * 64;
    offsets[2] = back * 80;
    offsets[3] = back * 56 + right * 48;
    offsets[4] = back * 56 + right * -48;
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

// ---- the ruin ------------------------------------------------------------------------------------

// Player one wakes up in the ruin and Sandman helps him to his feet, 15 seconds. It comes twice: the mission begins with it, far from where it puts
// the players, and again when the tower has come down. Each time the mission moves player one there and raises the flag in the same step. 264 units
// north of him is a zone that counts for either player. Nobody is down when it begins, see collapse(). ambush() below protects player two for
// some seconds longer.
ruin()
{
    level endon( "cw3_over" );
    things = [];
    things["player_rig_bloody"] = 1;

    for ( ;; )
    {
        common_scripts\utility::flag_wait( "ambush_after_building_collapse_start" );
        level.player2 walks_about( 220, "aftermath_se_complete", 5, things );
        common_scripts\utility::flag_waitopen( "ambush_after_building_collapse_start" );
    }
}

// ---- the helicopter ------------------------------------------------------------------------------

// From the white screen after the opening until the helicopter has landed the mission protects player one, then he starts with
// full weapons. The same for player two, who has the same seat.
flight()
{
    level endon( "cw3_over" );
    common_scripts\utility::flag_wait_either( "start_intro_fade_2_white", "intro_start_on_path" );
    everybody_up();
    two = level.player2;

    while ( !common_scripts\utility::flag( "player_unloaded_from_intro_flight" ) )
    {
        two enableinvulnerability();
        wait 0.05;
    }

    foreach ( weapon in two getweaponslistprimaries() )
    {
        two givestartammo( weapon );
        two setweaponammoclip( weapon, weaponclipsize( weapon ) );
    }

    two giveweapon( "fraggrenade" );
    two giveweapon( "ninebang_grenade" );
    say( "landed, weapons filled up" );
    two can_be_hurt_again();
}

// ---- the air strikes -----------------------------------------------------------------------------

// A strike has a start and an end point, both set by player one, when the setting a10_strike_controls is "points". The mission
// sets it, but in co-op the game shows it to no script unless our mod allows it (src/scripts.c). Without it a strike takes one
// click and always runs the same way. Then let it run the way player one looks.
strikes()
{
    level endon( "cw3_over" );

    // The mission makes the setting only when it gives player one the strikes. Asked before that it is empty, and the text below stood in every log.
    while ( !isdefined( level.a10_strike_available ) )
        wait 0.05;

    if ( getdvar( "a10_strike_controls" ) == "points" )
        return;

    say( "a10_strike_controls can't be read, the strikes follow player one's view" );

    for ( ;; )
    {
        wait 0.05;

        if ( isdefined( level.aim_arrow ) )
        {
            view = level.player getplayerangles();
            level.aim_arrow.angles = ( -90, view[1], 0 );
        }
    }
}

// The picture of the aiming goggles covers both screens. Only player one looks through them.
goggles()
{
    level endon( "cw3_over" );

    for ( ;; )
    {
        common_scripts\utility::flag_wait( "a10_interface_enabled" );
        only_for_player_one( "static_goggles", "laser_designator_overlay_hr", 1, 1 );
        only_for_player_one( "static_grain", "nightvision_overlay_goggles", 0, 0.2 );
        common_scripts\utility::flag_waitopen( "a10_interface_enabled" );
    }
}

// The mission removes whatever is in this list when the goggles come off.
only_for_player_one( name, picture, layer, alpha )
{
    one = level.player;

    if ( !isdefined( one.a10_huds ) || !isdefined( one.a10_huds[name] ) )
        return;

    one.a10_huds[name] destroy();
    mine = newclienthudelem( one );
    mine.x = 0;
    mine.y = 0;
    mine.sort = layer;
    mine.horzalign = "fullscreen";
    mine.vertalign = "fullscreen";
    mine.alpha = alpha;
    mine setshader( picture, 640, 480 );
    one.a10_huds[name] = mine;
}

// ---- the pilot of the plane ------------------------------------------------------------------------

// Player one marks a tank and calls the strike as the mission has it. Player two is asked then, and with his key he flies it: for about 4.5
// seconds his picture comes from the nose of the plane, he looks around a little and shoots. Without the key he stays in his fight. His
// bullets kill only enemies on foot near where they hit (mows_down); the strike of the mission hits the tank, whatever he does. Nobody moves him: as with the drone in Black Tuesday his
// body stands where it stood. The plane is there 2.2 seconds after the call and gone after 7 more; the times below are those of its three
// ways, see the doc. level.cw3_pilot in main() switches it off.
pilot()
{
    level endon( "cw3_over" );

    if ( !level.cw3_pilot )
        return;

    for ( ;; )
    {
        level.player waittill( "airstrike_called" );
        level.player2 may_take_the_plane();
        level.player2 maps\_cw3::no_words();
    }
}

// self: player two. Until the plane is at the top of its way he can say yes.
may_take_the_plane()
{
    called = gettime();
    came = undefined;
    asked = undefined;
    yes = 0;
    held = 1; // a key that he holds down for something else does not count

    while ( gettime() - called < 5000 )
    {
        wait 0.05;
        plane = level.a10_dynamic;

        if ( isdefined( plane ) && !isdefined( came ) )
            came = gettime();

        if ( isdefined( came ) && ( !isdefined( plane ) || gettime() - came > 1500 ) )
            return;

        pressed = self usebuttonpressed();

        if ( !( self may_fly() ) )
        {
            self maps\_cw3::no_words();
            asked = undefined;
            yes = 0;
            held = pressed;
            continue;
        }

        if ( !isdefined( asked ) )
            asked = gettime();

        if ( pressed && !held && gettime() - asked >= 300 ) // not the press that was meant for something else when the line came
            yes = 1;

        held = pressed;

        if ( !yes )
        {
            self maps\_cw3::words( "Press [{+activate}] to fly the plane" );
            continue;
        }

        self maps\_cw3::words( "You fly the plane, it is on its way" );

        // The first half second of its way is behind the houses. And he must not hang in the air or drop a grenade.
        if ( isdefined( came ) && gettime() - came >= 600 && maps\_cw3::is_standing( self ) && !( self isthrowinggrenade() ) )
        {
            self thread flies( plane, came ); // a thread of its own: it has to clean up also when the mission is over
            level.cw3_turn waittill( "done" );
            return;
        }
    }
}

may_fly()
{
    return maps\_cw3::is_free( self ) && player_one_stays() && !isdefined( level.cw3_turn );
}

// On his feet, on the roof, and the mission goes on.
player_one_stays()
{
    if ( !is_up( level.player ) || level.player islinked() || level.missionfailed )
        return 0;

    return !( common_scripts\utility::flag_exist( "player_rappels" ) && common_scripts\utility::flag( "player_rappels" ) );
}

// self: player two. came: when the plane was made.
flies( plane, came )
{
    say( "flies the plane" );
    ride = spawnstruct();
    level.cw3_turn = ride; // no checkpoint, see is_bad_moment in maps\_cw3; and the rope can end it, see maps\_cw3_turn
    self.cw3_turn = 1; // when it is over he stays where he is, see together in maps\_cw3
    self.cw3_own_way = 1;
    view = self getplayerangles();
    fog = self his_fog();
    // Not spawn_tag_origin: that one is hidden, and his PC takes the picture from this thing only if it is told of it.
    seat = spawn( "script_model", plane gettagorigin( "tag_gun" ) );
    seat setmodel( "tag_origin" );
    seat.angles = ( 0, plane.angles[1], 0 );
    plane hideonclient( self ); // the seat is a step behind it
    self hideviewmodel();
    self thread blinks();

    if ( isdefined( fog ) )
        self gets_fog( "berlin_aabuilding_vista", 0 );

    self playerlinkweaponviewtodelta( seat, "tag_player", 1, 25, 25, 15, 20 );
    self setplayerangles( seat.angles );
    sight = self gunsight();
    shots = 0;
    kills = 0;
    red_until = 0;

    while ( !isdefined( ride.cut ) && isdefined( plane ) && gettime() - came < 5200 && !maps\_cw3::is_down( self ) && player_one_stays() )
    {
        // every step: a second after a revive the game gives him all of it back
        self disableweapons();
        self disableoffhandweapons();
        self allowmelee( 0 );
        self enableinvulnerability();
        self.ignoreme = 1;
        self is_no_pillar();
        self maps\_cw3::words( "Hold [{+attack}] to fire the gun" );
        seat goes_with( plane );

        if ( self attackbuttonpressed() )
        {
            killed = self fires( seat, shots );
            shots += 1;
            kills += killed;

            if ( killed > 0 )
                red_until = gettime() + 200;
        }

        if ( gettime() < red_until )
            sight.color = ( 1, 0.2, 0.2 );
        else
            sight.color = ( 1, 1, 1 );

        wait 0.05;
    }

    if ( isdefined( plane ) )
        plane showonclient( self );

    self unlink();
    self setplayerangles( view );
    seat delete();
    sight destroy();
    self thread blinks();
    self showviewmodel();

    if ( isdefined( fog ) )
        self gets_fog( fog, 0 );

    self is_solid_again();
    level.cw3_turn = undefined;
    level.cw3_turn_over = gettime();
    self.cw3_turn = undefined;
    self.cw3_own_way = undefined;
    self allowmelee( 1 );
    self enableoffhandweapons();
    self thread rifle_again();

    // Down: the game does it when he is revived. Over: he stays safe, see mission_over in maps\_cw3.
    if ( !maps\_cw3::is_down( self ) && !isdefined( level.cw3.over ) )
    {
        self can_be_hurt_again();
        self.ignoreme = 0;

        if ( is_up( level.player ) && distance( self.origin, level.player.origin ) > 600 )
            self maps\_cw3::move_beside( level.player );
    }

    say( "is back from the plane, " + shots + " shots, " + kills + " kills" );
    ride notify( "done" );
}

// self: player two. He often still holds the button of the plane's gun, and our own men run about in front of him: his rifle would hit them.
rifle_again()
{
    until = gettime() + 3000;

    while ( self attackbuttonpressed() && gettime() < until && !maps\_cw3::is_down( self ) )
        wait 0.05;

    self enableweapons();
}

// self: his seat. The plane rolls onto its back and pulls up within half a second. He gets a third of the roll, and each step half of the way
// to where the nose points.
goes_with( plane )
{
    self.origin = plane gettagorigin( "tag_gun" );
    nose = plane gettagangles( "tag_gun" );
    roll = angleclamp180( nose[2] ) * 0.3;
    self.angles += ( angleclamp180( nose[0] - self.angles[0] ), angleclamp180( nose[1] - self.angles[1] ), angleclamp180( roll - self.angles[2] ) ) * 0.5;
}

// self: player two. Tracers, sound, shaking, dust where he aims, and nobody of the enemy lives through it. How many died.
fires( seat, shots )
{
    if ( shots % 9 == 0 )
        self playlocalsound( "bln_a10_airstrike_fire" ); // 0.45 seconds long

    from = seat.origin + anglestoforward( seat.angles ) * 200 - anglestoup( seat.angles ) * 60;
    hit = bullettrace( from, from + anglestoforward( self getplayerangles() ) * 15000, 0, self );
    bullettracer( from, hit["position"], 1 );

    if ( shots % 5 == 0 && hit["fraction"] < 1 && hit["surfacetype"] != "none" )
        playfx( common_scripts\utility::getfx( "a10_impact" ), hit["position"] );

    shake = 0.4;

    if ( shots % 2 == 1 )
        shake = -0.4;

    seat.angles += ( shake, 0, shake * 2 );

    if ( hit["fraction"] < 1 )
        return self mows_down( hit["position"] );

    return 0;
}

// self: player two. One by one and only the enemy: a blast would hit our own men and the tank as well, and the tank is the strike's.
// Who has a roof or a wall between him and the spot is safe, and so is whoever the mission keeps alive.
mows_down( spot )
{
    killed = 0;

    foreach ( enemy in getaiarray( "axis" ) )
    {
        if ( !isalive( enemy ) || isdefined( enemy.magic_bullet_shield ) || distance( enemy.origin, spot ) > 160 )
            continue;

        if ( !bullettracepassed( spot + ( 0, 0, 32 ), enemy.origin + ( 0, 0, 40 ), 0, undefined ) )
            continue;

        enemy dodamage( enemy.health + 100, spot, self );
        killed += 1;
    }

    return killed;
}

gunsight()
{
    sight = newclienthudelem( self );
    sight.x = 0;
    sight.y = 0;
    sight.alignx = "center";
    sight.aligny = "middle";
    sight.horzalign = "center";
    sight.vertalign = "middle";
    sight.alpha = 0.8;
    sight setshader( "uav_vehicle_target", 32, 32 );
    return sight;
}

// self: player two. His picture jumps to another place out of a short black.
blinks()
{
    black = maps\_hud_util::create_client_overlay( "black", 1, self );
    wait 0.1;
    black fadeovertime( 0.3 );
    black.alpha = 0;
    wait 0.35;
    black destroy();
}

// Meanwhile player one can walk through his body on the roof. As maps\_cw3::never_wedged does it: 0 means that this one did it already.
is_no_pillar()
{
    was = self setcontents( 0 );

    if ( was != 0 )
        self.cw3_flew_solid = was;
}

is_solid_again()
{
    if ( isdefined( self.cw3_flew_solid ) )
        self setcontents( self.cw3_flew_solid );

    self.cw3_flew_solid = undefined;
}

// self: player two. On the roof the fog hides the street from about 4000 units on, the plane comes from 9000. The zone there gives him its fog
// in every step he stands in it, but only if that is not the last one it gave him. So the game's list of what he has stays as it is.
gets_fog( name, seconds )
{
    self maps\_utility::set_fog_to_ent_values( maps\_utility::get_vision_set_fog( name ), seconds );
}

// The name of the fog he has, nothing if nobody knows.
his_fog()
{
    name = level.lvl_visionset;

    if ( isdefined( self.fog_transition_ent ) && self.fog_transition_ent.fogset != "" )
        name = self.fog_transition_ent.fogset;

    if ( !isdefined( name ) || !isdefined( maps\_utility::get_vision_set_fog( name ) ) || !isdefined( maps\_utility::get_vision_set_fog( "berlin_aabuilding_vista" ) ) )
        return undefined;

    return name;
}

// ---- the rope down the building ------------------------------------------------------------------

// Before the rope the mission kills player one when anybody falls into the street. The shield that revive needs may catch that: then he lies
// there bleeding for a minute or two, and the other one stands on the roof and can't get to him. And revive lets only one go down within two
// seconds: when player two is hurt by the landing in the same moment, he lies in the street and player one stands on the roof unhurt.
fall()
{
    level endon( "cw3_over" );
    wait_for_flag( "kill_player_sniper" );
    wait 1;

    if ( ( !is_up( level.player ) || !is_up( level.player2 ) ) && !common_scripts\utility::flag( "player_rappels" ) ) // both stand: started behind the rope, nobody fell
        maps\_cw3::mission_over( "somebody fell from the roof", "One of you fell from the roof." );
}

// Whoever of the two takes the rope, the mission sends player one down. Player two follows on the same rope, with hands of his own,
// when he presses the key up there. How that works: maps\_cw3_turn.
rope()
{
    level endon( "cw3_over" );
    wait_for_flag( "player_rappels" );
    turn = maps\_cw3_turn::prepare( common_scripts\utility::getstruct( "rappel_animent", "targetname" ), "player_rig" );
    turn maps\_cw3_turn::plays( "rappel_player" );
    // Player one sees him come down as the others of the team do. The mission's place for this rope and that animation:
    turn maps\_cw3_turn::seen_as( "lone_star", "rappel_ai", common_scripts\utility::getstruct( "rappel_player_rope_obj", "targetname" ) );
    turn.with = [ "player_legs", "rope_carabiner" ];
    turn.ropes = [ "rope_player" ];
    turn.start = "key";
    turn.after = 6; // by then player one is over the rail and on his way down, also when his gun was put away slowly
    turn.words = "Press [{+activate}] at the rope to follow player one";
    turn.words_far = "Go to the rope to follow player one";
    level.player2 maps\_cw3_turn::take( turn );
}

// The flag of a trigger exists only after the game has set the trigger up.
wait_for_flag( name )
{
    while ( !common_scripts\utility::flag_exist( name ) )
        wait 0.25;

    common_scripts\utility::flag_wait( name );
}

// ---- the tank on the bridge ------------------------------------------------------------------------

// Five launchers lie there and one of them is marked. The mission waits until player one holds a loaded one or the marked one is gone, and only
// then does it look at the tank (READ in destroy_tanks_objective, berlin_code). When player two takes another one and destroys the tank, nobody
// counts it and the mission stands still. So a launcher of player two counts as one of player one does, and a tank that is gone ends the waiting.
launcher()
{
    level endon( "cw3_over" );
    wait_for_flag( "player_sees_bridge_battle" );

    while ( !common_scripts\utility::flag( "rus_all_tanks_dead" ) && !bridge_tank_is_gone() )
    {
        if ( !common_scripts\utility::flag( "stop_rpg_glow" ) && level.player2 has_a_launcher() )
        {
            say( "player two has a launcher for the tank on the bridge" );
            common_scripts\utility::flag_set( "stop_rpg_glow" );
        }

        wait 0.05;
    }

    common_scripts\utility::flag_set( "stop_rpg_glow" );
    common_scripts\utility::flag_set( "bridge_one_tank_destroyed" ); // the last enemies there wait for it, and the mission sets it only for a tank it has looked at
}

// Before the battle there is no list yet. The mission asks for the tank in the same way.
bridge_tank_is_gone()
{
    if ( !isdefined( level.rus_tanks ) )
        return 0;

    tank = level.rus_tanks[0];
    return !isdefined( tank ) || !isalive( tank );
}

has_a_launcher()
{
    foreach ( weapon in self getweaponslistprimaries() )
    {
        if ( ( weapon == "rpg_player" || weapon == "rpg" ) && self getammocount( weapon ) > 0 )
            return 1;
    }

    return 0;
}

// ---- the tanks that shoot player one ---------------------------------------------------------------

// On the bridge and at the last stand a tank aims at player one while he is in a large zone, and shoots him when a smaller zone in it is
// entered, by anybody: player two would get him killed from far away. So the smaller one is there only while player one is in it himself.
// And only when he has been on his feet for 5 seconds: whoever was just revived there gets the time to leave.
// The zone of the last stand is a strip across the street at a slant. low and high are only the box around it, more than 100 units too large at
// two corners; sides, middles and halves are its real sides: directions, and how far it goes along each from the middle of the zone.
tank_zone( name, low, high, sides, middles, halves )
{
    level endon( "cw3_over" );
    zone = getent( name, "targetname" );

    if ( !isdefined( zone ) )
        return;

    // his feet, and he is 32 wide and 72 high
    low -= ( 16, 16, 72 );
    high += ( 16, 16, 0 );
    middle = zone.origin;
    zone common_scripts\utility::trigger_off();
    on = 0;
    down_at = -5000;

    for ( ;; )
    {
        wait 0.05;

        if ( !is_up( level.player ) )
            down_at = gettime();

        counts = is_inside( level.player.origin, low, high ) && gettime() - down_at >= 5000;

        if ( counts && isdefined( sides ) )
            counts = is_between( level.player.origin - middle, sides, middles, halves );

        if ( counts == on )
            continue;

        on = counts;

        if ( on )
            zone common_scripts\utility::trigger_on();
        else
            zone common_scripts\utility::trigger_off();
    }
}

// Alone player one is dead when this flag comes, so the mission never takes it back. With revive he only goes down. Then the tank would
// kill him again ten times a second while somebody helps him, and with the flag in a checkpoint the last stand would fail in every try as
// soon as he comes near its zone.
tank_flag()
{
    level endon( "cw3_over" );

    for ( ;; )
    {
        wait_for_flag( "tank_killed_player" );
        wait 0.05; // the mission reads it in the same moment

        if ( !isalive( level.player ) || level.missionfailed )
            return;

        common_scripts\utility::flag_clear( "tank_killed_player" );
        say( "the tank has shot player one, he can be revived" );
    }
}

is_up( player )
{
    return isalive( player ) && !maps\_cw3::is_down( player );
}

is_inside( spot, low, high )
{
    for ( i = 0; i < 3; i++ )
    {
        if ( spot[i] < low[i] || spot[i] > high[i] )
            return 0;
    }

    return 1;
}

// The same for slanted sides. A man reaches 16 units in x and in y.
is_between( spot, sides, middles, halves )
{
    for ( i = 0; i < sides.size; i++ )
    {
        side = sides[i];

        if ( abs( spot[0] * side[0] + spot[1] * side[1] - middles[i] ) > halves[i] + 16 * ( abs( side[0] ) + abs( side[1] ) ) )
            return 0;
    }

    return 1;
}

// ---- the tower comes down ------------------------------------------------------------------------

// Whoever helps the wounded man starts it. The explosion comes at once and would kill player two before he is in the scene.
collapse()
{
    level endon( "cw3_over" );
    common_scripts\utility::flag_wait( "player_interacting_with_wounded_lonestar" );
    everybody_up();
    level.player2 maps\_cw3::hold();
}

// In the ruin player one can't be hurt for the first 22 seconds, while the shells come down. It is also the opening of the mission.
ambush()
{
    level endon( "cw3_over" );
    two = level.player2;

    for ( ;; )
    {
        common_scripts\utility::flag_wait( "ambush_after_building_collapse_start" );

        for ( time = 0; time < 22; time += 0.05 )
        {
            two enableinvulnerability();
            wait 0.05;
        }

        two can_be_hurt_again();
        common_scripts\utility::flag_waitopen( "ambush_after_building_collapse_start" );
    }
}

// ---- the last door -------------------------------------------------------------------------------

// The door is blown up in player one's face. He lies on the floor, gets a pistol, and two men have to die within 12 seconds. The
// mission counts them whoever shoots them. Player two lies in the same place, gets the same pistol in the same moment and aims
// himself. How they are helped up afterwards both see through player one's eyes.
last_door()
{
    level endon( "cw3_over" );
    wait_for_flag( "reverse_breach_start" );
    lead = level.player;
    two = level.player2;
    pistol = level.reverse_breach_weapon;
    gun = two getcurrentweapon();
    armed = 0;
    asked_at = 0;
    since_the_blast = 0;
    maps\_friendlyfire::turnoff(); // Sandman lies next to them. The mission is over right after this scene, so it stays off
    level thread count_the_two_men();

    for ( time = 0; time < 30 && !common_scripts\utility::flag( "reverse_breach_complete" ); time += 0.05 )
    {
        if ( common_scripts\utility::flag( "reverse_breach_door_blown" ) )
            since_the_blast += 0.05;

        // Nobody could revive here, and player two's shots begin inside player one. 12.5 seconds after the blast the mission kills
        // player one; nothing of ours may be in its way then.
        if ( since_the_blast < 12.3 )
            lead enableinvulnerability();
        else
            lead can_be_hurt_again();

        // The shield that revive needs may catch that too: he would only go down, and nobody could come to him.
        if ( since_the_blast > 13 && !maps\_cw3::unkillable() )
            level thread maps\_cw3::mission_over( "the two men at the last door were not shot in time", "The two men at the last door were not shot in time." );

        if ( !armed )
        {
            if ( isdefined( two.cw3_ride ) && two.cw3_ride == "scene" && isdefined( level.player_arms ) && lead hasweapon( pistol ) )
            {
                armed = 1;
                asked_at = gettime();
                two draws_the_pistol( pistol );
            }
        }
        else if ( two getcurrentweapon() != pistol && gettime() - asked_at >= 500 )
        {
            asked_at = gettime(); // his PC chooses the weapon in his hands and can undo a switch from here
            two switchtoweapon( pistol );
        }

        two enableinvulnerability();
        wait 0.05;
    }

    lead can_be_hurt_again();

    if ( !armed )
    {
        two can_be_hurt_again(); // not while he is held in the scene
        return;
    }

    wait 0.5; // the mission waits as long before it lowers player one's pistol
    two takeweapon( pistol );
    two enableweaponswitch();
    two maps\_cw3::raise_weapon( gun );
    two moves_freely( 1 );

    if ( lead islinked() )
    {
        two maps\_cw3::join_ride( lead );
        return;
    }

    two.cw3_held = 1; // no scene any more: free, as after every other
    two maps\_cw3::release();
}

// self: player two, in the scene with player one
draws_the_pistol( pistol )
{
    self setstance( "stand" ); // the scene puts the eyes on the floor for somebody who stands
    self moves_freely( 0 );
    self playerlinktodelta( level.player_arms, "tag_player", 1, 50, 50, 25, 5 ); // as player one
    self giveweapon( pistol );
    self givemaxammo( pistol );
    self maps\_cw3::release();
    self disableoffhandweapons();
    self switchtoweapon( pistol );
    self disableweaponswitch();
    say( "has a pistol of his own at the last door" );
}

// self: player two. What the mission forbids player one in this scene.
moves_freely( yes )
{
    self allowcrouch( yes );
    self allowprone( yes );
    self allowmelee( yes );
    self allowads( yes );
}

// The mission begins to wait for a man's death only when he has walked in, and that is 0.7 and 1.2 seconds after the pistols come. One
// who is shot before is never counted, and then the mission kills player one although both men are dead. So look for ourselves.
count_the_two_men()
{
    level endon( "cw3_over" );
    common_scripts\utility::flag_wait( "reverse_breach_door_blown" );
    men = [];

    while ( !common_scripts\utility::flag( "reverse_breach_complete" ) )
    {
        wait 0.05;

        if ( men.size < 2 )
        {
            men = the_two_men();
            continue;
        }

        if ( somebody_lives( men ) )
            continue;

        wait 0.1; // the mission first

        if ( !common_scripts\utility::flag( "reverse_breach_complete" ) )
        {
            say( "both men at the last door are dead, the mission has not counted them all" );
            common_scripts\utility::flag_set( "reverse_breach_complete" );
        }
    }
}

// Both come in the same step. The mission calls them "generic"; others who still live in the hallway have no name.
the_two_men()
{
    men = [];

    foreach ( man in getaiarray( "axis" ) )
    {
        if ( isdefined( man.animname ) && man.animname == "generic" && isalive( man ) && distance( man.origin, level.player.origin ) < 400 )
            men[men.size] = man;
    }

    return men;
}

somebody_lives( men )
{
    foreach ( man in men )
    {
        if ( isdefined( man ) && isalive( man ) )
            return 1;
    }

    return 0;
}
