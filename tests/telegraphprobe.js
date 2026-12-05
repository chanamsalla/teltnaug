// Phase 6 telegraph probes: guest-visibility contract (telegraph inputs ride the
// enemy snapshot; tfx fire flashes never leave the host), charge-dash danger axis,
// imminent-dash arrow gating (only real chargeBoss users), burrower target-zone
// ring, imp blast-radius ring, sniper beam chevrons + end diamond, and fire-flash
// FX draw/expiry. Telegraphs are procedural only — zero sprite dependency.
const fs=require('fs');
const H={};
const strokes=[], fills=[], arcs=[], rots=[], dashes=[], imgCalls=[];
let curPath=[];
const canvas={width:960,height:624,style:{},getContext:()=>ctxP,addEventListener:(t,f)=>{H[t]=f;},getBoundingClientRect:()=>({left:0,top:0,width:960,height:624})};
const styleStack=[];
const ctxP=new Proxy({canvas,
  strokeStyle:'#000', fillStyle:'#000', globalAlpha:1, lineWidth:1, font:'10px sans-serif',
  textAlign:'left', textBaseline:'top', shadowBlur:0, shadowColor:'#000',
  beginPath:()=>{curPath=[];},
  moveTo:(...a)=>{curPath.push(['m',...a]);},
  lineTo:(...a)=>{curPath.push(['l',...a]);},
  arc:(...a)=>{curPath.push(['a',...a]);arcs.push(a);},
  closePath:()=>{curPath.push(['c']);},
  stroke:()=>{strokes.push({path:curPath.slice(),style:ctxP.strokeStyle,alpha:ctxP.globalAlpha});},
  fill:()=>{fills.push({path:curPath.slice(),style:ctxP.fillStyle,alpha:ctxP.globalAlpha});},
  rotate:(...a)=>rots.push(a),
  setLineDash:(d)=>dashes.push(d),
  drawImage:(...a)=>imgCalls.push(a),
  save:()=>{styleStack.push([ctxP.strokeStyle,ctxP.fillStyle,ctxP.globalAlpha,ctxP.lineWidth]);},
  restore:()=>{const s=styleStack.pop();if(s){ctxP.strokeStyle=s[0];ctxP.fillStyle=s[1];ctxP.globalAlpha=s[2];ctxP.lineWidth=s[3];}},
},{get(t,p){if(p==='canvas')return canvas;if(p==='measureText')return()=>({width:10});if(!(p in t))t[p]=()=>({addColorStop(){},width:10});return t[p];},set(t,p,v){t[p]=v;return true;}});
global.document={getElementById:()=>canvas,addEventListener:(t,f)=>{H[t]=f;}};
global.window=global;global.addEventListener=(t,f)=>{H[t]=f;};
global.requestAnimationFrame=()=>1;
global.fetch=async()=>{throw new Error('offline');}; // keep ART in fallback: telegraphs must be procedural
global.Image=class{set src(v){}get src(){return '';}};

require('./teltnaug.js');
const results=[];
const ok=(name,cond,detail)=>results.push((cond?'PASS':'FAIL')+' '+name+(detail?' — '+detail:''));

const realNow=Date.now;
const atTime=(t,fn)=>{Date.now=()=>t;try{return fn();}finally{Date.now=realNow;}};
const T0=1000000;

const reset=()=>{strokes.length=0;fills.length=0;arcs.length=0;rots.length=0;dashes.length=0;imgCalls.length=0;};
const near=(a,b)=>Math.abs(a-b)<0.01;
const mAt=(p,i,x,y)=>p[i]&&p[i][0]==='m'&&near(p[i][1],x)&&near(p[i][2],y);
const lAt=(p,i,x,y)=>p[i]&&p[i][0]==='l'&&near(p[i][1],x)&&near(p[i][2],y);
// chevron: m(cx-dx,-dy) -> l(cx,0) -> l(cx-dx,dy)
const chev=(p,dx,dy)=>p.length===3&&p[0][0]==='m'&&p[1][0]==='l'&&p[2][0]==='l'
  &&near(p[0][2],-dy)&&near(p[1][2],0)&&near(p[2][2],dy)&&near(p[0][1],p[2][1])&&near(p[1][1]-p[0][1],dx);
const axisStroke=(r)=>strokes.some(s=>s.path.length===2&&mAt(s.path,0,r+4,0)&&lAt(s.path,1,260,0));
const alphaOf=(s)=>parseFloat(String(s.style).split(',')[3]);
const sha=(p)=>{const m=String(p.style).match(/rgba?\(([^)]+)\)/);return m?parseFloat(m[1].split(',')[3]||1):1;};

