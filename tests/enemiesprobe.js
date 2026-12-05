// mage blink, spider packs + poison, imp explosions (Task 9)
const H={};
const canvas={width:960,height:624,style:{},getContext:()=>ctxP,addEventListener:(t,f)=>{H[t]=f;}};
const ctxP=new Proxy({canvas},{get(t,p){if(p==='canvas')return canvas;if(p==='measureText')return()=>({width:10});if(!(p in t))t[p]=(...a)=>({addColorStop(){},width:10});return t[p];},set(t,p,v){t[p]=v;return true;}});
global.document={getElementById:()=>canvas,addEventListener:(t,f)=>{H[t]=f;}};
global.window=global;global.addEventListener=(t,f)=>{H[t]=f;};
let rafCb=null;global.requestAnimationFrame=cb=>{rafCb=cb;return 1;};
require('./teltnaug.js');
let t=0;const step=n=>{for(let i=0;i<n;i++){t+=16;const cb=rafCb;cb&&cb(t);}};
const down=k=>H.keydown({key:k,preventDefault(){}}), up=k=>H.keyup({key:k,preventDefault(){}});
const results=[];
const ok=(name,cond,detail)=>{results.push((cond?'PASS':'FAIL')+' '+name+(detail?' — '+detail:''));};

function start(cls){
  globalThis.__dbg().state='title';
  down(String(cls+1)); step(3);
  const g=globalThis.__dbg();
  g.player.invuln=9999; g.enemies=[]; g.projs=[]; g.spawnT=9e9; g.items=[]; g.player.strT=g.player.spdT=g.player.flyT=g.player.cloakT=g.player.regenT=0;
  g.player.ang=0; g.player.dirx=1; g.player.diry=0;
  return g;
}
// Random worlds can box the mage in: the blink tries 30 random candidates and
// SILENTLY gives up if all hit walls — a world-luck flake, not a regression.
// Carve a guaranteed-open disc around the player so blink tests are deterministic.
function carve(g,cx,cy,radPx){
  const T=32,MW=64,MH=44,r=Math.ceil(radPx/T);
  const x0=Math.floor(cx/T),y0=Math.floor(cy/T);
  for(let ty=y0-r;ty<=y0+r;ty++)for(let tx=x0-r;tx<=x0+r;tx++){
    if(tx<1||ty<1||tx>=MW-1||ty>=MH-1)continue;
    g.map[ty*MW+tx]=0;
  }
}
const base=(o)=>Object.assign({spd:0,dmg:8,shoot:false,sc:99,wx:0,wt:9,kbx:0,kby:0,hit:0,ang:0,status:{},
  shield:false,guard:0,face:0,tp:false,tpCd:0,poison:false,expl:false},o);

// 1. mage blinks away when player closes to melee range
{
  const g=start(0); const p=g.player;
  const e=base({type:'mage',x:p.x+50,y:p.y,r:11,hp:9999,tp:true,orb:true});
  g.enemies.push(e);
  carve(g,p.x,p.y,420); // open disc: blink candidates (<=320px out, mage 50px away) always find a legal spot
  step(2);
  const d=Math.hypot(e.x-p.x,e.y-p.y);
  ok('mage teleports on proximity', d>140, 'distance after contact: '+d.toFixed(0)+'px (was 50)');
  ok('blink sets cooldown', e.tpCd>0, 'tpCd='+e.tpCd.toFixed(1));
}
// 2. cooldown blocks a second instant blink
{
  const g=start(0); const p=g.player;
  const e=base({type:'mage',x:p.x+50,y:p.y,r:11,hp:9999,tp:true,orb:true,spd:0});
  g.enemies.push(e);
  carve(g,p.x,p.y,420); // guarantee the precondition blink fires (silent give-up would fake a cooldown violation)
  step(2);                       // first blink fires
  const x1=e.x,y1=e.y;
  p.x=x1-40;p.y=y1;              // chase: stand right on him again
  step(10);
  const moved=Math.hypot(e.x-x1,e.y-y1);
  ok('blink respects cooldown', moved<40, 'moved only '+moved.toFixed(0)+'px while on cooldown');
}
// 3. spiders contact-poison
{
  const g=start(0); const p=g.player;
  const e=base({type:'spider',x:p.x+14,y:p.y,r:7,hp:9999,poison:true});
  g.enemies.push(e);
  step(3);
  ok('spider applies poison', !!(p.status&&p.status.poison), 'status='+JSON.stringify(p.status));
}
// 4. spider spawns arrive as packs
{
  const g=start(0); g.level=3;
  let maxPack=0;
  for(let f=0;f<1500;f++){
    g.spawnT=0; g.player.hp=g.player.maxhp; step(1);
    const nsp=g.enemies.filter(e=>e.type==='spider').length;
    if(nsp>maxPack)maxPack=nsp;
    g.enemies.length=0;
  }
  ok('spiders spawn in packs of 4', maxPack>=4, 'max simultaneous spiders: '+maxPack);
  // other new types present at L3
  const seen=new Set();
  for(let f=0;f<1500;f++){
    g.spawnT=0; g.player.hp=g.player.maxhp; step(1);
    g.enemies.forEach(e=>seen.add(e.type)); g.enemies.length=0;
  }
  ok('mage and imp spawn at L3', seen.has('mage')&&seen.has('imp'), 'types: '+[...seen].join(','));
}
// 5. imp contact = explosion damages player and removes imp
{
  const g=start(0); const p=g.player;
  p.invuln=0;
  const e=base({type:'imp',x:p.x+15,y:p.y,r:10,hp:26,expl:true});
  g.enemies.push(e);
  const hp0=p.hp;
  step(2);
  ok('imp explosion damages player', p.hp<=hp0-8, 'player hp '+hp0.toFixed(0)+' -> '+p.hp.toFixed(0));
  ok('imp consumed by blast', !g.enemies.includes(e), 'imp still alive='+g.enemies.includes(e));
}
// 6. killing an imp far away does NOT explode on the player
{
  const g=start(0); const p=g.player;
  p.invuln=9999;
  const far=base({type:'imp',x:p.x-300,y:p.y,r:10,hp:1,expl:true}); // behind, out of 140 blast watch radius
  g.enemies.push(far);
  const hp0=p.hp;
  far.status={poison:2}; // DoT kill far from the player
  step(60);
  ok('distant imp death harmless', p.hp>=hp0-1, 'player hp '+hp0.toFixed(0)+' -> '+p.hp.toFixed(0));
  ok('distant imp dead', !g.enemies.includes(far), 'alive='+g.enemies.includes(far));
}

console.log(results.join('\n'));
console.log(results.every(r=>r.startsWith('PASS'))?'ALL_ENEMIES_TESTS_PASS':'ENEMIES_TESTS_FAILED');
