// Player two in a campaign mission: hands, weapons, a body, a place next to player one, and revive.
//
// Both PCs run this script in the same step and must come to the same result. So nothing in here may depend on which PC
// it runs on: use level.player (the host) and level.player2 (the guest), never "the player at this keyboard".
//
// main() is called first thing in maps\_coop::main (content/patches/224.asm), in the first frame of the level. That is
// the only time models can be registered, and it is before _load decides whether revive is used.
// What only one mission needs is in a file of its own, maps\_cw3_<map> (<map> without sp_). Its main() runs on level at the end
// of our main(): in the first frame, after the first lines of the mission's own main and before its _load. Models can still be
// registered there, level.player and level.player2 exist, and what it sets wins over what we set here. content/build.js finds the
// file by its name and connects it.
// The way to find a free spot follows mw2_enhanced v1.7.5 (MIT, see content/THIRD-PARTY.md).

main()
{
    if ( !maps\_utility::is_coop() || !isdefined( level.player2 ) || maps\_utility::is_specialop() )
        return;

    level.cw3 = spawnstruct();
    say( "script " + version() + " runs in " + level.script );
    revive_settings();
    remove_intel();
    bodies();
    level.player2 hold();

    if ( isdefined( level.cw3_mission ) ) // set by the mission's own script, see content/build.js
    {
        level [[ level.cw3_mission ]]();
        say( "the file of this mission has run" );
    }

    level thread run();
}

version()
{
    return "@VERSION@";
}

say( text )
{
    logprint( "player two: " + text );
    setdvar( "cw3_player2", text );
}

run()
{
    level waittill( "load_finished" );
    say( "level loaded, start point " + level.start_point + ", " + level.players.size + " players" );
    follow_parts();

    if ( getdvar( "cw3_checkpoints" ) != "1" )
        common_scripts\utility::flag_set( "disable_autosaves" ); // this build can't load a checkpoint on both PCs

    common_scripts\utility::flag_set( "coop_show_constant_icon" ); // marks the partner when he is off the screen
    level.player2 same_hands(); // before any weapon: the game stops when a player raises one without hands

    foreach ( player in level.players )
        player thread watch_death();

    level thread watch_mission();
    wait 0.3; // the start point moves and arms player one in the first frames
    level thread weapons();
    level thread together();
    level thread never_wedged();
    level thread see_each_other();
    level thread same_light();
    level.player thread jump_key( level.player2 );
    level.player2 thread jump_key( level.player );
    level thread jump_hint();
}

// ---- before the level starts --------------------------------------------------------------------

// MW3's own Spec Ops revive (maps\_laststand). _load starts it right after us when laststand_type is above 0.
revive_settings()
{
    level.laststand_type = 1;

    if ( !common_scripts\utility::flag_exist( "special_op_terminated" ) )
        common_scripts\utility::flag_init( "special_op_terminated" );

    level.difficultysettings["player_downed_buffer_time"]["easy"] = 2; // the game has none for Recruit, the first down would fail

    if ( is_black_tuesday() )
        level.coop_incap_weapon = "usp"; // a downed player's pistol; the usual one is not loaded here

    level.hide_nag_prompt = 1; // calling for help needs the Spec Ops voices
    level.so_dialog_func_override["failed_bleedout"] = ::nothing;
}

nothing()
{
}

// maps\_laststand::main comes here instead of asking for the pistol of Spec Ops (content/patches/228.json). In a campaign mission
// that one is not loaded. The one a downed player gets is, or this is a script error with its name.
downed_pistol( usual )
{
    if ( isdefined( level.cw3 ) && isdefined( level.coop_incap_weapon ) )
        usual = level.coop_incap_weapon;

    precacheitem( usual );
}

// The mission calls itself that in its first line, before anything of ours runs.
is_black_tuesday()
{
    return isdefined( level.template_script ) && level.template_script == "ny_manhattan";
}

// Whether a piece of intel was found is known only to the PC of the player who found it. The two games would drift apart.
remove_intel()
{
    foreach ( trigger in getentarray( "intelligence_item", "targetname" ) )
    {
        item = getent( trigger.target, "targetname" );

        if ( isdefined( item ) )
            item delete();

        trigger delete();
    }
}

// Campaign players have no body: the partner would be invisible, and the revive prompt has nothing to hang on.
bodies()
{
    if ( !is_black_tuesday() )
        return;

    level.player body( "body_delta_elite_assault_aa", "head_delta_elite_a" );
    level.player2 body( "body_delta_elite_assault_bb", "head_delta_elite_c" );
}

// The game moves a player's body with animations below the branch "code" of this tree. In the campaign that branch is off, and
// the body stands with its arms spread. The game's own Spec Ops script switches it on the same way (so_player_give_loadout).
#using_animtree( "multiplayer" );

// self: a player. The file of a mission calls it too, from its main(): level.player2 maps\_cw3::body( "body_...", "head_..." );
// Both models have to be in the mission's level files. The last call wins.
// The soldiers of the campaign lack 4 joints that the player animations turn: such a body leans over. The mod builds a copy with
// them, called cw3_<model> (src/bodies.c), and says so in cw3_bodies. That works with every soldier of the campaign.
body( model, head )
{
    if ( getdvar( "cw3_bodies" ) == "1" )
        model = "cw3_" + model;

    precachemodel( model );
    self.cw3_body = model;
    self.cw3_head = head;

    if ( isdefined( head ) )
        precachemodel( head );

    self maps\_utility::setmodelfunc( ::put_on_body );
    self setanim( %code, 1, 0 );
}

put_on_body()
{
    self setmodel( self.cw3_body );

    if ( isdefined( self.cw3_head ) )
        self attach( self.cw3_head, "", 1 );
}

// ---- together -----------------------------------------------------------------------------------

// Not placed yet, or in a scene: can't move, shoot or be hurt.
hold()
{
    self.cw3_held = 1;
    self freezecontrols( 1 );
    self disableweapons();
    self enableinvulnerability();
    self thread stays_held();
}

// One second after a revive the game makes him mortal and gives him his weapons back, scene or not.
stays_held()
{
    level endon( "cw3_over" );
    self notify( "cw3_let_go" );
    self endon( "cw3_let_go" );

    for ( ;; )
    {
        wait 0.05;

        if ( !isdefined( self.cw3_held ) )
            return;

        if ( is_down( self ) )
            continue;

        self disableweapons();
        self enableinvulnerability();
    }
}

release()
{
    if ( !isdefined( self.cw3_held ) )
        return;

    self notify( "cw3_let_go" );
    self.cw3_held = undefined;
    self freezecontrols( 0 );
    self enableweapons();
    self enableoffhandweapons();

    if ( !unkillable() )
        self disableinvulnerability();
}

