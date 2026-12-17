// Options screen: remaps, assists, persistence, score flag (Task 21)
const H={};
const canvas={width:960,height:624,style:{},getContext:()=>ctxP,addEventListener:(t,f)=>{H[t]=f;}};
const ctxP=new Proxy({canvas},{get(t,p){if(p==='canvas')return canvas;if(p==='measureText')return()=>({width:10});if(!(p in t))t[p]=(...a)=>({addColorStop(){},width:10});return t[p];},set(t,p,v){t[p]=v;return true;}});
global.document={getElementById:()=>canvas,addEventListener:(t,f)=>{H[t]=f;}};
global.window=global;global.addEventListener=(t,f)=>{H[t]=f;};
let rafCb=null;global.requestAnimationFrame=cb=>{rafCb=cb;return 1;};
let store={};
global.localStorage={getItem:k=>store[k]??null,setItem:(k,v)=>{store[k]=String(v);},removeItem:k=>{delete store[k];}};
require('./teltnaug.js');
let t=0;const step=n=>{for(let i=0;i<n;i++){t+=16;const cb=rafCb;cb&&cb(t);}};
const down=k=>H.keydown({key:k,preventDefault(){}}), up=k=>H.keyup({key:k,preventDefault(){}});
const results=[];
const ok=(name,cond,detail)=>{results.push((cond?'PASS':'FAIL')+' '+name+(detail?' — '+detail:''));};
const O=globalThis.__opts;
const start=cls=>{globalThis.__setOpt('tutorialSeen',true);globalThis.__dbg().state='title';down(String(cls+1));step(3);const g=globalThis.__dbg();g.player.invuln=9999;g.spawnT=9e9;g.enemies=[];return g;}; // P2-6: probes model experienced players — skip the one-time first-run overlay (tutorialprobe.js owns that path)

