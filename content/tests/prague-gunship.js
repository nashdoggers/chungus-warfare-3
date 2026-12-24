'use strict';
// Eye of the Storm (prague), Iron Lady from the air (paris_ac130) and Blood Brothers (prague_escape).
const T = require('../standin.js'), { game, Obj, Arr, V, list, text, d, playedGame, check, scene, clean, beside } = T;

const MISSION={prague:['prague.ff','sp_prague.ff'],paris_ac130:['patch_paris_ac130.ff','paris_ac130.ff'],prague_escape:['patch_prague_escape.ff','prague_escape.ff']};
const zones=T.zones;
const D=o=>o.f.get('origin');
// a game with one of the three files; prepare() sets what the mission has before our main runs
function mission(name,start,prepare){
  zones.splice(0,9,...MISSION[name]);
  const w=playedGame({script:(name==='prague'?'sp_':'')+name,mission:w=>{
    const E=w.engine;w.models=[];w.zonesBy={};w.pressed={};
    Object.assign(E,{
      playersetgroundreferenceent(s,o){s.ground=o||null;},allowstand(s,v){s.stand=v;},allowcrouch(s,v){s.crouch=v;},allowprone(s,v){s.prone=v;},allowsprint(s,v){s.sprint=v;},allowjump(s,v){s.jump=v;},allowmelee(s,v){s.melee=v;},allowfire(s,v){s.mayfire=v;},setstance(s,v){s.stance=v;},
      shellshock(s,n){s.shock=n;},stopshellshock(s){s.shock=null;},istouching:(s,z)=>+!!(z.box&&z.box(D(s))),
      getcurrentprimaryweapon:s=>s.armed?s.held:'none',attackbuttonpressed:s=>s.fire||0,getnormalizedmovement:s=>V(s.stick||0,0,0),lerpfov(s,f){s.fov=f;},lerpviewangleclamp(s,...a){s.arcs=a.join(' ');},
      hideviewmodel(s){s.gunhidden=1;},showviewmodel(s){s.gunhidden=0;},thermalvisionon(s){s.heat=1;},thermalvisionoff(s){s.heat=0;},setblurforplayer(){},visionsetthermalforplayer(){},visionsetnakedforplayer(s,n){s.vision=n;},
      gettagangles:s=>s.angles||V(0,0,0),playfxontag(){},playloopsound(s){s.loop=1;},stoploopsound(s){s.loop=0;},playrumbleonentity(){},
      bullettrace:(_,a,b)=>{const r=new Arr();r.m.set('position',b);r.m.set('fraction',1);r.m.set('surfacetype','dirt');return r;},
      magicbullet(_,n,a,b,o){const s=new Obj('shell');s.f.set('origin',a);s.f.set('angles',V(0,0,0));w.shells.push({n,o,at:w.time});return s;},
      magicgrenade(){w.shells.push({n:'grenade',at:w.time});},dodamage(s,n){w.damage.push([s,n]);},randomfloatrange:(_,a)=>a,randomintrange:(_,a)=>a,issentient:()=>1,getstance:s=>s.stance||'stand',getvelocity:()=>V(0,0,0),length:(_,v)=>Math.hypot(...v.v),setoffhandprimaryclass(){},vectortoangles:()=>V(0,0,0),
      setshader(s,n){s.shader=n;},setviewmodel(s,m){s.hands=m;},
      getentarray:((old)=>(_,v,k)=>k==='classname'&&v==='script_model'?list(w.models.filter(o=>!o.gone)):k==='targetname'&&w.zonesBy[v]?list(w.zonesBy[v].filter(z=>z.f.get('targetname')===v)):old(_,v,k))(E.getentarray),
      getweaponslistprimaries:s=>list([...s.weapons.keys()].filter(x=>/^(m4|xm25|usp|rsass|desert|p99|rpg|javelin|ak47)/.test(x))),
      playerlinktodelta(s,o){s.link=o;s.f.set('origin',D(o));},linkto(s,o,t,v){s.link=o;s.off=v;},
      weaponclass:(_,x)=>/^(usp|p99|desert)/.test(x)?'pistol':'rifle',
    });
    w.shells=[];w.damage=[];for(const p of [w.p1,w.p2])p.f.set('ignoreme',0);w.level.f.set('start_point',start);
    w.zone=(n,box)=>{const z=new Obj('trigger');z.f.set('targetname',n);z.box=box;(w.zonesBy[n]=w.zonesBy[n]||[]).push(z);return z;};
    w.model=(n,at)=>{const o=new Obj('script_model');o.f.set('model',n);o.f.set('origin',at);w.models.push(o);return o;};
    w.newflag=(...a)=>{for(const n of a)w.start('common_scripts/utility','flag_init',w.level,[n]);};
    w.mark=(n,v=1)=>{w.start('common_scripts/utility',v?'flag_set':'flag_clear',w.level,[n]);};
    prepare&&prepare(w);
    w.thread(w.fn('maps/_cw3_'+name,'main'),w.level,[]);
  }});
  // the stand-in moves what is linked onto its carrier; ours also needs an offset
  w.move=()=>{for(const o of w.spawned)if(o.link)o.f.set('origin',o.off?V(...D(o.link).v.map((x,i)=>x+o.off.v[i])):D(o.link));for(const p of [w.p1,w.p2])if(p.link)p.f.set('origin',D(p.link));};
  return w;
}
function gunship(w){const L=w.level.f;if(!w.frames)screens(w);
  const gun=(weapon,overlay)=>{const s=new Obj('struct');s.f.set('weapon',weapon);s.f.set('overlay',overlay);s.f.set('_id_5c3a',0);s.f.set('_id_5c3b',0);s.f.set('shader_width',256);s.f.set('shader_height',256);return s;};
  L.set('ac130_weapon',list([gun('ac130_105mm_alt2','r105'),gun('ac130_40mm_alt2','r40'),gun('ac130_25mm_alt2','r25')]));
  for(const [k,v] of Object.entries({ac130_default_fov:65,ac130_current_fov:55,ac130_current_right_arc:0,ac130_current_left_arc:0,ac130_thermal_shock:'ac130',ac130_enhanced_shock:'ac130_enhanced',ac130_thermal_blur:0,ac130_enhanced_blur:0,ac130_thermal_vision_set:'ac130_thermal',ac130_enhanced_vision_set:'ac130_enhanced'}))L.set(k,v);
  const plane=new Obj('plane');plane.f.set('origin',V(0,0,9000));L.set('ac130_player_view_controller',plane);L.set('coop_ac130_vehicle',plane);const fx=new Arr();for(const x of ['105','40','25'])fx.m.set(`FX_ac130_coop_muzzleflash_${x}mm`,1);L.set('_effect',fx);
  w.plane=plane;for(let i=0;i<4;i++)w.model('tag_origin',D(plane)).link=plane; // the mission hangs four invisible models on it
}
// Iron Lady as the game moves things: first the players, then the models, then the scripts run. So player one is one step behind his carrier.
function sky(w){const {p1,p2}=w,E=w.engine;w.movers=[];
  w.move=()=>{
    for(const p of [p1,p2]){if(p.link&&p.link.gone)p.link=null;if(p.link)p.f.set('origin',D(p.link));}
    w.movers=w.movers.filter(m=>{const t=Math.min(1,(w.time-m.t0)/m.ms);if(!m.o.gone)m.o.f.set('origin',V(...m.from.map((x,i)=>x+(m.to[i]-x)*(m.slow?t*t:t))));return t<1;});
    for(const o of [...w.spawned,...w.models])if(o.link&&!o.gone)o.f.set('origin',V(...D(o.link).v.map((x,i)=>x+(o.off?o.off.v[i]:0))));
  };
  w.fly=(o,to,seconds,slow)=>w.movers.push({o,from:[...D(o).v],to,t0:w.time,ms:seconds*1000,slow});
  Object.assign(E,{setmodel(s,m){s.model=m;s.f.set('model',m);},movez(s,z,t,slow){const [x,y,h]=D(s).v;w.fly(s,[x,y,h+z],t,!!slow);},playerlinktoabsolute(s,o){s.link=o;s.whole=1;s.f.set('origin',D(o));}});
  for(const o of w.spawned)if(o.model)o.f.set('model',o.model);
  const ents=E.getentarray;E.getentarray=(s,v,k)=>v==='script_model'?list([...w.models,...w.spawned.filter(o=>o.kind==='script_model')].filter(o=>!o.gone)):ents(s,v,k);
  const FLAGS=['FLAG_ac130_player_in_ac130','FLAG_ac130_clear_to_engage','FLAG_ac130_change_weapons_enabled','FLAG_ac130_change_vision_enabled'];
  // the mission's first way up
  w.up=()=>{const c=w.model('tag_origin',D(p1));E.takeallweapons(p1);p1.link=c;E.enableinvulnerability(p1);w.fly(c,[D(p1).v[0],D(p1).v[1],12000],1.8,1);return c;};
  w.seat=()=>{if(!w.plane)gunship(w);for(const n of FLAGS)if(w.flag(n)===undefined)w.newflag(n);p1.link=w.plane;p1.visible=0;E.takeallweapons(p1);E.enableinvulnerability(p1);
    if(!w.sound){w.sound=w.model('tag_origin',D(w.plane));w.level.f.set('ac130_weapon_sound_tag',w.sound);w.sound.link=p1;}w.mark(FLAGS[0]);};
  // down: a new model at player one's place, thrown to the ground within a second
  w.down1=to=>{const c=w.model('tag_origin',D(p1));w.mark(FLAGS[0],0);p1.link=c;E.enableinvulnerability(p1);w.fly(c,to,1);return c;};
  w.land=(c,...g)=>{p1.link=null;E.disableinvulnerability(p1);c.gone=1;for(const x of g)E.giveweapon(p1,x);if(g[0])E.switchtoweapon(p1,g[0]);};
  return w;
}
const guns=p=>[...p.weapons.keys()].join(' ');

