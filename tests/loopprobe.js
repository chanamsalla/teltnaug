// freeze-proofing regression: a mid-frame canvas exception must NOT kill the rAF loop
const H={};
let callCount=0, throwOn=3; // make the canvas throw once, on the 3rd draw
const canvas={width:960,height:624,style:{},getContext:()=>ctxP,addEventListener:(t,f)=>{H[t]=f;}};
const base={};
const ctxP=new Proxy({canvas},{get(t,p){
  if(p==='canvas')return canvas;
  if(p==='measureText')return()=>({width:10});
  if(!(p in t))t[p]=(...a)=>{ callCount++; if(callCount===throwOn) throw new TypeError('simulated browser canvas error'); return {addColorStop(){},width:10}; };
  return t[p];
},set(t,p,v){t[p]=v;return true;}});
global.document={getElementById:()=>canvas,addEventListener:(t,f)=>{H[t]=f;}};
global.window=global;global.addEventListener=(t,f)=>{H[t]=f;};
let rafCb=null;global.requestAnimationFrame=cb=>{rafCb=cb;return 1;};
let store={};
global.localStorage={getItem:k=>store[k]??null,setItem:(k,v)=>{store[k]=String(v);},removeItem:k=>{delete store[k];}};
require('./gauntlet.js');
const g=()=>globalThis.__dbg();
const results=[];
const ok=(name,cond,detail)=>{results.push((cond?'PASS':'FAIL')+' '+name+(detail?' — '+detail:''));};

// start a paladin run so update() does real work every frame (unlock paladin first: it's gated by souls)
let t=0; const frame=()=>{t+=16; rafCb(t);};
globalThis.__setSouls(100); globalThis.__buy('paladin');
g().state='title'; H.keydown({key:'5',preventDefault(){}}); H.keyup({key:'5',preventDefault(){}});
frame();
ok('paladin run actually started', g().state==='play'&&g().player.cls===4, 'state='+g().state+' cls='+(g().player&&g().player.cls));
// The loop reschedules at the TOP of frame(), so rafCb stays valid even across a throw.
let survived=true, framesAfterThrow=0;
try{
  for(let i=0;i<40;i++){ frame(); if(callCount>throwOn) framesAfterThrow++; }
}catch(e){ survived=false; }
ok('loop did not throw out to the caller (error caught inside frame)', survived, 'survived='+survived);
ok('rAF loop kept rescheduling after the error', framesAfterThrow>10, 'frames after throw='+framesAfterThrow);
ok('error was recorded (not silently swallowed)', (globalThis.__gErr||window.__gErr)>=1, '__gErr='+(window.__gErr));
ok('game state still advancing (not frozen)', g().state==='play'||g().state==='cards'||g().state==='over', 'state='+g().state);
console.log(results.join('\n'));
console.log(results.every(r=>r.startsWith('PASS'))?'ALL_LOOP_TESTS_PASS':'LOOP_FROOF_FAIL');