// For tests: cw3_god 1 or 0, also in the middle of a level. The dll changes it on both PCs in the same step.
unkillable()
{
    return getdvar( "cw3_god" ) == "1";
}

// self: a player, asked again and again. After cw3_god 0 he can be hurt again as soon as he is on his own feet: in a scene or on a ride
// he is safe anyway, and what ends it makes that decision.
safe_for_tests()
{
    if ( unkillable() )
    {
        self enableinvulnerability();
        self.cw3_safe_for_tests = 1;
        return;
    }

    if ( !isdefined( self.cw3_safe_for_tests ) || isdefined( self.cw3_held ) || isdefined( self.cw3_ride ) || isdefined( self.cw3_turn ) || self islinked() || is_down( self ) )
        return;

    self.cw3_safe_for_tests = undefined;
    self disableinvulnerability();
}

is_down( player )
{
    return !isalive( player ) || maps\_utility::is_player_down( player );
}

// Steering a drone or a missile: his place in the world means nothing then. Or the file of a mission sends player two on a way
// of his own (cw3_own_way) and looks after him itself.
is_flying( player )
{
    return isdefined( player.is_flying_missile ) || isdefined( player.is_controlling_uav ) || isdefined( player.cw3_own_way );
}

// The game moves nobody who stands inside the other player. Two players in one spot hang there for good, even in the air: OBSERVED at the
// hatch of the submarine in Hunter Killer, where a scene ends 14 units above the floor. Scenes and tight places do put them into one
// spot. Until they are apart neither is an obstacle, so both can fall and walk away. Tied to a scene nobody has to walk: only when both
// are, nothing is done. Out of a soldier the game lets a player walk by itself, and pushes him (DERIVED from the exe, 16390 and 122570).
never_wedged()
{
    level endon( "cw3_over" );
    near = 29.9;

    for ( ;; )
    {
        inside = !( level.player islinked() && level.player2 islinked() ) && is_inside( level.player, level.player2, near );
        near = 29.9; // side by side they come as near as 30.0 (OBSERVED), and that is no reason to let one walk into the other

        if ( inside )
            near = 30; // solid a little too early, they would hang by the rim

        foreach ( player in level.players )
        {
            if ( inside )
            {
                was = player setcontents( 0 ); // in every step: something else may have made him solid again

                if ( was != 0 ) // 0: he is no obstacle because of something else, which gives it back itself
                    player.cw3_solid = was;
            }
            else if ( isdefined( player.cw3_solid ) )
            {
                player setcontents( player.cw3_solid );
                player.cw3_solid = undefined;
            }
        }

        wait 0.05;
    }
}

// A player is a pillar 30 wide with round ends, 70 high, crouched or shot down 50, lying 30 (OBSERVED in the exe and in where two test players
// stopped: 30.0 apart in every direction, also one on the edge of the other's head). near: 30 is where they touch.
is_inside( player, other, near )
{
    apart = player.origin - other.origin;
    low = player;

    if ( apart[2] > 0 )
        low = other;

    height = 70;

    if ( is_down( low ) || low getstance() == "crouch" ) // the game calls it "prone" when he is down
        height = 50;
    else if ( low getstance() == "prone" )
        height = 30;

    above = abs( apart[2] ) - ( height - 30 ); // how far the upper one's lower end is above the lower one's upper end

    if ( above < 0 )
        above = 0;

    return length( ( apart[0], apart[1], above ) ) < near;
}

// Player two starts next to player one, takes part in his scenes and rides, and is fetched when a scene moved
// player one far away or when the two lost each other.
together()
{
    level endon( "cw3_over" );
    lead = level.player;
    partner = level.player2;
    last = lead.origin;
    placed = 0;
    attached = 0;
    lost = 0;

    for ( ;; )
    {
        wait 0.05;

        if ( isdefined( partner.cw3_turn ) ) // he does a scene after player one by himself, maps\_cw3_turn
        {
            last = lead.origin;
            placed = partner.cw3_turn; // 0: put him beside player one after it
        }

        // Down a slope the game ties each player to an invisible thing of his own. That is no ride for two, and the way down no jump.
        if ( isdefined( lead.slidemodel ) && !isdefined( partner.cw3_ride ) )
        {
            last = lead.origin;
            attached = 0;
            continue;
        }

        if ( is_flying( lead ) || is_flying( partner ) )
            continue;

        down = is_down( lead ) || is_down( partner );

        if ( down && lead islinked() )
            continue; // nobody changes seats now; but a scene that ends lets go of player two, or he could not help

        if ( lead islinked() )
        {
            last = lead.origin;

            if ( partner is_on_the_flight( lead ) )
            {
                attached = 0;
                continue;
            }

            if ( isdefined( partner.cw3_ride ) && distance( lead.origin, partner.origin ) < 100 )
                attached = 0;
            else
                attached += 0.05;

            if ( attached > 0.6 ) // by then he is where the scene wants him; also when one scene leads into the next
            {
                attached = 0;
                partner join_ride( lead );
            }

            continue;
        }

        attached = 0;

        if ( isdefined( partner.cw3_ride ) )
        {
            partner leave_ride();
            placed = 0;
        }

        if ( isdefined( lead.cw3_jumped ) )
            lead.cw3_jumped = undefined; // to player two, by himself: nobody has to be moved after that
        else if ( distance( lead.origin, last ) > 300 )
            placed = 0;

        last = lead.origin;

        if ( !down && distance( lead.origin, partner.origin ) > 3000 )
            lost += 0.05;
        else
            lost = 0;

        if ( ( !placed || lost > 8 ) && partner move_beside( lead ) )
        {
            placed = 1;
            lost = 0;
            partner release();
            say( "next to player one, " + int( distance( lead.origin, partner.origin ) ) + " units away" );
        }
    }
}

// ---- the way out for the players themselves ------------------------------------------------------------

// A door shut between the two, a hole nobody thought of: who holds use and melee together for three seconds is put next to the other one.
// For both players, in every mission. Not in a scene, on a ride or in an own turn, and not while somebody is down.
jump_key( other )
{
    level endon( "cw3_over" );
    steps = 0;

    for ( ;; )
    {
        wait 0.05;

        if ( !holds_the_jump_key( self ) || distance( self.origin, other.origin ) < 150 ) // side by side there is nowhere to jump to
        {
            if ( steps > 0 )
                self no_words();

            steps = 0;
            continue;
        }

        steps += 1;

        if ( steps < 10 )
            continue; // both keys at once for a moment: he fights

        if ( !is_free( self ) || !is_free( other ) )
        {
            self words( "You can't jump to your partner right now" );
            steps = 10;
            continue;
        }

        self words( "Keep holding to jump to your partner" );
        apart = int( distance( self.origin, other.origin ) );

        if ( steps < 60 || !( self move_beside( other ) ) )
            continue; // or the other one is in the air: as soon as he stands

        self.cw3_jumped = 1; // together() asks player one for it
        self no_words();
        say( self.unique_id + " jumped to the other one, " + apart + " units" );

        while ( holds_the_jump_key( self ) )
            wait 0.05;

        steps = 0;
    }
}