scene('Prague: canal, sewer, square',()=>{
  const w=mission('prague','default',w=>{w.newflag('player_out_of_water','player_has_rpg','start_apartments','start_apartment_fight','btr_dead_now','player_take_out_btr','_stealth_spotted');w.hide=w.zone('player_ignore_trigger',o=>o.v[0]>900);});
  w.start('maps/_stealth','main',w.level);
  const {p1,p2}=w,E=w.engine;
  check('Yuri\'s and the partner\'s body',/^body_price\w+\+head_prague_civ_hero_male_a$/.test(p1.model)&&/kamarov_lmg_a\+head_prague_civ_hero_male_c$/.test(p2.model),p1.model+' / '+p2.model);
  check('pistol for lying down',w.level.f.get('coop_incap_weapon')==='usp_silencer');
  E.takeallweapons(p1);for(const x of ['rsass_hybrid_silenced','usp_silencer','fraggrenade'])E.giveweapon(p1,x);E.switchtoweapon(p1,'rsass_hybrid_silenced');
  const mover=new Obj('mover');mover.f.set('origin',V(0,0,0));E.disableweapons(p1);p1.link=mover;w.tick(3);
  check('in the canal: beside player one\'s eyes, no gun, crouched',p2.link===p1&&!p2.armed&&p2.stand===0&&p2.stance==='crouch',`${p2.link===p1} ${p2.armed} ${p2.stand}`);
  p1.link=null;p1.f.set('origin',V(200,0,0));w.tick(1);check('then beside him, still no gun',beside(w)&&!p2.armed&&!p2.frozen);
  const wave=new Obj('wave');w.level.f.set('ground_ref_ent',wave);w.tick(0.2);
  check('swims like player one',p2.ground===wave&&p2.shock==='prague_swim'&&p2.stand===1&&p2.crouch===0&&p2.jump===0&&p2.melee===0);
  const said=w.log.filter(l=>/empty hands/.test(l)).length;w.tick(8);check('nobody hands him a gun in the water',!p2.armed&&w.log.filter(l=>/empty hands/.test(l)).length===said);
  const rig=w.model('viewhands_player_yuri_europe',V(500,0,-60));w.level.f.set('player_rig',rig);E.takeallweapons(p1);p1.link=rig;w.tick(1);
  check('the way out: both through the same eyes',p2.link===rig&&p2.frozen&&p2.safe,p2.link&&p2.link.kind);
  w.mark('player_out_of_water');w.tick(1.3);p1.link=null;rig.gone=1;w.level.f.delete('player_rig');p1.f.set('origin',V(700,0,0));w.tick(1.5);
  for(const x of ['rsass_hybrid_silenced','usp_silencer','fraggrenade'])E.giveweapon(p1,x);E.enableweapons(p1);E.switchtoweapon(p1,'rsass_hybrid_silenced');w.tick(1);
  check('out: armed, free, stands as he likes',p2.armed&&!p2.frozen&&!p2.safe&&/rsass/.test(p2.held)&&p2.ground===null&&!p2.shock&&p2.crouch===1&&p2.prone===1&&p2.jump===1&&p2.sprint===1,`${p2.armed} ${p2.frozen} ${p2.safe} ${p2.held}`);
  p1.f.set('ignoreme',1);p2.f.set('ignoreme',0);w.tick(0.3);check('overlooked with player one',p2.f.get('ignoreme')===1);p1.f.set('ignoreme',0);w.tick(0.3);check('and seen with him',p2.f.get('ignoreme')===0);
  p2.f.set('origin',V(1000,0,0));w.tick(0.3);check('hidden in his own hiding place',p2.f.get('ignoreme')===1);w.mark('_stealth_spotted');w.tick(0.3);check('not when discovered',p2.f.get('ignoreme')===0);w.mark('_stealth_spotted',0);p2.f.set('origin',V(760,0,0));
  let loud=0;const n=w.notify.bind(w);w.notify=(o,name,a)=>{if(name==='nonsilenced_weapon_pickup')loud++;return n(o,name,a);};
  w.mark('start_apartments');w.tick(1);check('a silenced gun does not count',loud===0);E.giveweapon(p2,'ak47');E.switchtoweapon(p2,'ak47');w.tick(1);check('his loud gun opens the way',loud>0);w.mark('start_apartment_fight');
  E.giveweapon(p2,'rpg_player');E.switchtoweapon(p2,'rpg_player');E.setweaponammostock(p2,'rpg_player',0);w.tick(1);check('no rocket before the square',p2.weapons.get('rpg_player')===0);
  w.mark('player_take_out_btr');w.tick(1);check('a new rocket every time',p2.weapons.get('rpg_player')===1&&w.flag('player_has_rpg')===1);w.mark('btr_dead_now');w.tick(0.3);E.setweaponammostock(p2,'rpg_player',0);w.tick(1);check('until the car is gone',p2.weapons.get('rpg_player')===0);
  clean(w);
});
scene('Prague: started at a later point',()=>{const w=mission('prague','plaza',w=>w.newflag('player_out_of_water','_stealth_spotted'));w.start('maps/_stealth','main',w.level);w.tick(3);check('no swimming, gun in hand',w.p2.armed&&w.p2.stand===undefined&&beside(w));clean(w);});

