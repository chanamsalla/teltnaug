// Phase 6 combat-impact FX probe: hit sparks, crit bursts, shield impacts, guard
// breaks, imp chain booms, bomb rings, enemy/hero death rings. Every FX assertion is
// paired with a damage/timing assertion so the probe proves the cosmetics changed
// NOTHING about gameplay. Ring/boom lifecycles (340/300ms) and snapshot purity
// (parts/tfx/floaters never sync) are pinned too.
const store={};
global.localStorage={getItem:k=>store[k]??null,setItem:(k,v)=>{store[k]=String(v);},removeItem:k=>{delete store[k];}};
const strokes=[], fills=[], arcs=[], rots=[], trans=[], imgCalls=[];
let curPath=[];
const canvas={width:960,height:624,style:{},getContext:()=>ctxP,addEventListener:(t,f)=>{H[t]=f;},getBoundingClientRect:()=>({left:0,top:0,width:960,height:624})};
const styleStack=[];
const ctxP=new Proxy({canvas,
  strokeStyle:'#000', fillStyle:'#000', globalAlpha:1, lineWidth:1, lineCap:'butt', font:'10px sans-serif',
  textAlign:'left', textBaseline:'top', shadowBlur:0, shadowColor:'#000',
  beginPath:()=>{curPath=[];},
  moveTo:(...a)=>{curPath.push(['m',...a]);},
  lineTo:(...a)=>{curPath.push(['l',...a]);},
  arc:(...a)=>{curPath.push(['a',...a]);arcs.push(a);},
  closePath:()=>{curPath.push(['c']);},
  stroke:()=>{strokes.push({path:curPath.slice(),style:ctxP.strokeStyle,alpha:ctxP.globalAlpha,lw:ctxP.lineWidth});},
  fill:()=>{fills.push({path:curPath.slice(),style:ctxP.fillStyle,alpha:ctxP.globalAlpha});},
  rotate:(...a)=>rots.push(a),
  translate:(...a)=>trans.push(a),
  setLineDash:(d)=>{},
  drawImage:(...a)=>imgCalls.push(a),
  save:()=>{styleStack.push([ctxP.strokeStyle,ctxP.fillStyle,ctxP.globalAlpha,ctxP.lineWidth]);},
  restore:()=>{const s=styleStack.pop();if(s){ctxP.strokeStyle=s[0];ctxP.fillStyle=s[1];ctxP.globalAlpha=s[2];ctxP.lineWidth=s[3];}},
},{get(t,p){if(p==='canvas')return canvas;if(p==='measureText')return()=>({width:10});if(!(p in t))t[p]=()=>({addColorStop(){},width:10});return t[p];},set(t,p,v){t[p]=v;return true;}});
global.document={getElementById:()=>canvas,addEventListener:(t,f)=>{H[t]=f;}};
global.window=global;global.addEventListener=(t,f)=>{H[t]=f;};
global.requestAnimationFrame=()=>1;
global.fetch=async()=>{throw new Error('offline');};
global.Image=class{set src(v){}get src(){return '';}};
const H={};

require('./teltnaug.js');
const results=[];
const ok=(name,cond,detail)=>results.push((cond?'PASS':'FAIL')+' '+name+(detail?' — '+detail:''));

const realNow=Date.now;
const atTime=(t,fn)=>{Date.now=()=>t;try{return fn();}finally{Date.now=realNow;}};
const T0=1000000;
const near=(a,b,eps)=>Math.abs(a-b)<(eps===undefined?0.005:eps);

globalThis.__build(1);
const cam=globalThis.__cam;
cam.x=0;cam.y=0;
const G=globalThis.__dbg();
G.state='play';
const p=G.player;
const PX=p.x, PY=p.y; // real spawn — never overridden (lineBlocked tests need real floor)
p.invuln=0;p.dead=false;p.hp=p.maxhp;p.lives=2;p.critCount=0;p.mods.lucky=0;
const CLS_COL=['#e8873a','#e86a9a','#57d07a','#7a8ae8','#ffd87a'];

const resetFx=()=>{G.parts.length=0;G.floaters.length=0;if(G.tfx)G.tfx.length=0;strokes.length=0;fills.length=0;arcs.length=0;rots.length=0;trans.length=0;};
const mkE=(o)=>Object.assign({x:PX+100,y:PY,r:11,hp:50,hpMax:50,type:'imp',hit:0,dead:false,shield:false,guard:0,face:Math.PI,expl:false,boss:false,final:false,pilfer:false,stunT:0,burrow:false,grounded:true,kbx:0,kby:0},o);
const partsCol=(c)=>G.parts.filter(q=>q.col===c);
const floatersTxt=()=>G.floaters.map(f=>f.txt);
const tfxKind=(k)=>(G.tfx||[]).filter(f=>f.kind===k);
const shake=()=>globalThis.__getShake();

