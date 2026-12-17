// hapticsprobe.js — P2-8 gamepad haptics: dual-rumble pulses on player hit and on boss
// telegraph crossings, fan-out to every connected pad, and total silence (no throw) when the
// pad/browser has no vibrationActuator.
const H={};
const canvas={width:960,height:624,style:{},getContext:()=>ctxP,addEventListener:(t,f)=>{H[t]=f;}};
const ctxP=new Proxy({canvas},{get(t,p){if(p==='canvas')return canvas;if(p==='measureText')return()=>({width:10});if(!(p in t))t[p]=(...a)=>({addColorStop(){},width:10});return t[p];},set(t,p,v){t[p]=v;return true;}});
global.document={getElementById:()=>canvas,addEventListener:(t,f)=>{H[t]=f;}};
global.window=global;global.addEventListener=(t,f)=>{H[t]=f;};
let rafCb=null;global.requestAnimationFrame=cb=>{rafCb=cb;return 1;};
let store={};
global.localStorage={getItem:k=>store[k]??null,setItem:(k,v)=>{store[k]=String(v);},removeItem:k=>{delete store[k];}};
// navigator is swappable per test: pads with/without vibrationActuator, or a bare object
let NAV={getGamepads:()=>[]};
Object.defineProperty(global,'navigator',{get:()=>NAV,configurable:true});
require('./teltnaug.js');
const g=()=>globalThis.__dbg(), O=()=>globalThis.__opts();
const results=[];
const ok=(name,cond,detail)=>results.push((cond?'PASS':'FAIL')+' '+name+(detail?' — detail: '+detail:''));
let t=0;const step=n=>{for(let i=0;i<n;i++){t+=16;const cb=rafCb;cb&&cb(t);}};
const down=k=>H.keydown({key:k,preventDefault(){}}), up=k=>H.keyup({key:k,preventDefault(){}});
const press=k=>{down(k);up(k);};
const RUM=[];
const padWithHaptics=()=>({connected:true,axes:[0,0],buttons:Array.from({length:16},()=>({pressed:false,value:0})),vibrationActuator:{playEffect:(name,o)=>{RUM.push({name,o});return Promise.resolve();}}});
const padPlain=()=>({connected:true,axes:[0,0],buttons:Array.from({length:16},()=>({pressed:false,value:0}))});
const start=cls=>{globalThis.__setOpt('tutorialSeen',true);g().state='title';step(2);down(String(cls+1));up(String(cls+1));step(3);const gg=g();gg.player.invuln=0;gg.spawnT=9e9;return gg;};
const hitPlayer=(gg,dmg)=>{gg.player.invuln=0;gg.projs.push({x:gg.player.x,y:gg.player.y,vx:0,vy:0,dmg,kind:'dark',life:0.1,from:'e'});step(2);};

// 1) player hit -> one dual-rumble per connected pad, meaningful magnitudes
{
  RUM.length=0;NAV={getGamepads:()=>[padWithHaptics()]};
  const gg=start(0);
  hitPlayer(gg,10);
  ok('hit rumbles the pad',RUM.length===1&&RUM[0].name==='dual-rumble','calls='+JSON.stringify(RUM));
  ok('hit rumble is strong-ish',RUM[0]&&RUM[0].o.strongMagnitude>=.4&&RUM[0].o.duration>=100,JSON.stringify(RUM[0]&&RUM[0].o));
  // invuln window: a hit landing inside it must not re-rumble
  RUM.length=0; gg.player.invuln=0.5;
  gg.projs.push({x:gg.player.x,y:gg.player.y,vx:0,vy:0,dmg:10,kind:'dark',life:0.1,from:'e'}); step(2);
  ok('invuln frames stay silent',RUM.length===0,'calls='+RUM.length);
}
// 2) every connected pad rumbles (two-pad couch co-op)
{
  RUM.length=0;NAV={getGamepads:()=>[padWithHaptics(),padWithHaptics()]};
  const gg=start(0);
  hitPlayer(gg,10);
  ok('all connected pads rumble',RUM.length===2,'calls='+RUM.length);
}
// 3) boss telegraph: crossing the <0.5s window pulses lightly, once per crossing
{
  RUM.length=0;NAV={getGamepads:()=>[padWithHaptics()]};
  globalThis.__setOpt('noboss',false);
  start(0);
  globalThis.__build(5); // level 5 = Bone Colossus — buildLevel REPLACES G, so re-read via g()
  const gg=g(); gg.player.invuln=9999; gg.spawnT=9e9;
  const boss=gg.enemies.find(e=>e.boss);
  ok('level 5 has a boss',!!boss,'');
  if(boss){
    boss.skillT=0.45; boss._hapticSk=0.6; // skill countdown already inside the telegraph window
    RUM.length=0; step(1);
    ok('boss telegraph rumbles lightly',RUM.length===1&&RUM[0].o.strongMagnitude<.4,JSON.stringify(RUM));
    RUM.length=0; step(3);
    ok('one pulse per crossing (no spam)',RUM.length===0,'calls='+RUM.length);
    boss._hapticSk=0.6; boss._hapticHc=boss.chargeT; boss.skillT=2.5; RUM.length=0; step(2); // safe countdown: silent
    ok('boss countdown outside window stays silent',RUM.length===0,'calls='+RUM.length);
    // charge telegraph crosses independently of the skill countdown
    boss._hapticHc=0.6; boss.chargeT=0.45; boss._hapticSk=2.5; boss.skillT=2.5; RUM.length=0; step(1);
    ok('charge telegraph rumbles too',RUM.length===1,JSON.stringify(RUM));
  }
  globalThis.__setOpt('noboss',false);
}
// 4) pads without haptics + bare navigator: silence, never a crash
{
  RUM.length=0;NAV={getGamepads:()=>[padPlain()]};
  let crashed=false;
  try{const gg=start(0);hitPlayer(gg,10);}catch(e){crashed=true;}
  ok('plain pad never throws',!crashed,'');
  NAV={}; // no getGamepads at all (old browser)
  crashed=false;
  try{const gg=start(0);hitPlayer(gg,10);}catch(e){crashed=true;}
  ok('missing getGamepads never throws',!crashed,'');
}
console.log(results.join('\n'));
console.log(results.every(r=>r.startsWith('PASS'))?'ALL_HAPTICS_TESTS_PASS':'ALL_HAPTICS_TESTS_FAILED');
process.exit(results.every(r=>r.startsWith('PASS'))?0:1);