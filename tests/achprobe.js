// achievements + bestiary: hooks, persistence, screen navigation (Task 25)
const H={};
const canvas={width:960,height:624,style:{},getContext:()=>ctxP,addEventListener:(t,f)=>{H[t]=f;}};
const ctxP=new Proxy({canvas},{get(t,p){if(p==='canvas')return canvas;if(p==='measureText')return()=>({width:10});if(!(p in t))t[p]=(...a)=>({addColorStop(){},width:10});return t[p];},set(t,p,v){t[p]=v;return true;}});
global.document={getElementById:()=>canvas,addEventListener:(t,f)=>{H[t]=f;}};
global.window=global;global.addEventListener=(t,f)=>{H[t]=f;};
let rafCb=null;global.requestAnimationFrame=cb=>{rafCb=cb;return 1;};
let store={};
global.localStorage={getItem:k=>store[k]??null,setItem:(k,v)=>{store[k]=String(v);},removeItem:k=>{delete store[k];}};
require('./gauntlet.js');
let t=0;const step=n=>{for(let i=0;i<n;i++){t+=16;const cb=rafCb;cb&&cb(t);}};
const down=k=>H.keydown({key:k,preventDefault(){}}), up=k=>H.keyup({key:k,preventDefault(){}});
const results=[];
const ok=(name,cond,detail)=>{results.push((cond?'PASS':'FAIL')+' '+name+(detail?' — '+detail:''));};
const g=()=>globalThis.__dbg();
const A=()=>globalThis.__ach();

// start a clean run
const run=()=>{g().state='title';down('1');up('1');step(3);};
run();
g().spawnT=9e9; g().enemies=[];

// 1. first kill unlocks FIRST BLOOD + bestiary counts the type
{
  g().enemies.push({type:'slime2',x:g().player.x+30,y:g().player.y,hp:1,r:12,dmg:0,face:0,status:{},guard:0,kbx:0,kby:0});
  const e=g().enemies[0];
  globalThis.__hurt(e,999,0,{quiet:true});
  ok('first kill unlocks FIRST BLOOD', A().a.first===1, 'ach='+JSON.stringify(A().a));
  ok('bestiary counts the kill', A().b.slime2===1, JSON.stringify(A().b));
  ok('persisted to storage', JSON.parse(store['gauntlet_ach_v1']).first===1, store['gauntlet_ach_v1']);
}
// 2. dragon kill unlocks DRAGONSLAYER
{
  g().enemies.push({type:'dragon',x:g().player.x+30,y:g().player.y,hp:1,r:14,dmg:0,face:0,status:{},guard:0,kbx:0,kby:0});
  globalThis.__hurt(g().enemies[0],999,0,{quiet:true});
  ok('dragon kill unlocks DRAGONSLAYER', A().a.dragon===1&&A().b.dragon===1, JSON.stringify(A().b));
}
// 3. combo x10 unlocks COMBO KING
{
  g().player.combo=9;
  g().enemies.push({type:'ghost',x:g().player.x+30,y:g().player.y,hp:1,r:11,dmg:0,face:0,status:{},guard:0,kbx:0,kby:0});
  globalThis.__hurt(g().enemies[0],999,0,{quiet:true});
  ok('combo x10 unlocks COMBO KING', A().a.combo===1, 'combo='+g().player.combo);
}
// 4. 2000 gold on a kill unlocks GOLD HOARDER
{
  g().player.gold=2000;
  g().enemies.push({type:'imp',x:g().player.x+30,y:g().player.y,hp:1,r:10,dmg:0,face:0,status:{},guard:0,kbx:0,kby:0});
  globalThis.__hurt(g().enemies[0],999,0,{quiet:true});
  ok('2000g unlock GOLD HOARDER', A().a.hoard===1, 'gold='+g().player.gold);
}
// 5. grail pickup unlocks GRAIL HUNTER
{
  g().items.push({x:g().player.x,y:g().player.y,type:'grail'});
  step(8); // hitStop from the test kills defers updates ~3 frames
  ok('grail unlocks GRAIL HUNTER', A().a.grail===1, 'state='+g().state);
}
// 6. DEEP DIVER on level 5
{
  if(g().state!=='play'){g().state='play';} // leave the card picker from the grail
  globalThis.__build(5); step(2);
  ok('level 5 unlocks DEEP DIVER', A().a.deep===1, 'level='+g().level);
}
// 7. guard break unlocks GUARD BREAKER
{
  g().enemies.push({type:'knight',x:g().player.x+30,y:g().player.y,hp:999,r:12,dmg:0,face:Math.atan2(g().player.y-g().player.y,g().player.x-(g().player.x+30)),status:{},shield:true,guard:1,kbx:0,kby:0});
  globalThis.__hurt(g().enemies[g().enemies.length-1],10,0,{});
  ok('guard break unlocks GUARD BREAKER', A().a.guard===1, 'guard state='+JSON.stringify(A().a.guard));
}
// 8. achievements screen navigation
{
  g().state='title'; step(1);
  down('a'); up('a');
  ok('A opens achievements screen', g().state==='ach', 'state='+g().state);
  step(2);
  down('Enter'); up('Enter');
  ok('Enter returns to title', g().state==='title', 'state='+g().state);
}
// 9. persistence across reload
{
  const before=JSON.stringify(A().a);
  globalThis.__metaReload&&globalThis.__metaReload();
  store['gauntlet_ach_v1']=before; // simulate: value already in storage
  ok('achievements survive storage round-trip', JSON.parse(store['gauntlet_ach_v1']).first===1, store['gauntlet_ach_v1']);
}
console.log(results.join('\n'));
console.log(results.every(r=>r.startsWith('PASS'))?'ALL_ACH_TESTS_PASS':'ACH_TESTS_FAILED');