const boss=(ov)=>Object.assign({type:'skeleton',x:300,y:300,r:18,scale:1.8,boss:true,bossKind:'bone',
  name:'THE BONE COLOSSUS',col:'#d8d0b8',hp:100,hpMax:100,spd:72,dmg:16,shoot:false,orb:false,
  shield:false,guard:0,face:0,tp:false,tpCd:0,poison:false,expl:false,
  chargeT:2.5,skillT:1.5,summonT:4,dashT:0,dashX:0,dashY:0,phase:1,
  sc:1,wx:0,wt:1,kbx:0,kby:0,hit:0,ang:0,status:{}},ov||{});

globalThis.__build(1);
const cam=globalThis.__cam;
cam.x=0;cam.y=0;
const G=globalThis.__dbg();
const setPlayers=(list)=>{G.players=list;};
setPlayers([{x:400,y:300,dead:false,r:8}]);

// --- Part 0: contract + guest-visibility ---
{
  const hooks=['__drawEnemy','__drawTelegraphs','__drawTfx','__aimedBossShots','__radialBossShots','__buildSnap'];
  ok('all telegraph hooks exported',hooks.every(h=>typeof globalThis[h]==='function'),hooks.filter(h=>typeof globalThis[h]!=='function').join(','));
  const e1=boss({dashT:0.7,dashX:1,dashY:0,chargeT:0.3,phase:2});
  const e2={type:'imp',x:100,y:100,r:11,burrow:true,grounded:false,expl:true,hp:20,hit:0,status:{},face:0,spd:110,dmg:8,wx:0,wt:1,kbx:0,kby:0,sc:1,shoot:false,orb:false,shield:false,guard:0,tp:false,tpCd:0,poison:false};
  G.enemies=[e1,e2];
  const snap=globalThis.__buildSnap();
  const se=snap.en[0],se2=snap.en[1];
  ok('enemy snapshot carries dash state (dashT/dashX/dashY)',se.dashT===0.7&&se.dashX===1&&se.dashY===0,JSON.stringify([se.dashT,se.dashX,se.dashY]));
  ok('enemy snapshot carries chargeT/phase/bossKind/r (arrow + gate inputs)',se.chargeT===0.3&&se.phase===2&&se.bossKind==='bone'&&se.r===18,JSON.stringify([se.chargeT,se.phase,se.bossKind,se.r]));
  ok('enemy snapshot carries burrow/grounded/expl (zone + blast inputs)',se2.expl===true&&se2.burrow===true&&se2.grounded===false,JSON.stringify([se2.expl,se2.burrow,se2.grounded]));
  G.tfx=[{kind:'ring',x:1,y:2,t:T0,col:'#fff'}];
  const snap2=globalThis.__buildSnap();
  ok('tfx fire flashes NEVER enter the snapshot (host-local, doorFx precedent)',snap2.tfx===undefined&&!('tfx' in snap2),JSON.stringify(Object.keys(snap2)));
  G.tfx=[];G.enemies=[];
}

// --- Part A: charge-dash danger axis (dash in flight) ---
{
  reset();
  atTime(T0,()=>globalThis.__drawTelegraphs(boss({dashT:0.7,dashX:1,dashY:0})));
  ok('dash in flight draws the danger axis (r+4 -> 260)',axisStroke(18),'strokes '+strokes.length);
  ok('axis carries 4 chevrons',strokes.filter(s=>chev(s.path,7,6)).length===4,'chevrons '+strokes.filter(s=>chev(s.path,7,6)).length);
  ok('axis rotates to the dash vector (right = 0)',rots.length===1&&near(rots[0][0],0),'rots '+JSON.stringify(rots));
  const axis=strokes.find(s=>s.path.length===2&&mAt(s.path,0,22,0));
  ok('axis color is danger red with full alpha at dashT=0.7',axis&&String(axis.style).indexOf('rgba(255,80,50')===0&&near(alphaOf(axis),0.44),axis&&axis.style);
  reset();
  atTime(T0,()=>globalThis.__drawTelegraphs(boss({dashT:0.35,dashX:1,dashY:0})));
  const axis2=strokes.find(s=>s.path.length===2&&mAt(s.path,0,22,0));
  ok('axis alpha fades with dashT (0.35 -> 0.29)',axis2&&near(alphaOf(axis2),0.14+0.30*0.5),axis2&&axis2.style);
  reset();
  atTime(T0,()=>globalThis.__drawTelegraphs(boss({dashT:0.5,dashX:0,dashY:1})));
  ok('vertical dash rotates to PI/2',rots.length===1&&near(rots[0][0],Math.PI/2),'rots '+JSON.stringify(rots));
  reset();
  atTime(T0,()=>globalThis.__drawTelegraphs(boss({dashT:0,dashX:1,dashY:0})));
  ok('no dash (dashT=0) draws no axis or chevrons',strokes.length===0,'strokes '+strokes.length);
  ok('axis path is procedural only (no drawImage)',imgCalls.length===0,'drawImage '+imgCalls.length);
}