const PARIS=['slamzoom_complete','FLAG_courtyard_slamzoom_out_finished','player_on_board_littlebird','player_on_dshk_turret'];
const paris=(start='start_intro')=>sky(mission('paris_ac130',start,w=>w.newflag(...PARIS)));
const free=p=>!p.link&&!p.frozen&&p.armed&&!p.safe&&!p.gunhidden;

// The screen is drawn by the mission's own hud_init(), for player one a moment after he sits down, as in the game.
function screens(w){const {p1,p2}=w,E=w.engine,L=w.level.f,AC='vehicle_scripts/_ac130';w.frames=[];
  Object.assign(E,{setvalue(s,v){s.value=v;},destroy(s){s.gone=1;s.lost=(s.lost||0)+1;},moveovertime(s){s.moves=1;},isarray:(_,x)=>+(x instanceof Arr),target_getarray:()=>list(w.frames.filter(o=>!o.gone)),target_showtoplayer(_,o,p){(o.seen=o.seen||new Set()).add(p);w.toggles++;},target_hidefromplayer(_,o,p){(o.seen=o.seen||new Set()).delete(p);w.toggles++;},playlocalsound(s,...a){w.heard.push([s===p1?'one':'two',a[0]].join(' '));}});
  const draw=E.newclienthudelem;w.hud=[];E.newclienthudelem=(s,o)=>{const h=draw(s,o);h.owner=o;w.hud.push(h);return h;};w.heard=[];w.toggles=0;w.newflag('FLAG_ac130_hud_on');for(const [k,v] of Object.entries({huditem:new Arr(),ac130_hud_mode_fontscale:2.5,ac130_hud_misc_fontscale:2,ac130_hud_weapon_fontscale:1.5,ac130_hud_data_fontscale:1,ac130_thermal_grain:0.25,ac130_enhanced_grain:0.15,ac130player:p1,radio_in_use:0}))L.set(k,v);
  w.framed=kind=>{const o=new Obj('actor');o.f.set('_id_5c98',kind);o.seen=new Set([p1]);w.frames.push(o);return o;};
  w.his=()=>{w.start(AC,'hud_init',w.level,[p1]);w.mark('FLAG_ac130_hud_on');};
  w.part=(...k)=>k.reduce((a,x)=>a&&a.m.get(x),p2.f.get('cw3_screen'));w.shown=(...k)=>Math.round(w.part(...k).f.get('alpha')*100)/100;w.zoom=()=>['ones','tenths','hundredths'].map(k=>w.part('zoom',k).value).join('');
}
scene('Iron Lady: player two has the whole screen of the gunship and hears the crew',()=>{
  const w=paris(),{p1,p2}=w,E=w.engine,L=w.level.f;screens(w);w.tick(13);w.up();w.tick(1.8);gunship(w);
  const both=w.framed('both'),bright=w.framed('enhanced'),heat=w.framed('thermal'),other=w.framed(undefined);w.seat();w.tick(0.2);
  check('his own screen, not in player one\'s place',p2.f.get('cw3_screen')&&L.get('huditem').m.size===0&&w.part('zoom_x').owner===p2,p2.f.get('cw3_screen')&&L.get('huditem').m.size);
  w.his();w.tick(0.5);const his=L.get('huditem'),of=(...k)=>k.reduce((a,x)=>a.m.get(x),his);check('player one has his',of('zoom_x').owner===p1&&!of('zoom_x').gone);
  check('the names of the guns, his own lit',[0,1,2].map(i=>w.shown('weapon_text',i)).join()==='0.2,1,0.2',[0,1,2].map(i=>w.shown('weapon_text',i)).join());check('corners, bars, bright view',w.shown('crosshair_corner','top_left')===1&&w.shown('bar_1')===1&&w.shown('enhanced')===1&&w.shown('flir')===0.2&&w.shown('grain')===0.15);
  check('frames of the bright view',both.seen.has(p2)&&bright.seen.has(p2)&&!heat.seen.has(p2)&&!other.seen.has(p2));check('player one keeps his',[both,bright,heat].every(o=>o.seen.has(p1)));
  check('zoom 1.00',w.zoom()==='100',w.zoom());check('twelve shells',w.part('ammo','rounds').value===12&&w.shown('ammo','rounds')===0.5&&w.shown('reloading')===0,w.part('ammo','rounds').value);
  w.mark('FLAG_ac130_clear_to_engage');p2.fire=1;w.tick(1);p2.fire=0;w.tick(0.1);const left=w.part('ammo','rounds').value;check('fewer after some shots',left<12&&left>0,left);p2.fire=1;w.tick(5);p2.fire=0;w.tick(0.1);
  const seen=new Set();for(let i=0;i<12;i++){w.tick(0.05);seen.add(w.shown('reloading'));}check('empty: 0, and the word blinks',w.part('ammo','rounds').value===0&&seen.size===2,`${w.part('ammo','rounds').value} ${[...seen]}`);
  p2.stick=1;w.tick(2);p2.stick=0;check('zoom 5.00',w.zoom()==='500',w.zoom());
  w.mark('FLAG_ac130_change_weapons_enabled');w.mark('FLAG_ac130_change_vision_enabled');w.notify(p2,'LISTEN_switch_weapons',[]);w.settle();w.tick(0.2);check('the name of the next gun',[0,1,2].map(i=>w.shown('weapon_text',i)).join()==='0.2,0.2,1'&&w.part('ammo','rounds').value===75);
  w.notify(p2,'LISTEN_ac130_change_vision',[]);w.settle();w.tick(0.3);check('heat: other frames, other word',both.seen.has(p2)&&!bright.seen.has(p2)&&heat.seen.has(p2)&&w.shown('flir')===1&&w.shown('enhanced')===0.2&&w.shown('grain')===0.25);
  for(let i=0;i<60;i++)w.framed('both');w.toggles=0;w.tick(0.05);check('no more than twelve in one step',w.toggles>0&&w.toggles<=12,w.toggles);w.tick(0.4);check('all of them soon',w.frames.filter(o=>o.f.get('_id_5c98')==='both').every(o=>o.seen.has(p2)));
  of('bar_1').f.set('y',123);of('recording').f.set('alpha',0.5);w.tick(0.1);check('bars and "recording" move as on player one\'s',w.part('bar_1').f.get('y')===123&&w.shown('recording')===0.5);
  w.mark('FLAG_ac130_hud_on',0);of('static').f.set('alpha',5);w.tick(0.1);check('the mission takes the screen away: his too',w.shown('weapon_text',2)===0&&w.shown('crosshair_corner','top_left')===0&&p2.f.get('cw3_crosshair').f.get('alpha')===0&&w.shown('static')===5);
  w.mark('FLAG_ac130_hud_on');of('static').f.set('alpha',0);w.tick(0.1);check('and gives it back',w.shown('weapon_text',2)===1&&w.shown('static')===0);
  w.heard.length=0;w.start('vehicle_scripts/_ac130','playaliasoverradio',w.level,['ac130_fco_one']);w.tick(0.1);check('both hear the crew',w.heard.join(' / ')==='one ac130_fco_one / two ac130_fco_one',w.heard.join(' / '));
  w.start('vehicle_scripts/_ac130','playaliasoverradio',w.level,['ac130_fco_two']);w.tick(0.1);check('one voice at a time, for both',w.heard.length===2,w.heard.join(' / '));w.notify(p1,'playSoundOverRadio_done',[]);w.tick(0.1);w.start('vehicle_scripts/_ac130','playaliasoverradio',w.level,['ac130_fco_three']);w.tick(0.1);check('the next one',w.heard.slice(2).join(' / ')==='one ac130_fco_three / two ac130_fco_three',w.heard.join(' / '));
  const mine=w.hud.filter(h=>h.owner===p2&&h.f.get('font')==='objective'),ones=w.hud.filter(h=>h.owner===p1&&h.f.get('font')==='objective');w.down1([5000,0,0]);w.tick(0.5);
  check('down: nothing of it is left on his screen',mine.length>10&&mine.every(h=>h.lost===1)&&w.frames.every(o=>!o.seen.has(p2)),`${mine.length} ${mine.filter(h=>!h.lost).length}`);check('player one\'s is the mission\'s business',ones.length===mine.length&&ones.every(h=>!h.lost)&&both.seen.has(p1));clean(w);
});

