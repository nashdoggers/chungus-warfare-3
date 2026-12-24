'use strict';
// Payback, Bag and Drag (paris_a) and Iron Lady (paris_b).
const T = require('../standin.js'), { parse, game, Obj, Arr, V, list, d, trees, playedGame, check, scene, clean, beside } = T;

const setSource = (n, f) => trees.set(n, f);
setSource('maps/_air_support_strobe',parse('enable_strobes_for_player()\n{\n self.strobe = 1;\n}\ndisable_strobes_for_player()\n{\n self.strobe = 0;\n}'));

function play(map,o={}){
  let w;const models=[],ents=new Map(),axis=[],hurts=[];
  w=playedGame({mission:x=>{w=x;prep(x);x.start('maps/_cw3_'+map,'main',x.level)},...o});
  function prep(w){
    const E=w.engine;Object.assign(w,{models,ents,axis,hurts});
    w.ent=(n,inside)=>{const t=new Obj('trigger');t.f.set('origin',V(0,0,0));t.in=inside;ents.set(n,t);return t};
    const get=E.getentarray;E.getentarray=(s,v,k)=>k==='classname'&&v==='script_model'?list(models.filter(x=>!x.gone)):k==='targetname'&&ents.has(v)?list([].concat(ents.get(v))):get(s,v,k);
    E.getent=(s,v)=>[].concat(ents.get(v)||[])[0]||w.ents[v];E.getvehiclenode=(s,v)=>[].concat(ents.get(v)||[])[0];
    E.getaiarray=()=>list(axis.filter(a=>!a.gone));
    E.istouching=(s,t)=>+!!(t&&t.in&&t.in(s.f.get('origin')));E.trigger_off=undefined;
    E.dodamage=(s,n)=>{hurts.push([s.n,n,w.time]);if(n>=100)w.hurt(s)};
    E.getvelocity=s=>s.vel||V(0,0,0);E.setvelocity=(s,v)=>{s.vel=v};E.getstance=s=>s.stance||'stand';E.setstance=(s,v)=>{s.stance=v};
    E.setmovespeedscale=(s,v)=>{s.speed=v};E.vectordot=(_,a,b)=>a.v.reduce((r,x,i)=>r+x*b.v[i],0);E.vectornormalize=(_,a)=>{const l=Math.hypot(...a.v)||1;return V(...a.v.map(x=>x/l))};E.length=(_,a)=>Math.hypot(...a.v);
    const ground=E.isonground;E.isonground=s=>s.air?0:ground(s);
    w.level.f.set('start_point',o.start||'default');w.level.f.set('orig_player_sprint_speed',0);
    if(o.ents)o.ents(w);const sf=new Arr();for(const t of ['axis','allies','team3','neutral'])sf.m.set(t,new Arr());w.level.f.set('spawn_funcs',sf);
  }
  if(o.start)w.level.f.set('start_point',o.start);
  if(o.late)o.late(w);w.move2();
  w.flags=(...n)=>{for(const x of n)w.start('common_scripts/utility','flag_init',w.level,[x])};
  w.on=n=>w.start('common_scripts/utility','flag_set',w.level,[n]);w.off=n=>w.start('common_scripts/utility','flag_clear',w.level,[n]);
  w.rig=(name,at)=>{const r=new Obj('model');r.f.set('origin',at);r.f.set('animname',name);models.push(r);return r};
  w.link=(r)=>{w.p1.link=r;w.p1.f.set('origin',r.f.get('origin'))};w.free=()=>{w.p1.link=null;w.p1.f.set('origin',V(...w.p1.f.get('origin').v.slice(0,2),0))};
  w.say=(o,n,...a)=>{w.notify(o,n,a);w.settle()};w.ride=()=>w.p2.f.get('cw3_ride');

  return w;
}
const box=(a,b)=>o=>o.v.every((x,i)=>x>a[i]&&x<b[i]);
const base=(o={})=>{const w=play('payback',{start:'s1_x',...o});
 w.flags('chopper_in_use_by_player','remove_gas_mask','const_wallfall_screen_shake','chopper_final_ride','const_rappel_script_player_rappel','slide_started','player_in_escape_jeep','player_in_jeep','ridge_contain');return w};