// --- 1. plain hit: damage unchanged, contact sparks at the hit edge ---
resetFx();
let e=mkE({});G.enemies.push(e);
globalThis.__damageEnemy(e,10,1,{att:p});
ok('plain hit removes exactly 10 hp (FX never changes damage)',near(e.hp,40),'hp '+e.hp);
ok('contact sparks: exactly 3 warm shards',partsCol('#ffd8a0').length===3,'n '+partsCol('#ffd8a0').length);
{const s=partsCol('#ffd8a0')[0];
ok('sparks spawn at the contact edge facing the attacker',s&&near(s.x,e.x-(e.r+2))&&near(s.y,e.y),s&&s.x+','+s.y);}
{const s=partsCol('#ffd8a0')[0];
ok('spark life jitter stays within (0, 0.22]',s&&s.life>0&&s.life<=0.2201,'life '+(s&&s.life));}
ok('hit flash preserved (e.hit=0.12)',near(e.hit,0.12),'hit '+e.hit);
ok('knockback direction preserved (away from attacker)',e.kbx>0&&near(e.kby,0),'kbx '+e.kbx);

// --- 2. quiet hit (thorns): damage, zero sparks ---
resetFx();
globalThis.__damageEnemy(e,8,1,{quiet:true,att:p});
ok('quiet hit deals damage but draws no sparks',near(e.hp,32)&&partsCol('#ffd8a0').length===0,'hp '+e.hp+' sparks '+partsCol('#ffd8a0').length);

// --- 3. shield front: chip 0.2x, CLANG, 5 sparks skidding off the shield face ---
resetFx();
e=mkE({shield:true,guard:3,face:Math.PI,hp:50});G.enemies.push(e); // attacker at PX,PY -> face PI points at him
globalThis.__damageEnemy(e,10,1,{att:p});
ok('shielded front chips to exactly 0.2x (2 of 10)',near(e.hp,48),'hp '+e.hp);
ok('CLANG floater fires',floatersTxt().includes('CLANG!'),JSON.stringify(floatersTxt()));
ok('guard decrements 3->2',e.guard===2,'guard '+e.guard);
ok('shield impact: 5 blue sparks on the shield face toward the attacker',partsCol('#c8d8ff').length===5&&near(partsCol('#c8d8ff')[0].x,e.x-e.r)&&near(partsCol('#c8d8ff')[0].y,e.y),'n '+partsCol('#c8d8ff').length+' at '+partsCol('#c8d8ff')[0].x);
ok('contact sparks still land on a blocked hit (3)',partsCol('#ffd8a0').length===3,'n '+partsCol('#ffd8a0').length);

// --- 4. guard break: stun, shatter burst, shake, floater ---
resetFx();
e=mkE({shield:true,guard:1,face:Math.PI,hp:100});G.enemies.push(e);
globalThis.__damageEnemy(e,10,1,{att:p});
ok('guard break: guard hits 0 and the knight is stunned 3s',e.guard===0&&near(e.stunT,3),'guard '+e.guard+' stun '+e.stunT);
ok('GUARD BROKEN floater fires',floatersTxt().includes('GUARD BROKEN!'),JSON.stringify(floatersTxt()));
ok('shatter: 21 blue shards (5 clang + 16 shatter)',partsCol('#c8d8ff').length===21,'n '+partsCol('#c8d8ff').length);
ok('shatter: 8 gold shards',partsCol('#ffe870').length===8,'n '+partsCol('#ffe870').length);
ok('guard break shakes the screen (>=4)',shake()>=4,'shake '+shake());

// --- 5. shield side: bypassed, no chip, no FX spam beyond normal hit ---
resetFx();
e=mkE({shield:true,guard:3,face:Math.PI/2,hp:50});G.enemies.push(e); // shield faces up; attacker is east
globalThis.__damageEnemy(e,10,1,{att:p});
ok('side hits bypass the shield (full 10, no CLANG, guard intact)',near(e.hp,40)&&!floatersTxt().includes('CLANG!')&&e.guard===3&&partsCol('#c8d8ff').length===0,'hp '+e.hp+' guard '+e.guard);

