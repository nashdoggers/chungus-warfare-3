// Own turn: player two does a scene of player one after him, with his own hands. For ropes, climbs, slides and jumps.
//
// In such a scene the mission ties player one to a pair of arms that plays an animation. Here player two gets a pair of his own
// that plays the same one at the same place. He alone sees these arms; player one sees player two's body come down.
//
// The file of a mission uses it like this (all options: docs/SCRIPTS.md, "Own turn"):
//     turn = maps\_cw3_turn::prepare( place, "player_rig" );
//     turn maps\_cw3_turn::plays( "rappel_1" );
//     level.player2 maps\_cw3_turn::take( turn );
//
// The mission never waits for it. Every wait in here has an end, and whatever goes wrong, player two ends up free beside player one.
// Both PCs run this in the same step: nothing in here may depend on which PC it is.

// ---- what a mission calls ---------------------------------------------------------------------------

// place: what the mission plays the scene at, a thing or a struct with origin and angles.
// arms: the name of the arms in the mission's lists level.scr_model and level.scr_anim.
prepare( place, arms )
{
    turn = spawnstruct();
    turn.place = place;
    turn.arms = arms;
    turn.scenes = [];
    turn.with = [];
    turn.ropes = [];
    turn.start = "wait";
    turn.near = 100;
    turn.patience = 20;
    turn.blend = 0.3;
    turn.apart = 1000;
    return turn;
}

// self: the turn. The next animation: level.scr_anim[arms][scene]. part: how much of it, 0 to 1, when the mission lets player one
// go before its end. Gives back this one step, for options of its own.
plays( scene, part )
{
    step = spawnstruct();
    step.scene = scene;
    step.part = 1;

    if ( isdefined( part ) )
        step.part = part;

    self.scenes[self.scenes.size] = step;
    return step;
}

// self: the turn, or one step of it. How far he can look around, in degrees, as in playerlinktodelta. Without it his view is fixed.
looks( right, left, up, down )
{
    self.look = [];
    self.look[0] = right;
    self.look[1] = left;
    self.look[2] = up;
    self.look[3] = down;
}

// self: the turn. Player one sees a soldier with player two's body do level.scr_anim[who][scene], instead of player two himself
// moved along. place: only if it is not the place of the arms.
seen_as( who, scene, place )
{
    self.body_name = who;
    self.body_scene = scene;
    self.body_place = place;
}

// self: player two. Comes back when it is over: 1 when he did it himself, 0 when he was put beside player one.
take( turn )
{
    turn thread run( self ); // a thread of its own: it has to clean up also when the caller ends

    if ( !isdefined( turn.result ) )
        turn waittill( "done" );

    return turn.result;
}

// ---- the course -------------------------------------------------------------------------------------
//
// self is the turn in everything below.

run( two )
{
    self.two = two;
    self.things = [];
    self.hidden = [];

    if ( !self is_possible() )
    {
        self over( 0 ); // then _cw3 shows him the scene through player one's eyes, as without all this
        return;
    }

    if ( isdefined( level.cw3_turn ) ) // the one before is not over yet
    {
        self.cut_one_off = 1;
        level.cw3_turn.cut = 1;
        level.cw3_turn waittill( "done" );
    }

    level.cw3_turn = self;
    self player_one_begins( two );
    did_it = 0;

    if ( !self must_stop( two ) )
    {
        self take_over( two );

        if ( self wait_for_his_turn( two ) )
            did_it = self goes( two );
    }

    did_it = self finish( two, did_it );
    level.cw3_turn = undefined; // no checkpoint is made before this, see may_be_saved in _cw3
    level.cw3_turn_over = gettime();
    self over( did_it );
}

over( result )
{
    self.result = result;
    self notify( "done" );
}

say( text )
{
    maps\_cw3::say( text );
}