const ents=w=>{w.ent('ridge_contain',()=>0);w.ent('gas_kill_trigger_1',box([3517,4287,-100],[4198,4987,576]));w.ent('gas_kill_trigger_2',box([3559,4566,-100],[3621,4654,584]));w.ent('player_rubble_kill',()=>0);w.ent('construction_roof_trigger',box([-835,-1211,-10],[-78,-417,1140]));w.ent('trig_rope_jump',box([-701,-1157,-10],[-536,-1060,1038]))};
const early=o=>base({ents,...o});
const put=(w,p,x,y,z)=>p.f.set('origin',V(x,y,z||0));
scene('payback: start and revive',()=>{const w=early();w.tick(2);check('bodies',w.p1.model==='body_pmc_africa_assault_a+head_pmc_africa_a'&&w.p2.model==='body_pmc_africa_assault_a+head_pmc_africa_c',w.p2.model);check('pistol',w.level.f.get('coop_incap_weapon')==='usp');
 w.engine.enabledeathshield(w.p1,0);w.tick(0.3);w.hurt(w.p1);w.tick(1);check('down, not dead',w.down(w.p1)&&!w.p1.dead);clean(w)});
scene('payback: jeep at the start',()=>{const w=early({start:'default'});const node=new Obj('node');w.ents.set('soap_leans_out_node',node);const cam=new Obj('cam');cam.f.set('origin',V(0,0,4000));w.link(cam);
 const rig=new Obj('rig');rig.f.set('origin',V(0,0,30));w.tick(0.3);w.level.f.set('player_rig',rig);w.tick(2);check('camera from the sky: no gun',w.ride()==='ride'&&!w.p2.armed,w.ride()+' '+w.p2.armed);
 w.link(rig);w.say(w.level,'slam_zoom_done');w.tick(1);check('scene in the jeep',w.ride()==='scene'&&w.p2.link===rig&&!w.p2.armed,w.ride());
 w.say(node,'trigger');w.tick(2.5);check('gun window',w.ride()==='ride'&&!!w.p2.armed&&w.p2.safe===1,w.ride()+w.p2.armed+w.p2.safe);
 w.say(w.level,'player_exiting_jeep');w.tick(1);check('climbs out: scene',w.ride()==='scene'&&!w.p2.armed);check('nobody shoots at him',w.p2.f.get('ignoreme')===1);
 w.free();w.say(w.level,'player_exited_jeep');w.tick(1);check('stands beside him, safe for a moment',!w.ride()&&!!w.p2.armed&&!w.p2.frozen&&w.p2.safe===1&&d(w.org(w.p1),w.org(w.p2))<130);w.tick(3.2);check('then a normal soldier',w.p2.safe===0&&w.p2.f.get('ignoreme')===0);clean(w)});
scene('payback: helicopter gun',()=>{const w=early();w.tick(2);const at=w.org(w.p2),h=new Obj('heli');h.f.set('origin',V(9000,0,900));const home=w.org(w.p1);w.on('chopper_in_use_by_player');w.link(h);w.tick(3);
 check('player two stays where he is',!w.ride()&&d(at,w.org(w.p2))<1);check('settings to give back',w.level.f.get('_id_660b')===65&&w.level.f.get('_id_6604')==='250',[...w.level.f.keys()].filter(k=>/660/.test(k)).join());
 w.off('chopper_in_use_by_player');w.tick(0.2);w.p1.link=null;w.p1.f.set('origin',home);w.tick(1);check('over: nobody was moved, he may join again',d(at,w.org(w.p2))<1&&w.p1.f.get('is_controlling_uav')===undefined);clean(w)});
