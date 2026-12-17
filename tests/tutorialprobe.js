// tutorialprobe.js — P2-6 first-run tutorial: shows once on the first solo run (world frozen
// while reading), dismisses on any key / tap / pad button, persists tutorialSeen forever, and
// never interrupts online runs. This probe CLEARS the run_all escape hatch so it exercises the
// real first-run path (works standalone too — the flag is simply absent there).
delete process.env.TELTNAUG_NO_TUTORIAL;
const H={};
let RECT={left:0,top:0,width:960,height:624};
let MEDIA={matches:false};
const canvas={width:960,height:624,style:{},getContext:()=>ctxP,addEventListener:(t,f)=>{H[t]=f;},getBoundingClientRect:()=>RECT};
const TEXTS=[];
const ctxP=new Proxy({canvas},{get(t,p){if(p==='canvas')return canvas;if(p==='measureText')return()=>({width:10});if(p==='fillText')return(s,x,y)=>{TEXTS.push([String(s),typeof y==='number'?y:null]);};if(!(p in t))t[p]=(...a)=>({addColorStop(){},width:10});return t[p];},set(t,p,v){t[p]=v;return true;}});
global.document={getElementById:()=>canvas,addEventListener:(t,f)=>{H[t]=f;}};
global.window=global;global.addEventListener=(t,f)=>{H[t]=f;};
global.innerWidth=1200;global.innerHeight=800;
let rafCb=null;global.requestAnimationFrame=cb=>{rafCb=cb;return 1;};
let store={};
global.localStorage={getItem:k=>store[k]??null,setItem:(k,v)=>{store[k]=String(v);},removeItem:k=>{delete store[k];}};
global.matchMedia=q=>({matches:/coarse/.test(q)?MEDIA.matches:false});
let PADS=[];
Object.defineProperty(global,'navigator',{value:{getGamepads:()=>PADS},writable:true,configurable:true});
require('./teltnaug.js');
const g=()=>globalThis.__dbg(), N=()=>globalThis.__net(), O=()=>globalThis.__opts();
const results=[];
const ok=(name,cond,detail)=>results.push((cond?'PASS':'FAIL')+' '+name+(detail?' — detail: '+detail:''));
let t=0;const step=n=>{for(let i=0;i<n;i++){t+=16;const cb=rafCb;cb&&cb(t);}};
const down=k=>H.keydown({key:k,preventDefault(){}}), up=k=>H.keyup({key:k,preventDefault(){}});
const press=k=>{down(k);up(k);};
const tt=(id,x,y)=>({identifier:id,clientX:x,clientY:y});
const Tstart=(...ts)=>H.touchstart&&H.touchstart({preventDefault(){},changedTouches:ts,touches:ts});
const freshOpts=()=>{globalThis.__optsReset();N().role='';g().dailyMode=false;g().rushMode=false;};
const beginRun=()=>{freshOpts();g().state='title';step(2);press('1');step(2);return g();};

// 1) first solo run: tutorial up, world frozen
{
  const G=beginRun();
  ok('first run shows the tutorial',G.tut===true&&G.paused===true,'tut='+G.tut+' paused='+G.paused);
  ok('run is live behind the overlay',G.state==='play','state='+G.state);
  const hp0=G.player.hp; step(60); // ~1s of frames: drain must NOT tick while reading
  ok('world frozen while tutorial is up',G.player.hp===hp0,'hp '+hp0+' -> '+G.player.hp);
}
// 2) the overlay teaches the real bindings + the objective loop
{
  TEXTS.length=0; step(1);
  const has=s=>TEXTS.some(([x])=>x.includes(s));
  ok('tutorial title drawn',has('HOW TO PLAY'),'');
  ok('tutorial shows the bound attack key',has('ATTACK  SPACE'),'');
  ok('tutorial shows the objective loop',has('KEYS OPEN GILDED DOORS'),'');
  ok('tutorial shows the drain warning',has('LIFE DRAINS'),'');
  ok('dismiss prompt drawn',has('PRESS ANY KEY TO DESCEND'),'');
}
// 3) any key dismisses; tutorialSeen persists; the run resumes
{
  const G=g();
  press('x');
  ok('any key dismisses the tutorial',G.tut===false&&G.paused===false,'tut='+G.tut+' paused='+G.paused);
  ok('tutorialSeen set on dismiss',O().tutorialSeen===true,'');
  globalThis.__optsReload();
  ok('tutorialSeen survives reload',O().tutorialSeen===true,'');
  const inv0=G.player.invuln; step(30); // invuln ticks down only while the sim runs
  ok('run resumes after dismiss (sim ticks)',G.player.invuln<inv0,'invuln '+inv0.toFixed(2)+' -> '+G.player.invuln.toFixed(2));
}
// 4) second run: no tutorial (same profile — tutorialSeen persists; deliberately NO opts reset)
{
  g().state='title'; step(2); press('1'); step(2);
  ok('second run skips the tutorial',!g().tut&&!g().paused,'tut='+g().tut+' paused='+g().paused);
}
// 5) touch path: a tap dismisses like any other input
{
  const G=beginRun();
  ok('tutorial up again after opts reset',G.tut===true,'');
  globalThis.__setOpt('touch','on'); MEDIA.matches=true;
  Tstart(tt(1,480,300));
  ok('tap dismisses the tutorial',G.tut===false&&G.paused===false,'tut='+G.tut+' paused='+G.paused);
  globalThis.__setOpt('touch','auto'); MEDIA.matches=false;
}
// 6) pad path: any button dismisses
{
  const G=beginRun();
  ok('tutorial up for pad test',G.tut===true,'');
  PADS=[{connected:true,axes:[0,0],buttons:Array.from({length:16},()=>({pressed:false,value:0}))}];
  PADS[0].buttons[0].pressed=true; // A
  step(2);
  ok('pad button dismisses the tutorial',G.tut===false&&G.paused===false,'tut='+G.tut+' paused='+G.paused);
  PADS[0].buttons[0].pressed=false; step(1); PADS=[];
}
// 7) online runs never show it (room prompts are the onboarding there)
{
  freshOpts(); N().role='host';
  g().state='title'; step(2); press('1'); step(2);
  ok('online host run skips the tutorial',!g().tut&&!g().paused,'tut='+g().tut);
  N().role='';
}
// 8) boss rush first run also gets it (same first-run contract)
{
  freshOpts(); g().rushMode=true;
  g().state='title'; step(2); press('1'); step(2);
  ok('rush first run shows the tutorial',g().tut===true&&g().paused===true,'tut='+g().tut);
  press(' '); step(1);
  ok('rush tutorial dismisses',!g().tut&&!g().paused,'');
  g().rushMode=false;
}
console.log(results.join('\n'));
console.log(results.every(r=>r.startsWith('PASS'))?'ALL_TUTORIAL_TESTS_PASS':'ALL_TUTORIAL_TESTS_FAILED');
process.exit(results.every(r=>r.startsWith('PASS'))?0:1);