// 1. O opens options from title; ESC backs out
{
  globalThis.__optsReset();
  globalThis.__dbg().state='title'; step(2);
  down('o'); up('o');
  ok('O opens options', globalThis.__dbg().state==='opts', 'state='+globalThis.__dbg().state);
  down('Escape'); up('Escape');
  ok('ESC leaves options', globalThis.__dbg().state==='title', 'state='+globalThis.__dbg().state);
}
// 2. toggling an assist works and persists
{
  globalThis.__dbg().state='title'; down('o'); up('o');
  for(let i=0;i<3;i++){down('ArrowDown');up('ArrowDown');} // attack->dash->pause->drain
  down('Enter'); up('Enter');
  ok('drain assist toggles ON via menu', O().drain===true, JSON.stringify(O()));
  down('Enter'); up('Enter'); // back OFF? no — second Enter toggles again; verify OFF then re-ON
  ok('toggles back OFF', O().drain===false, JSON.stringify(O()));
  down('Enter'); up('Enter');
  globalThis.__optsReload();
  ok('assist persists across reload', O().drain===true, JSON.stringify(O()));
  down('Escape'); up('Escape');
}
// 3. half-drain assist actually halves hp loss
{
  let g=start(0);
  globalThis.__setOpt('drain',false);
  let h0=g.player.hp; step(300); const lost0=h0-g.player.hp;
  g=start(0);
  globalThis.__setOpt('drain',true);
  h0=g.player.hp; step(300); const lost1=h0-g.player.hp;
  const ratio=lost1/Math.max(0.001,lost0);
  ok('half drain halves loss', ratio>0.4&&ratio<0.6, 'ratio='+ratio.toFixed(3));
  globalThis.__setOpt('drain',false);
}
// 4. gentle spawn slows the respawn timer
{
  let g=start(0);
  g.spawnT=0; step(1); const t0=g.spawnT;
  g=start(0); globalThis.__setOpt('gentle',true);
  g.spawnT=0; step(1); const t1=g.spawnT;
  ok('gentle spawn x1.6 interval', Math.abs(t1-t0*1.6)<0.01, t0+' -> '+t1);
  globalThis.__setOpt('gentle',false);
}
// 5. no-boss assist skips milestone and final bosses
{
  globalThis.__setOpt('noboss',true);
  globalThis.__dbg().state='title'; globalThis.__build(5);
  let g=globalThis.__dbg();
  const noMini=!g.enemies.some(e=>e.boss);
  globalThis.__dbg().state='title'; globalThis.__build(25);
  g=globalThis.__dbg();
  ok('noboss skips miniboss and sabbra', noMini&&!g.enemies.some(e=>e.final), 'miniboss ok:'+noMini+' sabbra:'+!!g.enemies.find(e=>e.final));
  globalThis.__setOpt('noboss',false);
  globalThis.__dbg().state='title'; globalThis.__build(25);
  g=globalThis.__dbg();
  ok('bosses return when assist off', !!g.enemies.find(e=>e.final), '');
}
// 6. remapping attack: j attacks, space no longer does
{
  globalThis.__dbg().state='title'; down('o'); up('o');
  down('Enter'); up('Enter'); // capture attack
  ok('capture mode engaged', globalThis.__dbg().optCap===true, 'optCap='+globalThis.__dbg().optCap);
  down('j'); up('j');
  ok('attack rebound to j', O().attack==='j', 'attack='+O().attack);
  down('Escape'); up('Escape'); // leave opts
  const g=start(0);
  g.player.atkT=0; down('j'); step(1);
  const attackedJ=g.player.atkT>0;
  up('j');
  g.player.atkT=0; step(1);
  down(' '); step(1);
  const attackedSpace=g.player.atkT>0;
  up(' ');
  ok('rebound key attacks', attackedJ, 'j atk='+attackedJ);
  ok('old key inert', !attackedSpace, 'space atk='+attackedSpace);
  // restore
  globalThis.__optsReset();
}
// 7. assists multiply the submitted hiscore x0.6 and flag it with a=1
{
  globalThis.__optsReset();
  globalThis.__setOpt('drain',true);
  const g=start(0);
  g.player.gold=1000; g.player.lives=-1;
  // trigger the death banking path directly
  killPlayerSafe(g);
  function killPlayerSafe(){
    g.player.lives=0; g.player.hp=1;
    // drain to death: no invuln, big drain via direct call is easiest via __hurt on player? use killPlayer via poison instead:
    g.player.invuln=0; g.player.hp=1; g.projs.push({x:g.player.x,y:g.player.y,vx:0,vy:0,dmg:999,kind:'dark',life:0.1,from:'e'});
    step(3);
  }
  ok('assist death reaches entry', g.state==='entry', 'state='+g.state);
  down('Enter'); up('Enter');
  const row=globalThis.__hs().find(e=>e.a===1);
  ok('assist hiscore = 60% score', !!row&&row.s===600, 'row='+JSON.stringify(row));
  globalThis.__optsReset();
}
// 8. malformed persisted options fall back to safe defaults
{
  globalThis.__optsReset();
  globalThis.__setOpt('drain',true);
  const key=Object.keys(store).find(k=>store[k].includes('"drain"'));
  store[key]=JSON.stringify({attack:null,dash:42,pause:false,drain:'yes',gentle:1,noboss:null,extra:'ignored'});
  globalThis.__optsReload();
  ok('invalid bindings fall back to defaults', O().attack===' '&&O().dash==='Shift'&&O().pause==='p', JSON.stringify(O()));
  ok('invalid assist flags fall back to defaults', O().drain===false&&O().gentle===false&&O().noboss===false, JSON.stringify(O()));
  ok('unknown persisted options are ignored', !Object.prototype.hasOwnProperty.call(O(),'extra'), JSON.stringify(O()));
  let inputSafe=true;
  try{start(0);down('x');up('x');}catch(e){inputSafe=false;}
  ok('invalid saved bindings cannot break input', inputSafe, JSON.stringify(O()));
  globalThis.__optsReset();
}
console.log(results.join('\n'));
console.log(results.every(r=>r.startsWith('PASS'))?'ALL_OPTS_TESTS_PASS':'OPTS_TESTS_FAILED');
