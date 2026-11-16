// high-score table probes
const H={};
// localStorage stub so persistence is observable (Node 23 ships a real localStorage global; force-override it)
const store={};
Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:k=>k in store?store[k]:null,setItem:(k,v)=>{store[k]=String(v);},removeItem:k=>{delete store[k];}}});
const canvas={width:960,height:624,style:{},getContext:()=>ctxP,addEventListener:(t,f)=>{H[t]=f;}};
const ctxP=new Proxy({canvas},{get(t,p){if(p==='canvas')return canvas;if(p==='measureText')return()=>({width:10});if(!(p in t))t[p]=(...a)=>({addColorStop(){},width:10});return t[p];},set(t,p,v){t[p]=v;return true;}});
global.document={getElementById:()=>canvas,addEventListener:(t,f)=>{H[t]=f;}};
global.window=global;global.addEventListener=(t,f)=>{H[t]=f;};
let rafCb=null;global.requestAnimationFrame=cb=>{rafCb=cb;return 1;};
require('./teltnaug.js');
let t=0;const step=n=>{for(let i=0;i<n;i++){t+=16;const cb=rafCb;cb&&cb(t);}};
const key=k=>H.keydown({key:k,preventDefault(){}}), up=k=>H.keyup({key:k,preventDefault(){}});
const results=[];
const ok=(name,cond,detail)=>{results.push((cond?'PASS':'FAIL')+' '+name+(detail?' — '+detail:''));};

function dieWith(gold){
  // fresh run, set gold, keep dying until state says so (robust vs any missed contact frame)
  globalThis.__dbg().state='title';
  key('1'); step(3);
  const g=globalThis.__dbg();
  g.player.gold=gold;
  g.items=[]; g.spawnT=9e9;   // no random pickups and no spawns
  let diag='';
  for(let i=0;i<10&&g.state==='play';i++){
    g.enemies.push({type:'skeleton',x:g.player.x,y:g.player.y,r:11,spd:0,dmg:999,hp:9999,shoot:false,sc:99,wx:0,wt:9,kbx:0,kby:0,hit:0,ang:0,status:{}});
    g.player.invuln=0; step(2);   // 999 dmg kill
    diag+=`|i${i}:st=${g.state},lv=${g.player.lives}`;
  }
  if(g.state!=='entry'&&g.state!=='over') g.__dieDiag=diag;
  return globalThis.__dbg();
}

// ---- 1. boot seeds the board
{
  const hs=globalThis.__hs();
  ok('boots with seeded board', hs.length===5 && hs[0].n==='THO' && hs[0].s===2500, JSON.stringify(hs.slice(0,2)));
}
// ---- 2. qualifying death -> initials entry
{
  const g=dieWith(3000);
  ok('qualifying death -> entry state', g.state==='entry', 'state='+g.state+(g.__dieDiag?' diag:'+g.__dieDiag:''));
  ok('entry starts at CCC pos2', !!g.entry&&JSON.stringify(g.entry.chars)==='[2,2,2]'&&g.entry.pos===2, g.entry?JSON.stringify(g.entry):'entry undefined, state='+g.state+(g.__dieDiag?' diag:'+g.__dieDiag:''));
  ok('pending score captured', g.pending.score===3000&&g.pending.cls===0);
}
// ---- 3. navigate initials, confirm; board updates + persists sorted
{
  const LET='ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const pressTo=(ch)=>{                          // cycle current slot letter to ch via ArrowUp presses
    const want=LET.indexOf(ch);
    const g=globalThis.__dbg();
    const cur=g.entry.chars[g.entry.pos];
    for(let i=0;i<(want-cur+26)%26;i++) key('ArrowUp');
  };
  // type E-R-I -> ERI
  key('ArrowLeft'); key('ArrowLeft');          // pos 2 -> 0
  pressTo('E');
  key('ArrowRight');
  pressTo('R');
  key('ArrowRight');
  pressTo('I');
  key('Enter'); step(2);
  const g=globalThis.__dbg();
  ok('confirms into scores screen', g.state==='scores', 'state='+g.state);
  ok('ERI stored at rank 1', g.lastRank===0 && globalThis.__hs()[0].n==='ERI' && globalThis.__hs()[0].s===3000,
     JSON.stringify(globalThis.__hs()[0]));
  ok('persisted to storage', /ERI/.test(store.teltnaug_hiscores_v1||''), 'key present');
  const hs=globalThis.__hs();
  ok('board sorted desc', hs.every((e,i)=>i===0||hs[i-1].s>=e.s));
}
// ---- 4. reload keeps scores; corrupt JSON self-heals to seed
{
  globalThis.__hsReload();
  ok('reload keeps saved board', globalThis.__hs()[0].n==='ERI', globalThis.__hs()[0].n);
  store['teltnaug_hiscores_v1']='{{{{corrupt';
  globalThis.__hsReload();
  const hs=globalThis.__hs();
  ok('corrupt storage self-heals to seed', hs.length===5&&hs[0].n==='THO', JSON.stringify(hs.slice(0,1)));
}
// ---- 5. non-qualifying death skips initials when board is full
{
  const hs=globalThis.__hs();
  hs.length=0;
  for(let i=0;i<8;i++) hs.push({n:'AAA'+i, s:900-i*10, l:1, c:0});  // full board, worst=830
  const g=dieWith(100);   // below worst
  ok('low score on full board -> plain over', g.state==='over', 'state='+g.state);
  const g2=dieWith(9999); // above best
  ok('high score -> entry again', g2.state==='entry', 'state='+g2.state);
  key('Enter'); step(2);
  ok('board capped at 8', globalThis.__hs().length===8, 'len='+globalThis.__hs().length);
}
// ---- 6. title H opens board; ENTER returns to title
{
  globalThis.__dbg().state='title'; key('h'); step(2);
  ok('title H -> scores', globalThis.__dbg().state==='scores');
  key('Enter'); step(2);
  ok('scores ENTER -> title', globalThis.__dbg().state==='title');
}
// ---- 7. entry arrows don't move the player / don't leak into gameplay
{
  const g=dieWith(8888);
  const px0=g.player.x, py0=g.player.y;
  key('ArrowUp'); key('ArrowRight'); key('ArrowRight'); key('ArrowUp'); step(30);
  ok('entry input does not move hero', g.player.x===px0&&g.player.y===py0, `moved ${g.player.x-px0},${g.player.y-py0}`);
  ok('still in entry after navigation', g.state==='entry');
}
console.log(results.join('\n'));
console.log(results.every(r=>r.startsWith('PASS'))?'ALL_HISCORE_TESTS_PASS':'SOME_FAILED');
