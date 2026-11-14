// regen ring, amulet of wonder, bombs (Task 7)
const H={};
const canvas={width:960,height:624,style:{},getContext:()=>ctxP,addEventListener:(t,f)=>{H[t]=f;}};
const ctxP=new Proxy({canvas},{get(t,p){if(p==='canvas')return canvas;if(p==='measureText')return()=>({width:10});if(!(p in t))t[p]=(...a)=>({addColorStop(){},width:10});return t[p];},set(t,p,v){t[p]=v;return true;}});
global.document={getElementById:()=>canvas,addEventListener:(t,f)=>{H[t]=f;}};
global.window=global;global.addEventListener=(t,f)=>{H[t]=f;};
let rafCb=null;global.requestAnimationFrame=cb=>{rafCb=cb;return 1;};
require('./gauntlet.js');
let t=0;const step=n=>{for(let i=0;i<n;i++){t+=16;const cb=rafCb;cb&&cb(t);}};
const down=k=>H.keydown({key:k,preventDefault(){}}), up=k=>H.keyup({key:k,preventDefault(){}});
const results=[];
const ok=(name,cond,detail)=>{results.push((cond?'PASS':'FAIL')+' '+name+(detail?' — '+detail:''));};

function start(cls){
  globalThis.__dbg().state='title';
  down(String(cls+1)); step(3);
  const g=globalThis.__dbg();
  g.player.invuln=9999; g.enemies=[]; g.projs=[]; g.spawnT=9e9; g.items=[]; g.player.strT=g.player.spdT=g.player.flyT=g.player.cloakT=g.player.regenT=0;
  g.player.ang=0; g.player.dirx=1; g.player.diry=0;
  return g;
}
function putE(g,dx,dy,hp){ g.enemies.push({type:'skeleton',x:g.player.x+dx,y:g.player.y,r:11,spd:0,dmg:0,hp:hp||999,shoot:false,sc:99,wx:0,wt:9,kbx:0,kby:0,hit:0,ang:0,status:{}}); return g.enemies[g.enemies.length-1]; }

// 1. regen ring heals ~6hp/s
{
  const g=start(0); const p=g.player;
  p.hp=50; p.regenT=10;
  step(30); // 0.5s -> +3 minus drain ~0.35
  ok('regen ring heals', p.hp>52, 'hp 50 -> '+p.hp.toFixed(1));
  p.regenT=0; const h0=p.hp; step(30);
  ok('regen stops when expired', p.hp<h0, 'drain-only continues: '+h0.toFixed(1)+' -> '+p.hp.toFixed(1));
}
// 2. bomb damages nearby, spares far, costs one bomb
{
  const g=start(0); const p=g.player;
  p.bombs=1;
  const near=putE(g,50,0), far=putE(g,120,0);
  down('b'); step(1); up('b');
  ok('bomb damaged near enemy', near.hp<999, 'near hp='+near.hp);
  ok('bomb spared far enemy', far.hp===999, 'far hp='+far.hp);
  ok('bomb consumed', p.bombs===0, 'bombs='+p.bombs);
}
// 3. bomb with none left is a no-op
{
  const g=start(0); const p=g.player;
  p.bombs=0;
  const e=putE(g,50,0);
  down('b'); step(1); up('b');
  ok('no bombs -> no explosion', e.hp===999, 'hp='+e.hp);
}
// 4. bomb pickups stack to 3 then convert to gold
{
  const g=start(0); const p=g.player;
  for(let i=0;i<5;i++){ g.items.push({x:p.x,y:p.y,type:'bomb',v:0}); step(2); }
  ok('bombs cap at 3', p.bombs===3, 'bombs='+p.bombs);
  const gold0=p.gold;
  g.items.push({x:p.x,y:p.y,type:'bomb',v:0}); step(2);
  ok('4th bomb becomes +50 gold', p.gold-gold0>=50&&p.bombs===3, 'g+'+(p.gold-gold0)+' bombs='+p.bombs);
}
// 5. amulet of wonder produces real effects (>=2 distinct kinds over 20 pulls)
{
  const kinds=new Set();
  for(let i=0;i<60;i++){
    const g=start(0); const p=g.player;
    p.hp=50; p.spdT=0;
    const e=putE(g,100,0,9999);
    const gold0=p.gold;
    g.items.push({x:p.x,y:p.y,type:'amulet',v:0});
    let hpPre=50;
    for(let f=0;f<3;f++){ if(g.items.some(it=>it.type==='amulet')) hpPre=p.hp; step(1); }
    if(p.hp>=hpPre+40&&p.hp>=p.maxhp-1) kinds.add('heal');
    if(p.spdT>0) kinds.add('haste');
    if(e.hp<9999) kinds.add('zap');
    if(p.gold>gold0||g.items.some(it=>it.type==='gold')) kinds.add('gold');
  }
  ok('wonder yields >=2 distinct effects', kinds.size>=2, 'observed: '+[...kinds].join(','));
  ok('wonder yields all 4 kinds', kinds.size===4, 'observed: '+[...kinds].join(','));
}

console.log(results.join('\n'));
console.log(results.every(r=>r.startsWith('PASS'))?'ALL_POWERS_TESTS_PASS':'POWERS_TESTS_FAILED');
