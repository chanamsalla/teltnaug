// daily challenge: seeded determinism, private board, souls isolation, streak (Task 24)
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
const hsBase=globalThis.__hs().length; // arcade attract-mode demo rows ship in the table
const snap=()=>{const gg=g();let h=0;const s=JSON.stringify([gg.map,gg.enemies.length,gg.items.length]);for(let i=0;i<s.length;i++)h=(h*31+s.charCodeAt(i))|0;return h;};

// 1. raw seed determinism: same seed → identical dungeon
{
  globalThis.__setSeed(123456); globalThis.__build(1); const a=snap();
  globalThis.__setSeed(999);    globalThis.__build(1); const b=snap();
  globalThis.__setSeed(123456); globalThis.__build(1); const c=snap();
  ok('setSeed reproduces identical map', a===c&&a!==b, 'a='+a+' b='+b+' c='+c);
}
// 2. D arms daily; run carries mode + date seed; two runs are identical
{
  g().state='title'; step(2);
  down('d'); up('d');
  ok('D arms daily at title', g().dailyMode===true, 'dailyMode='+g().dailyMode);
  down('1'); up('1'); step(3);
  const h1=snap();
  ok('daily run is flagged', g().state==='play'&&g().dailyMode===true, 'state='+g().state);
  g().state='title'; down('1'); up('1'); step(3);
  ok('same daily seed → same maze across runs', snap()===h1, 'hash match');
}
// 3. daily finish: row lands on the daily board, global hiscore untouched, souls NOT banked
{
  const gg=g(); gg.player.gold=800;
  globalThis.__setSouls(100);
  gg.player.invuln=0; gg.player.lives=0; gg.player.hp=1;
  gg.projs.push({x:gg.player.x,y:gg.player.y,vx:0,vy:0,dmg:999,kind:'dark',life:0.1,from:'e'});
  step(3);
  ok('daily death always goes to name entry', gg.state==='entry', 'state='+gg.state);
  down('Enter'); up('Enter');
  const o=globalThis.__daily();
  ok('daily row added (CCC 800)', o.rows.length===1&&o.rows[0].s===800&&o.rows[0].n==='CCC', JSON.stringify(o.rows));
  ok('daily submit unlocks DAILY DEVOTEE', globalThis.__ach().a.daily===1, JSON.stringify(globalThis.__ach().a));
  ok('global hiscore untouched', globalThis.__hs().length===hsBase, 'hs='+globalThis.__hs().length+' base='+hsBase);
  ok('souls not banked from daily', store['gauntlet_souls_v1']==='100', 'souls='+store['gauntlet_souls_v1']);
  ok('scores screen shows daily board', gg.state==='scores'&&gg.boardMode==='daily', 'mode='+gg.boardMode);
}
// 4. streak: yesterday 2 -> today 3; same-day rerun stays; older resets to 1
{
  const D='gauntlet_daily_v1';
  const d0=new Date(); const p2d=new Date(); p2d.setDate(d0.getDate()-2);
  const y=new Date(); y.setDate(d0.getDate()-1);
  const ds=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
  store[D]=JSON.stringify({d:ds(p2d),rows:[],streak:2,last:ds(y)});
  g().state='title'; step(1);
  down('d'); up('d'); // dailyMode off for now
  down('1'); up('1'); step(3); // NORMAL run (gold 0 → no board)
  // quick finish a normal run
  const gg=g(); gg.player.invuln=0; gg.player.lives=0; gg.player.hp=1;
  gg.projs.push({x:gg.player.x,y:gg.player.y,vx:0,vy:0,dmg:999,kind:'dark',life:0.1,from:'e'});
  step(3);
  ok('normal low-gold death skips entry', gg.state==='over', 'state='+gg.state+' (gold '+gg.player.gold+')');
  g().state='title'; step(1);
  down('d'); up('d'); // back on
  down('1'); up('1'); step(3);
  const g2=g(); g2.player.gold=50;
  g2.player.invuln=0; g2.player.lives=0; g2.player.hp=1;
  g2.projs.push({x:g2.player.x,y:g2.player.y,vx:0,vy:0,dmg:999,kind:'dark',life:0.1,from:'e'});
  step(3); down('Enter'); up('Enter');
  const o=globalThis.__daily();
  ok('streak continues from yesterday', o.streak===3, 'streak='+o.streak);
  g().state='title'; down('1'); up('1'); step(3);
  const g3=g(); g3.player.gold=60;
  g3.player.invuln=0; g3.player.lives=0; g3.player.hp=1;
  g3.projs.push({x:g3.player.x,y:g3.player.y,vx:0,vy:0,dmg:999,kind:'dark',life:0.1,from:'e'});
  step(3); down('Enter'); up('Enter');
  ok('same-day rerun keeps streak', globalThis.__daily().streak===3, 'streak='+globalThis.__daily().streak);
  store[D]=JSON.stringify({d:ds(p2d),rows:[{n:'OLD',s:9999,l:9,c:0}],streak:7,last:ds(p2d)});
  const o2=globalThis.__daily();
  ok('date rollover clears old rows', o2.rows.length===0&&o2.d===ds(d0), JSON.stringify(o2).slice(0,80));
  g().state='title'; down('1'); up('1'); step(3);
  const g4=g(); g4.player.gold=70;
  g4.player.invuln=0; g4.player.lives=0; g4.player.hp=1;
  g4.projs.push({x:g4.player.x,y:g4.player.y,vx:0,vy:0,dmg:999,kind:'dark',life:0.1,from:'e'});
  step(3); down('Enter'); up('Enter');
  ok('stale streak resets to 1', globalThis.__daily().streak===1, 'streak='+globalThis.__daily().streak);
}
// 5. toggle off: normal runs use true RNG and the global board again
{
  g().state='title'; step(1);
  down('d'); up('d');
  ok('D toggles daily off', g().dailyMode===false, 'mode='+g().dailyMode);
  down('1'); up('1'); step(3);
  const g5=g(); g5.player.gold=2000;
  g5.player.invuln=0; g5.player.lives=0; g5.player.hp=1;
  g5.projs.push({x:g5.x||g5.player.x,y:g5.player.y,vx:0,vy:0,dmg:999,kind:'dark',life:0.1,from:'e'});
  step(3);
  if(g5.state==='entry'){down('Enter'); up('Enter');}
  ok('normal run submits to global board', globalThis.__hs().some(e=>e.s===2000)&&globalThis.__daily().rows.every(e=>e.s!==2000), 'hs='+JSON.stringify(globalThis.__hs().slice(0,2)));
  ok('normal run banks souls', JSON.parse(store['gauntlet_souls_v1'])>100, 'souls='+store['gauntlet_souls_v1']);
}
console.log(results.join('\n'));
console.log(results.every(r=>r.startsWith('PASS'))?'ALL_DAILY_TESTS_PASS':'DAILY_TESTS_FAILED');