// --- Part B: imminent-dash arrow (gated to real chargeBoss users) ---
{
  const arrow=()=>strokes.find(s=>s.path.length===2&&mAt(s.path,0,26,0));
  reset();
  atTime(T0,()=>globalThis.__drawTelegraphs(boss({chargeT:0.3})));
  ok('bone boss chargeT=0.3 draws the amber shaft (r0=26, len=58)',arrow()&&lAt(arrow().path,1,84,0),JSON.stringify(arrow()&&arrow().path));
  ok('arrow head is a 3-point V',strokes.filter(s=>s.path.length===3&&s.path[0][0]==='m'&&s.path[1][0]==='l'&&s.path[2][0]==='l').length===1,'heads '+strokes.filter(s=>s.path.length===3).length);
  ok('arrow points at the hero (right = 0)',rots.length===1&&near(rots[0][0],0),'rots '+JSON.stringify(rots));
  const sh=strokes.find(s=>mAt(s.path,0,26,0));
  ok('arrow amber with t-ramped alpha (chargeT=0.3 -> 0.47)',sh&&String(sh.style).indexOf('rgba(255,170,60')===0&&near(sha(sh),0.25+0.55*0.4),sh&&sh.style);
  reset();
  setPlayers([{x:300,y:200,dead:false,r:8}]);
  atTime(T0,()=>globalThis.__drawTelegraphs(boss({chargeT:0.3})));
  ok('arrow tracks a hero above it (rotate -PI/2)',rots.length===1&&near(rots[0][0],-Math.PI/2),'rots '+JSON.stringify(rots));
  setPlayers([{x:400,y:300,dead:false,r:8}]);
  reset();
  atTime(T0,()=>globalThis.__drawTelegraphs(boss({chargeT:0.45})));
  ok('arrow grows as the dash nears (chargeT=0.45 -> len 37)',arrow()&&lAt(arrow().path,1,63,0),JSON.stringify(arrow()&&arrow().path));
  reset();
  atTime(T0,()=>globalThis.__drawTelegraphs(boss({chargeT:2.5})));
  ok('chargeT=2.5 (cooldown) draws no arrow',strokes.length===0,'strokes '+strokes.length);
  reset();
  atTime(T0,()=>globalThis.__drawTelegraphs(boss({chargeT:-0.1})));
  ok('chargeT<0 draws no arrow',strokes.length===0,'strokes '+strokes.length);
  reset();
  setPlayers([{x:900,y:300,dead:false,r:8}]); // d=600 >= TG_CHARGE_RANGE
  atTime(T0,()=>globalThis.__drawTelegraphs(boss({chargeT:0.3})));
  ok('hero beyond 560px draws no arrow',strokes.length===0,'strokes '+strokes.length);
  setPlayers([{x:400,y:300,dead:true,r:8}]);
  reset();
  atTime(T0,()=>globalThis.__drawTelegraphs(boss({chargeT:0.3})));
  ok('no live hero draws no arrow',strokes.length===0,'strokes '+strokes.length);
  setPlayers([{x:400,y:300,dead:false,r:8}]);
  // gate: bosses that never call chargeBoss must NOT show the arrow
  reset();
  atTime(T0,()=>globalThis.__drawTelegraphs(boss({bossKind:'cinder',chargeT:0.3})));
  ok('cinder wyrm (never charges) draws no arrow',strokes.length===0,'strokes '+strokes.length);
  reset();
  atTime(T0,()=>globalThis.__drawTelegraphs(boss({bossKind:'sabbra',phase:3,chargeT:0.3})));
  ok('sabbra phase 3 draws no arrow',strokes.length===0,'strokes '+strokes.length);
  reset();
  atTime(T0,()=>globalThis.__drawTelegraphs(boss({bossKind:'sabbra',phase:4,chargeT:0.3})));
  ok('sabbra phase 4 (charges) draws the arrow',!!arrow(),'strokes '+strokes.length);
  reset();
  atTime(T0,()=>globalThis.__drawTelegraphs(boss({bossKind:'sabbra',phase:1,ascend:true,chargeT:0.3})));
  ok('ascended hollow crown draws the arrow',!!arrow(),'strokes '+strokes.length);
  reset();
  atTime(T0,()=>globalThis.__drawTelegraphs({boss:true,type:'skeleton',x:300,y:300,r:17,chargeT:0.3,dashT:0,dashX:0,dashY:0,hit:0,status:{}})); // rush boss: no bossKind
  ok('rush boss (giant/drake, never charges) draws no arrow',strokes.length===0,'strokes '+strokes.length);
  // precedence: dash in flight wins over the imminent arrow
  reset();
  atTime(T0,()=>globalThis.__drawTelegraphs(boss({dashT:0.5,dashX:1,dashY:0,chargeT:0.3})));
  ok('dash in flight takes precedence over the arrow',axisStroke(18)&&!strokes.some(s=>mAt(s.path,0,26,0)),'strokes '+strokes.length);
}

