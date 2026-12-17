// Crash surface (P1-6): transient frame errors stay a recovered banner; N consecutive broken
// frames escalate to an explicit crash screen instead of a silent freeze. The loop must stay
// alive throughout (rAF reschedules first), and a clean frame must break the streak.
const H={};
const canvas={width:960,height:624,style:{},getContext:()=>ctxP,addEventListener:(t,f)=>{H[t]=f;}};
const ctxP=new Proxy({canvas},{get(t,p){if(p==='canvas')return canvas;if(p==='measureText')return()=>({width:10});if(!(p in t))t[p]=(...a)=>({addColorStop(){},width:10});return t[p];},set(t,p,v){t[p]=v;return true;}});
global.document={getElementById:()=>canvas,addEventListener:(t,f)=>{H[t]=f;}};
global.window=global;global.addEventListener=(t,f)=>{H[t]=f;};
let rafCb=null;global.requestAnimationFrame=cb=>{rafCb=cb;return 1;};
const store={};
global.localStorage={getItem:k=>(k in store)?store[k]:null,setItem:(k,v)=>{store[k]=String(v);},removeItem:k=>{delete store[k];}};
require('./teltnaug.js');
const g=()=>globalThis.__dbg();
let t=0;const step=n=>{for(let i=0;i<n;i++){t+=16;const cb=rafCb;cb&&cb(t);}};
const results=[];
const ok=(name,cond,detail)=>{results.push((cond?'PASS':'FAIL')+' '+name+(detail?' — '+detail:''));};
step(3);

// start a real run so the world exists, then break it: player=null makes update AND draw throw
// every frame (both dereference G.player) — a persistent error, exactly what P1-6 is about.
H.keydown({key:'1',preventDefault(){}});step(3);
ok('run started', g().state==='play', 'state='+g().state);
const thr=globalThis.__cfg.crash.errThreshold;
ok('crash threshold configured', typeof thr==='number'&&thr>0, 'thr='+thr);

// 1. below the threshold: errors are counted and surfaced, but the game keeps its state
g().player=null;
const e0=window.__gErr||0;
step(3);
ok('frame errors counted', (window.__gErr||0)>=e0+3, 'err '+e0+'->'+window.__gErr);
ok('streak counted', (window.__gErrStreak||0)>=3, 'streak='+window.__gErrStreak);
ok('error message captured', typeof window.__gErrMsg==='string'&&window.__gErrMsg.length>0, 'msg='+window.__gErrMsg);
ok('state survives transient errors (no premature crash)', g().state==='play', 'state='+g().state);

// 2. a clean frame breaks the streak
g().state='title';
H.keydown({key:'1',preventDefault(){}});step(3); // fresh run repairs the world
ok('clean frame resets the streak', window.__gErrStreak===0, 'streak='+window.__gErrStreak);
ok('clean frame keeps counting total errors', (window.__gErr||0)>=e0+3, 'err='+window.__gErr);

// 3. persistent breakage escalates to the crash screen
g().player=null;
step(thr+2);
ok('persistent errors escalate to crash state', g().state==='crash', 'state='+g().state);
ok('crash message captured', typeof g().crashMsg==='string'&&g().crashMsg.length>0, 'msg='+g().crashMsg);

// 4. the loop is alive: rAF still rescheduled, and the crash screen itself draws cleanly, so
//    the error count stops growing ('crash' is not a WORLD_STATE — the broken world stays frozen)
const e1=window.__gErr;
step(5);
ok('loop stays alive after crash', typeof rafCb==='function', '');
ok('crash screen draws without throwing (errors stop)', (window.__gErr||0)===e1, 'err '+e1+'->'+window.__gErr);
ok('world frozen in crash state', g().state==='crash'&&g().level===1, 'state='+g().state+' level='+g().level);

// 5. crash is terminal by design: clean frames reset the streak but do not silently resume a
//    broken world — reload is the documented exit.
step(3);
ok('crash state is stable across clean frames', g().state==='crash', 'state='+g().state);

console.log(results.join('\n'));
console.log(results.every(r=>r.startsWith('PASS'))?'ALL_CRASH_SURFACE_PASS':'CRASH_SURFACE_FAILED');
if(!results.every(r=>r.startsWith('PASS')))process.exitCode=1;