// campaign milestone bosses every 5th level
const H={};
const canvas={width:960,height:624,style:{},getContext:()=>ctxP,addEventListener:(t,f)=>{H[t]=f;}};
const ctxP=new Proxy({canvas},{get(t,p){if(p==='canvas')return canvas;if(p==='measureText')return()=>({width:10});if(!(p in t))t[p]=(...a)=>({addColorStop(){},width:10});return t[p];},set(t,p,v){t[p]=v;return true;}});
global.document={getElementById:()=>canvas,addEventListener:(t,f)=>{H[t]=f;}};
global.window=global;global.addEventListener=(t,f)=>{H[t]=f;};
let rafCb=null;global.requestAnimationFrame=cb=>{rafCb=cb;return 1;};
require('./teltnaug.js');
let t=0;const step=n=>{for(let i=0;i<n;i++){t+=16;const cb=rafCb;cb&&cb(t);}};
const down=k=>H.keydown({key:k,preventDefault(){}}), up=k=>H.keyup({key:k,preventDefault(){}});
const results=[];
const ok=(name,cond,detail)=>{results.push((cond?'PASS':'FAIL')+' '+name+(detail?' — '+detail:''));};

function startLevel(lv){
  globalThis.__dbg().state='title';
  down('1'); step(3);
  globalThis.__build(lv);
  const g=globalThis.__dbg();
  g.player.invuln=9999; g.spawnT=9e9;
  return g;
}

// 1. boss present on milestone levels, absent between milestones
{
  for(const lv of [1,2,3,4,6]){ const g=startLevel(lv);
    ok('no boss on L'+lv, !g.enemies.some(e=>e.boss), 'bosses:'+g.enemies.filter(e=>e.boss).length); }
  for(const lv of [5,10,15,20,25]){ const g=startLevel(lv);
    const b=g.enemies.find(e=>e.boss);
    ok('boss on L'+lv, !!b, 'boss: '+(b?b.name:'none')); }
}
// 2. boss has ~3x hp and stands OUTSIDE the grail room, near its door
{
  const g=startLevel(5);
  const b=g.enemies.find(e=>e.boss);
  ok('boss hp >= 3x skeleton base', b.hp>=130, 'hp='+b.hp);
  const gr=g.grailRoom, T=32;
  const inGr=b.x/T>=gr.x&&b.x/T<gr.x+gr.w&&b.y/T>=gr.y&&b.y/T<gr.y+gr.h;
  ok('boss outside grail room', !inGr, 'inGrail='+inGr);
  const nx=Math.max(gr.x, Math.min(gr.x+gr.w, b.x/T));
  const ny=Math.max(gr.y, Math.min(gr.y+gr.h, b.y/T));
  const dTiles=Math.hypot(b.x/T-nx,b.y/T-ny);
  ok('boss guards the grail door (<=3 tiles)', dTiles<=3.5, dTiles.toFixed(1)+' tiles from grail room');
}
// 3. boss charges: big displacement burst when chargeT fires
{
  const g=startLevel(5);
  const b=g.enemies.find(e=>e.boss), p=g.player;
  const d=Math.max(64, Math.min(140, g.start.w*32/2-64)); // stay inside the open start room
  b.x=p.x+d; b.y=p.y;
  b.spd=0; b.chargeT=0.05;
  const x0=b.x;
  step(18); // 0.3s: charge speed 430 -> ~130px west across open floor
  const moved=Math.abs(b.x-x0);
  ok('boss charge dash burst', moved>40, 'moved '+moved.toFixed(0)+'px in 0.3s (spd 0 without charge)');
}
// 4. killing the boss drops 250+ gold and a potion
{
  const g=startLevel(5);
  const b=g.enemies.find(e=>e.boss), p=g.player;
  b.hp=30; b.spd=0;
  p.x=b.x-40; p.y=b.y; p.bombs=1; p.invuln=9999;
  const items0=g.items.length;
  down('b'); step(2); up('b');
  const dropped=g.items.slice(items0);
  const gold=dropped.filter(i=>i.type==='gold').reduce((s,i)=>s+i.v,0);
  ok('boss killed by bomb', !g.enemies.includes(b), 'alive='+g.enemies.includes(b));
  ok('boss drops 250+ gold', gold>=250, 'gold='+gold);
  ok('boss drops a potion', dropped.some(i=>i.type==='potion'), 'items: '+dropped.map(i=>i.type).join(','));
}

console.log(results.join('\n'));
console.log(results.every(r=>r.startsWith('PASS'))?'ALL_BOSS_TESTS_PASS':'BOSS_TESTS_FAILED');
