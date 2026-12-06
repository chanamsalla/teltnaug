// Biome regression probe: Ice Crypt & Toxic Fen.
// Pins: 5-theme cycle order, hazard scattering per theme, ICE slide momentum, POIS DoT.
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
function openRow(n,yMin=4,yMax=60,xMin=4,xMax=60){
  const g=G();
  for(let y=yMin;y<yMax;y++)for(let x=xMin;x<xMax-n;x++){
    let all=true;for(let d=0;d<n;d++)if(g.map[y*64+x+d]!==0){all=false;break;}
    if(all)return{x,y};
  }
  return null;
}
globalThis.__setOpt('noboss',false);
step(2);

// 1) theme cycle: 5 themes; L10 = ICE CRYPT, L13 = TOXIC FEN, L16 wraps to CRYPT
{
  const t=globalThis.__themeAt;
  ok('theme cycle: L1=CRYPT,L4=CATACOMBS,L7=LAIR',
    t(1).name==='CRYPT'&&t(4).name==='CATACOMBS'&&t(7).name==="DRAGON'S LAIR",
    [t(1).name,t(4).name,t(7).name].join(','));
  ok('theme cycle: L10=ICE CRYPT, L13=TOXIC FEN', t(10).name==='ICE CRYPT'&&t(13).name==='TOXIC FEN', t(10).name+'|'+t(13).name);
  ok('theme cycle: L16 wraps to CRYPT', t(16).name==='CRYPT', t(16).name);
}
// 2) hazard scattering: ICE in ice biome, POIS in fen, none in plain crypt
{
  const cnt=v=>{let n=0;for(const x of G().map)if(x===v)n++;return n;}; // buildLevel REPLACES G.map — always re-read
  globalThis.__build(10);
  ok('L10 scatters ICE tiles',cnt(7)>0,'count='+cnt(7));
  globalThis.__build(13);
  ok('L13 scatters POIS tiles',cnt(8)>0,'count='+cnt(8));
  globalThis.__build(14); // cannot ascend: probe walks down — 14 is fen too, then clear check on a fresh run at L16=CRYPT
  const fenAgain=cnt(8);
  globalThis.__build(16); // CRYPT (wrapped) — no ice/poison
  ok('CRYPT (wrapped, L16) has no ice/poison',cnt(7)+cnt(8)===0,'count='+(cnt(7)+cnt(8)));
  if(!(fenAgain>=0))process.exit(1); // keep fenAgain referenced
}
// 3) ICE slide: release input on ICE keeps motion; on stone stops dead
{
  globalThis.__build(10);const g=G();g.traps=[];g.spawnT=9e9;g.player.invuln=9999;
  const spot=openRow(10);if(!spot){ok('open row found',false);process.exit(1);}
  const X=spot.x*32+16,Y=spot.y*32+16;
  const run=(tile)=>{
    g.teleRooms=null; // no twin pads: a sliding hero must never blink mid-measurement
    for(let d=0;d<8;d++)g.map[spot.y*64+spot.x+d]=tile;
    g.player.x=X;g.player.y=Y;g.player.slx=0;g.player.sly=0;
    globalThis.__keys['ArrowRight']=true;
    const hold=n=>{for(let i=0;i<n;i++){g.enemies=[];g.spawnT=9e9;g.traps=[];g.items=g.items.filter(it=>it.type!=='tpad');g.player.y=Y;step(1);}};
    hold(30);                       // build speed
    globalThis.__keys['ArrowRight']=false;
    const x0=g.player.x;hold(30);   // coast or stop
    return g.player.x-x0;
  };
  const slide=run(7), grip=run(0);
  ok('ICE glide carries after release',slide>25,'slide='+slide.toFixed(1)+'px grip='+grip.toFixed(1)+'px');
  ok('stone stops immediately',grip<5,'grip='+grip.toFixed(1)+'px');
}
// 4) POIS DoT: standing in poison bleeds hp beyond drain; stone does not
{
  globalThis.__build(13);const g=G();g.traps=[];g.spawnT=9e9;g.player.invuln=9999;
  const spot=openRow(4);if(!spot){ok('open row found',false);process.exit(1);}
  const X=spot.x*32+16,Y=spot.y*32+16;
  const run=(tile)=>{
    for(let d=0;d<4;d++)g.map[spot.y*64+spot.x+d]=tile;
    // 2026-12-06 flake hardening: __build uses UNSSEEDED Math.random, so the layout differs every
    // process and openRow() only checks map tiles — a heart pickup or tpad landing on the pinned
    // spot heals/teleports the player mid-measurement (seen once in-suite: poisLoss=-6.0). Items
    // are irrelevant to a DoT measurement, so clear them every frame like enemies/projs/traps.
    g.player.x=X;g.player.y=Y;g.player.hp=120;g.player.dotAcc=0;
    const hp0=g.player.hp;
    for(let i=0;i<120;i++){g.enemies=[];g.spawnT=9e9;g.projs=[];g.traps=[];g.items=[];step(1);g.player.x=X;g.player.y=Y;}
    return hp0-g.player.hp;
  };
  const poisLoss=run(8), safeLoss=run(0);
  ok('POIS damages over time',poisLoss>safeLoss+5,'pois='+poisLoss.toFixed(1)+' safe='+safeLoss.toFixed(1));
  ok('stone has no poison damage',safeLoss<6,'loss='+safeLoss.toFixed(1));
}
console.log(results.join('\n'));
console.log(results.every(r=>r.startsWith('PASS'))?'ALL_BIOMES_PASS':'ALL_BIOMES_FAILED');
process.exit(results.every(r=>r.startsWith('PASS'))?0:1);