scene('Iron Lady: up, second gunner, down, tanks',()=>{
  const w=paris(),{p1,p2}=w,E=w.engine,L=w.level.f;
  w.tick(13);check('on foot first',beside(w)&&p2.armed);w.up();w.tick(1.8);
  let shots=0;const n=w.notify.bind(w);w.notify=(o,name,a)=>{if(name==='missile_fire'&&o===p1)shots++;return n(o,name,a);};
  w.seat();w.tick(0.5);const plane=w.plane;
  check('his own seat behind player one',p2.link&&p2.link!==p1&&p2.link!==plane&&Math.round(d(D(p1),D(p2)))===120,p2.link&&text(D(p2)));
  check('safe, no gun, but free to aim',p2.safe&&!p2.armed&&!p2.frozen&&p2.f.get('ignoreme')===1&&p2.shock==='ac130_enhanced');
  check('nobody sees a body',!p1.visible&&!p2.visible);
  p2.fire=1;w.tick(1);check('holds fire until the mission allows it',w.shells.length===0);
  w.mark('FLAG_ac130_clear_to_engage');w.tick(5);const by=s=>w.shells.filter(x=>x.n.includes(s));
  check('40 mm: twelve shells, then a pause',by('_40mm').length===12,String(by('_40mm').length));check('in player one\'s name, and the mission hears each',w.shells.every(s=>s.o===p1)&&shots===12,String(shots));
  w.tick(3.6);check('then again',by('_40mm').length>12);
  w.notify(p2,'LISTEN_switch_weapons',[]);w.settle();w.shells.length=0;w.tick(1);check('no other gun without permission',by('_40mm').length>0&&by('_25mm').length===0);w.shells.length=0;
  w.mark('FLAG_ac130_change_weapons_enabled');w.mark('FLAG_ac130_change_vision_enabled');w.notify(p2,'LISTEN_switch_weapons',[]);w.settle();w.tick(3);
  check('the picture of the 25 mm gun',p2.f.get('cw3_crosshair').shader==='r25'&&p2.f.get('cw3_crosshair').f.get('y')===64);check('25 mm after his key',by('_25mm').length>50&&by('_40mm').length===0,JSON.stringify(w.shells.slice(0,3).map(s=>s.n)));
  w.tick(0.2);w.notify(p2,'LISTEN_switch_weapons',[]);w.settle();w.tick(0.1);w.shells.length=0;w.tick(6);check('105 mm: one in six seconds',by('_105mm').length===1,String(by('_105mm').length));
  w.notify(p2,'LISTEN_ac130_change_vision',[]);w.settle();w.tick(0.2);check('his own heat picture',p2.heat===1&&p2.shock==='ac130');
  p2.stick=1;w.tick(2);check('zoom in',p2.fov===7,String(p2.fov));p2.stick=-1;w.tick(2);check('and out',p2.fov===55,String(p2.fov));p2.stick=0;
  L.set('ac130_current_right_arc',65);L.set('ac130_current_left_arc',65);w.tick(0.1);check('turns as far as player one',/65 65 45 65$/.test(p2.arcs),p2.arcs);p2.fire=0;
  const fall=w.down1([5000,0,0]);w.tick(0.5);
  check('down with player one, screen clean',p2.link===fall&&!p2.heat&&!p2.shock&&p2.fov===65,`${p2.link===fall} ${p2.heat} ${p2.shock} ${p2.fov}`);
  w.tick(0.6);w.land(fall);w.tick(1.5);E.giveweapon(p1,'m4m203_reflex');E.giveweapon(p1,'usp_no_knife');E.switchtoweapon(p1,'m4m203_reflex');w.tick(1);
  check('in the courtyard next to him, same new guns, both seen',beside(w)&&free(p2)&&guns(p2)===guns(p1)&&p2.held==='m4m203_reflex'&&p1.visible&&p2.visible,`${guns(p2)} | ${p2.held} ${p2.armed} ${p2.safe}`);
  check('the picture of the ground',p2.vision!=='ac130_enhanced'&&p2.f.get('ignoreme')===0,p2.vision);
  w.up();w.tick(1.8);w.seat();w.tick(1);check('up a second time',p2.link&&p2.link!==p1&&p2.safe);const again=w.down1([9000,0,0]);w.tick(1.1);w.land(again,'m4m203_reflex');w.tick(1.5);check('and down',beside(w)&&free(p2)&&p2.weapons.has('m4m203_reflex'));
  clean(w);
});