// --- Part C: burrower target-zone ring ---
{
  const bur=(ov)=>Object.assign({type:'burrower',x:300,y:300,r:10,burrow:true,grounded:false,hp:28,hit:0,status:{},face:0,spd:120,dmg:12,wx:0,wt:1,kbx:0,kby:0,sc:1,shoot:false,orb:false,shield:false,guard:0,tp:false,tpCd:0,poison:false,expl:false,dug:1},ov||{});
  const ringArc=()=>arcs.find(a=>a[2]>20&&a[2]<31);
  reset();
  setPlayers([{x:1200,y:300,dead:false,r:8}]); // far: urg 0.15
  atTime(T0,()=>globalThis.__drawTelegraphs(bur()));
  ok('underground burrower draws a dashed target ring (r 24-27)',!!ringArc(),'arcs '+JSON.stringify(arcs));
  ok('ring uses dash [5,4]',dashes.some(d=>d.length===2&&d[0]===5&&d[1]===4),JSON.stringify(dashes));
  const farAlpha=strokes.length?sha(strokes[0]):0;
  reset();
  setPlayers([{x:350,y:300,dead:false,r:8}]); // d=50: urg 1
  atTime(T0,()=>globalThis.__drawTelegraphs(bur()));
  const nearAlpha=strokes.length?sha(strokes[0]):0;
  ok('ring pulses harder near a hero (urgency alpha rises)',nearAlpha>farAlpha,farAlpha+' -> '+nearAlpha);
  ok('ring color is warn orange',strokes.length===0||String(strokes[0].style).indexOf('rgba(255,140,50')===0,strokes[0]&&strokes[0].style);
  reset();
  atTime(T0,()=>globalThis.__drawTelegraphs(bur({grounded:true})));
  ok('surfaced burrower (grounded) draws no zone ring',arcs.length===0,'arcs '+arcs.length);
  reset();
  atTime(T0,()=>globalThis.__drawTelegraphs(boss({}))); // no burrow flag
  ok('non-burrower draws no zone ring',arcs.length===0,'arcs '+arcs.length);
  setPlayers([{x:400,y:300,dead:false,r:8}]);
}

// --- Part D: imp blast-radius ring ---
{
  const imp=(ov)=>Object.assign({type:'imp',x:300,y:300,r:11,expl:true,burrow:false,grounded:true,hp:20,hit:0,status:{},face:0,spd:110,dmg:8,wx:0,wt:1,kbx:0,kby:0,sc:1,shoot:false,orb:false,shield:false,guard:0,tp:false,tpCd:0,poison:false},ov||{});
  reset();
  setPlayers([{x:400,y:300,dead:false,r:8}]); // d=100, inside warn band 130
  atTime(T0,()=>globalThis.__drawTelegraphs(imp()));
  ok('imp in warn band draws blast ring at exactly r=52',arcs.some(a=>near(a[2],52)),'arcs '+JSON.stringify(arcs.map(a=>a[2])));
  ok('imp ring uses dash [3,4]',dashes.some(d=>d.length===2&&d[0]===3&&d[1]===4),JSON.stringify(dashes));
  const impAlpha=()=>strokes.length?sha(strokes[0]):0;
  const a100=impAlpha();
  reset();
  setPlayers([{x:360,y:300,dead:false,r:8}]); // d=60 -> brighter
  atTime(T0,()=>globalThis.__drawTelegraphs(imp()));
  ok('imp ring ramps as the hero closes (d=60 > d=100)',impAlpha()>a100,a100+' -> '+impAlpha());
  reset();
  setPlayers([{x:500,y:300,dead:false,r:8}]); // d=200 outside band
  atTime(T0,()=>globalThis.__drawTelegraphs(imp()));
  ok('hero outside the 130px warn band draws no imp ring',arcs.length===0,'arcs '+arcs.length);
  setPlayers([{x:400,y:300,dead:true,r:8}]);
  reset();
  atTime(T0,()=>globalThis.__drawTelegraphs(imp()));
  ok('no live hero draws no imp ring',arcs.length===0,'arcs '+arcs.length);
  setPlayers([{x:400,y:300,dead:false,r:8}]);
  reset();
  atTime(T0,()=>globalThis.__drawTelegraphs(boss({}))); // expl:false
  ok('non-expl enemy draws no blast ring',arcs.length===0,'arcs '+arcs.length);
  ok('all telegraphs procedural (zero drawImage across parts A-D)',imgCalls.length===0,'drawImage '+imgCalls.length);
}