holds_the_jump_key( player )
{
    return player usebuttonpressed() && player meleebuttonpressed();
}

// On his own feet, and nothing of the mission or of ours holds him.
is_free( player )
{
    return !is_down( player ) && !( player islinked() ) && !is_flying( player ) && !isdefined( player.cw3_held ) && !isdefined( player.cw3_ride ) && !isdefined( player.cw3_turn ) && !( player isusingturret() );
}

// They have been far from each other for 20 seconds: both are told once that there is this key.
jump_hint()
{
    level endon( "cw3_over" );
    apart = 0;

    while ( apart < 40 )
    {
        wait 0.5;

        if ( is_free( level.player ) && is_free( level.player2 ) && distance( level.player.origin, level.player2.origin ) > 1000 )
            apart += 1;
        else
            apart = 0;
    }

    foreach ( player in level.players )
        player words( "Stuck? Hold ^3[{+activate}]^7 and ^3[{+melee}]^7 to jump to your partner" );

    wait 8;

    foreach ( player in level.players )
        player no_words();
}

// self: a player. One line on his screen alone.
words( text )
{
    if ( !isdefined( self.cw3_line ) )
    {
        line = newclienthudelem( self );
        line.alignx = "center";
        line.aligny = "middle";
        line.horzalign = "center";
        line.vertalign = "middle";
        line.y = 120;
        line.fontscale = 1.6;
        line.sort = 5;
        self.cw3_line = line;
        self.cw3_says = "";
    }

    if ( self.cw3_says != text )
        self.cw3_line settext( text );

    self.cw3_says = text;
}

no_words()
{
    if ( isdefined( self.cw3_line ) )
        self.cw3_line destroy();

    self.cw3_line = undefined;
}

// self: player two. In a scene he shares player one's camera. On a ride he sits where player one sits and can look and shoot.
join_ride( lead )
{
    if ( isdefined( self.cw3_ride ) )
        leave_ride();

    self set_down( lead.origin );
    self setplayerangles( lead getplayerangles() );
    self take_light( lead );

    if ( isdefined( level.player_arms ) && distance( level.player_arms gettagorigin( "tag_player" ), lead.origin ) < 48 )
    {
        self.cw3_ride = "scene";
        hold();

        if ( isdefined( level.player_arms.cw3_unseen ) ) // hidden from him since he had a scene of his own, maps\_cw3_turn
        {
            level.player_arms showonclient( self );
            level.player_arms.cw3_unseen = undefined;
        }

        self playerlinktoblend( level.player_arms, "tag_player", 0.1 );
    }
    else
    {
        self.cw3_ride = "ride";
        self playerlinktodelta( lead, "", 0, 180, 180, 75, 75 );
        release();
    }

    say( "joined a " + self.cw3_ride );
}

// The camera flies: the mission ties player one to an invisible model and moves that. Player two has to be there at once, with the
// very same picture. The file of a mission says when to expect that: level.cw3_flights = 1, undefined when it is over.
// self: player two. Says whether he takes part in one.
is_on_the_flight( lead )
{
    flying = isdefined( self.cw3_ride ) && self.cw3_ride == "flight";

    if ( !isdefined( level.cw3_flights ) )
    {
        if ( flying )
            self join_ride( lead ); // it became a scene or a ride

        return 0;
    }

    if ( flying && isdefined( self.cw3_carrier ) && distance( self.cw3_carrier.origin, lead.origin ) < 48 )
        return 1;

    if ( isdefined( self.cw3_ride ) && !flying )
        return 0;

    carrier = carrier_of( lead );

    if ( !isdefined( carrier ) )
        return 0;

    if ( flying )
        self leave_ride();

    self.cw3_ride = "flight";
    self.cw3_carrier = carrier;
    self hold();
    self hideviewmodel();
    self setstance( "stand" );
    self set_down( lead.origin );
    self take_light( lead );
    self playerlinktoabsolute( carrier, "tag_origin" );
    say( "joined a flight" );
    return 1;
}

// The invisible model at player one's own place.
carrier_of( lead )
{
    best = undefined;
    near = 24;

    foreach ( model in getentarray( "script_model", "classname" ) )
    {
        if ( !isdefined( model.model ) || model.model != "tag_origin" )
            continue;

        apart = distance( model.origin, lead.origin );

        if ( apart < near )
        {
            near = apart;
            best = model;
        }
    }

    return best;
}

leave_ride()
{
    say( "end of a " + self.cw3_ride );

    if ( self.cw3_ride == "flight" )
        self showviewmodel();

    self.cw3_carrier = undefined;
    self.cw3_ride = undefined;
    self unlink();
}

// self goes to a free spot next to the other one. Moves nobody and returns 0 while the other one is not on firm ground.
move_beside( other )
{
    if ( !is_standing( other ) )
        return 0;

    angles = other getplayerangles();
    facing = ( 0, angles[1], 0 );
    ahead = anglestoforward( facing );
    right = anglestoright( facing );
    offsets = [];
    offsets[0] = right * 48;
    offsets[1] = right * -48;
    offsets[2] = ahead * -56;
    offsets[3] = right * 56 + ahead * -48;
    offsets[4] = right * -56 + ahead * -48;
    offsets[5] = ahead * -96;
    offsets[6] = right * 96;
    offsets[7] = right * -96;
    best = undefined;
    edge = undefined;

    foreach ( offset in offsets )
    {
        spot = other.origin + offset;

        if ( !bullettracepassed( other.origin + ( 0, 0, 48 ), spot + ( 0, 0, 48 ), 0, other ) )
            continue;

        floor = playerphysicstrace( spot + ( 0, 0, 40 ), spot - ( 0, 0, 60 ) );

        if ( abs( floor[2] - other.origin[2] ) > 36 || is_boxed_in( floor ) )
            continue;

        if ( is_at_edge( floor ) )
        {
            if ( !isdefined( edge ) )
                edge = floor;

            continue;
        }

        best = floor;
        break;
    }

    if ( !isdefined( best ) )
        best = edge;

    if ( !isdefined( best ) )
        best = other.origin; // no room: share his spot, see never_wedged

    self set_down( best );
    self setplayerangles( facing );
    self take_light( other );
    return 1;
}

