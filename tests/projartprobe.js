// Phase 6 projectile probes: sheet contract, frame mapping (pulse, zap friendly/hostile
// split, reserved frames, determinism), sprite draw integration incl. the rotation
// contract, + procedural fallback. Pins the REAL manifest.
const fs=require('fs'), path=require('path');
const H={};
const calls=[], rots=[], arcs=[];
const canvas={width:960,height:624,style:{},getContext:()=>ctxP,addEventListener:(t,f)=>{H[t]=f;},getBoundingClientRect:()=>({left:0,top:0,width:960,height:624})};
const ctxP=new Proxy({canvas,
  drawImage:(...a)=>calls.push(a),
  rotate:(...a)=>rots.push(a),
  arc:(...a)=>arcs.push(a)
},{get(t,p){if(p==='canvas')return canvas;if(p==='measureText')return()=>({width:10});if(!(p in t))t[p]=()=>({addColorStop(){},width:10});return t[p];},set(t,p,v){t[p]=v;return true;}});
global.document={getElementById:()=>canvas,addEventListener:(t,f)=>{H[t]=f;}};
global.window=global;global.addEventListener=(t,f)=>{H[t]=f;};
global.requestAnimationFrame=()=>1;

const manifest=JSON.parse(fs.readFileSync(path.join(__dirname,'..','assets','manifest.json'),'utf8'));
const pending=[];
global.fetch=async()=>({ok:true,json:async()=>manifest});
global.Image=class FakeImage{
  set src(v){this._src=v;pending.push(this);}
  get src(){return this._src;}
};

require('./teltnaug.js');
const results=[];
const ok=(name,cond,detail)=>results.push((cond?'PASS':'FAIL')+' '+name+(detail?' — '+detail:''));

// frame bases straight from scripts/proj_fx.py's sheet contract
const PROJ_CONTRACT={magic:0,zapP:2,zapE:4,fire:6,orb:8,bone:10,dark:12,poison:14};
// one projectile per rendered identity; zap covers both friendly and hostile
const KINDS=[
  {kind:'magic',from:'p',vx:300,vy:0},
  {kind:'zap',from:'p',vx:260,vy:0},
  {kind:'zap',from:'e',vx:260,vy:0},
  {kind:'fire',from:'e',vx:150,vy:0},
  {kind:'orb',from:'e',vx:220,vy:0},
  {kind:'bone',from:'e',vx:340,vy:0},
  {kind:'dark',from:'e',vx:180,vy:0},
  {kind:'poison',from:'e',vx:200,vy:0},
];
const DIR_KEYS=['magic','zapE','fire','bone','dark','poison']; // rotated by velocity
const RAD_KEYS=['zapP','orb'];                                  // drawn unrotated
const mkQ=(k,i,ov)=>({x:200+i*37,y:150+i*11,vx:ov?ov.vx:k.vx,vy:ov?ov.vy:k.vy,dmg:5,kind:k.kind,life:3,from:k.from});

const realNow=Date.now;
const atTime=(t,fn)=>{Date.now=()=>t;try{return fn();}finally{Date.now=realNow;}};
const T0=1000000;

const injectProjs=(ov)=>{const G=globalThis.__dbg();G.projs=KINDS.map((k,i)=>mkQ(k,i,ov));};

// --- Part 0: fallback BEFORE any sheet loads — every kind renders procedurally, no crash ---
{
  globalThis.__build(1);
  const cam=globalThis.__cam;
  cam.x=0;cam.y=0;
  injectProjs();
  let crashed=0;
  try{globalThis.__drawProjs();}catch(e){crashed++;}
  ok('missing sheets: drawProjs is procedural for every kind (no crash, no drawImage)',crashed===0&&calls.length===0,'crashes '+crashed+' drawImage '+calls.length);
  ok('procedural fallback draws body+core arcs per projectile',arcs.length===KINDS.length*2,'arcs '+arcs.length);
}