scene('payback: gas',()=>{const w=early();w.tick(2);put(w,w.p1,3000,4500);w.tick(0.5);put(w,w.p2,3800,4400);w.tick(2);check('not before the masks are off',!w.hurts.length);w.on('remove_gas_mask');w.tick(2.4);
 check('30 a second, only for the one in it',w.hurts.length===2&&w.hurts.every(h=>h[0]===2&&h[1]===30),JSON.stringify(w.hurts));put(w,w.p2,3000,4550);w.hurts.length=0;w.tick(2);check('out of it: nothing',!w.hurts.length);put(w,w.p2,3600,4600);w.tick(0.3);check('the strong gas puts him down, not dead',w.down(w.p2)&&!w.p2.dead&&!w.down(w.p1));clean(w)});
scene('payback: falling wall',()=>{const w=early();w.tick(2);put(w,w.p2,0,100,500);w.floor=()=>500;w.tick(0.2);check('only the one under it dies',!!w.p2.dead&&!w.p1.dead);w.tick(3);check('mission starts again',w.facts.includes('missionfailed'))});
scene('payback: wall has fallen',()=>{const w=early();w.tick(2);w.on('const_wallfall_screen_shake');w.tick(0.2);w.floor=()=>500;put(w,w.p2,0,100,500);w.tick(1);check('safe afterwards',!w.p2.dead);clean(w)});
scene('payback: roof',()=>{let w=early();w.tick(2);put(w,w.p1,-400,-800);w.tick(0.3);put(w,w.p2,900,-800);w.on('chopper_final_ride');w.tick(0.2);check('fetched',d(w.org(w.p1),w.org(w.p2))<130);clean(w);
 w=early();w.tick(2);put(w,w.p1,-400,-800);w.tick(1);put(w,w.p2,-700,-1100);w.on('chopper_final_ride');w.tick(0.2);check('already there: left alone',w.org(w.p2).v[0]===-700,w.org(w.p2).v.join());clean(w)});
scene('payback: rope',()=>{for(const [what,angle,vel,air,stance,want] of [['running jump at it',-92,200,1,'stand',1],['looks away',90,200,1,'stand',0],['too slow',-92,60,1,'stand',0],['stands',-92,200,0,'stand',0],['ducks',-92,200,1,'crouch',0]]){
 const w=early();w.level.f.set('struct_class_names',undefined);const st=w.spot={};w.structs=1;const o=new Obj('struct');o.f.set('origin',V(-593.8,-1231.3,20));
 const a=new Arr(),b=new Arr(),c=new Arr();c.m.set(0,o);b.m.set('const_rappel_obj',c);a.m.set('targetname',b);w.level.f.set('struct_class_names',a);
 w.tick(1);put(w,w.p1,-600,-1100,20);w.floor=()=>20;w.tick(1);w.say(w.level,'const_rappel_player_can_jump');w.tick(0.2);w.p1.angles=V(0,angle,0);w.p1.vel=V(0,-vel,0);w.p1.air=air;w.p1.stance=stance;w.tick(0.2);
 check(what,!!w.flag('const_rappel_script_player_rappel')===!!want&&(want?w.level.f.get('_id_673b')===1:1));if(want)check('sprint setting',w.level.f.get('orig_player_sprint_speed')===1.5);clean(w)}});
scene('payback: player two falls beside the rope, pits',()=>{const w=early();const pit=new Obj('trigger');w.ents.set('strconst_fallkill',[pit]);const o=new Obj('struct');o.f.set('origin',V(-593.8,-1231.3,978));const a=new Arr(),b=new Arr(),c=new Arr();c.m.set(0,o);b.m.set('const_rappel_obj',c);a.m.set('targetname',b);w.level.f.set('struct_class_names',a);
 w.floor=()=>950;put(w,w.p1,-600,-1000,950);w.tick(2);w.say(w.level,'const_rappel_player_can_jump');w.tick(0.2);put(w,w.p2,-600,-1200,900);w.tick(0.2);check('put back on the roof',w.org(w.p2).v[2]===950,w.org(w.p2).v.join());clean(w)});