is_standing( player )
{
    if ( player islinked() )
        return 0;

    if ( player isonground() )
        return 1;

    // for player two the game sometimes says no although he stands
    floor = playerphysicstrace( player.origin + ( 0, 0, 8 ), player.origin - ( 0, 0, 24 ) );
    return player.origin[2] - floor[2] < 4;
}

is_boxed_in( spot )
{
    for ( yaw = 0; yaw < 360; yaw += 90 )
    {
        step = spot + anglestoforward( ( 0, yaw, 0 ) ) * 12 + ( 0, 0, 2 );

        if ( distance( playerphysicstrace( spot + ( 0, 0, 2 ), step ), step ) < 0.5 )
            return 0;
    }

    return 1;
}

is_at_edge( spot )
{
    for ( yaw = 0; yaw < 360; yaw += 90 )
    {
        side = spot + anglestoforward( ( 0, yaw, 0 ) ) * 40;
        floor = playerphysicstrace( side + ( 0, 0, 24 ), side - ( 0, 0, 80 ) );

        if ( spot[2] - floor[2] > 60 )
            return 1;
    }

    return 0;
}

// ---- the drone with missiles ------------------------------------------------------------------------

// For the missions in which both have it on a key and one steers at a time: Black Tuesday (the roof) and Down the Rabbit Hole (the yard).
// Only these missions load maps\_remotemissile. A call to it from here would stop every other mission while it loads, so they hand us
// what we need of it.
drone_calls( opens, closes, puts_away )
{
    level.cw3_drone_opens = opens;
    level.cw3_drone_closes = closes;
    level.cw3_drone_puts_away = puts_away;
}

is_steering( player )
{
    return isdefined( player.using_uav ) && player.using_uav;
}

// The mission gives the key back to the one who fired, whatever we have done with it since: when the twelve seconds are over, or later, when its voice
// on the radio has had its say. By then the other one may steer, or he lies on the ground. Right after it comes this signal, with no other use
// than to stop an older voice (maps\_remotemissile, remotemissile_radio_reminder). So both keys are looked at again.
key_given_back()
{
    level endon( "cw3_over" );

    for ( ;; )
    {
        level waittill( "stop_remotemissile_radio_reminder" );

        foreach ( player in level.players )
            player.cw3_drone = undefined;
    }
}

// self: a player. open: he can call the drone.
drone_key( open )
{
    // Shot down in the picture, he had the drone in his hands. The game would give him back what he had, and he would steer again at once.
    if ( isdefined( self.preincap_weapon ) && self.preincap_weapon == "remote_missile_detonator" )
        self.preincap_weapon = self.last_weapon;

    if ( is_steering( self ) )
        return; // meanwhile the mission looks after his key

    if ( is_down( self ) )
        open = 0;

    if ( isdefined( self.cw3_drone ) && self.cw3_drone == open )
        return;

    self.cw3_drone = open;

    if ( open )
        self [[ level.cw3_drone_opens ]]( "remote_missile_detonator" );
    else
        self [[ level.cw3_drone_closes ]]();
}

// self: a player. For half a second after he has left the drone it is still in his hands. When he presses its key again then, it stays there and
// does nothing, also when he presses once more: the mission waits for a change of weapons. So he gets his gun back.
puts_it_away()
{
    level endon( "cw3_over" );
    since = gettime();

    for ( ;; )
    {
        wait 0.05;

        if ( is_steering( self ) || is_down( self ) || self getcurrentweapon() != "remote_missile_detonator" )
            since = gettime();

        if ( gettime() - since < 1000 )
            continue;

        since = gettime();
        self [[ level.cw3_drone_puts_away ]]();
        say( self.unique_id + " still held the drone" );
    }
}

// ---- light and fog -----------------------------------------------------------------------------------

// The game gives each player a light and a fog of his own. Zones do it for whoever walks through them, but scenes do it for player one alone
// (30 places in 6 missions), so player two kept the fog of the place before. What a scene gives player one he gets too. A zone does not
// count: player two comes through it himself, unless both are in it, for one that changes on the way through follows only one of them.
//
// A flash is two lights of a scene in a row. Player one may walk into the zone with the second one before it comes: it would never change
// for him, and player two would keep the glare. So what follows within two seconds is his too, wherever it comes from.
same_light()
{
    level endon( "cw3_over" );
    zones = getentarray( "trigger_multiple_visionset", "classname" );
    level.cw3_light_zones = zones;
    level.cw3_light_then = light_of_all();
    last = "";
    known = "";
    flash = "";
    since = 0;

    for ( ;; )
    {
        now = light_of( level.player );

        if ( now != known )
        {
            known = now;
            level.cw3_light_then = light_of_all();
        }

        if ( now != last && !is_flying( level.player2 ) ) // else when he is back: he looks out of a drone or a plane
        {
            last = now;
            zone = zone_with( zones, now );
            follows = flash != "" && gettime() - since <= 2000 && light_of( level.player2 ) == flash;
            flash = "";

            if ( now != "" && ( !isdefined( zone ) || follows || level.player2 istouching( zone ) ) )
            {
                level.player2 take_light( level.player, level.player.vision_set_transition_ent.time );

                if ( !isdefined( zone ) )
                {
                    flash = now;
                    since = gettime();
                }
            }
        }

        wait 0.05;
    }
}

// The light the mission has given everybody last.
light_of_all()
{
    if ( isdefined( level.lvl_visionset ) )
        return level.lvl_visionset;

    return "";
}

// The name of what the game has given this player alone, "" as long as he has the light of the whole mission.
light_of( player )
{
    if ( isdefined( player.vision_set_transition_ent ) )
        return player.vision_set_transition_ent.vision_set;

    return "";
}

// The zone with this light player one is in.
zone_with( zones, name )
{
    foreach ( zone in zones )
    {
        if ( !isdefined( zone ) || !( level.player istouching( zone ) ) )
            continue;

        if ( isdefined( zone.script_visionset ) && zone.script_visionset == name )
            return zone;

        if ( isdefined( zone.script_visionset_start ) && isdefined( zone.script_visionset_end ) && ( zone.script_visionset_start == name || zone.script_visionset_end == name ) )
            return zone;
    }

    return undefined;
}

// self: a player who gets the same light as the other one, also when he was put beside him and has passed no zone. seconds: how fast, if known.
take_light( other, seconds )
{
    name = light_of( other );

    if ( name == light_of( self ) )
        return;

    // A light for everybody replaces what player one sees, but he keeps the name of the old one. Not in a zone: it gives him its own again.
    if ( other == level.player && isdefined( level.cw3_light_then ) && light_of_all() != level.cw3_light_then && !isdefined( zone_with( level.cw3_light_zones, name ) ) )
        name = "";

    if ( name == "" )
        name = light_of_all();

    if ( name == "" || name == light_of( self ) )
        return;

    if ( !isdefined( seconds ) )
        seconds = 0.5;

    self maps\_utility::vision_set_fog_changes( name, seconds );
    say( self.unique_id + " sees the light of " + name );
}