// The mission puts player one straight into the gunship, so nobody was carried up before and player two may still lie there. The game
// gives him his gun back and lets him move in the step in which he is helped up, but after our script.
for(const who of ['p2','p1'])scene(`Iron Lady: player ${who==='p2'?'two':'one'} is down when they sit in the gunship`,()=>{
  const w=paris(),{p1,p2}=w,E=w.engine;w.newflag('FLAG_ac130_player_in_ac130','FLAG_ac130_clear_to_engage','FLAG_ac130_change_weapons_enabled','FLAG_ac130_change_vision_enabled');w.tick(13);w.move2();w.tick(1);
  w.hurt(w[who]);w.tick(2);check('(he lies there)',w.down(w[who]));const wrong=[];for(const n of ['enableweapons','setstance']){const old=E[n];E[n]=(s,...a)=>{if(s===p2&&p2.link&&p2.link===p2.f.get('cw3_seat')&&(n==='enableweapons'||a[0]!=='stand'))wrong.push(n);return old(s,...a);};}
  w.seat();for(let i=0;i<30;i++){w.tick(0.05);if(p2.link&&p2.link===p2.f.get('cw3_seat')&&(p2.armed||!p2.safe))wrong.push(`${w.time}: ${p2.armed?'a gun in his hands':'can be hurt'}`);}
  check('helped up, and he sits behind player one',!w.down(p1)&&!w.down(p2)&&p2.link&&p2.link===p2.f.get('cw3_seat'));check('in the seat the gun never comes back, and nobody can hurt him',!wrong.length,wrong.join());check('free to aim',!p2.frozen);
  const fall=w.down1([5000,0,0]);w.tick(1.1);w.land(fall,'m4m203_reflex','usp_no_knife');w.tick(2.5);check('down again, armed and free',beside(w)&&free(p2)&&p2.held==='m4m203_reflex',`${p2.held} ${p2.armed} ${p2.safe}`);clean(w);
});