is_possible()
{
    if ( !isdefined( self.place ) || !isdefined( level.scr_model ) || !isdefined( level.scr_model[self.arms] ) || self.scenes.size == 0 )
    {
        say( "no own turn: the place or the arms are missing" );
        return 0;
    }

    self.seconds = 0;
    self.repeats = 0;

    foreach ( step in self.scenes )
    {
        move = animation( self.arms, step.scene );

        if ( !isdefined( move ) )
        {
            say( "no own turn: " + self.arms + " has no scene " + step.scene );
            return 0;
        }

        self.seconds += getanimlength( move ) * step.part;

        if ( isdefined( step.repeats_until ) )
            self.repeats += 15;
    }

    return 1;
}

animation( name, scene )
{
    if ( !isdefined( level.scr_anim[name] ) || !isdefined( level.scr_anim[name][scene] ) )
        return undefined;

    move = level.scr_anim[name][scene];

    if ( isarray( move ) ) // one that is made to be repeated
        return move[0];

    return move;
}

// Why it has to end at once, as a text, or undefined.
must_stop( two )
{
    if ( !isdefined( two ) || !isalive( two ) || !isdefined( level.player ) || isdefined( level.cw3.over ) )
        self.why = "the mission is over";
    else if ( isdefined( self.cut ) )
        self.why = "the next turn begins";
    else if ( isdefined( self.stop ) )
        self.why = "the mission says so";
    else if ( isdefined( self.until ) && common_scripts\utility::flag_exist( self.until ) && common_scripts\utility::flag( self.until ) )
        self.why = "the mission goes on";

    return isdefined( self.why );
}

// The mission ties player one up to two seconds after it has begun the scene. Not tied within five: he has done it already.
player_one_begins( two )
{
    if ( self.start == "now" )
        return;

    begun = gettime();

    while ( gettime() - begun < 5000 && !( level.player islinked() ) && !self must_stop( two ) )
        wait 0.05;
}

// From here on _cw3 leaves player two alone: he does not share player one's scene.
take_over( two )
{
    displaced = isdefined( two.cw3_ride ) || isdefined( two.cw3_held ) || isdefined( self.cut_one_off ); // on player one's seat, or not placed yet
    two.cw3_own_way = 1;
    two.cw3_turn = 1;

    if ( isdefined( two.cw3_ride ) )
        two maps\_cw3::leave_ride();

    if ( maps\_utility::is_player_down( two ) ) // nobody could help him while player one is away
    {
        two maps\_laststand::player_laststand_revive_self();
        say( "player two gets up for his own turn" );
        wait 0.25; // the game gives him his weapons back
    }

    two enableinvulnerability();
    self make_arms();
    self make_things( self.with, 0 );
    self make_things( self.ropes, 1 );
    wait 0.05;
    self find_start();

    if ( displaced && !self must_stop( two ) )
        self put_at_the_start( two );
}

// He has no place of his own yet. Where the animation begins there may be no floor (a jump to a rope): then he hangs there already.
put_at_the_start( two )
{
    two unlink();
    spot = self spot_to_wait();
    floor = playerphysicstrace( spot + ( 0, 0, 20 ), spot - ( 0, 0, 100 ) );

    if ( spot[2] - floor[2] > 95 )
    {
        two maps\_cw3::hold();
        two playerlinktoabsolute( self.hands, "tag_player" );
        two freezecontrols( 0 ); // his keys have to arrive
        return;
    }

    two maps\_cw3::set_down( floor );
    two setplayerangles( ( 0, self.start_angles[1], 0 ) );
    two maps\_cw3::release();
    two enableinvulnerability();
}

spot_to_wait()
{
    if ( isdefined( self.spot ) )
        return self.spot;

    return self.start_at;
}

// ---- the arms and what goes with them ---------------------------------------------------------------