// ---- falling ----------------------------------------------------------------------------------------

// Every place that puts a player somewhere uses this. setorigin alone leaves him his speed: put back in the middle of a fall he falls
// on from there, as fast as before, and is far down again one step later.
set_down( spot )
{
    self setvelocity( ( 0, 0, 0 ) );
    self setorigin( spot );
}

// Asked every step, keeps a player from falling down somewhere. ground: a spawnstruct() for as long as he is watched. When he is in
// the air and more than depth below the last place where he stood well, he is put back there. Gives back 1 then, and 2 when it was
// the third time within 10 seconds: it does not help him, and whoever asks has to do something that ends it. Otherwise 0.
//
// He stands well when he has been on his feet for a second, not within 40 units of an edge, not carried by anything, and not in the
// middle of player one's scene. In the game a ledge below the edge of a roof once counted as firm ground while he fell past it: he
// was put back to it 398 times in 22 seconds.
keep_from_falling( ground, depth )
{
    now = gettime();
    stands = is_standing( self );

    if ( !stands || is_carried( self.origin, ground.was_at, self getvelocity() ) )
        ground.on_feet_since = now;

    ground.was_at = self.origin;

    if ( stands )
    {
        if ( !isdefined( ground.first_at ) )
            ground.first_at = self.origin; // better than nothing, if he falls before he has stood well

        if ( now - ground.on_feet_since >= 1000 && !is_at_edge( self.origin ) && !( level.player islinked() && distance( self.origin, level.player.origin ) < 60 ) )
            ground.firm_at = self.origin;

        return 0;
    }

    spot = ground.first_at;

    if ( isdefined( ground.firm_at ) )
        spot = ground.firm_at;

    if ( !isdefined( spot ) || self islinked() || spot[2] - self.origin[2] <= depth )
        return 0;

    self set_down( spot );
    ground.was_at = undefined;
    return ground fell_again();
}

// A lift or a car moves him although he does not walk.
is_carried( at, before, speed )
{
    if ( !isdefined( before ) )
        return 1;

    way = at - before - speed * 0.05;

    if ( length( ( way[0], way[1], 0 ) ) > 4 )
        return 1;

    return length( ( speed[0], speed[1], 0 ) ) < 20 && abs( way[2] ) > 1; // on stairs his height changes too, but only while he walks
}

// self: what remembers the falls. 2 when it is the third within 10 seconds, else 1.
fell_again()
{
    now = gettime();
    often = isdefined( self.fall_before ) && now - self.fall_before < 10000;
    self.fall_before = self.last_fall;
    self.last_fall = now;

    if ( often )
        return 2;

    return 1;
}

// For somebody who runs over the same edge again and again: his keys do nothing for a while.
stand_still( seconds )
{
    level endon( "cw3_over" );
    self notify( "cw3_stand_still" );
    self endon( "cw3_stand_still" );
    self freezecontrols( 1 );
    wait seconds;

    if ( !isdefined( self.cw3_held ) && !( self islinked() ) )
        self freezecontrols( 0 );
}

// With the cameras in one spot each would see the inside of the other one's body, and the arrow to the partner would hang in the picture.
// level.cw3_no_bodies = 1: a mission's file says that both are somebody else now, wherever they are.
see_each_other()
{
    level endon( "cw3_over" );
    hidden = 0;

    for ( ;; )
    {
        wait 0.05;
        close = isdefined( level.cw3_no_bodies ) || isdefined( level.player2.cw3_ride ) || distance( level.player geteye(), level.player2 geteye() ) < 30;

        if ( close == hidden )
            continue;

        hidden = close;

        foreach ( player in level.players )
        {
            if ( hidden )
                player hide();
            else
                player show();
        }

        if ( hidden )
            common_scripts\utility::flag_clear( "coop_show_constant_icon" );
        else
            common_scripts\utility::flag_set( "coop_show_constant_icon" );
    }
}

// ---- weapons ------------------------------------------------------------------------------------

// The mission arms only player one. Player two gets the same weapons; after the first ten seconds each keeps his own.
weapons()
{
    level endon( "cw3_over" );
    lead = level.player;
    partner = level.player2;
    same_until = gettime() + 10000;
    armed = 0;
    empty = 0;
    held = "none"; // his last gun
    told = 0;

    for ( ;; )
    {
        partner same_hands();

        if ( gettime() < same_until && lead getweaponslistprimaries().size > 0 && !is_down( lead ) && !is_down( partner ) )
        {
            partner same_weapons( lead );

            if ( !armed )
            {
                armed = 1;
                partner raise_weapon( lead getcurrentweapon() );
                say( "has " + partner getweaponslistprimaries().size + " guns, hands " + partner getviewmodel() );
            }
        }

        // the group decides who the enemies attack first
        group = lead getthreatbiasgroup();

        if ( isdefined( group ) && group != "" && partner getthreatbiasgroup() != group )
            partner setthreatbiasgroup( group );

        lead safe_for_tests();
        partner safe_for_tests();

        wait 0.25;

        // the control of a drone is no gun: raising it would call the drone
        if ( partner getcurrentweapon() != "none" && partner getcurrentweapon() != "remote_missile_detonator" )
        {
            held = partner getcurrentweapon();
            told = 0;
        }

        // His PC chooses the weapon in his hands and can undo a switch from here. A ladder takes it away too: he has to come off it with the
        // same gun again, and there is no way to ask whether he is on one.
        if ( isdefined( partner.cw3_held ) || is_down( partner ) || is_flying( partner ) || partner getcurrentweapon() != "none" || partner getweaponslistprimaries().size == 0 )
            empty = 0;
        else
            empty += 0.25;

        if ( empty >= 1 )
        {
            empty = 0;
            partner raise_weapon( held );

            if ( !told )
                say( "had empty hands" );

            told = 1;
        }
    }
}

same_hands()
{
    hands = level.player getviewmodel();

    if ( isdefined( hands ) && hands != "" && self getviewmodel() != hands )
        self setviewmodel( hands );
}

same_weapons( other )
{
    foreach ( weapon in self getweaponslistall() )
    {
        if ( !is_second_mode( weapon ) && !other hasweapon( weapon ) )
            self takeweapon( weapon );
    }

    class = other getoffhandsecondaryclass();

    if ( isdefined( class ) && class != "none" && self getoffhandsecondaryclass() != class )
        self setoffhandsecondaryclass( class );

    foreach ( weapon in other getweaponslistall() )
    {
        if ( is_second_mode( weapon ) || self hasweapon( weapon ) )
            continue;

        self giveweapon( weapon );
        self givemaxammo( weapon );
        self setweaponammostock( weapon, other getweaponammostock( weapon ) );
    }
}

