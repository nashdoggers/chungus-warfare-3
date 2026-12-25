// Back on the Grid (sp_warlord): what this mission needs so that two can play it to the end.
//
// maps\_cw3 has the general part and calls main() below in the first frame, before the mission's _load. Everything here runs
// beside the mission's own scripts; none of them is changed. Both PCs run this in the same step: nothing in here may depend on
// which PC it is. The list of what stands in the way of two players, and what was seen working: docs/missions/WARLORD.md.

main()
{
    maps\_cw3::can_begin_at( "start_infiltration", "end_river_big_moment" );
    maps\_cw3::can_begin_at( "start_advance", "warlord_advance" );
    maps\_cw3::can_begin_at( "start_player_mortar", "warlord_player_mortar" );
    maps\_cw3::can_begin_at( "start_confrontation", "warlord_player_breach" );

    // Yuri has no body in the mission's files. Soap's is a whole one with its head.
    level.player maps\_cw3::body( "fullbody_soap_africa_assault_a" );
    level.player2 maps\_cw3::body( "fullbody_soap_africa_assault_a" );
    level thread run();
}

run()
{
    level endon( "cw3_over" );
    level waittill( "load_finished" );
    names = [];
    names["player_rig"] = 1;
    level thread follow_scenes( names, ::on_his_feet );
    level thread out_of_the_water();
    level thread behind_the_last_door();
    level thread technical();
    level thread shield( ::on_the_gun );
    level thread stealth();
    level thread keep_open( "river_house_door", "river_house_burn_execution_setup", "flag_player_first_beat", 170, ::at_the_river );
    level thread keep_open( "sniper_door", "start_inf_door_open", "advance_player_at_combat", 110, ::before_the_factory );
    level thread truck_yard();
    level thread mortar_partner();
    wait 0.1;

    // The mission asks each PC for its own keys to choose the text of these two hints. The two games would drift apart, so
    // the hints are left out for both.
    level.hint_binding_map["crouch"] = [];
    level.hint_binding_map["prone"] = [];
}

// ---- stealth -------------------------------------------------------------------------------------

// How far the enemies can see somebody who lies, crouches or stands: the mission sets that up for player one only. Player two
// would be seen from everywhere. Start points behind the quiet part don't have it.
stealth()
{
    level endon( "cw3_over" );

    for ( tries = 0; tries < 100; tries++ )
    {
        if ( isdefined( level.player._stealth ) )
        {
            level.player2 thread maps\warlord_stealth::stealth_warlord();
            say( "hides like player one" );
            return;
        }

        wait 0.05;
    }
}

// ---- whoever is ahead -----------------------------------------------------------------------------

// Price opens two doors, and each shuts for good as soon as the first player is far enough behind it. There is no way round them. Whoever is
// still on the other side would stay there, and player two would even be fetched back to a player one who is. Then the door opens again, for good.
// opened, shuts: the mission's flags. turn: how far Price opens it. is_behind: called on a player, says whether he has yet to come through.
keep_open( name, opened, shuts, turn, is_behind )
{
    level endon( "cw3_over" );
    door = getent( name, "targetname" );

    if ( !isdefined( door ) )
        return;

    shut = door.angles;
    wait_until_set( opened );
    wait_until_set( shuts );
    wait 0.3; // the mission shuts it in this time

    foreach ( player in level.players )
    {
        if ( !( player [[ is_behind ]]() ) )
            continue;

        say( name + " opens again, " + player.unique_id + " is still behind it" );
        door rotateto( shut + ( 0, turn, 0 ), 0.5 );
        door waittill( "rotatedone" );
        door connectpaths();
        return;
    }
}

// self: a player. South of the house with the burning, or in its door. The wall beside the door is at 940.
at_the_river()
{
    return self.origin[0] > 930 && self.origin[1] < 170;
}

// self: a player. The house is at 4000, the tower at 4500, the zone that shuts the door at 7035.
before_the_factory()
{
    return self.origin[0] < 5000;
}

