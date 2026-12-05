// Phase 6 low-health feedback probe: the edge-only vignette (screen center must
// stay transparent — non-obstruction proof via the gradient's clear inner stop),
// the <=12% critical band (faster/darker pulse + rim), the state gate, and the
// alpha-only HP-bar flash for P1 and P2 (geometry must never move). G.lowHp is
// pinned as the synced gate (snapshot key 'low').
const store={};
global.localStorage={getItem:k=>store[k]??null,setItem:(k,v)=>{store[k]=String(v);},removeItem:k=>{delete store[k];}};
const rects=[],srects=[],gradients=[],fills=[],strokes=[],arcs=[];
const canvas={width:960,height:624,style:{},getContext:()=>ctxP,addEventListener:()=>{},getBoundingClientRect:()=>({left:0,top:0,width:960,height:624})};
const styleStack=[];
const ctxP=new Proxy({canvas,
  strokeStyle:'#000',fillStyle:'#000',globalAlpha:1,lineWidth:1,lineCap:'butt',font:'10px sans-serif',textAlign:'left',textBaseline:'top',shadowBlur:0,shadowColor:'#000',
  beginPath:()=>{},moveTo:()=>{},lineTo:()=>{},arc:(...a)=>arcs.push(a),closePath:()=>{},
  fillRect:(...a)=>rects.push({a:a.slice(),style:ctxP.fillStyle,alpha:ctxP.globalAlpha}),
  strokeRect:(...a)=>srects.push({a:a.slice(),style:ctxP.strokeStyle,alpha:ctxP.globalAlpha,lw:ctxP.lineWidth}),
  clearRect:()=>{},
  stroke:()=>strokes.push({style:ctxP.strokeStyle,alpha:ctxP.globalAlpha,lw:ctxP.lineWidth}),
  fill:()=>fills.push({style:ctxP.fillStyle,alpha:ctxP.globalAlpha}),
  rotate:()=>{},translate:()=>{},scale:()=>{},setLineDash:()=>{},drawImage:()=>{},
  fillText:()=>{},strokeText:()=>{},measureText:()=>({width:10}),
  createRadialGradient:(...g)=>{const gr={geom:g.slice(),stops:[],addColorStop(o,c){gr.stops.push([o,c]);}};gradients.push(gr);return gr;},
  createLinearGradient:function(){return this.createRadialGradient(0,0,0,0,0,1);},
  save:()=>{styleStack.push([ctxP.strokeStyle,ctxP.fillStyle,ctxP.globalAlpha,ctxP.lineWidth]);},
  restore:()=>{const s=styleStack.pop();if(s){ctxP.strokeStyle=s[0];ctxP.fillStyle=s[1];ctxP.globalAlpha=s[2];ctxP.lineWidth=s[3];}},
},{get(t,p){if(p==='canvas')return canvas;if(!(p in t))t[p]=()=>({addColorStop(){}});return t[p];},set(t,p,v){t[p]=v;return true;}});
global.document={getElementById:()=>canvas,addEventListener:()=>{}};
global.window=global;global.addEventListener=()=>{};
global.requestAnimationFrame=()=>1;
global.fetch=async()=>{throw new Error('offline');};
global.Image=class{set src(v){}get src(){return '';}};

require('./teltnaug.js');
const results=[];
const ok=(name,cond,detail)=>results.push((cond?'PASS':'FAIL')+' '+name+(detail?' — '+detail:''));
const realNow=Date.now;
const atTime=(t,fn)=>{Date.now=()=>t;try{return fn();}finally{Date.now=realNow;}};
const T0=1000000;
const near=(a,b,eps)=>Math.abs(a-b)<(eps===undefined?0.005:eps);

globalThis.__build(1);
const G=globalThis.__dbg();
G.state='play';
const p=G.player;
const VW=960,HW=48,VH=624-48;
const reset=()=>{rects.length=0;srects.length=0;gradients.length=0;fills.length=0;strokes.length=0;arcs.length=0;};
const vign=()=>{reset();globalThis.__drawLowHpVignette();};
const outerAlpha=(gr)=>{const s=gr.stops[gr.stops.length-1][1];const m=/rgba\(170,10,10,([\d.]+)\)/.exec(s);return m?parseFloat(m[1]):null;};

// --- 1. gated off: no vignette at all when G.lowHp is false ---
G.lowHp=false;p.hp=p.maxhp;
vign();
ok('no vignette when the synced low-HP flag is false',rects.length===0&&gradients.length===0,'rects '+rects.length);

// --- 2. gated off outside play state ---
G.lowHp=true;G.state='dead';
vign();
ok('no vignette outside play state (even with the flag set)',rects.length===0,'rects '+rects.length);
G.state='play';

// --- 3. normal low band (ratio <= 25%): edge-only pulse, center stays clear ---
p.hp=p.maxhp*0.2;
atTime(T0,()=>vign());
const g1=gradients[0];
ok('vignette covers exactly the play viewport (0,HW,VW,VH)',rects.length===1&&rects[0].a[0]===0&&rects[0].a[1]===HW&&rects[0].a[2]===VW&&rects[0].a[3]===VH,JSON.stringify(rects[0]&&rects[0].a));
ok('center is transparent: inner gradient stop is fully clear',g1&&g1.stops[0][1]==='rgba(0,0,0,0)',JSON.stringify(g1&&g1.stops[0]));
{const a=outerAlpha(g1);ok('outer edge alpha pulses within [0.06, 0.26]',a!==null&&a>=0.06&&a<=0.26,'alpha '+a);}
ok('no critical rim above 12% HP',srects.length===0,'rims '+srects.length);
{
  const a2=(()=>{atTime(T0+100,()=>vign());return outerAlpha(gradients[0]);})();
  ok('pulse animates over time (alpha differs at +100ms)',a2!==null&&a2!==outerAlpha(g1),a2+' vs '+outerAlpha(g1));
}