// "alt_...": the other sight or barrel of a weapon. It comes with the weapon.
is_second_mode( weapon )
{
    return getsubstr( weapon, 0, 4 ) == "alt_";
}

raise_weapon( weapon )
{
    guns = self getweaponslistprimaries();

    if ( guns.size == 0 )
        return;

    if ( weapon == "none" || !self hasweapon( weapon ) )
        weapon = guns[0];

    self switchtoweapon( weapon );
}

// ---- checkpoints --------------------------------------------------------------------------------

// The game's own script decides when a checkpoint is made (maps\_autosave). Four of its places come here (content/patches/270.json).
// It looks at the health of both players in most cases, but not in all, and it knows nothing of player two's own turn (maps\_cw3_turn):
// the checkpoint would keep him tied to a rope. Nothing is switched off here and on again, so nothing can be left switched off, also
// when one turn follows another or somebody dies in one.

// self: a player. In place of the game's look at his health.
may_be_saved()
{
    if ( isdefined( level.cw3 ) && is_bad_moment() )
        return 0;

    return self maps\_autosave::autosavehealthcheck();
}

// Player two's own turn runs, or it was over only now: a checkpoint made at once is looked at one step after it was made.
is_bad_moment()
{
    if ( isdefined( level.cw3.over ) || isdefined( level.cw3_turn ) )
        return 1;

    return isdefined( level.cw3_turn_over ) && gettime() - level.cw3_turn_over <= 100;
}

// The same for a checkpoint the mission wants at once. The game asks one time only and does without it when somebody is hurt: a later
// moment may be a bad one. So it stays, but player two's own turn is no reason of the game's: then it is asked for again, for ten seconds.
may_be_saved_now()
{
    if ( self may_be_saved() )
        return 1;

    if ( isdefined( level.cw3 ) )
    {
        level.cw3.refused = 1;

        if ( is_bad_moment() )
            level thread save_later( 10 );
    }

    return 0;
}

// Some missions save at once and look at nothing. Player two may lie on the ground then.
save_at_once( name, title, picture, commit )
{
    if ( isdefined( level.cw3 ) )
    {
        foreach ( player in level.players )
        {
            if ( !isalive( player ) )
                return;

            if ( !( player may_be_saved() ) )
            {
                level thread save_later( 60 );
                return;
            }
        }
    }

    savegame( name, title, picture, commit );
}

// The last fight of Dust to Dust decides by itself and always says yes, because player one is hurt in the story. So not his health,
// only that nobody is dead or lies on the ground.
the_mission_decides()
{
    if ( isdefined( level.cw3 ) )
    {
        if ( is_bad_moment() )
            return 0;

        foreach ( player in level.players )
        {
            if ( !isalive( player ) || is_down( player ) )
                return 0;
        }
    }

    return [[ level.autosave_check_override ]]();
}

// Makes up for a refused checkpoint as soon as both are well. In the first ten seconds that is done at once, as the mission wanted it:
// some give the players only fifteen from there on. After that only when it is quiet, with every check of the game. It never waits as
// the game's own ones do (autosave_by_name): while one of those waits, the mission gets no other.
save_later( seconds )
{
    level endon( "cw3_over" );

    if ( getdvar( "cw3_checkpoints" ) != "1" )
        return;

    level.cw3.asked_at = gettime();
    until = gettime() + seconds * 1000;

    if ( isdefined( level.cw3.asks_later ) )
    {
        if ( until > level.cw3.asks_later )
            level.cw3.asks_later = until;

        return;
    }

    level.cw3.asks_later = until;
    say( "no checkpoint now, later" );

    while ( gettime() < level.cw3.asks_later )
    {
        wait 0.25;

        if ( common_scripts\utility::flag( "game_saving" ) )
            break; // the next one is on its way

        if ( !both_are_well() || !common_scripts\utility::flag( "can_save" ) || common_scripts\utility::flag( "disable_autosaves" ) )
            continue;

        if ( gettime() - level.cw3.asked_at > 10000 && !maps\_autosave::autosavecheck() )
            continue;

        level.cw3.refused = undefined;
        maps\_utility::autosave_now(); // looks at both again two seconds later

        if ( !isdefined( level.cw3.refused ) )
            break;
    }

    level.cw3.asks_later = undefined;
}

both_are_well()
{
    foreach ( player in level.players )
    {
        if ( !isalive( player ) || !( player may_be_saved() ) )
            return 0;

        if ( !( player islinked() ) && !is_standing( player ) )
            return 0; // he falls
    }

    return 1;
}

// ---- the end ------------------------------------------------------------------------------------

// A player who is down can be revived. One who is dead ends the mission for both: he bled out, went down as the second one,
// or the mission killed him outright.
watch_death()
{
    self waittill( "death" );
    waittillframeend; // now the game has written what killed player one, and a mission that fails in this step has said why
    level thread mission_over( self.unique_id + " died", who_is_dead( self ) );
}

watch_mission()
{
    level thread watch_friendly_fire();
    common_scripts\utility::flag_wait( "missionfailed" );
    level thread mission_over( "the mission failed (" + reason_of_the_game() + ")", why_it_failed() );
}

// Both of the game's scripts that end a mission for a dead friend say this first.
watch_friendly_fire()
{
    level waittill( "friendlyfire_mission_fail" );
    level.cw3.friendly_fire = 1;
}

is_set( flag )
{
    return common_scripts\utility::flag_exist( flag ) && common_scripts\utility::flag( flag );
}

// ---- how far they are ---------------------------------------------------------------------------

// The game can begin a mission at several of its parts. The main() of a mission's own file names those where two can go on the next time,
// in their order, each with the flag that the mission raises when it gets there. The DLL writes the last one down (src/parts.c), and the
// launcher offers it. src/parts.h has the same list.
can_begin_at( start, flag )
{
    part = spawnstruct();
    part.start = start;
    part.flag = flag;

    if ( !isdefined( level.cw3.parts ) )
        level.cw3.parts = [];

    level.cw3.parts[level.cw3.parts.size] = part;
}

follow_parts()
{
    if ( !isdefined( level.cw3.parts ) )
        return;

    level.cw3.part_reached = -1;

    for ( i = 0; i < level.cw3.parts.size; i++ )
        if ( level.cw3.parts[i].start == level.start_point )
            comes_to_part( i );

    for ( i = level.cw3.part_reached + 1; i < level.cw3.parts.size; i++ )
        level thread waits_for_part( i );

    level thread waits_for_the_win();
}

