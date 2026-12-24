'use strict';
// Self-test on scripts written here, no game files needed:  node tools/gsc/test.js
const assert = require('assert');
const { parse } = require('./parse.js'), { compile } = require('./compile.js'), { toText, fromText } = require('./asmtext.js');
const { encode, decode } = require('./codec.js'), { toSource, shapes } = require('./source.js'), P = require('./patch.js'), S = require('./script.js');
let n = 0; const test = (name, f) => { f(); n++; console.log('ok  ' + name); };
const through = s => { const b = encode(s); return decode(b.code, b.strings); }; // as the game would see it
const make = src => through(compile(parse(src)));
const fn = (s, name) => shapes(s)[s.functions.findIndex(f => P.show(f.name) === name)];
const calls = (s, name) => P.find(s, name).ins.flatMap(i => i.args).filter(a => a && a.fn).map(a => P.show(a.fn.name));
const errors = (f, re) => assert.throws(f, e => re.test(e.message) || assert.fail(e.message));

const BASE = `
#using_animtree( "generic_human" );
main( var_0 )
{
    level.coop_x = [];
    for ( var_1 = 0; var_1 < 10; var_1++ )
    {
        if ( var_1 == 3 ) continue;
        level.coop_x[var_1] = helper( var_1 * 2, "a" ) + -1.5;
        if ( !isdefined( level.coop_x[var_1] ) || var_1 > 8 && var_0 ) break;
    }
    foreach ( var_3, var_2 in level.coop_x ) level thread watch( var_2, var_3 );
    switch ( var_0 )
    {
        case 1: case 2: helper( 1, "b" ); break;
        case "text": return 5;
        default: wait 0.05;
    }
    self setanim( %run_a );
    return var_0 ? ( 0, 0, 1 ) : undefined;
}
helper( var_0, var_1 )
{
    while ( var_0 > 0 ) var_0--;
    if ( var_1 == "a" ) return helper( 0, "b" );
    self setanim( %run_b );
    return 1;
}
watch( var_0, var_1 )
{
    self endon( "death" );
    level notify( "seen", var_0 );
    self waittill( "damage", var_2, var_3 );
    [[ level.cb ]]( var_2 );
    self thread maps\\_utility::set_ai_bcvoice( "x" );
}
`;
test('source -> bytes -> source -> bytes', () => { const s = make(BASE), r = toSource(s); assert.equal(r.problem, null); assert.deepEqual(r.inexact, []); assert.deepEqual(shapes(make(r.text)), shapes(s)); });
test('text -> bytes round trip', () => { const s = make(BASE), a = encode(s), b = encode(fromText(toText(s))); assert(a.code.equals(b.code) && a.strings.equals(b.strings)); });
test('container keeps name and content', () => { const a = encode(make(BASE)), u = S.unpack(S.pack('maps/x', a.code, a.strings)); assert(u.name === 'maps/x' && u.code.equals(a.code) && u.strings.equals(a.strings)); });
test('replace: only that function changes, callers follow', () => {
  const s = make(BASE), before = shapes(s), names = s.functions.map(f => P.show(f.name));
  P.replaceFunctions(s, 'watch( a, b )\n{\n    helper( a, "z" );\n    fresh();\n}\nfresh()\n{\n    level notify( "coop" );\n}\n');
  const t = through(s); names.forEach((x, i) => { if (x !== 'watch') assert.equal(fn(t, x), before[i]); });
  assert.deepEqual(calls(t, 'watch'), ['helper', 'fresh']); assert.equal(t.functions.length, 4); assert(calls(t, 'main').includes('watch'));
});
test('replace: two new functions that call each other', () => {
  const s = make(BASE); P.replaceFunctions(s, 'helper( a, b )\n{\n    return watch( a, b );\n}\nwatch( a, b )\n{\n    return helper( a, b );\n}\n');
  const t = through(s); assert.deepEqual(calls(t, 'helper'), ['watch']); assert.deepEqual(calls(t, 'watch'), ['helper']);
});
test('replace with --keep: the new one can call the old one, everybody else gets the new one', () => {
  const s = make(BASE), old = fn(s, 'helper');
  P.replaceFunctions(s, 'helper( a, b )\n{\n    level.coop_n++;\n    return coop_old_helper( a, b );\n}\n', { keep: { helper: 'coop_old_helper' } });
  const t = through(s); assert.deepEqual(calls(t, 'helper'), ['coop_old_helper']); assert(calls(t, 'main').every(x => x !== 'coop_old_helper'));
  assert.equal(fn(t, 'coop_old_helper').replace('"coop_old_helper"', 'helper'), old); // its own recursion goes to the new one
});
test('replace: a later function keeps its animation tree', () => {
  const s = make(BASE); P.replaceFunctions(s, 'main( a )\n{\n}\n'); assert.match(fn(through(s), 'helper'), /GetAnimation "generic_human" "run_b"/);
});
test('replace: a new tree does not leak into later functions', () => {
  const s = make(BASE); P.replaceFunctions(s, '#using_animtree( "vehicles" );\nmain( a )\n{\n    self setanim( %car );\n}\n');
  const t = through(s); assert.match(fn(t, 'main'), /"vehicles" "car"/); assert.match(fn(t, 'helper'), /"generic_human" "run_b"/);
});
test('insert at the start', () => {
  const s = make(BASE); assert.equal(P.insert(s, 'watch', 'start', 'level thread maps\\coop::main( "hi", 2 );'), 1);
  assert.match(fn(through(s), 'watch'), /CheckClearParams\n(  .*\n)*?  ScriptFarMethodThreadCall "maps\/coop"::main 2\n  DecTop\n/);
});
test('insert at the end reaches every way out, jumps included', () => {
  const s = make(BASE), k = P.insert(s, 'helper', 'end', 'if ( isdefined( level.coop ) ) maps\\coop::done();'), t = through(s);
  assert.equal(k, 2); assert.equal((fn(t, 'helper').match(/coop"::"?done/g) || []).length, 2);
  const j = make('f( a )\n{\n    if ( a ) { wait 1; return; }\n    wait 2;\n}\n'); P.insert(j, 'f', 'end', 'maps\\coop::done();');
  const text = fn(through(j), 'f'); for (const e of text.split(/\n  End/).slice(0, -1)) assert.match(e, /coop"::"?done"?\n  DecTop$/);
});
test('insert at a label runs for whoever jumps there', () => {
  const s = make(BASE), label = /JumpOnFalse (L\w+)/.exec(fn(s, 'helper'))[1]; P.insert(s, 'helper', label, 'maps\\coop::done();');
  const t = fn(through(s), 'helper'), to = /JumpOnFalse (L\w+)/.exec(t)[1]; assert.match(t, new RegExp(`${to}:\\n(  .*\\n)?  ScriptFarFunctionCall\\w* "maps/coop"::"?done`));
});
test('insert assembly', () => { const s = make(BASE); P.insert(s, 'watch', 'start', 'GetString "x"\nGetLevel\nNotify', { kind: 'asm' }); assert.match(fn(through(s), 'watch'), /CheckClearParams\n  GetString "x"\n  GetLevel\n  Notify\n/); });
test('upper and lower case are the same', () => assert.deepEqual(shapes(make('F( A )\n{\n    Level.Foo = a;\n    IPrintLn( "Hi" );\n}')), shapes(make('f( a )\n{\n    level.foo = A;\n    iprintln( "Hi" );\n}'))));
test('mistakes are reported, not compiled', () => {
  errors(() => make('f()\n{\n    nosuch();\n}'), /line 3: unknown function nosuch/);
  errors(() => make('f()\n{\n    x = 1\n}'), /line 4: expected ";"/);
  errors(() => make('f()\n{\n    x = y;\n}'), /y/);
  errors(() => make('f()\n{\n    isalive = 1;\n    self isdefined();\n}'), /builtin/);
  errors(() => make('f()\n{\n}\nf()\n{\n}'), /line 5: this function is defined twice/);
  errors(() => P.insert(make(BASE), 'watch', 'start', 'x = 1;'), /local variables/);
  errors(() => P.insert(make(BASE), 'watch', 'end', 'return;'), /cannot return/);
  const reads = 'EvalLocalVariableCached0\nDecTop'; errors(() => P.insert(make(BASE), 'watch', 'start', reads, { kind: 'asm' }), /local variables/);
  errors(() => P.insert(make(BASE), 'watch', 'start', reads.replace('0', '1'), { kind: 'asm', reads: ['EvalLocalVariableCached0'] }), /local variables/); // only the one that is allowed
  assert.equal(P.insert(make(BASE), 'watch', 'start', reads, { kind: 'asm', reads: ['EvalLocalVariableCached0'] }), 1);
  errors(() => P.insert(make(BASE), 'watch', 'L3', 'wait 1;'), /no label/);
  errors(() => P.replaceFunctions(make(BASE), 'helper()\n{\n}', { keep: { helper: 'watch' } }), /exists already/);
  errors(() => P.replaceFunctions(make(BASE), 'other()\n{\n}', { keep: { helper: 'h2' } }), /no helper/);
});
console.log(`${n} tests passed`);
