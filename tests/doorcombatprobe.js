// Hero attacks respect closed doors; bombs break ordinary doors but not locked ones.
const H={};
const canvas={width:960,height:624,style:{},getContext:()=>ctxP,addEventListener:(t,f)=>{H[t]=f;}};
const ctxP=new Proxy({canvas},{get(t,p){if(p==='canvas')return canvas;if(p==='measureText')return()=>({width:10});if(!(p in t))t[p]=(...a)=>({addColorStop(){},width:10});return t[p];},set(t,p,v){t[p]=v;return true;}});
global.document={getElementById:()=>canvas,addEventListener:(t,f)=>{H[t]=f;}};
global.window=global;global.addEventListener=(t,f)=>{H[t]=f;};
let rafCb=null;global.requestAnimationFrame=cb=>{rafCb=cb;return 1;};
require('./teltnaug.js');
let time=0;
const step=n=>{for(let i=0;i<n;i++){time+=16;const cb=rafCb;cb&&cb(time);}};
const results=[];
const ok=(name,cond,detail)=>results.push((cond?'PASS':'FAIL')+' '+name+(detail?' — '+detail:''));
const MW=64,MH=44,T=32,FLOOR=0,WALL=1,DOOR=2,LDOOR=3;

function arena(cls,doorTile=DOOR){
  globalThis.__dbg().state='title';globalThis.__build(1);
  const g=globalThis.__dbg(),map=new Uint8Array(MW*MH);
  for(let y=0;y<MH;y++)for(let x=0;x<MW;x++)
    if(x===0||y===0||x===MW-1||y===MH-1)map[y*MW+x]=WALL;
  const doorIndex=1*MW+2;
  map[doorIndex]=doorTile;
  g.map=map;g.dg=new Int16Array(MW*MH).fill(-1);g.dg[doorIndex]=0;
  g.doors=[{tiles:[[2,1]],locked:doorTile===LDOOR,link:[]}];
  g.state='play';g.paused=false;g.spawnT=1e9;g.items=[];g.projs=[];g.traps=[];g.parts=[];g.floaters=[];
  const p=g.player;p.cls=cls;p.x=48;p.y=48;p.ang=0;p.dirx=1;p.diry=0;p.atkT=0;p.invuln=9999;
  p.mana=p.maxMana=100;p.shockT=0;p.bombs=1;
  g.players=[p];g.player2=null;
  const e={type:'skeleton',x:100,y:48,r:8,spd:0,dmg:0,hp:100,hpMax:100,shoot:false,sc:99,wx:0,wt:9,kbx:0,kby:0,hit:0,ang:0,status:{}};
  g.enemies=[e];
  return {g,p,e,doorIndex};
}

// Warrior, Valkyrie, and Elf use the same melee code path.
for(const [cls,name] of [[0,'Warrior'],[1,'Valkyrie'],[2,'Elf']]){
  const {e}=arena(cls);
  globalThis.__keys[' ']=true;step(1);globalThis.__keys[' ']=false;
  ok(name+' melee is blocked by a closed door',e.hp===100,'hp='+e.hp);
  const open=arena(cls,FLOOR);
  globalThis.__keys[' ']=true;step(1);globalThis.__keys[' ']=false;
  ok(name+' melee works through an open doorway',open.e.hp<100,'hp='+open.e.hp);
}

// Wizard bolts already collide with closed doors and remain usable through open ones.
{
  const {e}=arena(3);
  globalThis.__keys[' ']=true;step(1);globalThis.__keys[' ']=false;
  ok('Wizard bolt stops at a closed door',e.hp===100,'hp='+e.hp);
  const open=arena(3,FLOOR);
  globalThis.__keys[' ']=true;step(8);globalThis.__keys[' ']=false;
  ok('Wizard bolt passes through an open doorway',open.e.hp<100,'hp='+open.e.hp);
}

// Paladin shockwave is area damage, but solid geometry still occludes it.
{
  const {e}=arena(4);step(1);
  ok('Paladin shockwave is blocked by a closed door',e.hp===100,'hp='+e.hp);
  const open=arena(4,FLOOR);step(1);
  ok('Paladin shockwave reaches through an open doorway',open.e.hp<100,'hp='+open.e.hp);
}

// Bombs open ordinary doors before applying blast damage; locked doors stay closed and block it.
{
  const {g,e,doorIndex}=arena(0);
  H.keydown({key:'b',preventDefault(){}});
  ok('Bomb opens an ordinary door in its blast',g.map[doorIndex]===FLOOR,'tile='+g.map[doorIndex]);
  ok('Bomb blast reaches enemies behind the opened door',e.hp<100,'hp='+e.hp);
  const locked=arena(0,LDOOR);
  H.keydown({key:'b',preventDefault(){}});
  ok('Bomb leaves a locked door closed',locked.g.map[locked.doorIndex]===LDOOR,'tile='+locked.g.map[locked.doorIndex]);
  ok('Locked door blocks the bomb blast',locked.e.hp===100,'hp='+locked.e.hp);
}

console.log(results.join('\n'));
console.log(results.every(r=>r.startsWith('PASS'))?'ALL_DOOR_COMBAT_TESTS_PASS':'DOOR_COMBAT_TESTS_FAILED');
