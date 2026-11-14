// Between-level merchant: parity, buys, overspend clamp, exit (Task 18)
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
  down(String((cls||0)+1)); step(3);
  const g=globalThis.__dbg();
  g.player.invuln=9999; g.enemies=[]; g.projs=[]; g.spawnT=9e9; g.items=[];
  g.player.strT=g.player.spdT=g.player.flyT=g.player.cloakT=0;
  return g;
}
function toShop(level,name){ // grail until a shop at this level stocks the named item
  for(let i=0;i<30;i++){
    const g=start(0);
    g.level=level;
    g.items.push({x:g.player.x,y:g.player.y,type:'grail',v:0});
    step(2);
    if(g.state==='shop'&&(name?(g.shopStock||[]).some(s=>s.it.n===name):true))return g;
    if(g.state==='cards'&&name===undefined)return g; // parity check, no name needed
  }
  return globalThis.__dbg();
}

// 1. deterministic parity: odd level -> cards, even -> merchant
{
  const g1=toShop(1);
  ok('odd level -> card picker', g1.state==='cards', 'state='+g1.state);
  const g2=toShop(2);
  ok('even level -> merchant', g2.state==='shop', 'state='+g2.state);
  const st=g2.shopStock||[];
  ok('shop stocks 4 items', st.length===4, 'stock: '+st.length);
  ok('grail still pays 500g', g2.player.gold>=500, 'gold='+g2.player.gold);
}
// 2. buy deducts gold and delivers the goods
{
  const g=toShop(2,'FULL HEAL');
  const idx=(g.shopStock||[]).findIndex(s=>s.it.n==='FULL HEAL');
  g.player.gold=1000; g.player.hp=Math.round(g.player.maxhp/2);
  const hp0=g.player.hp;
  down(String(idx+1)); up(String(idx+1));
  const s=g.shopStock[idx];
  ok('buy deducts price', g.player.gold===800, 'gold='+g.player.gold);
  ok('full heal delivered', g.player.hp===g.player.maxhp&&hp0<g.player.maxhp, 'hp '+hp0+'->'+g.player.hp);
  ok('marked sold', s.sold===true, 'sold='+s.sold);
  down(String(idx+1)); up(String(idx+1));
  ok('sold item refuses rebuy', g.player.gold===800, 'gold='+g.player.gold);
}
// 3. cannot overspend
{
  const g=toShop(2,'+1 LIFE');
  const idx=(g.shopStock||[]).findIndex(s=>s.it.n==='+1 LIFE');
  g.player.gold=100;
  const lives0=g.player.lives;
  down(String(idx+1)); up(String(idx+1));
  ok('broke buy refused', g.player.gold===100&&g.player.lives===lives0&&g.shopStock[idx].sold===false, 'gold='+g.player.gold+' lives='+g.player.lives);
}
// 4. weapon tier item upgrades
{
  const g=toShop(2,'WEAPON TIER');
  const idx=(g.shopStock||[]).findIndex(s=>s.it.n==='WEAPON TIER');
  g.player.gold=1000; const t0=g.player.wTier;
  down(String(idx+1)); up(String(idx+1));
  ok('weapon tier +1', g.player.wTier===t0+1&&g.player.gold===600, 'tier '+t0+'->'+g.player.wTier+' gold='+g.player.gold);
}
// 5. cursed gamble never crashes, deducts
{
  const g=toShop(2,'??? CURSED');
  const idx=(g.shopStock||[]).findIndex(s=>s.it.n==='??? CURSED');
  g.player.gold=500;
  down(String(idx+1)); up(String(idx+1));
  ok('cursed gamble deducts', g.player.gold===200, 'gold='+g.player.gold);
}
// 6. ENTER proceeds to next level
{
  let g=toShop(2);
  down('Enter'); up('Enter');
  ok('enter -> transition', g.state==='trans', 'state='+g.state);
  step(110);
  g=globalThis.__dbg(); // buildLevel swaps G — re-acquire
  ok('descends to level 3', g.state==='play'&&g.level===3, 'state='+g.state+' level='+g.level);
}
console.log(results.join('\n'));
console.log(results.every(r=>r.startsWith('PASS'))?'ALL_SHOP_TESTS_PASS':'SHOP_TESTS_FAILED');