// Two zones lie one behind the other at the end of the shanties. The first counts for player one alone and brings the truck. The second
// counts for both, and then the mission stops looking at the first: with player two ahead there would be no truck and no way on.
truck_yard()
{
    level endon( "cw3_over" );
    wait_until_set( "warlord_advance" );
    wait_until_set( "player_technical_drivein" );
    wait_until_set( "inf_factory_breach_done" ); // until then the mission still looks
    wait 0.1;

    if ( is_set( "advance_done" ) )
        return;

    say( "was first at the truck, it comes for him too" );
    common_scripts\utility::flag_set( "advance_done" );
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

// ---- moments of player one alone -----------------------------------------------------------------

// The very beginning, 21 seconds: player one comes out of the water behind Price and Soap. He stays on one spot of the river bed, the water is
// 46 deep there. The mission starts here, so maps\_cw3 has not put player two anywhere yet. Two zones ahead count for either player: 40 units
// from player one the one that breaks off how Price and Soap get up, 126 units from him the one that sends them on.
out_of_the_water()
{
    level endon( "cw3_over" );
    wait_until_set( "play_river_dialogue" ); // nothing else sets it: not with a later start point

    // The mission has tied him to his hands in the same step. They pull him from the start point down to the river bed, one or two steps later.
    for ( steps = 0; steps < 6 && level.player.origin[2] > -140; steps++ )
        wait 0.05;

    zones = getentarray( "interrupt_intro_anim_trigger", "targetname" );

    foreach ( zone in getentarray( "trigger_multiple", "classname" ) )
    {
        if ( distance( zone.origin, ( 1248, -3584, -80 ) ) < 8 ) // it has no name
            zones[zones.size] = zone;
    }

    foreach ( zone in zones )
        zone common_scripts\utility::trigger_off();

    things = [];
    things["player_rig"] = 1;
    things["sniper_rifle"] = 1;
    two = level.player2;
    two allowcrouch( 0 ); // as the mission has it for player one: his eyes would be under water
    two allowprone( 0 );
    two walks_about( 250, "finished_water_emerge", 5, things );
    two allowcrouch( 1 );
    two allowprone( 1 );

    foreach ( zone in zones )
        zone common_scripts\utility::trigger_on();
}

// The last door, 9 to 19 seconds: the hyena jumps at player one, and he has 10 seconds for his knife. Two soldiers out there have one point of
// health, and when they die the mission takes the hyena for dead: player two must not touch them. Behind the door is a yard with walls, nobody
// falls anywhere. After it both are free, and Price talks on.
behind_the_last_door()
{
    level endon( "cw3_over" );
    wait_until_set( "obj_breach_warlord_room_started" );
    things = [];
    things["player_rig"] = 1;
    things["player_legs"] = 1;
    things["beretta"] = 1;
    help_up();
    two = level.player2;

    // Either of them can open it, and the mission calls out before it pulls player one there, in 0.4 seconds. Asked at once, a player two at the
    // door was too far from the place player one was just leaving, and was put back to it.
    if ( distance( two.origin, level.player.origin ) > 300 )
    {
        two.cw3_own_way = 1;
        two.ignoreme = 1;
        two disableweapons();
        two disableoffhandweapons();
        two allowmelee( 0 );
        two enableinvulnerability();
        wait 0.5;
    }

    two walks_about( 300, "warlord_protect", 0, things );
}

// Player two stays on his feet while player one stabs the sleeping guard, and while he fires the mortar: then player two keeps
// the attackers away from him.
on_his_feet( tied, mode )
{
    if ( !tied )
        return "";

    if ( mode == "free" || isdefined( level.player.in_stab_animation ) || is_set( "mortar_in_use" ) )
        return "free";

    return "";
}

// ---- the technical and the mortar ----------------------------------------------------------------

// One gun, one seat: player two sits with player one and shoots his own weapon. A mortar shell ends it, and the mission
// protects player one only from that.
technical()
{
    level endon( "cw3_over" );

    while ( !is_set( "player_boarding_technical" ) && !is_set( "technical_combat_complete" ) )
        wait 0.05;

    level.cw3_technical = 1;
    say( "the technical: nobody can be hurt" );
    level waittill( "turret_finished" );
    wait 6; // the mission's own protection ends after 5
    level.cw3_technical = undefined;
    say( "the technical is gone" );
}

// Player one can't leave the mortar before the attack is over, and nobody else could revive player two.
mortar_partner()
{
    level endon( "cw3_over" );
    down = 0;

    for ( ;; )
    {
        wait 0.5;

        if ( is_set( "mortar_in_use" ) && level.player islinked() && maps\_cw3::is_down( level.player2 ) )
            down++;
        else
            down = 0;

        if ( down >= 10 )
        {
            down = 0;
            help_up();
        }
    }
}

// self: a player. Both on the technical and in a scene in which player two walks about, player one alone at the mortar.
on_the_gun()
{
    return isdefined( level.cw3_technical ) || isdefined( level.cw3_walks ) || self == level.player && is_set( "mortar_in_use" );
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