// --- 6. crit: exactly 2x on the every-5th hit, gold burst + micro-shake ---
resetFx();
p.critCount=7; // every = max(5, 8 - lucky) = 8 with lucky pinned to 0
e=mkE({hp:100});G.enemies.push(e);
globalThis.__damageEnemy(e,10,1,{att:p,crit:true});
ok('every-8th hit crits for exactly 2x (20 of 10)',near(e.hp,80),'hp '+e.hp);
ok('CRIT floater shows the doubled damage',floatersTxt().some(t=>t==='CRIT -20'),JSON.stringify(floatersTxt()));
ok('crit burst: exactly 9 gold shards',partsCol('#ffce2a').length===9,'n '+partsCol('#ffce2a').length);
ok('crit micro-shake >= 2',shake()>=2,'shake '+shake());
p.critCount=0;

// --- 7. normal death: removal, bone ring + burst, hitstop preserved ---
resetFx();
e=mkE({hp:5});G.enemies.push(e);
const n0=G.enemies.length;
globalThis.__damageEnemy(e,10,1,{att:p});
ok('death removes the enemy from the world',G.enemies.length===n0-1&&!G.enemies.includes(e),'len '+G.enemies.length);
ok('death ring: bone-white shockwave for a normal enemy',tfxKind('ring').length===1&&tfxKind('ring')[0].col==='#e8e0c8',JSON.stringify((G.tfx||[]).map(f=>[f.kind,f.col])));
ok('death burst: exactly 10 bone shards',partsCol('#e8e0c8').length===10,'n '+partsCol('#e8e0c8').length);
ok('kill hitstop preserved (0.033)',near(G.hitStop||0,0.033),'hitStop '+G.hitStop);
ok('kill still pays gold + combo + xp (gameplay untouched)',p.gold>0&&p.combo>0&&p.xp>0,'gold '+p.gold+' combo '+p.combo+' xp '+p.xp);

// --- 8. ghost + boss death palettes ---
resetFx();
e=mkE({type:'ghost',hp:1});G.enemies.push(e);
globalThis.__damageEnemy(e,10,1,{att:p});
ok('ghost death: spectral-blue ring + burst',tfxKind('ring')[0].col==='#9ac8ff'&&partsCol('#9ac8ff').length===10,'ring '+tfxKind('ring')[0].col);
resetFx();
e=mkE({type:'dragon',boss:true,hp:1});G.enemies.push(e);
globalThis.__damageEnemy(e,10,1,{att:p});
ok('boss death ring is gold',tfxKind('ring')[0].col==='#ffd85a','ring '+tfxKind('ring')[0].col);
ok('boss death keeps shake 12 + guaranteed treasure',near(shake(),12)&&G.items.some(i=>i.type==='potion'),'shake '+shake());

// --- 9. imp chain-detonation: boom shockwave, damage/invuln unchanged ---
resetFx();G.enemies.length=0;
p.hp=p.maxhp;p.invuln=0;
e=mkE({x:PX+30,y:PY,expl:true,hp:1});G.enemies.push(e);
globalThis.__damageEnemy(e,10,1,{att:p});
ok('imp chain-detonation pushes a boom shockwave',tfxKind('boom').length===1&&tfxKind('boom')[0].col==='#ff8040',JSON.stringify((G.tfx||[]).map(f=>f.kind)));
ok('chain blast still deals exactly 12 to the nearby hero',near(p.hp,p.maxhp-12),'hp '+p.hp+' of '+p.maxhp);
ok('chain blast still sets 0.9s player invuln',near(p.invuln,0.9),'invuln '+p.invuln);
ok('chain shake >= 6',shake()>=6,'shake '+shake());
p.hp=p.maxhp;p.invuln=0;

// --- 10. bomb: blast ring, 26 embers, damage radius untouched ---
resetFx();G.enemies.length=0;
p.bombs=1;
e=mkE({x:PX+5,y:PY,hp:200});G.enemies.push(e);
globalThis.__bombAtPlayer(p);
ok('bomb consumes itself and rings the blast (amber ~96px)',p.bombs===0&&tfxKind('ring').length===1&&tfxKind('ring')[0].col==='#ffae42','bombs '+p.bombs);
ok('bomb fire: exactly 26 ember shards',partsCol('#ffae42').length+partsCol('#ff6a2a').length===26,'n '+(partsCol('#ffae42').length+partsCol('#ff6a2a').length));
ok('bomb still damages an enemy inside 70 (flat 60; mul only scales knockback)',near(e.hp,140),'hp '+e.hp);
ok('bomb shake is exactly 8',near(shake(),8),'shake '+shake());