// The game says this as soon as a mission is won. Its end comes later, in Dust to Dust after minutes of credits, and nobody waits for that.
waits_for_the_win()
{
    level waittill( "nextmission" );
    level.cw3.part_reached = level.cw3.parts.size; // whatever is raised from now on is no part
    setdvar( "cw3_part", level.script + " won" );
}

waits_for_part( number )
{
    level endon( "cw3_over" ); // while the screen goes black a flag means nothing any more
    flag = level.cw3.parts[number].flag;

    while ( !is_set( flag ) )
        level waittill( flag );

    comes_to_part( number );
}

// Never back: a flag of an earlier part can come late.
comes_to_part( number )
{
    if ( number <= level.cw3.part_reached )
        return;

    level.cw3.part_reached = number;
    setdvar( "cw3_part", level.script + " " + level.cw3.parts[number].start );
}

// ---- why it failed ------------------------------------------------------------------------------

// The game's own screen after a failed mission is not shown to two, and with it goes the reason. (Two people: "sometimes when the mission
// fails there's no text on the screen".) The mission writes the name of its text into this setting, in the step in which it fails. The
// value is the same on both PCs: scripts are only shown it after a script of this mission has written it (src/scripts.c). So read it in
// the step of the fail and at no other time: later or earlier it may be an old one.
reason_of_the_game()
{
    name = getdvar( "ui_deadquote" );

    if ( getsubstr( name, 0, 1 ) == "@" )
        name = getsubstr( name, 1 );

    return name;
}

why_it_failed()
{
    if ( is_set( "maars_death" ) )
        return "The robot was destroyed."; // Persona Non Grata, see mission_over

    text = words_for( reason_of_the_game() );

    if ( isdefined( text ) )
        return text;

    if ( isdefined( level.cw3.friendly_fire ) )
        return "Friendly fire: one of you shot a friend.";

    // What follows has no words in the game either.
    foreach ( player in level.players )
    {
        if ( !isalive( player ) )
            return who_is_dead( player );
    }

    if ( isdefined( level.occumulator ) )
        return "Player one has to press the use key faster."; // Persona Non Grata, in the river

    if ( is_set( "player_falling_kill_in_progress" ) )
        return "Player one fell."; // Dust to Dust

    if ( is_set( "player_in_elevator" ) && !is_set( "elevator_chopper_killed" ) )
        return "The helicopter beside the lift was not shot down in time."; // Dust to Dust

    return "Mission failed.";
}

// In our own words. "Player one" where the mission looks at nobody else. content/tests/general.js knows all names of the campaign.
words_for( name )
{
    switch ( name )
    {
        case "SCRIPT_MISSIONFAIL_KILLTEAM_AMERICAN":
        case "SCRIPT_MISSIONFAIL_KILLTEAM_BRITISH":
        case "SCRIPT_MISSIONFAIL_KILLTEAM_RUSSIAN":
        case "PRAGUE_FRIENDLY_FIRE_WILL_NOT":
            return "Friendly fire: one of you shot a friend.";
        case "SCRIPT_MISSIONFAIL_CIVILIAN_KILLED":
            return "One of you shot a civilian.";
        case "SCRIPT_MISSIONFAIL_KILLEDHOSTAGE":
            return "One of you shot a hostage.";
        case "SCRIPT_MISSIONFAIL_HOSTAGEEXECUTED":
            return "The enemy shot a hostage. Shoot faster.";
        case "SCRIPT_MISSIONFAIL_HOSTAGEEXECUTED_USEMULTIDOOR":
            return "The enemy shot a hostage. Go in by two doors.";
        case "HIJACK_MISSIONFAIL_PRESIDENT":
        case "RESCUE_2_FRIENDLY_FIRE":
            return "One of you shot the president.";
        case "HIJACK_MISSIONFAIL_ALENA":
            return "One of you shot Alena.";
        case "HIJACK_FAIL_CRASH":
            return "You waited too long, the plane crashed.";
        case "HIJACK_FELL_OUT_OF_PLANE":
            return "Player one fell out of the plane.";
        case "HIJACK_FAIL_TARMAC":
            return "You did not get to the president in time.";
        case "INTRO_UGV_DEATH_QUOTE":
            return "The robot was destroyed.";
        case "INTRO_UGV_YURI_DEATH_QUOTE":
            return "Player one was killed at the desk of the robot.";
        case "INTRO_UGV_KILLTEAM_DEATH_QUOTE":
            return "The robot ran over a friend.";
        case "LONDON_SUBWAY_CART_GOT_AWAY":
            return "The train got away. Get into the truck sooner.";
        case "PAYBACK_FAIL_ABANDONED":
        case "DUBAI_DONT_LEAVE_FAILURE":
            return "You went too far away.";
        case "PAYBACK_STAY_WITH_TEAM":
            return "You went too far away from your team.";
        case "PAYBACK_KEEP_UP":
            return "You fell too far behind your team.";
        case "PAYBACK_FAIL_SECONDLZ":
            return "The sandstorm was faster than you.";
        case "PAYBACK_KRUGER_NEEDED_ALIVE":
            return "Waraabe is dead. He is needed alive.";
        case "PAYBACK_NIKOLAI_KILLED":
            return "Nikolai is dead. You came too late.";
        case "PAYBACK_RUN_TO_JEEP":
            return "Player one did not get into the jeep in time.";
        case "PAYBACK_USE_THE_ROPE":
            return "One of you missed the rope. Look at it when you jump.";
        case "NY_HARBOR_SUB_FAIL":
            return "The mine was not put on the submarine in time.";
        case "NY_HARBOR_SDV_FAIL_QUOTE":
            return "You lost the others under water. Stay close to them.";
        case "NY_HARBOR_FAIL_SUB_DECK_ZODIAC":
            return "You did not get to the boat in time.";
        case "NY_HARBOR_ZODIAC_FAIL_QUOTE":
            return "Your boat was too slow or off the way.";
        case "NY_HARBOR_ZODIAC_FAIL_QUOTE_CHINOOK":
            return "Your boat did not get to the helicopter in time.";
        case "NY_HARBOR_ZODIAC_FAIL_QUOTE_CHINOOK_ENTRY":
            return "Your boat missed the ramp of the helicopter.";
        case "NY_HARBOR_CARRIER_FAIL":
            return "The patrol boat got you. Shoot the mines beside it.";
        case "NY_MANHATTAN_BRAVO_KILLED":
            return "You left the other team alone, and they were killed.";
        case "NY_MANHATTAN_BLACKHAWK_KILLED":
            return "Your helicopter was shot down.";
        case "NY_MANHATTAN_FAIL_BACKTRACK":
            return "You went back and left your team alone.";
        case "BERLIN_SNIPER_TANK_FAIL_QUOTE":
            return "A tank killed the team on the roof. Call the planes sooner.";
        case "BERLIN_BRIDGE_BATTLE_FAIL_QUOTE":
            return "Your tank at the bridge was destroyed. Shoot theirs first.";
        case "BERLIN_ALLY_TANKS_FAIL":
            return "Your tanks were destroyed.";
        case "BERLIN_LAST_STAND_FAIL":
            return "The tank shot player one. Get up to the roof.";
        case "CASTLE_YOUR_ACTIONS_GOT_PRICE":
            return "Price was killed.";
        case "CASTLE_FAILED_TO_DEPLOY":
            return "Player one did not open his parachute in time.";
        case "CASTLE_FAILED_TO_FOLLOW":
            return "Player one lost Price.";
        case "CASTLE_KILLED_TOO_MANY_PRISONERS":
            return "You shot too many prisoners.";
        case "PRAGUE_YOUR_ACTIONS_GOT_RES":
            return "The enemy saw you.";
        case "PRAGUE_YOUR_ACTIONS_GOT_CPT":
            return "Soap was killed.";
        case "PRAGUE_ESCAPE_PROTECT_FAIL":
            return "Soap was killed. Stay close and keep them off him.";
        case "PRAGUE_ESCAPE_HELP_SOAP":
            return "Nobody helped Soap in time.";
        case "PRAGUE_ESCAPE_COVER_BLOWN":
            return "Player one shot too early.";
        case "RESCUE_2_PRESIDENT_GOT_AWAY":
            return "You were too slow. They got away with the president.";
        case "RESCUE_2_PRESIDENT_WAS_KILLED":
            return "The president was killed.";
        case "PARIS_FAIL_VOLK_ESCAPED":
            return "Volk got away. Be faster.";
        case "PARIS_FAIL_GET_TO_VAN":
            return "Volk got away. Be at the van sooner.";
        case "PARIS_FAIL_CAPTURE_VOLK_ALIVE":
            return "Volk is dead. He is needed alive.";
        case "PARIS_FAIL_SHOOT_VOLKS_CAR":
            return "Nobody stopped the car of Volk.";
        case "AC130_FRIENDLY_FIRE":
        case "PARIS_AC130_MISSION_FAIL_FRIENDLY_KILLED":
            return "Friendly fire: the gunship hit your own people.";
        case "PARIS_AC130_MISSION_FAIL_DELTA_KILLED":
            return "One of your men on the ground was killed.";
        case "PARIS_AC130_MISSION_FAIL_HVI_KILLED":
            return "Your prisoner was killed.";
        case "PARIS_AC130_MISSION_FAIL_HUMVEE_SUPPORT":
        case "PARIS_AC130_DEADQUOTE_CHASE_1":
            return "Too many enemies got to your cars.";
        case "PARIS_AC130_DEADQUOTE_CHASE_2":
            return "An enemy got to your cars. At this difficulty none may.";
        case "PARIS_AC130_MISSION_FAIL_BUILDING":
            return "Too many shells hit the houses.";
        case "DUBAI_FAILED_TO_THROW_PILOT":
            return "Player one did not throw the pilot out in time.";
        case "DUBAI_FAILED_TO_STAB_COPILOT":
            return "Player one did not stab the copilot in time.";
        case "DUBAI_MAKAROV_ESCAPED_FINALE":
            return "Makarov got away.";
        case "DUBAI_MAKAROV_KILLED_YOU":
            return "Makarov killed player one.";
    }

    return undefined; // one of the game's quotes about war, or nothing
}