make_arms()
{
    self.hands = maps\_utility::spawn_anim_model( self.arms, self.place.origin );
    self.hands.animname = "cw3_turn"; // the mission looks for player one's arms by their name and must not find these
    self.hands hide();
    self.hands dontcastshadows();
    self first_picture( self.hands, animation( self.arms, self.scenes[0].scene ) );
    self thread listen( self.hands );
}

// In the pose and at the place where the animation begins.
first_picture( model, move )
{
    if ( isdefined( self.moves ) )
    {
        if ( isdefined( self.tag ) )
            model linkto( self.place, self.tag, ( 0, 0, 0 ), ( 0, 0, 0 ) );
        else
            model linkto( self.place );
    }
    else
    {
        at = self origin_of_place( self.place );
        facing = self angles_of_place( self.place );
        model.origin = getstartorigin( at, facing, move );
        model.angles = getstartangles( at, facing, move );
    }

    model setanimknob( move, 1, 0, 0 );
}

origin_of_place( place )
{
    if ( isdefined( self.tag ) )
        return place gettagorigin( self.tag );

    return place.origin;
}

angles_of_place( place )
{
    if ( isdefined( self.tag ) )
        return place gettagangles( self.tag );

    if ( isdefined( place.angles ) )
        return place.angles;

    return ( 0, 0, 0 );
}

find_start()
{
    self.start_at = self.hands gettagorigin( "tag_player" );
    self.start_angles = self.hands gettagangles( "tag_player" );
}

// list: names from level.scr_model, new models are made for them. Or things of the mission: they are used and left in their last
// pose. shared: player one sees them too.
make_things( list, shared )
{
    foreach ( item in list )
    {
        if ( !isdefined( item ) || !isstring( item ) && !isdefined( item.animname ) )
            continue;

        thing = spawnstruct();
        thing.shared = shared;

        if ( isstring( item ) )
        {
            if ( !isdefined( level.scr_model[item] ) )
            {
                say( "no model " + item + " in this mission" );
                continue;
            }

            thing.name = item;
            thing.ours = 1;
            thing.model = maps\_utility::spawn_anim_model( item, self.place.origin );
            thing.model.animname = "cw3_turn";
            thing.model hide();
            thing.model dontcastshadows();
        }
        else
        {
            thing.name = item.animname;
            thing.model = item;
        }

        self.things[self.things.size] = thing;
    }
}

play( model, move, name )
{
    if ( isdefined( self.moves ) )
        model animscripted( name, model.origin, model.angles, move );
    else
        model animscripted( name, self origin_of_place( self.place ), self angles_of_place( self.place ), move );
}

things_play( scene )
{
    foreach ( thing in self.things )
    {
        if ( !isdefined( thing.model ) )
            continue;

        move = animation( thing.name, scene );

        if ( !isdefined( move ) )
            continue;

        if ( isdefined( thing.ours ) && isdefined( self.moves ) && !isdefined( thing.seen ) )
            self first_picture( thing.model, move );

        self play( thing.model, move, "cw3_thing" );

        if ( isdefined( thing.seen ) || !isdefined( thing.ours ) )
            continue;

        thing.seen = 1;

        if ( thing.shared )
            thing.model show();
        else
            thing.model showonclient( self.two );
    }
}

// The sounds stand in the animation. What the mission itself hangs on moments of player one's animation is not done a second time.
listen( hands )
{
    self endon( "done" );
    hands endon( "death" );

    for ( ;; )
    {
        hands waittill( "cw3_turn", note );

        if ( !isdefined( note ) )
            continue;

        if ( getsubstr( note, 0, 3 ) == "ps_" )
        {
            if ( soundexists( getsubstr( note, 3 ) ) )
                hands playsound( getsubstr( note, 3 ) );
        }
        else if ( getsubstr( note, 0, 6 ) == "input_" )
        {
            self.stopped_until = gettime() + 3000; // only looked at in a step with keys
        }
    }
}

#using_animtree( "generic_human" );