// --- Part E: sniper beam chevrons (through drawEnemy) ---
{
  const snip=(ov)=>Object.assign({type:'sniper',x:300,y:300,r:10,beam:true,charge:0,aimA:0,face:0,hp:22,hit:0,status:{},spd:55,dmg:14,wx:0,wt:1,kbx:0,kby:0,sc:1,shoot:false,orb:false,shield:false,guard:0,tp:false,tpCd:0,poison:false,expl:false,burrow:false,dashT:0,dashX:0,dashY:0},ov||{});
  const beamLine=(L)=>strokes.some(s=>s.path.length===2&&mAt(s.path,0,2,0)&&lAt(s.path,1,L,0));
  const sniperChev=(p)=>chev(p,6,5);
  const diamond=(p)=>p.length===5&&p[0][0]==='m'&&p[1][0]==='l'&&p[2][0]==='l'&&p[3][0]==='l'&&p[4][0]==='c';
  reset();
  atTime(T0,()=>globalThis.__drawEnemy(snip({charge:0.45}))); // t=0.5 -> L=140
  ok('charging sniper draws the beam line out to L=140',beamLine(140),'strokes '+strokes.length);
  ok('beam carries 3 chevrons (shape language)',strokes.filter(s=>sniperChev(s.path)).length===3,'chevrons '+strokes.filter(s=>sniperChev(s.path)).length);
  ok('beam ends in a diamond marker',strokes.some(s=>diamond(s.path)),'no diamond');
  reset();
  atTime(T0,()=>globalThis.__drawEnemy(snip({charge:0})));
  ok('idle sniper draws no beam, chevrons or diamond',!beamLine(140)&&strokes.filter(s=>sniperChev(s.path)).length===0&&!strokes.some(s=>diamond(s.path)),'strokes '+strokes.length);
  reset();
  atTime(T0,()=>globalThis.__drawEnemy(snip({charge:0.9,aimA:Math.PI/2}))); // t=1 -> L=230
  ok('full charge extends the beam to L=230',beamLine(230),'strokes '+strokes.length);
  ok('beam block rotates to the aim angle',rots.some(a=>near(a[0],Math.PI/2)),'rots '+JSON.stringify(rots));
}

