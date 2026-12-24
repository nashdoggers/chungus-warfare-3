'use strict';
// The stand-in refuses what the game refuses (docs/SCRIPTS.md, "What the game refuses"), and goes on afterwards the way the game does.
const T = require('../standin.js'), { World, Obj, V, list, check, scene, parse } = T;

// runs the lines; gives what they put into level.r and the errors without place and time
function run(lines, prepare) {
  const w = new World(file => (file === 'a' ? parse(`main()\n{\n${lines}\n}\ngive( x )\n{\n return x;\n}\n`) : null)); w.level.f.set('r', -1); w.level.f.set('n', 0); w.level.f.set('half', 0.5); w.level.f.set('one', new Obj('player')); const gone = new Obj('script_model'); gone.gone = 1; w.level.f.set('gone', gone); w.level.f.set('thing', new Obj('script_model')); w.level.f.set('list', list([5, 6]));
  w.engine = { logprint() { }, int: (_, v) => Math.trunc(+v), abs: (_, v) => Math.abs(v), spawnstruct: () => new Obj('struct'), setorigin(s, o) { s.f.set('origin', o); }, randomint: () => 0, distance: () => 5 }; if (prepare) prepare(w);
  w.start('a', 'main', w.level); w.tick(1); return { r: w.level.f.get('r'), n: w.level.f.get('n'), e: w.errors.map(l => l.replace(/^.*?::\w+: /, '')), w };
}
const refused = (what, lines, part, r) => { const x = run(lines); check(`${what}: refused`, x.e.length >= 1 && x.e[0].includes(part) && (r === undefined || x.r === r), `${x.e.join(' | ') || 'no error'}, r ${x.r}`); };
const allowed = (what, lines, r) => { const x = run(lines); check(`${what}: allowed`, !x.e.length && (x.r === r || r instanceof Object && String(x.r && x.r.v) === String(r.v)), `${x.e.join(' | ')}, r ${x.r && x.r.v || x.r}`); };