// --- 11. hero down: red ring + class-colored burst, lives/shake preserved ---
resetFx();G.enemies.length=0;
p.hp=5;p.lives=2;p.invuln=0;p.dead=false;
globalThis.__damagePlayer(10,PX+10,PY,p);
ok('hero down pushes a red shockwave ring',tfxKind('ring').length===1&&tfxKind('ring')[0].col==='#ff5a3a',JSON.stringify((G.tfx||[]).map(f=>[f.kind,f.col])));
ok('hero down keeps the 24-shard class-colored burst',partsCol(CLS_COL[p.cls]).length===24,'n '+partsCol(CLS_COL[p.cls]).length);
ok('lives decrement preserved (2->1, still standing)',p.lives===1&&!p.dead,'lives '+p.lives);
ok('hero-down shake is exactly 10',near(shake(),10),'shake '+shake());
p.hp=p.maxhp;p.lives=2;

// --- 12. drawTfx boom lifecycle: double ring at half life, gone at 300ms ---
resetFx();
atTime(T0,()=>globalThis.__fxBoom(PX,PY,'#ff8040'));
{const b=(G.tfx||[])[0];
ok('fxBoom stamps kind/col/time',b&&b.kind==='boom'&&b.col==='#ff8040'&&b.t===T0,JSON.stringify(b));}
atTime(T0+150,()=>globalThis.__drawTfx());
ok('boom draws the double shockwave at half life (r 83 + 49)',arcs.length===2&&near(arcs[0][2],83)&&near(arcs[1][2],49),JSON.stringify(arcs.map(a=>a[2])));
ok('boom rings: outer a=0.35 lw=2.5, inner a=0.125 lw=2',strokes.length===2&&near(strokes[0].alpha,0.35)&&near(strokes[0].lw,2.5)&&near(strokes[1].alpha,0.125)&&near(strokes[1].lw,2),JSON.stringify(strokes.map(s=>[s.style,s.alpha,s.lw])));
strokes.length=0;arcs.length=0;
atTime(T0+300,()=>globalThis.__drawTfx());
ok('boom expires at exactly 300ms',(G.tfx||[]).length===0&&strokes.length===0,'tfx '+((G.tfx||[]).length)+' strokes '+strokes.length);

// --- 13. ring lifecycle: 12->96px over 340ms ---
resetFx();
(G.tfx=G.tfx||[]).push({kind:'ring',x:PX,y:PY,col:'#e8e0c8',t:T0});
atTime(T0+100,()=>globalThis.__drawTfx());
ok('ring grows 12->96 over 340ms (r=36.7 at 100ms)',arcs.length===1&&near(arcs[0][2],12+84*100/340,0.1),JSON.stringify(arcs.map(a=>a[2])));
ok('ring alpha follows (1-age)*0.55',strokes.length===1&&near(strokes[0].alpha,(1-100/340)*0.55,0.01),''+(strokes[0]&&strokes[0].alpha));
atTime(T0+340,()=>globalThis.__drawTfx());
ok('ring expires at 340ms',(G.tfx||[]).length===0,'tfx '+((G.tfx||[]).length));

// --- 14. fxSparks contract ---
resetFx();
globalThis.__fxSparks(10,20,7,100,'#ffffff',0.5,2);
ok('fxSparks pushes exactly n shards',G.parts.length===7,'n '+G.parts.length);
ok('shard life jitter within [0.6,1.0]x base life',G.parts.every(q=>q.life>=0.2999&&q.life<=0.5001),'lives '+G.parts.map(q=>q.life.toFixed(3)).join(','));
ok('shard col/size honored',G.parts.every(q=>q.col==='#ffffff'&&q.size===2),'bad shard');

// --- 15. snapshot purity: FX are host-local, never synced ---
resetFx();G.enemies.length=0;
e=mkE({hp:1});G.enemies.push(e);
globalThis.__damageEnemy(e,10,1,{att:p}); // produces a death ring + burst
ok('FX are alive in the world before the snapshot',G.parts.length>0&&(G.tfx||[]).length>0,'parts '+G.parts.length+' tfx '+(G.tfx||[]).length);
{const snap=globalThis.__buildSnap();
ok('snapshot never carries parts/tfx/floaters (host-local FX)',!('parts'in snap)&&!('tfx'in snap)&&!('floaters'in snap),Object.keys(snap).join(','));}

console.log(results.join('\n'));
console.log(results.every(r=>r.startsWith('PASS'))?'ALL_FX_TESTS_PASS':'FX_TESTS_FAILED');
if(!results.every(r=>r.startsWith('PASS')))process.exitCode=1;