// --- Part F: boss fire-flash FX (host-local ring/cone accents) ---
{
  const bShots={x:300,y:300,r:18,col:'#d8d0b8'};
  G.projs=[];G.tfx=[];
  atTime(T0,()=>globalThis.__radialBossShots(bShots,'bone',10,190,10));
  ok('radialBossShots still spawns 10 bone shots',G.projs.length===10&&G.projs.every(q=>q.from==='e'&&q.kind==='bone'),'projs '+G.projs.length);
  ok('radial cast pushes exactly one ring flash',G.tfx.length===1&&G.tfx[0].kind==='ring','tfx '+JSON.stringify(G.tfx));
  ok('ring flash uses the bone color',G.tfx[0]&&G.tfx[0].col==='#e8e0c8',G.tfx[0]&&G.tfx[0].col);
  atTime(T0,()=>globalThis.__aimedBossShots(bShots,{x:400,y:300},'fire',5,0.17,270,13));
  ok('aimedBossShots still spawns 5 fire shots',G.projs.length===15&&G.projs.slice(10).every(q=>q.kind==='fire'),'projs '+G.projs.length);
  const cone=G.tfx[1];
  ok('aimed cast pushes a cone flash toward the target',cone&&cone.kind==='cone'&&near(cone.ang,0)&&cone.len===280,JSON.stringify(cone));
  ok('cone spread covers the volley plus padding (0.46)',cone&&near(cone.spread,0.46),cone&&cone.spread);
  ok('cone flash uses the fire color',cone&&cone.col==='#ff8040',cone&&cone.col);
  // draw at age 0
  reset();
  atTime(T0,()=>globalThis.__drawTfx());
  const ringArc=arcs.find(a=>near(a[2],12));
  const ringStroke=strokes.find(s=>s.path.length===1&&s.path[0][0]==='a');
  ok('ring flash draws an expanding arc (r=12 at age 0)',!!ringArc&&!!ringStroke,'arcs '+JSON.stringify(arcs.map(a=>a[2])));
  ok('ring stroke is the bone color at alpha 0.55',ringStroke&&ringStroke.style==='#e8e0c8'&&near(ringStroke.alpha,0.55),ringStroke&&ringStroke.style+' a='+ringStroke.alpha);
  const coneFill=fills.find(f=>f.path.length===3&&f.path[2][0]==='c');
  ok('cone flash fills a wedge (r=112 at age 0)',coneFill&&near(coneFill.path[1][3],112),JSON.stringify(coneFill&&coneFill.path));
  ok('cone fill is fire color at alpha 0.30',coneFill&&coneFill.style==='#ff8040'&&near(coneFill.alpha,0.30),coneFill&&coneFill.style+' a='+coneFill.alpha);
  ok('cone rotates to the cast angle',rots.some(a=>near(a[0],0)),'rots '+JSON.stringify(rots));
  // age 170ms: ring r=54, cone r=112+ (170/260)*168
  reset();
  atTime(T0+170,()=>globalThis.__drawTfx());
  ok('ring expands with age (r=54 at 170ms)',arcs.some(a=>near(a[2],12+0.5*84)),'arcs '+JSON.stringify(arcs.map(a=>a[2])));
  ok('cone grows with age (r~221.9 at 170ms)',fills.some(f=>f.path[1]&&f.path[1][0]==='a'&&near(f.path[1][3],112+(170/260)*168)),'fills '+JSON.stringify(fills.map(f=>f.path[1]&&f.path[1][3])));
  // expiry: ring dies at 340ms, cone at 260ms
  reset();
  atTime(T0+400,()=>globalThis.__drawTfx());
  ok('both flashes expire and leave the list',G.tfx.length===0,'tfx '+G.tfx.length);
  ok('expired flashes draw nothing',strokes.length===0&&fills.length===0&&arcs.length===0,'s/f/a '+strokes.length+'/'+fills.length+'/'+arcs.length);
  // unknown kind -> default color; missing list -> no crash
  G.projs=[];G.tfx=[];
  atTime(T0,()=>globalThis.__radialBossShots(bShots,'plasma',4,100,5));
  ok('unknown shot kind falls back to the default ring color',G.tfx[0]&&G.tfx[0].col==='#ff7040',G.tfx[0]&&G.tfx[0].col);
  G.tfx=undefined;
  let crashed=0;
  try{globalThis.__drawTfx();}catch(e){crashed++;}
  ok('drawTfx tolerates a missing tfx list',crashed===0);
  G.tfx=[];G.projs=[];
}

// --- Part G: drawEnemy integration + cull ---
{
  reset();
  let crashed=0;
  try{atTime(T0,()=>globalThis.__drawEnemy(boss({dashT:0.5,dashX:1,dashY:0})));}catch(e){crashed++;}
  ok('drawEnemy renders a dashing boss without crashing',crashed===0,'crash '+crashed);
  ok('drawEnemy emits the dash axis under the sprite',axisStroke(18),'strokes '+strokes.length);
  reset();
  atTime(T0,()=>globalThis.__drawEnemy(boss({dashT:0.5,dashX:1,dashY:0,x:1e6})));
  ok('offscreen enemy is culled before its telegraphs',strokes.length===0,'strokes '+strokes.length);
  ok('zero sprite draws across the whole probe (telegraphs are procedural)',imgCalls.length===0,'drawImage '+imgCalls.length);
}

console.log(results.join('\n'));
console.log(results.every(r=>r.startsWith('PASS'))?'ALL_TELEGRAPH_TESTS_PASS':'TELEGRAPH_TESTS_FAILED');
if(!results.every(r=>r.startsWith('PASS')))process.exitCode=1;