scene('Iron Lady: tanks on the bridge',()=>{
  const w=paris(),{p2}=w,hit=(tank,who,g)=>{w.notify(tank,'damage',[500,who,,,,,,,,g]);w.settle();};w.engine.playrumblelooponentity=w.engine.stoprumble=w.engine.earthquake=()=>undefined;
  const threads=[['maps/paris_ac130_slamzoom','only_die_by_jav'],['maps/_cw3_paris_ac130','dies_from_player_two']];
  for(const order of [threads,[...threads].reverse()]){ // whichever of the two hears the hit first
    const tank=new Obj('tank');tank.f.set('health',90000);for(const t of order)w.start(...t,tank);
    hit(tank,p2,'m4m203_reflex');hit(tank,new Obj('world'),'javelin');check('only a Javelin counts',!tank.dead);hit(tank,p2,'javelin');
    check('his destroys the tank, and nothing brings it back',tank.dead===1&&tank.f.get('health')===0,`${tank.dead} ${tank.f.get('health')}`);
  }
  const lone=new Obj('tank');lone.f.set('health',90000);w.start(...threads[1],lone);hit(lone,undefined,'javelin');check('nobody\'s hit is no trouble for ours',!lone.dead);
  clean(w);
});

for(const start of ['start_ac130','start_courtyard','start_chase','start_bridge'])scene('Iron Lady: started in the gunship, '+start,()=>{
  const w=paris(start),{p1,p2}=w;w.seat();w.tick(12);check('in his seat, no gun, no body',Math.round(d(D(p1),D(p2)))===120&&p2.safe&&!p2.armed&&!p2.visible&&!p2.frozen,text(D(p2)));check('and it stays quiet',w.log.filter(l=>/empty hands/.test(l)).length===0);
  if(start==='start_bridge')w.mark('FLAG_courtyard_slamzoom_out_finished');const c=w.down1([3000,0,0]);w.tick(0.3);check('falls with player one',p2.link===c);w.tick(0.8);w.land(c,'m4m203_reflex');w.tick(2);
  check('on the ground: free, armed, beside him, in the right colours',beside(w)&&free(p2)&&p2.held==='m4m203_reflex'&&p2.vision===(start==='start_bridge'?'paris_ac130_bridge':'paris_ac130_courtyard'),`${p2.held} ${p2.vision}`);clean(w);
});

scene('Iron Lady: the camera flies up and down',()=>{
  const w=paris(),{p1,p2}=w,L=w.level.f;
  w.tick(12);const from=D(p1).v;w.model('tag_origin',V(from[0]+10,from[1],from[2]));const up=w.up();w.tick(0.15);
  check('up: at once the very same picture',p2.link===up&&p2.whole===1&&p2.frozen&&p2.safe&&p2.gunhidden===1&&p2.vision==='paris_ac130_enhanced',`${p2.link===up} ${p2.vision}`);
  w.tick(1.6);check('all the way',p2.link===up&&D(p2).v[2]>10000&&w.log.filter(l=>/flies along/.test(l)).length===1,text(D(p2)));
  up.gone=1;w.tick(0.1);w.seat();w.tick(0.5);check('then his seat, free to aim',p2.link&&p2.link!==up&&!p2.frozen&&p2.safe&&Math.round(d(D(p1),D(p2)))===120);
  w.fly(w.plane,[3000,0,9000],10);w.tick(1);const down=w.down1([4000,0,0]);w.tick(0.15);
  check('down: on the falling model, not on one of the gunship\'s',p2.link===down&&p2.frozen&&p2.gunhidden===1&&p2.safe);w.tick(0.5);check('the light blinds him too',p2.vision==='coup_sunblind',p2.vision);
  w.tick(0.45);w.land(down);w.tick(0.4);check('on the ground beside him, gun back in sight',beside(w)&&!p2.link&&!p2.frozen&&!p2.gunhidden);w.tick(1.2);for(const g of ['m4m203_reflex','usp_no_knife'])w.engine.giveweapon(p1,g);w.engine.switchtoweapon(p1,'m4m203_reflex');w.tick(1);
  check('armed like him, can be hurt again',free(p2)&&p2.held==='m4m203_reflex',`${p2.held} ${p2.safe}`);check('the colours of the courtyard',p2.vision==='paris_ac130_courtyard',p2.vision);
  // up again with the mission's own function; the gunship has left its sound on player one
  L.set('delta',new Arr());p1.f.set('angles',V(0,90,0));w.newflag('FLAG_hvt_escape_hvt_captured');w.start('maps/paris_ac130_slamzoom','hvt_slamout',w.level);const c=p1.link;w.tick(0.2);
  check('the second way up: his carrier, not the sound that hangs on him',c&&p2.link===c&&c!==w.sound&&p2.frozen&&p2.safe&&p2.vision==='paris_ac130_enhanced',`${p2.link===c} ${p2.link===w.sound}`);
  w.tick(0.9);w.errors=w.errors.filter(e=>!/_carry_ai|hud_add_targets/.test(e)); // needs the prisoner and the gunship's screen
  w.seat();w.mark('FLAG_courtyard_slamzoom_out_finished');w.tick(1);check('and the seat',Math.round(d(D(p1),D(p2)))===120&&!p2.frozen);
  // to the bridge: after the fall the same model leads player one out of the car, six seconds long
  const car=new Obj('car');w.ents.hummer_exit=car;const last=w.down1([20000,0,0]);w.tick(1.05);w.mark('slamzoom_complete');w.fly(last,[20040,0,0],6);w.tick(6);
  check('out of the car through the same eyes',p2.link===last&&p2.frozen);car.f.set('origin',D(last));w.land(last,'m4m203_reflex','usp_no_knife');w.tick(1);
  check('on the bridge: free, armed, beside him, the bridge\'s colours',beside(w)&&free(p2)&&p2.vision==='paris_ac130_bridge',`${p2.vision} ${p2.safe}`);
  p1.f.set('origin',V(20240,0,0));w.tick(1);check('he does not stay in the car\'s shell',d(D(p2),D(car))>130&&beside(w),text(D(p2)));p2.f.set('origin',V(20040,20,0));w.tick(3);check('but only once',d(D(p2),D(car))<130);
  // the little helicopter at the end: player one is pulled to it for almost a second, then he looks around freely
  const seat=w.model('tag_origin',V(20300,0,40));w.engine.takeallweapons(p1);p1.link=seat;w.tick(1.05);check('no colours of the gunship',p2.vision==='paris_ac130_bridge',p2.vision);w.mark('player_on_board_littlebird');w.tick(0.8);
  check('the last ride: he can look around, armed',p2.link===p1&&!p2.frozen&&p2.armed&&p2.vision==='paris_ac130_bridge_takeoff',p2.vision);w.tick(18);check('nobody can hurt him to the end',p2.safe&&p1.safe&&p2.link===p1);
  clean(w);
});

