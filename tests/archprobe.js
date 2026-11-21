// Enemy archetype regression probe (content breadth phase A).
// Pins: spawn gating, thief pilfer/flee/hoard, healer pulse + LOS block,
// sniper beam + LOS block (drain-accounted), burrower underground invuln + surface + kill.
const H={};
const canvas={width:960,height:624,style:{},getContext:()=>ctxP,addEventListener:(t,f)=>{H[t]=f;}};
const ctxP=new Proxy({canvas},{get(t,p){if(p==='canvas')return canvas;if(p==='measureText')return()=>({width:10});if(!(p in t))t[p]=(...a)=>({addColorStop(){},width:10});return t[p];},set(t,p,v){t[p]=v;return true;}});
global.document={getElementById:()=>canvas,addEventListener:(t,f)=>{H[t]=f;}};
global.window=global;global.addEventListener=(t,f)=>{H[t]=f;};
let rafCb=null;global.requestAnimationFrame=cb=>{rafCb=cb;return 1;};
let store={};global.localStorage={getItem:k=>store[k]??null,setItem:(k,v)=>{store[k]=String(v);},removeItem:k=>{delete store[k];}};
require('./teltnaug.js');
const G=()=>globalThis.__dbg();
let now=0;const step=n=>{for(let i=0;i<n;i++){now+=16;rafCb(now);}};
const results=[];
const ok=(name,cond,info)=>{results.push((cond?'PASS ':'FAIL ')+name+(info?' — '+info:''));};
const spawnFind=(pred,cap=800)=>{const g=G();for(let i=0;i<cap;i++){g.enemies=[];globalThis.__spawn();const e=g.enemies.find(pred);if(e)return e;}return null;};
// find a run of n horizontally-open tiles, return left tile coords
function openRow(n,yMin=4,yMax=60,xMin=4,xMax=60){
  const g=G();
  for(let y=yMin;y<yMax;y++)for(let x=xMin;x<xMax-n;x++){
    let all=true;for(let d=0;d<n;d++)if(g.map[y*64+x+d]!==0){all=false;break;}
    if(all)return{x,y};
  }
  return null;
}

globalThis.__setOpt('noboss',false);
step(2); // boot once so the frame callback is live

