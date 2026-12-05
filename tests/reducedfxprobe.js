// Reduced-effects option (Phase 6 step 8): camera shake scales to 0.35x and particle bursts
// fade 2x faster while OPTS.reducedfx is on; default (off) behavior is untouched. Also pins the
// collision-legibility guarantee: shake is render-only (never displaces the simulation, HUD is
// drawn outside the shake restore) and the option is a plain settings row — not an assist — so it
// never flags the hiscore or scales score.
const store={};
global.localStorage={getItem:k=>store[k]??null,setItem:(k,v)=>{store[k]=String(v);},removeItem:k=>{delete store[k];}};
const H={},translations=[];
const canvas={width:960,height:624,style:{},getContext:()=>ctxP,addEventListener:(t,f)=>{H[t]=f;}};
const ctxP=new Proxy({canvas},{get(t,p){if(p==='canvas')return canvas;if(p==='translate')return(...a)=>{translations.push(a);};if(p==='measureText')return()=>({width:10});if(!(p in t))t[p]=(...a)=>({addColorStop(){},width:10});return t[p];},set(t,p,v){t[p]=v;return true;}});
global.document={getElementById:()=>canvas,addEventListener:(t,f)=>{H[t]=f;}};
global.window=global;global.addEventListener=(t,f)=>{H[t]=f;};
let rafCb=null;global.requestAnimationFrame=cb=>{rafCb=cb;return 1;};
require('./teltnaug.js');
const results=[];
const ok=(name,cond,detail)=>results.push((cond?'PASS':'FAIL')+' '+name+(detail?' — '+detail:''));
let t=0;const step=n=>{for(let i=0;i<n;i++){t+=16;const cb=rafCb;cb&&cb(t);}};
const down=k=>H.keydown({key:k,preventDefault(){}});

globalThis.__dbg().state='title';down('1');step(3);
const g=globalThis.__dbg(),p=g.player;
g.spawnT=999;
const maxShift=()=>{let m=0;for(const a of translations)m=Math.max(m,Math.abs(a[0]),Math.abs(a[1]));return m;};
const hurt=()=>{p.invuln=0;globalThis.__damagePlayer(1,p.x,p.y,p);}; // shake=6, player does not move (knockback origin = own position)

// --- A. default (reducedfx off): full camera shake amplitude ---
{
  ok('reducedfx defaults to off',globalThis.__opts().reducedfx===false,'value '+globalThis.__opts().reducedfx);
  hurt();
  g.hitStop=5;g.paused=true; // freeze shake decay (update early-returns) so amplitude is measurable
  translations.length=0;step(40);
  const full=maxShift();
  ok('full mode shakes at hurt amplitude (±3px band)',full>=1.5&&full<=3.1,'max |translate| '+full.toFixed(2));
  g.paused=false;g.hitStop=0;step(1);
}

// --- B. reduced mode: camera shake scales to 0.35x ---
{
  globalThis.__setOpt('reducedfx',true);
  ok('option flips on',globalThis.__opts().reducedfx===true);
  ok('option persists to storage',/"reducedfx":true/.test(store.teltnaug_opts_v1||''),store.teltnaug_opts_v1&&store.teltnaug_opts_v1.slice(0,60));
  hurt();
  g.hitStop=5;g.paused=true;
  translations.length=0;step(40);
  const red=maxShift();
  ok('reduced mode scales shake to ~0.35x (≤1.05px band)',red>=0.15&&red<=1.3,'max |translate| '+red.toFixed(2));
  g.paused=false;g.hitStop=0;step(1);
}

// --- C. shake is render-only: the simulation never moves with it ---
{
  hurt();
  ok('shake is active for the legibility check',globalThis.__getShake()>0,'shake '+globalThis.__getShake());
  const x0=p.x,y0=p.y;let moved=false,stillShaking=false;
  for(let i=0;i<15;i++){translations.length=0;step(1);if(p.x!==x0||p.y!==y0)moved=true;if(globalThis.__getShake()>0)stillShaking=true;}
  ok('player position is never displaced by camera shake',!moved,`start (${x0},${y0})`);
  ok('the frames were actually shaken while stationary',stillShaking,'shake decayed to '+globalThis.__getShake());
}

// --- D. reduced mode: particle bursts fade twice as fast ---
{
  const g2=globalThis.__dbg();
  g2.parts.push({x:-9999,y:-9999,vx:0,vy:0,life:0.5,col:'#fff',size:2}); // reducedfx ON
  step(20); // 0.32s at 2x decay = 0.64 > 0.5 life → gone
  ok('reduced mode clears a 0.5s-life burst within 20 frames',!g2.parts.some(q=>q.x===-9999),'parts left '+g2.parts.filter(q=>q.x===-9999).length);
  globalThis.__setOpt('reducedfx',false);
  g2.parts.push({x:-9999,y:-9999,vx:0,vy:0,life:0.5,col:'#fff',size:2});
  step(20);
  ok('normal mode keeps the same burst alive for 20 frames',g2.parts.some(q=>q.x===-9999&&(q.life>0&&q.life<0.2)),'life '+(g2.parts.find(q=>q.x===-9999)||{life:'gone'}).life);
  g2.parts=g2.parts.filter(q=>q.x!==-9999);
}

// --- E. option plumbing: settings row, score-neutral, survives reload ---
{
  const rows=globalThis.__optsRows;
  const row=rows.find(r=>r.id==='reducedfx');
  ok('options menu exposes a REDUCED EFFECTS row',!!row&&row.label==='REDUCED EFFECTS',row&&row.label);
  const assistIds=rows.filter(r=>r.assist).map(r=>r.id).sort().join(',');
  ok('reducedfx is NOT an assist row (no hiscore flag, no score scaling)',row&&!row.assist&&assistIds==='drain,gentle,noboss','assist rows: '+assistIds);
  globalThis.__setOpt('reducedfx',true);
  globalThis.__optsReload();
  ok('option survives an options reload from storage',globalThis.__opts().reducedfx===true);
  globalThis.__setOpt('reducedfx',false);
}

console.log(results.join('\n'));
console.log(results.every(r=>r.startsWith('PASS'))?'ALL_REDFX_TESTS_PASS':'REDFX_TESTS_FAILED');
if(!results.every(r=>r.startsWith('PASS')))process.exitCode=1;