for(const who of ['p1','p2'])scene(`Iron Lady: carried away while player ${who==='p1'?'one':'two'} is down`,()=>{
  const w=paris(),{p1,p2}=w,p=w[who];w.tick(12);w.move2();w.tick(0.5);w.hurt(p);w.tick(3);check('he is down',w.down(p));
  const up=w.up();w.tick(0.2);check('helped up, both on the way',!w.down(p)&&p1.link===up&&p2.link===up&&p2.frozen,`${w.down(p)} ${p2.link===up}`);w.tick(1.5);w.seat();w.tick(3);
  check('in the gunship both are safe, also when the revive is through',p1.safe&&p2.safe&&!p2.armed&&p2.f.get('ignoreme')===1&&Math.round(d(D(p1),D(p2)))===120,`${p1.safe} ${p2.safe} ${p2.armed} ${p2.f.get('ignoreme')}`);
  const c=w.down1([5000,0,0]);w.tick(1.1);w.land(c,'m4m203_reflex','usp_no_knife');w.tick(2);check('down again: free and armed',beside(w)&&free(p2));
  w.mark('slamzoom_complete');w.move2();w.hurt(p);w.tick(3);check('down once more',w.down(p));if(who==='p2')p2.f.set('origin',V(2000,0,0));
  const seat=w.model('tag_origin',V(5050,0,40));w.engine.takeallweapons(p1);p1.link=seat;w.tick(1);w.mark('player_on_board_littlebird');w.tick(19);
  check('nobody is left behind by the last helicopter',!w.down(p1)&&!w.down(p2)&&p2.link===p1&&p1.safe&&p2.safe&&!w.facts.includes('missionfailed'),`${w.down(p1)} ${w.down(p2)} ${p2.link===p1} ${p1.safe} ${p2.safe} ${w.facts.filter(f=>!/^model/.test(f))} ${guns(p1)} ${who}`);clean(w);
});

scene('Iron Lady: player two is far away when the camera flies',()=>{
  const w=paris(),{p1,p2}=w;w.tick(12);p2.f.set('origin',V(-2500,1500,0));p2.stance='prone';const up=w.up();w.tick(0.2);check('at once with player one, upright',p2.link===up&&p2.stance==='stand'&&p2.safe);clean(w);
});

scene('Iron Lady: carried away by something unknown',()=>{
  const w=paris(),{p1,p2}=w;w.tick(12);const thing=w.model('some_seat',D(p1));w.engine.takeallweapons(p1);p1.link=thing;w.fly(thing,[3000,0,0],3);w.tick(2);
  check('then player two rides along, safe',p2.link===p1&&p2.safe,String(p2.f.get('cw3_ride')));w.tick(1.5);w.land(thing,'m4m203_reflex');w.tick(1.5);check('and can be hurt again on the ground',beside(w)&&free(p2),String(p2.safe));clean(w);
});

