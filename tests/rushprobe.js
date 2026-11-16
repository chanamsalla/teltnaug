// boss rush: arena start, escalating waves, ach, lifetime board, meta isolation (Task 26)
const H={};
const canvas={width:960,height:624,style:{},getContext:()=>ctxP,addEventListener:(t,f)=>{H[t]=f;}};
const ctxP=new Proxy({canvas},{get(t,p){if(p==='canvas')return canvas;if(p==='measureText')return()=>({width:10});if(!(p in t))t[p]=(...a)=>({addColorStop(){},width:10});return t[p];},set(t,p,v){t[p]=v;return true;}});
global.document={getElementById:()=>canvas,addEventListener:(t,f)=>{H[t]=f;}};
global.window=global;global.addEventListener=(t,f)=>{H[t]=f;};
let rafCb=null;global.requestAnimationFrame=cb=>{rafCb=cb;return 1;};
let store={};
global.localStorage={getItem:k=>store[k]??null,setItem:(k,v)=>{store[k]=String(v);},removeItem:k=>{delete store[k];}};
require('./teltnaug.js');
let t=0;const step=n=>{for(let i=0;i<n;i++){t+=16;const cb=rafCb;cb&&cb(t);}};
const down=k=>H.keydown({key:k,preventDefault(){}}), up=k=>H.keyup({key:k,preventDefault(){}});
const results=[];
const ok=(name,cond,detail)=>{results.push((cond?'PASS':'FAIL')+' '+name+(detail?' — '+detail:''));};
const g=()=>globalThis.__dbg();
const hsBase=globalThis.__hs().length;

// 1. R arms boss rush; the run is an arena with exactly one boss, no maze
{
  g().state='title'; step(1);
  down('r'); up('r');
  ok('R arms boss rush at title', g().rushMode===true, 'rushMode='+g().rushMode);
  down('1'); up('1'); step(3);
  const gg=g();
  ok('rush run: one boss, no maze, no adds', gg.state==='play'&&gg.rushMode===true&&gg.enemies.length===1&&gg.enemies[0].boss===true&&gg.doors.length===0,
     'state='+gg.state+' enemies='+gg.enemies.length+' doors='+gg.doors.length);
  ok('wave 1 is THE GIANT (skeleton)', gg.enemies[0].name==='THE GIANT'&&gg.enemies[0].type==='skeleton', gg.enemies[0].name);
}
// 2. boss kill: treasure drops, then wave 2 rolls in (drake) with more HP
{
  const gg=g();
  const b=gg.enemies[0], hp1=b.hpMax, it0=gg.items.length;
  globalThis.__hurt(b,1e6,0,{quiet:true});
  ok('boss drop: treasure spawned', gg.items.length>it0, 'items '+it0+'->'+gg.items.length);
  step(150); // 2s calm + hitStop
  const gg2=g();
  ok('wave 2 arrives', gg2.level===2&&gg2.enemies.length===1&&gg2.enemies[0].boss, 'lvl='+gg2.level+' enemies='+gg2.enemies.length);
  ok('wave 2 alternates to THE RED DRAKE', gg2.enemies[0].name==='THE RED DRAKE', gg2.enemies[0].name);
  ok('wave 2 escalates HP', gg2.enemies[0].hpMax>hp1, 'hp '+hp1+'->'+gg2.enemies[0].hpMax);
}
// 3. survive to wave 4 → TELTNAUG PURIST
{
  const killWave=()=>{const gg=g(); if(gg.enemies[0])globalThis.__hurt(gg.enemies[0],1e7,0,{quiet:true}); step(150);};
  killWave(); killWave(); // waves 3 and 4 roll
  const gg=g();
  ok('reaches wave 4', gg.level===4&&gg.enemies.length===1, 'lvl='+gg.level);
  ok('wave 4 unlocks TELTNAUG PURIST', globalThis.__ach().a.rush===1, JSON.stringify(globalThis.__ach().a.rush));
}
// 4. death: name entry always, lifetime rush board, no souls, global board untouched
{
  const gg=g(); gg.player.gold=1500;
  gg.player.invuln=0; gg.player.lives=0; gg.player.hp=1;
  gg.projs.push({x:gg.player.x,y:gg.player.y,vx:0,vy:0,dmg:999,kind:'dark',life:0.1,from:'e'});
  step(4);
  ok('rush death goes to entry', gg.state==='entry', 'state='+gg.state);
  down('Enter'); up('Enter');
  const o=globalThis.__rush();
  ok('rush row: score + wave survived', o.rows.length===1&&o.rows[0].s===1500&&o.rows[0].l===4, JSON.stringify(o.rows));
  ok('global hiscore untouched', globalThis.__hs().length===hsBase, 'hs='+globalThis.__hs().length);
  ok('souls untouched', (store['teltnaug_souls_v1']||'0')==='0', 'souls='+store['teltnaug_souls_v1']);
  ok('scores screen in rush mode', gg.state==='scores'&&gg.boardMode==='rush', 'mode='+gg.boardMode);
}
// 5. toggle off: normal maze runs are unaffected
{
  g().state='title'; step(1);
  down('r'); up('r');
  ok('R toggles rush off', g().rushMode===false, 'mode='+g().rushMode);
  down('1'); up('1'); step(3);
  const gg=g();
  ok('normal run is a maze again', gg.rushMode!==true&&gg.doors.length>0&&!(gg.enemies.length===1&&gg.enemies[0].boss), 'doors='+gg.doors.length);
}
console.log(results.join('\n'));
console.log(results.every(r=>r.startsWith('PASS'))?'ALL_RUSH_TESTS_PASS':'RUSH_TESTS_FAILED');
