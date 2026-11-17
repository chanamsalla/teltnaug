// Animation clocks should advance more slowly while gameplay movement remains dt-driven.
const H={};
const canvas={width:960,height:624,style:{},getContext:()=>ctxP,addEventListener:(t,f)=>{H[t]=f;}};
const ctxP=new Proxy({canvas},{get(t,p){
  if(p==='canvas')return canvas;
  if(p==='measureText')return()=>({width:10});
  if(!(p in t))t[p]=(...a)=>({addColorStop(){},width:10});
  return t[p];
},set(t,p,v){t[p]=v;return true;}});
global.document={getElementById:()=>canvas,addEventListener:(t,f)=>{H[t]=f;}};
global.window=global;global.addEventListener=(t,f)=>{H[t]=f;};
let rafCb=null;global.requestAnimationFrame=cb=>{rafCb=cb;return 1;};
global.localStorage={getItem:()=>null,setItem(){},removeItem(){}};
let visualNow=0;Date.now=()=>visualNow;
require('./teltnaug.js');
let rafTime=performance.now();
const results=[];
const ok=(name,condition,detail='')=>results.push((condition?'PASS':'FAIL')+' '+name+(detail?' — '+detail:''));

// Walk and idle animation frame boundaries are intentionally slower than the old 110/320 ms cadence.
const moving={x:10,y:10,dirx:1,diry:0,_artX:9,_artY:10,atkFx:0,hurtFx:0};
const walkAt=now=>globalThis.__heroSpriteFrame({...moving},now);
const walkAt0=walkAt(0),walkAt120=walkAt(120),walkAt132=walkAt(132);
ok('walk animation advances at 132 ms, not 110 ms',walkAt0===18&&walkAt120===18&&walkAt132===19,`${walkAt0},${walkAt120},${walkAt132}`);
const idle={x:10,y:10,dirx:0,diry:0,_artX:10,_artY:10,atkFx:0,hurtFx:0};
const idleAt350=globalThis.__heroSpriteFrame(idle,350);
const idleAt384=globalThis.__heroSpriteFrame(idle,384);
ok('idle animation advances at 384 ms, not 320 ms',idleAt350===0&&idleAt384===1,`${idleAt350},${idleAt384}`);
const secondHero={...moving};
ok('co-op heroes stay in sync for matching movement',globalThis.__heroSpriteFrame({...moving},264)===globalThis.__heroSpriteFrame(secondHero,264));

const idleEnemy={type:'skeleton',hit:0,atkT:0};
ok('monster idle row advances at 216 ms, not 180 ms',globalThis.__enemySpriteFrame(idleEnemy,200)===0&&globalThis.__enemySpriteFrame(idleEnemy,216)===1);
ok('monster hurt and attack rows remain immediate',globalThis.__enemySpriteFrame({...idleEnemy,hit:1},216)===3&&globalThis.__enemySpriteFrame({...idleEnemy,atkT:1},216)===2);

function simulateMovement(dateScale){
  globalThis.__setSeed(7123);globalThis.__dbg().state='title';globalThis.__build(1);
  const g=globalThis.__dbg(),start=g.start;
  g.player.x=(start.x+start.w/2)*32;g.player.y=(start.y+start.h/2)*32;
  g.player.invuln=999;g.enemies=[];g.state='play';
  const startX=g.player.x;
  H.keydown({key:'ArrowRight',preventDefault(){}});
  for(let i=0;i<60;i++){rafTime+=1000/60;visualNow+=1000/60*dateScale;rafCb(rafTime);}
  H.keyup({key:'ArrowRight',preventDefault(){}});
  return g.player.x-startX;
}
const normalDateMovement=simulateMovement(1),slowDateMovement=simulateMovement(2);
ok('wall-clock animation pacing does not change movement simulation',Math.abs(normalDateMovement-slowDateMovement)<1,`${normalDateMovement} vs ${slowDateMovement}`);

console.log(results.join('\n'));
console.log(results.every(r=>r.startsWith('PASS'))?'ALL_ANIMATION_TESTS_PASS':'ANIMATION_TESTS_FAILED');
