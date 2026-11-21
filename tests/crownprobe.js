// The Hollow Crown regression probe (content breadth phase E).
// Pins: flawless-run ascension, phase 5 engages, second kill wins + crown ach + 50-soul tithe,
//       stained runs (any death) go straight to the classic win.
const H={};
const canvas={width:960,height:624,style:{},getContext:()=>ctxP,addEventListener:(t,f)=>{H[t]=f;}};
const ctxP=new Proxy({canvas},{get(t,p){if(p==='canvas')return canvas;if(p==='measureText')return()=>({width:10});if(!(p in t))t[p]=(...a)=>({addColorStop(){},width:10});return t[p];},set(t,p,v){t[p]=v;return true;}});
global.document={getElementById:()=>canvas,addEventListener:(t,f)=>{H[t]=f;}};
global.window=global;global.addEventListener=(t,f)=>{H[t]=f;};
let rafCb=null;global.requestAnimationFrame=cb=>{rafCb=cb;return 1;};
let soulsStore={};
global.localStorage={getItem:k=>soulsStore[k]??null,setItem:(k,v)=>{soulsStore[k]=String(v);},removeItem:k=>{delete soulsStore[k];}};
require('./teltnaug.js');
let t=0;const step=n=>{for(let i=0;i<n;i++){t+=16;const cb=rafCb;cb&&cb(t);}};
const G=()=>globalThis.__dbg();
const results=[];
const ok=(name,cond,detail)=>results.push((cond?'PASS ':'FAIL ')+name+(detail?' — '+detail:''));
function toFinal(runDeaths){
  globalThis.__dbg().state='title';
  globalThis.__build(25);
  const g=G();
  g.state='play';g.player.invuln=9999;g.spawnT=9e9;g.traps=[];
  g.runDeaths=runDeaths; g.ascended=false; g.crownWin=false;
  const gr=g.grailRoom;
  g.player.x=(gr.x+gr.w/2)*32; g.player.y=(gr.y+gr.h/2)*32+70;
  g.enemies.forEach(e=>{e.sc=0;e.tpCd=0;e.chargeT=0;});
  step(4);
  return g;
}
// 1) flawless: the killing blow refuses to land — Sabbra ascends instead
{
  const g=toFinal(0);
  const b=g.enemies.find(e=>e.final);
  globalThis.__hurt(b,99999,0,{quiet:true});
  ok('undefeated kill triggers SABBRA ASCENDS',b.ascend===true&&g.ascended===true&&g.enemies.includes(b),'ascend='+(!!b.ascend));
  ok('ascended health restored to 40%',Math.abs(b.hp-Math.round(b.hpMax*0.4))<1,'hp='+b.hp);
  step(30);
  ok('phase 5 engages and fights',b.phase===5&&g.state==='play','phase='+b.phase+' state='+g.state);
}
// 2) the ascended second kill: classic win, crown achievement, +50 soul tithe
{
  const g=toFinal(0);
  const b=g.enemies.find(e=>e.final);
  globalThis.__hurt(b,99999,0,{quiet:true}); // ascend first
  g.player.gold=1000; // x3 bonus floor(1000/500)*3 = 6, crown adds 50
  const soulsBefore=parseInt(soulsStore['teltnaug_souls_v1']||'0',10);
  globalThis.__hurt(b,99999,0,{quiet:true});
  ok('ascended second kill wins the campaign',g.state==='win'&&!g.enemies.includes(b),'state='+g.state);
  ok('crown achievement fires',globalThis.__ach().a.crown===1,'crown='+globalThis.__ach().a.crown);
  ok('win flagged as crowned',g.crownWin===true,'crownWin='+g.crownWin);
  ok('souls paid: x3 bonus + 50 crown tithe',g.winSouls===56,'winSouls='+g.winSouls);
  const soulsAfter=parseInt(soulsStore['teltnaug_souls_v1']||'0',10);
  ok('souls actually banked',soulsAfter-soulsBefore===56,'delta='+(soulsAfter-soulsBefore));
}
// 3) one ascension per run: after ascending once, any later blow is final
{
  const g=toFinal(0);
  const b=g.enemies.find(e=>e.final);
  globalThis.__hurt(b,99999,0,{quiet:true});
  ok('first blow ascends',b.ascend===true&&g.ascended===true&&g.state==='play','');
  globalThis.__hurt(b,50,0,{quiet:true}); // chip her below the restore line again
  const stillThere=g.enemies.includes(b);
  globalThis.__hurt(b,99999,0,{quiet:true});
  ok('no second ascension: run ends',g.state==='win','state='+g.state+' mid-kill alive='+stillThere);
}
// 4) a stained run never sees phase 5 — classic win on the first kill
{
  const g=toFinal(1);
  const b=g.enemies.find(e=>e.final);
  globalThis.__hurt(b,99999,0,{quiet:true});
  ok('death-stained run skips ascension',g.state==='win'&&!b.ascend,'state='+g.state+' ascend='+(!!b.ascend));
  ok('stained win is not a crowned win',g.crownWin===false,'crownWin='+g.crownWin);
}
console.log(results.join('\n'));
console.log(results.every(r=>r.startsWith('PASS'))?'ALL_CROWN_PASS':'ALL_CROWN_FAILED');
process.exit(results.every(r=>r.startsWith('PASS'))?0:1);