scene('Numbers', () => {
  allowed('++ on a whole number', 'level.n++;\nlevel.r = level.n;', 1); refused('++ on a number with a fraction', 'level.half++;\nlevel.r = level.half;', '++ on', 0.5); refused('-- on a whole number that came from one with a fraction (1.5 + 0.5)', 'x = 1.5 + 0.5;\nx--;\nlevel.r = x;', '-- on', 2); refused('++ on nothing', 'level.nothing++;', '++ on');
  allowed('% on whole numbers', 'level.r = 7 % 4;', 3); refused('% on a fraction', 'level.r = 7.0 % 4;', '%'); refused('% by zero', 'level.r = 7 % level.n;', '%'); refused('a division by zero', 'level.r = 7 / level.n;', '/'); refused('a division gives a fraction, also 6 / 2', 'x = 6 / 2;\nx++;\nlevel.r = x;', '++ on', 3);
  refused('what abs gives back is no whole number', 'x = abs( 3 );\nx++;', '++ on'); allowed('int makes it one', 'x = int( abs( 3 ) );\nx++;\nlevel.r = x;', 4); allowed('-0.5 is not 0', 'if ( level.half - 1 )\n level.r = 1;', 1); allowed('0.1 + 0.2 == 0.3', 'level.r = 0.1 + 0.2 == 0.3;', 1);
});
scene('Conditions, and what comes after the error', () => {
  refused('undefined: the "if" is gone into', 'if ( level.nothing )\n level.r = 1;\nelse\n level.r = 2;', 'condition', 1); refused('text', 'if ( "yes" )\n level.r = 1;', 'condition', 1); refused('a thing', 'if ( level.thing )\n level.r = 1;', 'condition'); refused('!undefined', 'level.r = 3;\nlevel.r = !level.nothing;', 'condition', undefined);
  refused('undefined && x looks at x', 'if ( level.nothing && level.n )\n level.r = 1;\nelse\n level.r = 2;', 'condition', 2); refused('undefined || x looks at x', 'if ( level.nothing || level.n )\n level.r = 1;\nelse\n level.r = 2;', 'condition', 2); allowed('0 && undefined never looks at it', 'level.r = level.n && level.nothing;', 0);
  refused('undefined == 1', 'level.r = level.nothing == 1;', '==', undefined); refused('text == number', 'level.r = "1" == 1;', '=='); allowed('undefined == undefined', 'level.r = level.nothing == level.nothing2;', 1); refused('undefined < 1', 'level.r = level.nothing < 1;', '<'); refused('list == list', 'level.r = level.list == level.list;', '==');
});
scene('Text, vectors, lists', () => {
  allowed('text + number', 'level.r = "a" + 1;', 'a1'); refused('text + undefined', 'level.r = "a" + level.nothing;', '+'); refused('translated text + text', 'level.r = &"NAME" + "a";', '+'); refused('vector + number', 'level.r = ( 1, 2, 3 ) + 1;', '+'); allowed('vector * number', 'level.r = ( 1, 2, 3 ) * 2;', V(2, 4, 6)); refused('a vector with nothing in it', 'level.r = ( 1, level.nothing, 3 );', 'a vector with');
  allowed('a missing entry', 'level.r = isdefined( level.list[9] );', 0); refused('an entry of nothing', 'level.r = level.nothing[0];', '[ 0 ] of'); refused('an entry with a fraction', 'level.r = level.list[0.5];', '[ ] with'); refused('an entry past the end of a vector', 'x = ( 1, 2, 3 );\nlevel.r = x[3];', '[ 3 ] of'); refused('writing an entry into a number', 'level.n[0] = 1;', 'is written'); allowed('writing an entry into nothing makes a list', 'level.new[2] = 1;\nlevel.r = level.new.size;', 1);
  refused('the size of nothing', 'level.r = level.nothing.size;', '.size of'); refused('a field of nothing', 'level.r = level.nothing.x;', '.x of'); refused('isdefined does not hide it', 'level.r = isdefined( level.nothing.x );', '.x of', 0); refused('foreach over nothing', 'foreach ( x in level.nothing )\n level.r = 1;', 'foreach', -1); refused('switch on a fraction', 'switch ( level.half )\n{\n case 1:\n  break;\n}', 'switch');
});
scene('Waiting and calling', () => {
  refused('wait with nothing does not wait', 'wait level.nothing;\nlevel.r = 7;', 'wait', 7); { const x = run('wait 0 - 1;\nlevel.r = 1;'); check('wait with less than zero: refused', x.e[0] && x.e[0].includes('wait'), x.e.join()); }
  { const x = run('wait 0;\nlevel.r = 1;', w => { w.seen = null; }); check('wait 0 goes on in the same step', x.r === 1 && !x.e.length); const w = new World(() => parse('main()\n{\n wait 0.01;\n level.r = 1;\n}')); w.engine = {}; w.start('a', 'main', w.level); check('wait 0.01 waits one step', !w.level.f.has('r')); w.tick(0.05); check('and no more', w.level.f.get('r') === 1); }
  refused('endon on nothing', 'level.nothing endon( "x" );', 'endon'); refused('waittill on nothing goes on at once', 'level.nothing waittill( "x" );\nlevel.r = 4;', 'waittill', 4); refused('notify without a name', 'level notify( level.nothing );', 'notify'); allowed('notify on a removed thing', 'level.gone notify( "x" );\nlevel.r = 1;', 1);
  refused('too many arguments for our own function', 'level.r = give( 1, 2 );', 'called with 2', 1); refused('a call of nothing', '[[ level.nothing ]]();', 'call of'); refused('a function on nothing', 'level.nothing give( 1 );', 'give on');
});
scene('Commands and fields of the engine', () => {
  refused('a fraction where a whole number belongs', 'level.r = randomint( 2.5 );', 'argument 1', undefined); refused('text where a place belongs', 'level.one setorigin( "here" );', 'argument 1'); refused('nothing where a place belongs', 'level.one setorigin( level.nothing );', 'argument 1'); refused('too few', 'level.r = distance( ( 0, 0, 0 ) );', 'it needs 2'); refused('too many', 'level.r = randomint( 3, 4 );', 'it needs 1', undefined); refused('three where one, two or four are right', 'level.thing linkto( level.one, "tag", ( 0, 0, 0 ) );', 'with 3 arguments'); allowed('distance of two places', 'level.r = distance( ( 0, 0, 0 ), ( 5, 0, 0 ) );', 5);
  refused('a player\'s command on another thing', 'level.thing setorigin( ( 0, 0, 0 ) );', 'setorigin on script_model'); refused('a command on a removed thing', 'level.gone hide();', 'hide on'); refused('health with a fraction', 'level.one.health = 12.5;', '.health'); refused('no angles', 'level.one.angles = undefined;', '.angles'); refused('a field of a removed thing set', 'level.gone.x = 1;', 'set .x'); allowed('a field of a removed thing read', 'level.r = isdefined( level.gone.x );', 0); allowed('its own fields take anything', 'level.one.mine = 12.5;\nlevel.r = level.one.mine;', 12.5);
  refused('the count of a thing is whole', 'level.one.damagemultiplier = 2;\nx = level.one.damagemultiplier;\nx++;', '++ on');
});
T.done();
