// doorprobe.js — online tile-delta sync: in-place map edits (door open, crumble, secret wall)
// must reach the guest mirror, since the map itself only syncs once per level.
const H={};
const MOCK={last:null};
const canvas={width:960,height:624,style:{},getContext:()=>ctxP,addEventListener:()=>{}};
const ctxP=new Proxy({canvas},{get(t,p){if(p==='canvas')return canvas;if(p==='measureText')return()=>({width:10});if(!(p in t))t[p]=(...a)=>({addColorStop(){},width:10});return t[p];},set(t,p,v){t[p]=v;return true;}});
global.document={getElementById:()=>canvas,addEventListener:()=>{}};
global.window=global;global.addEventListener=(t,f)=>{H[t]=f;};
let rafCb=null;global.requestAnimationFrame=cb=>{rafCb=cb;return 1;};
let store={};
global.localStorage={getItem:k=>store[k]??null,setItem:(k,v)=>{store[k]=String(v);},removeItem:k=>{delete store[k];}};
require('./teltnaug.js');
const g=()=>globalThis.__dbg(), N=()=>globalThis.__net();
const results=[];
const ok=(name,cond,detail)=>results.push((cond?'PASS':'FAIL')+' '+name+(detail?' — '+detail:''));
let t=0;const frame=()=>{t+=16;rafCb(t);};
globalThis.__setNetFactory(url=>({url,readyState:1,send(){},close(){}}));
// no real connect happens in-probes: inject the mock socket so netSend lands somewhere countable
const SENT=[];
N().sock={readyState:1,send(d){SENT.push(JSON.parse(d));},close(){}};
const tlSent=()=>SENT.filter(m=>m.t==='tl');

// world with host+peer connected
globalThis.__build(3);
const G=g(); G.state='play'; G.spawnT=9e9; G.enemies=[];
N().role='host'; N().peerV=1;

// find a plain DOOR tile with an open tile behind it to stand on
function findTile(val){
  for(let y=1;y<44;y++)for(let x=1;x<62;x++){
    if(G.map[y*64+x]===val)return {x,y};
  }
  return null;
}
function standBehind(tile){ // pick the open neighbor tile to stand on; returns [sx,sy,adx,ady] where (adx,ady) points FROM stand TOWARD the door
  for(const [dx,dy] of [[-1,0],[1,0],[0,-1],[0,1]]){
    if(G.map[(tile.y+dy)*64+tile.x+dx]===0)return [tile.x+dx,tile.y+dy,-dx,-dy];
  }
  return null;
}
// 1) host opens a plain door -> tile becomes floor AND a 'tl' delta goes out
{
  const d=findTile(2);const sp=d&&standBehind(d);
  ok('plain door exists with standing spot',!!sp,d?'':'no usable door tile');
  if(sp){
    const [sx,sy,adx,ady]=sp;
    G.enemies=[]; G.player.x=sx*32+16+adx*10; G.player.y=sy*32+16+ady*10; // hug the door face so the bump lands on its tile
    globalThis.__bumpdoor(adx,ady);
    ok('door tile opens on host',G.map[d.y*64+d.x]===0,'tile='+G.map[d.y*64+d.x]);
    const tl=tlSent();
    ok('tile delta broadcast to guest',tl.length===1&&tl[0].e&&tl[0].e.some(([i,v])=>i===d.y*64+d.x&&v===0)&&tl[0].s==='door',JSON.stringify(tl[0]||{}));
  }
}
// 2) locked door with a key -> opens + delta; without key -> neither
{
  const d=findTile(3);const sp=d&&standBehind(d);
  ok('locked door exists',!!d,'');
  if(sp){
    const [sx,sy,adx,ady]=sp;
    G.player.keys=0;
    G.player.x=sx*32+16+adx*10; G.player.y=sy*32+16+ady*10;
    for(let i=0;i<20;i++)frame(); // clear bump cooldown
    const n0=tlSent().length;
    globalThis.__bumpdoor(adx,ady);
    ok('locked door stays shut without key',G.map[d.y*64+d.x]===3&&tlSent().length===n0,'tile='+G.map[d.y*64+d.x]);
    for(let i=0;i<20;i++)frame();
    G.enemies=[]; G.player.keys=1; G.player.x=sx*32+16+adx*10; G.player.y=sy*32+16+ady*10;
    globalThis.__bumpdoor(adx,ady);
    ok('key unlocks door + delta sent',G.map[d.y*64+d.x]===0&&tlSent().length===n0+1,'tile='+G.map[d.y*64+d.x]+' msgs='+(tlSent().length-n0));
  }
}
// 3) guest applies deltas; junk entries ignored without throwing
{
  N().role='guest';
  G.map[100]=3;
  let threw=false;
  try{ globalThis.__netMsg({t:'tl',e:[[100,0],[999999,0],[-4,0],[7,1.5]],s:'door'}); }catch(e){threw=true;}
  ok('guest applies door delta',G.map[100]===0&&!threw,'tile='+G.map[100]+' threw='+threw);
  ok('guest ignores out-of-range/junk entries',G.map[7]!==1.5,'tile7='+G.map[7]);
  N().peerV=0;
  const before=[...G.map];
  globalThis.__netMsg({t:'tl',e:[[101,0]],s:'door'}); // peer gone: must not mutate
  ok('no peer: deltas dropped',G.map[101]===before[101],'');
  N().peerV=1;
}
// 4) host WITHOUT peer: doors still open locally, nothing broadcast
{
  N().role='host'; N().peerV=0;
  const d=findTile(2);const sp=d&&standBehind(d);
  if(sp){
    const [sx,sy,adx,ady]=sp;
    for(let i=0;i<20;i++)frame();
    G.enemies=[]; G.player.x=sx*32+16+adx*10; G.player.y=sy*32+16+ady*10;
    const n0=SENT.length;
    globalThis.__bumpdoor(adx,ady);
    ok('solo host: door opens, no net traffic',G.map[d.y*64+d.x]===0&&SENT.length===n0,'tile='+G.map[d.y*64+d.x]);
  } else ok('solo host: door opens, no net traffic',false,'no door found');
}
console.log(results.join('\n'));
console.log(results.every(r=>r.startsWith('PASS'))?'ALL_DOOR_PASS':'ALL_DOOR_FAILED');
process.exit(results.every(r=>r.startsWith('PASS'))?0:1);
