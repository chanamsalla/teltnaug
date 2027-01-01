"use strict";
/* ------------------------------------------------------------------ */
/*  TELTNAUG clone — Atari Games 1985 flavor, HTML5 canvas, no deps.  */
/* ------------------------------------------------------------------ */
const cvs=document.getElementById('c'), ctx=cvs.getContext('2d');
ctx.imageSmoothingEnabled=false;
const T=32, MW=64, MH=44, HW=48, VW=cvs.width, VH=cvs.height-HW;
const W_T=1, F=0, DOOR=2, LDOOR=3, LAVA=4, CRMB=5, HOLE=6, ICE=7, POIS=8;
let _rng=Math.random;
function mulberry32(a){return function(){a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};}
function setSeed(s){_rng=(s>>>0)?mulberry32(s>>>0):Math.random;} // 0 restores true randomness
// P2-4 custom seeds: ?seed=4242 (numeric) or ?seed=anytext (hashed) makes every run share one
// dungeon. 0 keeps true randomness. Hash is FNV-1a — stable across machines, no crypto needs.
let CUSTOM_SEED=0;
function seedFromText(s){s=String(s);if(!s)return 0;if(/^\d+$/.test(s))return(parseInt(s,10)>>>0)||0;let h=2166136261;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619);}return h>>>0||1;}
const rand=()=>_rng();
const clamp=(v,a,b)=>v<a?a:v>b?b:v;
const dist=(x1,y1,x2,y2)=>Math.hypot(x2-x1,y2-y1);
function shuffle(a){for(let i=a.length-1;i>0;i--){const j=rand()*(i+1)|0;[a[i],a[j]]=[a[j],a[i]];}return a;}
const tileHash=(x,y)=>((x*73856093)^(y*19349663))>>>0;

/* ---- GAME CONFIG — single source of tuning constants (P1 roadmap, docs/GAME_PLAN.md).
   Balance scalars live here instead of scattered magic numbers. `version` mirrors the root
   package.json and the title-screen badge; NETVER (net section below) stays protocol-only.
   diffCfg()-style helpers read OPTS, so they are only ever called at runtime, never at boot. ---- */
const GAME_CFG={
  version:'0.5.0', // mirrors package.json; bump both together, tag v<X.Y.Z> per release (P1-3)
  crash:{errThreshold:10}, // P1-6: consecutive frame errors before the crash overlay takes over
  defaultDifficulty:'normal', // P1-5
  difficulties:{ // P1-5: per-tier scalars, single-sourced. casual behaves like an assist toggle:
    casual:{drainMul:0.5,spawnCapMul:0.7,spawnIntMul:1.4,bossHpMul:0.75,assist:true}, // hiscore gets the * flag and the 0.6x score multiplier
    normal:{drainMul:1,spawnCapMul:1,spawnIntMul:1,bossHpMul:1,assist:false},
    brutal:{drainMul:1.5,spawnCapMul:1.35,spawnIntMul:0.75,bossHpMul:1.4,assist:false}, // harder play earns no flag and no bonus
  },
};
// P1-5: reads OPTS.difficulty — runtime-only callers (drain/spawn/boss sites, assistCount,
// drawOpts, title status), never at boot, because OPTS is declared further down.
function diffCfg(){const d=OPTS&&OPTS.difficulty;return GAME_CFG.difficulties[d]||GAME_CFG.difficulties[GAME_CFG.defaultDifficulty];}
// A peer is actually connected -> the run is shared. Pause menu shrinks (no restart:
// it would teleport the peer's mirrored world) and quit closes the room via netLeave.
const onlineRun=()=>typeof NET!=='undefined'&&!!NET.peerV;

/* ---------------- pixel-art assets (fallback-safe) ---------------- */
const ART={state:'pending',manifest:null,images:{},loaded:0,failed:0,pending:0,error:''};
const ART_MANIFEST_URL='assets/manifest.json';
function artSnapshot(){return {state:ART.state,loaded:ART.loaded,failed:ART.failed,pending:ART.pending,total:ART.loaded+ART.failed+ART.pending,error:ART.error};}
function artImage(url){
  return new Promise(resolve=>{
    const img=new Image();
    img.onload=()=>resolve({ok:true,img});
    img.onerror=()=>resolve({ok:false,img:null});
    img.src=url;
  });
}
async function loadArt(){
  if(typeof Image==='undefined'||typeof fetch==='undefined'){ART.state='fallback';return artSnapshot();}
  ART.state='loading';
  try{
    const res=await fetch(ART_MANIFEST_URL,{cache:'no-cache'});
    if(!res.ok)throw new Error('asset manifest '+res.status);
    const manifest=await res.json();
    ART.manifest=manifest&&typeof manifest==='object'?manifest:{version:1,images:{},sprites:{}};
    const entries=Object.entries(ART.manifest.images||{});
    ART.pending=entries.length;
    if(!entries.length){ART.state='ready';return artSnapshot();}
    await Promise.all(entries.map(async([key,path])=>{
      let url=path;
      try{url=new URL(path,new URL(ART_MANIFEST_URL,location.href)).href;}catch(e){}
      const result=await artImage(url);
      ART.pending--;
      if(result.ok){ART.images[key]=result.img;ART.loaded++;}
      else ART.failed++;
    }));
    ART.state=ART.failed?(ART.loaded?'partial':'fallback'):'ready';
  }catch(err){ART.state='fallback';ART.error=String(err&&err.message||err);ART.pending=0;}
  return artSnapshot();
}
function drawSprite(key,frame,x,y,opt={}){
  const def=ART.manifest&&ART.manifest.sprites&&ART.manifest.sprites[key];
  const img=def&&ART.images[def.image];
  const fw=def&&def.frame&&def.frame.w, fh=def&&def.frame&&def.frame.h;
  if(!img||!fw||!fh)return false;
  const count=Math.max(1,def.columns||Math.floor((img.naturalWidth||img.width||fw)/fw));
  const n=Math.max(0,frame|0), sx=(n%count)*fw, sy=Math.floor(n/count)*fh;
  const pivot=opt.pivot||def.pivot||{x:fw/2,y:fh};
  const scale=opt.scale===undefined?1:opt.scale, dw=Math.round(fw*scale), dh=Math.round(fh*scale);
  const dx=Math.round(x-pivot.x*scale),dy=Math.round(y-pivot.y*scale);
  ctx.save();ctx.imageSmoothingEnabled=false;ctx.globalAlpha=opt.alpha===undefined?1:opt.alpha;
  if(opt.rotation){ctx.translate(Math.round(x),Math.round(y));ctx.rotate(opt.rotation);if(opt.flipX)ctx.scale(-1,1);ctx.drawImage(img,sx,sy,fw,fh,Math.round(-pivot.x*scale),Math.round(-pivot.y*scale),dw,dh);}
  else if(opt.flipX){ctx.translate(dx+dw,dy);ctx.scale(-1,1);ctx.drawImage(img,sx,sy,fw,fh,0,0,dw,dh);}
  else ctx.drawImage(img,sx,sy,fw,fh,dx,dy,dw,dh);
  ctx.restore();return true;
}
function drawArtLoading(){
  const s=artSnapshot(),done=s.loaded+s.failed,pct=s.total?Math.round(done/s.total*100):100;
  ctx.fillStyle='#100d18';ctx.fillRect(0,0,VW,cvs.height);
  ctx.textAlign='center';ctx.fillStyle='#d4c39a';ctx.font='20px monospace';ctx.fillText('FORGING THE DUNGEON...',VW/2,VH/2-18);
  ctx.fillStyle='#302b3d';ctx.fillRect(VW/2-160,VH/2+4,320,12);
  ctx.fillStyle='#d49a3a';ctx.fillRect(VW/2-160,VH/2+4,Math.round(320*pct/100),12);
  ctx.fillStyle='#89869a';ctx.font='12px monospace';ctx.fillText(done+' / '+s.total+'  ('+pct+'%)',VW/2,VH/2+42);ctx.textAlign='left';
}
loadArt();

/* ---------------- audio (tiny synth) ---------------- */
let AC=null;
function ac(){ if(!AC){ try{AC=new (window.AudioContext||window.webkitAudioContext)();}catch(e){AC=null;} } return AC; }
// P2-8 haptics: dual-rumble on every connected pad that supports it. Fully guarded — no-op on
// desktop/unsupported pads, never throws, never blocks the frame. Mute does NOT silence haptics
// (it's a separate sense); callers decide intensity.
function rumble(strong,weak,ms){
  try{
    if(typeof navigator==='undefined'||!navigator.getGamepads)return;
    for(const gp of navigator.getGamepads()){
      if(!gp||!gp.vibrationActuator||!gp.vibrationActuator.playEffect)continue;
      const r=gp.vibrationActuator.playEffect('dual-rumble',{startDelay:0,duration:ms,strongMagnitude:strong,weakMagnitude:weak});
      if(r&&r.catch)r.catch(()=>{});
    }
  }catch(e){}
}
// P2-3 mixer: per-channel gain from OPTS (string percent steps). OPTS is declared further down —
// runtime-only callers, never at boot (same contract as diffCfg()). 0 = channel silent (skip the
// oscillator entirely). Default '100' keeps pre-mixer loudness, so nothing changes until lowered.
function sndVol(ch){const v=parseInt(ch==='music'?OPTS.musicVol:OPTS.sfxVol,10);return (isNaN(v)?100:clamp(v,0,100))/100;}
function beep(f0,f1,dur,type,vol,ch){
  if(MUTED)return;
  const gv=sndVol(ch); if(gv<=0)return; // P2-3: channel at zero — no node, no cost
  const a=ac(); if(!a) return;
  try{
    const o=a.createOscillator(), g=a.createGain();
    o.type=type||'square';
    o.frequency.setValueAtTime(f0,a.currentTime);
    o.frequency.exponentialRampToValueAtTime(Math.max(f1,1),a.currentTime+dur);
    g.gain.setValueAtTime((vol||0.06)*gv,a.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001,a.currentTime+dur);
    o.connect(g); g.connect(a.destination);
    o.start(); o.stop(a.currentTime+dur);
  }catch(e){}
}
let SND={
  start:()=>{[392,523,659,784].forEach((f,i)=>setTimeout(()=>beep(f,f,.09,'square',.05),i*70));}, // P2 scope: run-start fanfare (also relayed to guests)
  swing:()=>beep(300,110,.06,'square',.04),
  hit:  ()=>beep(520,90,.10,'sawtooth',.07),
  kill: ()=>beep(320,40,.25,'sawtooth',.09),
  gold: ()=>beep(720,1450,.09,'square',.05),
  food: ()=>beep(420,720,.12,'triangle',.07),
  potion:()=>beep(500,1150,.2,'square',.06),
  life: ()=>{beep(660,660,.09,'square',.07);setTimeout(()=>beep(990,990,.16,'square',.07),110);},
  key:  ()=>beep(880,1330,.14,'triangle',.07),
  door: ()=>beep(170,45,.25,'square',.08),
  locked:()=>beep(120,90,.15,'square',.07),
  hurt: ()=>beep(210,55,.2,'sawtooth',.09),
  shot: ()=>beep(900,280,.12,'sawtooth',.035),
  grail:()=>{[523,659,784,1047].forEach((f,i)=>setTimeout(()=>beep(f,f,.16,'square',.07),i*130));},
  die:  ()=>beep(300,28,.8,'sawtooth',.1),
  tick: (lvl)=>{const f=880+Math.min(12,lvl||0)*90; beep(f,f,.04,'square',.05);},
  statusApply:(kind)=>{const f=kind==='chill'?300:kind==='burn'?700:500; beep(f,f*1.6,.08,'triangle',.04);},
  cardPick:()=>{[659,880,1175].forEach((f,i)=>setTimeout(()=>beep(f,f,.1,'triangle',.06),i*70));},
  shopCoin:()=>{beep(1200,1600,.05,'square',.05);setTimeout(()=>beep(1600,1200,.06,'square',.04),55);},
  bossRoar:()=>{beep(120,60,.6,'sawtooth',.11);setTimeout(()=>beep(90,40,.7,'sawtooth',.09),120);},
  winFanfare:()=>{[523,659,784,1047,784,1047,1319].forEach((f,i)=>setTimeout(()=>beep(f,f,.22,'square',.08),i*160));},
};
// Online SFX relay: the guest never simulates, so host-fired gameplay sounds would be silent there.
// Wrap SND so host calls (only while a peer is connected) queue the key once per snapshot window;
// applySnap replays them on the guest. SNDTAP lets probes observe playback without audio hardware.
let SNDQ=[], SNDTAP=null;
{
  const raw=SND;
  SND=new Proxy(raw,{get(t,p){const f=t[p];if(typeof f!=='function')return f;
    return(...a)=>{ if(SNDTAP)SNDTAP(p); if(typeof NET!=='undefined'&&NET.role==='host'&&NET.peerV&&SNDQ.length<16&&!SNDQ.includes(p))SNDQ.push(p); return f(...a); };}});
}

/* ---- mute + escalating procedural music (Task 22) ---- */
function storageGet(key){
  try{
    const value=localStorage.getItem(key);
    if(value!==null)return value;
    const legacyPrefix='teltnaug'.split('').reverse().join('');
    const legacyKey=key.replace(/^teltnaug(?=[_.])/,legacyPrefix);
    if(legacyKey===key)return null;
    const legacyValue=localStorage.getItem(legacyKey);
    if(legacyValue!==null){try{localStorage.setItem(key,legacyValue);}catch(e){}}
    return legacyValue;
  }catch(e){return null;}
}
const MUTE_KEY='teltnaug_mute_v1';
let MUTED=false, _muteMem=null;
function muteSave(){_muteMem=MUTED?'1':'0';try{localStorage.setItem(MUTE_KEY,_muteMem);}catch(e){}}
function muteLoad(){let s=storageGet(MUTE_KEY);if(s===null)s=_muteMem;if(s!==null)MUTED=s==='1';}
muteLoad();
const toggleMute=()=>{MUTED=!MUTED;muteSave();return MUTED;};
// 8-step bass line (semitone offsets over a root); tempo + timbre escalate with threat
const BASS=[0,null,0,7,null,3,null,10];
const music={step:0,t:0};
function musicTick(dt){
  if(MUTED||!dt)return;             // frozen while muted or not actively playing
  const threat=Math.min(1,((G.enemies?G.enemies.length:0)/8)+((G.level||1)-1)/12);
  const bpm=72+threat*72;          // 72..144 bpm
  const stepDur=60/bpm/2;          // eighth notes
  music.t+=dt;
  while(music.t>=stepDur){
    music.t-=stepDur;
    const semi=BASS[music.step&7];
    music.step++;
    if(semi===null)continue;
    const root=44*Math.pow(2,(G.level-1)/12);
    const f=root*Math.pow(2,semi/12);
    const type=threat>0.66?'sawtooth':threat>0.33?'square':'triangle';
    beep(f,f,stepDur*0.9,type,0.03+threat*0.03,'music'); // P2-3: music channel scales with MUSIC VOLUME
  }
}

/* ---------------- high scores (localStorage, memory fallback) ---------------- */
const HS_KEY='teltnaug_hiscores_v1';
const HS_MAX=8;
const LET='ABCDEFGHIJKLMNOPQRSTUVWXYZ';
let HS=[];
const hsMem={};                       // fallback mirror, always written
function hsGetRaw(){ return storageGet(HS_KEY)??hsMem[HS_KEY]??null; }
function hsSetRaw(v){ hsMem[HS_KEY]=v; try{localStorage.setItem(HS_KEY,v);}catch(e){} }
function hsSort(){ HS.sort((a,b)=>b.s-a.s); if(HS.length>HS_MAX)HS.length=HS_MAX; }
function hsLoad(){
  HS=[];
  try{
    const arr=JSON.parse(hsGetRaw()||'null');
    if(Array.isArray(arr)) HS=arr.filter(e=>e&&typeof e.s==='number'&&typeof e.n==='string'&&e.n.length).slice(0,HS_MAX);
  }catch(e){ HS=[]; }
  if(!HS.length) HS=[
    {n:'THO',s:2500,l:5,c:0},{n:'MER',s:1800,l:3,c:1},
    {n:'NJN',s:1200,l:2,c:2},{n:'ANG',s:700,l:2,c:3},{n:'DEA',s:400,l:1,c:0}];
  hsSort();
}
function hsQualifies(gold){
  if(gold<=0)return false;
  return HS.length<HS_MAX || gold>HS[HS.length-1].s;
}
/* ---- options (Task 21): key remaps + assists, persisted. Assists flag hiscore rows * and x0.6 each ---- */
const OPTS_KEY='teltnaug_opts_v1';
const VOL_STEPS=['0','25','50','75','100']; // P2-3 mixer steps (percent strings — cycle-row compatible)
const OPT_ROWS=[
  {id:'attack',label:'ATTACK KEY',key:true},
  {id:'dash',  label:'DASH KEY',  key:true},
  {id:'pause', label:'PAUSE KEY', key:true},
  {id:'drain', label:'ASSIST: HALF LIFE DRAIN',assist:true},
  {id:'gentle',label:'ASSIST: GENTLE SPAWN RATE',assist:true},
  {id:'noboss',label:'ASSIST: NO BOSSES',assist:true},
  {id:'difficulty',label:'DIFFICULTY',cycle:Object.keys(GAME_CFG.difficulties)}, // P1-5: tier scalars from GAME_CFG.difficulties
  {id:'music',label:'SOUND',mute:true},
  {id:'musicVol',label:'MUSIC VOLUME',cycle:VOL_STEPS,vol:true}, // P2-3 mixer
  {id:'sfxVol',label:'SFX VOLUME',cycle:VOL_STEPS,vol:true},     // P2-3 mixer
  {id:'touch',label:'TOUCH CONTROLS',cycle:true},
  {id:'touchspd',label:'TOUCH MOVE SPEED',cycle:['slow','normal','fast']},
  {id:'reducedfx',label:'REDUCED EFFECTS'},
  {id:'lighting',label:'LIGHTING'},
];
const OPT_DEFAULTS={attack:' ',dash:'Shift',pause:'p',drain:false,gentle:false,noboss:false,difficulty:GAME_CFG.defaultDifficulty,touch:'auto',touchspd:'slow',reducedfx:false,lighting:true,musicVol:'100',sfxVol:'100',tutorialSeen:false}; // slow default: keyboard-speed stick felt uncontrollable on glass (user report x2); tiers retuned 2026-12-05 to 65/85/100 (user report: too slow) and touch/touchspd now persist via optsLoad; reducedfx: comfort/accessibility — NOT an assist row, so it never flags the hiscore or scales score; lighting: Phase 7 global toggle = rollback to unlit rendering; difficulty (P1-5): tier scalars from GAME_CFG.difficulties — casual counts as one assist (hiscore flag + 0.6x), brutal never does; musicVol/sfxVol (P2-3): '100' default = pre-mixer loudness, never an assist; tutorialSeen (P2-6): first-run controls overlay, shown once then remembered
let OPTS={...OPT_DEFAULTS};
let _optsMem=null;
function optsSave(){_optsMem=JSON.stringify(OPTS);try{localStorage.setItem(OPTS_KEY,_optsMem);}catch(e){}}
function optsLoad(){
  let s=storageGet(OPTS_KEY);if(s===null)s=_optsMem;
  const next={...OPT_DEFAULTS};
  if(s)try{
    const saved=JSON.parse(s);
    if(saved&&typeof saved==='object'&&!Array.isArray(saved)){
      for(const k of ['attack','dash','pause'])if(typeof saved[k]==='string'&&saved[k].length)next[k]=saved[k];
      for(const k of ['drain','gentle','noboss','reducedfx','lighting','tutorialSeen'])if(typeof saved[k]==='boolean')next[k]=saved[k];
      for(const k of ['musicVol','sfxVol'])if(VOL_STEPS.includes(saved[k]))next[k]=saved[k]; // P2-3: volume steps restore only known values (2026-12-05 bug class: saved-but-dropped keys)
      const CYC={touch:['auto','on','off'],touchspd:['slow','normal','fast'],difficulty:Object.keys(GAME_CFG.difficulties)}; // cycle rows: restore only known values (fixed 2026-12-05: saved but never restored — stick silently reverted to slow)
      for(const k in CYC)if(CYC[k].includes(saved[k]))next[k]=saved[k];
    }
  }catch(e){}
  Object.assign(OPTS,next);
  for(const k of Object.keys(OPTS))if(!(k in OPT_DEFAULTS))delete OPTS[k];
}
optsLoad();
// Probe escape hatch (P2-6): tests/run_all.sh exports TELTNAUG_NO_TUTORIAL=1 — the headless
// suites script worlds as experienced players and the one-time first-run overlay would freeze
// them. Browsers never set it; tutorialprobe.js clears it to exercise the real first-run path.
if(typeof process!=='undefined'&&process.env&&process.env.TELTNAUG_NO_TUTORIAL)OPTS.tutorialSeen=true;
/* achievements & bestiary (Task 25): lifetime unlocks, persisted; 'A' on title */
const ACH_KEY='teltnaug_ach_v1', BEST_KEY='teltnaug_bestiary_v1';
const ACH_DEFS=[
 {id:'first',n:'FIRST BLOOD',d:'slay your first foe'},
 {id:'exterminator',n:'EXTERMINATOR',d:'100 lifetime kills'},
 {id:'grail',n:'GRAIL HUNTER',d:'recover the Grail'},
 {id:'deep',n:'DEEP DIVER',d:'reach level 5'},
 {id:'dragon',n:'DRAGONSLAYER',d:'slay a dragon'},
 {id:'guard',n:'GUARD BREAKER',d:'shatter a knight guard'},
 {id:'combo',n:'COMBO KING',d:'chain a x10 kill streak'},
 {id:'hoard',n:'GOLD HOARDER',d:'carry 2000 gold at once'},
 {id:'victor',n:'SABBRA-BANE',d:'defeat Sabbra-Man'},
 {id:'crown',n:'HOLLOW CROWN',d:'slay the Ascended'},
 {id:'coop',n:'BROTHERHOOD',d:'finish a co-op run'},
 {id:'daily',n:'DAILY DEVOTEE',d:'finish a daily challenge run'},
 {id:'rush',n:'TELTNAUG PURIST',d:'survive to wave 4 in boss rush'},
];
let ACH={},BEST={};
function achLoad(){try{ACH=JSON.parse(metaGet(ACH_KEY)||'{}')||{};}catch(e){ACH={};}try{BEST=JSON.parse(metaGet(BEST_KEY)||'{}')||{};}catch(e){BEST={};}}
function ach(id){
  if(ACH[id])return; ACH[id]=1; metaSet(ACH_KEY,JSON.stringify(ACH));
  const d=ACH_DEFS.find(x=>x.id===id);
  if(G&&G.state==='play'&&G.player&&!G.player.dead){floater('ACHIEVEMENT: '+d.n,G.player.x,G.player.y-44,'#ffd85a'); SND.grail();}
  deriveEarned(); // unlock ladder v1: a new feat may just have earned an unlock
}
function bestiaryKill(e){
  BEST[e.type]=(BEST[e.type]||0)+1; metaSet(BEST_KEY,JSON.stringify(BEST));
  ach('first');
  if(Object.values(BEST).reduce((a,b)=>a+b,0)>=100)ach('exterminator');
  if(e.type==='dragon')ach('dragon');
  if(e.type==='sabbra')ach('victor');
}
achLoad();
const assistCount=()=>(OPTS.drain?1:0)+(OPTS.gentle?1:0)+(OPTS.noboss?1:0)+(diffCfg().assist?1:0); // P1-5: casual difficulty counts as one assist (flag + 0.6x); brutal never does
/* boss rush (Task 26): endless waves of mini-bosses in an arena, lifetime board */
const RKEY='teltnaug_rush_v1';
function rushLoad(){let o=null;try{o=JSON.parse(metaGet(RKEY)||'null');}catch(e){}if(!o||typeof o!=='object'||!Array.isArray(o.rows))o={rows:[]};return o;}
function rushAdd(name,gold,wave,cls,assist,c2){
  if(typeof NET!=='undefined'&&NET.role==='guest')return;
  const o=rushLoad();
  const e={n:name.slice(0,3),s:gold,l:wave,c:cls}; if(assist)e.a=1; if(c2!==undefined)e.c2=c2;
  o.rows.push(e); o.rows.sort((a,b)=>b.s-a.s); o.rows=o.rows.slice(0,8);
  metaSet(RKEY,JSON.stringify(o));
  return {rank:o.rows.indexOf(e)};
}
/* daily challenge (Task 24): date-seeded run, private leaderboard, streak */
const DKEY='teltnaug_daily_v1';
const _d2=n=>String(n).padStart(2,'0');
const dayStr=d=>d.getFullYear()+'-'+_d2(d.getMonth()+1)+'-'+_d2(d.getDate());
const dailySeed=()=>{const d=new Date();return d.getFullYear()*10000+(d.getMonth()+1)*100+d.getDate();};
function dailyLoad(){ // today's board; rows reset when the date rolls, streak persists
  let o=null; try{o=JSON.parse(metaGet(DKEY)||'null');}catch(e){}
  if(!o||typeof o!=='object'||!Array.isArray(o.rows))o={d:'',rows:[],streak:0,last:''};
  if(o.d!==dayStr(new Date())){o.d=dayStr(new Date());o.rows=[];}
  return o;
}
function dailyAdd(name,gold,level,cls,win,assist,c2){
  if(typeof NET!=='undefined'&&NET.role==='guest')return;
  const o=dailyLoad(), today=dayStr(new Date());
  const y=new Date(); y.setDate(y.getDate()-1);
  o.streak=o.last===today?(o.streak||1):o.last===dayStr(y)?(o.streak||0)+1:1; o.last=today;
  const e={n:name.slice(0,3),s:gold,l:level,c:cls}; if(win)e.w=1; if(assist)e.a=1; if(c2!==undefined)e.c2=c2;
  o.rows.push(e); o.rows.sort((a,b)=>b.s-a.s); o.rows=o.rows.slice(0,8);
  metaSet(DKEY,JSON.stringify(o));
  return {rank:o.rows.indexOf(e),streak:o.streak};
}
const keyHit=(k,bind)=>k.length===1?(bind.length===1&&k.toLowerCase()===bind.toLowerCase()):k===bind;
const keySlot=bind=>bind.length===1?bind.toLowerCase():bind;
function hsAdd(name,gold,level,cls,win,assist,c2){
  if(typeof NET!=='undefined'&&NET.role==='guest')return; // guest board stays untouched; host records the team run
  const e={n:name.slice(0,3),s:gold,l:level,c:cls}; if(win)e.w=1; if(assist)e.a=1; if(c2!==undefined)e.c2=c2;
  HS.push(e); hsSort(); hsSetRaw(JSON.stringify(HS));
  return HS.indexOf(e);
}

/* ---------------- classes ---------------- */
/* ---------------- souls meta-currency + unlocks (Task 14) ---------------- */
const SOULS_KEY='teltnaug_souls_v1', UNLOCK_KEY='teltnaug_unlocks_v1';
const UNLOCK_ITEMS=[
  {id:'paladin',    name:'PALADIN',      cost:30, d:'unlock 5th class: heavy hammer + shockwave'},
  {id:'bombStart',  name:'BOMB KIT',     cost:10, d:'start each run with a bomb'},
  {id:'regenCharm', name:'REGEN CHARM',  cost:15, d:'10s of regen at run start'},
  {id:'extraLife',  name:'EXTRA LIFE',   cost:20, d:'+1 starting life'},
  // feat-gated "earned" unlocks (unlock ladder v1, 2026-12-06): req = ACH id, never purchasable,
  // derived from persisted achievements — old saves retro-unlock on next load
  {id:'dragonskin', name:'DRAGONSKIN',   req:'dragon',       d:'burn & poison status damage taken is halved'},
  {id:'bounty',     name:'SOUL BOUNTY',  req:'exterminator', d:'+25% souls when banking gold at run end'},
  {id:'crowned',    name:'CROWNED',      req:'crown',        d:'wear the Ascended mark — a crown above your head'},
];
let SOULS=0, UNLOCKS={paladin:false,bombStart:false,regenCharm:false,extraLife:false};
function metaGet(k){return storageGet(k)??memGet(k);}
function metaSet(k,v){ if(typeof NET!=='undefined'&&NET.role==='guest')return; // online guest never writes meta (souls/unlocks/ach/daily/rush) — the host's save owns the run
  memSet(k,v);try{localStorage.setItem(k,v);}catch(e){}}
const _metaMem={};
function memGet(k){return _metaMem[k]||null;}
function memSet(k,v){_metaMem[k]=v;}
function metaLoad(){
  try{const n=parseInt(metaGet(SOULS_KEY)||'0',10); SOULS=isFinite(n)&&n>0?n:0;}catch(e){SOULS=0;}
  try{const u=JSON.parse(metaGet(UNLOCK_KEY)||'{}');
    UNLOCK_ITEMS.forEach(i=>{UNLOCKS[i.id]=!!u[i.id];});
  }catch(e){}
}
function soulsSave(){metaSet(SOULS_KEY,String(SOULS));}
function unlocksSave(){metaSet(UNLOCK_KEY,JSON.stringify(UNLOCKS));}
// ---- unlock ladder v1 (2026-12-06): feat-gated "earned" unlocks, derived from ACH ----
const reqMet=it=>!it.req||!!ACH[it.req];
function deriveEarned(){ // earned unlocks need no save of their own — ACH is the source of truth; retro-unlocks old saves on next load
  const gained=[];
  UNLOCK_ITEMS.forEach(it=>{if(it.req&&reqMet(it)&&!UNLOCKS[it.id]){UNLOCKS[it.id]=true;gained.push(it);}});
  if(gained.length){unlocksSave();
    if(G&&G.state==='play'&&G.player&&!G.player.dead)gained.forEach(it=>floater('EARNED: '+it.name,G.player.x,G.player.y-56,'#ffd85a'));}
  return gained;
}
function bankSouls(){if(typeof NET!=='undefined'&&NET.role==='guest')return;const n=Math.floor(G.player.gold/500*(UNLOCKS.bounty?1.25:1)); // SOUL BOUNTY: +25% banking (meta-only, cannot touch hiscore boards)
  if(n>0){SOULS+=n;soulsSave();} G.soulsBanked=true;}
function buyUnlock(id){
  const it=UNLOCK_ITEMS.find(x=>x.id===id);
  if(!it||UNLOCKS[id]||SOULS<it.cost)return false;
  if(it.req)return false; // feat-gated unlocks are earned only — never purchasable (they have no cost; reqMet is display-only)
  SOULS-=it.cost; UNLOCKS[id]=true; soulsSave(); unlocksSave(); return true;
}
function applyStartUnlocks(){
  if(!G.runUnlocksApplied||1){ // fresh run only — callers do this at run start
    const p=G.player;
    if(UNLOCKS.bombStart)p.bombs=Math.min(3,p.bombs+1);
    if(UNLOCKS.regenCharm)p.regenT=10;
    if(UNLOCKS.extraLife)p.lives+=1;
  }
}
function startRun(cls){
  SND.start(); // P2 scope: audible run-start (queued for guests by the SND relay wrapper)
  const armed=G.pendingP2; // co-op arming survives the start; cleared once consumed or on fresh solo start
  const seed=G.dailyMode?dailySeed():(CUSTOM_SEED||0); // daily: same maze for everyone today (Task 24); P2-4: ?seed= shares a custom dungeon; 0 = random
  setSeed(seed);
  G.runSeed=seed; // shown on the over/win screens so runs can be shared and replayed
  const netJoin=NET.role==='host'&&NET.greeted; // online friend waiting at the room -> offer class pick as soon as the run begins
  if(G.rushMode){ buildRushWave(cls); applyStartUnlocks(); maybeTutorial(); G.pendingP2=!!armed; if(netJoin){G.pendingP2=true;G.p2pick=true;netSend({t:'pickreq'});} return; } // boss rush arena (Task 26)
  G.player2=null; G.pendingP2=false; G.p2pick=false;
  G.runDeaths=0; G.ascended=false; G.crownWin=false; // HOLLOW CROWN bookkeeping: a flawless run faces the Ascension
  G.player=newPlayer(cls); G.hitStop=0; buildLevel(1,false); applyStartUnlocks(); // after buildLevel: it re-creates the player
  maybeTutorial(); // P2-6: first solo run opens with the controls overlay (after buildLevel — it replaces G)
  G.pendingP2=!!armed; // if armed at the title, P2 can still join with ENTER
  if(netJoin){G.pendingP2=true;G.p2pick=true;netSend({t:'pickreq'});}
}
metaLoad();

const CLASSES=[
  {name:'WARRIOR', col:'#e8873a', hp:140, spd:150, melee:true,  dmg:38, range:28, rate:.50, arc:2.4, kb:2.2, drain:0.7,
   perk:'Cleave: hits all in a wide arc, heavy knockback'},
  {name:'VALKYRIE',col:'#e86a9a', hp:100, spd:222, melee:true,  dmg:22, range:30, rate:.24, arc:.9, kb:.9, drain:1.1,
   perk:'Berserker: kills heal and quicken you'},
  {name:'ELF',     col:'#57d07a', hp:110, spd:190, melee:true,  dmg:26, range:26, rate:.32, arc:1.1, kb:1, drain:.9,
   perk:'SHIFT to dash — brief invulnerability'},
  {name:'WIZARD',  col:'#7a8ae8', hp:90,  spd:174, melee:false, dmg:26, range:0,  rate:.40, mana:100, manaCost:9, drain:1.4,
   perk:'Spells cost mana (regen over time); blue potion refills'},
  {name:'PALADIN', col:'#ffd87a', hp:180, spd:118, melee:true, dmg:52, range:26, rate:.68, arc:2.8, kb:3, drain:0.85,
   perk:'Heavy hammer; innate shockwave every 8s', locked:'paladin'},
];

/* ---------------- global state ---------------- */
let G={state:'title',titleSel:0};
const WORLD_STATES=['play','trans','cards','shop','over','win','entry']; // the only states with a live world; menu states may run on a bare G
let lastT=0, shake=0, doorCd=0, visibilityPaused=false;
const keys={};
const vIn={mx:0,my:0,atk:false}; // online guest's control state, merged into host-side P2
const inMap=(x,y)=>x>=0&&y>=0&&x<MW&&y<MH;

const PLAYER_HITBOX_RADII=[11,9,9,8,10]; // scaled to the visible body footprint for each hero
function newPlayer(clsIdx){
  const c=CLASSES[clsIdx];
  return {cls:clsIdx, x:0,y:0, r:PLAYER_HITBOX_RADII[clsIdx]||10, hp:c.hp, maxhp:c.hp, gold:0, lives:3, keys:0,
          strT:0, spdT:0, dirx:1, diry:0, ang:0, atkT:0, atkFx:0, invuln:2,
          mana:c.mana||0, maxMana:c.mana||0, dashCd:0, dashT:0, frenzyT:0, status:{},
          mods:{dmg:1,spd:1,arc:1,drain:1,goldMul:1,manaRegen:1,lifesteal:0,thorns:0,lucky:0,proj:0,shred:0,king:0},
          combo:0, comboT:0, flyT:0, cloakT:0, regenT:0, bombs:0, xp:0, xpLvl:1, wTier:1, shockT:8, tpLock:0};
}

/* ---------------- dungeon generation ---------------- */
function carveH(map,a,b,y){ if(a>b){const t=a;a=b;b=t;} for(let x=a;x<=b;x++) if(inMap(x,y)) map[y*MW+x]=F; }
function carveV(map,a,b,x){ if(a>b){const t=a;a=b;b=t;} for(let y=a;y<=b;y++) if(inMap(x,y)) map[y*MW+x]=F; }

function buildLevel(level, keepPlayer){
  const map=new Uint8Array(MW*MH).fill(W_T);
  const dg=new Int16Array(MW*MH).fill(-1);
  const cellsX=4, cellsY=3, cw=Math.floor(MW/cellsX), ch=Math.floor(MH/cellsY);
  const rooms=[];
  for(let cy=0;cy<cellsY;cy++)for(let cx=0;cx<cellsX;cx++){
    const w=8+(rand()*5|0), h=6+(rand()*3|0);
    const x=cx*cw+1+(rand()*Math.max(1,(cw-w-2))|0);
    const y=cy*ch+1+(rand()*Math.max(1,(ch-h-2))|0);
    rooms.push({i:rooms.length, x,y,w,h,cx,cy,revealed:false});
  }
  for(const r of rooms)
    for(let yy=r.y;yy<r.y+r.h;yy++)for(let xx=r.x;xx<r.x+r.w;xx++)
      if(inMap(xx,yy)) map[yy*MW+xx]=F;

  // connect adjacent cells: spanning tree + extras
  const cand=[];
  for(const r of rooms){
    const rr=rooms.find(q=>q.cx===r.cx+1&&q.cy===r.cy);
    const d =rooms.find(q=>q.cx===r.cx&&q.cy===r.cy+1);
    if(rr)cand.push([r,rr]); if(d)cand.push([r,d]);
  }
  shuffle(cand);
  const par=rooms.map((_,i)=>i);
  const find=a=>{while(par[a]!==a){par[a]=par[par[a]];a=par[a];}return a;};
  const links=[], lset=new Set();
  const addLink=(a,b)=>{links.push([a,b]);lset.add(a.i+'-'+b.i);};
  for(const [a,b] of cand) if(find(a.i)!==find(b.i)){par[find(a.i)]=find(b.i);addLink(a,b);}
  for(const [a,b] of cand) if(!lset.has(a.i+'-'+b.i)&&rand()<0.55)addLink(a,b);

  // carve corridors first
  const carved=[];
  for(const [a,b] of links){
    const ax=a.x+(a.w>>1), ay=a.y+(a.h>>1), bx=b.x+(b.w>>1), by=b.y+(b.h>>1);
    carveH(map,ax,bx,ay); carveH(map,ax,bx,ay+1);
    carveV(map,ay,by,bx);carveV(map,ay,by,bx+1);
    carved.push([a,b,ax,ay,bx,by]);
  }

  // graph distances: start room, grail room (farthest), key room (farthest from grail)
  const adj=new Map(rooms.map(r=>[r.i,[]]));
  for(const [a,b] of links){adj.get(a.i).push(b.i);adj.get(b.i).push(a.i);}
  const bfs=from=>{
    const d=new Map(rooms.map(r=>[r.i,-1])); d.set(from,0);
    const q=[from];
    while(q.length){const u=q.shift();for(const v of adj.get(u))if(d.get(v)<0){d.set(v,d.get(u)+1);q.push(v);}}
    return d;
  };
  const start=rooms[rand()*rooms.length|0];
  const dStart=bfs(start.i);
  let grailRoom=rooms[0];
  for(const r of rooms) if(dStart.get(r.i)>dStart.get(grailRoom.i)) grailRoom=r;
  const dGrail=bfs(grailRoom.i);
  let keyRoom=rooms[0];
  for(const r of rooms) if(r!==grailRoom && dGrail.get(r.i)>=dGrail.get(keyRoom.i)&&!(r===start&&dGrail.get(r.i)===dGrail.get(keyRoom.i))) keyRoom=r;

  // doors at room entrances (never at room centers); guard the grail room
  // corridor path from fax/fay: horizontal along row fay to column tbx, then vertical to tby
  const entranceTiles=(to,fax,fay,tbx,tby)=>{
    if(fay>=to.y&&fay<to.y+to.h) // horizontal segment pierces a side edge
      return tbx>fax?[[to.x-1,fay],[to.x-1,fay+1]]:[[to.x+to.w,fay],[to.x+to.w,fay+1]];
    if(tby>fay)return [[tbx-1,to.y-1],[tbx,to.y-1],[tbx+1,to.y-1]];
    if(tby<fay)return [[tbx-1,to.y+to.h],[tbx,to.y+to.h],[tbx+1,to.y+to.h]];
    return tbx>fax?[[to.x-1,fay],[to.x-1,fay+1]]:[[to.x+to.w,fay],[to.x+to.w,fay+1]];
  };
  const doors=[];
  const addDoor=(tiles,guarded)=>{
    tiles=tiles.filter(([tx,ty])=>inMap(tx,ty)&&(map[ty*MW+tx]===F||map[ty*MW+tx]===(guarded?LDOOR:DOOR)));
    if(!tiles.length)return null;
    const d={tiles,locked:guarded,link:[]};
    const di=doors.push(d)-1;
    for(const [tx,ty] of tiles){map[ty*MW+tx]=guarded?LDOOR:DOOR;dg[ty*MW+tx]=di;}
    return d;
  };
  for(const [a,b,ax,ay,bx,by] of carved){
    let d;
    if(b===grailRoom)      d=addDoor(entranceTiles(b,ax,ay,bx,by),true);
    else if(a===grailRoom) d=addDoor(entranceTiles(a,bx,by,ax,ay),true);
    else                   d=addDoor(entranceTiles(b,ax,ay,bx,by),false);
    if(d)d.link=[a.i,b.i];
  }
  // hard seal: any other carve crossing the grail room's border becomes a locked door too
  for(let yy=grailRoom.y;yy<grailRoom.y+grailRoom.h;yy++)for(let xx=grailRoom.x;xx<grailRoom.x+grailRoom.w;xx++){
    const j=yy*MW+xx, t=map[j];
    if(t!==F&&t!==DOOR)continue;
    let crosses=false;
    for(const [nx,ny] of [[xx+1,yy],[xx-1,yy],[xx,yy+1],[xx,yy-1]]){
      if(!inMap(nx,ny))continue;
      const inside=nx>=grailRoom.x&&nx<grailRoom.x+grailRoom.w&&ny>=grailRoom.y&&ny<grailRoom.y+grailRoom.h;
      const nt=map[ny*MW+nx];
      if(!inside&&(nt===F||nt===DOOR))crosses=true;
    }
    if(!crosses)continue;
    if(t===DOOR){doors[dg[j]].locked=true;map[j]=LDOOR;}
    else{const d={tiles:[[xx,yy]],locked:true,link:[]};dg[j]=doors.push(d)-1;map[j]=LDOOR;}
  }

  const ng={
    state:'play', level, map, dg, doors, rooms, start, grailRoom, keyRoom,
    items:[], enemies:[], projs:[], parts:[], floaters:[], spawnT:1.5, paused:false, pauseMenu:-1,
    traps:[], crumbs:{}, vaultRoom:null, trapRoom:null, teleRooms:null, secret:null,
    player: keepPlayer? G.player : newPlayer(G.player? G.player.cls : 0),
    player2: G&&G.player2||null,
    dailyMode: G&&G.dailyMode||false, // daily challenge flag survives every level rebuild
    runDeaths:(G&&G.runDeaths)||0, ascended:!!(G&&G.ascended), crownWin:!!(G&&G.crownWin), // HOLLOW CROWN bookkeeping survives the rebuild too — startRun seeds these before buildLevel replaces G
    runSeed:(G&&G.runSeed)||0, // P2-4: the run's seed survives level rebuilds so over/win can print it
  };
  G=ng;
  G.players=[G.player]; if(G.player2)G.players.push(G.player2); // co-op roster (Task 23)
  if(level>=5)ach('deep'); // DEEP DIVER (Task 25)
  placePlayerAtStart();
  if(G.player2)placePlayerAtStart(G.player2);
  revealRoom(start);
  if(level%5===0&&level<=25&&!OPTS.noboss) spawnMilestoneBoss(level);
  const unrev=G.rooms.filter(r=>!r.revealed); // exactly one weapon upgrade per level, in an unrevealed room
  if(unrev.length)G.weaponRoom=unrev[rand()*unrev.length|0];
  else addItem(G.rooms[rand()*G.rooms.length|0],'weapon');
  // room metas: vault, trap room, teleporter pair, secret wall (never start/grail/weapon)
  const pool=G.rooms.filter(r=>!r.revealed&&r!==G.weaponRoom&&r!==G.grailRoom&&r!==G.start);
  const takeR=()=>pool.length?pool.splice(rand()*pool.length|0,1)[0]:null;
  G.vaultRoom=takeR(); G.trapRoom=takeR();
  G.altarRoom=takeR(); G.altarType=rand()<0.5?'shrine':'gambler'; G.altarUsed=false; // one altar per level: blood or gamble
  // cage knight: one rescue per level from L4 (host worlds only — guest mirrors the host)
  G.cageRoom=(level>=4&&!(typeof NET!=='undefined'&&NET.role==='guest'))?takeR():null;
  G.cage=G.cageRoom?{x:(G.cageRoom.x+G.cageRoom.w/2)*T,y:(G.cageRoom.y+G.cageRoom.h/2)*T,free:false}:null;G.cageT=0;
  const tp1=takeR(), tp2=takeR();
  G.teleRooms=(tp1&&tp2)?[tp1,tp2]:null;
  placeSecret();
  scatterHazards(level);
}
function nearDoor(tx,ty){
  for(let yy=ty-1;yy<=ty+1;yy++)for(let xx=tx-1;xx<=tx+1;xx++)
    if(inMap(xx,yy)){const v=G.map[yy*MW+xx];if(v===DOOR||v===LDOOR)return true;}
  return false;
}
function scatterHazards(level){ // theme-gated: catacombs crumble, dragon's lair lava — never near doors/room centers
  const th=themeAt(level);
  const kind=th.name==='CATACOMBS'?CRMB:th.name==="DRAGON'S LAIR"?LAVA:th.name==='ICE CRYPT'?ICE:th.name==='TOXIC FEN'?POIS:0;
  if(!kind)return;
  for(const room of G.rooms){
    if(room===G.start||room===G.grailRoom||room===G.keyRoom)continue;
    if(room.w<6||room.h<6)continue;
    const blobs=1+(rand()*2|0);
    for(let b=0;b<blobs;b++){
      const cx=room.x+2+(rand()*Math.max(1,room.w-4)|0), cy=room.y+2+(rand()*Math.max(1,room.h-4)|0);
      for(const [dx,dy] of [[0,0],[1,0],[0,1],[1,1]]){
        if(rand()>0.75)continue;
        const tx=cx+dx, ty=cy+dy;
        if(!inMap(tx,ty)||G.map[ty*MW+tx]!==F||nearDoor(tx,ty))continue;
        if(Math.hypot((room.x+room.w/2)*T-(tx+.5)*T,(room.y+room.h/2)*T-(ty+.5)*T)<T*1.5)continue;
        G.map[ty*MW+tx]=kind;
      }
    }
  }
}
function collapseCrumbs(ks){
  const ch=[];
  for(const k of ks){
    G.map[k]=HOLE; delete G.crumbs[k]; ch.push([k,HOLE]);
    const x=(k%MW+0.5)*T, y=(Math.floor(k/MW)+0.5)*T;
    for(let i=0;i<10;i++)G.parts.push({x,y,vx:(rand()-0.5)*240,vy:(rand()-0.5)*240,life:.5,col:'#6a5a4a',size:3});
    SND.door();
  }
  netTiles(ch,'crumb');
}

function placePlayerAtStart(pk){
  const p=pk||G.player, r=G.start;
  p.x=(r.x+r.w/2)*T; p.y=(r.y+r.h/2)*T;
  if(pk&&pk!==G.player){p.x+=24;p.y+=24;} // P2 spawns beside P1
  p.dead=false;
  p.invuln=2; p.dirx=0; p.diry=1; p.ang=Math.PI/2;
  p.dashCd=0; p.dashT=0; p.frenzyT=0; p.status={}; p.combo=0; p.comboT=0; p.flyT=0; p.cloakT=0; p.regenT=0;
}

/* ---------------- items ---------------- */
function roomOf(x,y){
  const tx=x/T, ty=y/T;
  return G.rooms.find(r=>tx>=r.x&&tx<r.x+r.w&&ty>=r.y&&ty<r.y+r.h);
}
function rndSpot(room){ // never spawn items on top of the player (auto-pickup distorts gameplay and tests), and never on solid tiles — an item (especially the level-ending grail) that lands on a locked-door tile is effectively unreachable
  for(let tries=0;tries<12;tries++){
    const x=(room.x+1+rand()*Math.max(1,room.w-2))*T+16,
          y=(room.y+1+rand()*Math.max(1,room.h-2))*T+16;
    if(solidTile(G.map[Math.floor(y/T)*MW+Math.floor(x/T)]))continue;
    if(!G.player||dist(x,y,G.player.x,G.player.y)>64)return{x,y};
  }
  return { x:(room.x+1+rand()*Math.max(1,room.w-2))*T+16,
           y:(room.y+1+rand()*Math.max(1,room.h-2))*T+16 };
}
function addItem(room,type,extra){
  const s=rndSpot(room);
  G.items.push(Object.assign({x:s.x,y:s.y,type,v:0},extra||{}));
}
function revealRoom(room){
  if(room.revealed) return;
  room.revealed=true;
  if(room===G.grailRoom){
    if(G.level!==25||OPTS.noboss) addItem(room,'grail'); // level 25: the final boss is the prize (assist gets the grail)
    addItem(room,'gold',{v:25+(rand()*30|0)});
    addItem(room,'potion',{sub:'red'});
    return;
  }
  if(room===G.keyRoom) addItem(room,'key');
  const n=2+(rand()*4|0);
  for(let i=0;i<n;i++){
    const roll=rand();
    if(roll<0.55) addItem(room,'gold',{v:5+(rand()*45|0)});
    else if(roll<0.78) addItem(room,'food');
    else{
      const subs=['red','orange','blue','gold','red','orange','amber'];
      addItem(room,'potion',{sub:subs[rand()*subs.length|0]});
    }
  }
  if(room===G.weaponRoom){addItem(room,'weapon');G.weaponRoom=null;} // guaranteed weapon per level
  if(G.vaultRoom===room){ // treasure vault: corner gold + gargoyle guardians on entry
    G.vaultRoom=null;
    for(const [dx,dy] of [[1,1],[room.w-2,1],[1,room.h-2],[room.w-2,room.h-2]])
      G.items.push({x:(room.x+dx+0.5)*T,y:(room.y+dy+0.5)*T,type:'gold',v:55+(rand()*45|0)});
    spawnAt('gargoyle',(room.x+room.w/2)*T+16,(room.y+1.2)*T);
    spawnAt('gargoyle',(room.x+room.w/2)*T,(room.y+room.h-1.2)*T);
    floater('TREASURE VAULT!',(room.x+room.w/2)*T,(room.y+room.h/2)*T,'#ffd83a');
  }
  if(G.trapRoom===room){ // dart trap lines + extra treasure
    G.trapRoom=null;
    for(const dy of [2,Math.max(3,room.h-3)])G.traps.push({y:(room.y+dy)*T+16,x1:(room.x+1)*T,x2:(room.x+room.w-1)*T,ph:rand()*1.5,on:false});
    addItem(room,'gold',{v:70+(rand()*60|0)});
    addItem(room,'potion',{sub:'red'});
  }
  if(G.teleRooms&&(room===G.teleRooms[0]||room===G.teleRooms[1])){ // teleporter pad, twin in the paired room
    const twin=room===G.teleRooms[0]?G.teleRooms[1]:G.teleRooms[0];
    G.items.push({x:(room.x+room.w/2)*T+16,y:(room.y+room.h/2)*T+16,type:'tpad',
      tx:(twin.x+twin.w/2)*T+16,ty:(twin.y+twin.h/2)*T+16});
  }
  const rp=rand();
  if(rp<0.07) addItem(room,'wings');
  else if(rp<0.13) addItem(room,'cloak');
  else if(rp<0.19) addItem(room,'bomb');
  else if(rp<0.22) addItem(room,'amulet');
  else if(rp<0.26) addItem(room,'ring');
}
function floater(txt,x,y,col){ G.floaters.push({txt,x,y,life:1.3,col:col||'#ffe28a'}); }
function pickP2(n){ // shared by local P2 keys and the net-guest 'cls' message
  G.player2=newPlayer(n-1);
  G.players.push(G.player2);
  placePlayerAtStart(G.player2);
  G.player2.gold=G.player.gold;
  G.p2pick=false; G.pendingP2=false; SND.life(); floater('P2 JOINS!',G.player2.x,G.player2.y-40,'#7ad0ff');
}
const FLAVOR={
  gold:['SHINY!','MINE!','KA-CHING!','SWEET!','TREASURE!'],
  food:['NOM NOM!','TASTY!','EATS!'],
  key:['SKELETON KEY!','UNLOCK TIME!','A KEY!'],
  red:['PATCHED!','HEALIE!','TOP UP!'],
  orange:['PUNCHY!','Ooh SPICY!','MIGHT!'],
  blue:['ZOOM!','WOOSH!','QUICK!'],
  glife:['1UP!','ANOTHER GO!','MORE LIFE!'],
  amber:['ALL BETTER!','FRESH START!','SPOTLESS!'],
};
function pick(a){return a[rand()*a.length|0];}
function comboMul(p){return (1+Math.min(12,p.combo||0)*0.1)*(p.mods?(p.mods.goldMul||1):1);}
/* ---- upgrade cards (Task 11): pick 1 of 3 after each grail ---- */
const CARDS=[
  {n:'WIDE SWING',  d:'swing arc +30%',    k:['arc'],       f:p=>p.mods.arc*=1.3},
  {n:'MIGHTY BLOW', d:'damage +20%',       k:['dmg'],       f:p=>p.mods.dmg*=1.2},
  {n:'VIGOR',       d:'max HP +25 & heal', k:[],            f:p=>{p.maxhp+=25;p.hp=Math.min(p.maxhp,p.hp+25);}},
  {n:'SWIFT BOOTS', d:'speed +12%',        k:['spd'],       f:p=>p.mods.spd*=1.12},
  {n:'VAMPIRE FANG',d:'lifesteal +1/hit',  k:['lifesteal'], f:p=>p.mods.lifesteal=(p.mods.lifesteal||0)+1},
  {n:'THORNS',      d:'8 dmg on contact',  k:['thorns'],    f:p=>p.mods.thorns=(p.mods.thorns||0)+1},
  {n:'GOLD RUSH',   d:'gold +25%',         k:['goldMul'],   f:p=>p.mods.goldMul*=1.25},
  {n:'MANA WELL',   d:'mana cap +40',      k:['maxMana'],   cls:[3], f:p=>{p.maxMana+=40;p.mana+=40;}},
  {n:'HYDROMANCER', d:'mana regen x2',     k:['manaRegen'], cls:[3], f:p=>p.mods.manaRegen*=2},
  {n:'IRONBLOOD',   d:'HP drain x0.7',     k:['drain'],     f:p=>p.mods.drain*=0.7},
  {n:'LUCKY CHARM', d:'crit cadence +1',   k:['lucky'],     f:p=>p.mods.lucky=(p.mods.lucky||0)+1},
  {n:'ARROWSTORM',  d:'+1 spell projectile',k:['proj'],     f:p=>p.mods.proj=(p.mods.proj||0)+1},
  {n:'SHIELDBREAKER',d:'shatters guard',   k:['shred'],     f:p=>p.mods.shred=(p.mods.shred||0)+1},
  {n:'COMBO KING',  d:'kill gold x2',      k:['king'],      f:p=>p.mods.king=(p.mods.king||0)+1},
];
/* ---- between-level merchant (Task 18): even levels shop, odd levels cards ---- */
const SHOP_ITEMS=[
  {n:'FULL HEAL',   p:200, d:'restore all HP',            f:p=>{p.hp=p.maxhp;}},
  {n:'+1 LIFE',     p:500, d:'one more life',             f:p=>{p.lives++;}},
  {n:'BOMB',        p:150, d:'carry a bomb (max 3)',      f:p=>{p.bombs=Math.min(3,p.bombs+1);}},
  {n:'POTION',      p:100, d:'a random potion, applied',  f:p=>{const s=['red','orange','blue','amber'][rand()*4|0];
    if(s==='red')p.hp=Math.min(p.maxhp,p.hp+40);
    else if(s==='orange')p.strT=15;
    else if(s==='blue'){if(p.maxMana)p.mana=p.maxMana;else p.spdT=15;}
    else{p.status={};p.dotAcc=0;}}},
  {n:'WEAPON TIER', p:400, d:'sharpen your blade (+1)',   f:p=>{if(p.wTier<3)p.wTier++;else p.gold+=80;}},
  {n:'??? CURSED',  p:300, d:'a random WONDROUS effect',  f:p=>{wonderEffect(p);}},
];
function shopStock(){
  const pool=SHOP_ITEMS.slice(), out=[];
  for(let i=0;i<4&&pool.length;i++)out.push({it:pool.splice(rand()*pool.length|0,1)[0],sold:false});
  return out;
}
function buyShopItem(index,buyer){
  const slot=(G.shopStock||[])[index];
  if(!slot||slot.sold||!buyer||buyer.dead||G.player.gold<slot.it.p)return false;
  G.player.gold-=slot.it.p;
  if(G.player2)G.player2.gold=G.player.gold;
  slot.sold=true;slot.it.f(buyer);
  SND.shopCoin();floater('-'+slot.it.p+'g  '+slot.it.n,buyer.x,buyer.y-30,'#ffd85a');
  return true;
}
function pickCards(p){
  const pool=CARDS.filter(c=>!c.cls||!p||c.cls.includes(p.cls)); // never offer dead cards (mana boons to melee)
  const out=[];
  for(let i=0;i<3&&pool.length;i++)out.push(pool.splice(rand()*pool.length|0,1)[0]);
  return out;
}
/* ---- XP run level-ups (Task 12): reuses the card picker ---- */
function xpNeed(l){return Math.round(20*Math.pow(l,1.4));}
const WEAPON_TIERS=[
  ['SWORD','AXE','FLAMEBLADE'],
  ['SPEAR','LANCE','STORMPIKE'],
  ['DAGGER','BLADE','SHADOWFANG'],
  ['WAND','STAFF','ARCANE ROD'],
];
const XP_CARDS=[
  {n:'VITALITY',d:'max HP +5', k:[],        f:p=>{p.maxhp+=5;p.hp=Math.min(p.maxhp,p.hp+5);}},
  {n:'POWER',   d:'damage +10%',k:['dmg'],  f:p=>p.mods.dmg*=1.1},
  {n:'HASTE',   d:'speed +8%', k:['spd'],   f:p=>p.mods.spd*=1.08},
];
function triggerXpCards(){
  G.state='cards'; G.cardKind='xp';
  G.cardChoices=XP_CARDS.slice();
  SND.grail();
}
function checkXp(){
  if(G.state!=='play')return;
  const pl=G.players.find(q=>q&&!q.dead&&q.xp>=xpNeed(q.xpLvl)); // co-op: whoever earned the level gets the pick
  if(pl){G.xpP=pl;triggerXpCards();}
}
function chooseCard(i){
  const cd=(G.cardChoices||[])[i]; if(!cd)return;
  const pl=G.cardKind==='xp'?(G.xpP||G.player):G.player;
  if(G.cardKind==='xp')cd.f(pl);else for(const q of G.players)cd.f(q); // level-clear cards lift the whole team
  SND.cardPick();
  floater(cd.n+'!',pl.x,pl.y-30,'#b87aff');
  G.cardChoices=null; G.xpP=null;
  if(G.cardKind==='xp'){ // level-up pick: consume one level, resume play, chain if multiple earned
    pl.xp-=xpNeed(pl.xpLvl); pl.xpLvl++;
    G.cardKind=null; G.state='play';
    checkXp();
  }else{
    G.state='trans'; G.transT=1.6;
  }
}

/* ---------------- status effects ---------------- */
const STATUS_DEFS={
  poison:{dps:4,        col:'#7ac84a'},
  burn:  {dps:6,        col:'#ff7a2a'},
  chill: {dps:0,spdMul:0.65, col:'#7ad0ff'},
  slow:  {dps:0,spdMul:0.78, col:'#9ab0ff'},
  curse: {dps:0,dmgMul:0.5,  col:'#b07aff'},
};
function applyStatus(ent,type,dur){
  if(!STATUS_DEFS[type])return;
  if(!ent.status)ent.status={};
  const fresh=!(ent.status[type]>0);
  ent.status[type]=Math.max(ent.status[type]||0,dur);
  if(fresh)SND.statusApply(type); // chirp only on NEW afflictions, not refreshes
}
function hasStatus(ent,type){return ent&&ent.status&&ent.status[type]>0;}
function statusMul(ent,key){
  let m=1; if(ent&&ent.status)for(const k in ent.status){const d=STATUS_DEFS[k]; if(d&&d[key])m*=d[key];}
  return m;
}
// decrement timers + sum DoT for this frame
function tickStatuses(ent,dt){
  let dot=0;
  if(ent.status)for(const k in ent.status){
    const d=STATUS_DEFS[k];
    if(d&&d.dps)dot+=d.dps*dt;
    ent.status[k]-=dt;
    if(ent.status[k]<=0)delete ent.status[k];
  }
  return dot;
}

/* ---------------- enemies ---------------- */
const ETYPES={
  skeleton:{hp:30,spd:95, r:11,dmg:9, shoot:false},
  ghost:   {hp:26,spd:66, r:9, dmg:8, shoot:true, orb:true},
  dragon:  {hp:78,spd:128,r:11,dmg:15,shoot:true},
  knight:  {hp:55,spd:85, r:11,dmg:12,shoot:false,shield:true},
  mage:    {hp:24,spd:60, r:11,dmg:8, shoot:true, orb:true, tp:true},
  spider:  {hp:12,spd:135,r:12,dmg:5, shoot:false,poison:true},
  imp:     {hp:20,spd:110,r:11,dmg:8, shoot:false,expl:true},
  gargoyle:{hp:44,spd:95, r:13,dmg:10,shoot:true,orb:true},
  thief:    {hp:18,spd:150,r:9, dmg:6,  pilfer:true},
  healer:   {hp:30,spd:70, r:10,dmg:4, heal:true},
  sniper:   {hp:22,spd:55, r:10,dmg:14,beam:true},
  burrower: {hp:28,spd:120,r:10,dmg:12,burrow:true},
  sabbra:  {hp:600,spd:78, r:18,dmg:18,shoot:false},
};
function spawnAt(type,x,y){ // spawn a typed enemy at exact world coords; returns the enemy
  const b=ETYPES[type], L=G.level;
  const en={type,x,y,r:b.r,spd:b.spd*(1+L*0.045),dmg:b.dmg,shoot:!!b.shoot,orb:!!b.orb,
    shield:!!b.shield,guard:b.shield?3:0,face:0,tp:!!b.tp,tpCd:0,poison:!!b.poison,expl:!!b.expl,
    pilfer:!!b.pilfer,heal:!!b.heal,beam:!!b.beam,burrow:!!b.burrow,
    hp:b.hp+L*6, hpMax:b.hp+L*6, sc:1+rand()*1.5, wx:rand()*6.28, wt:1, kbx:0, kby:0, hit:0, ang:0, status:{}};
  G.enemies.push(en);
  return en;
}
const BOSS_DEFS={
  5:{bossKind:'bone',name:'THE BONE COLOSSUS',type:'skeleton',hp:420,r:18,scale:1.8,spd:72,dmg:16,col:'#d8d0b8'},
  10:{bossKind:'cinder',name:'THE CINDER WYRM',type:'dragon',hp:650,r:19,scale:1.9,spd:96,dmg:20,col:'#ff6738'},
  15:{bossKind:'mirror',name:'THE MIRROR WITCH',type:'mage',hp:900,r:18,scale:2.0,spd:104,dmg:21,col:'#c080ff'},
  20:{bossKind:'storm',name:'THE STORM TITAN',type:'gargoyle',hp:1250,r:22,scale:2.25,spd:86,dmg:24,col:'#78c8ff'},
  25:{bossKind:'sabbra',name:'SABBRA ASCENDANT',type:'sabbra',hp:1800,r:27,scale:2.7,spd:94,dmg:28,col:'#d05cff',final:true},
};
const THEMES=[
  {name:'CRYPT',         floorA:'#3b2a1e', floorB:'#33241a', wallA:'#4a3826', wallB:'#443222', edge:'#6d5540', shade:'#241a12', door:'#6e4322', doorDk:'#4a2c14', ghostW:0.20, dragonW:0.08},
  {name:'CATACOMBS',     floorA:'#26391e', floorB:'#1f3119', wallA:'#395126', wallB:'#314621', edge:'#567c40', shade:'#132410', door:'#466b2c', doorDk:'#2d4a1a', ghostW:0.34, dragonW:0.04},
  {name:"DRAGON'S LAIR", floorA:'#40291e', floorB:'#38221a', wallA:'#5c2f22', wallB:'#522921', edge:'#8c4b39', shade:'#2b110d', door:'#803b22', doorDk:'#5b2513', ghostW:0.08, dragonW:0.22},
  {name:'ICE CRYPT',     floorA:'#1e2c3b', floorB:'#1a2735', wallA:'#2f4658', wallB:'#283c4c', edge:'#5f8aa8', shade:'#101a24', door:'#3a5f80', doorDk:'#24405a', ghostW:0.14, dragonW:0.10},
  {name:'TOXIC FEN',     floorA:'#22301a', floorB:'#1c2815', wallA:'#32481f', wallB:'#2a3c1a', edge:'#6f9a3a', shade:'#101a0c', door:'#557a2c', doorDk:'#3a5520', ghostW:0.30, dragonW:0.05},
];
function themeAt(l){return THEMES[Math.floor((l-1)/3)%THEMES.length];}
function fCount(tx,ty){let n=0;for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){const nx=tx+dx,ny=ty+dy;if(inMap(nx,ny)&&G.map[ny*MW+nx]===F)n++;}return n;}
function placeSecret(){ // one hidden alcove per level: wall tile + dead-end pocket behind it
  for(let tries=0;tries<120;tries++){
    const room=G.rooms[rand()*G.rooms.length|0];
    if(room===G.grailRoom||room===G.start)continue;
    const side=rand()*4|0;
    let wx,wy,bx,by;
    if(side===0){wx=room.x+1+(rand()*Math.max(1,room.w-2)|0); wy=room.y-1; bx=wx; by=wy-1;}
    else if(side===1){wx=room.x+1+(rand()*Math.max(1,room.w-2)|0); wy=room.y+room.h; bx=wx; by=wy+1;}
    else if(side===2){wx=room.x-1; wy=room.y+1+(rand()*Math.max(1,room.h-2)|0); bx=wx-1; by=wy;}
    else{wx=room.x+room.w; wy=room.y+1+(rand()*Math.max(1,room.h-2)|0); bx=wx+1; by=wy;}
    if(!inMap(bx,by)||!inMap(wx,wy))continue;
    if(G.map[wy*MW+wx]!==W_T||G.map[by*MW+bx]!==W_T)continue;
    if(fCount(wx,wy)!==1||fCount(bx,by)!==0)continue; // must open into exactly one room, pocket must be a true dead end
    G.secret={x:bx,y:by,dx:wx,dy:wy,room,opened:false};
    return;
  }
}
function spawnEnemy(){
  const L=G.level, th=themeAt(L);
  if(G.enemies.length>=Math.min(30,Math.round((8+L*3)*diffCfg().spawnCapMul))) return; // P1-5: tier scales the live-enemy cap (normal = unchanged 8+3L)
  const roll=rand();
  const dW=L>=3?th.dragonW:0, gW=L>=2?th.ghostW:0.2;
  let type='skeleton';
  if(roll<dW)type='dragon';
  else if(roll<dW+0.08&&L>=2)type='knight';
  else if(roll<dW+0.16&&L>=2)type='mage';
  else if(roll<dW+0.24&&L>=2)type='imp';
  else if(roll<dW+0.36&&L>=2)type='spider';
  else if(L>=2&&roll<dW+0.36+gW)type='ghost';
  // new archetypes (content breadth A2): independent sub-rolls so existing weights are unchanged
  if(L>=4&&rand()<0.10)type='thief';
  if(L>=6&&rand()<0.07)type='healer';
  if(L>=5&&rand()<0.08)type='sniper';
  if(L>=4&&rand()<0.08)type='burrower';
  const b=ETYPES[type];
  for(let tries=0;tries<25;tries++){
    const room=G.rooms[rand()*G.rooms.length|0];
    if(room===G.start) continue;
    const tx=room.x+1+rand()*Math.max(1,room.w-2)|0;
    const ty=room.y+1+rand()*Math.max(1,room.h-2)|0;
    if(!inMap(tx,ty)||G.map[ty*MW+tx]!==F) continue;
    const x=tx*T+16, y=ty*T+16;
    if(dist(x,y,G.player.x,G.player.y)<330) continue;
    G.enemies.push({type,x,y,r:b.r,spd:b.spd*(1+L*0.045),dmg:b.dmg,shoot:b.shoot,orb:!!b.orb,
      shield:!!b.shield,guard:b.shield?3:0,face:Math.atan2(G.player.y-y,G.player.x-x),
      tp:!!b.tp,tpCd:0,poison:!!b.poison,expl:!!b.expl,
      pilfer:!!b.pilfer,heal:!!b.heal,beam:!!b.beam,burrow:!!b.burrow,
      hp:b.hp+L*6, hpMax:b.hp+L*6, sc:1+rand()*1.5, wx:rand()*6.28, wt:1, kbx:0, kby:0, hit:0, ang:0, status:{}});
    if(type==='spider'){ // spiders come in packs of 4
      for(let i=1;i<4;i++){
        const a=rand()*6.28,d2=14+rand()*16,sx=x+Math.cos(a)*d2,sy=y+Math.sin(a)*d2;
        if(!hitWall(sx,sy,b.r))
        G.enemies.push({type,x:sx,y:sy,r:b.r,spd:b.spd*(1+L*0.045),dmg:b.dmg,shoot:false,orb:false,
          shield:false,guard:0,face:0,tp:false,tpCd:0,poison:true,expl:false,
          hp:b.hp+L*6,hpMax:b.hp+L*6,sc:1+rand()*1.5,wx:rand()*6.28,wt:1,kbx:0,kby:0,hit:0,ang:0,status:{}});
      }
    }
    return;
  }
}
function spawnMilestoneBoss(level){
  const def=BOSS_DEFS[level];if(!def)return null;
  const gr=G.grailRoom, L=G.level;
  // stand just outside the grail room's locked door (corridor side)
  let sx=-1,sy=-1;
  const MHv=MH, MWv=MW;
  const cell=(X,Y)=>G.map[Y*MWv+X];
  for(let y=1;y<MHv-1&&sx<0;y++)for(let x=1;x<MWv-1;x++){
    if(cell(x,y)!==LDOOR)continue;
    const inGr=(X,Y)=>X>=gr.x&&X<gr.x+gr.w&&Y>=gr.y&&Y<gr.y+gr.h;
    let touches=false;
    for(const [ox,oy] of [[1,0],[-1,0],[0,1],[0,-1]])if(inGr(x+ox,y+oy))touches=true;
    if(!touches)continue; // only doors of the grail room
    for(const [ox,oy] of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]]){
      const X1=x+ox,Y1=y+oy,X=x+ox*2,Y=y+oy*2;
      if(inGr(X,Y)||inGr(X1,Y1))continue;
      if(!solidTile(cell(X1,Y1))){
        if(!solidTile(cell(X,Y))){sx=X;sy=Y;}else{sx=X1;sy=Y1;}
        break;
      }
    }
  }
  if(sx<0){ // pathological map: guard the farthest room from start instead
    let far=null,fd=-1;
    for(const r of G.rooms){
      if(r===G.grailRoom||r===G.start)continue;
      const d=dist((r.x+r.w/2)*T,(r.y+r.h/2)*T,(G.start.x+G.start.w/2)*T,(G.start.y+G.start.h/2)*T);
      if(d>fd){fd=d;far=r;}
    }
    if(!far)return;
    sx=far.x+(far.w>>1); sy=far.y+(far.h>>1);
  }
  const x=sx*T+16,y=sy*T+16,hp=Math.round(def.hp*diffCfg().bossHpMul); // P1-5: tier scales milestone-boss HP (normal = unchanged)
  const e={type:def.type,x,y,r:def.r,
    spd:def.spd,dmg:def.dmg,shoot:false,orb:false,
    shield:false,guard:0,face:Math.atan2(G.player.y-y,G.player.x-x),
    tp:false,tpCd:0,poison:false,expl:false,
    boss:true,final:!!def.final,bossKind:def.bossKind,name:def.name,col:def.col,scale:def.scale,hpMax:hp,
    chargeT:2.5,skillT:1.5,summonT:4,dashT:0,dashX:0,dashY:0,phase:1,
    hp,sc:1,wx:rand()*6.28,wt:1,kbx:0,kby:0,hit:0,ang:0,status:{}};
  G.enemies.push(e);
  floater(def.name+' GUARDS THE GRAIL!',x,y-40,def.col);
  shake=10; SND.bossRoar();
  return e;
}
function aimedBossShots(e,tgt,kind,count,spread,speed,dmg){
  const a=Math.atan2(tgt.y-e.y,tgt.x-e.x);
  for(let i=0;i<count;i++){
    const off=(i-(count-1)/2)*spread,ang=a+off;
    G.projs.push({x:e.x,y:e.y,vx:Math.cos(ang)*speed,vy:Math.sin(ang)*speed,dmg,kind,life:3,from:'e'});
  }
  tfxPush({kind:'cone',x:e.x,y:e.y,ang:a,spread:Math.abs((count-1)/2*spread)+0.12,len:280,t:Date.now(),col:TFX_COL[kind]||'#ffb060'}); // cone flash accent (host-local)
  SND.shot();
}
function radialBossShots(e,kind,count,speed,dmg){
  for(let i=0;i<count;i++){
    const a=i/count*Math.PI*2;
    G.projs.push({x:e.x,y:e.y,vx:Math.cos(a)*speed,vy:Math.sin(a)*speed,dmg,kind,life:3,from:'e'});
  }
  tfxPush({kind:'ring',x:e.x,y:e.y,t:Date.now(),col:TFX_COL[kind]||'#ff7040'}); // burst ring accent (host-local)
  SND.door();shake=Math.max(shake||0,7);
}
function summonBossAdds(e,type,count,cap){
  const live=G.enemies.filter(q=>q!==e&&q.type===type).length;
  for(let i=live;i<Math.min(cap,live+count);i++){
    let placed=false;
    for(let tries=0;tries<24&&!placed;tries++){
      const a=rand()*Math.PI*2,dd=40+rand()*100,x=e.x+Math.cos(a)*dd,y=e.y+Math.sin(a)*dd;
      if(!hitWall(x,y,ETYPES[type].r)){spawnAt(type,x,y);placed=true;}
    }
    if(!placed)spawnAt(type,e.x,e.y); // boss's own tile is always open; separation shoves the add out
  }
}
function blinkBoss(e,tgt){
  for(let i=0;i<24;i++){
    const a=rand()*Math.PI*2,dd=190+rand()*100,x=tgt.x+Math.cos(a)*dd,y=tgt.y+Math.sin(a)*dd;
    if(!hitWall(x,y,e.r)){e.x=x;e.y=y;e.kbx=e.kby=0;SND.potion();return true;}
  }
  for(let i=0;i<16;i++){ // panic blink: tight ring around self when no landing spot near the target (narrow rooms)
    const a=rand()*Math.PI*2,dd=60+rand()*80,x=e.x+Math.cos(a)*dd,y=e.y+Math.sin(a)*dd;
    if(!hitWall(x,y,e.r)){e.x=x;e.y=y;e.kbx=e.kby=0;SND.potion();return true;}
  }
  return false;
}
function chargeBoss(e,dx,dy,d,cooldown,speed){
  if(e.dashT>0)return [e.dashX*speed,e.dashY*speed];
  if(e.chargeT<=0&&d<560){e.dashT=0.7;e.dashX=dx/d;e.dashY=dy/d;e.chargeT=cooldown;SND.swing();shake=5;}
  return [dx/d*e.spd,dy/d*e.spd];
}
function milestoneBossBrain(e,tgt,dx,dy,d,dt){
  e.skillT-=dt;e.summonT-=dt;e.chargeT-=dt;if(e.dashT>0)e.dashT-=dt;
  let vx=0,vy=0;
  if(e.bossKind==='bone'){
    e.phase=e.hp<e.hpMax*0.45?2:1;
    if(e.skillT<=0){radialBossShots(e,'bone',e.phase===2?14:10,190,10);e.skillT=e.phase===2?2.2:3.2;floater('BONEQUAKE!',e.x,e.y-38,e.col);}
    [vx,vy]=chargeBoss(e,dx,dy,d,e.phase===2?1.8:2.8,e.phase===2?520:440);
  }else if(e.bossKind==='cinder'){
    e.phase=e.hp<e.hpMax*0.5?2:1;
    if(e.sc<=0){aimedBossShots(e,tgt,'fire',e.phase===2?7:5,0.17,270,13);e.sc=e.phase===2?0.9:1.4;floater('CINDER BREATH!',e.x,e.y-38,e.col);}
    if(e.summonT<=0){summonBossAdds(e,'imp',2,4);e.summonT=6;}
    const dir=d<190?-1:d>380?1:0.25;vx=dx/d*e.spd*dir;vy=dy/d*e.spd*dir;
  }else if(e.bossKind==='mirror'){
    e.phase=e.hp<e.hpMax*0.5?2:1;
    if(e.skillT<=0){blinkBoss(e,tgt);aimedBossShots(e,tgt,'dark',e.phase===2?5:3,0.24,250,12);e.skillT=e.phase===2?1.8:2.8;floater('MIRROR STEP!',e.x,e.y-38,e.col);}
    if(e.summonT<=0){summonBossAdds(e,'ghost',2,4);e.summonT=7;}
    vx=dx/d*e.spd*0.35;vy=dy/d*e.spd*0.35;
  }else if(e.bossKind==='storm'){
    e.phase=e.hp<e.hpMax*0.5?2:1;
    if(e.skillT<=0){radialBossShots(e,'zap',e.phase===2?16:12,230,14);aimedBossShots(e,tgt,'zap',3,0.13,330,15);e.skillT=e.phase===2?1.5:2.4;floater('THUNDER CROWN!',e.x,e.y-42,e.col);}
    if(e.summonT<=0){summonBossAdds(e,'gargoyle',1,3);e.summonT=8;}
    vx=dx/d*e.spd;vy=dy/d*e.spd;
  }else if(e.ascend){ // HOLLOW CROWN phase 5: every trick at once
    e.phase=5;
    if(e.sc<=0){aimedBossShots(e,tgt,'dark',11,0.13,320,16);e.sc=1.7;floater('THE CROWN DEMANDS!',e.x,e.y-54,'#fff2c8');}
    if(e.skillT<=0){blinkBoss(e,tgt);radialBossShots(e,'zap',16,250,15);floater('TEMPEST STEP!',e.x,e.y-40,'#9ac8ff');e.skillT=2.0;}
    if(e.summonT<=0){summonBossAdds(e,'skeleton',3,6);e.summonT=4.0;floater('THE DEAD OBEY!',e.x,e.y-48,'#c8d8ff');}
    [vx,vy]=chargeBoss(e,dx,dy,d,0.8,640);
  }else{
    const ratio=e.hp/e.hpMax;
    e.phase=ratio>0.75?1:ratio>0.5?2:ratio>0.25?3:4;
    if(e.phase===1){
      if(e.sc<=0){aimedBossShots(e,tgt,'dark',7,0.15,300,15);e.sc=1.1;floater('ASCENDANT DARKNESS!',e.x,e.y-48,e.col);}
      const dir=d<260?-0.6:0.3;vx=dx/d*e.spd*dir;vy=dy/d*e.spd*dir;
    }else if(e.phase===2){
      if(e.skillT<=0){blinkBoss(e,tgt);e.skillT=2.4;}
      if(e.summonT<=0){summonBossAdds(e,'skeleton',3,6);e.summonT=4.5;floater('THE DEAD OBEY!',e.x,e.y-48,e.col);}
      vx=dx/d*e.spd*0.6;vy=dy/d*e.spd*0.6;
    }else if(e.phase===3){
      if(e.skillT<=0){radialBossShots(e,'zap',18,260,16);aimedBossShots(e,tgt,'dark',5,0.12,320,17);e.skillT=1.5;floater('VOID TEMPEST!',e.x,e.y-48,e.col);}
      vx=dx/d*e.spd*1.15;vy=dy/d*e.spd*1.15;
    }else{
      [vx,vy]=chargeBoss(e,dx,dy,d,1.0,590);
      if(e.skillT<=0){radialBossShots(e,'dark',12,280,18);e.skillT=1.8;}
    }
  }
  return [vx,vy];
}
function spawnRushBoss(wave){ // boss rush arena wave: alternating Giant / Red Drake, escalating (Task 26)
  const giant=(wave%2)===1;
  const x=(MW>>1)*T+(wave%4<2?48:-48), y=(MH>>1)*T+((wave%2)?32:-32);
  const hp=Math.round((giant?(30+wave*10)*3:(78+wave*10)*2.5));
  G.enemies.push({type:giant?'skeleton':'dragon',x,y,r:giant?17:15,
    spd:(giant?78:95)*(1+wave*0.03),dmg:giant?16:18,shoot:false,orb:false,
    shield:false,guard:0,face:Math.atan2(G.player.y-y,G.player.x-x),
    tp:false,tpCd:0,poison:false,expl:false,
    boss:true,name:giant?'THE GIANT':'THE RED DRAKE',scale:giant?1.75:1.5,hpMax:hp,
    chargeT:2.5,dashT:0,dashX:0,dashY:0,
    hp,sc:99,wx:rand()*6.28,wt:1,kbx:0,kby:0,hit:0,ang:0,status:{}});
  floater('WAVE '+wave+': '+(giant?'THE GIANT':'THE RED DRAKE')+'!',x,y-40,'#ff5a3a');
  shake=10; SND.bossRoar();
}
function buildRushWave(cls){ // open arena with one boss; no maze, no grail, no adds
  const map=new Uint8Array(MW*MH);
  for(let y=0;y<MH;y++)for(let x=0;x<MW;x++)map[y*MW+x]=(x===0||y===0||x===MW-1||y===MH-1)?W_T:F;
  const start={x:5,y:(MH>>1)-1,w:4,h:4};
  const arena={x:(MW>>1)-6,y:(MH>>1)-5,w:12,h:10};
  const dg=new Int16Array(MW*MH).fill(-1);
  const ng={state:'play',level:1,map,dg,doors:[],rooms:[start,arena],start,grailRoom:arena,keyRoom:null,
    items:[],enemies:[],projs:[],parts:[],floaters:[],spawnT:9e9,paused:false,pauseMenu:-1,
    traps:[],crumbs:{},vaultRoom:null,trapRoom:null,teleRooms:null,secret:null,
    player:newPlayer(cls),player2:null,
    dailyMode:G&&G.dailyMode||false,rushMode:true,rushT:0,
    runSeed:(G&&G.runSeed)||0}; // P2-4: seed survives the rush-arena rebuild too
  G=ng;
  G.players=[G.player];
  placePlayerAtStart();
  revealRoom(start);
  spawnRushBoss(1);
}
function damageEnemy(e,dmg,mul,opts){
  if(e.burrow&&!e.grounded)return; // underground burrowers cannot be hit
  opts=opts||{};
  const att=opts.att||G.player; // damage attribution: credits, lifesteal and knockback origin follow the hero who swung (Task 23)
  if(e.shield&&e.guard>0&&!opts.quiet&&!(att.mods.shred>0)){
    let fa=Math.atan2(att.y-e.y,att.x-e.x)-e.face;
    while(fa>Math.PI)fa-=Math.PI*2; while(fa<-Math.PI)fa+=Math.PI*2;
    if(Math.abs(fa)<1.22){ // shielded front: chip damage only
      dmg*=0.2; e.guard--;
      floater('CLANG!',e.x,e.y-22,'#c8d8ff');
      fxSparks(e.x+Math.cos(fa+e.face)*e.r,e.y+Math.sin(fa+e.face)*e.r,5,170,'#c8d8ff',0.28,2); // sparks skid off the shield face toward the attacker
      if(e.guard<=0){e.stunT=3;floater('GUARD BROKEN!',e.x,e.y-34,'#ffe870');
        fxSparks(e.x,e.y,16,260,'#c8d8ff',0.5,3);fxSparks(e.x,e.y,8,120,'#ffe870',0.6,2); // guard shatter
        shake=Math.max(shake||0,4);ach('guard');}
    }
  }
  if(opts.crit===true){
    const pl=att; pl.critCount=(pl.critCount||0)+1;
    const every=Math.max(5,8-(pl.mods.lucky|0));
    if(pl.critCount%every===0){dmg*=2;opts.critHit=true;}
  }
  e.hp-=dmg; e.hit=0.12; if(!opts.quiet)SND.hit();
  if(!opts.quiet&&dmg>0){ // VAMPIRE FANG: lifesteal per landed hit
    const ls=att.mods.lifesteal|0;
    if(ls>0)att.hp=Math.min(att.maxhp,att.hp+ls);
  }
  if(!opts.quiet)floater((opts.critHit?'CRIT -':'-')+Math.round(dmg),e.x,e.y-14,opts.critHit?'#ffce2a':'#ff9a6a');
  const a=Math.atan2(e.y-att.y,e.x-att.x);
  e.kbx+=Math.cos(a)*230*(mul||1); e.kby+=Math.sin(a)*230*(mul||1);
  if(!opts.quiet&&dmg>0)fxSparks(e.x-Math.cos(a)*(e.r+2),e.y-Math.sin(a)*(e.r+2),opts.critHit?9:3,opts.critHit?260:150,opts.critHit?'#ffce2a':'#ffd8a0',opts.critHit?0.38:0.22,opts.critHit?3:2); // contact sparks; crits land as a gold burst
  if(opts.critHit)shake=Math.max(shake||0,2);
  if(e.hp<=0){
    if(e.final&&!G.ascended&&G.runDeaths===0){ // HOLLOW CROWN: undefeated, Sabbra refuses to die
      G.ascended=true; e.hp=Math.round(e.hpMax*0.4); e.ascend=true; e.col='#fff2c8';
      e.sc=0; e.skillT=0; e.summonT=0;
      shake=10; SND.door();
      floater('SABBRA ASCENDS!',e.x,e.y-40,'#ffd85a');
      for(let i=0;i<26;i++)G.parts.push({x:e.x,y:e.y,vx:(rand()-0.5)*320,vy:(rand()-0.5)*320,life:.8,col:'#fff2c8',size:4});
      return;
    }
    SND.kill();
    bestiaryKill(e); // lifetime counts + achievements (Task 25)
    G.hitStop=Math.max(G.hitStop||0,0.033);
    tfxPush({kind:'ring',x:e.x,y:e.y,col:e.boss?'#ffd85a':e.type==='ghost'?'#9ac8ff':'#e8e0c8',t:Date.now()}); // death shockwave ring
    for(let i=0;i<10;i++)G.parts.push({x:e.x,y:e.y,vx:(rand()-0.5)*180,vy:(rand()-0.5)*180,life:.5,col:e.type==='ghost'?'#9ac8ff':'#e8e0c8',size:3});
    if(rand()<0.32)G.items.push({x:e.x,y:e.y,type:'gold',v:3+(rand()*17|0)});
    else if(rand()<0.04)G.items.push({x:e.x,y:e.y,type:'wings'});
    if(e.pilfer&&e.steal){G.items.push({x:e.x,y:e.y+10,type:'gold',v:e.steal*2});floater('STOLEN HOARD!',e.x,e.y-28,'#ffd85a');}
    att.gold+=Math.max(1,Math.round(comboMul(att)*(1+(att.mods.king|0)))); // kills themselves are worth a coin
    att.xp++; 
    att.combo++; att.comboT=3;
    checkXp(); // XP: kills level you up (Task 12)
    if(att.combo>=2){floater('x'+att.combo+'!',e.x,e.y-30,'#ffae42'); SND.tick(att.combo);}
    if(att.combo>=10)ach('combo');
    if(att.gold>=2000)ach('hoard');
    if(att.cls===1){ // VALKYRIE berserker: kills heal and quicken
      att.hp=Math.min(att.maxhp,att.hp+2);
      att.frenzyT=2;
    }
    if(e.boss){ // mini-boss treasure
      G.bossSlain=true; // the guardian stays dead through player-death respawns (see killPlayer's wipe guard)
      G.items.push({x:e.x,y:e.y,type:'gold',v:150+(rand()*80|0)});
      G.items.push({x:e.x-18,y:e.y+8,type:'gold',v:120+(rand()*60|0)});
      G.items.push({x:e.x+18,y:e.y+8,type:'potion',sub:'red'});
      floater('BOSS SLAIN! +TREASURE',e.x,e.y-46,'#ffd83a'); shake=12; SND.grail();
    }
    if(e.final)campaignVictory(e.ascend?'THE HOLLOW CROWN IS YOURS!':'SABBRA ASCENDANT FALLS!',e.x,e.y-60,!!e.ascend);
    if(e.expl&&G.players.some(q=>!q.dead&&dist(q.x,q.y,e.x,e.y)<140)){ // imp chain-detonates near a hero
      shake=Math.max(shake||0,6);SND.door();
      fxBoom(e.x,e.y,'#ff8040');
      for(let i=0;i<20;i++)G.parts.push({x:e.x,y:e.y,vx:(rand()-0.5)*380,vy:(rand()-0.5)*380,life:.5,col:rand()<.5?'#ff5a3a':'#ffae42',size:4});
      for(const q of G.players) if(!q.dead&&dist(q.x,q.y,e.x,e.y)<50+q.r)damagePlayer(12,e.x,e.y,q);
    }
    G.enemies.splice(G.enemies.indexOf(e),1);
  }
}

function campaignVictory(message,x,y,crown){
  const bonus=Math.max(3,Math.floor(G.player.gold/500)*3); // souls x3 victory bonus
  if(!G.dailyMode){SOULS+=bonus;soulsSave();} // daily wins don't feed the meta
  if(crown){ach('crown');if(!G.dailyMode){SOULS+=50;soulsSave();}G.crownWin=true;} // the Ascended crown pays its own tithe
  G.winSouls=bonus+(crown&&!G.dailyMode?50:0);shake=18;SND.winFanfare();
  floater(message,x===undefined?G.player.x:x,y===undefined?G.player.y-50:y,'#ffd85a');
  G.state='win';
}

/* ---------------- collision helpers ---------------- */
function solidTile(t){return t===W_T||t===DOOR||t===LDOOR||t===HOLE;}
function lineBlocked(x0,y0,x1,y1){
  let tx=Math.floor(x0/T),ty=Math.floor(y0/T);
  const endX=Math.floor(x1/T),endY=Math.floor(y1/T),dx=x1-x0,dy=y1-y0;
  const sx=Math.sign(dx),sy=Math.sign(dy);
  const deltaX=dx===0?Infinity:T/Math.abs(dx),deltaY=dy===0?Infinity:T/Math.abs(dy);
  let maxX=dx===0?Infinity:((sx>0?(tx+1)*T:tx*T)-x0)/dx;
  let maxY=dy===0?Infinity:((sy>0?(ty+1)*T:ty*T)-y0)/dy;
  const blocked=(cx,cy)=>!inMap(cx,cy)||solidTile(G.map[cy*MW+cx]);
  while(tx!==endX||ty!==endY){
    if(maxX<maxY){tx+=sx;maxX+=deltaX;if(blocked(tx,ty))return true;}
    else if(maxY<maxX){ty+=sy;maxY+=deltaY;if(blocked(tx,ty))return true;}
    else{
      if(blocked(tx+sx,ty)||blocked(tx,ty+sy))return true;
      tx+=sx;ty+=sy;maxX+=deltaX;maxY+=deltaY;
      if(blocked(tx,ty))return true;
    }
  }
  return false;
}
function hitWall(x,y,r){
  const x0=Math.floor((x-r)/T), x1=Math.floor((x+r)/T);
  const y0=Math.floor((y-r)/T), y1=Math.floor((y+r)/T);
  for(let ty=y0;ty<=y1;ty++)for(let tx=x0;tx<=x1;tx++){
    if(!inMap(tx,ty))return true; // off-map is solid: nothing can drift past the world edge
    if(!solidTile(G.map[ty*MW+tx]))continue;
    const cx=clamp(x,tx*T,tx*T+T), cy=clamp(y,ty*T,ty*T+T);
    if((x-cx)*(x-cx)+(y-cy)*(y-cy)<r*r)return true;
  }
  return false;
}
function hasLOS(x0,y0,x1,y1){ // grid DDA: true when no solid tile between the two points
  const dx=x1-x0, dy=y1-y0, steps=Math.ceil(Math.hypot(dx,dy)/(T/2));
  for(let i=1;i<steps;i++){
    const tx=Math.floor((x0+dx*i/steps)/T), ty=Math.floor((y0+dy*i/steps)/T);
    if(!inMap(tx,ty)||solidTile(G.map[ty*MW+tx]))return false;
  }
  return true;
}
function safePlayerSpotNear(x,y,p,placed){
  for(let radius=0;radius<=128;radius+=12){
    const steps=radius===0?1:16;
    for(let i=0;i<steps;i++){
      const a=i*Math.PI*2/steps,sx=x+Math.cos(a)*radius,sy=y+Math.sin(a)*radius;
      if(hitWall(sx,sy,p.r))continue;
      if(placed.some(q=>dist(sx,sy,q.x,q.y)<p.r+q.r+2))continue;
      return {x:sx,y:sy};
    }
  }
  return null;
}
function bumpDoor(p,dx,dy){
  if(doorCd>0)return;
  const tx=Math.floor((p.x+dx*(p.r+4))/T), ty=Math.floor((p.y+dy*(p.r+4))/T);
  if(!inMap(tx,ty))return;
  const t=G.map[ty*MW+tx];
  if(t!==DOOR&&t!==LDOOR)return;
  doorCd=0.25;
  const d=G.doors[G.dg[ty*MW+tx]];
  if(!d)return;
  if(t===LDOOR){
    if(p.keys>0){
      p.keys--; openDoor(d); floater('UNLOCKED!',p.x,p.y-24,'#ffd85a'); SND.key();
    }else{ SND.locked(); floater('YOU NEED A KEY',p.x,p.y-24,'#ff6a6a'); }
  }else openDoor(d);
}
function openDoor(d,quiet=false){
  const ch=[];
  for(const [tx,ty] of d.tiles) if(inMap(tx,ty)){G.map[ty*MW+tx]=F;G.dg[ty*MW+tx]=-1;ch.push([ty*MW+tx,F]);}
  if(!quiet){SND.door();shake=Math.max(shake,2);}
  netTiles(ch,'door');
  if(G.state==='play'){G.doorFx=G.doorFx||[];for(const [tx,ty] of d.tiles)if(inMap(tx,ty))G.doorFx.push({i:ty*MW+tx,t:Date.now()});} // visual-only slab-retract FX; never broadcast, never in snapshots
}

/* ---------------- combat ---------------- */
function damagePlayer(n,fromX,fromY,pk){
  const p=pk||G.player;
  if(p.invuln>0||G.state!=='play'||p.dead)return;
  if(p.ally){ // the cage knight: takes a hit like a hero, dies quietly (gold drop), never ends the run
    p.hp-=n; p.invuln=0.9; p.hurtFx=.18; p.combo=0; p.comboT=0;
    const aa=Math.atan2(p.y-fromY,p.x-fromX);
    const akx=Math.cos(aa)*14,aky=Math.sin(aa)*14;
    if(!hitWall(p.x+akx,p.y,p.r))p.x+=akx;
    if(!hitWall(p.x,p.y+aky,p.r))p.y+=aky;
    if(p.hp<=0){
      p.dead=true; p.hp=0;
      G.items.push({x:p.x,y:p.y,type:'gold',v:15});
      floater('KNIGHT FALLS',p.x,p.y-30,'#9aa0b0'); SND.die(); shake=Math.max(shake,4);
      G.players=G.players.filter(q=>q!==p); // he is gone; his gold is his last gift
    }
    return;
  }
  p.hp-=n; p.invuln=0.9; p.hurtFx=.18; shake=6; SND.hurt(); rumble(.55,.3,140); p.combo=0; p.comboT=0; // P2-8: a hit is felt, not just seen
  { // THORNS card: contact attackers get zapped
    const th=p.mods.thorns|0;
    if(th>0)for(const e of G.enemies)
      if(dist(p.x,p.y,e.x,e.y)<50+e.r&&e!==G.player)damageEnemy(e,8*th,0.6,{quiet:true,att:p});
  }
  const a=Math.atan2(p.y-fromY,p.x-fromX);
  // knockback is collision-checked per axis — never shove the player into a wall
  const kx=Math.cos(a)*14, ky=Math.sin(a)*14;
  if(!hitWall(p.x+kx,p.y,p.r))p.x+=kx;
  if(!hitWall(p.x,p.y+ky,p.r))p.y+=ky;
  if(p.hp<=0)killPlayer(p);
}
function killPlayer(pk){
  const p=pk||G.player;
  p.lives--; SND.die(); shake=10;
  for(let i=0;i<24;i++)G.parts.push({x:p.x,y:p.y,vx:(rand()-0.5)*300,vy:(rand()-0.5)*300,life:.8,col:CLASSES[p.cls].col,size:4});
  tfxPush({kind:'ring',x:p.x,y:p.y,col:'#ff5a3a',t:Date.now()}); // hero-down shockwave ring
  if(p.lives<0){
    p.dead=true; // body stays where it fell — a teammate can revive it (Task 23)
    if(!p.ally)G.runDeaths=(G.runDeaths||0)+1; // a flawless run is now stained: no Ascension
    if(!G.players.filter(q=>!q.dead).length){ // whole team down: the run ends
      if(!G.dailyMode&&!G.rushMode)bankSouls(); // daily/boss-rush runs feed their own boards, not the meta (Task 24/26)
      // made the board? capture the score now (gold is the score) and prompt for initials
      if(G.dailyMode||G.rushMode||hsQualifies(G.player.gold)){
        G.pending={score:G.player.gold, level:G.level, cls:G.player.cls, cls2:G.player2?G.player2.cls:undefined, coop:!!G.player2, daily:!!G.dailyMode, rush:!!G.rushMode};
        G.entry={chars:[2,2,2], pos:2};   // start at "CCC", cursor on last slot
        G.state='entry';
      }else{
        G.state='over';
      }
    }
    return;
  }
  // Guardian preservation through the respawn wipe: a surviving boss is re-inserted as the SAME
  // entity, so it remembers its damage, phase and timers across the player's death. Nothing is
  // preserved once a boss is slain — a slain milestone boss stays dead (G.bossSlain) and an empty
  // rush room lets the wave timer (:1477) advance legitimately. The fresh-spawn fallback only
  // covers a milestone boss level whose entity never existed (e.g. spawned before this guard).
  const bossE=G.enemies.find(e=>e.boss);
  G.enemies=[]; G.projs=[];
  if(bossE)G.enemies.push(bossE);
  else if(!G.rushMode&&G.level%5===0&&G.level<=25&&!OPTS.noboss&&!G.bossSlain)spawnMilestoneBoss(G.level);
  p.hp=p.maxhp; G.hitStop=0;
  placePlayerAtStart(p);
  floater(p.lives+' LIVES LEFT',p.x,p.y-30,'#ff8a8a');
}
function playerAttack(p,c){
  p.cloakT=0; // attacking breaks the cloak
  const strMul=p.strT>0?2:1, curMul=statusMul(p,'dmgMul');
  const bonus=p.dmgBonus||0; // BLOOD SHRINE: permanent run-wide flat damage
  if(c.melee){
    p.atkT=c.rate; p.atkFx=0.13; SND.swing();
    for(const e of G.enemies.slice()){
      const d=dist(p.x,p.y,e.x,e.y);
      if(d>c.range+e.r||lineBlocked(p.x,p.y,e.x,e.y))continue;
      let da=Math.atan2(e.y-p.y,e.x-p.x)-p.ang;
      while(da>Math.PI)da-=Math.PI*2; while(da<-Math.PI)da+=Math.PI*2;
      const hitboxOverlap=d<p.r+e.r;
      if(hitboxOverlap||Math.abs(da)<c.arc*p.mods.arc*(1+0.25*(p.wTier-1))/2)damageEnemy(e,c.dmg*strMul*curMul*p.mods.dmg*(1+0.35*(p.wTier-1))+bonus,c.kb||1,{crit:true,att:p}); // weapon tiers: wider swing, sharper steel
    }
  }else{
    // WIZARD: spells cost mana; at 0 mana only a weak zap
    if(p.mana>=c.manaCost){
      p.mana-=c.manaCost;
      p.atkT=c.rate; p.atkFx=0.13; SND.shot();
      G.projs.push({x:p.x+Math.cos(p.ang)*16,y:p.y+Math.sin(p.ang)*16,
        vx:Math.cos(p.ang)*460,vy:Math.sin(p.ang)*460,dmg:c.dmg*strMul*curMul*p.mods.dmg*(1+0.30*(p.wTier-1))+bonus,kind:'magic',life:1,from:'p',own:p});
      for(let i=0;i<(p.mods.proj|0)+(p.wTier>=3?1:0);i++){ // ARROWSTORM card + FLAME-tier weapon: extra bolts, fanned
        const off=((i%2)?-1:1)*0.16*(1+(i>>1));
        G.projs.push({x:p.x,y:p.y,vx:Math.cos(p.ang+off)*460,vy:Math.sin(p.ang+off)*460,
          dmg:c.dmg*strMul*curMul*p.mods.dmg*0.6,kind:'magic',life:1,from:'p',own:p});
      }
    }else if(p.atkT<=0){
      p.atkT=.5; p.atkFx=0.1; SND.locked();
      G.projs.push({x:p.x+Math.cos(p.ang)*14,y:p.y+Math.sin(p.ang)*14,
        vx:Math.cos(p.ang)*300,vy:Math.sin(p.ang)*300,dmg:6*p.mods.dmg,kind:'zap',life:.5,from:'p',own:p});
    }
  }
}
function elfDash(p,c){
  if(p.dashCd>0||G.state!=='play')return;
  p.dashCd=1.5; p.dashT=0.16;
  p.invuln=Math.max(p.invuln,0.35);
  SND.door();
}
function altarCenter(){ // world coords of the altar pedestal
  const r=G.altarRoom;
  return r?{x:(r.x+r.w/2)*T,y:(r.y+r.h/2)*T}:null;
}
function altarInteract(){
  if(!G.altarRoom||G.altarUsed)return;
  const p=G.player,c=altarCenter();
  if(!c||dist(p.x,p.y,c.x,c.y)>52)return;
  if(G.altarType==='shrine'){ // BLOOD SHRINE: 30 hp now, +2 damage for the whole run
    if(p.hp<=35){floater('THE STONE DEMANDS MORE LIFE',p.x,p.y-28,'#ff5a5a');SND.locked();return;}
    p.hp-=30; p.dmgBonus=(p.dmgBonus||0)+2; G.altarUsed=true;
    floater('+2 MIGHT',c.x,c.y-24,'#ff8a6a'); SND.potion(); shake=5;
    for(let i=0;i<14;i++)G.parts.push({x:c.x,y:c.y,vx:(rand()-0.5)*220,vy:-60-rand()*140,life:.7,col:'#c8304a',size:3});
  }else{ // GAMBLER'S ALTAR: 50 gold, even money on three relics
    if(p.gold<50){floater('THE HOUSE WANTS 50 GOLD',p.x,p.y-28,'#ffd85a');SND.locked();return;}
    p.gold-=50; G.altarUsed=true;
    if(rand()<0.5){floater('THE HOUSE WINS',c.x,c.y-24,'#ff5a5a');SND.locked();}
    else{
      floater('THE FORTUNE SMILES',c.x,c.y-24,'#7aff9a');SND.grail();
      addItem(G.altarRoom,'amulet');
      const opts=[['gold',{v:40+(rand()*40|0)}],['ring'],['potion',{sub:'red'}],['food']];
      for(let i=0;i<2;i++){const o=opts[rand()*opts.length|0];addItem(G.altarRoom,o[0],o[1]);}
    }
  }
}
function spawnAlly(x,y){ // CAGE KNIGHT: a sword-arm companion, not a player
  const a={x,y,r:11,hp:60,hpMax:60,maxhp:60,dead:false,ally:true,face:0,atkT:0,kbx:0,kby:0,hit:0,hurtFx:0,
    status:{},mods:{},invuln:1.5,lives:0,cls:0,combo:0,comboT:0,gold:0,spdT:0,strT:0,flyT:0,cloakT:0,dashCd:0,regenT:0};
  G.players.push(a);
  return a;
}
function allyBrain(a,dt){ // follow the nearest hero at escort distance, swing at anything that closes
  a.atkT-=dt; a.invuln-=dt; if(a.hurtFx>0)a.hurtFx-=dt;
  let h=null,hd=1e9;
  for(const q of G.players) if(!q.ally&&!q.dead){const d=dist(a.x,a.y,q.x,q.y);if(d<hd){hd=d;h=q;}}
  let vx=0,vy=0;
  if(h){
    const d=hd||1,ux=(h.x-a.x)/d,uy=(h.y-a.y)/d;
    if(hd>160){vx=ux*125;vy=uy*125;}          // catch up
    else if(hd<90){vx=-ux*95;vy=-uy*95;}      // hold escort spacing
  }
  let e=null,ed=1e9;
  for(const q of G.enemies){const d=dist(a.x,a.y,q.x,q.y);if(d<ed){ed=d;e=q;}}
  if(e&&ed<44){ // stand ground and swing
    vx=0;vy=0;a.face=Math.atan2(e.y-a.y,e.x-a.x);
    if(a.atkT<=0){
      a.atkT=0.8;
      for(const q of G.enemies.slice())
        if(dist(a.x,a.y,q.x,q.y)<34+q.r&&!lineBlocked(a.x,a.y,q.x,q.y))damageEnemy(q,12,0.8,{att:a});
    }
  }
  const nx=a.x+vx*dt; if(!hitWall(nx,a.y,a.r))a.x=nx;
  const ny=a.y+vy*dt; if(!hitWall(a.x,ny,a.r))a.y=ny;
  if(vx||vy)a.face=Math.atan2(vy,vx);
}
function cageTick(dt){ // hold E beside the cage for one second to free the knight
  const cg=G.cage;
  if(!cg||cg.free){G.cageT=0;return;}
  const p=G.player;
  if((keys.e||keys.E)&&dist(p.x,p.y,cg.x,cg.y)<44){
    G.cageT=(G.cageT||0)+dt;
    if(G.cageT>=1){
      cg.free=true;G.cage=null;
      spawnAlly(cg.x,cg.y+26);
      SND.door();shake=4;
      floater('THE CAGE KNIGHT RISES!',cg.x,cg.y-30,'#ffd83a');
    }
  }else G.cageT=0;
}
function drawAlly(a){ // knight in bars' colors: steel plate, gold visor, sword along facing
  const x=px(a.x),y=py(a.y);
  if(x<-30||y<HW-30||x>VW+30||y>VH+30)return;
  const flash=a.hurtFx>0;
  ctx.fillStyle=flash?'#fff':'#8a92a8';
  ctx.beginPath();ctx.arc(x,y-4,6.5,0,7);ctx.fill();
  ctx.fillStyle=flash?'#fff':'#6a7288';ctx.fillRect(x-5,y+1,10,11);
  ctx.fillStyle='#ffd83a';ctx.fillRect(x-3,y-6,2,2);ctx.fillRect(x+1,y-6,2,2);
  ctx.strokeStyle='#d8d0c0';ctx.lineWidth=2;
  ctx.beginPath();ctx.moveTo(x+Math.cos(a.face)*7,y+Math.sin(a.face)*7);ctx.lineTo(x+Math.cos(a.face)*16,y+Math.sin(a.face)*16);ctx.stroke();ctx.lineWidth=1;
  ctx.fillStyle='#1c1620';ctx.fillRect(x-9,y-15,18,3); // hp pip bar
  ctx.fillStyle='#7aff9a';ctx.fillRect(x-8,y-14,Math.max(0,16*(a.hp/a.hpMax)),1);
}
function drawCage(){ // iron cage with a knight inside; hold-E progress ring
  const c=G.cage;if(!c)return;
  const x=px(c.x),y=py(c.y);
  if(x<-40||y<HW-40||x>VW+40||y>VH+40)return;
  ctx.fillStyle='#7a8296';ctx.beginPath();ctx.arc(x,y-2,6,0,7);ctx.fill(); // captive knight
  ctx.fillStyle='#5a626f';ctx.fillRect(x-5,y+2,10,10);
  ctx.fillStyle='#241c14';ctx.fillRect(x-17,y+10,34,4); // base
  ctx.strokeStyle='#8a7a5a';ctx.lineWidth=2;
  for(let i=-2;i<=2;i++){ctx.beginPath();ctx.moveTo(x+i*7,y-18);ctx.lineTo(x+i*7,y+11);ctx.stroke();}
  ctx.lineWidth=3;ctx.strokeRect(x-17,y-19,34,31);ctx.lineWidth=1;
  ctx.fillStyle='#ffe28a';ctx.font='10px monospace';ctx.textAlign='center';
  ctx.fillText('HOLD E',x,y-26);ctx.textAlign='left';
  const t=G.cageT||0;
  if(t>0){
    ctx.strokeStyle='#ffd83a';ctx.lineWidth=3;
    ctx.beginPath();ctx.arc(x,y-2,24,-Math.PI/2,-Math.PI/2+6.283*Math.min(1,t));ctx.stroke();ctx.lineWidth=1;
  }
}
function wonderEffect(pk){
  const p=pk||G.player, roll=rand()*4|0;
  if(roll===0){ // lightning: zaps everything nearby
    floater('WONDER: LIGHTNING!',p.x,p.y-30,'#9ac8ff'); shake=8; SND.shot();
    for(const e of G.enemies.slice()) if(dist(p.x,p.y,e.x,e.y)<300) damageEnemy(e,60,1.2,{att:p});
  }else if(roll===1){
    p.hp=p.maxhp; floater('WONDER: FULL HEAL!',p.x,p.y-30,'#7aff9a'); SND.potion();
  }else if(roll===2){
    p.spdT=10; p.strT=10; floater('WONDER: HASTE & MIGHT!',p.x,p.y-30,'#ffe870'); SND.potion();
  }else{
    floater('WONDER: GOLD!',p.x,p.y-30,'#ffd85a'); SND.gold();
    for(let i=0;i<8;i++){
      const a=rand()*6.28,d=30+rand()*70;
      if(!hitWall(p.x+Math.cos(a)*d,p.y+Math.sin(a)*d,4))
        G.items.push({x:p.x+Math.cos(a)*d,y:p.y+Math.sin(a)*d,type:'gold',v:10+(rand()*25|0)});
    }
  }
}
function bombAtPlayer(pk){ // pk lets the host detonate at the guest's hero (P2) when a bomb edge arrives over the wire
  const p=pk||G.player;
  if(p.bombs<=0||G.state!=='play')return;
  p.bombs--; shake=8; SND.door();
  tfxPush({kind:'ring',x:p.x,y:p.y,col:'#ffae42',t:Date.now()}); // blast ring ~96px: the bomb's damage radius is 70
  for(const d of G.doors.slice()){
    const inBlast=d.tiles.some(([tx,ty])=>{
      if(!inMap(tx,ty)||G.map[ty*MW+tx]!==DOOR)return false;
      const cx=clamp(p.x,tx*T,(tx+1)*T),cy=clamp(p.y,ty*T,(ty+1)*T);
      return dist(p.x,p.y,cx,cy)<=70;
    });
    if(inBlast)openDoor(d,true);
  }
  for(const e of G.enemies.slice())
    if(dist(p.x,p.y,e.x,e.y)<70+e.r&&!lineBlocked(p.x,p.y,e.x,e.y)) damageEnemy(e,60,1.6,{att:p});
  for(let i=0;i<26;i++)G.parts.push({x:p.x,y:p.y,vx:(rand()-0.5)*420,vy:(rand()-0.5)*420,life:.6,col:rand()<.5?'#ffae42':'#ff6a2a',size:4});
}

/* ---------------- update ---------------- */
function update(dt){
  if(shake>0)shake=Math.max(0,shake-dt*24);
  if(G.hitStop>0){G.hitStop=Math.max(0,G.hitStop-dt);return;}
  doorCd-=dt;
  // P2-8 haptics: boss telegraphs — the moment a skill or charge countdown crosses into the
  // telegraph window (<0.5s, same window the sprite + amber-arrow paths use) pulses the pad.
  // Each countdown is checked independently (a charge boss carries both; max() would mask one).
  // One uniform scan covers all five milestone bosses; guest mirror entities without the
  // timers simply never fire it.
  if(G.enemies)for(const e of G.enemies){
    if(!e.boss)continue;
    const sk=e.skillT!==undefined?e.skillT:-1, ct=e.chargeT!==undefined?e.chargeT:-1;
    const ps=e._hapticSk!==undefined?e._hapticSk:-1, pc=e._hapticHc!==undefined?e._hapticHc:-1;
    if((sk>0&&sk<.5&&ps>=.5)||(ct>0&&ct<.5&&pc>=.5))rumble(.22,.08,90);
    e._hapticSk=sk; e._hapticHc=ct;
  }
  for(const f of G.floaters){f.life-=dt;f.y-=28*dt;}
  G.floaters=G.floaters.filter(f=>f.life>0);
  for(const q of G.parts){q.life-=dt*(OPTS.reducedfx?2:1);q.x+=q.vx*dt;q.y+=q.vy*dt;} // reduced-effects: bursts fade twice as fast, halving on-screen density
  G.parts=G.parts.filter(q=>q.life>0);

  if(G.state==='trans'){
    G.transT-=dt;
    if(G.transT<=0){ buildLevel(G.level+1,true); for(const q of G.players){q.hp=Math.min(q.maxhp,q.hp+25);} const p=G.player; floater('LEVEL '+G.level+' \u2014 '+themeAt(G.level).name+'!',p.x,p.y-44,'#ffe28a'); }
    return;
  }
  if(G.state==='cards')return;
  if(G.state==='shop')return;
  if(G.state!=='play'||G.paused)return;
  if(G.p2pick)return; // co-op: world frozen while P2 picks a class
  const p1=G.player;
  updatePlayer(p1,CLASSES[p1.cls],{
    mx:clamp((keys.ArrowRight||keys.d||keys.padR?1:0)-(keys.ArrowLeft||keys.a||keys.padL?1:0)+(keys.tx||0),-1,1),
    my:clamp((keys.ArrowDown||keys.s||keys.padD?1:0)-(keys.ArrowUp||keys.w||keys.padU?1:0)+(keys.ty||0),-1,1),
    atk:!!(keys[keySlot(OPTS.attack)]||keys.padA||keys.tA)},dt);
  if(G.player2&&!G.player2.dead)updatePlayer(G.player2,CLASSES[G.player2.cls],{ // P1-4: pad[1] (keys.pad2*) joins keyboard IJKL/U for local P2
    mx:clamp(vIn.mx+(keys.l?1:0)-(keys.j?1:0)+(keys.pad2R?1:0)-(keys.pad2L?1:0),-1,1),my:clamp(vIn.my+(keys.k?1:0)-(keys.i?1:0)+(keys.pad2D?1:0)-(keys.pad2U?1:0),-1,1),atk:!!keys.u||vIn.atk||keys.pad2A},dt);
  if(G.player2)G.player2.gold=G.player.gold; // shared team pool, P1 holds it (Task 23)
  cageTick(dt);
  for(const q of G.players) if(q.ally&&!q.dead)allyBrain(q,dt);
  reviveTick(dt);
  {const al=G.players.filter(q=>!q.dead);
   G.lowHp=al.length>0&&Math.min.apply(null,al.map(q=>q.hp/q.maxhp))<0.25;}
  updateWorld(dt);
  if(G.rushMode&&G.state==='play'&&!G.enemies.length){ // boss rush: two beats of quiet, then the next wave rolls in (Task 26)
    G.rushT=(G.rushT||0)+dt;
    if(G.rushT>=2){
      G.level++; G.rushT=0;
      for(const q of G.players) if(!q.dead) q.hp=Math.min(q.maxhp,q.hp+25);
      if(G.level>=4)ach('rush');
      spawnRushBoss(G.level);
      if(G.level>=4)floater('WAVE '+G.level+'!',G.players[0].x,G.players[0].y-60,'#ff8a5a');
    }
  }
}
function reviveTick(dt){
  if(!G.player2){G.revT=0;return;}
  const dead=G.players.find(q=>q.dead&&!q.ally), live=G.players.find(q=>!q.dead&&!q.ally&&q.lives>0);
  if(!dead||!live||live.lives<=0||dist(live.x,live.y,dead.x,dead.y)>30){G.revT=0;return;}
  G.revT=(G.revT||0)+dt;
  if(G.revT>=2){
    const spot=safePlayerSpotNear(live.x,live.y,dead,[live]);
    if(!spot){G.revT=2;return;}
    G.revT=0; live.lives--;
    dead.x=spot.x;dead.y=spot.y;dead.dead=false; dead.hp=30; dead.invuln=2; dead.status={};
    SND.life(); shake=6; floater('REVIVED! (-1 life)',dead.x,dead.y-40,'#7aff9a');
  }
}
function updatePlayer(p,c,ctl,dt){
  if(p.dead)return;
  p.atkT-=dt; p.atkFx-=dt; p.invuln-=dt; if(p.hurtFx>0)p.hurtFx-=dt;
  if(p.dashCd>0)p.dashCd-=dt; if(p.dashT>0)p.dashT-=dt;
  if(p.frenzyT>0)p.frenzyT-=dt;
  if(p.comboT>0){p.comboT-=dt; if(p.comboT<=0){p.comboT=0;p.combo=0;}}
  if(p.flyT>0)p.flyT-=dt;
  if(p.cloakT>0)p.cloakT-=dt;
  if(p.regenT>0){p.regenT-=dt; p.hp=Math.min(p.maxhp,p.hp+6*dt);}
  if(p.tpLock>0)p.tpLock-=dt;
  if(G.tpFrom&&dist(p.x,p.y,G.tpFrom.x,G.tpFrom.y)>48)G.tpFrom=null;
  { // altar prompt: once per second while standing close
    const ar=G.altarRoom;
    if(ar&&!G.altarUsed&&dist(p.x,p.y,(ar.x+ar.w/2)*T,(ar.y+ar.h/2)*T)<52){
      p.altarPt=(p.altarPt||0)-dt;
      if(p.altarPt<=0){p.altarPt=1;floater(G.altarType==='shrine'?'E: OFFER BLOOD (30 hp \u2192 +2 dmg)':'E: WAGER 50 GOLD',p.x,p.y-32,'#c8a8ff');}
    }
  }
  for(const tr of G.traps){ // dart trap lines: brief lethal sweeps, telegraphed
    tr.ph+=dt;
    tr.on=(tr.ph%1.5)<0.18;
    if(tr.on&&Math.abs(p.y-tr.y)<12&&p.x>tr.x1-10&&p.x<tr.x2+10)damagePlayer(8,p.x,tr.y,p);
  }
  { // environmental hazards: lava burns (20dps), crumble floors give way after 0.8s
    const tx=Math.floor(p.x/T), ty=Math.floor(p.y/T);
    if(inMap(tx,ty)){
      const v=G.map[ty*MW+tx];
      if(v===LAVA){
        p.hp-=20*dt; p.lavaFx=(p.lavaFx||0)-dt;
        if(p.lavaFx<=0){p.lavaFx=0.45;floater('-9!',p.x,p.y-24,'#ff7a3a');}
        if(p.hp<=0&&G.state==='play')killPlayer(p);
      }
      if(v===POIS){ // slow poison: 4 hp/s while standing, green vignette
        p.hp-=4*dt; p.poisFx=(p.poisFx||0)-dt;
        if(p.poisFx<=0){p.poisFx=0.9;floater('-4',p.x,p.y-24,'#8ad83a');}
        if(p.hp<=0&&G.state==='play')killPlayer(p);
      }
      if(v===CRMB){
        const k=ty*MW+tx; G.crumbs[k]=(G.crumbs[k]||0)+dt;
        if(G.crumbs[k]>0.8)collapseCrumbs([k]);
      }
    }
  }
  { // secret wall: bumping the cracky tile opens a hidden alcove
    const sec=G.secret;
    if(sec&&!sec.opened){
      const sx=(sec.dx+0.5)*T, sy=(sec.dy+0.5)*T;
      if(Math.abs(p.x-sx)<30&&Math.abs(p.y-sy)<30){
        sec.opened=true;
        G.map[sec.dy*MW+sec.dx]=F; G.map[sec.y*MW+sec.x]=F;
        netTiles([[sec.dy*MW+sec.dx,F],[sec.y*MW+sec.x,F]],'secret'); // guest mirror: the alcove opens there too
        G.items.push({x:(sec.x+0.5)*T,y:(sec.y+0.5)*T,type:'gold',v:120+(rand()*90|0)});
        if(rand()<0.5)G.items.push({x:(sec.x+0.5)*T,y:(sec.y+0.5)*T-6,type:'potion',sub:rand()<0.5?'orange':'blue'});
        for(let i=0;i<14;i++)G.parts.push({x:sx,y:sy,vx:(rand()-0.5)*220,vy:(rand()-0.5)*220,life:.6,col:'#8a7a5a',size:3});
        SND.door(); floater('SECRET DOOR!',p.x,p.y-34,'#ffe28a');
      }
    }
  }
  if(p.cls===4){ // PALADIN: innate shockwave every 8s
    p.shockT-=dt;
    if(p.shockT<=0){
      p.shockT=8;
      for(let i=0;i<16;i++){const a=i/16*6.283;G.parts.push({x:p.x+Math.cos(a)*30,y:p.y+Math.sin(a)*30,vx:Math.cos(a)*220,vy:Math.sin(a)*220,life:.4,col:'#ffe8a0',size:3});}
      SND.door(); shake=Math.max(shake||0,4);
      for(const e of G.enemies.slice())if(dist(e.x,e.y,p.x,p.y)<92&&!lineBlocked(p.x,p.y,e.x,e.y))damageEnemy(e,15,2.2,{att:p});
    }
  }
  if(p.strT>0)p.strT-=dt; if(p.spdT>0)p.spdT-=dt;
  // WIZARD mana regen
  if(c.mana&&p.mana<p.maxMana)p.mana=Math.min(p.maxMana,p.mana+12*p.mods.manaRegen*dt);

  // health drains slowly at a per-class rate, like the original
  p.hp-=c.drain*p.mods.drain*dt*(OPTS.drain?0.5:1)*diffCfg().drainMul; // P1-5: tier scalar on top of the assist
  let pDot=tickStatuses(p,dt);
  if(UNLOCKS.dragonskin&&p===G.player)pDot*=0.5; // unlock ladder v1: DRAGONSKIN halves status DoT — host's own player only (co-op: P2/guests unaffected)
  if(pDot>0){
    p.hp-=pDot;
    p.dotAcc=(p.dotAcc||0)+pDot; p.dotFx=(p.dotFx||0)-dt;
    if(p.dotAcc>0&&p.dotFx<=0){p.dotFx=0.4;floater('-'+Math.max(1,Math.round(p.dotAcc)),p.x,p.y-26,hasStatus(p,'burn')?'#ff7a2a':hasStatus(p,'poison')?'#8aff6a':'#c8a0ff');p.dotAcc=0;}
    if(hasStatus(p,'burn')&&rand()<0.4)G.parts.push({x:p.x+(rand()-0.5)*14,y:p.y-4,vx:(rand()-0.5)*30,vy:-60-rand()*40,life:.5,col:'#ff8030',size:3});
  }
  if(p.hp<=0){p.hp=0;killPlayer(p);return;}

  // movement (ELF dash overrides with a fast burst along facing)
  let mx=ctl.mx, my=ctl.my;
  if(p.dashT>0){
    const dsp=520, nx=p.x+p.dirx*dsp*dt, ny=p.y+p.diry*dsp*dt;
    if(!hitWall(nx,p.y,p.r))p.x=nx;
    if(!hitWall(p.x,ny,p.r))p.y=ny;
    p.x=clamp(p.x,T,MW*T-T); p.y=clamp(p.y,T,MH*T-T);
    G.parts.push({x:p.x,y:p.y,vx:0,vy:0,life:.22,col:CLASSES[p.cls].col,size:9});
  }else if(mx||my){
    const m=Math.hypot(mx,my); if(m>1){mx/=m;my/=m;} // normalize keyboard diagonals, but analog magnitudes (<1) mean 'move slower' and must be kept
    p.dirx=mx; p.diry=my; p.ang=Math.atan2(my,mx);
    let sp=c.spd*p.mods.spd*statusMul(p,'spdMul');
    if(p.spdT>0)sp*=1.35;
    if(p.frenzyT>0)sp*=1.25; // VALKYRIE berserker quicken
    { // ICE CRYPT: slick floors give +15% accel and keep your momentum when you let go
      const itx=Math.floor(p.x/T),ity=Math.floor(p.y/T);
      p.onIce=inMap(itx,ity)&&G.map[ity*MW+itx]===ICE;
    }
    if(p.onIce)sp*=1.15;
    if(p.flyT>0){
      p.x=clamp(p.x+mx*sp*dt,T+2,MW*T-T-2);
      p.y=clamp(p.y+my*sp*dt,T+2,MH*T-T-2);
    }else{
      const nx=p.x+mx*sp*dt;
      if(!hitWall(nx,p.y,p.r))p.x=nx; else if(mx)bumpDoor(p,mx>0?1:-1,0);
      const ny=p.y+my*sp*dt;
      if(!hitWall(p.x,ny,p.r))p.y=ny; else if(my)bumpDoor(p,0,my>0?1:-1);
      p.x=clamp(p.x,T,MW*T-T); p.y=clamp(p.y,T,MH*T-T);
    }
    if(p.onIce){p.slx=mx*sp;p.sly=my*sp;}else{p.slx=p.sly=0;}
  }else if(p.slx||p.sly){ // ICE glide: coast on saved momentum, wall-checked, slow exponential decay
    const gtx=Math.floor(p.x/T),gty=Math.floor(p.y/T); // gliding off the ice onto stone stops you dead
    if(!inMap(gtx,gty)||G.map[gty*MW+gtx]!==ICE){p.slx=p.sly=0;}
    else{
    const f=Math.pow(0.94,dt*60);
    p.slx*=f; p.sly*=f;
    if(Math.hypot(p.slx,p.sly)<8){p.slx=p.sly=0;}
    else{
      const nx=p.x+p.slx*dt; if(hitWall(nx,p.y,p.r))p.slx=0;else p.x=nx;
      const ny=p.y+p.sly*dt; if(hitWall(p.x,ny,p.r))p.sly=0;else p.y=ny;
      p.x=clamp(p.x,T,MW*T-T); p.y=clamp(p.y,T,MH*T-T);
    }
    }
  }
  // de-embed safety: if the hero ever ends up inside geometry (e.g. flight expired), snap to the nearest free spot.
  // while airborne the hero may legally occupy blocked tiles (lava/walls) — but if flight ENDS there,
  // remember it and finish the de-embed the instant the wings expire (otherwise: permanent soft-lock in walls).
  if(hitWall(p.x,p.y,p.r)) p.wasInGeom=true;
  if(p.flyT<=0&&(p.wasInGeom||hitWall(p.x,p.y,p.r))){
    let out=null,best=1e18;
    for(let ty=1;ty<MH-1;ty++)for(let tx=1;tx<MW-1;tx++){
      if(G.map[ty*MW+tx]!==F)continue;
      const nx=tx*T+16, ny=ty*T+16;
      const d=(nx-p.x)*(nx-p.x)+(ny-p.y)*(ny-p.y);
      if(d<best&&!hitWall(nx,ny,p.r)){best=d;out=[nx,ny];}
    }
    if(out){p.x=out[0];p.y=out[1]; p.wasInGeom=false;}
  }
  if(ctl.atk&&p.atkT<=0)playerAttack(p,c);

  // each hero reveals rooms they walk into
  const room=roomOf(p.x,p.y);
  if(room)revealRoom(room);
}
function enemyOverlapsPlayers(e,x,y){
  return G.players.some(q=>!q.dead&&dist(x,y,q.x,q.y)<e.r+q.r);
}
function separateEnemyFromPlayers(e){
  for(const q of G.players){
    if(q.dead)continue;
    const min=e.r+q.r+0.05;
    const dx=e.x-q.x,dy=e.y-q.y,d=Math.hypot(dx,dy);
    if(d>=min)continue;
    const a=d>0.001?Math.atan2(dy,dx):(Number.isFinite(e.ang)?e.ang+Math.PI:0);
    for(let i=0;i<16;i++){
      const angle=a+i*Math.PI/8;
      const x=q.x+Math.cos(angle)*min,y=q.y+Math.sin(angle)*min;
      if(hitWall(x,y,e.r)||enemyOverlapsPlayers(e,x,y))continue;
      e.x=x;e.y=y;break;
    }
  }
}
function updateWorld(dt){

  // spawns
  G.spawnT-=dt;
  if(G.spawnT<=0){spawnEnemy();G.spawnT=Math.max(0.7,2.3-G.level*0.15)*(OPTS.gentle?1.6:1)*diffCfg().spawnIntMul;} // P1-5: tier scalar on top of the gentle assist

  // enemies
  for(const e of G.enemies.slice()){
    e.hit-=dt; e.sc-=dt;
    const eDot=tickStatuses(e,dt);
    if(eDot>0&&e.hp>0){
      damageEnemy(e,eDot,0,{quiet:true});
      e.dotAcc=(e.dotAcc||0)+eDot; e.dotFx=(e.dotFx||0)-dt;
      if(e.hp>0&&e.dotFx<=0&&e.dotAcc>0){e.dotFx=0.4;floater('-'+Math.max(1,Math.round(e.dotAcc)),e.x,e.y-18,'#9dff6a');e.dotAcc=0;}
    }
    if(e.hp<=0)continue;
    { // lava kills anything standing in it; enemies also stamp crumble tiles
      const etx=Math.floor(e.x/T), ety=Math.floor(e.y/T);
      if(inMap(etx,ety)){
        const ev=G.map[ety*MW+etx];
        if(ev===LAVA&&!e.boss){damageEnemy(e,9999,0,{quiet:true});continue;} // campaign bosses cannot be erased by room hazards
        if(ev===CRMB){const k=ety*MW+etx;G.crumbs[k]=(G.crumbs[k]||0)+dt;if(G.crumbs[k]>0.8)collapseCrumbs([k]);}
      }
    }
    separateEnemyFromPlayers(e); // recover existing overlaps before choosing a target or moving
    let tgt=null,td=1e18;
    for(const q of G.players){ if(q.dead)continue; const qd=dist(e.x,e.y,q.x,q.y); if(qd<td){td=qd;tgt=q;} }
    if(!tgt)continue;
    const dx=tgt.x-e.x, dy=tgt.y-e.y, d=td||1;
    e.ang=Math.atan2(dy,dx);
    const cloaked=tgt.cloakT>0;
    if(e.tpCd>0)e.tpCd-=dt;
    let vx=0,vy=0;
    if(e.stunT>0){ e.stunT-=dt; if(e.stunT<=0&&e.shield)e.guard=3; }
    else if(e.boss){[vx,vy]=milestoneBossBrain(e,tgt,dx,dy,d,dt);}
    else if(e.tp&&!cloaked&&d<70&&e.tpCd<=0){ // mage blinks away from melee
      for(let i=0;i<30;i++){
        const dd=200+rand()*120,a0=rand()*6.28,tx=e.x+Math.cos(a0)*dd,ty=e.y+Math.sin(a0)*dd;
        if(!hitWall(tx,ty,e.r)&&dist(tx,ty,tgt.x,tgt.y)>150){
          for(let q=0;q<10;q++)G.parts.push({x:e.x,y:e.y,vx:(rand()-0.5)*200,vy:(rand()-0.5)*200,life:.4,col:'#b87aff',size:3});
          for(let q=0;q<10;q++)G.parts.push({x:tx,y:ty,vx:(rand()-0.5)*200,vy:(rand()-0.5)*200,life:.4,col:'#b87aff',size:3});
          e.x=tx;e.y=ty;e.tpCd=2.5;SND.potion();break;
        }
      }
    }
    else if(e.flee>0){ e.flee-=dt; vx=-dx/d*e.spd*1.25; vy=-dy/d*e.spd*1.25; } // thief bolts from the scene
    else if(e.heal){ // healer keeps mid-range and pulse-heals wounded allies
      if(d<150){vx=-dx/d*e.spd;vy=-dy/d*e.spd;}
      else if(d>250){vx=dx/d*e.spd*0.7;vy=dy/d*e.spd*0.7;}
      if(e.sc<=0){
        let healed=false;
        for(const q of G.enemies) if(q!==e&&!q.dead&&q.hp<q.hpMax&&dist(e.x,e.y,q.x,q.y)<140&&hasLOS(e.x,e.y,q.x,q.y)){
          q.hp=Math.min(q.hpMax,q.hp+q.hpMax*0.18);healed=true;floater('+HP',q.x,q.y-24,'#7dff9a');
        }
        if(healed)SND.potion();
        e.sc=2.4;
      }
    }
    else if(e.beam){ // sniper: telegraphed hitscan beam at range, hops away from melee
      if(d<130&&e.tpCd<=0){
        for(let i=0;i<20;i++){
          const a0=rand()*6.28,dd=140+rand()*100,hx=e.x+Math.cos(a0)*dd,hy=e.y+Math.sin(a0)*dd;
          if(!hitWall(hx,hy,e.r)&&dist(hx,hy,tgt.x,tgt.y)>150){e.x=hx;e.y=hy;e.tpCd=2.5;SND.potion();break;}
        }
      }
      else if(d>190&&e.sc<=0&&hasLOS(e.x,e.y,tgt.x,tgt.y)){
        e.charge=(e.charge||0)+dt;
        for(let i=1;i<=4;i++){const f=i/5;G.parts.push({x:e.x+(tgt.x-e.x)*f,y:e.y+(tgt.y-e.y)*f,vx:0,vy:0,life:.08,col:'#ff4030',size:2});}
        if(e.charge>=0.9){ // FIRE along the aimed line, LOS re-checked honestly
          e.charge=0;e.sc=1.8;
          if(hasLOS(e.x,e.y,tgt.x,tgt.y)){
            damagePlayer(e.dmg,e.x,e.y,tgt);
            for(let i=0;i<=8;i++){const f=i/8;G.parts.push({x:e.x+(tgt.x-e.x)*f,y:e.y+(tgt.y-e.y)*f,vx:0,vy:0,life:.25,col:'#ffd0a0',size:3});}
            SND.shot();
          }
        }
      }
      else if(d<=190){vx=dx/d*e.spd*0.6;vy=dy/d*e.spd*0.6;}
    }
    else if(e.burrow){ // burrower: hunts from underground (unhittable), surfaces to strike
      e.dug=(e.dug||0)+dt;
      if(!e.grounded){
        vx=dx/d*e.spd*1.5;vy=dy/d*e.spd*1.5;
        if(d<48||e.dug>4){e.grounded=true;e.dug=0;shake=Math.max(shake||0,4);floater('!',e.x,e.y-24,'#ff8030');}
      }else{
        vx=dx/d*e.spd*0.7;vy=dy/d*e.spd*0.7;
        if(e.dug>2.5){e.grounded=false;e.dug=0;}
      }
    }
    else if(cloaked){
      e.wt-=dt; if(e.wt<=0){e.wx=rand()*6.28;e.wt=1+rand()*2;}
      vx=Math.cos(e.wx)*e.spd*0.4; vy=Math.sin(e.wx)*e.spd*0.4;
    }
    else if(e.type==='ghost'){ vx=dx/d*e.spd; vy=dy/d*e.spd; }
    else if(d<560){ vx=dx/d*e.spd; vy=dy/d*e.spd; }
    else{
      e.wt-=dt; if(e.wt<=0){e.wx=rand()*6.28;e.wt=1+rand()*2;}
      vx=Math.cos(e.wx)*e.spd*0.5; vy=Math.sin(e.wx)*e.spd*0.5;
    }
    if(e.shield&&(vx||vy))e.face=Math.atan2(vy,vx); // knight's shield tracks where he walks
    if(e.type!=='ghost'&&!(e.burrow&&!e.grounded)){
      const nx=e.x+vx*dt;
      if(!hitWall(nx,e.y,e.r)&&!enemyOverlapsPlayers(e,nx,e.y))e.x=nx;
      const ny=e.y+vy*dt;
      if(!hitWall(e.x,ny,e.r)&&!enemyOverlapsPlayers(e,e.x,ny))e.y=ny;
    }else{
      const nx=e.x+vx*dt,ny=e.y+vy*dt;
      if(!enemyOverlapsPlayers(e,nx,e.y))e.x=nx;
      if(!enemyOverlapsPlayers(e,e.x,ny))e.y=ny;
    }
    e.kbx*=Math.pow(0.8,dt*60); e.kby*=Math.pow(0.8,dt*60);
    const ekx=e.kbx*dt, eky=e.kby*dt; // knockback, collision-checked (ghosts ignore walls anyway)
    if((e.type==='ghost'||!hitWall(e.x+ekx,e.y,e.r))&&!enemyOverlapsPlayers(e,e.x+ekx,e.y))e.x+=ekx;
    if((e.type==='ghost'||!hitWall(e.x,e.y+eky,e.r))&&!enemyOverlapsPlayers(e,e.x,e.y+eky))e.y+=eky;
    if(e.shoot&&e.sc<=0&&d<430&&!cloaked&&!(e.stunT>0)){
      e.sc=e.type==='dragon'?1.7:2.2; SND.shot();
      G.projs.push({x:e.x,y:e.y,vx:dx/d*(e.type==='dragon'?220:150),vy:dy/d*(e.type==='dragon'?220:150),
        dmg:e.type==='dragon'?14:8,kind:e.orb?'orb':'fire',life:3,from:'e'});
    }
    if(d<=tgt.r+e.r+Math.max(0.5,e.spd*dt+0.05)&&!(e.stunT>0)&&!(e.burrow&&!e.grounded)){
      if(e.expl){ damageEnemy(e,9999,0.5,{quiet:true}); } // imp detonates: unified death path
      else{
        damagePlayer(e.dmg,e.x,e.y,tgt);
        if(e.pilfer&&!(e.flee>0)&&tgt.gold>0){ // thief lifts gold on contact, then bolts
          const n=Math.min(tgt.gold,8+(rand()*10|0));tgt.gold-=n;e.steal=(e.steal||0)+n;e.flee=2.5;
          floater('-'+n+'g',tgt.x,tgt.y-20,'#ffd85a');
        }
        if(e.type==='dragon')applyStatus(tgt,'burn',3);
        if(e.type==='ghost')applyStatus(tgt,'chill',2);
        if(e.poison)applyStatus(tgt,'poison',3);
      }
    }
  }

  // projectiles
  for(const q of G.projs){
    q.life-=dt; q.x+=q.vx*dt; q.y+=q.vy*dt;
    if(q.life<=0||!inMap(Math.floor(q.x/T),Math.floor(q.y/T))||solidTile(G.map[Math.floor(q.y/T)*MW+Math.floor(q.x/T)])){
      q.dead=true;
      for(let i=0;i<5;i++)G.parts.push({x:q.x,y:q.y,vx:(rand()-0.5)*120,vy:(rand()-0.5)*120,life:.3,col:q.kind==='orb'?'#9ac8ff':'#ffb060',size:3});
      continue;
    }
    if(q.from==='p'){
      for(const e of G.enemies.slice())
        if(dist(q.x,q.y,e.x,e.y)<e.r+6){damageEnemy(e,q.dmg,1,{crit:true,critKind:q.kind,att:q.own||G.player});q.dead=true;break;}
    }else{
      for(const pv of G.players){
        if(pv.dead||dist(q.x,q.y,pv.x,pv.y)>=pv.r+6)continue;
        damagePlayer(q.dmg,q.x,q.y,pv); q.dead=true;
        if(q.kind==='fire')applyStatus(pv,'burn',3);
        if(q.kind==='orb')applyStatus(pv,'chill',2);
        break;
      }
    }
  }
  G.projs=G.projs.filter(q=>!q.dead);

  // items: every living hero picks up what they stand on; gold joins the shared pool
  for(const pv of G.players){
    if(pv.dead||pv.ally)continue; // the cage knight carries no loot
    const p=pv;
  for(const it of G.items.slice()){
    if(dist(it.x,it.y,p.x,p.y)>p.r+13)continue;
    const take=()=>G.items.splice(G.items.indexOf(it),1);
    switch(it.type){
      case 'gold': {const gg=Math.max(1,Math.round(it.v*comboMul(p))); G.player.gold+=gg; SND.gold(); floater('+'+gg+' '+(rand()<0.4?pick(FLAVOR.gold):'GOLD')+(p.combo>=2?' x'+p.combo:''),it.x,it.y-14,'#ffd85a'); take(); break;}
      case 'food': p.hp=Math.min(p.maxhp,p.hp+15); SND.food(); floater(pick(FLAVOR.food),it.x,it.y-14,'#ffb07a'); take(); break;
      case 'key':  p.keys++; SND.key(); floater(pick(FLAVOR.key),it.x,it.y-14,'#ffe88a'); take(); break;
      case 'wings': p.flyT=8; SND.potion(); floater('WINGS OF FLIGHT!',it.x,it.y-14,'#cfe8ff'); take(); break;
      case 'cloak': p.cloakT=6; SND.potion(); floater('INVISIBILITY!',it.x,it.y-14,'#9ab8d8'); take(); break;
      case 'ring': p.regenT=10; SND.potion(); floater('RING OF REGEN!',it.x,it.y-14,'#7aff9a'); take(); break;
      case 'amulet': wonderEffect(p); take(); break;
      case 'bomb':
        if(p.bombs<3){p.bombs++;SND.key();floater('BOMB! (press B)',it.x,it.y-14,'#c8c8d8');}
        else{G.player.gold+=50;SND.gold();floater('+50 GOLD (BOMBS FULL)',it.x,it.y-14,'#ffd85a');}
        take(); break;
      case 'potion':
        if(it.sub==='red'){p.hp=Math.min(p.maxhp,p.hp+40);floater('+'+pick(FLAVOR.red),it.x,it.y-14,'#ff7a7a');}
        else if(it.sub==='orange'){p.strT=15;floater(pick(FLAVOR.orange),it.x,it.y-14,'#ffa040');}
        else if(it.sub==='blue'){
          if(p.cls===3){p.mana=p.maxMana;floater('MANA '+pick(FLAVOR.blue),it.x,it.y-14,'#7ac8ff');}
          else{p.spdT=15;floater('SPEED '+pick(FLAVOR.blue),it.x,it.y-14,'#7ac8ff');}
        }
        else if(it.sub==='gold'){p.lives++;floater(pick(FLAVOR.glife),it.x,it.y-14,'#fff0a0');}
        else if(it.sub==='amber'){p.status={};p.dotAcc=0;floater(pick(FLAVOR.amber),it.x,it.y-14,'#ffce54');}
        it.sub==='gold'?SND.life():SND.potion(); take(); break;
      case 'grail':
        G.player.gold+=500; SND.grail(); ach('grail');
        if(G.level===25&&OPTS.noboss){take();campaignVictory('THE FINAL GRAIL IS YOURS!');break;}
        if(G.level%2===0){ G.state='shop'; G.shopStock=shopStock(); } // even levels: merchant; odd: cards
        else{ G.state='cards'; G.cardKind='boon'; G.cardChoices=pickCards(G.player); }
        take(); break;
      case 'tpad': // teleporter pad: swap with the twin pad in the paired room
        if(p.tpLock>0)break;
        if(G.tpFrom&&dist(it.x,it.y,G.tpFrom.x,G.tpFrom.y)<24)break; // arrived here just now: don't bounce
        {const party=[p,...G.players.filter(q=>q!==p)],placements=[];
        for(const q of party){
          const spot=safePlayerSpotNear(it.tx,it.ty,q,placements);
          if(!spot){placements.length=0;break;}
          placements.push({player:q,...spot,r:q.r});
        }
        if(!placements.length)break;
        for(const {player:q,x,y} of placements){q.x=x;q.y=y;q.tpLock=0.9;q.wasInGeom=false;}}
        G.tpFrom={x:it.tx,y:it.ty};
        SND.potion(); floater('WHOOSH!',p.x,p.y-30,'#9ab8ff');
        for(let i=0;i<12;i++)G.parts.push({x:p.x,y:p.y,vx:(rand()-0.5)*260,vy:(rand()-0.5)*260,life:.4,col:'#9ab8ff',size:3});
        break;
      case 'weapon':
        if(p.wTier<3){
          p.wTier++; SND.life();
          const ns=WEAPON_TIERS[p.cls];
          floater(ns[p.wTier-2]+' \u2192 '+ns[p.wTier-1]+'!',it.x,it.y-14,'#ffd83a');
        }else{
          G.player.gold+=80; SND.gold(); floater('+80 GOLD (BLADE MASTERED)',it.x,it.y-14,'#ffd85a');
        }
        take(); break;
    }
  }
  }
}

/* ---------------- drawing ---------------- */
const cam={x:0,y:0};
function updCam(){
  const al=G.players.filter(q=>!q.dead);
  const ps=al.length?al:[G.player];
  let mx=ps.reduce((s,q)=>s+q.x,0)/ps.length, my=ps.reduce((s,q)=>s+q.y,0)/ps.length; // co-op: camera frames both heroes
  if(!isFinite(mx))mx=cam.x+VW/2; if(!isFinite(my))my=cam.y+VH/2; // NaN position must never poison the canvas transform (blank-screen freeze)
  const z=bigOn()?BIGZ:1; // handheld zoom: view shrinks by z, so the camera may run past the old edges symmetrically (z=1 → original clamp exactly)
  cam.x=clamp(mx-VW/2,VW/(2*z)-VW/2,MW*T-VW/2-VW/(2*z));
  cam.y=clamp(my-VH/2,VH/(2*z)-VH/2,MH*T-VH/2-VH/(2*z));
}
function px(wx){return wx-cam.x;} function py(wy){return wy-cam.y+HW;}

/* ---- Phase 5: environment tilesets — sprite-first, procedural fallback ----
   Sheet contract (scripts/env_tiles.py): 8 cols x 6 rows of 32px frames.
   row0 floors 0-4 | row1 walls 8-11 | row2 doors 16-20 | row3 hazards 24-31
   row4 props 32-39 | row5 secret+tpad 40-43. Missing sheet or frame => drawSprite
   returns false and the original procedural renderer takes over untouched. */
const ENV_SPRITES={CRYPT:'env.crypt',CATACOMBS:'env.catacombs',"DRAGON'S LAIR":'env.dragons-lair','ICE CRYPT':'env.ice-crypt','TOXIC FEN':'env.toxic-fen'};
function envFrameFor(t,tx,ty,h,now){
  now=now===undefined?Date.now():now;
  if(t===F){
    if(h%17===0)return 2; // cracked slab variant
    if(h%19===0)return 3; // accent inlay variant
    return h%2?1:0;       // deterministic floor variation from the existing tile hash
  }
  if(t===W_T){
    // occlusion rule: wall face (capstone + AO) where floor meets wall, flat top where the wall mass continues
    const southOpen=!inMap(tx,ty+1)||G.map[(ty+1)*MW+tx]!==W_T;
    if(southOpen)return h%4?9:10;
    const northOpen=!inMap(tx,ty-1)||G.map[(ty-1)*MW+tx]!==W_T;
    if(northOpen)return h%4?8:11;   // capstone row on the mass's north edge
    return h%4?12:13;               // interior mass: block courses, no stripe
  }
  if(t===DOOR)return 16;
  if(t===LDOOR)return 17;
  if(t===LAVA)return ((tx+ty+Math.floor(now/350))%2)?25:24;
  if(t===CRMB){const c=(G.crumbs&&G.crumbs[ty*MW+tx])||0;return c>0.67?28:c>0.34?27:26;}
  if(t===HOLE)return 29;
  if(t===ICE)return 4;
  if(t===POIS)return ((tx+ty+Math.floor(now/420))%2)?31:30;
  return -1;
}
// Non-colliding floor props, deterministic from the coordinate hash (daily-seed stable,
// host/guest identical without any protocol change). Only placed on floor tiles whose
// four neighbors are all walkable floor, so a prop never crosses a collision boundary
// and never crowds a hazard, door, secret, or teleport pad.
function envPropFrame(tx,ty){
  if(!G.map||G.map[ty*MW+tx]!==F)return -1;
  for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){
    const nx=tx+dx,ny=ty+dy;
    if(!inMap(nx,ny)||G.map[ny*MW+nx]!==F)return -1;
  }
  const h=tileHash(tx,ty);
  if(h%13!==0)return -1;
  const PROPS=[32,34,35,36,37,38,39]; // torch, bones, rubble, urn, chain, crystal, banner
  return PROPS[(h>>>4)%PROPS.length];
}
/* ---- Phase 6: item icons — sprite-first, procedural fallback ----
   Sheet contract (scripts/item_icons.py): 8 cols x 4 rows of 32px frames.
   row0 gold/food/key/potRed | row1 potions orange/blue/gold/amber | row2 grail/weapon/bomb/wings
   row3 cloak/ring/amulet/reserved. Even frame = rest, odd = 1px bob + corner sparkle.
   Phase 5 rules unchanged: missing sheet or frame => drawSprite returns false and
   drawItem's original procedural art takes over untouched. tpad stays on the env sheet. */
const ITEM_ART={gold:0,food:2,key:4,grail:16,weapon:18,bomb:20,wings:22,cloak:24,ring:26,amulet:28};
const POTION_ART={red:6,orange:8,blue:10,gold:12,amber:14};
function itemSpriteFrame(it){
  const base=it.type==='potion'?(POTION_ART[it.sub]!=null?POTION_ART[it.sub]:6):ITEM_ART[it.type];
  if(base==null)return -1;
  // position-derived phase so nearby pickups twinkle out of sync; host/guest identical
  return base+(Math.floor(Date.now()/260+((it.x*7+it.y*13)|0))%2);
}
/* ---- Phase 6: projectile sprites — same sprite-first/fallback rules ----
   Sheet contract (scripts/proj_fx.py): 8 cols x 3 rows of 16px frames.
   row0 magic/zapP/zapE/fire | row1 orb/bone/dark/poison | row2 reserved.
   magic+zapP are PLAYER shots (from:'p'); zapE/fire/orb/bone/dark/poison
   are hostile. All art points +x; drawProjs rotates directional kinds by
   the velocity angle (orb + player zap are radial, drawn unrotated).
   Frame N+1 = brightness pulse with an identical silhouette. */
const PROJ_ART={magic:0,zapP:2,zapE:4,fire:6,orb:8,bone:10,dark:12,poison:14};
function projSpriteFrame(q){
  const key=q.kind==='zap'?(q.from==='p'?'zapP':'zapE'):q.kind;
  const base=PROJ_ART[key];
  if(base==null)return -1;
  // fast ~12fps pulse; position-derived phase so volleys shimmer out of sync
  return base+(Math.floor(Date.now()/80+((q.x*3+q.y*7)|0))&1);
}
function drawProjs(){
  for(const q of G.projs){
    const x=px(q.x), y=py(q.y);
    const pf=projSpriteFrame(q);
    if(pf>=0){
      const radial=q.kind==='orb'||(q.kind==='zap'&&q.from==='p');
      const rot=radial?0:Math.atan2(q.vy,q.vx);
      if(drawSprite('proj.sheet',pf,x,y,{pivot:{x:8,y:8},rotation:rot}))continue;
    }
    const col=q.kind==='magic'?'#9ab8ff':q.kind==='orb'?'#7ad0ff':q.kind==='zap'?'#ffe870':q.kind==='dark'?'#b87aff':q.kind==='bone'?'#e8e0c8':'#ff8030';
    ctx.fillStyle=col;
    ctx.beginPath();ctx.arc(x,y,q.kind==='fire'?6:q.kind==='zap'?3:5,0,7);ctx.fill();
    ctx.fillStyle='rgba(255,255,255,.7)';ctx.beginPath();ctx.arc(x,y,2,0,7);ctx.fill();
  }
}
function drawMap(){
  const x0=Math.floor(cam.x/T), x1=Math.ceil((cam.x+VW)/T);
  const y0=Math.floor(cam.y/T), y1=Math.ceil((cam.y+VH)/T);
  const now=Date.now(), envKey=ENV_SPRITES[themeAt(G.level).name];
  if(G.doorFx&&G.doorFx.length)G.doorFx=G.doorFx.filter(f=>now-f.t<340);
  for(let ty=y0;ty<=y1;ty++)for(let tx=x0;tx<=x1;tx++){
    if(!inMap(tx,ty))continue;
    const t=G.map[ty*MW+tx], sx=tx*T-cam.x, sy=ty*T-cam.y+HW;
    const h=tileHash(tx,ty), th=themeAt(G.level);
    let drewEnv=false;
    if(envKey){
      if(G.doorFx)for(const fx of G.doorFx){if(fx.i===ty*MW+tx){const age=now-fx.t;if(age<330){const fr=18+Math.min(2,(age/110)|0);drewEnv=drawSprite(envKey,fr,sx,sy,{pivot:{x:0,y:0}});}break;}}
      if(!drewEnv){const fr=envFrameFor(t,tx,ty,h,now);if(fr>=0)drewEnv=drawSprite(envKey,fr,sx,sy,{pivot:{x:0,y:0}});}
    }
    if(drewEnv){
      if(t===ICE&&fCount(tx,ty)>0){ctx.strokeStyle='rgba(220,245,255,.5)';ctx.strokeRect(sx+.5,sy+.5,T-1,T-1);} // freeze affordance stays on top
      continue;
    }
    if(t===F){
      ctx.fillStyle=h%5===0?th.floorA:th.floorB;
      ctx.fillRect(sx,sy,T,T);
      ctx.strokeStyle='rgba(0,0,0,.25)';ctx.strokeRect(sx+.5,sy+.5,T-1,T-1);
      if(h%11===0){ctx.fillStyle='rgba(0,0,0,.2)';ctx.fillRect(sx+6+(h%12),sy+8+(h%10),10,2);}
    }else if(t===LAVA){
      const gl=0.6+0.25*Math.sin(Date.now()/300+tx*3+ty*5);
      ctx.fillStyle='#3a0e04'; ctx.fillRect(sx,sy,T,T);
      ctx.fillStyle=`rgba(255,110,30,${0.45+0.25*gl})`; ctx.fillRect(sx+1,sy+1,T-2,T-2);
      ctx.fillStyle=`rgba(255,220,120,${0.35*gl})`; ctx.fillRect(sx+6+(h%10),sy+6+(h%8),6,3);
    }else if(t===CRMB){
      ctx.fillStyle=th.floorB; ctx.fillRect(sx,sy,T,T);
      ctx.strokeStyle='rgba(0,0,0,.5)';ctx.lineWidth=1;
      ctx.beginPath();ctx.moveTo(sx+4,sy+4);ctx.lineTo(sx+T/2,sy+T/2);ctx.lineTo(sx+T-5,sy+7);
      ctx.moveTo(sx+T/2,sy+T/2);ctx.lineTo(sx+7,sy+T-5);ctx.stroke();
      if(G.crumbs[ty*MW+tx]>0.2){ctx.strokeStyle='rgba(0,0,0,.85)';ctx.beginPath();ctx.moveTo(sx+2,sy+T-6);ctx.lineTo(sx+T-3,sy+T-3);ctx.stroke();}
    }else if(t===HOLE){
      ctx.fillStyle='#050403'; ctx.fillRect(sx,sy,T,T);
      ctx.strokeStyle='rgba(60,45,30,.8)';ctx.strokeRect(sx+1.5,sy+1.5,T-3,T-3);
    }else if(t===ICE){
      ctx.fillStyle='#17222e'; ctx.fillRect(sx,sy,T,T);
      ctx.fillStyle='rgba(159,223,255,.55)'; ctx.fillRect(sx+1,sy+1,T-2,T-2);
      ctx.fillStyle='rgba(255,255,255,.35)'; ctx.fillRect(sx+4+(h%12),sy+4+(h%9),7,2); // frost gleam
      if(fCount(tx,ty)>0){ctx.strokeStyle='rgba(220,245,255,.5)';ctx.strokeRect(sx+.5,sy+.5,T-1,T-1);ctx.strokeStyle='rgba(0,0,0,.25)';}
    }else if(t===POIS){
      const bub=0.5+0.5*Math.sin(Date.now()/420+tx*4+ty*7);
      ctx.fillStyle='#4a6b1f'; ctx.fillRect(sx,sy,T,T);
      ctx.fillStyle=`rgba(20,40,10,${0.35+0.25*bub})`; ctx.fillRect(sx+3,sy+3,T-6,T-6);
      ctx.fillStyle=`rgba(150,230,80,${0.30*bub})`; ctx.beginPath();
      ctx.arc(sx+8+(h%10),sy+9+(h%8),2.2+bub,0,7);ctx.fill();
      ctx.fillStyle=`rgba(150,230,80,${0.22*(1-bub)})`; ctx.beginPath();ctx.arc(sx+21,sy+20,1.8+(1-bub),0,7);ctx.fill();
    }else if(t===W_T){
      ctx.fillStyle='#120c08'; ctx.fillRect(sx,sy,T,T);
      ctx.fillStyle=h%3?th.wallA:th.wallB; ctx.fillRect(sx+1,sy+1,T-2,T-2);
      ctx.fillStyle=th.edge; ctx.fillRect(sx+1,sy+1,T-2,3);
      ctx.fillStyle=th.shade; ctx.fillRect(sx+1,sy+T-4,T-2,3);
      ctx.fillStyle='rgba(0,0,0,.3)'; ctx.fillRect(sx+(h%2?T/2:6),sy+4,2,T-8);
    }else{
      ctx.fillStyle=th.floorB; ctx.fillRect(sx,sy,T,T);
      ctx.fillStyle=th.door; ctx.fillRect(sx+2,sy+2,T-4,T-4);
      ctx.fillStyle=th.doorDk; ctx.fillRect(sx+2,sy+8,T-4,3); ctx.fillRect(sx+2,sy+T-13,T-4,3);
      if(t===LDOOR){ctx.fillStyle='#d8a838';ctx.fillRect(sx+T/2-3,sy+T/2-3,6,6);ctx.fillStyle='#241a12';ctx.fillRect(sx+T/2-1,sy+T/2-1,2,2);}
      else{ctx.fillStyle='#9a7a4a';ctx.fillRect(sx+T-9,sy+T/2-2,4,4);}
    }
  }
  // props ride the map layer: behind items, enemies and players (foreground priority holds)
  if(envKey)for(let ty=y0;ty<=y1;ty++)for(let tx=x0;tx<=x1;tx++){
    if(!inMap(tx,ty))continue;
    const pf=envPropFrame(tx,ty);
    if(pf>=0)drawSprite(envKey,pf,tx*T-cam.x,ty*T-cam.y+HW,{pivot:{x:0,y:0}});
  }
}
function drawAltar(){ // pedestal + glyph; dimmed after the offering is spent
  const c=altarCenter();if(!c)return;
  const x=px(c.x),y=py(c.y);
  if(x<-40||y<HW-40||x>VW+40||y>VH+40)return;
  const used=G.altarUsed;
  ctx.globalAlpha=used?0.45:1;
  ctx.fillStyle='#1c1620';ctx.fillRect(x-14,y-2,28,10); // step
  ctx.fillStyle='#3a3040';ctx.fillRect(x-9,y-14,18,13); // block
  ctx.fillStyle='#4a4050';ctx.fillRect(x-9,y-14,18,3);
  const pulse=0.6+0.4*Math.sin(Date.now()/260);
  if(G.altarType==='shrine'){
    ctx.strokeStyle=`rgba(220,60,80,${(used?0.25:pulse).toFixed(2)})`;ctx.lineWidth=2;
    ctx.beginPath();ctx.arc(x,y-8,6,0,7);ctx.stroke();
    ctx.beginPath();ctx.moveTo(x-5,y-8);ctx.lineTo(x+5,y-8);ctx.stroke();
    ctx.beginPath();ctx.moveTo(x,y-13);ctx.lineTo(x,y-3);ctx.stroke();ctx.lineWidth=1;
  }else{
    ctx.fillStyle=`rgba(255,216,58,${(used?0.25:pulse).toFixed(2)})`;
    ctx.beginPath();ctx.arc(x,y-9,5,0,7);ctx.fill();
    ctx.fillStyle='#241c28';ctx.fillRect(x-1,y-12,2,6); // coin slot
  }
  ctx.globalAlpha=1;
}
function drawItem(it){
  const x=px(it.x), y=py(it.y);
  if(x<-24||y<HW-24||x>VW+24||y>VH+24)return;
  // sprite-first: the icon sheet owns every pickup except the teleport pad
  const ifr=itemSpriteFrame(it);
  if(ifr>=0){
    if(it.type==='grail'){ // objective halo stays under the sprite for visibility
      const pulse=1+Math.sin(Date.now()/200)*0.15;
      ctx.fillStyle='rgba(255,220,90,.18)';
      ctx.beginPath();ctx.arc(x,y,16*pulse,0,7);ctx.fill();
    }
    if(drawSprite('items.icons',ifr,x,y,{pivot:{x:16,y:16}}))return;
  }
  switch(it.type){
    case 'gold':
      ctx.fillStyle='#ffd83a';
      ctx.beginPath();ctx.arc(x-4,y+2,5,0,7);ctx.arc(x+4,y+3,5,0,7);ctx.arc(x,y-3,5,0,7);ctx.fill();
      ctx.fillStyle='#b8860b';ctx.fillRect(x-1,y-1,2,2);break;
    case 'food':
      ctx.fillStyle='#c86830';ctx.beginPath();ctx.ellipse(x,y,8,5,.5,0,7);ctx.fill();
      ctx.fillStyle='#f0e8d8';ctx.fillRect(x-9,y+2,4,3);break;
    case 'key':
      ctx.strokeStyle='#ffd83a';ctx.lineWidth=3;
      ctx.beginPath();ctx.arc(x-4,y-3,4,0,7);ctx.moveTo(x-1,y);ctx.lineTo(x+7,y+6);ctx.moveTo(x+4,y+7);ctx.lineTo(x+7,y+3);ctx.stroke();
      ctx.strokeStyle='#fff';break;
    case 'ring':
      ctx.strokeStyle='#ffd83a';ctx.lineWidth=2.5;
      ctx.beginPath();ctx.arc(x,y+1,6,0,7);ctx.stroke();
      ctx.fillStyle='#7aff9a';ctx.beginPath();ctx.arc(x,y-6,2.5,0,7);ctx.fill();break;
    case 'amulet':
      ctx.strokeStyle='#9ab8ff';ctx.lineWidth=1.5;
      ctx.beginPath();ctx.arc(x,y+4,7,Math.PI*1.15,Math.PI*1.85);ctx.stroke();
      ctx.fillStyle='#b87aff';ctx.beginPath();ctx.arc(x,y+1,4,0,7);ctx.fill();
      ctx.fillStyle='rgba(255,255,255,.6)';ctx.beginPath();ctx.arc(x-1.5,y-1,1.5,0,7);ctx.fill();break;
    case 'bomb':
      ctx.fillStyle='#30303a';ctx.beginPath();ctx.arc(x,y+2,6,0,7);ctx.fill();
      ctx.strokeStyle='#c8a05a';ctx.lineWidth=1.5;
      ctx.beginPath();ctx.moveTo(x+3,y-3);ctx.quadraticCurveTo(x+7,y-8,x+4,y-10);ctx.stroke();
      ctx.fillStyle='#ffae42';ctx.beginPath();ctx.arc(x+4,y-10,1.8,0,7);ctx.fill();break;
    case 'cloak':{
      ctx.fillStyle='rgba(150,170,210,.85)';
      ctx.beginPath();ctx.moveTo(x,y-8);ctx.quadraticCurveTo(x-8,y,x-6,y+7);ctx.lineTo(x+6,y+7);ctx.quadraticCurveTo(x+8,y,x,y-8);ctx.fill();
      ctx.fillStyle='#0c0a08';ctx.beginPath();ctx.arc(x,y-3,3,0,7);ctx.fill();
      ctx.fillStyle='rgba(200,220,255,.8)';ctx.fillRect(x-1,y+7,2,3);break;}
    case 'wings':{
      ctx.fillStyle='rgba(240,248,255,.9)';
      ctx.beginPath();ctx.moveTo(x-2,y);ctx.lineTo(x-12,y-8);ctx.lineTo(x-5,y+4);ctx.closePath();ctx.fill();
      ctx.beginPath();ctx.moveTo(x+2,y);ctx.lineTo(x+12,y-8);ctx.lineTo(x+5,y+4);ctx.closePath();ctx.fill();
      ctx.fillStyle='#ffe88a';ctx.beginPath();ctx.arc(x,y+1,2.5,0,7);ctx.fill();break;}
    case 'potion':{
      const col={red:'#e83a3a',orange:'#ff9a3a',blue:'#3a8ae8',gold:'#ffd83a',amber:'#ffb84a'}[it.sub]||'#fff';
      ctx.fillStyle=col;ctx.fillRect(x-4,y-2,8,10);
      ctx.fillStyle='#cfe8ff';ctx.fillRect(x-2,y-7,4,5);
      ctx.fillStyle='#8a5a2a';ctx.fillRect(x-3,y-9,6,2);
      ctx.fillStyle='rgba(255,255,255,.35)';ctx.fillRect(x-3,y-1,2,7);break;}
    case 'tpad':{
      const gl=0.5+0.5*Math.sin(Date.now()/220+it.v);
      const envKey=ENV_SPRITES[themeAt(G.level).name];
      const drew=envKey&&drawSprite(envKey,42+(Math.floor(Date.now()/260+(it.v||0))%2),x-16,y-16,{pivot:{x:0,y:0},alpha:0.8+0.2*gl});
      ctx.strokeStyle=`rgba(154,184,255,${0.5+0.4*gl})`;ctx.lineWidth=2;
      if(!drew){ // procedural rings when the sheet is missing
        ctx.beginPath();ctx.arc(x,y,11,0,7);ctx.stroke();
        ctx.fillStyle='rgba(154,184,255,.6)';ctx.fillRect(x-1,y-15,2,4);ctx.fillRect(x-1,y+11,2,4);
      }
      ctx.beginPath();ctx.arc(x,y,4+3*gl,0,7);ctx.stroke(); // inner pulse glows over the pad art
      break;}
    case 'weapon':{ // glowing blade
      const gl=0.5+0.3*Math.sin(Date.now()/250+it.v);
      ctx.strokeStyle=`rgba(200,210,235,${0.8+0.2*gl})`;ctx.lineWidth=2.5;
      ctx.beginPath();ctx.moveTo(x-5,y+7);ctx.lineTo(x+5,y-7);ctx.stroke();
      ctx.strokeStyle='#8a6a3a';ctx.lineWidth=3;
      ctx.beginPath();ctx.moveTo(x-7,y+3);ctx.lineTo(x-2,y+8);ctx.stroke();
      ctx.fillStyle=`rgba(255,230,140,${0.3+0.2*gl})`;
      ctx.beginPath();ctx.arc(x+5,y-7,3,0,7);ctx.fill();
      break;}
    case 'grail':{
      const pulse=1+Math.sin(Date.now()/200)*0.15;
      ctx.fillStyle='rgba(255,220,90,.18)';
      ctx.beginPath();ctx.arc(x,y,16*pulse,0,7);ctx.fill();
      ctx.fillStyle='#ffd83a';
      ctx.fillRect(x-7,y-9,14,6); ctx.fillRect(x-2,y-3,4,6); ctx.fillRect(x-6,y+4,12,3);
      ctx.fillStyle='#fff6c8';ctx.fillRect(x-5,y-8,3,3);break;}
  }
}
// --- Phase 6: attack telegraphs (all derived from synced enemy state; host AND guest render them) ---
// Shape language: charge = dashed danger axis + chevrons (dash in flight) / amber arrow (dash imminent),
// burrower = dashed target-zone ring that pulses harder as surfacing nears,
// imp = dashed blast-radius ring while a hero is inside the warn band.
// Procedural, ground-level, drawn under sprites — never hides collision-critical info.
const TG_CHARGE_RANGE=560, TG_WARN_DIST=130, TG_BLAST_R=52; // chargeBoss trigger distance; imp warn band + blast radius (damage lands within 50+hero r)
function tgCharges(e){ // only bosses that actually call chargeBoss get the imminent-dash arrow (bone / ascend / sabbra phase 4)
  return e.bossKind==='bone'||e.ascend===true||(e.bossKind==='sabbra'&&e.phase===4);
}
function tgNearest(e){let tgt=null,td=1e9;for(const q of (G.players||[])){if(q.dead)continue;const qd=Math.hypot(q.x-e.x,q.y-e.y);if(qd<td){td=qd;tgt=q;}}return tgt?{p:tgt,d:td}:null;}
function drawTelegraphs(e){
  const x=px(e.x),y=py(e.y),now=Date.now();
  // 1) charge dash in flight: danger axis along the dash vector + chevrons, fades with dashT
  if(e.dashT>0&&(e.dashX||e.dashY)){
    const a=Math.atan2(e.dashY,e.dashX),len=260,t=Math.min(1,e.dashT/0.7);
    ctx.save();ctx.translate(x,y);ctx.rotate(a);
    ctx.strokeStyle='rgba(255,80,50,'+(0.14+0.30*t)+')';ctx.lineWidth=3;
    ctx.beginPath();ctx.moveTo(e.r+4,0);ctx.lineTo(len,0);ctx.stroke();
    ctx.lineWidth=1.5;
    for(let i=1;i<=4;i++){const cx=e.r+4+(len-e.r-4)*i/5;
      ctx.beginPath();ctx.moveTo(cx-7,-6);ctx.lineTo(cx,0);ctx.lineTo(cx-7,6);ctx.stroke();}
    ctx.restore();
  }else if(e.boss&&e.chargeT>0&&e.chargeT<0.5&&tgCharges(e)){ // 2) dash imminent: amber arrow toward the nearest live hero
    const n=tgNearest(e);
    if(n&&n.d<TG_CHARGE_RANGE){
      const a=Math.atan2(n.p.y-e.y,n.p.x-e.x),t=1-e.chargeT/0.5; // 0->1 as the dash becomes imminent
      ctx.save();ctx.translate(x,y);ctx.rotate(a);
      ctx.strokeStyle='rgba(255,170,60,'+(0.25+0.55*t)+')';ctx.lineWidth=2;
      const r0=e.r+8,len=30+70*t;
      ctx.beginPath();ctx.moveTo(r0,0);ctx.lineTo(r0+len,0);ctx.stroke();
      ctx.beginPath();ctx.moveTo(r0+len-8,-6);ctx.lineTo(r0+len,0);ctx.lineTo(r0+len-8,6);ctx.stroke();
      ctx.restore();
    }
  }
  // 3) burrower underground: dashed target-zone ring at the mound; pulses harder as surfacing nears
  if(e.burrow&&!e.grounded){
    const n=tgNearest(e),urg=!n?0:n.d<90?1:n.d<160?0.5:0.15;
    const pulse=0.5+0.5*Math.sin(now/(urg>0.9?90:160));
    ctx.strokeStyle='rgba(255,140,50,'+((0.18+0.40*urg)*(0.6+0.4*pulse))+')';
    ctx.lineWidth=2;ctx.setLineDash([5,4]);
    ctx.beginPath();ctx.arc(x,y,24+3*pulse,0,7);ctx.stroke();
    ctx.setLineDash([]);
  }
  // 4) imp: dashed blast-radius ring while any hero is inside the warn band (detonates on death/contact)
  if(e.expl){
    let nd=1e9;for(const q of (G.players||[]))if(!q.dead)nd=Math.min(nd,Math.hypot(q.x-e.x,q.y-e.y));
    if(nd<TG_WARN_DIST){
      const t=1-Math.max(0,nd-TG_BLAST_R)/(TG_WARN_DIST-TG_BLAST_R); // ramps as the hero closes on the blast radius
      ctx.strokeStyle='rgba(255,90,50,'+(0.12+0.30*t)+')';ctx.lineWidth=1.5;ctx.setLineDash([3,4]);
      ctx.beginPath();ctx.arc(x,y,TG_BLAST_R,0,7);ctx.stroke();
      ctx.setLineDash([]);
    }
  }
}
// Phase 6: boss fire flashes — host-local accent (doorFx precedent; never synced —
// guests still see the projectile spray plus the boss windup/cast sprite frames).
const TFX_COL={fire:'#ff8040',dark:'#a060ff',zap:'#80c0ff',bone:'#e8e0c8',orb:'#ff70d0',poison:'#8ad040',magic:'#c090ff'};
function tfxPush(f){(G.tfx=G.tfx||[]).push(f);}
// Phase 6: combat impact FX — host-local cosmetics only (G.parts/G.tfx follow the
// doorFx precedent: never synced, never in snapshots). These never change damage,
// timing, or hit detection; boom radius (~158px) matches the imp chain blast (140).
function fxSparks(x,y,n,speed,col,life,size){
  for(let i=0;i<n;i++){const a=rand()*6.283,s=speed*(0.4+rand()*0.6);
    G.parts.push({x,y,vx:Math.cos(a)*s,vy:Math.sin(a)*s,life:life*(0.6+rand()*0.4),col,size:size||3});}
}
function fxBoom(x,y,col){tfxPush({kind:'boom',x,y,col:col||'#ff8040',t:Date.now()});}
function drawTfx(){
  if(!G.tfx||!G.tfx.length)return;
  const now=Date.now();
  G.tfx=G.tfx.filter(f=>now-f.t<(f.kind==='cone'?260:f.kind==='boom'?300:340));
  for(const f of G.tfx){
    const life=f.kind==='cone'?260:f.kind==='boom'?300:340,age=(now-f.t)/life,fx=px(f.x),fy=py(f.y);
    ctx.save();
    if(f.kind==='ring'){
      ctx.strokeStyle=f.col;ctx.globalAlpha=(1-age)*0.55;ctx.lineWidth=3-age*2;
      ctx.beginPath();ctx.arc(fx,fy,12+age*84,0,7);ctx.stroke();
    }else if(f.kind==='boom'){
      ctx.strokeStyle=f.col;ctx.globalAlpha=(1-age)*0.7;ctx.lineWidth=4-age*3;
      ctx.beginPath();ctx.arc(fx,fy,8+age*150,0,7);ctx.stroke();
      ctx.globalAlpha=(1-age)*0.25;ctx.lineWidth=2;
      ctx.beginPath();ctx.arc(fx,fy,4+age*90,0,7);ctx.stroke();
    }else{
      ctx.translate(fx,fy);ctx.rotate(f.ang);
      ctx.fillStyle=f.col;ctx.globalAlpha=(1-age)*0.30;
      ctx.beginPath();ctx.moveTo(0,0);ctx.arc(0,0,f.len*0.4+age*f.len*0.6,-f.spread,f.spread);ctx.closePath();ctx.fill();
    }
    ctx.restore();
  }
}
function drawEnemy(e){
  const x=px(e.x), y=py(e.y);
  if(x<-40||y<HW-40||x>VW+40||y>VH+40)return;
  drawEnemyShadow(e); // Phase 7: grounded/flying soft oval shadow, under ground telegraphs
  drawTelegraphs(e); // ground markers under everything this enemy draws
  const flash=e.hit>0;
  if(e.boss){
    ctx.fillStyle=(e.col||'#ff7040')+'33';ctx.beginPath();ctx.arc(x,y,e.r+10+Math.sin(Date.now()/140)*3,0,7);ctx.fill();
    ctx.strokeStyle=e.col||'#ff7040';ctx.lineWidth=2;ctx.beginPath();ctx.arc(x,y,e.r+6,0,7);ctx.stroke();
  }
  // Dedicated milestone boss sprite: state-mapped 4x4 sheet drawn at native scale,
  // outside the generic boss-size wrapper. Falls back to the generic path when absent.
  let bossDrawn=false;
  if(e.boss&&BOSS_SPRITES[e.bossKind])bossDrawn=drawSprite(BOSS_SPRITES[e.bossKind],bossSpriteFrame(e),x,y,{scale:1});
  if(e.scale&&!bossDrawn){ctx.save();ctx.translate(x,y);ctx.scale(e.scale,e.scale);ctx.translate(-x,-y);
    ctx.fillStyle='rgba(255,80,40,.18)';ctx.beginPath();ctx.arc(x,y,e.r+8,0,7);ctx.fill();}
  const enemyCols={skeleton:0,knight:1,spider:2,imp:3};
  const rangedCols={ghost:0,mage:1,gargoyle:2,dragon:3};
  const enemyRow=enemySpriteFrame(e);
  const enemySprite=bossDrawn?true:(enemyCols[e.type]!==undefined
    ?drawSprite('enemy.foundational',enemyRow*4+enemyCols[e.type],x,y,{scale:.27,alpha:1})
    :rangedCols[e.type]!==undefined&&drawSprite('enemy.ranged',enemyRow*4+rangedCols[e.type],x,y,{scale:.27,alpha:e.type==='ghost'?.78:1}));
  if(enemySprite){ /* sprite sheet carries the shared idle/move/attack/hurt state */
  }else if(e.type==='ghost'){
    ctx.globalAlpha=.72;
    ctx.fillStyle=flash?'#fff':'#6aa8e8';
    ctx.beginPath();ctx.arc(x,y-2,10,Math.PI,0);
    const w=Math.sin(Date.now()/150+e.x);
    ctx.lineTo(x+10,y+7+w*2);
    for(let i=0;i<4;i++)ctx.lineTo(x+10-(i*5+2.5),y+ (i%2?7:3)+w);
    ctx.lineTo(x-10,y-2);ctx.fill();
    ctx.fillStyle='#102030';ctx.fillRect(x-5,y-5,3,4);ctx.fillRect(x+2,y-5,3,4);
    ctx.globalAlpha=1;
  }else if(e.type==='dragon'){
    ctx.fillStyle=flash?'#fff':'#2e8a4a';
    ctx.beginPath();ctx.ellipse(x,y,14,9,0,0,7);ctx.fill();
    ctx.fillStyle='#1c5a32';
    ctx.beginPath();ctx.moveTo(x-4,y-6);ctx.lineTo(x+2,y-16);ctx.lineTo(x+8,y-5);ctx.fill();
    const hx=x+Math.cos(e.ang)*14, hy=y+Math.sin(e.ang)*14;
    ctx.fillStyle=flash?'#fff':'#d86830';
    ctx.beginPath();ctx.arc(hx,hy,6,0,7);ctx.fill();
    ctx.fillStyle='#ffdf60';ctx.fillRect(hx-1,hy-3,2,2);
  }else if(e.type==='mage'){
    ctx.fillStyle=flash?'#fff':'#6a4a9a';
    ctx.beginPath();ctx.moveTo(x,y-6);ctx.lineTo(x+9,y+12);ctx.lineTo(x-9,y+12);ctx.closePath();ctx.fill();
    ctx.fillStyle=flash?'#fff':'#8a6aba';
    ctx.beginPath();ctx.moveTo(x-6,y-6);ctx.lineTo(x+6,y-6);ctx.lineTo(x,y-17);ctx.closePath();ctx.fill();
    ctx.fillStyle='#e8d8ff';ctx.fillRect(x-3,y-7,6,2);
  }else if(e.type==='spider'){
    ctx.strokeStyle=flash?'#fff':'#20161a';ctx.lineWidth=1.5;
    for(let i=0;i<4;i++){const lx=(i-1.5)*4;
      ctx.beginPath();ctx.moveTo(x+lx*.5,y);ctx.lineTo(x+lx-2,y+7);ctx.stroke();
      ctx.beginPath();ctx.moveTo(x+lx*.5,y);ctx.lineTo(x-lx+2,y+7);ctx.stroke();}
    ctx.fillStyle=flash?'#fff':'#4a2a3a';ctx.beginPath();ctx.arc(x,y,5,0,7);ctx.fill();
    ctx.fillStyle='#ff4040';ctx.fillRect(x-2,y-2,1.5,1.5);ctx.fillRect(x+1,y-2,1.5,1.5);
  }else if(e.type==='imp'){
    ctx.fillStyle=flash?'#fff':'#c03a2a';
    ctx.beginPath();ctx.arc(x,y+2,7,0,7);ctx.fill();
    ctx.fillStyle=flash?'#fff':'#e05a3a';
    ctx.beginPath();ctx.moveTo(x-5,y-3);ctx.lineTo(x-8,y-9);ctx.lineTo(x-2,y-5);ctx.closePath();ctx.fill();
    ctx.beginPath();ctx.moveTo(x+5,y-3);ctx.lineTo(x+8,y-9);ctx.lineTo(x+2,y-5);ctx.closePath();ctx.fill();
    ctx.fillStyle='#ffe870';ctx.fillRect(x-3,y,2,2);ctx.fillRect(x+1,y,2,2);
    const bl=1+Math.sin(Date.now()/120+e.x)*0.5;
    ctx.fillStyle=`rgba(255,140,60,${0.25*bl})`;ctx.beginPath();ctx.arc(x,y+2,10+bl*2,0,7);ctx.fill();
  }else if(e.type==='gargoyle'){
    ctx.fillStyle='#8a8a96';ctx.beginPath();ctx.arc(x,y,10,0,7);ctx.fill();
    ctx.fillStyle='#66666f';
    ctx.beginPath();ctx.moveTo(x-6,y-3);ctx.lineTo(x-17,y-13);ctx.lineTo(x-4,y-9);ctx.closePath();ctx.fill();
    ctx.beginPath();ctx.moveTo(x+6,y-3);ctx.lineTo(x+17,y-13);ctx.lineTo(x+4,y-9);ctx.closePath();ctx.fill();
    ctx.fillStyle='#ff7a4a';ctx.fillRect(x-4,y-3,3,3);ctx.fillRect(x+2,y-3,3,3);
  }else if(e.type==='sabbra'){
    const fl=1+Math.sin(Date.now()/90+e.x)*0.3;
    ctx.fillStyle=`rgba(184,122,255,${0.22*fl})`;ctx.beginPath();ctx.arc(x,y,26+fl*5,0,7);ctx.fill();
    ctx.fillStyle=flash?'#fff':'#5a2a6a';ctx.beginPath();ctx.arc(x,y,18,0,7);ctx.fill();
    ctx.fillStyle='#3a1a4a';
    ctx.beginPath();ctx.moveTo(x-11,y-12);ctx.lineTo(x-20,y-27);ctx.lineTo(x-5,y-16);ctx.closePath();ctx.fill();
    ctx.beginPath();ctx.moveTo(x+11,y-12);ctx.lineTo(x+20,y-27);ctx.lineTo(x+5,y-16);ctx.closePath();ctx.fill();
    ctx.fillStyle='#ffd83a';ctx.fillRect(x-7,y-4,4,4);ctx.fillRect(x+3,y-4,4,4);
    ctx.fillStyle='#ff5a3a';ctx.fillRect(x-5,y+6,10,3);
  }else if(e.type==='knight'){
    ctx.fillStyle=flash?'#fff':'#5a5a6e';
    ctx.beginPath();ctx.ellipse(x,y+2,10,11,0,0,7);ctx.fill();
    ctx.fillStyle=flash?'#fff':'#8a8aa0';
    ctx.beginPath();ctx.arc(x,y-9,6,0,7);ctx.fill();
    ctx.fillStyle='#20202c';ctx.fillRect(x-4,y-10.5,8,3);
  }else if(e.pilfer){ // thief: slim hooded cloak, dagger, loot sparkle while laden
    const laden=e.steal>0;
    if(e.flee>0)ctx.globalAlpha=.7; // scramble looks translucent
    ctx.fillStyle=flash?'#fff':'#2c2438';
    ctx.beginPath();ctx.moveTo(x,y-12);ctx.lineTo(x+7,y+12);ctx.lineTo(x-7,y+12);ctx.closePath();ctx.fill();
    ctx.fillStyle=flash?'#fff':'#463a58';
    ctx.beginPath();ctx.arc(x,y-11,5.5,0,7);ctx.fill();
    ctx.fillStyle='#0c0810';ctx.fillRect(x-3.5,y-12.5,7,2.5); // hood shadow
    ctx.strokeStyle='#d8d0c0';ctx.lineWidth=1.5;ctx.beginPath();ctx.moveTo(x+5,y+1);ctx.lineTo(x+13,y-4);ctx.stroke();
    ctx.lineWidth=1;
    if(laden){const tw=1+Math.sin(Date.now()/110+e.x);ctx.fillStyle=`rgba(255,216,58,${0.5+0.3*tw})`;ctx.fillRect(x+(tw>1?4:-6),y+2,2,2);}
    if(e.flee>0)ctx.globalAlpha=1;
  }else if(e.heal){ // healer: robe + staff with green pulse
    const gl=1+Math.sin(Date.now()/160+e.x)*0.4;
    ctx.fillStyle=`rgba(110,255,150,${0.13*gl})`;ctx.beginPath();ctx.arc(x+8,y-8,7+gl*2,0,7);ctx.fill();
    ctx.fillStyle=flash?'#fff':'#2e6a44';
    ctx.beginPath();ctx.moveTo(x,y-10);ctx.lineTo(x+8,y+12);ctx.lineTo(x-8,y+12);ctx.closePath();ctx.fill();
    ctx.fillStyle=flash?'#fff':'#dcead0';ctx.beginPath();ctx.arc(x,y-10,5,0,7);ctx.fill();
    ctx.strokeStyle='#c8b090';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(x+8,y+12);ctx.lineTo(x+8,y-10);ctx.stroke();ctx.lineWidth=1;
    ctx.fillStyle='#7dff9a';ctx.fillRect(x+6,y-14,4,2);ctx.fillRect(x+7.5,y-15.5,1,5);
  }else if(e.beam){ // sniper: angular long-staff + charging aim telegraph
    ctx.fillStyle=flash?'#fff':'#4c5462';
    ctx.beginPath();ctx.moveTo(x,y-11);ctx.lineTo(x+7,y+12);ctx.lineTo(x-7,y+12);ctx.closePath();ctx.fill();
    ctx.fillStyle=flash?'#fff':'#77808f';ctx.beginPath();ctx.arc(x,y-10,5,0,7);ctx.fill();
    ctx.fillStyle='#ff5a4a';ctx.fillRect(x-2,y-11.5,4,1.5); // scope eye
    const ang=e.charge>0?(e.aimA!==undefined?e.aimA:Math.atan2(G.player.y-e.y,G.player.x-e.x)):e.face;
    ctx.save();ctx.translate(x,y-1);ctx.rotate(ang);
    ctx.strokeStyle='#b8c0d0';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(2,0);ctx.lineTo(20,-6);ctx.stroke();ctx.lineWidth=1;
    if(e.charge>0){const t=Math.min(1,e.charge/0.9);const L=50+180*t;ctx.strokeStyle=`rgba(255,70,50,${0.18+0.5*t})`;ctx.beginPath();ctx.moveTo(2,0);ctx.lineTo(L,0);ctx.stroke();
      ctx.lineWidth=1.5; // Phase 6: chevrons + end diamond — shape language on top of the color ramp
      for(let i=1;i<=3;i++){const cx=2+(L-2)*i/4;if(cx<L-8){ctx.beginPath();ctx.moveTo(cx-6,-5);ctx.lineTo(cx,0);ctx.lineTo(cx-6,5);ctx.stroke();}}
      ctx.beginPath();ctx.moveTo(L+6,0);ctx.lineTo(L,-5);ctx.lineTo(L-6,0);ctx.lineTo(L,5);ctx.closePath();ctx.stroke();}
    ctx.restore();
  }else if(e.burrow){ // burrower: mandibles above ground; dirt-mound + dust trail below
    if(e.grounded){
      ctx.fillStyle=flash?'#fff':'#7a4a24';
      ctx.beginPath();ctx.ellipse(x,y+2,10,8,0,0,7);ctx.fill();
      ctx.strokeStyle=flash?'#fff':'#4a2c12';ctx.lineWidth=2;
      ctx.beginPath();ctx.arc(x-5,y+7,5,3.6,5.6);ctx.stroke();ctx.beginPath();ctx.arc(x+5,y+7,5,3.7,5.8);ctx.stroke();
      ctx.fillStyle='#ffe8c0';ctx.beginPath();ctx.moveTo(x-5,y+8);ctx.lineTo(x-8,y+13);ctx.lineTo(x-2,y+10);ctx.closePath();ctx.fill();
      ctx.beginPath();ctx.moveTo(x+5,y+8);ctx.lineTo(x+8,y+13);ctx.lineTo(x+2,y+10);ctx.closePath();ctx.fill();
      ctx.fillStyle='#140c06';ctx.fillRect(x-3,y-2,2,2);ctx.fillRect(x+1,y-2,2,2);
      ctx.lineWidth=1;
    }else{
      const t=Date.now()/130;
      ctx.globalAlpha=.5;ctx.fillStyle='#5a3a1a';ctx.beginPath();ctx.ellipse(x,y+3,9+Math.sin(t)*1.5,5,0,0,7);ctx.fill();ctx.globalAlpha=1;
      for(let i=0;i<3;i++){ctx.fillStyle='rgba(180,140,90,0.30)';ctx.beginPath();ctx.arc(x-8-i*7,y+3+Math.sin(t+i*2)*2,2.5-i*0.6,0,7);ctx.fill();}
    }
  }else{ // skeleton
    ctx.strokeStyle=flash?'#fff':'#dcd4c0';ctx.lineWidth=2;
    ctx.beginPath();ctx.arc(x,y-8,5,0,7);ctx.stroke();
    ctx.beginPath();ctx.moveTo(x,y-3);ctx.lineTo(x,y+6);
    ctx.moveTo(x-6,y+1);ctx.lineTo(x+6,y+1);
    ctx.moveTo(x-4,y+14);ctx.lineTo(x,y+6);ctx.lineTo(x+4,y+14);ctx.stroke();
    ctx.strokeStyle='#9a907a';ctx.beginPath();ctx.moveTo(x+6,y+1);ctx.lineTo(x+12,y-5);ctx.stroke();
    ctx.strokeStyle='#fff';
  }
  if(e.scale&&!bossDrawn)ctx.restore();
  if(e.shield){
    if(e.guard>0){
      ctx.strokeStyle=['#6a6a80','#9a9ab0','#c8c8d8'][e.guard-1];
      ctx.lineWidth=3.5;
      ctx.beginPath();ctx.arc(x,y,17,e.face-1.1,e.face+1.1);ctx.stroke();
      ctx.lineWidth=1;
    }else if(e.stunT>0){
      ctx.fillStyle='#ffe870';
      const t=Date.now()/150;
      for(let i=0;i<3;i++){const a=t+i*2.09;ctx.beginPath();ctx.arc(x+Math.cos(a)*12,y-16+Math.sin(a)*4,2,0,7);ctx.fill();}
    }
  }
}
const HERO_SPRITES=['hero.warrior','hero.valkyrie','hero.elf','hero.wizard','hero.paladin'];
const HERO_WALK_FRAME_MS=132,HERO_IDLE_FRAME_MS=384,ENEMY_IDLE_FRAME_MS=216;
function enemySpriteFrame(e,now=Date.now()){
  return e.hit>0?3:(e.atkT>0?2:(Math.floor(now/ENEMY_IDLE_FRAME_MS)%2?1:0));
}
// --- milestone boss sprite mapping (visual overhaul: bosses) ---
// Dedicated 4x4 boss sheets (cell size comes from the manifest, e.g. bone=192px): 0-3 idle, 4-7 walk, 8-9 windup,
// 10-11 attack, 12-13 charge, 14 hurt, 15 cast. bossKind -> manifest sprite key.
const BOSS_SPRITES={bone:'boss.bone-colossus',cinder:'boss.cinder-wyrm',mirror:'boss.mirror-witch',storm:'boss.storm-titan',sabbra:'boss.sabbra-ascendant'};
function bossSpriteFrame(e,now=Date.now()){
  if(e.hit>0)return 14; // hurt recoil
  if(e.dashT>0)return 12+(Math.floor(now/90)%2); // charge/dash
  const sk=Math.max(e.skillT!==undefined?e.skillT:-1,e.sc!==undefined?e.sc:-1);
  if(e._artSkPrev!==undefined&&sk>e._artSkPrev+.5)e._artCastUntil=now+380; // skill just fired
  e._artSkPrev=sk;
  if(now<(e._artCastUntil||0))return 15; // cast (moment of firing)
  if(sk>0&&sk<.5)return 8+(Math.floor(now/120)%2); // windup telegraph
  const moved=e._artX!==undefined&&Math.hypot(e.x-e._artX,e.y-e._artY)>.3;
  e._artX=e.x;e._artY=e.y;
  if(moved)return 4+(Math.floor(now/130)%4); // walk
  return Math.floor(now/340)%4; // idle
}
function drawBody(p){ // fallen hero: a humble marker, stand on it 2s to revive
  const x=px(p.x), y=py(p.y);
  const spriteKey=HERO_SPRITES[p.cls];
  if(spriteKey){
    const ax=Math.abs(p.dirx||0),ay=Math.abs(p.diry||0);
    const row=ay>=ax?(p.diry<0?3:0):(p.dirx<0?1:2);
    if(drawSprite(spriteKey,row*8+7,x,y+5,{rotation:Math.PI/2,scale:.9,alpha:.72})){
      ctx.fillStyle='#c8c8d8';ctx.font='bold 10px monospace';ctx.textAlign='center';
      ctx.fillText('P'+(p===G.player?'1':'2'),x,y-14);ctx.textAlign='left';return;
    }
  }
  ctx.fillStyle='#3a3a46';ctx.fillRect(x-7,y-4,14,12);
  ctx.fillStyle='#9a9ab0';ctx.fillRect(x-6,y-10,12,8);
  ctx.fillStyle=CLASSES[p.cls].col;ctx.fillRect(x-2,y-8,4,4);
  ctx.fillStyle='#c8c8d8';ctx.font='bold 10px monospace';ctx.textAlign='center';
  ctx.fillText('P'+(p===G.player?'1':'2'),x,y-14);ctx.textAlign='left';
}
function heroSpriteFrame(p,now=Date.now()){
  const ax=Math.abs(p.dirx||0),ay=Math.abs(p.diry||0);
  const row=ay>=ax?(p.diry<0?3:0):(p.dirx<0?1:2);
  const moved=p._artX!==undefined&&Math.hypot(p.x-p._artX,p.y-p._artY)>.2;
  p._artX=p.x;p._artY=p.y;
  if(p.hurtFx>0)return row*8+(Math.floor(now/70)%2);
  if(p.atkFx>0)return row*8+6+Math.min(1,Math.floor(Math.max(0,.13-p.atkFx)/.065));
  if(moved)return row*8+2+(Math.floor(now/HERO_WALK_FRAME_MS)%4);
  return row*8+(Math.floor(now/HERO_IDLE_FRAME_MS)%2);
}
const ARC_RGB=['232,135,58','232,106,154','87,208,122','122,138,232','255,216,122']; // per-class colors as rgb triplets (mirrors CLASSES[].col)
function drawPlayer(pk){
  const p=pk||G.player, c=CLASSES[p.cls];
  if(p.dead)return;
  const x=px(p.x), y=py(p.y);
  if(p.flyT<=0){
    ctx.save();ctx.fillStyle='rgba(0,0,0,.35)';
    ctx.beginPath();ctx.ellipse(x,y+2,10,3,0,0,Math.PI*2);ctx.fill();ctx.restore();
  }
  if(p.invuln>0&&Math.floor(Date.now()/90)%2)return;
  if(p.cloakT>0)ctx.globalAlpha=0.42+0.12*Math.sin(Date.now()/110);
  if(p.flyT>0){
    const f=Math.sin(Date.now()/90)*4;
    ctx.fillStyle='rgba(240,248,255,.85)';
    ctx.beginPath();ctx.moveTo(x-4,y-2);ctx.lineTo(x-17,y-11-f);ctx.lineTo(x-8,y+4);ctx.closePath();ctx.fill();
    ctx.beginPath();ctx.moveTo(x+4,y-2);ctx.lineTo(x+17,y-11-f);ctx.lineTo(x+8,y+4);ctx.closePath();ctx.fill();
    ctx.fillStyle='rgba(160,200,255,.25)';ctx.beginPath();ctx.ellipse(x,y+12,10,3,0,0,7);ctx.fill();
  }
  const hurtNudge=p.hurtFx>0?(Math.floor(Date.now()/35)%2?2:-2):0;
  const spriteKey=HERO_SPRITES[p.cls];
  const spriteDrawn=!!spriteKey&&drawSprite(spriteKey,heroSpriteFrame(p),x+hurtNudge,y,{alpha:p.hurtFx>0?.7:ctx.globalAlpha});
  // weapon (class-specific)
  if(!spriteDrawn&&p.cls===3){ // wizard staff with glowing gem
    ctx.strokeStyle='#8a6a3a';ctx.lineWidth=3;
    ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+Math.cos(p.ang)*24,y+Math.sin(p.ang)*24);ctx.stroke();
    const gx=x+Math.cos(p.ang)*26, gy=y+Math.sin(p.ang)*26;
    const lit=p.mana>0&&p.mana>=c.manaCost;
    ctx.fillStyle=lit?(p.mana>=c.manaCost?'#9ac8ff':'#4a5a8a'):'#3a3f4a';
    ctx.beginPath();ctx.arc(gx,gy,4,0,7);ctx.fill();
  }else if(!spriteDrawn){
    ctx.strokeStyle='#c8c8d8';ctx.lineWidth=p.cls===0?4:3;
    const wlen=(p.cls===0?30:p.cls===1?18:24)+Math.max(0,p.atkFx)*90;
    ctx.beginPath();ctx.moveTo(x,y);
    ctx.lineTo(x+Math.cos(p.ang)*wlen,y+Math.sin(p.ang)*wlen);ctx.stroke();
  }
  if(p.atkFx>0){
    // Phase 6: class-specific attack arcs. The dim wedge always spans the true
    // hit width (the same c.arc*mods.arc*(1+0.25*(wTier-1)) playerAttack uses),
    // so the visual never lies about reach or width; a white leading edge sweeps
    // a0->a1 as atkFx decays for per-class weight. Cosmetic only — hit detection
    // is untouched. The wizard (no melee) gets a cast flash at the staff tip.
    const at=Math.max(0,Math.min(1,p.atkFx/0.13));
    if(c.melee){
      const A=c.arc*p.mods.arc*(1+0.25*(p.wTier-1)); // true hit width (rad)
      const R=c.range; // true base reach (enemies are hit out to R+e.r)
      const a0=p.ang-A/2, a1=p.ang+A/2;
      const rgb=ARC_RGB[p.cls]||'255,255,255';
      const sweep=a0+A*(1-at);
      ctx.save();ctx.translate(x,y);ctx.lineCap='round';
      ctx.strokeStyle='rgba('+rgb+','+(0.18+0.30*at)+')';
      ctx.lineWidth=p.cls===4?5:p.cls===0?4:2.5;
      ctx.beginPath();ctx.arc(0,0,R,a0,a1);ctx.stroke(); // full true hit zone
      ctx.strokeStyle='rgba(255,255,255,'+(0.30+0.55*at)+')';
      ctx.lineWidth=2;
      ctx.beginPath();ctx.arc(0,0,R,Math.max(a0,sweep-0.4),sweep);ctx.stroke(); // leading edge
      if((p.cls===0||p.cls===4)&&a1-a0>0.3){ // heavy classes: inner echo (weapon weight)
        ctx.strokeStyle='rgba('+rgb+','+(0.12+0.22*at)+')';
        ctx.lineWidth=2;
        ctx.beginPath();ctx.arc(0,0,Math.max(6,R-7),a0+0.15,a1-0.15);ctx.stroke();
      }else if(p.cls===1){ // valkyrie: fast outer flick (berserker speed)
        ctx.strokeStyle='rgba('+rgb+','+(0.10+0.25*at)+')';
        ctx.lineWidth=1.5;
        ctx.beginPath();ctx.arc(0,0,R+6,Math.max(a0,sweep-0.5),sweep);ctx.stroke();
      }else if(p.cls===2){ // elf: sharp bright tip on the leading edge
        ctx.fillStyle='rgba(255,255,255,'+(0.25+0.45*at)+')';
        ctx.beginPath();ctx.arc(Math.cos(sweep)*R,Math.sin(sweep)*R,2.5+2*at,0,7);ctx.fill();
      }
      ctx.restore();
    }else{
      const gx=x+Math.cos(p.ang)*26, gy=y+Math.sin(p.ang)*26;
      ctx.fillStyle='rgba(154,200,255,'+(0.45*at)+')';
      ctx.beginPath();ctx.arc(gx,gy,4+7*at,0,7);ctx.fill();
    }
  }
  ctx.strokeStyle='#fff';
  // berserker aura
  if(p.frenzyT>0){
    ctx.strokeStyle='rgba(232,106,154,.6)';ctx.lineWidth=2;
    ctx.beginPath();ctx.arc(x,y,14+Math.sin(Date.now()/80)*2,0,7);ctx.stroke();
  }
  // body
  if(!spriteDrawn){
    ctx.fillStyle=c.col;
    ctx.beginPath();ctx.arc(x,y,10,0,7);ctx.fill();
    ctx.fillStyle='rgba(0,0,0,.35)';ctx.beginPath();ctx.arc(x,y+4,9,0,Math.PI);ctx.fill();
    ctx.fillStyle='#ffd8a8';ctx.beginPath();ctx.arc(x,y-6,5,0,7);ctx.fill();
    ctx.fillStyle='#5a3a20';ctx.beginPath();ctx.arc(x,y-8,5,Math.PI,0);ctx.fill();
  }
  ctx.globalAlpha=1;
  // unlock ladder v1: CROWNED — the Ascended's mark, a small gold crown over the host's own player (cosmetic only)
  if(UNLOCKS.crowned&&p===G.player){
    ctx.fillStyle='#ffd85a';
    ctx.beginPath();
    ctx.moveTo(x-6,y-16);ctx.lineTo(x-5,y-22);ctx.lineTo(x-2,y-18);ctx.lineTo(x,y-24);ctx.lineTo(x+2,y-18);ctx.lineTo(x+5,y-22);ctx.lineTo(x+6,y-16);
    ctx.closePath();ctx.fill();
  }
}
function drawHUD(){
  ctx.__fsOff=bigOn(); // HUD slots are pixel-positioned (coin at 150, key at 258) — scaling fonts would collide them
  ctx.fillStyle='#0c0a08';ctx.fillRect(0,0,VW,HW);
  ctx.fillStyle='#3a2a1a';ctx.fillRect(0,HW-2,VW,2);
  if(NET.role){ // online badge: host shows the room, guest shows last measured in->snapshot round trip
    const host=NET.role==='host';const ms=NET.rtt|0;
    ctx.font='bold 12px monospace';ctx.textAlign='right';
    ctx.fillStyle=host?'#9ac8ff':(ms<100?'#8aff9a':ms<250?'#ffd85a':'#ff8a7a');
    ctx.fillText(host?('HOST '+NET.code):('NET '+(ms?ms+'ms':'\u00b7')),VW-12,24);
    ctx.textAlign='left';
  }
  ctx.textBaseline='middle';ctx.font='bold 16px monospace';
  ctx.fillStyle='#ffd85a';ctx.fillText('LEVEL '+G.level,16,13); // two-line left block (level over biome): the old single line measured 237px in DRAGON'S LAIR and ran under the coin (150), gold (164) and key (258) slots
  ctx.font='bold 12px monospace';ctx.fillStyle='#b09868';ctx.fillText(themeAt(G.level).name,16,35); // biome stays visible; 93.9px at 12px bold clears the coin slot
  ctx.font='bold 16px monospace'; // restore — the gold/key slots below inherit this font
  ctx.fillStyle='#ffd83a';ctx.beginPath();ctx.arc(150,24,6,0,7);ctx.fill();
  ctx.fillStyle='#ffe88a';ctx.fillText(String(G.player.gold),164,24);
  ctx.fillStyle='#ffd83a'; // key count
  ctx.strokeStyle='#ffd83a';ctx.lineWidth=2;
  ctx.beginPath();ctx.arc(258,22,4,0,7);ctx.moveTo(261,24);ctx.lineTo(268,30);ctx.stroke();
  ctx.fillStyle='#ffe88a';ctx.fillText(String(G.player.keys),276,24);
  const p=G.player,c=CLASSES[p.cls];
  ctx.fillStyle=c.col;ctx.fillText(c.name,360,24);
  if(p.combo>=2){ctx.fillStyle='#ffae42';ctx.font='bold 14px monospace';ctx.fillText('COMBO x'+p.combo+'  '+Math.ceil(p.comboT)+'s',438,24);ctx.font='bold 16px monospace';}
  // lives as hearts
  ctx.fillStyle='#ff5a5a';ctx.font='18px monospace';
  ctx.fillText('\u2665\u00d7'+Math.max(0,p.lives),560,24); // 560: COMBO text ends at 547.6 (x11) — the old 520 slot sat inside it; 560 still clears the 600 mana/dash slot
  // class indicator: wizard mana / elf dash / valkyrie berserk
  ctx.font='11px monospace';
  if(p.cls===3){
    ctx.fillStyle='#201830';ctx.fillRect(600,17,90,14);
    ctx.fillStyle='#5a8ae8';ctx.fillRect(602,19,86*(p.mana/p.maxMana),10);
    ctx.strokeStyle='#6a5a3a';ctx.strokeRect(600.5,17.5,90,14);
    ctx.fillStyle='#9ab8ff';ctx.fillText('MANA',638,24);
  }else if(p.cls===2){
    const ready=p.dashCd<=0;
    ctx.fillStyle=ready?'#57d07a':'#3a5a44';
    ctx.fillText(ready?'DASH \u2713':'DASH '+p.dashCd.toFixed(1),600,24);
  }else if(p.cls===1&&p.frenzyT>0){
    ctx.fillStyle='#e86a9a';ctx.fillText('BERSERK',600,24);
  }
  // timers
  ctx.font='12px monospace';
  if(p.strT>0){ctx.fillStyle='#ffa040';ctx.fillText('STR '+Math.ceil(p.strT),700,16);}
  if(p.spdT>0){ctx.fillStyle='#7ac8ff';ctx.fillText('SPD '+Math.ceil(p.spdT),700,32);}
  if(p.flyT>0){ctx.fillStyle='#cfe8ff';ctx.fillText('FLY '+Math.ceil(p.flyT),700,48);}
  if(p.cloakT>0){ctx.fillStyle='#9ab8d8';ctx.fillText('INVIS '+Math.ceil(p.cloakT),700,64);}
  if(p.regenT>0){ctx.fillStyle='#7aff9a';ctx.fillText('REGEN',700,80);}
  const boss=G.enemies.find(e=>e.boss);
  if(boss){
    const w=300,bx=VW/2-w/2,by=HW+10;
    ctx.fillStyle='rgba(0,0,0,.55)';ctx.fillRect(bx-3,by-3,w+6,16);
    ctx.fillStyle='#701414';ctx.fillRect(bx,by,w,10);
    ctx.fillStyle=boss.col||'#e8442a';ctx.fillRect(bx,by,w*Math.max(0,boss.hp/boss.hpMax),10);
    ctx.fillStyle='#ffd8c8';ctx.font='11px monospace';ctx.textAlign='center';
    ctx.fillText(boss.name,VW/2,by+24);ctx.textAlign='left';ctx.font='18px monospace';
  }
  if(p.bombs>0){ctx.fillStyle='#c8c8d8';ctx.font='13px monospace';ctx.fillText('B\u00d7'+p.bombs+' [B]',560,40);ctx.font='18px monospace';} // 560: keeps the bomb row aligned under the moved hearts slot
  // health bar center-right
  const bw=180,bx=VW-220;
  ctx.fillStyle='#201010';ctx.fillRect(bx,14,bw,20);
  const pct=clamp(p.hp/p.maxhp,0,1);
  const lowBar=pct>0&&pct<=0.25; // critical HP-bar flash: alpha-only, geometry never moves
  ctx.fillStyle=pct>.5?'#3ac84a':pct>.25?'#e8c83a':'#e83a3a';
  if(lowBar)ctx.globalAlpha=0.72+0.28*Math.abs(Math.sin(Date.now()/240));
  ctx.fillRect(bx+2,16,(bw-4)*pct,16);
  if(lowBar)ctx.globalAlpha=1;
  ctx.strokeStyle='#6a5a3a';ctx.strokeRect(bx+.5,14.5,bw,20);
  // XP bar under health (Task 12)
  {
    const need=xpNeed(p.xpLvl), xpPct=clamp(p.xp/need,0,1);
    ctx.fillStyle='#101826';ctx.fillRect(bx,38,bw,6);
    ctx.fillStyle='#9ac8ff';ctx.fillRect(bx+1,39,(bw-2)*xpPct,4);
    ctx.fillStyle='#7a90b8';ctx.font='10px monospace';
    ctx.fillText('LV '+p.xpLvl,bx-42,44);
    ctx.font='18px monospace';
  }
  if(G.player2){ // P2 compact HUD: shared gold pool lives up top with P1
    const q=G.player2,cq=CLASSES[q.cls];
    ctx.fillStyle='#201010';ctx.fillRect(bx,52,bw,14);
    const pq=q.dead?0:clamp(q.hp/q.maxhp,0,1);
    const lowBar2=!q.dead&&pq>0&&pq<=0.25;
    ctx.fillStyle=q.dead?'#4a4a56':(pq>.5?'#3ac84a':pq>.25?'#e8c83a':'#e83a3a');
    if(lowBar2)ctx.globalAlpha=0.72+0.28*Math.abs(Math.sin(Date.now()/240));
    ctx.fillRect(bx+2,54,(bw-4)*pq,10);
    if(lowBar2)ctx.globalAlpha=1;
    ctx.strokeStyle='#6a5a3a';ctx.strokeRect(bx+.5,52.5,bw,14);
    ctx.fillStyle=cq.col;ctx.font='bold 11px monospace';
    ctx.fillText('P2 '+cq.name+(q.dead?' DOWN':' \u2665'+Math.max(0,q.lives)),bx,50);
    ctx.font='18px monospace';
  }
  if(G.rushMode){ctx.fillStyle='#ff8a5a';ctx.font='bold 12px monospace';ctx.fillText('RUSH WAVE '+G.level,bx,78);ctx.font='18px monospace';}
  else if(G.dailyMode){ctx.fillStyle='#7ae8a8';ctx.font='bold 12px monospace';ctx.fillText('DAILY '+dailySeed(),bx,78);ctx.font='18px monospace';}
}
// Phase 6: low-health feedback. Edge-only vignette (screen center always stays
// transparent so nothing collision-critical is obscured) + a deeper, faster pulse
// once local HP drops to 12%. Gated by the synced G.lowHp flag (snapshot key 'low').
function drawLowHpVignette(){
  if(!G.lowHp||G.state!=='play')return;
  const ratio=clamp(G.player.hp/G.player.maxhp,0,1);
  const crit=ratio<=0.12;
  const pulse=(crit?0.24:0.16)+(crit?0.12:0.10)*Math.sin(Date.now()/(crit?130:200));
  const gr=ctx.createRadialGradient(VW/2,HW+VH/2,VH*0.35,VW/2,HW+VH/2,VH*0.95);
  gr.addColorStop(0,'rgba(0,0,0,0)');
  gr.addColorStop(1,'rgba(170,10,10,'+pulse.toFixed(2)+')');
  ctx.fillStyle=gr;ctx.fillRect(0,HW,VW,VH);
  if(crit){ // thin inner rim so the critical state reads even in bright rooms
    ctx.strokeStyle='rgba(255,40,40,'+(0.30+0.20*Math.sin(Date.now()/130)).toFixed(2)+')';
    ctx.lineWidth=3;ctx.strokeRect(2.5,HW+2.5,VW-5,VH-5);
  }
}
/* ---- pause menu (P1-1) geometry + renderer. PAUSE_GEO is the single source for the drawn
   rows and the menuTap hit test, so touch and pixels can never drift apart (same convention
   as OPTS rows / merchant rows). ---- */
const PAUSE_GEO={y0:280,pitch:56,w:380,h:48};
function pauseRowAt(x,y){ // which pause row does a finger land on? -1 = miss
  const rows=pauseRows();
  for(let i=0;i<rows.length;i++){
    const cy=PAUSE_GEO.y0+i*PAUSE_GEO.pitch;
    if(Math.abs(x-VW/2)<=PAUSE_GEO.w/2&&Math.abs(y-cy)<=PAUSE_GEO.h/2)return i;
  }
  return -1;
}
function drawPauseMenu(){
  const rows=pauseRows(),sel=clamp(G.pauseMenu||0,0,rows.length-1);
  ctx.fillStyle='rgba(0,0,0,.72)';ctx.fillRect(0,HW,VW,VH);
  ctx.textAlign='center';
  ctx.fillStyle='#ffe28a';ctx.font='bold 44px monospace';
  ctx.fillText('PAUSED',VW/2,PAUSE_GEO.y0-64);
  rows.forEach((r,i)=>{
    const cy=PAUSE_GEO.y0+i*PAUSE_GEO.pitch,f=i===sel;
    ctx.fillStyle=f?'rgba(255,220,130,.12)':'rgba(20,14,24,.55)';
    ctx.fillRect(VW/2-PAUSE_GEO.w/2,cy-PAUSE_GEO.h/2,PAUSE_GEO.w,PAUSE_GEO.h);
    ctx.strokeStyle=f?'#ffd85a':'#4a4238';ctx.lineWidth=f?2:1;
    ctx.strokeRect(VW/2-PAUSE_GEO.w/2+1,cy-PAUSE_GEO.h/2+1,PAUSE_GEO.w-2,PAUSE_GEO.h-2);
    ctx.fillStyle=f?'#ffe88a':'#8a7a6a';ctx.font='bold 20px monospace';
    ctx.fillText((f?'\u25b6 ':'  ')+r,VW/2,cy+7);
  });
  ctx.fillStyle='#a89878';ctx.font='14px monospace';
  ctx.fillText('UP/DOWN select   ENTER confirm   P resume'+(onlineRun()?'   — online run: quit only':''),VW/2,PAUSE_GEO.y0+rows.length*PAUSE_GEO.pitch+8);
  ctx.textAlign='left';
}
function drawOverlayMsg(txt,sub,col){
  ctx.textAlign='center';
  ctx.fillStyle='rgba(0,0,0,.6)';ctx.fillRect(0,HW,VW,VH);
  ctx.fillStyle=col;ctx.font='bold 52px monospace';
  ctx.fillText(txt,VW/2,VH/2+HW/2-20);
  if(sub){ctx.fillStyle='#e8d8b0';ctx.font='20px monospace';ctx.fillText(sub,VW/2,VH/2+HW/2+30);}
  ctx.textAlign='left';
}
/* ---- crash surface (P1-6): terminal screen for persistent frame errors. The rAF loop stays
   alive by design (freeze-proof), but silent survival is not a UX — after N consecutive broken
   frames this takes over and tells the player what happened and that a reload is the exit.
   Souls/unlocks/hiscores live in localStorage, so nothing is lost by reloading. ---- */
function drawCrash(){
  const msg=String(G.crashMsg||window.__gErrMsg||'unknown error');
  const mid=cvs.height/2;
  ctx.textAlign='center';
  ctx.fillStyle='#ff5a5a';ctx.font='bold 40px monospace';
  ctx.fillText('TELTNAUG CRASHED',VW/2,mid-56);
  ctx.fillStyle='#e8d8b0';ctx.font='15px monospace';
  ctx.fillText(msg.length>68?msg.slice(0,67)+'\u2026':msg,VW/2,mid-16);
  ctx.fillStyle='#a89878';ctx.font='14px monospace';
  ctx.fillText((window.__gErrStreak||0)+' frame errors in a row — reload the page (F5) to keep playing',VW/2,mid+24); // N-1: the streak, not the cumulative __gErr — "N in a row" must mean N consecutive
  ctx.fillStyle='#7a6a5a';ctx.font='12px monospace';
  ctx.fillText('your souls, unlocks and high scores are safe — they persist across reloads',VW/2,mid+48);
  ctx.textAlign='left';
}
function draw(){
  ctx.__fsOff=false; // per-frame default: fonts scale when big mode is on; screens with fixed-slot layouts opt out locally
  ctx.imageSmoothingEnabled=false;
  ctx.fillStyle='#000';ctx.fillRect(0,0,VW,cvs.height);
  if(window.__gErr){ // a frame threw earlier but the loop survived — surface it, don't hide a real bug
    ctx.fillStyle='rgba(120,10,10,.85)';ctx.fillRect(0,cvs.height-26,VW,26);
    ctx.fillStyle='#ffd0d0';ctx.font='12px monospace';ctx.textAlign='left';
    ctx.fillText('\u26a0 glitch x'+window.__gErr+' (recovered): '+(window.__gErrMsg||'').slice(0,90),8,cvs.height-9);
  }
  if(G.state==='crash'){drawCrash();return;} // P1-6: N consecutive frame errors -> explicit crash screen; the loop stays alive, only a reload exits
  if(ART.state==='loading'&&ART.pending>0){drawArtLoading();return;}
  if(G.state==='title'){drawTitle();drawTouch();return;}
  if(G.state==='netmenu'){drawNetMenu();drawTouch();return;}
  if(G.state==='netjoin'){drawNetJoin();drawTouch();return;}
  if(G.state==='netpick'){drawNetPick();drawTouch();return;}
  if(G.state==='netready'){drawNetReady();drawTouch();return;} // touch: class-row taps + CANCEL (was keyboard-only dead-end)
  if(G.state==='netwait'){drawNetWait();drawTouch();return;}
  if(G.state==='ach'){drawAch();drawTouch();return;}
  if(G.state==='merchant'){drawMerchant();drawTouch();return;}
  if(G.state==='scores'){drawScores();drawTouch();return;}
  if(G.state==='opts'){drawOpts();drawTouch();return;}
  if(shake>0){const sk=shake*(OPTS.reducedfx?0.35:1);ctx.save();ctx.translate((rand()-0.5)*sk,(rand()-0.5)*sk);} // reduced-effects scales the camera jitter only; HUD stays outside the shake restore
  updCam();
  ctx.save();ctx.beginPath();ctx.rect(0,HW,VW,VH);ctx.clip();
  if(bigOn()){const z=BIGZ;ctx.translate(VW/2,HW+VH/2);ctx.scale(z,z);ctx.translate(-VW/2,-(HW+VH/2));} // handheld world zoom, matched by the updCam clamp
  drawMap();
  // dart traps + secret-wall crack
  for(const tr of G.traps){
    ctx.fillStyle='rgba(15,10,6,.55)';
    ctx.fillRect(tr.x1-4-cam.x,tr.y-2-cam.y+HW,tr.x2-tr.x1+8,1);
    if(tr.on){
      ctx.fillStyle='rgba(255,140,50,.85)';
      ctx.fillRect(tr.x1-cam.x,tr.y-3-cam.y+HW,tr.x2-tr.x1,6);
      ctx.fillStyle='rgba(255,230,140,.9)';
      ctx.fillRect(tr.x1-cam.x,tr.y-1-cam.y+HW,tr.x2-tr.x1,2);
    }
  }
  {
    const sec=G.secret;
    if(sec&&!sec.opened&&G.player){
      const wx=(sec.dx+0.5)*T, wy=(sec.dy+0.5)*T;
      if(dist(G.player.x,G.player.y,wx,wy)<T*3.2){
        const sx=wx-cam.x, sy=wy-cam.y+HW;
        const envKey=ENV_SPRITES[themeAt(G.level).name];
        const drew=envKey&&drawSprite(envKey,41,sx-16,sy-16,{pivot:{x:0,y:0}}); // cracked-stone hint: discoverable up close, never obvious from afar
        if(!drew){
          ctx.strokeStyle='rgba(8,6,4,.8)';ctx.lineWidth=1;
          ctx.beginPath();ctx.moveTo(sx-6,sy-11);ctx.lineTo(sx+2,sy-2);ctx.lineTo(sx-3,sy+6);ctx.lineTo(sx+5,sy+12);ctx.stroke();
        }
      }
    }
  }
  for(const it of G.items)drawItem(it);
  drawAltar();
  drawCage();
  drawTfx(); // ground-level boss fire flashes under enemies (host-local; see drawTfx)
  for(const e of G.enemies)drawEnemy(e);
  for(const q of G.players) if(q.dead)drawBody(q);
  drawPlayer();
  if(G.player2)drawPlayer(G.player2);
  for(const q of G.players) if(q.ally&&!q.dead&&q!==G.player&&q!==G.player2)drawAlly(q);
  if(G.player2){ctx.font='bold 10px monospace';ctx.textAlign='center';
    if(!G.player.dead){ctx.fillStyle='#ffe28a';ctx.fillText('P1',px(G.player.x),py(G.player.y)-20);}
    if(!G.player2.dead){ctx.fillStyle='#7ad0ff';ctx.fillText('P2',px(G.player2.x),py(G.player2.y)-20);}}
  if(G.player.status){
    const p=G.player, sx=px(p.x), sy=py(p.y);
    if(hasStatus(p,'poison')){ctx.fillStyle='rgba(122,200,74,.30)';ctx.beginPath();ctx.arc(sx,sy,13,0,7);ctx.fill();}
    if(hasStatus(p,'chill')){ctx.fillStyle='rgba(122,208,255,.32)';ctx.beginPath();ctx.arc(sx,sy,13,0,7);ctx.fill();}
    if(hasStatus(p,'burn')){ctx.fillStyle='rgba(255,122,42,.30)';ctx.beginPath();ctx.arc(sx,sy,14+2*Math.sin(Date.now()/90),0,7);ctx.fill();}
    if(hasStatus(p,'curse')){ctx.strokeStyle='rgba(200,120,255,.7)';ctx.lineWidth=2;ctx.beginPath();ctx.arc(sx,sy,16,0,7);ctx.stroke();}
  }
  drawProjs();
  for(const q of G.parts){ctx.globalAlpha=clamp(q.life*2,0,1);ctx.fillStyle=q.col;ctx.fillRect(px(q.x),py(q.y),q.size,q.size);}
  ctx.globalAlpha=1;
  drawLighting(); // Phase 7: darkness mask sits over world+particles but under damage numbers
  drawAmbient();  // theme haze, pure f(index,time); skipped under reduced effects
  ctx.font='bold 13px monospace';
  for(const f of G.floaters){ctx.globalAlpha=clamp(f.life,0,1);ctx.fillStyle=f.col;ctx.textAlign='center';ctx.fillText(f.txt,px(f.x),py(f.y));}
  ctx.globalAlpha=1;ctx.textAlign='left';
  ctx.restore();
  if(shake>0)ctx.restore();
  drawHUD();ctx.__fsOff=false;
  drawLowHpVignette();
  if(G.state==='play'){ // poison stench vignette while standing in the fen
    const ptx=Math.floor(G.player.x/T),pty=Math.floor(G.player.y/T);
    if(inMap(ptx,pty)&&G.map[pty*MW+ptx]===POIS){
      const pulse=0.14+0.08*Math.sin(Date.now()/260);
      const gr=ctx.createRadialGradient(VW/2,HW+VH/2,VH*0.30,VW/2,HW+VH/2,VH*0.95);
      gr.addColorStop(0,'rgba(0,0,0,0)');
      gr.addColorStop(1,'rgba(70,180,30,'+pulse.toFixed(2)+')');
      ctx.fillStyle=gr;ctx.fillRect(0,HW,VW,VH);
    }
  }
  if(G.paused&&!G.tut){ if(pauseMenuOpen())drawPauseMenu(); else drawOverlayMsg('PAUSED','press P to resume','#ffe28a'); } // P1-1: menu when opened by a player; plain overlay for visibility auto-pause. P2-6: the tutorial owns the screen while G.tut
  if(G.tut){ if(G.state!=='play'&&G.state!=='trans')dismissTutorial(); else drawTutorial(); } // P2-6: the tutorial owns the screen while G.tut (self-heals if something else changed the state)
  if(G.state==='trans')drawOverlayMsg('THE GRAIL!','descend to level '+(G.level+1)+'...','#ffd85a');
  if(G.state==='cards')drawCards();
  if(G.state==='shop')drawShop();
  if(G.state==='over')drawOverlayMsg('GAME OVER','final gold: '+G.player.gold+'  (+'+Math.floor(G.player.gold/500)+' souls banked)'+(G.runSeed?'  ·  seed '+G.runSeed:'')+' — press ENTER','#ff5a5a'); // P2-4: seeded runs print their seed for sharing
  if(G.state==='win')drawOverlayMsg(G.crownWin?'THE HOLLOW CROWN IS YOURS!':'SABBRA ASCENDANT FALLS!','+'+(G.winSouls||0)+' souls'+(G.crownWin?' (crown +50 + x3 bonus)':' (x3 bonus)')+(G.runSeed?'  ·  seed '+G.runSeed:'')+' — ENTER: bank score   E: endless descent','#ffd85a');
  if(G.p2pick){ // P1-4: ▶ marks the pad[1] cursor (d-pad moves, A confirms); keyboard 1-5 pick directly as before
    const sel=G.p2sel||0;
    drawOverlayMsg('P2 — CHOOSE YOUR CLASS',CLASSES.map((c,i)=>((i===sel?'\u25b6 ':'  ')+(i+1)+' '+c.name)).join('  ')+'   ESC cancels','#7ad0ff');
  }
  if(G.state==='entry')drawEntry();
  drawTouch(); // finger controls ride on top of everything, only while engaged
}
function drawShop(){
  ctx.__fsOff=bigOn(); // fixed-width item boxes: keep unscaled like cards
  ctx.fillStyle='rgba(8,6,14,.88)';ctx.fillRect(0,0,VW,VH);
  ctx.textAlign='center';
  ctx.fillStyle='#ffd85a';ctx.font='bold 30px monospace';
  ctx.fillText('THE MERCHANT OF THE DEPTHS',VW/2,VH/2-160);
  ctx.fillStyle='#a89878';ctx.font='14px monospace';
  ctx.fillText('"gold spends easier down here, hero"',VW/2,VH/2-135);
  ctx.fillStyle='#ffe28a';ctx.font='bold 18px monospace';
  ctx.fillText('TEAM GOLD: '+G.player.gold,VW/2,VH/2-105);
  const st=G.shopStock||[];
  st.forEach((s,i)=>{
    const cx=VW/2+(i-(st.length-1)/2)*215, y=VH/2-70, w=185, h=175;
    const afford=!s.sold&&G.player.gold>=s.it.p;
    ctx.fillStyle=s.sold?'#120e16':'#1c1624';ctx.fillRect(cx-w/2,y,w,h);
    ctx.strokeStyle=afford?'#ffd85a':'#4a4238';ctx.lineWidth=2;
    ctx.strokeRect(cx-w/2+2,y+2,w-4,h-4);
    ctx.fillStyle=s.sold?'#5a5248':'#e8d8b0';ctx.font='bold 15px monospace';
    ctx.fillText((i+1)+': '+s.it.n,cx,y+36);
    ctx.fillStyle=s.sold?'#5a5248':afford?'#ffd85a':'#8a6a5a';ctx.font='bold 16px monospace';
    ctx.fillText(s.sold?'SOLD':s.it.p+'g',cx,y+72);
    ctx.fillStyle='#8a7a6a';ctx.font='11px monospace';
    ctx.fillText(s.it.d,cx,y+104);
  });
  ctx.fillStyle='#ffe28a';ctx.font='bold 16px monospace';
  const controls=NET.role==='guest'?'1-4 BUY FOR P2    HOST DESCENDS':
    G.player2?'1-4 BUY FOR P1    IJKL BUY FOR P2    ENTER TO DESCEND':'1-4 TO BUY    ENTER TO DESCEND';
  ctx.fillText(controls,VW/2,VH/2+150);
  ctx.textAlign='left';
}
/* ---- Phase 7: lighting & atmosphere — render-only, no simulation impact ----
   tests/lightingprobe.js pins the invariants:
   - darkness mask = half-res offscreen buffer, per-theme ambient tint, punched out by
     cached radial blobs => zero per-frame gradient creation after the warmup frame
   - light sources derive only from the map (tileHash props via envPropFrame, lava tiles),
     player positions (mirrored snapshots for guests) and boss entities => host/guest identical
   - OPTS.lighting is the global toggle = rollback to unlit rendering; if offscreen-canvas
     support is missing, lighting disables itself silently (safe fallback, never blank)
   - ambient theme particles are pure f(index, time): no rand() consumption, no allocation
   - stats.torches/lava count cached sources (pre-cull); torches/lava/players/bosses draw
     counts are bounded by camera culling inside put()/toL() */
const LIGHT_CFG={bufW:480,bufH:288,torchR:92,lavaR:70,playerR:120,bossR:92,glowA:.07,flicker:.07};
const LIT_TINT={'CRYPT':[10,14,24,.56],'CATACOMBS':[16,12,8,.58],"DRAGON'S LAIR":[22,8,4,.52],'ICE CRYPT':[8,14,26,.62],'TOXIC FEN':[10,18,8,.56]}; // per-theme ambient darkness+tint; ICE CRYPT is the darkest theme — probe caps its alpha at .62 and playerR at >=110 for readability
const AMB_CFG={'CRYPT':{kind:'dust',n:16,col:'200,196,180'},'CATACOMBS':{kind:'dust',n:14,col:'190,180,160',fog:5},"DRAGON'S LAIR":{kind:'ember',n:20,col:'255,150,60'},'ICE CRYPT':{kind:'mote',n:18,col:'160,215,255',fog:4},'TOXIC FEN':{kind:'spore',n:18,col:'150,225,100',fog:6}};
let lightCvs=null,lightLctx=null,litBlobs=null,litCacheMap=null,litTorches=[],litLava=[];
const litStats={on:false,maskDraws:0,torches:0,lava:0,players:0,bosses:0,ambient:0,gradients:0,fails:0};
function litMakeBlob(rgb){
  const c=document.createElement('canvas');c.width=64;c.height=64;
  const g=c.getContext('2d');if(!g)return null;
  const gr=g.createRadialGradient(32,32,0,32,32,32);
  gr.addColorStop(0,'rgba('+rgb+',1)');gr.addColorStop(.55,'rgba('+rgb+',.5)');gr.addColorStop(1,'rgba('+rgb+',0)');
  litStats.gradients++;
  g.fillStyle=gr;g.fillRect(0,0,64,64);
  return c;
}
function litEnsure(){
  if(litBlobs)return litBlobs;
  try{
    lightCvs=document.createElement('canvas');lightCvs.width=LIGHT_CFG.bufW;lightCvs.height=LIGHT_CFG.bufH;
    lightLctx=lightCvs&&lightCvs.getContext?lightCvs.getContext('2d'):null;
    if(!lightLctx){litStats.fails++;return null;}
    litBlobs={mask:litMakeBlob('255,255,255'),warm:litMakeBlob('255,170,70'),cool:litMakeBlob('150,210,255')};
    if(!litBlobs.mask){litBlobs=null;litStats.fails++;return null;}
    return litBlobs;
  }catch(e){lightCvs=null;lightLctx=null;litBlobs=null;litStats.fails++;return null;}
}
function litRebuild(){ // once per map identity: torch props (same hash as Phase 5 placement) + lava pools
  litCacheMap=G.map;litTorches=[];litLava=[];
  for(let ty=0;ty<MH;ty++)for(let tx=0;tx<MW;tx++){
    const t=G.map[ty*MW+tx];
    if(t===F){if(envPropFrame(tx,ty)===32)litTorches.push([(tx+.5)*T,(ty+.5)*T]);}
    else if(t===LAVA)litLava.push([(tx+.5)*T,(ty+.5)*T]);
  }
}
function wrapv(v,m){return ((v%m)+m)%m;}
function drawLighting(){
  litStats.on=false;litStats.maskDraws=0;litStats.torches=0;litStats.lava=0;litStats.players=0;litStats.bosses=0;
  if(!OPTS.lighting||!G.map||!G.player)return;
  const blobs=litEnsure();if(!blobs)return;
  if(G.map!==litCacheMap)litRebuild();
  const L=lightLctx,BW=LIGHT_CFG.bufW,sc=BW/VW;
  const tint=LIT_TINT[themeAt(G.level).name]||[8,10,16,.55];
  L.clearRect(0,0,BW,LIGHT_CFG.bufH);
  L.fillStyle='rgba('+tint[0]+','+tint[1]+','+tint[2]+','+tint[3]+')';
  L.fillRect(0,0,BW,LIGHT_CFG.bufH);
  L.globalCompositeOperation='destination-out';
  const t=Date.now();
  const put=(wx,wy,r,a)=>{
    const sx=wx-cam.x, sy=wy-cam.y;
    if(sx<-r||sx>VW+r||sy<-r||sy>VH+r)return;
    L.globalAlpha=a;
    L.drawImage(blobs.mask,sx*sc-r*sc,sy*sc-r*sc,r*2*sc,r*2*sc);
  };
  for(const s of litTorches){
    put(s[0],s[1],LIGHT_CFG.torchR*(1+LIGHT_CFG.flicker*Math.sin(t/95+s[0]*.37+s[1]*.73)),.95);litStats.torches++;
  }
  for(const s of litLava){
    put(s[0],s[1],LIGHT_CFG.lavaR*(1+.1*Math.sin(t/140+s[0]*.05+s[1]*.09)),.85);litStats.lava++;
  }
  for(const q of G.players){if(!q.dead){put(q.x,q.y,LIGHT_CFG.playerR,1);litStats.players++;}}
  for(const e of G.enemies){if(e.boss){put(e.x,e.y,LIGHT_CFG.bossR*(e.phase===2?1.22:1)*(1+.05*Math.sin(t/120)),1);litStats.bosses++;}}
  L.globalAlpha=1;L.globalCompositeOperation='source-over';
  // composite the mask: inverse-zoom local rect so pools stay glued to torches under handheld zoom
  const z=bigOn()?BIGZ:1, cx=VW/2, cy=HW+VH/2, lw=VW/z, lh=VH/z;
  ctx.drawImage(lightCvs,cx-lw/2,cy-lh/2,lw,lh);
  litStats.on=true;litStats.maskDraws=1;
  // faint additive warm glow so torches/lava read as light sources, not just holes in the dark
  ctx.globalCompositeOperation='lighter';ctx.globalAlpha=LIGHT_CFG.glowA;
  const toL=(wx,wy,r,spr)=>{
    const sx=wx-cam.x, sy=wy-cam.y+HW;
    if(sx<-r||sx>VW+r||sy<HW-r||sy>HW+VH+r)return;
    const lx=cx+(sx-cx)/z, ly=cy+(sy-cy)/z, lr=r*1.15/z;
    ctx.drawImage(spr,lx-lr,ly-lr,lr*2,lr*2);
  };
  for(const s of litTorches)toL(s[0],s[1],LIGHT_CFG.torchR,blobs.warm);
  for(const s of litLava)toL(s[0],s[1],LIGHT_CFG.lavaR,blobs.warm);
  ctx.globalAlpha=1;ctx.globalCompositeOperation='source-over';
}
function drawAmbient(){ // theme haze: pure f(index,time), skipped under reduced effects
  litStats.ambient=0;
  if(!OPTS.lighting||OPTS.reducedfx||!G.map||!litBlobs)return;
  const cfg=AMB_CFG[themeAt(G.level).name];if(!cfg)return;
  const t=Date.now()/1000,W=VW+160,H=VH+120;
  const pxo=cam.x*.55,pyo=cam.y*.55;
  for(let i=0;i<cfg.n;i++){
    const h1=(((i*2654435761)>>>8)%1024)/1024, h2=(((i*2246822519)>>>7)%1024)/1024;
    let sx,sy,a;
    if(cfg.kind==='ember'){
      sx=wrapv(h1*W+Math.sin(t*.6+i*2.1)*24-pxo*.5,W)-80;
      sy=wrapv(h2*H-t*(26+h1*26),H)-60;
      a=.5;
    }else{
      sx=wrapv(h1*W+t*(5+h1*7)-pxo*.5,W)-80;
      sy=wrapv(h2*H+Math.sin(t*.5+i*1.7)*12-pyo*.5,H)-60;
      a=cfg.kind==='mote'?.4:.28;
    }
    const X=sx, Y=HW+sy;
    if(cfg.kind==='dust'||cfg.kind==='spore'){
      ctx.fillStyle='rgba('+cfg.col+','+a+')';
      ctx.fillRect(X,Y,2,2);
    }else{
      ctx.globalCompositeOperation='lighter';
      ctx.globalAlpha=a;
      const spr=cfg.kind==='mote'?litBlobs.cool:litBlobs.warm;
      const r=cfg.kind==='mote'?5:6;
      ctx.drawImage(spr,X-r,Y-r,r*2,r*2);
      ctx.globalAlpha=1;ctx.globalCompositeOperation='source-over';
    }
    litStats.ambient++;
  }
  if(cfg.fog){
    ctx.globalAlpha=.04;
    for(let i=0;i<cfg.fog;i++){
      const h1=(((i*97+13)>>>3)%997)/997;
      const sx=wrapv(h1*W+t*(7+h1*5)-pxo*.8,W+300)-150;
      const sy=HW+wrapv((((i*613+29)%997)/997)*H+Math.sin(t*.23+i)*30-pyo*.8,H)-60;
      const r=110+h1*70;
      ctx.drawImage(litBlobs.mask,sx-r,sy-r,r*2,r*2);
    }
    ctx.globalAlpha=1;
  }
}
function drawEnemyShadow(e){ // Phase 7 step 5: soft oval ground shadow with grounded/flying variants
  if(e.burrow&&!e.grounded)return; // underground burrower: the dirt-mound art already grounds it
  const x=px(e.x), y=py(e.y);
  const fly=e.type==='ghost';
  ctx.fillStyle='rgba(0,0,0,'+(fly?.16:.3)+')';
  ctx.beginPath();ctx.ellipse(x,y+(fly?e.r*.8:e.r*.45),(fly?.62:.92)*e.r,(fly?.2:.28)*e.r,0,0,7);ctx.fill();
}
// P1-5: 12 rows no longer fit the old 34px pitch (the note/help lines would fall off the
// 624px canvas), so the options screen got a tighter pitch and the geometry became a constant —
// single source for the drawn rows AND the menuTap hit test (same convention as the pause menu).
const OPTS_GEO={y0:112,pitch:32};
function drawOpts(){
  ctx.fillStyle='rgba(6,4,10,.94)';ctx.fillRect(0,0,VW,cvs.height);
  ctx.textAlign='center';
  ctx.fillStyle='#7ad0ff';ctx.font='bold 34px monospace';
  ctx.fillText('OPTIONS',VW/2,78);
  OPT_ROWS.forEach((r,i)=>{
    const sel=i===(G.optSel||0);
    ctx.font='bold 17px monospace';
    ctx.fillStyle=sel?(r.assist?'#ff9a7a':'#ffe88a'):(r.assist?'#7a6a5a':'#8a7a6a');
    const val=r.mute
      ?(MUTED?'OFF':'ON')
      :r.vol
      ?OPTS[r.id]+'%' // P2-3 mixer rows show their percent step
      :r.key
      ?(G.optCap&&sel?'PRESS A KEY...':(OPTS[r.id]===' '?'SPACE':OPTS[r.id]))
      :r.cycle
      ?String(OPTS[r.id]).toUpperCase()
      :(OPTS[r.id]?'ON':'OFF');
    ctx.fillText((sel?'> ':'   ')+r.label+'   ['+val+']',VW/2,OPTS_GEO.y0+i*OPTS_GEO.pitch);
  });
  // P2-1: touch-aware bottom chrome. On touch the TBACK chip occupies y 558..602, and the old
  // fixed +26/+50 offsets (which tracked OPT_ROWS.length) drifted the note/help lines into it as
  // rows were added. Now anchored to the last row: the note sits just below it (clears rows and
  // chip); touch drops the keyboard-only help and uses the tap hint below the chip instead
  // (merchant pattern, y=620 — see drawTouch); keyboard keeps its help line.
  const lastRow=OPTS_GEO.y0+(OPT_ROWS.length-1)*OPTS_GEO.pitch;
  ctx.fillStyle='#a86a5a';ctx.font='13px monospace';
  ctx.fillText('assists and CASUAL difficulty flag your hiscore (*) and multiply the score by 0.6 each',VW/2,lastRow+22);
  if(!menuTouchShown()){ // same gate that draws the TBACK chip + tap hint (drawTouch)
    ctx.fillStyle='#ffe28a';ctx.font='15px monospace';
    ctx.fillText('UP/DOWN select   ENTER change (keys: press any key)   ESC back',VW/2,lastRow+46);
  }
  ctx.textAlign='left';
}
function drawAch(){
  ctx.fillStyle='#0a0608';ctx.fillRect(0,0,VW,VH+HW);
  ctx.textAlign='center';
  ctx.fillStyle='#ffd85a';ctx.font='bold 30px monospace';
  ctx.fillText('ACHIEVEMENTS  &  BESTIARY',VW/2,72);
  ctx.font='bold 14px monospace';
  const y0=112;
  ACH_DEFS.forEach((d,i)=>{
    ctx.fillStyle=ACH[d.id]?'#ffe88a':'#8a7a68'; // locked was #5f4f3f — 2.55:1 on #0a0608, the list of what exists was barely visible; #8a7a68 measures 4.85:1 and still reads dimmer than the earned gold
    ctx.fillText((ACH[d.id]?'\u2605 ':'\u00b7 ')+d.n+' \u2014 '+d.d,VW/2,y0+i*24);
  });
  const y1=y0+ACH_DEFS.length*24+16; // 16 (was 26): the bestiary grid below runs into the nav prompt at VH-30 with 22px rows — tightened to 20px rows from a 16px gap so row 3 clears it
  ctx.fillStyle='#9ac8ff';ctx.font='bold 15px monospace';
  const total=Object.values(BEST).reduce((a,b)=>a+b,0);
  ctx.fillText('BESTIARY \u2014 lifetime kills: '+total,VW/2,y1);
  const types=Object.keys(ETYPES);
  ctx.font='13px monospace';
  types.forEach((tp,i)=>{
    const col=i%3,row=(i/3)|0;
    ctx.fillStyle=BEST[tp]?'#c8b888':'#8a7a68'; // zero-counts were #4a3c30 — 1.88:1, unreadable
    ctx.fillText(((BEST[tp]||0)+'').padStart(5,' ')+'  '+tp.toUpperCase(),VW/2-220+col*220,y1+22+row*20); // 20px pitch (was 22) from +22 (was +26): last row lands at 542, clear of the 546 prompt in x and y
  });
  ctx.fillStyle='#a89878';ctx.font='14px monospace';
  ctx.fillText('ENTER / A \u2014 back to title',VW/2,VH-30);
  ctx.textAlign='left';
}
function drawScores(){
  const rush=G.boardMode==='rush', daily=G.boardMode==='daily', o=daily?dailyLoad():rush?rushLoad():null;
  const rows=rush?o.rows:daily?o.rows:HS;
  ctx.textAlign='center';
  ctx.fillStyle='#e83a3a';ctx.font='bold 46px monospace';
  const head=rush?'BOSS RUSH':daily?'DAILY — '+o.d:'HIGH SCORES';
  ctx.fillText(head,VW/2+4,114+4);
  ctx.fillStyle=rush?'#ff8a5a':daily?'#7ae8a8':'#ffd85a';ctx.fillText(head,VW/2,114);
  if(daily){ctx.font='bold 14px monospace';ctx.fillStyle='#7ae8a8';ctx.fillText('STREAK: '+o.streak+(o.streak===1?' DAY':' DAYS')+'   seed '+dailySeed(),VW/2,142);}
  if(rush){ctx.font='bold 14px monospace';ctx.fillStyle='#ff8a5a';ctx.fillText('LIFETIME — lvl column = wave survived',VW/2,142);}
  ctx.font='bold 18px monospace';
  const y0=170;
  if(!rows.length){ctx.fillStyle='#a89878';ctx.fillText('— none yet —',VW/2,y0);}
  rows.forEach((e,i)=>{
    const hot=G.lastRank===i;
    ctx.fillStyle=hot?'#ffe88a':'#c8b888';
    const c=CLASSES[e.c]||CLASSES[0];
    // fixed-width segments: every row measures the same, so the centered rank/name/gold columns line up
    // (row widths used to vary with class-name length — the rank numbers never shared a left edge)
    const row=(i+1)+'.  '+e.n+'    '+String(e.s).padStart(6,' ')+' gold    lvl '+String(e.l).padStart(2,' ')+'    '+c.name.padEnd(9)
      +(e.c2!==undefined?('+'+(CLASSES[e.c2]||CLASSES[0]).name):'').padEnd(10)
      +(e.w?'  \u2605WIN':'      ')+(e.a?' *':'  ');
    ctx.fillText(row,VW/2,y0+i*34);
    // NEW rides the measured row width: the fixed +230 offset landed inside long class names ("WARRIORNEW")
    if(hot){ctx.fillStyle='#ffd85a';ctx.fillText('\u25c4 NEW',VW/2+ctx.measureText(row).width/2+16,y0+i*34);}
  });
  ctx.fillStyle='#a89878';ctx.font='15px monospace';
  ctx.fillText('ENTER or H — back to title',VW/2,y0+rows.length*34+44);
  ctx.textAlign='left';
}
function saveEntryName(name,playerIndex){
  const pd=G.pending,p2=playerIndex===1;
  const cls=p2?pd.cls2:pd.cls, partner=p2?pd.cls:pd.cls2;
  const scr=Math.max(1,Math.round(pd.score*(assistCount()?Math.pow(0.6,assistCount()):1))),afl=assistCount()>0;
  if(pd.rush){
    const r=rushAdd(name,scr,pd.level,cls,afl,partner);
    G.lastRank=r.rank;G.boardMode='rush';
  }else if(pd.daily){
    const r=dailyAdd(name,scr,pd.level,cls,!!pd.win,afl,partner);
    G.lastRank=r.rank;G.boardMode='daily';
  }else{
    G.boardMode='global';
    G.lastRank=hsAdd(name,scr,pd.level,cls,!!pd.win,afl,partner);
  }
  if(pd.coop&&playerIndex===0)ach('coop');
  if(pd.daily&&playerIndex===0)ach('daily');
}
function drawEntry(){
  ctx.textAlign='center';
  ctx.fillStyle='rgba(0,0,0,.78)';ctx.fillRect(0,HW,VW,VH);
  const cy=VH/2+HW/2;
  ctx.fillStyle='#ffd85a';ctx.font='bold 46px monospace';
  const playerIndex=G.entry.player||0, playerLabel=G.pending.coop?'P'+(playerIndex+1)+' — ':'';
  ctx.fillText(playerLabel+'A NEW LEGEND!',VW/2,cy-95);
  ctx.fillStyle='#e8d8b0';ctx.font='18px monospace';
  const pd=G.pending;
  const cls=playerIndex===1?pd.cls2:pd.cls;
  ctx.fillText(String(pd.score)+' gold  ·  level '+pd.level+'  ·  '+CLASSES[cls].name,VW/2,cy-55);
  ctx.font='bold 58px monospace';
  for(let i=0;i<3;i++){
    const x=VW/2+(i-1)*72, sel=i===G.entry.pos;
    ctx.fillStyle=sel?'#ffe88a':'#8a7a5a';
    ctx.fillText(LET[G.entry.chars[i]],x,cy+22);
    if(sel){ctx.strokeStyle=Math.floor(Date.now()/300)%2?'#ffd85a':'#8a6a2a';ctx.lineWidth=2;ctx.strokeRect(x-27,cy-28,54,56);}
  }
  ctx.strokeStyle='#fff';ctx.lineWidth=1;
  ctx.fillStyle='#a89878';ctx.font='15px monospace';
  ctx.fillText(TOUCH.on?'tap a letter or a slot  ·  \u25c0 \u25b6 pick slot  ·  \u2713 carve your name':'← → pick slot     ↑ ↓ change letter     ENTER carve your name',VW/2,cy+90);
  ctx.textAlign='left';
}
/* ---- phase 8 §1: title screen — animated backdrop, two-column layout, focus cursor.
   Render-only by construction: every animation is a pure function of Date.now() (no rand(),
   no sim state, no protocol change), all heavy art is cached in TART on first use, and every
   failure path degrades to the plain old title (drawTitleLegacy is kept as the rollback
   point until Phase 8 verification closes). Keyboard shortcuts 1-5/H/M/O/C/D/R/A/G are
   unchanged — arrows + SPACE only ADD a visible focus/selection layer on top. ---- */
const TART={logo:null,glow:null,vig:null,grad:null,fails:0,tried:false};
const TITLE_ITEMS=[...CLASSES.map((c,i)=>({kind:'class',i})),
  {kind:'net'},{kind:'coop'},{kind:'merch'},{kind:'opts'},{kind:'ach'},{kind:'scores'},{kind:'daily'},{kind:'rush'}];
const TIT_ACTIONS=[
  {k:'G',label:'ONLINE CO-OP',primary:true,desc:'host or join a 4-letter room over the internet relay',get:()=>null},
  {k:'C',label:'LOCAL CO-OP',desc:'arm couch co-op — P2 then joins a run with ENTER (or P2 pad START)',get:()=>G.pendingP2?'ARMED — P2: ENTER/PAD':''},
  {k:'M',label:'MERCHANT',desc:'spend souls on permanent class unlocks',get:()=>'souls: '+SOULS},
  {k:'O',label:'OPTIONS',desc:'keys, sound, difficulty, lighting, reduced effects',get:()=>'DIFF: '+String(OPTS.difficulty||'normal').toUpperCase()},
  {k:'A',label:'ACHIEVEMENTS',desc:'achievements and the kill bestiary',get:()=>null},
  {k:'H',label:'HIGH SCORES',desc:'local boards: classic, daily, boss rush',get:()=>null},
  {k:'D',label:'DAILY CHALLENGE',desc:'one shared seeded run per day — no souls banked',get:()=>{const o=dailyLoad();return G.dailyMode?'ON — seed '+dailySeed():o.rows.length?'best '+o.rows[0].s+' · streak '+o.streak:'';}},
  {k:'R',label:'BOSS RUSH',desc:'endless mini-boss waves — no souls',get:()=>G.rushMode?'ON — endless':''},
];
function titEnsure(){ // build cached canvases once; any failure pins TART.fails and the plain fallback renders
  if(TART.tried)return;TART.tried=true;
  try{
    TART.grad=ctx.createLinearGradient(0,0,0,cvs.height);
    TART.grad.addColorStop(0,'#120d1e');TART.grad.addColorStop(.5,'#150e17');TART.grad.addColorStop(1,'#0a0712');
    let c=document.createElement('canvas');c.width=c.height=64;
    let g=c.getContext('2d');if(!g)throw 0;
    let r=g.createRadialGradient(32,32,2,32,32,32);
    r.addColorStop(0,'rgba(255,176,84,.5)');r.addColorStop(.45,'rgba(255,140,54,.16)');r.addColorStop(1,'rgba(255,120,40,0)');
    g.fillStyle=r;g.fillRect(0,0,64,64);TART.glow=c;
    c=document.createElement('canvas');c.width=760;c.height=120;
    g=c.getContext('2d');if(!g)throw 0;
    g.textAlign='center';g.font='bold 84px monospace';
    g.fillStyle='#4a0e0e';g.fillText('TELTNAUG',384,90);
    g.fillStyle='#e83a3a';g.fillText('TELTNAUG',380,86);
    g.save();g.globalCompositeOperation='source-atop';
    const bv=g.createLinearGradient(0,16,0,92);
    bv.addColorStop(0,'rgba(255,208,170,.45)');bv.addColorStop(.5,'rgba(255,150,110,.08)');bv.addColorStop(1,'rgba(90,14,14,.3)');
    g.fillStyle=bv;g.fillRect(0,0,760,120);g.restore();
    TART.logo=c;
    c=document.createElement('canvas');c.width=VW;c.height=cvs.height;
    g=c.getContext('2d');if(!g)throw 0;
    const v=g.createRadialGradient(VW/2,cvs.height*.45,cvs.height*.4,VW/2,cvs.height*.45,cvs.height*.98);
    v.addColorStop(0,'rgba(0,0,0,0)');v.addColorStop(1,'rgba(0,0,0,.5)');
    g.fillStyle=v;g.fillRect(0,0,VW,cvs.height);
    TART.vig=c;
  }catch(e){TART.fails++;TART.logo=TART.glow=TART.vig=null;}
}
function titleActivate(){ // SPACE on the focused item — mirrors each hotkey's semantics exactly
  const it=TITLE_ITEMS[(G.titleSel||0)%TITLE_ITEMS.length];
  if(it.kind==='class'){const c=CLASSES[it.i];if(c.locked&&!UNLOCKS[c.locked]){SND.locked();return;}startRun(it.i);return;}
  if(it.kind==='net'){G.state='netmenu';SND.key();}
  else if(it.kind==='coop'){G.pendingP2=!G.pendingP2;SND.key();}
  else if(it.kind==='merch'){G.state='merchant';}
  else if(it.kind==='opts'){G.state='opts';G.optSel=0;G.optCap=false;SND.key();}
  else if(it.kind==='ach'){G.state='ach';SND.key();}
  else if(it.kind==='scores'){G.state='scores';}
  else if(it.kind==='daily'){G.dailyMode=!G.dailyMode;SND.key();}
  else if(it.kind==='rush'){G.rushMode=!G.rushMode;SND.key();}
}
function drawTitleBg(now){ // gradient + two flickering torch glows + drifting motes + vignette — all pure f(now)
  titEnsure();
  ctx.fillStyle=TART.grad||'#0e0a18';ctx.fillRect(0,0,VW,cvs.height);
  if(TART.glow){
    const fx=OPTS.reducedfx?0:.28;
    ctx.globalAlpha=Math.max(.35,.74+fx*(Math.sin(now/210)*.6+Math.sin(now/67+1.7)*.4));
    ctx.drawImage(TART.glow,10,-20,300,300);
    ctx.globalAlpha=Math.max(.35,.74+fx*(Math.sin(now/190+2.3)*.6+Math.sin(now/71+4.1)*.4));
    ctx.drawImage(TART.glow,650,-20,300,300);
    ctx.globalAlpha=1;
  }
  if(!OPTS.reducedfx){
    for(let i=0;i<16;i++){
      const h1=((i*2654435761)>>>0)%997/997, h2=((i*40503)>>>0)%991/991;
      const mx=((h1*VW+now*.006*(.4+h2))%VW+VW)%VW;
      const my=cvs.height+20-((now*(.010+.014*h2)+i*83)%(cvs.height+60));
      ctx.fillStyle='rgba(255,205,150,'+(.16+.14*Math.sin(now/420+i*2.1)).toFixed(3)+')';
      ctx.fillRect(mx,my,2,2);
    }
  }
  if(TART.vig)ctx.drawImage(TART.vig,0,0);
}
function titCap(x,y,label,col,dim){ // keycap box — makes every shortcut visibly discoverable
  ctx.fillStyle='rgba(24,18,30,.85)';ctx.fillRect(x-13,y-14,26,23);
  ctx.strokeStyle=dim?'#6a5a4a':col;ctx.lineWidth=1.5;ctx.strokeRect(x-13.5,y-14.5,27,24);ctx.lineWidth=1;
  ctx.fillStyle=dim?'#c8b898':'#ffe8c8';ctx.font='bold 14px monospace';ctx.textAlign='center';
  ctx.fillText(label,x,y+3);
}
function drawTitle(){
  const now=Date.now();
  drawTitleBg(now);
  ctx.textBaseline='alphabetic';
  if(TART.logo)ctx.drawImage(TART.logo,VW/2-380,16);
  else{ctx.textAlign='center';ctx.fillStyle='#4a0e0e';ctx.font='bold 84px monospace';ctx.fillText('TELTNAUG',VW/2+5,106);
    ctx.fillStyle='#e83a3a';ctx.fillText('TELTNAUG',VW/2,102);}
  ctx.textAlign='center';
  ctx.fillStyle='#c8b090';ctx.font='16px monospace';
  ctx.fillText('an atari-1985-flavored dungeon crawl'+(CUSTOM_SEED?'   ·   seeded: '+CUSTOM_SEED:''),VW/2,158); // P2-4: a ?seed= session says so up front
  if(HS.length){ctx.fillStyle='#b09868';ctx.font='13px monospace';
    ctx.fillText('top runs   '+HS.slice(0,3).map((e,i)=>(i+1)+'. '+e.n+' '+e.s).join('     '),VW/2,182);}
  const sel=(G.titleSel||0)%TITLE_ITEMS.length;
  ctx.font='bold 15px monospace';
  ctx.fillStyle='#e8c87a';ctx.fillText('— SOLO DESCENT —',250,214);
  ctx.fillStyle='#8ab8e8';ctx.fillText('— PARTY & SETTINGS —',710,214);
  ctx.strokeStyle='rgba(232,200,122,.25)';ctx.lineWidth=1;
  ctx.beginPath();ctx.moveTo(96,222);ctx.lineTo(470,222);ctx.moveTo(516,222);ctx.lineTo(900,222);ctx.stroke();
  CLASSES.forEach((c,i)=>{ // left column: solo class picks with keycaps 1-5
    const y=240+i*38,unl=!c.locked||UNLOCKS[c.locked],f=sel===i;
    if(f){ctx.fillStyle='rgba(255,220,130,.10)';ctx.fillRect(96,y-21,374,30);
      ctx.strokeStyle='rgba(255,216,90,.45)';ctx.strokeRect(96.5,y-20.5,373,29);
      ctx.fillStyle='#ffd85a';ctx.font='bold 16px monospace';ctx.textAlign='center';ctx.fillText('\u25b6',108,y+2);}
    titCap(134,y,String(i+1),c.col,unl);
    ctx.textAlign='left';ctx.font='bold 19px monospace';
    ctx.fillStyle=unl?c.col:'#9a8a78';ctx.fillText(c.name,158,y+7);
    ctx.font='13px monospace';
    if(unl){ctx.fillStyle='#a89880';ctx.fillText('hp '+c.hp+'  spd '+c.spd,268,y+6);}
    else{ctx.fillStyle='#c87a6a';ctx.fillText('[LOCKED]  M = merchant',268,y+6);}
  });
  TIT_ACTIONS.forEach((a,i)=>{ // right column: party/settings actions, each showing its hotkey
    const y=238+i*28,f=sel===5+i;
    if(f){ctx.fillStyle='rgba(140,190,255,.10)';ctx.fillRect(516,y-18,384,27);
      ctx.strokeStyle='rgba(140,190,255,.45)';ctx.strokeRect(516.5,y-17.5,383,26);
      ctx.fillStyle='#9ac8ff';ctx.font='bold 14px monospace';ctx.textAlign='center';ctx.fillText('\u25b6',528,y+2);}
    if(a.primary&&!f){ctx.strokeStyle='rgba(154,200,255,.5)';ctx.lineWidth=1.5;ctx.strokeRect(516.5,y-18.5,383,28);ctx.lineWidth=1;}
    titCap(552,y,a.k,'#9ac8ff',true);
    ctx.textAlign='left';ctx.font='bold 16px monospace';
    ctx.fillStyle=a.primary?'#cfe4ff':'#d8c8a8';ctx.fillText(a.label,576,y+5);
    const st=a.get();
    if(st){ctx.font='bold 12px monospace';
      ctx.fillStyle=a.k==='D'?'#7ae8a8':a.k==='R'?'#ff8a5a':a.k==='C'?'#ffd85a':'#a89880';
      ctx.fillText(st,742,y+4);}
  });
  const it=TITLE_ITEMS[sel]; // detail line: focused item's perk/description — fixed y, zero layout shift
  if(!menuTouchShown()){ // touch swaps this keyboard-only block for the bottom sheet (class circles + mode chips); the sheet covers these lines anyway
  ctx.textAlign='center';ctx.font='13px monospace';ctx.fillStyle='#d8c8a8';
  if(it.kind==='class'){const c=CLASSES[it.i];
    ctx.fillText(!c.locked||UNLOCKS[c.locked]?c.perk+'   —   SPACE or '+(it.i+1)+' to start'
      :'locked — costs '+((UNLOCK_ITEMS.find(x=>x.id===c.locked)||{cost:'?'}).cost)+' souls, M = merchant',VW/2,456);}
  else ctx.fillText(TIT_ACTIONS[sel-5].desc+'   —   SPACE',VW/2,456); // action items are indices 5..12, mirroring TIT_ACTIONS
  if(NET.err){ctx.fillStyle='#ff9a8a';ctx.font='bold 14px monospace';ctx.fillText('\u26a0 '+NET.err,VW/2,480);}
  ctx.fillStyle='#a89880';ctx.font='13px monospace';
  ctx.fillText('UP/DOWN move focus   SPACE activate   1-5 instant start',VW/2,502);
  ctx.fillText('keys:  H scores   M merchant   O options   A feats   G online   D daily   R rush   C co-op',VW/2,520);
  ctx.fillStyle='#8a7a68';ctx.font='12px monospace';
  ctx.fillText('ARROWS/WASD move   SPACE attack   SHIFT dash (Elf)   P pause',VW/2,542);
  ctx.fillText('Ram doors to open. Keys open gilded doors. Find the GRAIL.',VW/2,560);
  ctx.fillText('Your life force drains — eat food, drink potions.',VW/2,578);
  } // end keyboard-only block (touch: the bottom sheet replaces it)
  ctx.fillStyle='#8a7a68';ctx.font='11px monospace';ctx.textAlign='right'; // 4.6:1 on the title gradient — the old #5a4a3a measured 2.25:1
  ctx.fillText('v'+GAME_CFG.version,VW-10,cvs.height-8); // P1-3: the live build is always identifiable
  ctx.textAlign='left';
}
/* drawTitleLegacy — the pre-phase-8 title renderer, kept verbatim as the rollback point. */
function drawTitleLegacy(){
  ctx.textAlign='center';
  ctx.fillStyle='#8a1a1a';ctx.font='bold 84px monospace';
  ctx.fillText('TELTNAUG',VW/2+5,150+5);
  ctx.fillStyle='#e83a3a';ctx.fillText('TELTNAUG',VW/2,150);
  ctx.fillStyle='#a08a60';ctx.font='16px monospace';
  ctx.fillText('an atari-1985-flavored dungeon crawl',VW/2,195);
  // mini high-score board
  if(HS.length){
    ctx.fillStyle='#a89060';ctx.font='14px monospace';
    ctx.fillText(HS.slice(0,3).map((e,i)=>(i+1)+'. '+e.n+' '+e.s).join('     '),VW/2,222);
  }
  ctx.font='bold 20px monospace';
  CLASSES.forEach((c,i)=>{
    const unl=!c.locked||UNLOCKS[c.locked];
    ctx.fillStyle=unl?c.col:'#5a5248';
    ctx.fillText((i+1)+':  '+c.name+(unl?'':'  [LOCKED]'),VW/2,254+i*42);
    ctx.fillStyle='#a89878';ctx.font='13px monospace';
    ctx.fillText(unl?c.perk:'costs '+(UNLOCK_ITEMS.find(x=>x.id===c.locked)||{cost:'?'}).cost+' souls \u2014 press M for the merchant',VW/2,272+i*42);
    ctx.font='bold 20px monospace';
  });
  ctx.fillStyle='#e8d8b0';ctx.font='14px monospace';
  ctx.fillText('ARROWS/WASD move    SPACE attack    SHIFT dash (Elf)    P pause',VW/2,484);
  if(NET.err){ctx.fillStyle='#ff8a7a';ctx.font='14px monospace';ctx.fillText('\u26a0 '+NET.err,VW/2,460);}
  ctx.fillText('Ram doors to open. Keys open gilded doors. Find the GRAIL.',VW/2,504);
  ctx.fillText('Your life force drains — eat food, drink potions.',VW/2,524);
  ctx.fillStyle='#9ac8ff';ctx.font='14px monospace';
  ctx.fillText('souls: '+SOULS+'     [M] merchant of boons     [O] options     [A] achievements     [G] online co-op',VW/2,546);
  ctx.fillStyle='#ffe28a';ctx.font='bold 20px monospace';
  ctx.fillText(G.pendingP2?'CO-OP ARMED — START, P2 JOINS WITH ENTER / P2 PAD START':'PRESS 1-5 TO ENTER THE MAZE',VW/2,566);
  {const o=dailyLoad();
   ctx.font='bold 13px monospace';
   ctx.fillStyle=G.rushMode?'#ff8a5a':G.dailyMode?'#7ae8a8':'#8a7a5a';
   ctx.fillText(G.rushMode?'BOSS RUSH ARMED — endless waves · no souls':G.dailyMode?('DAILY CHALLENGE ON — seed '+dailySeed()+' · no souls banked'):'[D] daily   [R] boss rush',VW/2,588);
   if(!G.rushMode&&o.rows.length){ctx.fillStyle='#a89878';ctx.font='12px monospace';ctx.fillText('best today: '+o.rows[0].s+' gold    streak: '+o.streak+(o.streak===1?' day':' days'),VW/2,607);}}
  ctx.textAlign='left';
}

const MERCH_Y0=252,MERCH_PITCH=42; // merchant row geometry — single-sourced for drawMerchant + the touch hit-test (7 rows since unlock ladder v1; was 290/54 for 4)
function drawMerchant(){
  ctx.textAlign='center';
  ctx.fillStyle='#9ac8ff';ctx.font='bold 40px monospace';
  ctx.fillText('MERCHANT OF BOONS',VW/2,140);
  ctx.fillStyle='#a89878';ctx.font='16px monospace';
  ctx.fillText('"souls beyond the grave... spend them well"',VW/2,175);
  ctx.fillStyle='#ffe28a';ctx.font='bold 20px monospace';
  ctx.fillText('YOUR SOULS: '+SOULS,VW/2,225);
  UNLOCK_ITEMS.forEach((it,i)=>{
    const owned=UNLOCKS[it.id], earned=!!it.req, afford=SOULS>=it.cost;
    const y=MERCH_Y0+i*MERCH_PITCH;
    const badge=owned?(earned?'EARNED':'OWNED'):earned?(reqMet(it)?'READY':'feat locked'):it.cost+' souls';
    ctx.fillStyle=owned?(earned?'#ffd85a':'#7aff9a'):earned?'#5a5248':afford?'#e8d8b0':'#5a5248';
    ctx.font='bold 18px monospace';
    ctx.fillText((i+1)+':  '+it.name+'    '+badge,VW/2,y);
    ctx.fillStyle='#a89878';ctx.font='13px monospace';
    let sub=it.d;
    if(earned&&!owned){const fd=ACH_DEFS.find(a=>a.id===it.req)||{n:'?'};sub+='   [feat: '+fd.n+']';} // feat NAME only — with fd.d the row measured 949px on a 960px canvas (full-bleed); the achievements screen carries descriptions
    ctx.fillText(sub,VW/2,y+16);
  });
  ctx.fillStyle='#ffe28a';ctx.font='bold 16px monospace';
  ctx.fillText('PRESS 1-'+UNLOCK_ITEMS.length+' TO BUY    ESC TO LEAVE',VW/2,540);
  ctx.textAlign='left';
}

/* ---------------- input + main loop ---------------- */
function onKeyDown(e){
  if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight',' ','Backspace'].includes(e.key))e.preventDefault();
  ac(); // unlock audio on first gesture
  const k=e.key;
  keys[k.length===1?k.toLowerCase():k]=true;
  if(G.tut){dismissTutorial();return;} // P2-6: the first-run tutorial eats any key — it IS the prompt
  if(NET.role==='guest')netSendIn(); // guest mirrors control state to the host on any key change
  if(k==='n'&&!G.optCap&&G.state!=='netjoin'){ // mute hotkey: works in every screen except code entry ('n' is a room-code letter)
    const m=toggleMute();
    if(G.state==='play')floater('SOUND '+(m?'OFF':'ON'),G.player.x,G.player.y-24,'#9ac8ff');
    return;
  }
  if(G.p2pick){ // co-op join: P2 choosing a class freezes the world
    const n=parseInt(k);
    if(n>=1&&n<=5)pickP2(n);
    else if(k==='Escape'){G.p2pick=false;}
    return;
  }
  if(pauseMenuOpen()&&NET.role!=='guest'){ // P1-1: the pause menu owns the keyboard while it is open
    if(keyHit(k,OPTS.pause)){closePauseMenu();return;} // the pause key toggles back out
    if(k==='Escape'){closePauseMenu();return;} // ESC = resume (cancel)
    if(k==='ArrowUp'){G.pauseMenu=(G.pauseMenu+pauseRows().length-1)%pauseRows().length;SND.tick();return;}
    if(k==='ArrowDown'){G.pauseMenu=(G.pauseMenu+1)%pauseRows().length;SND.tick();return;}
    if(k==='Enter'||k===' '){pauseRowAction(G.pauseMenu);return;}
    return; // swallow everything else while the menu is open
  }
  if(k==='Enter'&&G.state==='play'&&G.pendingP2&&!G.player2){G.p2pick=true;G.p2sel=0;SND.key();return;} // P1-4: pad[1] can also open this with its Start button (pollGamepad)
  if(G.state==='cards'){
    const ci={'1':0,'2':1,'3':2}[k];
    if(ci!==undefined){
      if(NET.role==='guest')netSend({t:'card',i:ci}); // guest's pick travels to the host; only the owner's prompt accepts it
      else if(NET.peerV&&G.cardKind==='xp'&&G.xpP===G.player2){/* the net guest owns this level-up — its keys decide */}
      else chooseCard(ci);
    }
    return;
  }
  if(G.state==='shop'){
    if(k==='Enter'){if(NET.role!=='guest'){G.state='trans';G.transT=1.6;SND.key();}return;}
    const p2Index=({i:0,j:1,k:2,l:3})[k];
    const index=NET.role==='guest'?({'1':0,'2':1,'3':2,'4':3}[k]):
      (p2Index!==undefined&&G.player2?p2Index:({'1':0,'2':1,'3':2,'4':3}[k]));
    if(index!==undefined){
      if(NET.role==='guest')netSend({t:'buy',i:index});
      else if(!buyShopItem(index,p2Index!==undefined&&G.player2?G.player2:G.player))SND.locked();
      return;
    }
    if(NET.role==='guest')return; // host alone advances the shared team to the next level
    return;
  }

  if(G.state==='title'){
    const n=parseInt(k);
    if(n>=1&&n<=5){
      const c=CLASSES[n-1];
      if(c.locked&&!UNLOCKS[c.locked]){SND.locked();}
      else startRun(n-1);
    }
    else if(k==='h'||k==='H'||k==='Enter') G.state='scores';
    else if(k==='m'||k==='M') G.state='merchant';
    else if(k==='o'||k==='O'){G.state='opts';G.optSel=0;G.optCap=false;SND.key();}
    else if(k==='c'||k==='C'){G.pendingP2=!G.pendingP2;SND.key();} // co-op: arm mid-run join, then P2 presses ENTER
    else if(k==='d'||k==='D'){G.dailyMode=!G.dailyMode;SND.key();} // daily challenge: seed = today's date, no souls
    else if(k==='r'||k==='R'){G.rushMode=!G.rushMode;SND.key();} // boss rush: endless mini-boss waves (Task 26)
    else if(k==='a'||k==='A'){G.state='ach';SND.key();} // achievements + bestiary (Task 25)
    else if(k==='g'||k==='G'){G.state='netmenu';SND.key();} // online co-op (Task 27)
    else if(k==='ArrowUp'){G.titleSel=((G.titleSel||0)+TITLE_ITEMS.length-1)%TITLE_ITEMS.length;SND.tick();} // phase 8 §1: focus cursor — arrows ADD navigation; every hotkey above is unchanged
    else if(k==='ArrowDown'){G.titleSel=((G.titleSel||0)+1)%TITLE_ITEMS.length;SND.tick();}
    else if(k===' '){titleActivate();} // SPACE activates the focused item with the same semantics as its hotkey
  }else if(G.state==='netmenu'){
    if(k==='Escape'){G.state='title';SND.key();}
    else if(k==='h'||k==='H'){NET.url=netUrl();netOpen(netCode(),'host');SND.key();}
    else if(k==='j'||k==='J'){G.state='netjoin';NET.buf='';NET.err='';SND.key();}
  }else if(G.state==='netjoin'){
    if(k==='Escape'){G.state='netmenu';SND.key();}
    else if(k==='Backspace'){NET.buf=NET.buf.slice(0,-1);}
    else if(k.length===1&&/[a-z0-9]/i.test(k)){
      NET.buf=(NET.buf+k.toUpperCase()).slice(0,4);SND.tick();
      if(NET.buf.length===4){NET.url=netUrl();netOpen(NET.buf,'guest');}
    }
  }else if(G.state==='netwait'){
    if(k==='Escape'){netLeave();SND.key();}
  }else if(G.state==='netready'){
    if(k==='Escape'){netLeave();SND.key();}
    else{ // host chooses first; the waiting guest gets its own class prompt when the run starts
      const n=parseInt(k);
      if(n>=1&&n<=5){const c=CLASSES[n-1];
        if(c.locked&&!UNLOCKS[c.locked])SND.locked();
        else{SND.key();startRun(n-1);}
      }
    }
  }else if(G.state==='netpick'){
    const n=parseInt(k);
    if(n>=1&&n<=5){NET.lastInS='';netSend({t:'cls',n});SND.key();G.state='netwait';}
    else if(k==='Escape'){netLeave();}
  }else if(G.state==='opts'){
    if(G.optCap){ // waiting for a new binding
      if(k==='Escape')SND.locked();
      else if(k.length===1&&!'12345hm'.includes(k)){OPTS[OPT_ROWS[G.optSel].id]=k.toLowerCase();optsSave();SND.key();}
      else if(k.length>1){OPTS[OPT_ROWS[G.optSel].id]=k;optsSave();SND.key();}
      else SND.locked();
      G.optCap=false;return;
    }
    const row=OPT_ROWS[G.optSel||0];
    if(k==='Escape'){G.state='title';return;}
    if(k==='ArrowUp'){G.optSel=((G.optSel||0)+OPT_ROWS.length-1)%OPT_ROWS.length;SND.tick();}
    else if(k==='ArrowDown'){G.optSel=((G.optSel||0)+1)%OPT_ROWS.length;SND.tick();}
    else if(k==='Enter'||k==='ArrowLeft'||k==='ArrowRight'){
      if(row.key){G.optCap=true;SND.key();}
      else if(row.mute){toggleMute();SND.key();}
      else if(row.cycle){const cyc=Array.isArray(row.cycle)?row.cycle:['auto','on','off'];OPTS[row.id]=cyc[(cyc.indexOf(OPTS[row.id])+1)%cyc.length];optsSave();SND.key();}
      else{OPTS[row.id]=!OPTS[row.id];optsSave();SND.key();}
    }
  }else if(G.state==='merchant'){
    if(k==='Escape'||k==='m'||k==='M'){G.state='title';return;}
    const n=parseInt(k);
    if(n>=1&&n<=UNLOCK_ITEMS.length){
      SND[buyUnlock(UNLOCK_ITEMS[n-1].id)?'key':'locked']();
    }
  }else if(G.state==='entry'){
    const en=G.entry;
    if(k==='ArrowLeft'){ en.pos=(en.pos+2)%3; SND.tick(); }
    else if(k==='ArrowRight'){ en.pos=(en.pos+1)%3; SND.tick(); }
    else if(k==='ArrowUp'){ en.chars[en.pos]=(en.chars[en.pos]+1)%26; SND.tick(); }
    else if(k==='ArrowDown'){ en.chars[en.pos]=(en.chars[en.pos]+25)%26; SND.tick(); }
    else if(k==='Backspace'){ if(en.pos>0)en.pos--; }
    else if(k.length===1&&/[a-z]/i.test(k)){ en.chars[en.pos]=LET.indexOf(k.toUpperCase()); en.pos=(en.pos+1)%3; SND.tick(); } // additive 2026-12-06: letters type the slot and advance — on-screen keypad taps route through this; arrows/Enter/Backspace unchanged
    else if(k==='Enter'){
      const name=en.chars.map(c=>LET[c]).join('');
      const playerIndex=en.player||0;
      const mul=assistCount()?Math.pow(0.6,assistCount()):1;
      const p2Qualifies=G.pending.rush||G.pending.daily||hsQualifies(Math.max(1,Math.round(G.pending.score*mul)));
      saveEntryName(name,playerIndex);
      const localCoop=G.pending.coop&&!(typeof NET!=='undefined'&&NET.role);
      if(playerIndex===0&&localCoop&&p2Qualifies){
        G.entry={chars:[2,2,2],pos:2,player:1};
        SND.grail();
        return;
      }
      // Online co-op retains the existing shared initials behavior until guest initials sync is supported.
      if(playerIndex===0&&G.pending.coop&&!localCoop)saveEntryName(name,1);
      SND.grail();
      G.state='scores';
    }
  }else if(G.state==='win'){
    if(k==='Enter'){
      if(hsQualifies(G.player.gold)){
        G.pending={score:G.player.gold, level:G.level, cls:G.player.cls, cls2:G.player2?G.player2.cls:undefined, coop:!!G.player2, win:true};
        G.entry={chars:[2,2,2], pos:2, player:0};
        G.state='entry';
      }else G.state='scores';
    }else if(k==='e'||k==='E'){ G.state='trans'; G.transT=1.6; SND.key(); } // endless mode: keep descending
  }else if(G.state==='scores'){
    if(k==='Enter'||k==='Escape'||k==='h'||k==='H') G={state:'title',titleSel:G.titleSel||0}; // keep the title focus cursor across menu visits
  }else if(G.state==='ach'){
    if(k==='Enter'||k==='Escape'||k==='h'||k==='H'||k==='a'||k==='A') G.state='title';
  }else if(G.state==='over'){
    if(k==='Enter'){ if(typeof NET!=='undefined'&&NET.role)netLeave(); G={state:'title',titleSel:G.titleSel||0}; } // ending an online run closes the room for the peer
  }else if(keyHit(k,OPTS.pause)&&(G.state==='play'||G.state==='trans')&&NET.role!=='guest'){
    if(pauseMenuOpen())closePauseMenu(); // P1-1: second press closes the menu and resumes
    else if(G.paused)G.paused=false; // legacy/visibility pause: resume directly
    else openPauseMenu(); // P1-1: pause opens a real menu (was: binary toggle + text-only overlay)
  }else if((k==='e'||k==='E')&&G.state==='play'&&!G.paused&&NET.role!=='guest'&&G.altarRoom&&!G.altarUsed){
    altarInteract(); // shrines: blood and gold, one offering per level (host-owned world: the guest's E is not relayed)
  }else if((k==='b'||k==='B')&&G.state==='play'&&!G.paused){
    if(NET.role==='guest'){NET.inEdgeBomb=1;netSendIn();}else bombAtPlayer(); // guest bombs ride the wire; detonating locally would be a snapshot-wiped phantom
  }else if(keyHit(k,OPTS.dash)&&G.state==='play'&&!G.paused){
    if(NET.role==='guest')NET.inEdgeDash=1,netSendIn();
    else if(G.player.cls===2)elfDash(G.player);
    else floater('NO DASH — ELF ONLY',G.player.x,G.player.y-24,'#c8a8ff');
  }else if(k==='o'&&G.state==='play'&&!G.paused&&G.player2&&!G.player2.dead){ // P2 dash
    if(G.player2.cls===2)elfDash(G.player2);
    else floater('NO DASH — ELF ONLY',G.player2.x,G.player2.y-24,'#c8a8ff');
  }
}
window.addEventListener('keydown',e=>{if(TOUCH.on&&OPTS.touch!=='on')touchHide();onKeyDown(e);}); // a real key press means this player is not on fingers (touch E's synthetic onKeyDown is NOT a takeover)
window.addEventListener('keyup',e=>{keys[e.key.length===1?e.key.toLowerCase():e.key]=false;if(NET.role==='guest')netSendIn();});

/* ---- pause menu (P1-1) ----
   Pause used to be a binary toggle with a text-only overlay: a stuck or bored player could not
   abandon a run or get back to the title without reloading the page (gap G1). The pause key now
   opens a real menu — Resume / Restart run / Quit to title — driven identically by keyboard,
   touch and gamepad (pauseRowAction is the single entry point). Online runs shrink to
   Resume/Quit: restart would teleport a peer's mirrored world, so quitting is the only clean
   exit (netLeave tells the peer). G.paused still freezes the world exactly as before;
   G.pauseMenu is the selected row index, -1/undefined = closed (visibility auto-pause keeps the
   old text-only overlay). Restart/quit bank souls first, same as a death. ---- */
function pauseMenuOpen(){return G.paused&&typeof G.pauseMenu==='number'&&G.pauseMenu>=0;}
function pauseRows(){return onlineRun()?['RESUME','QUIT TO TITLE']:['RESUME','RESTART RUN','QUIT TO TITLE'];}
function openPauseMenu(){if(G.p2pick)return;G.paused=true;G.pauseMenu=0;SND.key();}
function closePauseMenu(){G.paused=false;G.pauseMenu=-1;}
/* ---- first-run tutorial (P2-6) ----
   The genre's documented cost of skipping onboarding is completion rate (Gungeon ~10%): new
   players never learn the key → door → grail loop and quit before level 3. The first solo run
   now opens with a dismissible controls + objective overlay; the world is frozen (G.paused) so
   the drain cannot eat the first seconds while reading. Any key / tap / pad button dismisses
   it, and OPTS.tutorialSeen remembers that forever (persisted through optsLoad's boolean
   whitelist). Online runs and guests never see it — the host's room flow is already explicit. */
function maybeTutorial(){
  if(OPTS.tutorialSeen)return;
  if(typeof NET!=='undefined'&&NET.role)return; // online host/guest: room prompts are the onboarding
  G.tut=true;G.paused=true;
}
function dismissTutorial(){
  if(!G.tut)return;
  G.tut=false;G.paused=false;
  OPTS.tutorialSeen=true;optsSave();
  SND.key();
}
const tutKeyName=k=>k===' '?'SPACE':String(k).toUpperCase();
function drawTutorial(){
  const p=G.player,ctx2=ctx;
  ctx2.fillStyle='rgba(4,2,8,.88)';ctx2.fillRect(0,HW,VW,VH);
  ctx2.textAlign='center';
  ctx2.fillStyle='#ffe28a';ctx2.font='bold 34px monospace';
  ctx2.fillText('HOW TO PLAY',VW/2,HW+64);
  ctx2.font='15px monospace';ctx2.fillStyle='#e8d8b0';
  const atk=tutKeyName(OPTS.attack),dash=tutKeyName(OPTS.dash),pse=tutKeyName(OPTS.pause);
  const lines=[
    'MOVE  WASD / ARROWS'+((TOUCH.on||menuTouchShown())?'  (or the left stick)':''),
    'ATTACK  '+atk+'      DASH  '+dash+' (Elf)      PAUSE  '+pse,
    'BOMB  B      INTERACT  E  (shrines, altars, cages)',
    '',
    'RAM DOORS TO OPEN   ·   KEYS OPEN GILDED DOORS   ·   FIND THE GRAIL',
    'YOUR LIFE DRAINS — EAT FOOD, DRINK POTIONS, BANK SOULS AT THE MERCHANT',
    '25 LEVELS DOWN. A MILESTONE BOSS GUARDS EVERY 5TH.',
  ];
  lines.forEach((s,i)=>ctx2.fillText(s,VW/2,HW+108+i*26));
  if(p){ctx2.fillStyle='#8a7a68';ctx2.font='13px monospace';
    ctx2.fillText('class: '+CLASSES[p.cls].name+' — '+CLASSES[p.cls].perk,VW/2,HW+108+lines.length*26+8);}
  ctx2.fillStyle='#7ad0ff';ctx2.font='bold 17px monospace';
  ctx2.fillText((TOUCH.on||menuTouchShown())?'TAP ANYWHERE TO DESCEND':'PRESS ANY KEY TO DESCEND',VW/2,HW+VH-36); // menuTouchShown(): a phone knows it is touch before the first tap — TOUCH.on alone showed "PRESS ANY KEY" on glass until the user tapped
  ctx2.textAlign='left';
}
function pauseRowAction(i){
  const row=pauseRows()[i];if(row===undefined)return;
  if(row==='RESUME')closePauseMenu();
  else if(row==='RESTART RUN')restartRun();
  else if(row==='QUIT TO TITLE')quitToTitle();
}
function restartRun(){ // same class + mode, fresh level 1. Online runs can't restart (the peer mirrors this world).
  if(onlineRun())return false;
  const cls=G.player?G.player.cls:0, daily=!!G.dailyMode, rush=!!G.rushMode, sel=G.titleSel||0;
  if(!daily&&!rush&&G.player&&!G.player.dead)bankSouls(); // abandoning a run banks its souls, same as a death
  G={state:'title',titleSel:sel};G.dailyMode=daily;G.rushMode=rush;
  startRun(cls);
  return true;
}
function quitToTitle(){
  const sel=G.titleSel||0;
  if(!G.dailyMode&&!G.rushMode&&G.player&&!G.player.dead)bankSouls();
  if(typeof NET!=='undefined'&&NET.role)netLeave(); // online: close the room; the peer's socket death routes them to the title
  G={state:'title',titleSel:sel};
  SND.key();
}

/* ---- gamepad (Task 20): Gamepad API polled each frame, merged into the keys abstraction.
   left stick / d-pad = move (deadzone 0.3), A = attack + menu confirm, X/B = dash,
   Start = pause, right trigger = bomb. In menus the d-pad navigates title/opts/entry,
   A activates (title sends SPACE = the focused item) and B cancels. P1 class select stays
   on keyboard digits (P2's pick gets a pad path — P1-4, below).
   P1-4 (second gamepad): every connected pad is enumerated. P1 = the FIRST connected pad
   (handling byte-identical to the old first-pad-wins read); P2 = the SECOND connected pad,
   but only while local couch co-op is armed (G.pendingP2 / G.player2 / G.p2pick) and never
   online — a guest's pad[0] streams its input to the host, and the host's P2 is the remote
   guest, so a local pad[1] must not double-drive it. On pad[1]: stick/d-pad move P2,
   A attacks, X/B dash (Elf), Start joins as P2 (pad twin of ENTER in play), and on the P2
   class-select screen the d-pad moves the cursor, A confirms, B cancels (pad twin of ESC).
   Edge memory is per-pad (padPrev / pad2Prev) so two pads can never eat each other's edges. ---- */
const padPrev={},pad2Prev={};
const PAD_RESET=[0,1,2,9,7,12,13,14,15]; // button indices padEdge tracks — cleared on unplug/disarm
function padPressed(gp,i){const b=gp.buttons[i];return !!(b&&(b.pressed||b.value>0.5));}
function padEdge(gp,prev,i){const c=padPressed(gp,i);const e=c&&!prev[i];prev[i]=c;return e;}
function padLive(p){ // real input on this pad (not an idle connected one)?
  for(let i=0;i<16;i++)if(padPressed(p,i))return true;
  for(let i=0;i<4;i++)if(Math.abs((p.axes&&p.axes[i])||0)>0.3)return true;
  return false;
}
function pollPads(){ // [P1, P2]: first and second connected pad, in index order
  let pads=null;
  try{pads=navigator.getGamepads&&navigator.getGamepads();}catch(e){}
  let p1=null,p2=null;
  if(pads)for(const q of pads)if(q&&q.connected!==false){if(!p1)p1=q;else{p2=q;break;}}
  return [p1,p2];
}
function pollGamepad(){
  const [gp,gp2]=pollPads();
  const dz=v=>Math.abs(v)>0.3?v:0;
  if(!gp){keys.padL=keys.padR=keys.padU=keys.padD=keys.padA=false;for(const i of PAD_RESET)padPrev[i]=false;}
  if(TOUCH.on&&OPTS.touch!=='on'){ // a pad player pressing things means takeover — but only real input, not an idle connected pad (either pad counts)
    if((gp&&padLive(gp))||(gp2&&padLive(gp2)))touchHide();
  }
  if(gp){
  const ax=dz(gp.axes[0]||0), ay=dz(gp.axes[1]||0);
  keys.padR=ax>0; keys.padL=ax<0; keys.padD=ay>0; keys.padU=ay<0;
  if(padPressed(gp,14))keys.padL=true;
  if(padPressed(gp,15))keys.padR=true;
  if(padPressed(gp,12))keys.padU=true;
  if(padPressed(gp,13))keys.padD=true;
  keys.padA=padPressed(gp,0);
  // edges computed ONCE per frame: padEdge mutates padPrev, so a second call for the same
  // button would eat the edge (B is menu-cancel AND play-dash — see below)
  const eA=padEdge(gp,padPrev,0),eB=padEdge(gp,padPrev,1),eX=padEdge(gp,padPrev,2),eStart=padEdge(gp,padPrev,9),eBomb=padEdge(gp,padPrev,7);
  const eU=padEdge(gp,padPrev,12),eD=padEdge(gp,padPrev,13),eL=padEdge(gp,padPrev,14),eR=padEdge(gp,padPrev,15);
  if(G.tut&&(eA||eB||eX||eStart||eBomb||eU||eD||eL||eR)){dismissTutorial();return;} // P2-6: any pad button dismisses the first-run tutorial (edges consumed — no double-fire)
  const padMenu=G.state!=='play'&&G.state!=='trans';
  // d-pad navigates title focus, opts rows, and entry slots/letters (Xbox report 2026-12-07:
  // it used to drive the title cursor only — opts/entry were pad-dead)
  if(eU&&(G.state==='title'||G.state==='opts'||G.state==='entry'))onKeyDown({key:'ArrowUp',preventDefault(){}});
  if(eD&&(G.state==='title'||G.state==='opts'||G.state==='entry'))onKeyDown({key:'ArrowDown',preventDefault(){}});
  if(eL&&G.state==='entry')onKeyDown({key:'ArrowLeft',preventDefault(){}});
  if(eR&&G.state==='entry')onKeyDown({key:'ArrowRight',preventDefault(){}});
  if(eA&&padMenu)onKeyDown({key:G.state==='title'?' ':'Enter',preventDefault(){}}); // title: SPACE activates the focused item — Enter there is the legacy scores hotkey, so A used to dead-end at scores on console; other menus: Enter confirms
  if(eB&&padMenu)onKeyDown({key:'Escape',preventDefault(){}}); // menus: B cancels/back (keyboard ESC/m paths unchanged)
  if(pauseMenuOpen()&&NET.role!=='guest'){ // P1-1: pad drives the pause menu like the keyboard (padMenu is false in play, so no double-fire above)
    if(eU){G.pauseMenu=(G.pauseMenu+pauseRows().length-1)%pauseRows().length;SND.tick();}
    if(eD){G.pauseMenu=(G.pauseMenu+1)%pauseRows().length;SND.tick();}
    if(eA)pauseRowAction(G.pauseMenu);
    if(eB)closePauseMenu();
  }
  if((eX||eB)&&G.state==='play'&&!G.paused){
    if(NET.role==='guest')NET.inEdgeDash=1; // guest elf-dash rides the wire; local execution would be a phantom
    else if(G.player.cls===2)elfDash(G.player);
    else floater('NO DASH — ELF ONLY',G.player.x,G.player.y-24,'#c8a8ff');
  }
  if(eStart&&NET.role!=='guest'&&(G.state==='play'||G.state==='trans')){ if(pauseMenuOpen())closePauseMenu(); else openPauseMenu(); } // P1-1: Start opens/closes the pause menu (guest pausing would only freeze its own mirror — no-op)
  if(eBomb&&G.state==='play'&&!G.paused){
    if(NET.role==='guest')NET.inEdgeBomb=1;
    else bombAtPlayer();
  }
  if(NET.role==='guest')netSendIn(); // sticks produce no key events — stream pad state on change (netSendIn dedups)
  } // end P1 pad
  // ---- P1-4: pad[1] drives P2 — local couch co-op only (armed via G.pendingP2/G.player2/G.p2pick) ----
  const coopPad=!!(gp2&&!NET.role&&(G.pendingP2||G.player2||G.p2pick));
  if(!coopPad){ // unarmed or an online session: pad[1] stays inert; clear so nothing sticks across disarm/unplug
    keys.pad2L=keys.pad2R=keys.pad2U=keys.pad2D=keys.pad2A=false;
    for(const i of PAD_RESET)pad2Prev[i]=false;
    return;
  }
  const ax2=dz(gp2.axes[0]||0), ay2=dz(gp2.axes[1]||0);
  keys.pad2R=ax2>0; keys.pad2L=ax2<0; keys.pad2D=ay2>0; keys.pad2U=ay2<0;
  if(padPressed(gp2,14))keys.pad2L=true;
  if(padPressed(gp2,15))keys.pad2R=true;
  if(padPressed(gp2,12))keys.pad2U=true;
  if(padPressed(gp2,13))keys.pad2D=true;
  keys.pad2A=padPressed(gp2,0);
  const e2A=padEdge(gp2,pad2Prev,0),e2B=padEdge(gp2,pad2Prev,1),e2X=padEdge(gp2,pad2Prev,2),e2Start=padEdge(gp2,pad2Prev,9);
  const e2U=padEdge(gp2,pad2Prev,12),e2D=padEdge(gp2,pad2Prev,13),e2L=padEdge(gp2,pad2Prev,14),e2R=padEdge(gp2,pad2Prev,15);
  if(G.p2pick){ // P2 class select on pad[1]: d-pad moves the cursor, A confirms, B cancels (ESC's pad twin); keyboard 1-5 untouched
    if(e2U||e2L){G.p2sel=((G.p2sel||0)+CLASSES.length-1)%CLASSES.length;SND.tick();}
    if(e2D||e2R){G.p2sel=((G.p2sel||0)+1)%CLASSES.length;SND.tick();}
    if(e2A)pickP2((G.p2sel||0)+1);
    else if(e2B)G.p2pick=false;
  }else{
    if(e2Start&&G.state==='play'&&!G.paused&&G.pendingP2&&!G.player2){G.p2pick=true;G.p2sel=0;SND.key();} // P2 joins from pad[1] — pad twin of ENTER in play
    if((e2X||e2B)&&G.state==='play'&&!G.paused&&G.player2&&!G.player2.dead){ // P2 dash — pad twin of the O key
      if(G.player2.cls===2)elfDash(G.player2);
      else floater('NO DASH — ELF ONLY',G.player2.x,G.player2.y-24,'#c8a8ff');
    }
  }
}

/* ---- touch input: finger-primary devices only. auto = the overlay appears only on a coarse/no-hover
   device after a real touch, and retracts whenever keyboard or gamepad takes over; on/off force it.
   Nothing renders or intercepts input on a desktop. Floating stick: press anywhere on the left half —
   the press point becomes the stick center. Buttons on the right feed the same keys abstraction. ---- */
const TOUCH={on:false,seen:false,stick:null,ids:{}};
function COARSE(){try{return matchMedia('(pointer: coarse) and (hover: none)').matches;}catch(e){return false;}} // primary pointer is a finger — the handheld gate (live: dockable tablets change state)
const TBTN=[
  {id:'atk',lx:0.86,ly:0.74,r:60,label:'A',col:'#ff9a5a'},
  {id:'bomb',lx:0.71,ly:0.85,r:36,label:'B',col:'#ffd85a'},
  {id:'dash',lx:0.955,ly:0.55,r:33,label:'D',col:'#7ad0ff'},
  {id:'e',lx:0.635,ly:0.6,r:30,label:'E',col:'#8aff9a',ctx:true}, // contextual: shown only near a shrine/altar/cage
];
const TPAUSE={x:926,y:80,r:20}; // corner pause icon, play state — below the HUD strip, clear of its text slots
function touchENear(){ // an interactable worth an E button?
  if(!G.player||G.state!=='play')return false;
  const p=G.player,T2=56;
  if(G.cage&&!G.cage.free&&dist(p.x,p.y,G.cage.x,G.cage.y)<T2)return true;
  if(G.altarRoom&&!G.altarUsed&&dist(p.x,p.y,(G.altarRoom.x+G.altarRoom.w/2)*T,(G.altarRoom.y+G.altarRoom.h/2)*T)<T2)return true;
  return false;
}
function touchAllowed(){
  if(OPTS.touch==='off')return false;
  if(OPTS.touch==='on')return true;
  return TOUCH.seen&&COARSE();
}
/* ---- handheld big mode: only when the touch overlay is live (auto+coarse, or forced on).
   Zooms the world camera and scales canvas text so phones/tablets don't render 7px soup.
   Desktop: bigOn() is false — zoom math degenerates to the exact original values, zero change. ---- */
const BIGZ=1.5, BIGFS=1.45;
function bigOn(){return OPTS.touch!=='off'&&(OPTS.touch==='on'||COARSE());}
(function hookBigFonts(){ // scale every ctx.font assignment...
  const d=Object.getOwnPropertyDescriptor(Object.getPrototypeOf(ctx),'font');
  if(!d||!d.set)return; // headless probe stub: plain-object ctx, nothing to hook
  Object.defineProperty(ctx,'font',{
    get(){return d.get.call(ctx);},
    set(v){
      if(!bigOn()||ctx.__fsOff){d.set.call(ctx,v);return;}
      d.set.call(ctx,String(v).replace(/(\d+(?:\.\d+)?)px/g,(m,n)=>Math.round(parseFloat(n)*BIGFS)+'px'));
    }
  });
})();
function touchHide(){ // keyboard/pad took over: retract overlay, clear finger inputs
  if(!TOUCH.on)return;
  TOUCH.on=false;TOUCH.stick=null;TOUCH.ids={};
  keys.tL=keys.tR=keys.tU=keys.tD=keys.tA=false;keys.tx=keys.ty=0;keys.e=false;
}
function tXY(t){const r=cvs.getBoundingClientRect();return[(t.clientX-r.left)*cvs.width/r.width,(t.clientY-r.top)*cvs.height/r.height];} // raw bitmap space incl. the HUD strip — where every touch position is defined
function touchBtnAt(x,y){
  if(G.state!=='play'||G.paused)return null;
  for(const b of TBTN){if(b.ctx&&!touchENear())continue;if(dist(x,y,b.lx*VW,b.ly*cvs.height)<=b.r)return b.id;}
  return null;
}
const TCLASS={cy:500,r:44,sp:163.2}; // class-pick circles (title & netpick), raw bitmap px — sits in the bottom sheet below the game's own text
const TCHIPS=[{k:'d',l:'DAILY'},{k:'r',l:'RUSH'},{k:'c',l:'CO-OP'},{k:'m',l:'SHOP'},{k:'g',l:'ONLINE'},{k:'a',l:'FEATS'},{k:'o',l:'OPTS'},{k:'h',l:'SCORES'}];
const TNETBTN=[{k:'h',l:'HOST A RUN',y:512},{k:'j',l:'JOIN WITH CODE',y:570}]; // raw px — restacked for the 482 sheet: 50px chips at 487-537 / 545-595, clear of each other and of the err line above
const TBACK={x:480,y:580,w:300,h:44}; // big BACK chip in the bottom sheet (thumb-reach; the old corner chip was missed on real phones)
const TKEY=(()=>{ // netjoin on-screen code keypad (touch) — user report 2026-12-06: phones had no way to type a 4-char room code. One geometry drives both the drawn keys and the menuTap hit-test; taps route through onKeyDown so the keyboard path stays authoritative. Alphabetical letter rows (random codes — easier to scan than QWERTY).
  const rows=[['0','1','2','3','4','5','6','7','8','9','\u2190','\u2715'],'ABCDEFGHIJKLM'.split(''),'NOPQRSTUVWXYZ'.split('')];
  const out=[];rows.forEach((r,ri)=>r.forEach((ch,ci)=>out.push({ch,cx:VW/2+(ci-(r.length-1)/2)*70,cy:478+ri*46,w:62,h:40})));
  return out;})();
const TENTRY=(()=>{ // hiscore-initials keypad for the entry screen (touch) — user report 2026-12-06: entry was keyboard-only, same dead end as netjoin. Mirrors TKEY: one geometry drives draw + hit-test; taps route through onKeyDown (letter branch + the existing arrows/Enter). Control keys carry .k = the key to send; letters send the char itself.
  const out=[];['ABCDEFGHIJKLM','NOPQRSTUVWXYZ'].forEach((row,ri)=>row.split('').forEach((ch,ci)=>out.push({ch,cx:VW/2+(ci-(row.length-1)/2)*70,cy:478+ri*46,w:62,h:40})));
  [{ch:'\u25c0',cx:350,k:'ArrowLeft'},{ch:'\u25b6',cx:480,k:'ArrowRight'},{ch:'\u2713',cx:610,k:'Enter'}].forEach(b=>out.push({ch:b.ch,k:b.k,cx:b.cx,cy:570,w:110,h:44}));
  return out;})();
function chipXY(i){return[VW/2+(i-(TCHIPS.length-1)/2)*VW*0.117,580];} // raw px row inside the bottom sheet
function inBox(x,y,cx,cy,w,h){return Math.abs(x-cx)<=w/2&&Math.abs(y-cy)<=h/2;}
function menuTap(x,y){ // finger on a non-play screen: taps become the same keys the screen already listens for
  const k=key=>{onKeyDown({key,preventDefault(){}});};
  if(G.paused){ // P1-1: pause menu rows are tappable; a tap outside them still resumes (old contract)
    if(pauseMenuOpen()){const i=pauseRowAt(x,y);if(i>=0){pauseRowAction(i);return true;}}
    k(OPTS.pause);return true;
  }
  if(['opts','merchant','ach','scores','netwait','netready'].includes(G.state)&&inBox(x,y,TBACK.x,TBACK.y,TBACK.w,TBACK.h)){k('Escape');return true;} // 'netjoin' removed 2026-12-06: TBACK's box overlaps keypad row 2 — its ✕ key cancels instead. 'netmenu' removed 2027-01-01: TBACK collided with the JOIN chip (558-593 overlap); netmenu now goes back by tapping outside its chips
  switch(G.state){
    case 'title':
    case 'netpick':{
      for(let i=0;i<CLASSES.length;i++)if(dist(x,y,VW/2+(i-2)*TCLASS.sp,TCLASS.cy)<=TCLASS.r){k(String(i+1));return true;}
      if(G.state==='title')for(let i=0;i<TCHIPS.length;i++){const[cx,cy]=chipXY(i);if(inBox(x,y,cx,cy,VW*0.098,44)){k(TCHIPS[i].k);return true;}}
      return false;
    }
    case 'netmenu':{
      for(const b of TNETBTN)if(inBox(x,y,VW/2,b.y,340,50)){k(b.k);return true;}
      k('Escape');return true; // tap outside the chips = back — same contract as the pause menu ("tap edges to resume")
    }
    case 'netjoin':{ // on-screen code keypad: taps become the exact keys the entry handler already listens for
      for(const b of TKEY)if(inBox(x,y,b.cx,b.cy,b.w,b.h)){k(b.ch==='\u2190'?'Backspace':b.ch==='\u2715'?'Escape':b.ch);return true;}
      return false;
    }
    case 'entry':{ // initials entry (touch): slot boxes select, keypad letters/arrows/✓ route through onKeyDown
      const en=G.entry;
      if(en)for(let i=0;i<3;i++)if(inBox(x,y,VW/2+(i-1)*72,VH/2+HW/2,64,64)){const d=(i-en.pos+3)%3;for(let j=0;j<d;j++)k('ArrowRight');return true;}
      for(const b of TENTRY)if(inBox(x,y,b.cx,b.cy,b.w,b.h)){k(b.k||b.ch);return true;}
      return false;
    }
    case 'cards':{const xs=[0,VW/2-115,VW/2+115,cvs.width];for(let i=0;i<3;i++)if(x>=xs[i]&&x<xs[i+1]){k(String(i+1));return true;}return false;} // zones = midpoints between actual card boxes
    case 'shop':{const xs=[0,230,445,660,cvs.width];for(let i=0;i<4;i++)if(x>=xs[i]&&x<xs[i+1]){k(String(i+1));return true;}return false;}
    case 'merchant':{
      const i=Math.floor((y-(MERCH_Y0-20))/MERCH_PITCH); // rows at MERCH_Y0+i*MERCH_PITCH — tap the row band itself (unlock ladder v1: 7 rows, single-sourced geometry)
      if(i>=0&&i<UNLOCK_ITEMS.length){k(String(i+1));return true;}
      return false;
    }
    case 'netready':{
      const i=Math.floor((y-(260-20))/40); // class rows at y=260+i*40
      if(i>=0&&i<CLASSES.length){k(String(i+1));return true;}
      return false;
    }
    case 'opts':{
      if(G.optCap){k('Escape');return true;} // a finger can't press 'any key' — tap cancels the binding capture
      const geo=globalThis.__optsGeo?globalThis.__optsGeo():{y0:112,pitch:32}; // P1-5: single-source geometry (fallback keeps the probe contract if the hook is gone)
      const i=Math.floor((y-(geo.y0-16))/geo.pitch);
      if(i>=0&&i<OPT_ROWS.length){G.optSel=i;k('Enter');return true;}
      return false;
    }
    case 'over':k('Enter');return true;
    case 'win':k('Enter');return true; // bank; endless (E) stays keyboard — one clear action per screen on a phone
  }
  return false;
}
function pressTouchBtn(id){
  if(id==='atk')keys.tA=true;
  else if(id==='e'){keys.e=true;if(NET.role!=='guest')onKeyDown({key:'e',preventDefault(){}});} // hold covers the cage channel; edge covers shrines/altars
  else if(id==='bomb'){if(NET.role==='guest'){NET.inEdgeBomb=1;netSendIn();}else bombAtPlayer();}
  else if(id==='dash'){if(NET.role==='guest'){NET.inEdgeDash=1;netSendIn();}else if(G.player&&G.player.cls===2)elfDash(G.player);else floater('NO DASH — ELF ONLY',G.player?G.player.x:0,G.player?G.player.y-24:0,'#c8a8ff');}
  if(NET.role==='guest')netSendIn();
}
function onTouchStart(e){
  e.preventDefault();
  TOUCH.seen=true; // a touch happened — on 'auto' the coarse/no-hover pointer query decides if that counts
  if(!touchAllowed())return;
  TOUCH.on=true;
  for(const t of e.changedTouches){
    const[x,y]=tXY(t);
    if(G.state==='play'&&!G.paused){
      if(dist(x,y,TPAUSE.x,TPAUSE.y)<=TPAUSE.r+6){onKeyDown({key:OPTS.pause,preventDefault(){}});continue;} // honor a rebound pause key
      const b=touchBtnAt(x,y);
      if(b){TOUCH.ids[t.identifier]='b:'+b;pressTouchBtn(b);}
      else if(x<VW*0.5&&(!TOUCH.stick||e.touches.length===1)){TOUCH.ids[t.identifier]='s';TOUCH.stick={id:t.identifier,cx:x,cy:y,dx:0,dy:0};}
    }else menuTap(x,y); // menus, shop, cards, end screens: taps become that screen's keys
  }
}
function onTouchMove(e){
  e.preventDefault();
  if(!TOUCH.on)return;
  for(const t of e.changedTouches){
    const s=TOUCH.stick;if(s&&s.id===t.identifier){const[x,y]=tXY(t);s.dx=x-s.cx;s.dy=y-s.cy;}
  }
  applyTouchAxes();
}
function onTouchEnd(e){
  e.preventDefault();
  for(const t of e.changedTouches){
    const k=TOUCH.ids[t.identifier];if(!k)continue;
    delete TOUCH.ids[t.identifier];
    if(k==='s'&&TOUCH.stick&&TOUCH.stick.id===t.identifier){TOUCH.stick=null;applyTouchAxes();}
    else if(k.startsWith('b:')){const id=k.slice(2);if(id==='e')keys.e=false;if(id==='atk')keys.tA=false;applyTouchAxes();}
  }
}
function applyTouchAxes(){
  const s=TOUCH.stick,dz=26; // px deadzone in canvas space
  keys.tR=s&&s.dx>dz;keys.tL=s&&s.dx<-dz;keys.tU=s&&s.dy<-dz;keys.tD=s&&s.dy>dz;
  const spd=OPTS.touchspd==='fast'?1:OPTS.touchspd==='normal'?0.85:0.65; // TOUCH MOVE SPEED option (slow default; tiers retuned 2026-12-05 from 50/72/100 — 50% + eased curve felt too slow on glass, user report)
  const ag=d=>{const a=Math.abs(d);return a<=dz?0:Math.pow(Math.min(1,(a-dz)/(64-dz)),1.3)*spd;}; // analog magnitude: eased curve (fine control near center), capped by TOUCH MOVE SPEED
  keys.tx=s?(s.dx>0?1:-1)*ag(s.dx):0;keys.ty=s?(s.dy>0?1:-1)*ag(s.dy):0;
  if(NET.role==='guest')netSendIn(); // finger axes produce no key events — stream them
}
function menuTouchShown(){ // menu chrome for fingers: coarse device (or forced), never on a PC
  if(OPTS.touch==='off')return false;
  if(OPTS.touch==='on')return true;
  try{return matchMedia('(pointer: coarse) and (hover: none)').matches;}catch(e){return false;}
}
function drawTouch(){
  const menu=menuTouchShown();
  if(!TOUCH.on&&!menu)return;
  ctx.save();
  if(bigOn()&&window.innerWidth<window.innerHeight){ // phone held upright: the 3:2 game letterboxes to a thin strip — nudge to landscape where the chrome is finger-sized
    const by=G.state==='play'?54:2; // keep clear of the score HUD while playing
    ctx.fillStyle='rgba(8,6,14,0.85)';ctx.fillRect(VW/2-190,by,380,30);
    ctx.fillStyle='#ffd85a';ctx.font='bold 15px monospace';ctx.textAlign='center';
    ctx.fillText('ROTATE YOUR PHONE FOR TOUCH CONTROLS',VW/2,by+21);ctx.textAlign='left';
  }
  if(TOUCH.on&&G.state==='play'&&!G.paused){
    const s=TOUCH.stick;
    if(s){
      ctx.strokeStyle='rgba(255,232,160,0.35)';ctx.lineWidth=3;
      ctx.beginPath();ctx.arc(s.cx,s.cy,64,0,7);ctx.stroke();
      const kx=s.cx+clamp(s.dx,-64,64),ky=s.cy+clamp(s.dy,-64,64);
      ctx.fillStyle='rgba(255,232,160,0.4)';ctx.beginPath();ctx.arc(kx,ky,24,0,7);ctx.fill();
    }
    ctx.globalAlpha=0.8;ctx.fillStyle='#ffe28a';
    ctx.fillRect(TPAUSE.x-9,TPAUSE.y-10,6,20);ctx.fillRect(TPAUSE.x+3,TPAUSE.y-10,6,20);
    for(const b of TBTN){
      if(b.ctx&&!touchENear())continue;
      const bx=b.lx*VW,by=b.ly*cvs.height;
      ctx.globalAlpha=1;ctx.fillStyle='rgba(20,14,24,0.35)';ctx.beginPath();ctx.arc(bx,by,b.r,0,7);ctx.fill();
      ctx.strokeStyle=b.col;ctx.globalAlpha=0.6;ctx.lineWidth=3;ctx.beginPath();ctx.arc(bx,by,b.r,0,7);ctx.stroke();
      ctx.globalAlpha=0.85;ctx.fillStyle=b.col;ctx.font='bold 26px monospace';ctx.textAlign='center';ctx.fillText(b.label,bx,by+9);
      ctx.globalAlpha=1;
    }
  }
  if(menu){ // touch chrome for menus: taps synthesize the keys these screens already speak
    ctx.textAlign='center';
    const chip=(cx,cy,w,h,label,col)=>{
      ctx.fillStyle='rgba(20,14,24,0.55)';ctx.fillRect(cx-w/2,cy-h/2,w,h);
      ctx.strokeStyle=col;ctx.globalAlpha=0.7;ctx.lineWidth=2;ctx.strokeRect(cx-w/2,cy-h/2,w,h);ctx.globalAlpha=1;
      ctx.fillStyle=col;ctx.font='bold 15px monospace';ctx.fillText(label,cx,cy+5);
    };
    if(G.state==='title'||G.state==='netpick'){
      ctx.fillStyle='rgba(8,6,14,1)';ctx.fillRect(0,448,VW,cvs.height-448); // opaque bottom sheet: covers the keyboard-only footer instead of overlapping it — 0.93 left a readable ghost of the covered text (pixel-verified)
      for(let i=0;i<CLASSES.length;i++){
        const cx=VW/2+(i-2)*TCLASS.sp,cy=TCLASS.cy,locked=CLASSES[i].locked&&!UNLOCKS[CLASSES[i].locked];
        ctx.globalAlpha=locked?0.3:0.85;ctx.strokeStyle=CLASSES[i].col;ctx.lineWidth=3;
        ctx.beginPath();ctx.arc(cx,cy,TCLASS.r,0,7);ctx.stroke();
        ctx.fillStyle=CLASSES[i].col;ctx.font='bold 22px monospace';ctx.fillText(CLASSES[i].name[0],cx,cy+3);
        ctx.font='10px monospace';ctx.fillText(locked?'LOCKED':CLASSES[i].name,cx,cy+20);
        ctx.globalAlpha=1;
      }
      if(G.state==='title')for(let i=0;i<TCHIPS.length;i++){const[cx,cy]=chipXY(i);chip(cx,cy,VW*0.098,36,TCHIPS[i].l,'#9a8a7a');}
      if(G.state==='title'){ // the opaque sheet covers the title's own footer — keep the two things a finger player still needs: the network error and the build tag
        if(NET.err){ctx.globalAlpha=1;ctx.fillStyle='#ff9a8a';ctx.font='bold 12px monospace';ctx.textAlign='center';ctx.fillText('\u26a0 '+NET.err,VW/2,614);ctx.textAlign='left';} // below the chips (562-598), clear of the right-aligned version tag
        ctx.globalAlpha=1;ctx.fillStyle='#8a7a68';ctx.font='11px monospace';ctx.textAlign='right';ctx.fillText('v'+GAME_CFG.version,VW-10,cvs.height-8);ctx.textAlign='left';
      }
    }
    else if(G.state==='netmenu'){
      ctx.fillStyle='rgba(8,6,14,1)';ctx.fillRect(0,482,VW,cvs.height-482); // 482: clears the NET.err line at 470 (glyphs to 473) so errors stay visible on touch
      for(const b of TNETBTN)chip(VW/2,b.y,340,50,b.l,'#7ad0ff'); // h=50 at y 512/570: the old 54px chips at 500/566 collided with the shared TBACK chip (558-602) — netmenu now uses tap-outside-to-go-back instead
    }
    else if(G.state==='netjoin'){ // code-entry keypad in the bottom sheet (replaces the CANCEL chip — the ✕ key cancels; TBACK's box would overlap row 2)
      ctx.fillStyle='rgba(8,6,14,1)';ctx.fillRect(0,448,VW,cvs.height-448);
      for(const b of TKEY)chip(b.cx,b.cy,b.w,b.h,b.ch,(b.ch==='\u2190'||b.ch==='\u2715')?'#c8a8a0':'#7ad0ff');
    }
    else if(G.state==='entry'){ // initials keypad in the bottom sheet — letters blue, slot/confirm controls gold
      ctx.fillStyle='rgba(8,6,14,1)';ctx.fillRect(0,448,VW,cvs.height-448);
      for(const b of TENTRY)chip(b.cx,b.cy,b.w,b.h,b.ch,b.k?'#ffd85a':'#7ad0ff');
    }
    if(['opts','merchant','ach','scores','netwait','netready'].includes(G.state)){ // 'netmenu' left out 2027-01-01 — its chips restacked instead (see TNETBTN); back = tap outside
      chip(TBACK.x,TBACK.y,TBACK.w,TBACK.h,['netwait','netready'].includes(G.state)?'CANCEL':'✕ BACK','#c8a8a0');
    }
    if(G.state==='netready'){ // class rows: tap = that number key (rows at y=260+i*40)
      ctx.fillStyle='rgba(255,216,90,0.7)';ctx.font='13px monospace';ctx.fillText('TAP YOUR CLASS',VW/2,452);
    }
    if(G.state==='cards'){ctx.fillStyle='rgba(255,216,90,0.85)';ctx.font='bold 15px monospace';const cxs=[VW/2-230,VW/2,VW/2+230];for(let i=0;i<3;i++)ctx.fillText('TAP '+(i+1),cxs[i],VH/2-100-12);} // labels sit on each card's top edge
    if(G.state==='shop'){ctx.fillStyle='rgba(255,216,90,0.85)';ctx.font='bold 15px monospace';for(let i=0;i<4;i++)ctx.fillText('TAP '+(i+1),VW/2+(i-1.5)*215,VH/2-70-12);} // labels sit on each item box
    if(G.state==='merchant'){ctx.fillStyle='rgba(255,216,90,0.7)';ctx.font='13px monospace';ctx.fillText('TAP AN ITEM TO BUY',VW/2,620);} // below the TBACK chip (border rows 601..602): 13px caps run baseline-13..baseline, AA +1 → 620 leaves a 4px gap and stays 4px off the canvas bottom; VH-14=562 had the chip border cutting through the text (2026-12-07 vision + live pixel scan)
    if(G.state==='opts'){ctx.fillStyle='rgba(255,216,90,0.7)';ctx.font='13px monospace';ctx.fillText('TAP A ROW TO CHANGE IT',VW/2,620);} // P2-1: below the TBACK chip (chip 558..602; glyph box 606..624 — the merchant-hint pattern). The old 536 slot now belongs to the note line, which drawOpts anchors under the last row.
    if(G.paused&&!G.tut){ctx.fillStyle='rgba(255,226,138,0.9)';ctx.font='bold 18px monospace';ctx.fillText(pauseMenuOpen()?'TAP A BUTTON — TAP EDGES TO RESUME':'TAP TO RESUME',VW/2,VH-40);} // P1-1: rows are tappable; bottom strip stays clear of the rows. !G.tut: the first-run tutorial freezes the world with its own prompt — "TAP TO RESUME" on top of it read as a second, contradictory instruction
    if(G.state==='over'||G.state==='win'){ctx.fillStyle='rgba(255,226,138,0.9)';ctx.font='bold 18px monospace';ctx.fillText('TAP TO CONTINUE',VW/2,VH-40);}
  }
  ctx.restore();
}
cvs.style.touchAction='none'; // no browser scroll/zoom hijacking the fight
cvs.addEventListener('touchstart',onTouchStart,{passive:false});
cvs.addEventListener('touchmove',onTouchMove,{passive:false});
cvs.addEventListener('touchend',onTouchEnd,{passive:false});
cvs.addEventListener('touchcancel',onTouchEnd,{passive:false});

document.addEventListener('visibilitychange',()=>{
  if(document.hidden){
    if(G.state==='play'&&NET.role!=='guest'&&!G.paused){
      G.paused=true;visibilityPaused=true;
      for(const k of Object.keys(keys))keys[k]=false;
      vIn.mx=vIn.my=0;vIn.atk=false;
      if(NET.role==='host'&&NET.peerV)netSend({t:'pause',paused:true});
    }
    return;
  }
  lastT=performance.now();
  if(visibilityPaused){
    visibilityPaused=false;G.paused=false;
    if(NET.role==='host'&&NET.peerV)netSend({t:'pause',paused:false});
  }
});

function frameStage(fn){ // SF-2: per-stage guard — one broken stage must never skip the others: if pollGamepad/musicTick/netTick throws before draw(), the P1-6 crash screen would never paint (silent frozen canvas)
  try{fn();return true;}
  catch(err){ // survive any transient error (browser canvas/audio edge case) instead of locking up
    window.__gErr=(window.__gErr||0)+1; window.__gErrMsg=String(err&&err.message||err);
    window.__gErrStreak=(window.__gErrStreak||0)+1;
    if(window.__gErr===1)console.error('Teltnaug frame error (loop kept alive):',err);
    if(window.__gErrStreak>=GAME_CFG.crash.errThreshold&&G.state!=='crash'){ // P1-6: persistent breakage surfaces instead of freezing silently behind a banner
      G.state='crash';G.crashMsg=window.__gErrMsg;
    }
    return false;
  }
}
function frame(t){
  requestAnimationFrame(frame);            // reschedule FIRST: a single bad frame can never end the loop (freeze-proof)
  const dt=Math.min(0.033,(t-lastT)/1000)||0;
  lastT=t;
  let clean=true;
  if(!frameStage(pollGamepad))clean=false;
  if(!frameStage(()=>musicTick(G.state==='play'&&!G.paused?dt:0)))clean=false;
  if(WORLD_STATES.includes(G.state)&&NET.role!=='guest'){if(!frameStage(()=>update(dt)))clean=false;} // menus on a bare G (fresh title -> opts/ach/net*) have no world to update — running it used to throw and freeze
  if(!frameStage(()=>netTick(dt)))clean=false;
  if(!frameStage(draw))clean=false;
  if(clean)window.__gErrStreak=0; // a fully clean frame breaks the consecutive-error streak (P1-6)
}
hsLoad();
requestAnimationFrame(frame);
globalThis.__dbg=()=>G;
globalThis.__art=artSnapshot;
globalThis.__drawSprite=drawSprite;
globalThis.__heroSpriteFrame=heroSpriteFrame;
globalThis.__enemySpriteFrame=enemySpriteFrame;
globalThis.__bossSpriteFrame=bossSpriteFrame;
globalThis.__bossSprites=BOSS_SPRITES;
globalThis.__envSprites=ENV_SPRITES;
globalThis.__envFrameFor=envFrameFor;
globalThis.__envPropFrame=envPropFrame;
globalThis.__itemSpriteFrame=itemSpriteFrame;
globalThis.__ITEM_ART=ITEM_ART;
globalThis.__POTION_ART=POTION_ART;
globalThis.__drawItem=drawItem;
globalThis.__drawMap=drawMap;
globalThis.__projSpriteFrame=projSpriteFrame;
globalThis.__PROJ_ART=PROJ_ART;
globalThis.__drawProjs=drawProjs;
globalThis.__drawEnemy=drawEnemy;
globalThis.__drawTelegraphs=drawTelegraphs;
globalThis.__drawTfx=drawTfx;
globalThis.__damageEnemy=damageEnemy;globalThis.__damagePlayer=damagePlayer;globalThis.__bombAtPlayer=bombAtPlayer;globalThis.__fxSparks=fxSparks;globalThis.__fxBoom=fxBoom;globalThis.__getShake=()=>shake;globalThis.__drawHUD=drawHUD;globalThis.__drawLowHpVignette=drawLowHpVignette;globalThis.__spawnRushBoss=spawnRushBoss;
globalThis.__lightStats=()=>litStats;globalThis.__lightCfg=LIGHT_CFG;globalThis.__litTint=LIT_TINT;globalThis.__ambCfg=AMB_CFG;globalThis.__litCaches=()=>({torches:litTorches,lava:litLava});globalThis.__drawLighting=drawLighting;globalThis.__drawAmbient=drawAmbient;globalThis.__drawEnemyShadow=drawEnemyShadow;
globalThis.__titleNav=()=>({sel:(G.titleSel||0),items:TITLE_ITEMS.length});globalThis.__titleActivate=titleActivate;globalThis.__tart=()=>({fails:TART.fails,tried:TART.tried,logo:!!TART.logo,glow:!!TART.glow,vig:!!TART.vig,grad:!!TART.grad});globalThis.__titleItems=TITLE_ITEMS;globalThis.__tartReset=()=>{TART.tried=false;TART.fails=0;TART.logo=TART.glow=TART.vig=TART.grad=null;};
globalThis.__aimedBossShots=aimedBossShots;
globalThis.__radialBossShots=radialBossShots;
globalThis.__drawPlayer=drawPlayer;
globalThis.__buildSnap=buildSnap;
globalThis.__cam=cam;
globalThis.__setSeed=s=>setSeed(s);
globalThis.__customSeed=()=>CUSTOM_SEED; // P2-4 probe hooks: ?seed= state + text hashing
globalThis.__setCustomSeed=s=>{CUSTOM_SEED=(s>>>0)||0;};
globalThis.__seedText=s=>seedFromText(s);
globalThis.__daily=()=>dailyLoad();
globalThis.__ach=()=>({a:ACH,b:BEST});
globalThis.__rush=()=>rushLoad();
globalThis.__snd=SND;
globalThis.__music=music;
globalThis.__muted=()=>MUTED;
globalThis.__sndVol=sndVol; // P2-3 probe hook: effective per-channel gain (music|sfx -> 0..1)
globalThis.__toggleMute=toggleMute;
globalThis.__muteReload=muteLoad;
globalThis.__opts=()=>OPTS;
globalThis.__setOpt=(k,v)=>{OPTS[k]=v;optsSave();};globalThis.__optsRows=OPT_ROWS;globalThis.__optsGeo=()=>OPTS_GEO; // P1-5: geometry single-source for drawOpts + menuTap hit test
globalThis.__optsReload=optsLoad;
globalThis.__optsReset=()=>{_optsMem=null;try{localStorage.removeItem(OPTS_KEY);}catch(e){}Object.assign(OPTS,OPT_DEFAULTS);for(const k of Object.keys(OPTS))if(!(k in OPT_DEFAULTS))delete OPTS[k];};
globalThis.__pad=pollGamepad;
globalThis.__titleItems=()=>TITLE_ITEMS; // probe hook: title menu order for pad-navigation tests
globalThis.__keys=keys;
globalThis.__themeAt=themeAt;
globalThis.__hurt=(e,d,m,o)=>damageEnemy(e,d,m,o);
globalThis.__hitwall=hitWall;
globalThis.__haslos=hasLOS;
globalThis.__cards=CARDS;
globalThis.__xpcards=XP_CARDS;
globalThis.__xpneed=xpNeed;
globalThis.__pick=pickCards;
let mouseCard=-1;
function cardHit(e){
  const r=cvs.getBoundingClientRect();
  const x=(e.clientX-r.left)*VW/r.width, y=(e.clientY-r.top)*VH/r.height;
  if(G.state!=='cards')return -1;
  let hit=-1;
  (G.cardChoices||[]).forEach((cd,i)=>{
    if(Math.abs(x-(VW/2+(i-1)*230))<100&&y>VH/2-100&&y<VH/2+120)hit=i;
  });
  return hit;
}
cvs.addEventListener('mousemove',e=>{mouseCard=cardHit(e);});
cvs.addEventListener('click',e=>{const i=cardHit(e); if(i>=0)chooseCard(i);});
function drawCards(){
  ctx.fillStyle='rgba(8,6,14,.8)';ctx.fillRect(0,0,VW,VH);
  ctx.textAlign='center';
  ctx.fillStyle='#ffd85a';ctx.font='26px monospace';
  ctx.fillText(G.cardKind==='xp'?'LEVEL UP!  (kill #'+(G.player.xp)+')':'CHOOSE A BOON',VW/2,VH/2-150);
  ctx.__fsOff=bigOn(); // fixed-width cards: 1.45x names/descriptions would spill across neighbors
  (G.cardChoices||[]).forEach((cd,i)=>{
    const cx=VW/2+(i-1)*230, y=VH/2-100, w=200, h=220;
    const hov=mouseCard===i;
    ctx.fillStyle=hov?'#2a1e3e':'#1c1428';ctx.fillRect(cx-w/2,y,w,h);
    ctx.strokeStyle=hov?'#c8a8ff':'#8a6aba';ctx.lineWidth=hov?3:2;ctx.strokeRect(cx-w/2,y,w,h);
    ctx.fillStyle='#e8d8ff';ctx.font='15px monospace';
    ctx.fillText(cd.n,cx,y+46);
    ctx.fillStyle='#9a90a8';ctx.font='12px monospace';
    ctx.fillText(cd.d,cx,y+80);
    ctx.fillStyle='#ffd83a';ctx.font='20px monospace';
    ctx.fillText('['+(i+1)+']',cx,y+h-24);
  });
  ctx.fillStyle='#7a7090';ctx.font='13px monospace';
  ctx.fillText('press 1, 2 or 3',VW/2,VH/2+150);
  ctx.textAlign='left';ctx.font='18px monospace';
}
globalThis.__hs=()=>HS;
globalThis.__hsReload=hsLoad;
globalThis.__souls=()=>SOULS;
globalThis.__unlock=id=>!!UNLOCKS[id];
globalThis.__grantAch=id=>ach(id); // probe hook (unlock ladder v1): grant an achievement — drives deriveEarned like real play. NB: __ach is the ACH/BEST inspector
globalThis.__derive=()=>deriveEarned(); // probe hook: re-derive feat unlocks (idempotent)
globalThis.__setSouls=n=>{SOULS=n;soulsSave();};
globalThis.__buy=id=>buyUnlock(id);
globalThis.__metaReload=metaLoad;
globalThis.__theme=themeAt;
globalThis.__spawn=spawnEnemy;
globalThis.__milestoneBoss=lvl=>spawnMilestoneBoss(lvl); // P1-5 probe hook: milestone-boss spawn (hp scaling test)
globalThis.__hitboxRadii=()=>({players:PLAYER_HITBOX_RADII.slice(),enemies:Object.fromEntries(Object.entries(ETYPES).map(([type,e])=>[type,e.r]))});
globalThis.__metaReset=()=>{try{localStorage.removeItem(SOULS_KEY);localStorage.removeItem(UNLOCK_KEY);}catch(e){} delete _metaMem[SOULS_KEY]; delete _metaMem[UNLOCK_KEY]; SOULS=0; Object.keys(UNLOCKS).forEach(k=>{UNLOCKS[k]=false;});};
globalThis.__hsReset=()=>{ try{localStorage.removeItem(HS_KEY);}catch(e){} delete hsMem[HS_KEY]; hsLoad(); };
globalThis.__cfg=GAME_CFG; // probe hook: the tuning-constant table (P1-3 release versioning; grows with P1-5/P1-6)
globalThis.__pauseMenu=()=>({open:pauseMenuOpen(),sel:typeof G.pauseMenu==='number'?G.pauseMenu:-1,rows:pauseRows()}); // probe hook: pause menu state (P1-1)
globalThis.__pauseAction=pauseRowAction;
globalThis.__pauseGeo=PAUSE_GEO;
globalThis.__pauseRowAt=pauseRowAt;
/* ---------------- online co-op (Task 27) — host-authoritative over WS relay ----------------
   The relay is a dumb pipe: /r/<CODE>, first joiner=host, second=guest. Game-level protocol:
   guest→host: hello{v} | cls{n} | in{j,k,i,l,u} | card{i}   host→guest: welcome{v} | m{b64map} | s{snapshot}
   v1 rules: either socket dying ends the session; guest never simulates and never writes meta. */
const NETVER=1;
const CODE_CHARS='ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // no I/O/0/1 — voice-and-type safe
const NET={role:null,sock:null,code:'',url:'',buf:'',err:'',greeted:false,peerV:0,rtt:0,tLastIn:0,lastInS:'',snapT:0,lastMap:null,
  makeWs:u=>new WebSocket(u)};
function netUrl(){
  try{const q=new URLSearchParams(location.search).get('net');if(q)return q.replace(/\/+$/,'');}catch(e){}
  try{const s=storageGet('teltnaug_net_url');if(s)return s.replace(/\/+$/,'');}catch(e){}
  return 'wss://erickorth.com/teltnaug-ws';
}
function netCode(){let s='';for(let i=0;i<4;i++)s+=CODE_CHARS[Math.random()*CODE_CHARS.length|0];return s;}
function netSend(o){if(NET.sock&&NET.sock.readyState===1)NET.sock.send(JSON.stringify(o));}
function netTiles(e,s){ if(NET.role==='host'&&NET.peerV)netSend({t:'tl',e,s}); } // in-place map edits (doors, crumble, secrets) never retrigger the once-per-level map sync — broadcast tile deltas so the guest mirror opens them too
function netSendIn(){ // guest: stream own-control state up on change (P1 bindings — guest is P2 to the host)
  if(NET.role!=='guest'||!NET.peerV||G.state!=='play')return;
  const o={t:'in',
    mx:clamp((keys.ArrowRight||keys.d||keys.padR?1:0)-(keys.ArrowLeft||keys.a||keys.padL?1:0)+(keys.tx||0),-1,1),
    my:clamp((keys.ArrowDown||keys.s||keys.padD?1:0)-(keys.ArrowUp||keys.w||keys.padU?1:0)+(keys.ty||0),-1,1),
    atk:!!(keys[keySlot(OPTS.attack)]||keys[' ']||keys.padA||keys.tA)};
  if(NET.inEdgeBomb){o.bomb=1;NET.inEdgeBomb=0;} // one-shot edges: the host sees a 0→1 blip and detonates at P2
  if(NET.inEdgeDash){o.dash=1;NET.inEdgeDash=0;}
  const s=JSON.stringify(o);
  if(s!==NET.lastInS){NET.lastInS=s;NET.tLastIn=performance.now();netSend(o);}
}
function jsonish(v){ // deep clone to JSON-safe plain data (drops functions; typed arrays go their own route; floats clamped to 0.1 precision for bandwidth)
  if(v===null||typeof v!=='object')return typeof v==='function'?null:(typeof v==='number'?Math.round(v*10)/10:v);
  if(ArrayBuffer.isView(v))return null;
  if(Array.isArray(v))return v.map(jsonish);
  const r={};
  for(const k in v){const x=v[k];if(typeof x==='function')continue;r[k]=jsonish(x);}
  return r;
}
function b64e(u8){let s='';for(let i=0;i<u8.length;i++)s+=String.fromCharCode(u8[i]);return btoa(s);}
function b64d(b){const s=atob(b);const u=new Uint8Array(s.length);for(let i=0;i<s.length;i++)u[i]=s.charCodeAt(i);return u;}
function buildSnap(){ // host -> guest world state (map travels separately, once per level, via t:'m')
  return {t:'s',v:NETVER,st:G.state,lv:G.level,low:!!G.lowHp,
    pl:jsonish(G.players),en:jsonish(G.enemies),it:jsonish(G.items),pr:jsonish(G.projs),
    shop:G.state==='shop'?(G.shopStock||[]).map(s=>({it:{n:s.it.n,p:s.it.p,d:s.it.d},sold:!!s.sold})):null,
    rm:(G.rooms||[]).map(r=>({x:r.x,y:r.y,w:r.w,h:r.h,revealed:!!r.revealed})),
    tp:jsonish(G.traps||[]),cr:jsonish(G.crumbs||[]),
    card:G.cardChoices?{ch:jsonish(G.cardChoices),kind:G.cardKind,xp:G.xpP?G.players.indexOf(G.xpP):-1}:null,
    pend:jsonish(G.pending||null),rush:!!G.rushMode,daily:!!G.dailyMode,
    p2:!!G.player2&&G.player2.dead?1:0,
    sh:shake>0?Math.round(shake):0}; // relayed screen-shake peak (guest decays it in netTick)
}
function applySnap(s){ // guest: become a mirror of the host world; guest never simulates
  if(G.state==='netmenu'||G.state==='netjoin'||G.state==='netpick')return; // still in handshake screens
  G.state=s.st;G.level=s.lv;G.lowHp=!!s.low;
  G.players=s.pl;G.player=s.pl[0]||G.player;G.player2=s.pl.find(q=>q&&q!==s.pl[0]&&!q.ally)||null; // allies ride the roster; never mistake one for P2
  G.shopStock=Array.isArray(s.shop)?s.shop.map(v=>({it:{n:v.it.n,p:v.it.p,d:v.it.d},sold:!!v.sold})):null;
  G.enemies=s.en;G.items=s.it;G.projs=s.pr;G.traps=s.tp;G.crumbs=s.cr;G.rooms=s.rm;
  if(s.card){G.cardChoices=s.card.ch;G.cardKind=s.card.kind;G.xpP=s.card.xp>=0?G.players[s.card.xp]:null;}
  else{G.cardChoices=null;G.cardKind=null;G.xpP=null;}
  G.pending=s.pend;G.rushMode=!!s.rush;G.dailyMode=!!s.daily;
  G.parts=G.parts||[];G.floaters=G.floaters||[];
  if(s.st==='trans'&&!G.transT)G.transT=1.2; // guest-local transition animation
  if(Array.isArray(s.q))for(const k of s.q){try{SND[k]&&SND[k]();}catch(e){}} // replay host-fired gameplay SFX so the mirror world sounds alive
  if(s.sh>0)shake=Math.max(shake||0,s.sh*0.8); // relayed shake peak (decays locally in netTick)
  if(NET.tLastIn){NET.rtt=Math.min(9999,Math.round(performance.now()-NET.tLastIn));NET.tLastIn=0;} // in->s round trip
  NET.gotSnap=true;
}
function netTick(dt){ // per-frame online duty
  if(NET.role==='guest'&&shake>0)shake=Math.max(0,shake-dt*24); // guest skips update(), so decay relayed shake locally at the host's rate
  if(NET.role==='host'&&NET.peerV){
    if(G.map!==NET.lastMap){NET.lastMap=G.map;
      try{netSend({t:'m',b:b64e(G.map),lv:G.level});}catch(e){}
    }
    NET.snapT+=dt;
    if(NET.snapT>=0.05){NET.snapT=0;const s=buildSnap();if(SNDQ.length){s.q=SNDQ.slice(0,16);SNDQ.length=0;}netSend(s);}
  }
}
function netOpen(code,role){
  netClose();
  NET.err='';NET.role=role;NET.code=code;
  let sock;
  try{sock=NET.makeWs(NET.url+'/r/'+code);}
  catch(e){NET.err='could not connect';G.state='netmenu';return;}
  NET.sock=sock;
  sock.onmessage=ev=>{let m;try{m=JSON.parse(ev.data);}catch(e){return;}netMsg(m);};
  sock.onclose=()=>{if(NET.sock===sock)netDown();};
  sock.onerror=()=>{};
}
function netClose(){const s=NET.sock;NET.lastMap=null;NET.snapT=0;NET.gotSnap=false;NET.peerV=0;NET.greeted=false;if(!s)return; // SF-1: clear peer state on EVERY exit path (quit/leave/reconnect), not just netDown() — a stale peerV made later solo runs show the online pause menu
  NET.sock=null;NET.role=null;
  try{s.onmessage=null;s.onclose=null;s.onerror=null;s.close();}catch(e){}}
function netLeave(){netClose();NET.role=null;if(['netwait','netready','netmenu','netjoin'].includes(G.state))G.state='title';}
function netDown(){ // socket died — host drops the guest and keeps running solo; everyone else exits to title
  const hostMidRun=NET.role==='host'&&['play','trans','cards','shop','over','win'].includes(G.state);
  NET.err='connection lost';
  netClose();NET.role=null;NET.peerV=0;NET.greeted=false;NET.lastInS='';
  vIn.mx=vIn.my=0;vIn.atk=false;
  if(hostMidRun){
    if(G.player2){G.players=G.players.filter(q=>q!==G.player2);G.player2=null;}
    G.p2pick=false;G.pendingP2=false; // never leave the world frozen waiting on a dead guest
    if(G.floaters)floater('FRIEND LOST',G.player.x,G.player.y-40,'#ff8a7a');
    if(G.state==='netpick')G.state='netwait';
  }else if(['netwait','netready','netjoin','netmenu','netpick','play'].includes(G.state))G.state='title';
}
function netMsg(m){
  if(m.t==='room'){NET.role=m.role;NET.code=m.code;G.state='netwait';
    if(NET.role==='guest')netSend({t:'hello',v:NETVER});
  }
  else if(m.t==='hi'){NET.greeted=true; // relay: guest's socket arrived at the room
    if(NET.role==='host'){
      if(['play','trans'].includes(G.state)&&!G.player2){G.pendingP2=true;G.p2pick=true;netSend({t:'pickreq'});}
      else if(G.state==='netwait'){/* host will offer pick when the run starts */}
    }
  }
  else if(m.t==='hello'&&NET.role==='host'){
    if(m.v!==NETVER){netSend({t:'badv'});netDown();NET.err='peer version mismatch';}
    else{NET.peerV=m.v;NET.greeted=true;netSend({t:'welcome',v:NETVER});if(G.state==='netwait')G.state='netready';}
  }
  else if(m.t==='cls'&&NET.role==='host'&&NET.peerV&&G.p2pick){ // net guest chose a class
    const n=parseInt(m.n);
    if(n>=1&&n<=5){pickP2(n);netSend({t:'p2ok'});}
  }
  else if(m.t==='pickreq'&&NET.role==='guest'){G.state='netpick';SND.key();}
  else if(m.t==='p2ok'&&NET.role==='guest'){G.state='netwait';}
  else if(m.t==='pause'&&NET.role==='guest'&&NET.peerV)G.paused=!!m.paused;
  else if(m.t==='buy'&&NET.role==='host'&&NET.peerV&&G.state==='shop'){
    const i=Number(m.i);
    if(Number.isInteger(i)&&G.player2)buyShopItem(i,G.player2);
  }
  else if(m.t==='in'&&NET.role==='host'&&NET.peerV){ // guest control state (numbers arrive as sent: -1/0/1 + bools)
    vIn.mx=+m.mx||0;vIn.my=+m.my||0;vIn.atk=!!m.atk;
    if(m.bomb&&!NET.inBombPrev&&G.state==='play'&&!G.paused&&G.player2&&!G.player2.dead)bombAtPlayer(G.player2);
    if(m.dash&&!NET.inDashPrev&&G.state==='play'&&!G.paused&&G.player2&&!G.player2.dead&&G.player2.cls===2)elfDash(G.player2);
    NET.inBombPrev=!!m.bomb;NET.inDashPrev=!!m.dash; // edges, not levels: a held blip must not machine-gun bombs
  }
  else if(m.t==='card'&&NET.role==='host'&&NET.peerV&&G.state==='cards'){ // guest pick: honored only for the guest's own xp card
    const i=parseInt(m.i);
    if((i===0||i===1||i===2)&&G.cardKind==='xp'&&G.xpP===G.player2)chooseCard(i);
  }
  else if(m.t==='m'&&NET.role==='guest'&&NET.peerV){try{G.map=b64d(m.b);G.level=m.lv;}catch(e){}}
  else if(m.t==='tl'&&NET.role==='guest'&&NET.peerV){ // tile delta from host: doors opening / crumble collapse / secret walls — apply so the mirror world matches
    if(Array.isArray(m.e)&&G.map)for(const [i,v] of m.e){
      if(i>=0&&i<G.map.length&&Number.isInteger(v)){G.map[i]=v;if(G.dg&&G.dg.length===G.map.length)G.dg[i]=-1;}
    }
    if(m.s==='door'||m.s==='secret'){SND.door();shake=Math.max(shake||0,2);}
  }
  else if(m.t==='s'&&NET.role==='guest'&&NET.peerV&&m.v===NETVER){applySnap(m);}
  else if(m.t==='welcome'&&NET.role==='guest'){
    if(m.v!==NETVER){NET.err='host version mismatch';netDown();G.state='netmenu';}
    else NET.peerV=m.v; // handshake complete: guest may now stream control state
  }
  else if(m.t==='badv'){NET.err='version mismatch — both players need the same game version';netClose();NET.role=null;G.state='netmenu';}
  else if(m.t==='full'){NET.err='room is full';netClose();NET.role=null;G.state='netmenu';}
  else if(m.t==='dc'){netDown();}
}
function netScreen(lines){ctx.fillStyle='#050308';ctx.fillRect(0,0,VW,cvs.height);
  ctx.textAlign='center';ctx.font='bold 20px monospace';
  lines.forEach(l=>{ctx.fillStyle=l.c||'#e8d8b0';ctx.font=l.f||'bold 20px monospace';ctx.fillText(l.t,VW/2,l.y);});
  ctx.textAlign='left';}
function drawNetMenu(){netScreen([
  {t:'ONLINE CO-OP',c:'#7ad0ff',f:'bold 44px monospace',y:200},
  {t:'H  \u2014  HOST A GAME (share the room code)',y:300},
  {t:'J  \u2014  JOIN WITH A CODE',y:340},
  {t:menuTouchShown()?'TAP OUTSIDE TO GO BACK':'ESC BACK',c:'#a89878',y:420}, // touch has no ESC key — the chips' tap-outside contract says so
  ...(NET.err?[{t:'! '+NET.err,c:'#ff8a7a',y:470}]:[])]);}
function drawNetJoin(){netScreen([
  {t:'ENTER ROOM CODE',c:'#7ad0ff',f:'bold 32px monospace',y:220},
  {t:NET.buf.split('').join(' '),c:'#ffe28a',f:'bold 48px monospace',y:320},
  {t:TOUCH.on?'tap the keys below \u00b7 \u2715 cancels':'type 4 letters or digits \u00b7 ESC back',c:'#a89878',y:400}]);}
function drawNetPick(){netScreen([
  {t:'JOINING \u2014 CHOOSE YOUR CLASS',c:'#7ad0ff',f:'bold 32px monospace',y:190},
  ...CLASSES.map((c,i)=>({t:(i+1)+'  '+c.name,c:c.col||'#e8d8b0',f:'bold 24px monospace',y:260+i*40})),
  {t:'ESC declines',c:'#a89878',y:500}]);}
function drawNetReady(){netScreen([
  {t:'FRIEND CONNECTED \u2014 CHOOSE YOUR CLASS',c:'#8aff9a',f:'bold 30px monospace',y:190},
  ...CLASSES.map((c,i)=>({t:(i+1)+'  '+c.name,c:c.col||'#e8d8b0',f:'bold 24px monospace',y:260+i*40})),
  {t:'ESC cancels the room',c:'#a89878',y:500}]);}
function drawNetWait(){const host=NET.role==='host';
  netScreen([
  {t:host?'ROOM CODE':('JOINING '+NET.code),c:'#7ad0ff',f:'bold 28px monospace',y:210},
  {t:host?NET.code.split('').join(' '):'...',c:'#ffe28a',f:'bold 56px monospace',y:310},
  {t:host?'wait for your friend \u00b7 ESC cancels':'wait for the host \u00b7 ESC cancels',c:'#a89878',y:390},
  ...(NET.greeted&&host?[{t:'friend connected!',c:'#8aff9a',y:440}]:[])]);}

globalThis.__net=()=>NET;
globalThis.__tkey=()=>TKEY; // netjoin keypad geometry (touch code entry) — probes pin draw == hit-test
globalThis.__tentry=()=>TENTRY; // entry-screen keypad geometry (touch initials) — probes pin draw == hit-test
globalThis.__sndFire=k=>SND[k]&&SND[k](); // probe hook: fire a gameplay SFX through the relay wrapper (object export __snd already exists above)
globalThis.__sndTap=f=>{SNDTAP=f;}; // probe hook: observe every SFX played in this process
globalThis.__shake=()=>shake; // probe hook: read the screen-shake value
globalThis.__touchOn=()=>TOUCH.on; // probe hook: is the touch overlay engaged
globalThis.__optRows=OPT_ROWS; // probe hook: option row layout (touch taps map by row index)
try{ // phone-friendly co-op join: a ?join=CODE link pre-fills the 4-char code and connects on load (no keyboard needed)
  const tq=typeof location!=='undefined'&&new URLSearchParams(location.search).get('touch'); // ?touch=on|off debug override (not persisted)
  if(tq==='on'||tq==='off')OPTS.touch=tq;
  const tk=typeof location!=='undefined'&&new URLSearchParams(location.search).get('k'); // ?k=<key> debug: press a key shortly after load; ?t=1 simulates the first finger contact
  if(tk)setTimeout(()=>{try{onKeyDown({key:decodeURIComponent(tk),preventDefault(){}});}catch(e){}},700);
  if(typeof location!=='undefined'&&new URLSearchParams(location.search).get('t'))setTimeout(()=>{TOUCH.seen=true;TOUCH.on=bigOn();},650);
  const jm=typeof location!=='undefined'&&new URLSearchParams(location.search).get('join');
  if(jm&&/^[A-Za-z0-9]{1,4}$/.test(jm)){NET.buf=jm.toUpperCase();if(NET.buf.length===4){G.state='netjoin';NET.err='';NET.url=netUrl();netOpen(NET.buf,'guest');}}
  const sd=typeof location!=='undefined'&&new URLSearchParams(location.search).get('seed'); // P2-4: ?seed=4242 or ?seed=anytext — shared dungeon seed for every run this session
  if(sd)CUSTOM_SEED=seedFromText(sd);
}catch(e){}
globalThis.__bumpdoor=(dx,dy)=>bumpDoor(G.player,dx,dy); // probe hook: open doors through the real gameplay path
globalThis.__setNetFactory=f=>{NET.makeWs=f;};
globalThis.__netMsg=m=>netMsg(m);
globalThis.__build=lv=>{if(G.state==='title')G.player=newPlayer(0);buildLevel(lv,false);};
deriveEarned(); // unlock ladder v1: retro-derive feat unlocks from persisted achievements — MUST run after G/NET are declared (metaSet reads NET; a boot-time call next to metaLoad() TDZ-throws on saves that have earned unlocks)
/* ---- P2-5 PWA: register the service worker (cache-first shell -> offline play after one
   visit). Only on http(s) — file:// has no SW scope, and the headless probes stub no SW.
   Failures are silent by design: the worker is an enhancement, never a gate. */
try{
  if(typeof navigator!=='undefined'&&typeof location!=='undefined'&&/^https?:$/.test(location.protocol)&&'serviceWorker' in navigator){
    navigator.serviceWorker.register('sw.js').catch(()=>{});
  }
}catch(e){}