scene('Iron Lady: player one at the machine gun in the courtyard',()=>{
  const w=paris('start_courtyard'),{p1,p2}=w,E=w.engine;w.seat();w.tick(3);const c=w.down1([5000,0,0]);w.tick(1.1);w.land(c,'m4m203_reflex','usp_no_knife');w.tick(2);p2.f.set('origin',V(5600,300,0));w.tick(1);
  const rig=w.model('viewhands_player_delta',V(5050,0,10));w.mark('player_on_dshk_turret');E.disableweapons(p1);p1.link=rig;w.tick(2.2);
  check('while he climbs to it player two fights on',free(p2)&&D(p2).v[0]===5600,`${text(D(p2))} ${p2.frozen}`);p1.link=null;rig.gone=1;w.tick(10);check('and stays where he is',free(p2)&&D(p2).v[0]===5600,text(D(p2)));
  E.takeallweapons(p1);const up=w.up();w.tick(0.2);check('but flies along, whatever the gun\'s flag says',p2.link===up);clean(w);
});
scene('Blood Brothers: started in a memory',()=>{
  const w=mission('prague_escape','flashback_nuke',w=>w.newflag('balcony_player_fired','event_soap_carry_done','FLAG_soap_death_started','player_opened_door'));w.engine.takeallweapons(w.p1);w.engine.setviewmodel(w.p1,'viewhands_yuri_europe');w.tick(4);
  check('beside him, no gun, no last stand',beside(w)&&w.p2.weapons.size===0&&!w.p2.frozen&&w.flag('laststand_on')===0&&w.p2.shield===1,guns(w.p2)+' '+text(D(w.p2)));clean(w);
});
scene('Blood Brothers: tower, carrying Soap, last scenes',()=>{
  const w=mission('prague_escape','default',w=>{w.newflag('balcony_player_fired','event_soap_carry_done','FLAG_soap_death_started','player_opened_door');w.dead=w.zone('soap_carry_death_trig',o=>o.v[1]>900&&o.v[1]<1400);w.nade=w.zone('soap_carry_grenade_death_trig',o=>o.v[1]>9000);w.hot=w.zone('soap_carry_damage_trig',o=>o.v[1]>19000);w.ents={};});
  const {p1,p2}=w,E=w.engine,L=w.level.f;L.set('prague',1);
  check('the zones beside the way have another name',w.dead.f.get('targetname')==='cw3_soap_carry_death_trig');
  E.takeallweapons(p1);for(const x of ['deserteagle','m4m203_reflex','fraggrenade'])E.giveweapon(p1,x);
  const rig=w.model('viewhands_player_yuri_europe',V(0,0,1200));w.model('com_vending_can',V(0,0,1200));p1.link=rig;E.disableweapons(p1);w.tick(2);
  check('the first scene is found by its hands',p2.link===rig&&p2.frozen,p2.link&&p2.link.kind);
  rig.gone=1;p1.link=null;p1.f.set('origin',V(0,0,0));w.tick(11);check('second sniper, fire locked',guns(p2)==='rsass_hybrid_silenced'&&p2.mayfire===0&&p2.armed&&p2.held==='rsass_hybrid_silenced',guns(p2)+' '+p2.mayfire+' '+p2.held);
  w.mark('balcony_player_fired');w.tick(0.1);check('may fire after player one',p2.mayfire===1);
  w.move2();w.tick(0.6);
  const fall=w.model('viewhands_player_yuri_europe',V(100,0,600));p1.link=fall;w.tick(1);check('the fall: both through the same eyes',p2.link===fall&&p2.frozen);
  L.set('m_carry_rig',fall);fall.f.set('origin',V(100,0,0));w.tick(0.5);
  check('Soap is carried: free, armed, beside him',!p2.link&&!p2.frozen&&p2.armed&&!p2.safe&&/m4m203_reflex deserteagle/.test(guns(p2))&&p2.held==='m4m203_reflex'&&d(D(p1),D(p2))<100,`${!p2.link} ${p2.frozen} ${p2.armed} ${guns(p2)} ${text(D(p2))}`);
  w.tick(3);check('he stays free',!p2.link);p2.f.set('origin',V(500,0,0));w.tick(4);check('may walk ahead',Math.round(D(p2).v[0])===500);
  p2.f.set('origin',V(3000,0,0));w.tick(4);check('not too far',d(D(p1),D(p2))<100);
  w.ents.soap_carry_fire_backup=new Obj('e');w.ents.soap_carry_fire_backup.f.set('origin',V(0,0,0));
  p2.f.set('origin',V(500,1000,0));w.shells.length=0;w.tick(0.5);check('his step into a zone hurts nobody',w.shells.length===0);
  p2.f.set('origin',V(150,0,0));w.move2();w.hurt(p2);w.tick(1);check('hit: he goes down',w.down(p2));w.tick(7);check('and gets up by himself',!w.down(p2)&&!p2.dead&&/m4m203/.test(p2.held),p2.held);
  E.enabledeathshield(p1,0);w.tick(0.6);check('player one can still go down instead of dying',p1.shield===1);
  fall.f.set('origin',V(100,1000,0));w.tick(1);check('player one\'s step does',w.shells.length>0&&w.shells[0].n==='ak47',JSON.stringify(w.shells[0]&&w.shells[0].n));
  w.level.f.delete('m_carry_rig');fall.gone=1;const drop=w.model('viewhands_player_yuri_europe',V(100,1500,0));p1.link=drop;w.tick(1);p1.link=null;w.mark('event_soap_carry_done');E.enableweapons(p1);w.tick(1);
  check('set down: together again, he keeps his guns',beside(w)&&/m4m203_reflex/.test(guns(p2))&&!p2.f.has('is_controlling_uav'),text(D(p2)));
  p1.f.set('ignoreme',1);w.tick(0.2);check('overlooked with player one',p2.f.get('ignoreme')===1);p1.f.set('ignoreme',0);
  w.mark('FLAG_soap_death_started');w.tick(0.5);check('from Soap\'s death nobody goes down',w.flag('laststand_on')===0&&p1.shield===1&&p2.shield===1);
  w.hurt(p1);w.tick(1);check('a blow of the story only hurts',!w.down(p1)&&!p1.dead);
  w.mark('player_opened_door');E.takeallweapons(p1);const punch=w.model('viewhands_player_yuri_europe',V(2000,0,0));p1.link=punch;w.tick(1);check('the blow in the cellar: player two walks about, no gun',!p2.link&&!p2.frozen&&p2.weapons.size===0,`${!!p2.link} ${p2.frozen} ${p2.weapons.size}`);
  punch.gone=1;p1.link=null;p1.f.set('origin',V(9000,0,0));const said=w.log.filter(l=>/empty hands/.test(l)).length;w.tick(3);check('in the memory he walks beside him without a gun',beside(w)&&p2.weapons.size===0&&!p2.frozen&&w.log.filter(l=>/empty hands/.test(l)).length===said);
  E.setviewmodel(p1,'viewhands_yuri_airport');E.giveweapon(p1,'p99_airport_flashback');E.switchtoweapon(p1,'p99_airport_flashback');w.tick(1);check('the airport: the same pistol and hands',guns(p2)==='p99_airport_flashback'&&p2.armed&&p2.held==='p99_airport_flashback'&&p2.hands==='viewhands_yuri_airport',guns(p2)+' '+p2.held);
  clean(w);
});
T.done();