// The game writes only about player one, and some of it only when he dies.
who_is_dead( player )
{
    if ( player != level.player )
        return "Player two is dead.";

    switch ( reason_of_the_game() )
    {
        case "SCRIPT_GRENADE_DEATH":
            return "A grenade killed player one.";
        case "SCRIPT_EXPLODING_VEHICLE_DEATH":
            return "A burning car blew up and killed player one.";
        case "SCRIPT_EXPLODING_DESTRUCTIBLE_DEATH":
            return "Something burning blew up and killed player one.";
        case "SCRIPT_EXPLODING_BARREL_DEATH":
            return "A red barrel blew up and killed player one.";
        case "SCRIPT_RADIATION_DEATH":
            return "The radiation killed player one.";
        case "PAYBACK_FAIL_GAS":
            return "The gas killed player one.";
        case "PAYBACK_FAIL_CHOPPER":
            return "The falling helicopter killed player one.";
        case "NY_HARBOR_MINE_DEATH":
            return "A mine under water killed player one.";
        case "NY_HARBOR_PROP_DEATH":
            return "The propeller of the submarine killed player one.";
        case "NY_MANHATTAN_DEATH_BROAD_HIND":
            return "Player one is dead. Hide from the helicopter in the houses.";
        case "PARIS_AC130_OBIT_CUSTOM_TANK_DEATH":
            return "A tank killed player one. Destroy the tanks first.";
        case "PARIS_DEADQUOTE_GET_IN_VAN":
            return "Player one is dead. Get into the van.";
        case "PRAGUE_DONT_MOVE":
            return "Player one is dead. He moved, and they saw him.";
        case "WARLORD_STEALTH_DEATH":
            return "Player one is dead. The enemy saw you.";
        case "WARLORD_PRONE_DEATH":
            return "Player one is dead. Lie down until they are gone.";
        case "WARLORD_MORTAR_DEATH":
            return "The mortars killed player one. Run, and do not stop.";
    }

    if ( is_set( "player_falling_kill_in_progress" ) )
        return "Player one fell."; // Dust to Dust

    if ( is_set( "flag_final_crash_must_kill_guards" ) && !is_set( "flag_final_crash_guards_dead" ) )
        return "Player one is dead. Shoot the guards in the car first."; // Bag and Drag, the end

    return "Player one is dead.";
}

// Our mod restarts the mission for both when the game is told that it failed (src/saves.c).
mission_over( why, text )
{
    if ( isdefined( level.cw3.over ) )
        return;

    level.cw3.over = 1;
    say( "over: " + why );
    level notify( "cw3_over" );
    common_scripts\utility::flag_set( "special_op_terminated" ); // ends revive

    foreach ( player in level.players )
    {
        if ( isalive( player ) )
        {
            player enableinvulnerability();
            player freezecontrols( 1 );
        }

        black = maps\_hud_util::create_client_overlay( "black", 0, player );
        black fadeovertime( 2 );
        black.alpha = 1;

        // Player one reads about the robot in a line of the mission's own. It is on his screen alone (maps/intro_maars).
        if ( player != level.player || !is_set( "maars_death" ) )
        {
            player words( text );
            player.cw3_line.foreground = 1; // over the black
            player.cw3_line.sort = 1000;
        }
    }

    maps\_utility::missionfailedwrapper();
}
