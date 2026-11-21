// Cage Knight NPC regression probe (content breadth phase D).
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
function prep(lv){
  globalThis.__dbg().state='title';
  globalThis.__build(lv);
  const g=G();
  g.state='play';g.paused=false;g.spawnT=1e9;g.enemies=[];g.traps=[];g.projs=[];g.parts=[];
  return g;
}
function dummy(x,y,dmg,hp){
  return {type:'skeleton',x,y,r:11,spd:0,dmg,hp,hpMax:hp||9999,shoot:false,sc:99,wx:0,wt:9e9,kbx:0,kby:0,hit:0,ang:0,status:{}};
}
// 1) cage gating: none below L4, one from L4
{
  const g3=prep(3);
  ok('no cage below level 4',!g3.cage,'L3 cage='+!!g3.cage);
  let allHave=true;
  for(const lv of [4,5,6,7]){const g=prep(lv);if(!g.cage||g.cage.free)allHave=false;}
  ok('cage on every level from L4',allHave);
}
// 2) hold-E channel frees the knight and recruits him
{
  const g=prep(5);
  g.player.x=g.cage.x+20;g.player.y=g.cage.y;
  globalThis.__keys.e=true;step(40); // 0.66s: not yet
  const midAlly=g.players.find(q=>q.ally);
  globalThis.__keys.e=false;step(5);
  const partial=g.players.find(q=>q.ally);
  globalThis.__keys.e=true;step(75);globalThis.__keys.e=false; // resume past the 1s mark
  const ally=g.players.find(q=>q.ally);
  ok('channel is progressive (no free under 1s hold)',!midAlly&&!partial,'');
  ok('hold E 1s frees the cage knight',!g.cage&&!!ally&&ally.hp===60,'ally='+(!!ally));
}
// 3) ally swings at an adjacent enemy
{
  const g=prep(5);
  g.player.x=g.cage.x;g.player.y=g.cage.y;
  globalThis.__keys.e=true;step(70);globalThis.__keys.e=false;
  const ally=g.players.find(q=>q.ally);
  const e=dummy(ally.x+28,ally.y,0,100);
  g.enemies=[e];step(60);
  ok('ally damages adjacent enemy within 1s',e.hp<100,'enemy hp='+e.hp);
}
// 4) enemies target the ally (contact damage lands on him, hero far away)
{
  const g=prep(5);
  g.player.x=g.cage.x;g.player.y=g.cage.y;
  globalThis.__keys.e=true;step(70);globalThis.__keys.e=false;
  const ally=g.players.find(q=>q.ally);
  g.player.x=ally.x+500; // hero out of reach
  const e=dummy(ally.x+14,ally.y,12,99999);
  g.enemies=[e];ally.invuln=0;e.sc=99; // keep the dummy passive so contact is the only channel
  step(40);
  ok('enemy contact damages the ally',ally.hp<60,'ally hp='+ally.hp);
}
// 5) ally death: leaves the roster with a 15g funeral gift
{
  const g=prep(5);
  g.player.x=g.cage.x;g.player.y=g.cage.y;
  globalThis.__keys.e=true;step(70);globalThis.__keys.e=false;
  const ally=g.players.find(q=>q.ally);
  ally.hp=5;ally.invuln=0;
  const e=dummy(ally.x+14,ally.y,12,99999);
  g.enemies=[e];
  for(let i=0;i<60&&g.players.includes(ally);i++)step(1);
  const gold=g.items.find(it=>it.type==='gold'&&it.v===15);
  ok('mortal ally dies and drops 15g',!g.players.includes(ally)&&!!gold,'gold='+(!!gold));
}
// 6) the knight carries no loot
{
  const g=prep(5);
  g.player.x=g.cage.x;g.player.y=g.cage.y;
  globalThis.__keys.e=true;step(70);globalThis.__keys.e=false;
  const ally=g.players.find(q=>q.ally);
  g.items.push({x:ally.x,y:ally.y,type:'gold',v:50});
  g.player.x=ally.x+500;
  step(30);
  ok('ally does not pick up items',g.items.some(it=>it.type==='gold'&&it.v===50),'gold still on floor');
}
// 7) level rebuild: ally gone, fresh cage waiting
{
  const g=prep(5);
  g.player.x=g.cage.x;g.player.y=g.cage.y;
  globalThis.__keys.e=true;step(70);globalThis.__keys.e=false;
  globalThis.__build(6); // descend: fresh level, no carried ally, new cage
  ok('ally gone after level rebuild',!G().players.some(q=>q.ally)&&!!G().cage,'');
}
console.log(results.join('\n'));
console.log(results.every(r=>r.startsWith('PASS'))?'ALL_NPC_PASS':'ALL_NPC_FAILED');
process.exit(results.every(r=>r.startsWith('PASS'))?0:1);
