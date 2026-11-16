// crash fuzz: long randomized paladin solo + co-op sessions; any throw in frame() surfaces with a stack
const H={};
const canvas={width:960,height:624,style:{},getContext:()=>ctxP,addEventListener:(t,f)=>{H[t]=f;}};
const ctxP=new Proxy({canvas},{get(t,p){if(p==='canvas')return canvas;if(p==='measureText')return()=>({width:10});if(!(p in t))t[p]=(...a)=>({addColorStop(){},width:10});return t[p];},set(t,p,v){t[p]=v;return true;}});
global.document={getElementById:()=>canvas,addEventListener:(t,f)=>{H[t]=f;}};
global.window=global;global.addEventListener=(t,f)=>{H[t]=f;};
let rafCb=null;global.requestAnimationFrame=cb=>{rafCb=cb;return 1;};
let store={};
global.localStorage={getItem:k=>store[k]??null,setItem:(k,v)=>{store[k]=String(v);},removeItem:k=>{delete store[k];}};
require('./teltnaug.js');
const g=()=>globalThis.__dbg();
let t=0, frames=0, errors=0;
const KEYS=['ArrowLeft','ArrowRight','ArrowUp','ArrowDown',' ','Shift','Enter','Escape','1','2','3','4','5','c','d','r','a','h','m','o','p','i','j','k','l','u','b','n','e'];
function frame(){
  t+=16; frames++;
  try{ rafCb&&rafCb(t); }
  catch(e){ errors++; console.log('THROW frame '+frames+' state='+(g()&&g().state)+' :: '+e.stack.split('\n').slice(0,4).join(' | ')); if(errors>3)process.exit(1); }
}
// drive inputs like a human: hold movement, mash attack, occasional menus
let seed=1;const rnd=()=>{seed=(seed*1103515245+12345)&0x7fffffff;return seed/0x7fffffff;};
const held=new Set();
function runSession(nFrames, cls){
  // arm co-op half the time
  if(rnd()<0.5){ if(!g().pendingP2){ /* title */ } }
  g().state='title';
  if(rnd()<0.5){ H.keydown({key:'c',preventDefault(){}}); H.keyup({key:'c',preventDefault(){}}); }
  H.keydown({key:String(cls),preventDefault(){}}); H.keyup({key:String(cls),preventDefault(){}});
  for(let i=0;i<nFrames;i++){
    frame();
    if(i%7===0){ // press/release a random key
      const k=KEYS[(rnd()*KEYS.length)|0];
      if(rnd()<0.6){ H.keydown({key:k,preventDefault(){}}); held.add(k); }
      else if(held.has(k)){ H.keyup({key:k,preventDefault(){}}); held.delete(k); }
    }
    if(i%23===0){ // sometimes join as P2 mid-run
      const gg=g();
      if(gg.pendingP2&&!gg.player2&&gg.state==='play'){ H.keydown({key:'Enter',preventDefault(){}}); H.keyup({key:'Enter',preventDefault(){}}); H.keydown({key:'5',preventDefault(){}}); H.keyup({key:'5',preventDefault(){}}); }
    }
    if(i%211===0){ // flood XP to force level-up card chains, incl. P2
      const gg=g();
      if(gg.player&&gg.state==='play'){gg.player.xp+=60;}
      if(gg.player2&&gg.state==='play'){gg.player2.xp+=60;}
    }
    if(i%97===0){ const gg=g(); if(gg.player&&gg.state==='play')gg.player.gold+=((rnd()*400)|0); }
  }
  for(const k of held){ H.keyup({key:k,preventDefault(){}}); held.delete(k); }
}
const CLS=[4,4,0,4,1,4,2,4,3,4]; // paladin-heavy
for(let s=0;s<CLS.length;s++){
  runSession(6000, CLS[s]); // ~100s of game time per session
  process.stdout.write('session '+s+' (class '+CLS[s]+') frames='+frames+' errors='+errors+'\n');
}
console.log(errors===0?'FUZZ_CLEAN frames='+frames:'FUZZ_HAD_ERRORS frames='+frames+' errors='+errors);
