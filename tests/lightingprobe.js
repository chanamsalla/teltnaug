// Phase 7 lighting & atmosphere probe. Pins the render-only contract:
//  - fallback safety (no offscreen canvas => lighting self-disables, never blank/crash)
//  - options wiring + persistence (LIGHTING row, default on, NOT an assist)
//  - cached-blob rendering: zero gradient creation after the warmup frame
//  - torch/lava light caches match the map exactly (Phase 5 envPropFrame placement, LAVA=4 tiles)
//  - player-local + boss environmental lights
//  - simulation invariance: daily-seeded twin runs with lighting on vs off are identical
//    (lighting never touches sim state, rand() consumption, collision, or the protocol)
//  - ambient theme particles: budgeted, skipped under reduced effects, removed with the toggle
//  - entity shadows: grounded / flying / underground variants
//  - readability pins: darkest theme ambient alpha capped, player light radius >= 110px
const store={};
global.localStorage={getItem:k=>store[k]??null,setItem:(k,v)=>{store[k]=String(v);},removeItem:k=>{delete store[k];}};
const H={},ops=[];
let createElementThrows=false;
function recCtx(canvas){
  const t={canvas};
  return new Proxy(t,{
    get(o,p){
      if(p==='canvas')return canvas;
      if(p==='measureText')return()=>({width:10});
      if(!(p in o))o[p]=(...a)=>{ops.push([p,a]);return {addColorStop(){},width:10};};
      return o[p];
    },
    set(o,p,v){
      if(p==='globalCompositeOperation'||p==='fillStyle'||p==='globalAlpha')ops.push(['set:'+p,[v]]);
      o[p]=v;return true;
    }
  });
}
const mainCvs={width:960,height:624,style:{},getContext:()=>mainCtx,addEventListener:(t,f)=>{H[t]=f;}};
const mainCtx=recCtx(mainCvs);
global.document={
  getElementById:()=>mainCvs,
  addEventListener:(t,f)=>{H[t]=f;},
  createElement:(tag)=>{
    if(createElementThrows)throw new Error('no offscreen canvas support');
    const c={width:0,height:0,style:{},getContext:()=>recCtx(c)};
    return c;
  }
};
global.window=global;global.addEventListener=(t,f)=>{H[t]=f;};
let rafCb=null;global.requestAnimationFrame=cb=>{rafCb=cb;return 1;};
require('./teltnaug.js');
const results=[];
const ok=(name,cond,detail)=>results.push((cond?'PASS':'FAIL')+' '+name+(detail?' — '+detail:''));
let t=0;const step=n=>{for(let i=0;i<n;i++){t+=16;const cb=rafCb;cb&&cb(t);}};
const down=k=>H.keydown({key:k,preventDefault(){}});
const S=()=>globalThis.__lightStats();

// --- A. fallback safety: run boots with createElement broken, lighting must self-disable ---
createElementThrows=true;
globalThis.__dbg().state='title';down('1');step(3);
const g=globalThis.__dbg(),p=g.player;
ok('missing offscreen canvas disables lighting without crashing',S().fails>=1&&S().on===false,'fails '+S().fails);
createElementThrows=false;
step(1);
ok('lighting recovers once canvas support exists',S().on===true&&S().fails>=1,'fails '+S().fails);
g.spawnT=9999; // freeze the room spawner for the determinism checks below

// --- B. options wiring ---
{
  const row=globalThis.__optsRows.find(r=>r.id==='lighting');
  ok('LIGHTING options row exists',!!row&&row.label==='LIGHTING');
  ok('LIGHTING defaults to on',globalThis.__opts().lighting===true);
  ok('LIGHTING is not an assist row',!!row&&!row.assist);
  globalThis.__setOpt('lighting',false);
  ok('LIGHTING persists to storage',/"lighting":false/.test(store.teltnaug_opts_v1||''),(store.teltnaug_opts_v1||'').slice(0,80));
  globalThis.__optsReload();
  ok('LIGHTING survives an options reload from storage',globalThis.__opts().lighting===false);
  globalThis.__setOpt('lighting',true);
  globalThis.__optsReload();
  step(1);
  ok('re-enabling restores the mask',S().on===true&&S().maskDraws===1);
}

// --- C. mask mechanics + cached gradients (no per-frame canvas/gradient allocation) ---
{
  const g0=S().gradients;
  ops.length=0;
  step(3);
  ok('darkness mask composites once per frame',S().on===true&&S().maskDraws===1);
  ok('zero gradient creation after warmup (cached blobs)',S().gradients===g0,'gradients '+g0+' -> '+S().gradients);
  const maskDraws=ops.filter(o=>o[0]==='drawImage'&&o[1][0]&&o[1][0].width===480);
  ok('mask buffer is the half-res 480px offscreen canvas',maskDraws.length>=1,'draws '+maskDraws.length);
  const comp=ops.filter(o=>o[0]==='set:globalCompositeOperation').map(o=>String(o[1][0]));
  ok('buffer punches lights with destination-out; glow pass is additive',comp.includes('destination-out')&&comp.includes('lighter'),comp.slice(0,4).join(','));
}

// --- D. torch/lava caches match the map exactly (guest-identical, no protocol change) ---
{
  const {torches,lava}=globalThis.__litCaches();
  const map=g.map,MW=64,MH=44,T=32; // tile constants pinned from source (const T=32, MW=64, MH=44)
  let expT=0,expL=0;
  for(let ty=0;ty<MH;ty++)for(let tx=0;tx<MW;tx++){
    const tile=map[ty*MW+tx];
    if(tile===0&&globalThis.__envPropFrame(tx,ty)===32)expT++; // F=0 floor, torch prop frame 32
    else if(tile===4)expL++; // LAVA=4
  }
  ok('torch light cache == envPropFrame torch props (Phase 5 placement)',torches.length===expT&&S().torches===expT,torches.length+' vs '+expT);
  ok('lava light cache == lava tiles',lava.length===expL,lava.length+' vs '+expL);
  ok('torch centers sit on floor tiles',torches.every(s=>map[Math.floor(s[1]/T)*MW+Math.floor(s[0]/T)]===0));
}

