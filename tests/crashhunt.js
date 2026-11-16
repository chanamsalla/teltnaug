// Force every game state + draw it + step update, catching the throw that would kill the rAF loop.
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
let t=0;const frame=()=>{t+=16;rafCb(t);};
const down=k=>H.keydown({key:k,preventDefault(){}}), up=k=>H.keyup({key:k,preventDefault(){}});

function tryState(name,fn){
  try{ fn(); frame(); console.log('OK   '+name); }
  catch(e){ console.log('THROW '+name+' :: '+e.stack.split('\n').slice(0,3).join(' | ')); }
}

// title + every menu, fresh
for(const st of ['title','scores','opts','merchant','ach','entry','win','over']){
  tryState('state='+st,()=>{ g().state=st; if(st==='opts'){g().optSel=0;g().optCap=false;} });
}
// opts navigation to each row (optSel across all rows), incl optCap
tryState('opts rows',()=>{ g().state='opts'; g().optCap=false;
  for(let i=0;i<8;i++){ g().optSel=i%6; frame(); } });
tryState('opts capture',()=>{ g().state='opts'; g().optCap=true; g().optSel=0; frame(); });

// fresh paladin run, step a lot with menus interleaved
tryState('paladin run 3000f',()=>{ g().state='title'; down('5'); up('5'); for(let i=0;i<3000;i++) frame(); });

// NaN injection: position NaN, then draw+update (camera transform would throw or poison)
tryState('NaN pos',()=>{ g().state='play'; g().player.x=NaN; frame(); });
tryState('NaN pos2',()=>{ g().player.x=100; g().player.y=Infinity; frame(); });
// co-op then NaN P2
tryState('coop NaN P2',()=>{ g().state='title'; down('c');up('c'); down('5');up('5'); frame();
  down('Enter');up('Enter'); down('5');up('5'); frame(); g().player2.x=NaN; frame(); });
console.log('done');
