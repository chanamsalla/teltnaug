// status-effect framework probes (Task 0.2)
const H={};
const canvas={width:960,height:624,style:{},getContext:()=>ctxP,addEventListener:(t,f)=>{H[t]=f;}};
const ctxP=new Proxy({canvas},{get(t,p){if(p==='canvas')return canvas;if(p==='measureText')return()=>({width:10});if(!(p in t))t[p]=(...a)=>({addColorStop(){},width:10});return t[p];},set(t,p,v){t[p]=v;return true;}});
global.document={getElementById:()=>canvas,addEventListener:(t,f)=>{H[t]=f;}};
global.window=global;global.addEventListener=(t,f)=>{H[t]=f;};
let rafCb=null;global.requestAnimationFrame=cb=>{rafCb=cb;return 1;};
require('./gauntlet.js');
let t=0;const step=n=>{for(let i=0;i<n;i++){t+=16;const cb=rafCb;cb&&cb(t);}};
const down=k=>H.keydown({key:k,preventDefault(){}}), up=k=>H.keyup({key:k,preventDefault(){}});
const results=[];
const ok=(name,cond,detail)=>{results.push((cond?'PASS':'FAIL')+' '+name+(detail?' — '+detail:''));};

function start(cls){
  globalThis.__dbg().state='title';
  down(String(cls+1)); step(3);
  const g=globalThis.__dbg();
  g.player.strT=g.player.spdT=g.player.flyT=g.player.cloakT=g.player.regenT=0;
  run: for(let y=0;y<44;y++)for(let x=1;x<54;x++){
    let clear=true;
    for(let k=0;k<11;k++) if(g.map[y*64+x+k]!==0){clear=false;break;}
    if(clear){g.player.x=(x+1)*32+16;g.player.y=y*32+16;break run;}
  }
  g.player.invuln=9999; g.enemies=[]; g.projs=[];
  g.spawnT=9e9; // no spawns during probes
  g.player.ang=0; g.player.dirx=1; g.player.diry=0;
  return g;
}
function putEnemy(g,dx,dy,hp){ g.enemies.push({type:'skeleton',x:g.player.x+dx,y:g.player.y+dy,r:11,spd:0,dmg:0,hp:hp||999,shoot:false,sc:99,wx:0,wt:9,kbx:0,kby:0,hit:0,ang:0,status:{}}); return g.enemies[g.enemies.length-1]; }
const applyStatus=globalThis.__applyStatus||(k=>{ // game exposes via window? access through player obj methods instead
});

// game funcs are not global-exported; drive through the debug hook: reach applyStatus via eval inside module scope is not possible,
// so use the debug hook to set p.status directly and rely on STATUS_DEFS semantics (dps 4 poison, chill 0.65, curse 0.5)
function setStatus(g,key,dur){ g.player.status[key]=dur; }
function setEStatus(g,e,key,dur){ e.status[key]=dur; }

// ---- 1. poison drains hp at 4 dps on top of class drain ----
{
  const g=start(0);
  const p=g.player;
  p.hp=100000; p.maxhp=100000;
  const a0=p.hp; step(60); const drainLoss=a0-p.hp; // 1s of class drain (~16 frames*drain)
  p.hp=100000; setStatus(g,'poison',5);
  const b0=p.hp; step(60); const poisLoss=b0-p.hp;
  const extra=poisLoss-drainLoss;
  ok('poison ~4dps', Math.abs(extra-4)<0.5, 'extra loss over 1s: '+extra.toFixed(2));
}
// ---- 2. status timer expires and stops ----
{
  const g=start(0);
  const p=g.player; p.hp=100000; p.maxhp=100000;
  setStatus(g,'poison',0.3);
  step(70); // >0.3s
  ok('poison expires', !('poison'in p.status), JSON.stringify(p.status));
  const a0=p.hp; step(60); const drainOnly=a0-p.hp;
  const b0=p.hp; step(60); const after=b0-p.hp;
  ok('no ghost damage after expiry', Math.abs(drainOnly-after)<0.01, drainOnly.toFixed(2)+' vs '+after.toFixed(2));
}
// ---- 3. chill slows movement ~0.65x ----
{
  const g=start(0);
  const p=g.player;
  const x0=p.x; down('ArrowRight'); step(20); up('ArrowRight');
  const base=p.x-x0;
  setStatus(g,'chill',5);
  p.x=x0; // re-walk from the SAME spot (the base walk may have run out of room)
  const x1=p.x; down('ArrowRight'); step(20); up('ArrowRight');
  const chilled=p.x-x1;
  const r=chilled/base;
  ok('chill ~0.65x speed', Math.abs(r-0.65)<0.08, 'ratio '+r.toFixed(3));
}
// ---- 4. curse halves melee damage dealt ----
{
  const g=start(0);
  const e=putEnemy(g,28,0,99999);
  const g0=e.hp; globalThis.__dbg().player.atkT=0; down(' '); step(2); up(' ');
  const baseDmg=g0-e.hp;
  e.hp=99999; setStatus(g,'curse',5);
  g.player.atkT=0; down(' '); step(2); up(' ');
  const cursedDmg=99999-e.hp;
  const r=cursedDmg/baseDmg;
  ok('curse ~0.5x damage', Math.abs(r-0.5)<0.02, 'ratio '+r.toFixed(3)+' ('+baseDmg+' -> '+cursedDmg+')');
}
// ---- 5. enemy poison DoT kills and runs death handling ----
{
  const g=start(0);
  const e=putEnemy(g,200,0,5);
  setEStatus(g,e,'poison',2);
  step(100); // 4dps*2s = 8 > 5hp, dies within ~1.25s
  ok('poisoned enemy dies', !g.enemies.includes(e), 'enemies left '+g.enemies.length);
}

console.log(results.join('\n'));
console.log(results.every(r=>r.startsWith('PASS'))?'ALL_STATUS_TESTS_PASS':'STATUS_TESTS_FAILED');
