// Phase 6 class-attack-arc probes: the drawn arc must span EXACTLY playerAttack's
// true hit width (c.arc*mods.arc*(1+0.25*(wTier-1))) at exactly c.range, per-class
// color/weight/flourish, sweeping leading edge, wizard staff-tip cast flash, blink
// suppression, and guest visibility (atkFx/ang/wTier/mods ride the player snapshot).
const fs=require('fs');
const H={};
const strokes=[], fills=[], arcs=[], rots=[], trans=[], dashes=[], imgCalls=[];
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
  setLineDash:(d)=>dashes.push(d),
  drawImage:(...a)=>imgCalls.push(a),
  save:()=>{styleStack.push([ctxP.strokeStyle,ctxP.fillStyle,ctxP.globalAlpha,ctxP.lineWidth]);},
  restore:()=>{const s=styleStack.pop();if(s){ctxP.strokeStyle=s[0];ctxP.fillStyle=s[1];ctxP.globalAlpha=s[2];ctxP.lineWidth=s[3];}},
},{get(t,p){if(p==='canvas')return canvas;if(p==='measureText')return()=>({width:10});if(!(p in t))t[p]=()=>({addColorStop(){},width:10});return t[p];},set(t,p,v){t[p]=v;return true;}});
global.document={getElementById:()=>canvas,addEventListener:(t,f)=>{H[t]=f;}};
global.window=global;global.addEventListener=(t,f)=>{H[t]=f;};
global.requestAnimationFrame=()=>1;
global.fetch=async()=>{throw new Error('offline');}; // ART fallback -> procedural bodies; arcs are procedural too
global.Image=class{set src(v){}get src(){return '';}};

require('./teltnaug.js');
const results=[];
const ok=(name,cond,detail)=>results.push((cond?'PASS':'FAIL')+' '+name+(detail?' — '+detail:''));

const realNow=Date.now;
const atTime=(t,fn)=>{Date.now=()=>t;try{return fn();}finally{Date.now=realNow;}};
const T0=1000000;

const reset=()=>{strokes.length=0;fills.length=0;arcs.length=0;rots.length=0;trans.length=0;dashes.length=0;imgCalls.length=0;};
const near=(a,b)=>Math.abs(a-b)<0.005;
const sha=(s)=>{const m=String(s).match(/rgba?\(([^)]+)\)/);return m?parseFloat(m[1].split(',')[3]||1):1;};
// zone arc: stroke whose path is a single arc at the recorded translate origin
// recorded path entries are ['a',x,y,r,start,end] (tag at [0]); arcs[] holds raw args [x,y,r,start,end]
const zone=(R)=>{const t=trans[trans.length-1]||[0,0];return strokes.find(s=>s.path.length===1&&s.path[0][0]==='a'&&near(s.path[0][3],R)&&near(s.path[0][1],0)&&near(s.path[0][2],0));};
const arcAt=(pred)=>arcs.find(pred);

globalThis.__build(1);
const cam=globalThis.__cam;
cam.x=0;cam.y=0;
const G=globalThis.__dbg();
const p=G.player;
p.invuln=0;p.cloakT=0;p.flyT=0;p.hurtFx=0;p.mana=100;p.x=0;p.y=0;
p.mods.arc=1;p.wTier=1;
const CLS_ARC=[2.4,0.9,1.1,null,2.8], CLS_RANGE=[28,30,26,0,26];
const CLS_RGB=['232,135,58','232,106,154','87,208,122','122,138,232','255,216,122'];
const CLS_LW=[4,2.5,2.5,null,5];