// --- E. player-local + boss environmental lights ---
{
  ok('every living player carries a local light',S().players===g.players.filter(q=>!q.dead).length,'players '+S().players);
  ok('player light radius stays readable (>=110px)',globalThis.__lightCfg.playerR>=110,String(globalThis.__lightCfg.playerR));
  g.hitStop=5;g.paused=true; // freeze the sim so the fake boss cannot act while we measure lights
  const fake={boss:true,bossKind:'cinder',type:'dragon',x:p.x+40,y:p.y,r:19,phase:1,hp:650,hpMax:650,col:'#ff6738'};
  g.enemies.push(fake);step(1);
  ok('boss carries an environmental light',S().bosses===1);
  fake.phase=2;step(1);
  ok('boss light survives a phase change',S().bosses===1);
  g.enemies.splice(g.enemies.indexOf(fake),1);step(1);
  ok('boss light gone when the boss dies',S().bosses===0);
  g.paused=false;g.hitStop=0;step(1);
}

// --- F. lighting never touches the simulation (daily-seeded twin runs) ---
{
  const run=lightOn=>{
    globalThis.__setOpt('lighting',lightOn);
    const d=globalThis.__dbg();d.dailyMode=true;d.state='title';
    down('1');step(3);
    const gg=globalThis.__dbg();
    gg.spawnT=9999;
    for(let i=0;i<90;i++)step(1);
    const r=v=>Math.round(v*100)/100;
    return JSON.stringify({p:[r(gg.player.x),r(gg.player.y)],e:gg.enemies.map(e=>[r(e.x),r(e.y),e.type]),n:gg.enemies.length});
  };
  const a=run(true),c=run(true),b=run(false);
  ok('daily sim is deterministic frame-to-frame (baseline)',a===c);
  ok('90 daily-seeded frames are identical with lighting on vs off',a===b,a===b?'':'\n  on : '+a.slice(0,200)+'\n  off: '+b.slice(0,200));
  globalThis.__setOpt('lighting',true);
}

// --- G. ambient theme particles ---
{
  step(1); // fresh frame with lighting on so ambient stats are current (section F left it off)
  ok('crypt dust spawns within budget (<=34)',S().ambient>0&&S().ambient<=34,'ambient '+S().ambient);
  globalThis.__setOpt('reducedfx',true);step(1);
  ok('reduced effects skip ambient haze but keep the mask',S().ambient===0&&S().on===true);
  globalThis.__setOpt('reducedfx',false);
  globalThis.__setOpt('lighting',false);step(1);
  ok('lighting off removes mask and ambient entirely',S().on===false&&S().maskDraws===0&&S().ambient===0);
  globalThis.__setOpt('lighting',true);step(1);
}

// --- H. entity shadows: grounded / flying / underground ---
{
  const cam=globalThis.__cam;
  const e={type:'skeleton',x:cam.x+100,y:cam.y+100,r:10};
  ops.length=0;
  globalThis.__drawEnemyShadow(e);
  const ell=ops.filter(o=>o[0]==='ellipse');
  const fill=ops.filter(o=>o[0]==='set:fillStyle').pop();
  ok('grounded enemy gets a soft oval shadow at .3 alpha',ell.length===1&&fill&&/rgba\(0,0,0,0?\.3\)/.test(String(fill[1][0])),ell.length===1?(fill&&String(fill[1][0])):'no ellipse');
  ops.length=0;
  globalThis.__drawEnemyShadow({type:'ghost',x:e.x,y:e.y,r:9});
  const ell2=ops.filter(o=>o[0]==='ellipse');
  const fill2=ops.filter(o=>o[0]==='set:fillStyle').pop();
  ok('flying enemy shadow is fainter and drops lower (altitude read)',ell2.length===1&&fill2&&/rgba\(0,0,0,0?\.16\)/.test(String(fill2[1][0]))&&ell2[0][1][1]>ell[0][1][1],'flyY '+(ell2[0]&&ell2[0][1][1])+' vs groundY '+ell[0][1][1]);
  ops.length=0;
  globalThis.__drawEnemyShadow({type:'burrower',x:e.x,y:e.y,r:10,burrow:true,grounded:false});
  ok('underground burrower draws no shadow',ops.filter(o=>o[0]==='ellipse').length===0);
}

// --- I. readability + theme coverage pins ---
{
  const tint=globalThis.__litTint;
  const names=[1,4,7,10,13].map(l=>globalThis.__themeAt(l).name);
  ok('every theme has an ambient tint entry',names.every(n=>Array.isArray(tint[n])),names.join(','));
  ok('darkest theme (ICE CRYPT) ambient alpha capped at .62',tint['ICE CRYPT'][3]<=.62,String(tint['ICE CRYPT'][3]));
  ok('all tints are partial (lit areas must read through)',names.every(n=>tint[n][3]>0&&tint[n][3]<1));
}

console.log(results.join('\n'));
console.log(results.every(r=>r.startsWith('PASS'))?'ALL_LIGHTING_TESTS_PASS':'LIGHTING_TESTS_FAILED');
if(!results.every(r=>r.startsWith('PASS')))process.exitCode=1;