// --- 4. critical band (ratio <= 12%): darker/faster pulse + inner rim ---
p.hp=p.maxhp*0.08;
atTime(T0,()=>vign());
{const a=outerAlpha(gradients[0]);ok('critical vignette deepens (alpha up to 0.36)',a!==null&&a>0.12&&a<=0.36,'alpha '+a);}
ok('critical rim drawn at the play-viewport inset',srects.length===1&&srects[0].a[0]===2.5&&srects[0].a[1]===HW+2.5&&srects[0].a[2]===VW-5&&srects[0].a[3]===VH-5,JSON.stringify(srects[0]&&srects[0].a));
{const m=/rgba\(255,40,40,([\d.]+)\)/.exec(String(srects[0].style));const ra=m?parseFloat(m[1]):null; // rim alpha lives in the strokeStyle rgba, not globalAlpha
ok('rim alpha oscillates within [0.10, 0.50]',ra!==null&&ra>=0.10&&ra<=0.50,'alpha '+ra);}
ok('rim is thin red (lw 3, rgba(255,40,40))',near(srects[0].lw,3)&&String(srects[0].style).startsWith('rgba(255,40,40'),srects[0].style);

// --- 5. HP-bar flash: P1 ---
const barFill=()=>rects.find(r=>r.a[1]===16&&r.a[3]===16);
G.lowHp=true;
p.hp=p.maxhp*0.6;
atTime(T0,()=>{reset();globalThis.__drawHUD();});
{const b=barFill();
ok('healthy bar: solid green, alpha 1 (no flash)',b&&b.style==='#3ac84a'&&b.alpha===1,JSON.stringify(b&&[b.style,b.alpha]));}
p.hp=p.maxhp*0.2;
atTime(T0,()=>{reset();globalThis.__drawHUD();});
const b1=barFill();
atTime(T0+100,()=>{reset();globalThis.__drawHUD();});
const b2=barFill();
ok('low bar (<=25%): red fill, alpha-only flash within (0.72, 1.0]',b1&&b1.style==='#e83a3a'&&b1.alpha>0.72&&b1.alpha<=1,JSON.stringify(b1&&[b1.style,b1.alpha]));
ok('flash animates (+100ms alpha differs)',b2&&b2.alpha!==b1.alpha,(b1&&b1.alpha)+' vs '+(b2&&b2.alpha));
ok('flash never moves the bar geometry (same x/y/w/h)',b1&&b2&&b1.a[0]===b2.a[0]&&b1.a[1]===b2.a[1]&&near(b1.a[2],b2.a[2]),JSON.stringify([b1&&b1.a,b2&&b2.a]));
ok('bar width still tracks HP exactly (176*0.2)',b1&&near(b1.a[2],176*0.2,0.01),'w '+ (b1&&b1.a[2]));
p.hp=0;
atTime(T0,()=>{reset();globalThis.__drawHUD();});
{const b=barFill();ok('downed bar (hp 0): no flash (alpha 1)',b&&b.alpha===1,'alpha '+(b&&b.alpha));}

// --- 6. HP-bar flash: P2 ---
G.player2={cls:1,hp:20,maxhp:100,lives:1,dead:false};
const p2Fill=()=>rects.find(r=>r.a[1]===54&&r.a[3]===10);
atTime(T0,()=>{reset();globalThis.__drawHUD();});
const q1=p2Fill();
atTime(T0+100,()=>{reset();globalThis.__drawHUD();});
const q2=p2Fill();
ok('P2 low bar flashes red, alpha-only',q1&&q1.style==='#e83a3a'&&q1.alpha>0.72&&q1.alpha<=1&&q2&&q2.alpha!==q1.alpha,JSON.stringify([q1&&q1.alpha,q2&&q2.alpha]));
G.player2.dead=true;
atTime(T0,()=>{reset();globalThis.__drawHUD();});
{const q=p2Fill();ok('P2 downed: gray, no flash',q&&q.style==='#4a4a56'&&q.alpha===1,JSON.stringify(q&&[q.style,q.alpha]));}
G.player2=null;

// --- 7. synced gate: snapshot carries the low-HP flag for guests ---
G.lowHp=true;p.hp=p.maxhp*0.2;
{const snap=globalThis.__buildSnap();
ok('snapshot exposes low=true while the host is low (guests see the same vignette gate)',snap.low===true,'low '+snap.low);}
G.lowHp=false;p.hp=p.maxhp;
{const snap=globalThis.__buildSnap();
ok('snapshot exposes low=false when healthy',snap.low===false,'low '+snap.low);}

console.log(results.join('\n'));
console.log(results.every(r=>r.startsWith('PASS'))?'ALL_LOWHP_TESTS_PASS':'LOWHP_TESTS_FAILED');
if(!results.every(r=>r.startsWith('PASS')))process.exitCode=1;