scene('payback: Nikolai, ridge, last jeep',()=>{const w=early();w.tick(2);w.p1.f.get('gs').f.set('longregentime',777);w.say(w.level,'rescue_picking_up_nikolai');w.tick(0.2);check('as tough as player one',w.p2.f.get('gs').f.get('longregentime')===777);
 put(w,w.p1,1500,-10800);w.tick(0.2);w.on('slide_started');w.tick(1);put(w,w.p2,2000,-10500);w.tick(0.3);check('player two is brought back',d(w.org(w.p1),w.org(w.p2))<130&&!w.flag('ridge_contain'));put(w,w.p1,2000,-10500);w.tick(0.2);check('player one leaves: as in the game',!!w.flag('ridge_contain'));w.off('ridge_contain');put(w,w.p1,1500,-10800);w.on('player_in_escape_jeep');
 const arms=w.rig('player_jeep_arms',V(1500,-10800,50));w.link(arms);w.tick(1);check('scene into the jeep',w.ride()==='scene',w.ride());w.on('player_in_jeep');w.tick(0.5);check('then he can shoot',w.ride()==='ride'&&!!w.p2.armed&&w.p2.safe===1,w.ride());clean(w)});
scene('payback: pits',()=>{const w=early({ents:x=>{ents(x);x.ent('strconst_fallkill',box([-1500,-1400,400],[-300,-500,500]))}});w.tick(2);check('on the building nothing happens',!w.p1.dead&&!w.p2.dead);w.hurt(w.p2);w.tick(0.3);w.floor=()=>450;put(w,w.p2,-900,-900,450);w.tick(0.2);check('who falls in is dead, not down',!!w.p2.dead&&!w.p1.dead);w.tick(3);check('mission starts again',w.facts.includes('missionfailed'))});

for(const [map,b1,b2] of [['paris_a','body_delta_elite_shotgun_a+head_hero_grinch_gasmask_delta','body_hero_sandman_delta+head_hero_sandman_gasmask'],['paris_b','body_delta_elite_assault_bb+head_hero_grinch_delta','body_hero_sandman_delta+head_hero_sandman_noglasses']])
scene(map+': start, revive after the mission switched the shield off',()=>{const w=play(map,{start:'chase'});w.tick(2);
  check('bodies',w.p1.model===b1&&w.p2.model===b2,w.p1.model+' / '+w.p2.model);check('player two stands and is armed',!w.p2.frozen&&w.p2.armed);
  w.engine.enabledeathshield(w.p1,0);w.tick(0.3);check('shield back on',w.p1.shield===1);w.hurt(w.p1);w.tick(0.5);check('player one is down, not dead',w.down(w.p1)&&!w.p1.dead);w.tick(5);check('and stays down',w.down(w.p1)&&!w.p1.dead);clean(w)});
scene('paris_a: helicopter at the start',()=>{const w=play('paris_a',{start:'default'});w.flags('flag_little_bird_landed','flag_bookstore_spray_moment');w.p1.f.set('gasmask_hud_elem',new Obj('hud'));
  const h=new Obj('heli');h.f.set('origin',V(0,0,500));w.link(h);w.tick(2);check('player two rides without a gun',w.ride()==='ride'&&!w.p2.armed&&w.p2.speed===0.7,w.ride()+' '+w.p2.armed);
  w.on('flag_little_bird_landed');w.tick(1);check('still no gun',!w.p2.armed);w.tick(1);check('gun 1.5 s after landing',!!w.p2.armed);w.free();w.tick(1);check('stands beside him',!w.ride()&&d(w.org(w.p1),w.org(w.p2))<130);
  w.on('flag_bookstore_spray_moment');w.tick(0.2);check('normal pace again',w.p2.speed===1);clean(w)});