// --- Part A: per-class zone geometry at full swing (atkFx=0.13, ang=0) ---
for(const cls of [0,1,2,4]){
  reset();
  p.cls=cls;p.ang=0;p.atkFx=0.13;p.mods.arc=1;p.wTier=1;
  atTime(T0,()=>globalThis.__drawPlayer(p));
  const A=CLS_ARC[cls], R=CLS_RANGE[cls];
  const z=zone(R);
  ok('cls'+cls+' zone arc spans the TRUE hit width (A='+A+' at R='+R+')',z&&near(z.path[0][4],-A/2)&&near(z.path[0][5],A/2),z?JSON.stringify(z.path[0]):'no zone arc');
  ok('cls'+cls+' zone is class-colored at alpha 0.48',z&&z.style.indexOf('rgba('+CLS_RGB[cls]+',')===0&&near(sha(z.style),0.48),z&&z.style);
  ok('cls'+cls+' zone line weight is class-specific ('+CLS_LW[cls]+')',z&&near(z.lw,CLS_LW[cls]),z&&z.lw);
  ok('cls'+cls+' draws translated to the player origin',trans.length>=1&&trans.some(t=>typeof t[0]==='number'&&typeof t[1]==='number'),'trans '+JSON.stringify(trans));
  // leading edge: at at=1 sweep==a0 -> zero-width white arc at a0
  const lead=strokes.find(s=>s.path.length===1&&s.path[0][0]==='a'&&near(s.path[0][3],R)&&String(s.style).indexOf('rgba(255,255,255')===0);
  ok('cls'+cls+' white leading edge starts at a0 (sweep origin)',lead&&near(lead.path[0][4],-A/2)&&near(lead.path[0][5],-A/2),lead?JSON.stringify(lead.path[0]):'no edge');
  if(cls===0||cls===4){
    const echo=strokes.find(s=>s.path.length===1&&s.path[0][0]==='a'&&near(s.path[0][3],Math.max(6,R-7)));
    ok('cls'+cls+' heavy inner echo at R-7',echo&&near(echo.path[0][4],-A/2+0.15)&&near(echo.path[0][5],A/2-0.15),echo?JSON.stringify(echo.path[0]):'no echo');
  }
  if(cls===1){
    const flick=strokes.find(s=>s.path.length===1&&s.path[0][0]==='a'&&near(s.path[0][3],R+6));
    ok('cls1 valkyrie outer flick rides R+6',!!flick,'no flick');
  }
  if(cls===2){
    const tip=fills.find(f=>f.path.length===1&&f.path[0][0]==='a'&&near(f.path[0][3],4.5)&&String(f.style).indexOf('rgba(255,255,255')===0);
    ok('cls2 elf bright tip dot at the sweep origin',!!tip,'no tip dot');
    if(tip)ok('cls2 tip sits on the zone radius at angle a0',near(Math.hypot(tip.path[0][1],tip.path[0][2]),26)&&near(Math.atan2(tip.path[0][2],tip.path[0][1]),-A/2,0.01),JSON.stringify(tip.path[0]));
  }
}

// --- Part B: sweep motion + wTier/mods.arc scaling of the drawn width ---
{
  reset();
  p.cls=0;p.ang=0;p.atkFx=0.065;p.mods.arc=1;p.wTier=1; // at=0.5 -> sweep = a0+A/2 = 0
  atTime(T0,()=>globalThis.__drawPlayer(p));
  const lead=strokes.find(s=>s.path.length===1&&s.path[0][0]==='a'&&near(s.path[0][3],28)&&String(s.style).indexOf('rgba(255,255,255')===0);
  ok('leading edge sweeps to mid-arc at half life (edge ends at 0)',lead&&near(lead.path[0][5],0)&&near(lead.path[0][4],-0.4),lead?JSON.stringify(lead.path[0]):'no edge');
  const z=zone(28);
  ok('zone width is invariant during the sweep (full A still drawn)',z&&near(z.path[0][4],-1.2)&&near(z.path[0][5],1.2),z&&JSON.stringify(z.path[0]));
  ok('edge alpha rises as the swing completes (0.30+0.55*0.5)',lead&&near(sha(lead.style),0.575),lead&&lead.style);
}
{
  reset();
  p.cls=0;p.ang=0;p.atkFx=0.13;p.mods.arc=1;p.wTier=3; // A=2.4*1.5=3.6
  atTime(T0,()=>globalThis.__drawPlayer(p));
  const z=zone(28);
  ok('wTier 3 widens the drawn zone by 1.5x (span 3.6)',z&&near(z.path[0][5]-z.path[0][4],3.6),z&&JSON.stringify([z.path[0][4],z.path[0][5]]));
}
{
  reset();
  p.cls=1;p.ang=0;p.atkFx=0.13;p.mods.arc=1.3;p.wTier=1; // A=0.9*1.3=1.17
  atTime(T0,()=>globalThis.__drawPlayer(p));
  const z=zone(30);
  ok('WIDE SWING card (mods.arc 1.3) widens the drawn zone',z&&near(z.path[0][5]-z.path[0][4],1.17),z&&JSON.stringify([z.path[0][4],z.path[0][5]]));
}
{
  reset();
  p.cls=0;p.ang=Math.PI/2;p.atkFx=0.13;p.mods.arc=1;p.wTier=2; // A=2.4*1.25=3.0, centered on PI/2
  atTime(T0,()=>globalThis.__drawPlayer(p));
  const z=zone(28);
  ok('zone tracks p.ang (centered at PI/2)',z&&near(z.path[0][4],Math.PI/2-1.5)&&near(z.path[0][5],Math.PI/2+1.5),z&&JSON.stringify([z.path[0][4],z.path[0][5]]));
}

