// Procedural music + mute: guards, step advance, escalation, persistence (Task 22)
const H={};
const canvas={width:960,height:624,style:{},getContext:()=>ctxP,addEventListener:(t,f)=>{H[t]=f;}};
const ctxP=new Proxy({canvas},{get(t,p){if(p==='canvas')return canvas;if(p==='measureText')return()=>({width:10});if(!(p in t))t[p]=(...a)=>({addColorStop(){},width:10});return t[p];},set(t,p,v){t[p]=v;return true;}});
global.document={getElementById:()=>canvas,addEventListener:(t,f)=>{H[t]=f;}};
global.window=global;global.addEventListener=(t,f)=>{H[t]=f;};
let rafCb=null;global.requestAnimationFrame=cb=>{rafCb=cb;return 1;};
let store={};
global.localStorage={getItem:k=>store[k]??null,setItem:(k,v)=>{store[k]=String(v);},removeItem:k=>{delete store[k];}};
// fake WebAudio: every oscillator creation is one audible event
let oscCount=0;
global.window.AudioContext=class{
  constructor(){}
  createOscillator(){oscCount++;return{type:'',frequency:{setValueAtTime(){},exponentialRampToValueAtTime(){}},connect(){},start(){},stop(){}};}
  createGain(){return{gain:{setValueAtTime(){},exponentialRampToValueAtTime(){}},connect(){}};}
  get destination(){return{};}
  get currentTime(){return 0;}
};
require('./teltnaug.js');
let t=0;const step=n=>{for(let i=0;i<n;i++){t+=16;const cb=rafCb;cb&&cb(t);}};
const down=k=>H.keydown({key:k,preventDefault(){}}), up=k=>H.keyup({key:k,preventDefault(){}});
const results=[];
const ok=(name,cond,detail)=>{results.push((cond?'PASS':'FAIL')+' '+name+(detail?' — '+detail:''));};
const M=globalThis.__music;
function play(){ globalThis.__dbg().state='title'; down('1'); step(3); const g=globalThis.__dbg(); g.spawnT=9e9; g.enemies=[]; return g; }

// 1. sequencer advances while playing
{
  globalThis.__toggleMute&&0; // no-op keep exports referenced
  if(globalThis.__muted())globalThis.__toggleMute();
  const g=play();
  M.step=0; M.t=0;
  step(120);
  ok('music step counter advances', M.step>2, 'steps in ~2s: '+M.step);
}
// 2. MUTED silences everything (oscillator events stop)
{
  const g=play();
  let c0=oscCount; step(120); const heardUnmuted=oscCount-c0;
  globalThis.__toggleMute(); // mute
  c0=oscCount; step(120); const heardMuted=oscCount-c0;
  ok('mute silences all audio', heardUnmuted>0&&heardMuted===0, 'unmuted events:'+heardUnmuted+' muted:'+heardMuted);
  ok('MUTED flag readable', globalThis.__muted()===true, 'muted='+globalThis.__muted());
}
// 3. sequencer frozen while muted, resumes after
{
  const g=play();
  const s0=M.step; step(120);
  ok('sequencer frozen while muted', M.step===s0, 'step '+s0+'->'+M.step);
  globalThis.__toggleMute(); // unmute
  step(120);
  ok('sequencer resumes after unmute', M.step>s0, 'step '+s0+'->'+M.step);
}
// 4. threat escalates tempo: 10 enemies beat faster than 0
{
  let g=play(); g.enemies=[];
  M.step=0; M.t=0; step(100); const slow=M.step;
  g=play();
  for(let i=0;i<10;i++)g.enemies.push({x:g.player.x+200,y:g.player.y,type:'ghost',r:9,hp:1,spd:0,dmg:0,shoot:false,sc:99,wx:0,wt:9,tpCd:0,kbx:0,kby:0,hit:0,status:{}});
  M.step=0; M.t=0; step(100); const fast=M.step;
  ok('escalating tempo with threat', fast>slow, 'quiet:'+slow+' busy:'+fast);
}
// 5. N hotkey toggles mute on any screen incl. title
{
  globalThis.__dbg().state='title';
  const m0=globalThis.__muted();
  down('n'); up('n');
  ok('N toggles mute at title', globalThis.__muted()!==m0, 'muted='+globalThis.__muted());
  down('n'); up('n');
  ok('N toggles back', globalThis.__muted()===m0, 'muted='+globalThis.__muted());
}
// 6. mute persists across reload
{
  globalThis.__toggleMute();
  globalThis.__muteReload();
  ok('mute persists', globalThis.__muted()===true, 'muted='+globalThis.__muted());
  globalThis.__toggleMute(); // back off for other suites
}
// 7. no AudioContext at all: frames + sfx must not crash
{
  delete global.window.AudioContext; delete global.window.webkitAudioContext;
  let crashed=false;
  try{
    const g=play();
    const s=globalThis.__snd; s.statusApply('burn'); s.cardPick(); s.shopCoin(); s.bossRoar(); s.winFanfare();
    step(60);
  }catch(e){crashed=true;}
  ok('absent AudioContext never crashes', !crashed, '');
}
// 8. new sfx all exist
{
  const need=['statusApply','cardPick','shopCoin','bossRoar','winFanfare'];
  const miss=need.filter(n=>typeof globalThis.__snd[n]!=='function');
  ok('all five new sfx defined', miss.length===0, 'missing: '+miss.join(','));
}
console.log(results.join('\n'));
console.log(results.every(r=>r.startsWith('PASS'))?'ALL_MUSIC_TESTS_PASS':'MUSIC_TESTS_FAILED');