// The soldier that player one sees. He needs as long as the arms.
make_body( two )
{
    if ( !isdefined( self.body_name ) || !isdefined( two.cw3_body ) )
        return;

    move = animation( self.body_name, self.body_scene );

    if ( !isdefined( move ) )
    {
        say( self.body_name + " has no scene " + self.body_scene + ", player one sees player two himself" );
        return;
    }

    place = self.place;

    if ( isdefined( self.body_place ) )
        place = self.body_place;

    body = spawn( "script_model", place.origin );
    body.animname = "cw3_turn";
    body setmodel( two.cw3_body );

    if ( isdefined( two.cw3_head ) )
        body attach( two.cw3_head, "", 1 );

    body useanimtree( #animtree );
    body hide();

    if ( isdefined( self.moves ) )
    {
        self first_picture( body, move );
        self play( body, move, "cw3_body" );
    }
    else if ( isdefined( self.body_place ) )
        body animscripted( "cw3_body", place.origin, self angles_of_other( place ), move );
    else
        self play( body, move, "cw3_body" );

    speed = getanimlength( move ) / self.seconds;

    if ( speed < 0.5 )
        speed = 0.5;

    if ( speed > 2 )
        speed = 2;

    body setflaggedanim( "cw3_body", move, 1, 0, speed );
    body showonclient( level.player );
    self.body = body;
}

angles_of_other( place )
{
    if ( isdefined( place.angles ) )
        return place.angles;

    return ( 0, 0, 0 );
}

// ---- before his turn --------------------------------------------------------------------------------

// Player two walks around freely with his gun, safe and kept from falling after player one. Gives back 1 when he may go and 0
// when it makes no sense any more.
wait_for_his_turn( two )
{
    lead = level.player;
    begun = gettime();
    let_go = begun;
    ground = spawnstruct();
    after = 0;

    if ( self.start == "wait" )
        after = 3;

    if ( isdefined( self.after ) )
        after = self.after;

    for ( ;; )
    {
        if ( self must_stop( two ) )
            return 0;

        two enableinvulnerability();
        self hide_his_hands( two );
        now = gettime();

        if ( lead islinked() )
            let_go = now + 200;

        done = now >= let_go;

        if ( now - begun >= int( after * 1000 ) )
        {
            if ( self.start == "now" || self.start == "wait" )
                return 1;

            if ( self.start == "done" && done )
                return 1;

            if ( self.start == "key" )
            {
                if ( isdefined( self.falls_again ) )
                    return 1;

                near = distance( two.origin, self spot_to_wait() ) <= self.near;
                two show_words( self, self words_for( near ) );

                if ( near && two usebuttonpressed() )
                    return 1;
            }
        }

        if ( done && maps\_cw3::is_down( lead ) )
        {
            self.why = "player one needs help";
            return 0;
        }

        if ( done && self.start == "key" )
        {
            if ( distance( two.origin, lead.origin ) < 150 && distance( lead.origin, self.start_at ) > 300 )
            {
                self.why = "he is there already";
                return 0;
            }

            if ( now - let_go > int( self.patience * 1000 ) )
            {
                self.why = "he did not come";
                return 0;
            }
        }

        if ( now - begun > 120000 )
        {
            self.why = "it took too long";
            return 0;
        }

        // below may be a zone that kills whoever falls in and fails the mission
        if ( !isdefined( self.falls_again ) )
        {
            fell = two maps\_cw3::keep_from_falling( ground, 90 );

            if ( fell )
                say( "fell, back where he stood before" );

            if ( fell == 2 ) // held where his turn begins, it comes without a key
            {
                self.falls_again = 1;
                self no_words();
                self put_at_the_start( two );
                two maps\_cw3::hold();
                say( "falls again and again, held at the start of his turn" );
            }
        }

        wait 0.05;
    }
}

// The key counts only near the place where his turn begins. Farther away he is told to go there. near below 0: there is no key.
words_for( near )
{
    if ( near || self.near < 0 )
        return self words_of_the_key();

    if ( isdefined( self.words_far ) )
        return self.words_far;

    return "Go to where player one was to follow him";
}

words_of_the_key()
{
    if ( isdefined( self.words ) )
        return self.words;

    return "Press [{+activate}] to follow player one";
}

// self: player two. A line on his screen alone.
show_words( turn, words )
{
    if ( isdefined( turn.line ) )
    {
        if ( turn.line_says != words )
            turn.line settext( words );

        turn.line_says = words;
        return;
    }

    line = newclienthudelem( self );
    line.alignx = "center";
    line.aligny = "middle";
    line.horzalign = "center";
    line.vertalign = "middle";
    line.y = 90;
    line.fontscale = 1.6;
    line.sort = 5;
    line settext( words );
    turn.line = line;
    turn.line_says = words;
}

no_words()
{
    if ( isdefined( self.line ) )
        self.line destroy();

    self.line = undefined;
}

// Player one's floating hands and legs are for his own eyes. Player two sees player one's body move along instead. The mission shows
// them again at some moment of the scene, so this is repeated.
hide_his_hands( two )
{
    if ( !( level.player islinked() ) )
        return;

    if ( !isdefined( self.look_again ) || gettime() >= self.look_again )
    {
        self.look_again = gettime() + 250;
        self find_his_hands();
    }

    foreach ( model in self.hidden )
    {
        if ( isdefined( model ) )
            model hideonclient( two );
    }
}

find_his_hands()
{
    foreach ( model in getentarray( "script_model", "classname" ) )
    {
        if ( !isdefined( model.animname ) || model.animname == "cw3_turn" || !isdefined( model.model ) || isdefined( model.cw3_hidden ) )
            continue;

        if ( is_model_of( model, self.arms ) )
        {
            if ( distance( model gettagorigin( "tag_player" ), level.player.origin ) > 48 )
                continue; // another pair, for another scene

            model.cw3_hidden = "arms";
        }
        else if ( self is_one_of_his_things( model ) )
        {
            model.cw3_hidden = "thing";
        }
        else
        {
            continue;
        }

        self.hidden[self.hidden.size] = model;
    }
}

is_model_of( model, name )
{
    return isdefined( level.scr_model[name] ) && !isarray( level.scr_model[name] ) && level.scr_model[name] == model.model;
}

is_one_of_his_things( model )
{
    foreach ( item in self.with )
    {
        if ( isstring( item ) && is_model_of( model, item ) )
            return 1;
    }

    return 0;
}

// ---- his turn ---------------------------------------------------------------------------------------

// Gives back 1 when he came to the end of the last animation.
goes( two )
{
    self no_words();
    self.gun = two getcurrentweapon();
    self.went = 1;
    two maps\_cw3::hold();
    limit = self.seconds * 2.5 + self.repeats + 8;

    if ( isdefined( self.limit ) )
        limit = self.limit;

    self.ends_by = gettime() + int( limit * 1000 );
    throwing = gettime() + 1200;

    while ( two isthrowinggrenade() && gettime() < throwing && !self must_stop( two ) )
        wait 0.05;

    standing = two getstance() == "stand";
    two setstance( "stand" );
    two allowcrouch( 0 );
    two allowprone( 0 );

    if ( !standing && !self pause( two, 0.4 ) )
        return 0;

    self find_start(); // the place may have moved

    if ( distance( two.origin, self.start_at ) > 150 )
    {
        two maps\_cw3::set_down( self.start_at );
        two setplayerangles( ( 0, self.start_angles[1], 0 ) );
    }

    two playerlinktoblend( self.hands, "tag_player", self.blend, self.blend * 0.25, self.blend * 0.25 );
    self.tied = 1;
    say( "his own turn begins" );

    if ( !self pause( two, self.blend ) )
        return 0;

    two hideviewmodel();
    self.hands showonclient( two );
    self make_body( two );
    self notify( "started" );
    before = undefined;

    foreach ( step in self.scenes )
    {
        look = self.look;

        if ( isdefined( step.look ) )
            look = step.look;

        self change_view( two, before, look, isdefined( step.keys ) );
        before = look;
        self things_play( step.scene );

        if ( isdefined( step.keys ) )
            good = self with_keys( two, step );
        else
            good = self by_itself( two, step );

        if ( !good )
            return 0;
    }

    return 1;
}

change_view( two, before, look, keys )
{
    if ( isdefined( look ) )
        two playerlinktodelta( self.hands, "tag_player", 1, look[0], look[1], look[2], look[3] );
    else if ( isdefined( before ) )
        two playerlinktoabsolute( self.hands, "tag_player" );

    two freezecontrols( !isdefined( look ) && !keys );
}

by_itself( two, step )
{
    move = animation( self.arms, step.scene );
    length = getanimlength( move );
    begun = gettime();

    for ( ;; )
    {
        self play( self.hands, move, "cw3_turn" );

        if ( !self pause( two, length * step.part ) )
            return 0;

        // over and over until the mission is ready, but not for ever
        if ( !isdefined( step.repeats_until ) || !common_scripts\utility::flag_exist( step.repeats_until ) || common_scripts\utility::flag( step.repeats_until ) )
            return 1;

        if ( gettime() - begun > 15000 || length < 0.05 )
            return 1;
    }
}

// As the climb between the walls of Stronghold: forward makes it faster, back slower, and at the marks "input_..." it waits for
// forward, here at most three seconds. The arms stay where the animation before has left them.
with_keys( two, step )
{
    move = animation( self.arms, step.scene );
    self.stopped_until = 0;
    self.hands stopanimscripted();
    self.hands setflaggedanim( "cw3_turn", move, 1, 0, 0 );
    self.hands setanimtime( move, 0 );
    last = step.part;

    if ( last > 0.995 )
        last = 0.995;

    while ( self.hands getanimtime( move ) < last )
    {
        push = two getnormalizedmovement();
        speed = 1 + push[0] * 0.5;

        if ( self.stopped_until > gettime() )
        {
            if ( push[0] > 0.25 )
                self.stopped_until = 0;
            else
                speed = 0;
        }

        self.hands setflaggedanim( "cw3_turn", move, 1, 0, speed );

        if ( !self pause( two, 0.05 ) )
            return 0;
    }

    return 1;
}

// Time goes by. Gives back 0 when the turn has to end.
pause( two, seconds )
{
    until = gettime() + int( seconds * 1000 );

    for ( ;; )
    {
        if ( self must_stop( two ) )
            return 0;

        if ( gettime() > self.ends_by )
            self.why = "it took too long";
        else if ( !isdefined( self.hands ) || isdefined( self.tied ) && !( two islinked() ) )
            self.why = "something took him off";
        else if ( !( level.player islinked() ) && maps\_cw3::is_down( level.player ) )
            self.why = "player one needs help";

        if ( isdefined( self.why ) )
            return 0;

        two enableinvulnerability();
        self hide_his_hands( two );

        if ( isdefined( self.body ) )
            two hideonclient( level.player );

        if ( gettime() >= until )
            return 1;

        wait 0.05;
    }
}

// ---- afterwards -------------------------------------------------------------------------------------

// Gives back 1 when he did it and stands where it ends.
finish( two, did_it )
{
    self no_words();

    if ( isdefined( level.cw3.over ) )
    {
        wait 2.5; // the screens are black by then; until that he stays where he hangs
        self take_away();
        return 0;
    }

    if ( !isdefined( two ) || !isalive( two ) || !isdefined( level.player ) || !isdefined( two.cw3_turn ) )
    {
        self take_away();
        return 0;
    }

    if ( isdefined( self.cut ) )
    {
        self let_go( two );
        return did_it;
    }

    if ( did_it )
    {
        spot = self where_it_ends( two );

        if ( isdefined( spot ) )
        {
            two unlink();
            two maps\_cw3::set_down( spot );

            if ( distance( spot, level.player.origin ) < 40 ) // player one still stands there
                two maps\_cw3::move_beside( level.player );

            two setplayerangles( self view_at_the_end( two ) );
            self let_go( two );
            say( "did it himself, " + int( distance( two.origin, level.player.origin ) ) + " units from player one" );
            return 1;
        }

        self.why = "no firm ground, or player one is far away";
    }

    say( "own turn cut short: " + self.why );

    if ( self.why == "he is there already" )
        self let_go( two );
    else
        self beside( two );

    return 0;
}

where_it_ends( two )
{
    at = two.origin;

    if ( isdefined( self.ends_at ) )
        at = self.ends_at;

    floor = playerphysicstrace( at + ( 0, 0, 20 ), at - ( 0, 0, 100 ) );

    if ( at[2] - floor[2] > 95 || maps\_cw3::is_boxed_in( floor ) || distance( floor, level.player.origin ) > self.apart )
        return undefined;

    return floor;
}

view_at_the_end( two )
{
    if ( isdefined( self.ends_facing ) )
        return ( 0, self.ends_facing, 0 );

    view = two getplayerangles();
    return ( 0, view[1], 0 );
}

// Beside player one, as soon as he stands somewhere. Until then player two stays tied to his arms and safe.
beside( two )
{
    lead = level.player;

    if ( !isdefined( self.went ) )
        two maps\_cw3::hold();

    for ( tries = 0; tries < 100 && !( lead islinked() ) && !( maps\_cw3::is_standing( lead ) ); tries++ )
    {
        wait 0.05;

        if ( !isdefined( two ) || !isalive( two ) || isdefined( level.cw3.over ) )
        {
            self take_away();
            return;
        }
    }

    two unlink();

    if ( !( lead islinked() ) )
    {
        if ( !( two maps\_cw3::move_beside( lead ) ) )
            two maps\_cw3::set_down( lead.origin );

        self let_go( two );
        return;
    }

    // Player one is in his next scene. _cw3 takes player two there too, and puts him beside player one after it.
    two.cw3_turn = 0;
    two maps\_cw3::set_down( lead.origin );
    wait 0.1;
    self let_go( two );

    if ( lead islinked() && !isdefined( level.cw3_flights ) && !isdefined( two.cw3_ride ) && !( maps\_cw3::is_down( lead ) ) )
        two maps\_cw3::join_ride( lead );
}

// Everything as before the turn.
let_go( two )
{
    two unlink();
    self take_away();
    two.cw3_own_way = undefined;
    two.cw3_turn = undefined;

    if ( distance( two geteye(), level.player geteye() ) >= 30 ) // else _cw3 has hidden the two from each other, and shows them
        two showonclient( level.player );

    if ( isdefined( self.went ) )
    {
        two showviewmodel();
        two allowcrouch( 1 );
        two allowprone( 1 );
    }

    two.cw3_held = 1;
    two maps\_cw3::release();

    if ( isdefined( self.gun ) )
        two maps\_cw3::raise_weapon( self.gun );
}

take_away()
{
    self no_words();

    foreach ( thing in self.things )
    {
        if ( isdefined( thing.ours ) && isdefined( thing.model ) )
            thing.model delete();
    }

    if ( isdefined( self.body ) )
        self.body delete();

    if ( isdefined( self.hands ) )
        self.hands delete();

    foreach ( model in self.hidden )
    {
        if ( !isdefined( model ) )
            continue;

        if ( model.cw3_hidden == "arms" )
            model.cw3_unseen = 1; // The mission may have hidden them, and nobody can ask. _cw3 shows them when he looks through them

        model.cw3_hidden = undefined;
    }

    self.things = [];
    self.hidden = [];
    self.body = undefined;
    self.hands = undefined;
}