(async()=>{
  // --- Part A: manifest + asset-file contract ---
  {
    const spr=manifest.sprites&&manifest.sprites['proj.sheet'];
    ok('manifest declares proj.sheet',!!spr);
    ok('proj.sheet frame is 16x16',!!spr&&spr.frame.w===16&&spr.frame.h===16,JSON.stringify(spr&&spr.frame));
    ok('proj.sheet is 8 columns',!!spr&&spr.columns===8,''+(spr&&spr.columns));
    ok('proj.sheet pivot is centered',!!spr&&spr.pivot.x===8&&spr.pivot.y===8,JSON.stringify(spr&&spr.pivot));
    ok('proj image resolves to proj/projectiles.png',!!spr&&manifest.images[spr.image]==='proj/projectiles.png',manifest.images[spr.image]);
    const png=fs.readFileSync(path.join(__dirname,'..','assets','proj','projectiles.png'));
    const pw=png.readUInt32BE(16),ph=png.readUInt32BE(20);
    ok('projectiles png is 128x48 (8x3 of 16)',pw===128&&ph===48,pw+'x'+ph);
  }

  // --- Part B: frame mapping contract ---
  {
    const pa=globalThis.__PROJ_ART, psf=globalThis.__projSpriteFrame;
    ok('PROJ_ART covers all 8 rendered identities',Object.keys(pa).length===8&&Object.keys(PROJ_CONTRACT).every(k=>k in pa),JSON.stringify(Object.keys(pa)));
    let baseBad=0;
    for(const [k,exp] of Object.entries(PROJ_CONTRACT))if(pa[k]!==exp)baseBad++;
    ok('every frame base matches the sheet contract',baseBad===0,'mismatches: '+baseBad);
    // pulse alternation with a pinned clock; reserved frames never selected
    let pulseBad=0,resvBad=0,stuckBad=0;
    for(const k of KINDS){
      const q=mkQ(k,0);
      const fA=atTime(T0,()=>psf(q));
      const fB=atTime(T0+80,()=>psf(q)); // exactly one pulse tick later -> opposite parity
      const exp=pa[k.kind==='zap'?(k.from==='p'?'zapP':'zapE'):k.kind];
      if(!(fA===exp||fA===exp+1)||!(fB===exp||fB===exp+1))pulseBad++;
      if(fA===fB)stuckBad++;
      if(fA>=16||fB>=16)resvBad++;
    }
    ok('frames are base or base+1 (pulse) for every kind',pulseBad===0,'violations: '+pulseBad);
    ok('pulse frame flips one clock tick later',stuckBad===0,'stuck: '+stuckBad);
    ok('reserved frames 16-23 never selected',resvBad===0,'hits: '+resvBad);
    // friendly/hostile zap split
    ok('player zap maps to zapP base 2',atTime(T0,()=>psf({kind:'zap',from:'p',x:0,y:0}))%2===0&&pa.zapP===2);
    ok('hostile zap maps to zapE base 4',atTime(T0,()=>psf({kind:'zap',from:'e',x:0,y:0}))%2===0&&pa.zapE===4);
    ok('zap without from defaults to hostile zapE',pa.zapE===4&&(function(){const f=atTime(T0,()=>psf({kind:'zap',x:0,y:0}));return f===4||f===5;})());
    ok('unknown kind -> -1 (procedural fallback)',psf({kind:'plasma',x:0,y:0})===-1);
    const qD={kind:'fire',x:123.5,y:456.25};
    ok('frame mapping deterministic for same clock',atTime(T0+137,()=>psf(qD))===atTime(T0+137,()=>psf(qD)));
  }

  // --- Part C: load the real sheet ---
  await Promise.resolve();await Promise.resolve();await new Promise(r=>setImmediate(r));
  pending.forEach(i=>i.onload&&i.onload());
  await new Promise(r=>setImmediate(r));
  const art=globalThis.__art();
  ok('every manifest image loads (incl. projectile sheet)',art.loaded===Object.keys(manifest.images).length&&art.failed===0,JSON.stringify(art));
  ok('all 16 used projectile frames draw',(()=>{for(let f=0;f<16;f++)if(globalThis.__drawSprite('proj.sheet',f,100,100,{pivot:{x:8,y:8}})!==true)return false;return true;})());
  ok('unknown projectile sprite key falls back',globalThis.__drawSprite('proj.nope',0,0,0,{})===false);

  // --- Part D: sprite-first draw integration + rotation contract + fallback ---
  // Set 1: horizontal shots (vy=0) -> rotation angle 0 -> plain drawImage path,
  // no ctx.rotate calls, dest = world pos - pivot.
  calls.length=0;rots.length=0;arcs.length=0;
  globalThis.__build(1);
  const cam=globalThis.__cam;
  cam.x=0;cam.y=0;
  injectProjs();
  atTime(T0,()=>{globalThis.__drawProjs();});
  const sprDraws=calls.filter(a=>a[3]===16&&a[4]===16);
  ok('drawProjs renders every kind from the projectile sheet when loaded',sprDraws.length===KINDS.length,sprDraws.length+' of '+KINDS.length);
  ok('every proj draw is unscaled 16px',calls.every(a=>a[3]===16&&a[4]===16&&a[7]===16&&a[8]===16),'offenders: '+calls.filter(a=>!(a[3]===16&&a[4]===16&&a[7]===16&&a[8]===16)).length);
  const srcBad=calls.filter(a=>{const fr=a[1]/16;return !(fr>=0&&fr<16&&Number.isInteger(fr));}).length;
  ok('drawImage source rects are whole 16px frames (cols 0-7)',srcBad===0,'bad: '+srcBad);
  ok('horizontal shots take the plain path (no ctx.rotate calls)',rots.length===0,'rotations '+rots.length);
  ok('horizontal dest offsets are world-pos minus pivot (never -8,-8)',calls.filter(a=>a[5]===-8&&a[6]===-8).length===0,'bad: '+calls.filter(a=>a[5]===-8&&a[6]===-8).length);
  ok('no procedural arcs leaked into sprite path',arcs.length===0,'arcs '+arcs.length);

  // Set 2: diagonal shots (vx=vy=200) -> the 6 directional kinds rotate by
  // atan2(vy,vx) with dest -pivot; radial zapP/orb stay on the plain path.
  calls.length=0;rots.length=0;
  injectProjs({vx:200,vy:200});
  atTime(T0,()=>{globalThis.__drawProjs();});
  ok('exactly the 6 directional kinds rotate (radial zapP/orb stay unrotated)',rots.length===DIR_KEYS.length,'rotations '+rots.length+' expected '+DIR_KEYS.length);
  const ang=Math.atan2(200,200);
  ok('rotations use the velocity angle atan2(vy,vx)',rots.every(a=>Math.abs(a[0]-ang)<1e-9),'angles: '+JSON.stringify(rots.map(a=>a[0])));
  const rotDraws=calls.filter(a=>a[5]===-8&&a[6]===-8);
  ok('rotated draws use -pivot dest offset (-8,-8)',rotDraws.length===DIR_KEYS.length,'rotated '+rotDraws.length+' expected '+DIR_KEYS.length);
  ok('radial draws stay on the plain path',calls.length-rotDraws.length===RAD_KEYS.length,'plain '+(calls.length-rotDraws.length));

  // fallback contract: with the sheet entry unresolvable, drawProjs goes procedural again
  const spr=manifest.sprites['proj.sheet'];
  const savedImage=spr.image;
  spr.image='projMissing';
  calls.length=0;arcs.length=0;rots.length=0;
  atTime(T0,()=>{globalThis.__drawProjs();});
  spr.image=savedImage;
  ok('missing proj sheet -> procedural fallback (no sprite drawImage, no crash)',calls.filter(a=>a[3]===16&&a[4]===16).length===0,'sprite draws: '+calls.filter(a=>a[3]===16&&a[4]===16).length);
  ok('fallback still draws body+core arcs per projectile',arcs.length===KINDS.length*2,'arcs '+arcs.length);

  console.log(results.join('\n'));
  console.log(results.every(r=>r.startsWith('PASS'))?'ALL_PROJ_ART_TESTS_PASS':'PROJ_ART_TESTS_FAILED');
})().catch(e=>{console.error(e);console.log('PROJ_ART_TESTS_FAILED');process.exitCode=1;});