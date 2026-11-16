// Weapon tiers: guaranteed pickup per level, stat growth, cap, death/run persistence (Task 13)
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

function start(cls){
  globalThis.__dbg().state='title';
  down(String((cls||0)+1)); step(3);
  const g=globalThis.__dbg();
  g.player.invuln=9999; g.enemies=[]; g.projs=[]; g.spawnT=9e9; g.items=[];
  g.player.strT=g.player.spdT=g.player.flyT=g.player.cloakT=g.player.regenT=0;
  g.player.ang=0; g.player.dirx=1; g.player.diry=0;
  return g;
}
const dummy=(g,hp)=>{const e={type:'skeleton',x:g.player.x+36,y:g.player.y,r:11,spd:0,dmg:0,hp:hp||1,shoot:false,sc:99,wx:0,wt:9,kbx:0,kby:0,hit:0,ang:0,status:{}};g.enemies.push(e);return e;};
const swing=()=>{down(' ');step(2);up(' ');step(2);};

// 1. exactly one weapon placed per level (in an unrevealed room, appears when revealed)
{
  let bad=0;
  for(let i=0;i<40;i++){
    start(0);
    const g=globalThis.__dbg();
    // weaponRoom must be set and NOT the already-revealed start room
    if(!g.weaponRoom){bad++;continue;}
    if(g.weaponRoom.revealed)bad++;
  }
  ok('weapon room set in unrevealed room (40 levels)', bad===0, 'bad:'+bad);
}
// 2. pickup raises tier, then caps with gold
{
  let g=start(0);
  const w=()=>({x:g.player.x,y:g.player.y,type:'weapon',v:0});
  g.items.push(w()); step(2);
  ok('weapon -> tier 2', g.player.wTier===2, 'tier='+g.player.wTier);
  g.items.push(w()); step(2);
  ok('weapon -> tier 3', g.player.wTier===3, 'tier='+g.player.wTier);
  const gold0=g.player.gold;
  g.items.push(w()); step(2);
  ok('cap: tier stays 3, gold bonus', g.player.wTier===3&&g.player.gold>=gold0+80, 'tier='+g.player.wTier+' gold '+gold0+'->'+g.player.gold);
}
// 3. melee damage grows with tier (~38 / ~51 / ~65)
{
  const dmgs=[];
  for(const tier of [1,2,3]){
    let g=start(0);
    g.player.wTier=tier;
    const e=dummy(g,1e6);
    swing();
    dmgs.push(1e6-e.hp);
  }
  ok('melee dmg scales', dmgs[1]>dmgs[0]*1.2&&dmgs[2]>dmgs[1]*1.2, dmgs.join(' / '));
}
// 4. wizard: tier3 adds +1 projectile and damage
{
  let g=start(3);
  g.player.wTier=1; g.player.mana=100;
  swing();
  const n1=g.projs.filter(q=>q.from==='p'&&q.kind==='magic').length;
  start(3);
  const g2=globalThis.__dbg();
  g2.player.wTier=3; g2.player.mana=100;
  swing();
  const n3=g2.projs.filter(q=>q.from==='p'&&q.kind==='magic').length;
  ok('wizard tier3 = +1 bolt', n1===1&&n3===2, n1+' -> '+n3);
}
// 5. persists through death, resets on new run
{
  let g=start(0);
  g.player.wTier=3;
  g.player.invuln=0; g.player.hp=0; g.hpAcc=1e6; step(1); // die
  for(let i=0;i<120&&globalThis.__dbg().state==='dead';i++)step(1);
  g=globalThis.__dbg();
  ok('tier survives death', g.state==='play'&&g.player.wTier===3, 'state='+g.state+' tier='+g.player.wTier);
  g.state='title'; down('1'); step(3); // new run
  g=globalThis.__dbg();
  ok('tier resets on new run', g.state==='play'&&g.player.wTier===1, 'state='+g.state+' tier='+g.player.wTier);
}

console.log(results.join('\n'));
console.log(results.every(r=>r.startsWith('PASS'))?'ALL_TIER_TESTS_PASS':'TIER_TESTS_FAILED');