// 1) spawn gating: all four appear at L6; none at L3
{
  globalThis.__build(6);const g=G();g.spawnT=9e9;
  const seen={};for(let i=0;i<3000;i++){g.enemies=[];globalThis.__spawn();for(const e of g.enemies)seen[e.type]=(seen[e.type]||0)+1;}
  ok('L6 spawns all four archetypes',['thief','healer','sniper','burrower'].every(t=>seen[t]>0),
    ['thief','healer','sniper','burrower'].map(t=>t+'='+(seen[t]||0)).join(','));
  globalThis.__build(3);const g3=G();g3.spawnT=9e9;
  const seen3={};for(let i=0;i<3000;i++){g3.enemies=[];globalThis.__spawn();for(const e of g3.enemies)seen3[e.type]=(seen3[e.type]||0)+1;}
  ok('L3 spawns no archetypes',['thief','healer','sniper','burrower'].every(t=>!seen3[t]),
    ['thief','healer','sniper','burrower'].map(t=>t+'='+(seen3[t]||0)).join(','));
}
// 2) thief: steal on contact, flee, doubled hoard on death
{
  globalThis.__build(6);const g=G();g.spawnT=9e9;g.traps=[];g.player.gold=200;g.player.invuln=9999;
  const t=spawnFind(e=>e.pilfer);if(!t){ok('thief found',false);process.exit(1);}
  g.enemies=[t];t.x=g.player.x+10;t.y=g.player.y;
  step(3);
  ok('thief steals gold on contact',t.steal>0&&g.player.gold===200-t.steal,'steal='+t.steal+' gold='+g.player.gold);
  const d0=Math.hypot(t.x-g.player.x,t.y-g.player.y);
  step(45);
  const d1=Math.hypot(t.x-g.player.x,t.y-g.player.y);
  ok('thief flees after stealing',t.flee>0&&d1>d0+20,'flee='+t.flee.toFixed(1)+' dist '+d0.toFixed(0)+'→'+d1.toFixed(0));
  g.items=[];globalThis.__hurt(t,9999,0,{});
  const drop=g.items.filter(it=>it.type==='gold').reduce((s,it)=>s+it.v,0);
  ok('thief drops doubled hoard',drop>=t.steal*2,'drop='+drop+' steal*2='+(t.steal*2));
}
// 3) healer: pulse heals LOS ally; wall blocks
{
  globalThis.__build(6);const g=G();g.spawnT=9e9;g.traps=[];g.player.invuln=9999;
  const h=spawnFind(e=>e.heal);if(!h){ok('healer found',false);process.exit(1);}
  let ally=null;for(let i=0;i<300&&g.enemies.filter(e=>!e.heal).length===0;i++)globalThis.__spawn();
  ally=g.enemies.find(e=>!e.heal);
  g.enemies=[h,ally];
  const spot=openRow(8);if(!spot){ok('open row found',false);process.exit(1);}
  const X=spot.x*32+16,Y=spot.y*32+16;
  h.x=X;h.y=Y;ally.x=X+64;ally.y=Y; // open tiles between (same row)
  h.sc=0;ally.hp=10;
  const pinPair=n=>{for(let i=0;i<n;i++){h.x=X;h.y=Y;ally.x=X+64;ally.y=Y;g.enemies=[h,ally];g.spawnT=9e9;g.traps=[];step(1);}};
  pinPair(3);
  ok('healer pulse heals wounded ally',ally.hp>10&&ally.hp<=10+ally.hpMax*0.2,'hp 10→'+ally.hp.toFixed(1));
  g.map[spot.y*64+spot.x+1]=1;ally.hp=10;h.sc=0; // wall on the MID tile of the ray
  pinPair(3);
  ok('heal blocked by wall',ally.hp<=10.001,'hp='+ally.hp.toFixed(1));
}
// 4) sniper: beam hits through LOS; wall blocks (drain accounted)
{
  globalThis.__build(6);const g=G();g.spawnT=9e9;g.traps=[];
  const s=spawnFind(e=>e.beam);if(!s){ok('sniper found',false);process.exit(1);}
  const spot=openRow(10);if(!spot){ok('open row found',false);process.exit(1);}
  g.enemies=[s];
  const PY=spot.y*32+16,PX=spot.x*32+16;
  g.player.x=PX;g.player.y=PY;g.player.invuln=0;
  s.x=(spot.x+8)*32+16;s.y=PY;s.sc=0;s.charge=0;
  const pin=()=>{g.player.x=PX;g.player.y=PY;}; // hold position against beam knockback
  const pinStep=n=>{for(let i=0;i<n;i++){pin();g.enemies=[s];g.spawnT=9e9;g.projs=[];g.traps=[];step(1);}}; // suppress spawns, stray projectiles, and darts from mid-run room reveals
  const hp0=g.player.hp;pinStep(90);const lossOpen=hp0-g.player.hp; // beam + drain
  for(let x=spot.x+1;x<spot.x+8;x++)g.map[spot.y*64+x]=1;
  const hp1=g.player.hp;s.sc=0;s.charge=0;g.player.invuln=0;pinStep(90);const lossWall=hp1-g.player.hp; // drain only
  ok('sniper beam damages through LOS',lossOpen>lossWall+10,'open loss='+lossOpen.toFixed(1)+' wall loss='+lossWall.toFixed(1));
  ok('sniper beam blocked by wall',lossWall<3,'wall loss='+lossWall.toFixed(2));
}
// 5) burrower: unhittable underground, surfaces, killable
{
  globalThis.__build(6);const g=G();g.spawnT=9e9;g.traps=[];g.player.invuln=9999;
  const b=spawnFind(e=>e.burrow);if(!b){ok('burrower found',false);process.exit(1);}
  g.enemies=[b];b.x=g.player.x+300;b.y=g.player.y;
  const hp0=b.hp;globalThis.__hurt(b,9999,0,{});
  ok('burrower unhittable underground',b.hp===hp0&&g.enemies.includes(b),'hp='+b.hp);
  let n=0;while(!b.grounded&&n<400){step(1);n++;}
  ok('burrower surfaces',!!b.grounded,'after '+n+' frames');
  globalThis.__hurt(b,9999,0,{});
  ok('burrower killable when surfaced',!g.enemies.includes(b)||b.hp<=0,'hp='+b.hp);
}

console.log(results.join('\n'));
console.log(results.every(r=>r.startsWith('PASS'))?'ALL_ARCHETYPES_PASS':'ALL_ARCHETYPES_FAILED');
process.exit(results.every(r=>r.startsWith('PASS'))?0:1);
