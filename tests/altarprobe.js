// Special-room regression probe: Blood Shrine & Gambler's Altar (content breadth phase C).
const H={};
const canvas={width:960,height:624,style:{},getContext:()=>ctxP,addEventListener:(t,f)=>{H[t]=f;}};
const ctxP=new Proxy({canvas},{get(t,p){if(p==='canvas')return canvas;if(p==='measureText')return()=>({width:10});if(!(p in t))t[p]=(...a)=>({addColorStop(){},width:10});return t[p];},set(t,p,v){t[p]=v;return true;}});
global.document={getElementById:()=>canvas,addEventListener:(t,f)=>{H[t]=f;}};
global.window=global;global.addEventListener=(t,f)=>{H[t]=f;};
let rafCb=null;global.requestAnimationFrame=cb=>{rafCb=cb;return 1;};
let store={};global.localStorage={getItem:k=>store[k]??null,setItem:(k,v)=>{store[k]=String(v);},removeItem:k=>{delete store[k];}};
require('./teltnaug.js');
const G=()=>globalThis.__dbg();
const press=k=>H.keydown({key:k,preventDefault(){}});
const results=[];
const ok=(name,cond,info)=>{results.push((cond?'PASS ':'FAIL ')+name+(info?' — '+info:''));};
function prep(lv){ // build a level, enter play, quiet the world, park the player on the altar
  globalThis.__dbg().state='title';
  globalThis.__build(lv);
  const g=G();
  g.state='play';g.paused=false;g.spawnT=1e9;g.enemies=[];g.traps=[];g.projs=[];g.parts=[];
  const r=g.altarRoom;
  if(r){g.player.x=(r.x+r.w/2)*32;g.player.y=(r.y+r.h/2)*32;}
  return g;
}
// 1) one altar per level, typed, never the special rooms
{
  let allOk=true,detail='';
  for(const lv of [4,5,6,7]){
    const g=prep(lv);
    const r=g.altarRoom;
    const good=r&&(r!==g.start)&&(r!==g.grailRoom)&&(r!==g.weaponRoom)&&
      (g.altarType==='shrine'||g.altarType==='gambler')&&g.altarUsed===false;
    if(!good){allOk=false;detail='L'+lv+' r='+!!r+' type='+g.altarType;}
  }
  ok('every level gets one typed altar (not start/grail/weapon)',allOk,detail);
}
// 2) blood shrine: refuses at low HP, pays 30 hp for exactly +2 once
{
  const g=prep(5);
  g.altarType='shrine';g.altarUsed=false;
  const p=g.player;
  p.hp=30;press('e');
  ok('shrine refuses when hp<=35',p.hp===30&&g.altarUsed===false,'hp='+p.hp);
  p.hp=100;press('e');
  ok('shrine takes 30 hp and grants +2 damage',p.hp===70&&p.dmgBonus===2&&g.altarUsed===true,'hp='+p.hp+' bonus='+p.dmgBonus);
  press('e');
  ok('shrine is one-use per level',p.hp===70&&p.dmgBonus===2,'hp='+p.hp+' bonus='+p.dmgBonus);
}
// 3) gambler: 50-gold buy-in, refuses below it, one use
{
  const g=prep(5);
  g.altarType='gambler';g.altarUsed=false;
  const p=g.player;
  p.gold=49;
  press('e');
  ok('gambler refuses under 50 gold',p.gold===49&&g.altarUsed===false,'gold='+p.gold);
  p.gold=50;
  press('e');
  ok('gambler consumes 50 gold',p.gold===0&&g.altarUsed===true,'gold='+p.gold);
  p.gold=60;press('e');
  ok('gambler never repeats after one use',p.gold===60,'gold='+p.gold);
}
// 4) both gamble outcomes reachable (seeded): 3 relics on a win, nothing on a loss
{
  let wins=0,losses=0;
  for(let s=1;s<=60&&!(wins&&losses);s++){
    globalThis.__setSeed(s);
    const g=prep(4);
    g.altarType='gambler';g.altarUsed=false;
    g.player.gold=50;const n0=g.items.length;
    press('e');
    const d=g.items.length-n0;
    if(d===3)wins++;else if(d===0&&g.player.gold===0)losses++;
  }
  globalThis.__setSeed(0);
  ok('gamble win pays three relics',wins>0,'seeds with +3 items: '+wins);
  ok('gamble loss takes the stake',losses>0,'seeds with 0 items & 0 gold: '+losses);
}
console.log(results.join('\n'));
console.log(results.every(r=>r.startsWith('PASS'))?'ALL_ALTARS_PASS':'ALL_ALTARS_FAILED');
process.exit(results.every(r=>r.startsWith('PASS'))?0:1);