// --- Part C: wizard cast flash (no melee arc) ---
{
  reset();
  p.cls=3;p.ang=0;p.atkFx=0.13;p.mana=100;
  atTime(T0,()=>globalThis.__drawPlayer(p));
  // wizard's flash is screen-space (no translate in that branch) — derive origin from the staff stroke
  const staff=strokes.find(s=>s.path.length===2&&s.path[0][0]==='m'&&s.style==='#8a6a3a');
  const sx=staff?staff.path[0][1]:NaN, sy=staff?staff.path[0][2]:NaN;
  const flash=fills.find(f=>f.path.length===1&&f.path[0][0]==='a'&&near(f.path[0][3],11)&&String(f.style).indexOf('rgba(154,200,255')===0);
  ok('wizard casts a flash at the staff tip (origin+26,0 r=11)',flash&&near(flash.path[0][1],sx+26)&&near(flash.path[0][2],sy),flash?JSON.stringify(flash.path[0]):'no flash (staff origin '+sx+','+sy+')');
  ok('wizard flash alpha is 0.45 at full atkFx',flash&&near(sha(flash.style),0.45),flash&&flash.style);
  ok('wizard draws no class-colored melee zone',!strokes.some(s=>String(s.style).indexOf('rgba(122,138,232')===0),'melee zone leaked');
  reset();
  p.atkFx=0.065; // at=0.5 -> r=7.5, alpha 0.225
  atTime(T0,()=>globalThis.__drawPlayer(p));
  const f2=fills.find(f=>f.path.length===1&&f.path[0][0]==='a'&&near(f.path[0][3],7.5)&&String(f.style).indexOf('rgba(154,200,255')===0);
  ok('cast flash shrinks/fades with atkFx (r=7.5 a=0.225)',f2&&near(sha(f2.style),0.225),f2?JSON.stringify([f2.path[0][3],f2.style]):'no flash');
  reset();
  p.atkFx=0;
  atTime(T0,()=>globalThis.__drawPlayer(p));
  ok('atkFx=0 draws no cast flash',!fills.some(f=>String(f.style).indexOf('rgba(154,200,255')===0&&f.path[0]&&f.path[0][0]==='a'&&near(f.path[0][3],11)),'flash leaked');
}

// --- Part D: invulnerability blink suppresses the arc ---
{
  reset();
  p.cls=0;p.atkFx=0.13;p.invuln=2; // T0/90 floor is odd -> blink frame -> drawPlayer returns early
  atTime(T0,()=>globalThis.__drawPlayer(p));
  ok('blink frame draws no arc (early return before the arc block)',arcs.length===0,'arcs '+arcs.length);
  p.invuln=0;
}

// --- Part E: legacy generic arc is gone + guest visibility via snapshot ---
{
  reset();
  p.cls=2;p.ang=0;p.atkFx=0.13;p.mods.arc=1;p.wTier=1;
  atTime(T0,()=>globalThis.__drawPlayer(p));
  ok('legacy fixed white r=26 arc no longer exists',!strokes.some(s=>s.style==='rgba(255,255,255,.5)'),'legacy arc leaked');
  ok('elf zone color proves class tint replaced the white arc',strokes.some(s=>String(s.style).indexOf('rgba(87,208,122')===0),'no elf tint');
  // snapshot: guests receive everything the arc needs
  p.cls=0;p.ang=0.7;p.atkFx=0.13;p.wTier=2;p.mods.arc=1.3;
  const snap=globalThis.__buildSnap();
  const sp=snap.pl[0];
  ok('player snapshot carries the arc inputs (cls/ang/wTier/mods.arc/atkFx)',sp&&sp.cls===0&&near(sp.ang,0.7)&&sp.wTier===2&&near(sp.mods.arc,1.3)&&typeof sp.atkFx==='number'&&sp.atkFx>0,JSON.stringify(sp&&[sp.cls,sp.ang,sp.wTier,sp.mods&&sp.mods.arc,sp.atkFx]));
  p.wTier=1;p.mods.arc=1;p.ang=0;
}

// --- Part F: P2 gets class arcs too (drawPlayer(q) path) ---
{
  reset();
  const p2=Object.assign({},G.player,{cls:1,invuln:0,cloakT:0,flyT:0,hurtFx:0,ang:0,atkFx:0.13,dead:false});
  atTime(T0,()=>globalThis.__drawPlayer(p2));
  const z=zone(30);
  ok('P2 valkyrie draws her zone arc (R=30, A=0.9)',z&&near(z.path[0][4],-0.45)&&near(z.path[0][5],0.45),z?JSON.stringify(z.path[0]):'no zone');
}

// --- Part G: all arcs procedural (zero sprite draws) ---
{
  reset();
  for(const cls of [0,1,2,3,4]){p.cls=cls;p.atkFx=0.13;atTime(T0,()=>globalThis.__drawPlayer(p));}
  ok('attack arcs are procedural only (no drawImage)',imgCalls.length===0,'drawImage '+imgCalls.length);
}

console.log(results.join('\n'));
console.log(results.every(r=>r.startsWith('PASS'))?'ALL_ARC_TESTS_PASS':'ARC_TESTS_FAILED');
if(!results.every(r=>r.startsWith('PASS')))process.exitCode=1;