scene('paris_a: shots of player two, smoke markers, scene hands',()=>{const w=play('paris_a',{start:'default'});w.flags('flag_bookstore_spray_moment','flag_dialogue_ac130_player_has_strobe','flag_courtyard_2_combat_finished');
  let heard=0;const n=w.notify.bind(w);w.notify=(o,a,p)=>{if(a==='damaged_by_player')heard++;n(o,a,p)};w.tick(1);
  const fn=w.level.f.get('spawn_funcs').m.get('axis').m;check('hangs on new enemies',fn.size===1);
  const e=new Obj('ai');w.thread(fn.get(0).m.get('function'),e,[]);w.say(e,'damage',5,w.p1);check('player one: left to the mission',heard===0);w.say(e,'damage',5,w.p2);check('player two wakes them',heard===1);
  w.on('flag_bookstore_spray_moment');w.tick(0.2);check('taken off again',w.level.f.get('spawn_funcs').m.get('axis').m.size===0);
  w.on('flag_dialogue_ac130_player_has_strobe');check('markers',w.p2.f.get('strobe')===1);w.on('flag_courtyard_2_combat_finished');check('markers gone',w.p2.f.get('strobe')===0);
  const r=w.rig('player_rig',V(0,300,40));w.rig('player_rig',V(5000,0,0));w.link(r);w.tick(1);check('joins as a scene',w.ride()==='scene'&&w.p2.link===r,w.ride());w.free();r.gone=1;w.tick(1);check('let go beside him',!w.ride()&&!w.p2.frozen&&w.p2.armed);
  const t=new Obj('truck');t.f.set('origin',V(0,600,40));w.link(t);w.tick(1);check('a ride without hands is a ride',w.ride()==='ride',w.ride());clean(w)});
scene('paris_b: van, climber, last car, ending',()=>{const w=play('paris_b',{start:'chase'});w.flags('flag_van_climb_paired_moment','flag_final_crash_guards_dead','flag_volk_ending_start');w.tick(1);
  const L=new Obj('link');L.f.set('origin',V(0,0,60));const r=w.rig('player_rig',V(0,0,60));const before=w.p2.f.get('gs').f.get('player_attacker_accuracy');w.link(L);w.level.f.set('player_link_ent',L);w.tick(1);
  check('shares the way in',w.ride()==='scene',w.ride());const acc=w.p2.f.get('gs').f.get('player_attacker_accuracy');check('fewer hits on player two',Math.abs(acc-before*0.18)<1e-6,before+' '+acc);
  w.hurt(w.p1);w.tick(1);check('nobody goes down in the van',!w.down(w.p1)&&!w.p1.dead);w.hurt(w.p2);w.tick(1);check('player two neither',!w.down(w.p2)&&!w.p2.dead);
  const c=new Obj('ai');c.f.set('script_noteworthy','van_climb_paired_guy');w.axis.push(c);const car=new Obj('car');let seen=[];const n=w.notify.bind(w);w.notify=(o,a,p)=>{if(a==='damage'&&(o===c||o===car))seen.push([o===c?'c':'car',p[1]===w.p1?1:2]);n(o,a,p)};
  w.on('flag_van_climb_paired_moment');w.tick(2.2);w.say(c,'damage',5,w.p2);check('climber: reported once as player one',seen.join()==='c,2,c,1',seen.join());seen=[];
  w.level.f.set('escape_sedan',car);w.tick(0.2);w.say(car,'damage',5,w.p1);check('car: player one unchanged',seen.join()==='car,1',seen.join());seen=[];w.say(car,'damage',5,w.p2);check('car: player two counts',seen.join()==='car,2,car,1',seen.join());w.say(car,'damage',5,w.p2);
  r.gone=1;w.p1.link=L;w.tick(1);w.on('flag_final_crash_guards_dead');check('no gun at the end',!w.p2.armed);w.on('flag_volk_ending_start');w.tick(0.1);const e=w.rig('player_rig',V(0,0,60));w.tick(1);check('last scene shared',w.ride()==='scene'&&w.p2.link===e,w.ride()+' '+(w.p2.link===e));
  w.free();w.level.f.delete('player_link_ent');e.gone=1;w.tick(1);check('let go, can go down again',!w.ride()&&!w.p1.f.get('saved_by_armor'));clean(w)});
T.done();
