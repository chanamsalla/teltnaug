// shielded knight: front guard, flank, guard-break stun, respawn (Task 8)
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

let g_player_ref=null;
function start(cls){
  globalThis.__dbg().state='title';
  down(String(cls+1)); step(3);
  const g=globalThis.__dbg();
  g.player.invuln=9999; g.enemies=[]; g.projs=[]; g.spawnT=9e9; g.items=[]; g.player.strT=g.player.spdT=g.player.flyT=g.player.cloakT=g.player.regenT=0;
  g.player.ang=0; g.player.dirx=1; g.player.diry=0; g_player_ref=g.player;
  return g;
}
function putKnight(g,face){
  const e={type:'knight',x:g.player.x+36,y:g.player.y,r:12,spd:0,dmg:12,hp:10000,shoot:false,sc:99,
    wx:0,wt:9,kbx:0,kby:0,hit:0,ang:0,status:{},shield:true,guard:3,face};
  g.enemies.push(e); return e;
}
const swing=(e)=>{e.x=g_player_ref.x+36;e.kbx=0;e.kby=0;down(' ');step(2);up(' ');step(30);}; // re-place (knockback pulls him out of reach), then swing + cooldown

// 1-2. front vs flank damage
{
  let frontDmg=0, flankDmg=0;
  const g=start(0);
  const e=putKnight(g,Math.PI); // shield toward player
  swing(e);
  frontDmg=10000-e.hp;
  ok('front hit reduces guard', e.guard===2, 'guard='+e.guard);
  ok('front hit lands (chip)', frontDmg>0, 'chip dmg='+frontDmg);
  const g2=start(0);
  const e2=putKnight(g2,0); // shield turned away
  swing(e2);
  flankDmg=10000-e2.hp;
  ok('flank hit keeps guard', e2.guard===3, 'guard='+e2.guard);
  ok('front chip vs flank full (~5x)', flankDmg>frontDmg*3&&flankDmg<frontDmg*7, 'flank='+flankDmg+' front='+frontDmg);
}
// 3. guard break stuns; stunned knight frozen and harmless
{
  const g=start(0);
  const e=putKnight(g,Math.PI);
  swing(e); swing(e); swing(e);
  ok('guard broke into stun', e.guard===0&&e.stunT>0, 'guard='+e.guard+' stunT='+(e.stunT||0).toFixed(1));
  e.spd=300;
  const x0=e.x,y0=e.y; const hp0=g.player.hp;
  step(30);
  ok('stunned knight frozen', Math.abs(e.x-x0)<2&&Math.abs(e.y-y0)<2, 'moved '+(e.x-x0).toFixed(1)+','+(e.y-y0).toFixed(1));
  ok('stunned knight harmless', g.player.hp>=hp0-0.5, 'player hp '+hp0.toFixed(1)+' -> '+g.player.hp.toFixed(1)+' (drain allowance 0.5)');
}
// 4. stun expires and guard regenerates
{
  const g=start(0);
  const e=putKnight(g,Math.PI);
  swing(e); swing(e); swing(e);
  step(210); // 3.5s
  ok('stun wore off', !(e.stunT>0), 'stunT='+(e.stunT||0).toFixed(1));
  ok('guard restored', e.guard===3, 'guard='+e.guard);
}
// 5. knights actually spawn at level >= 2
{
  const g=start(0);
  g.level=3; g.enemies=[];
  const seen=new Set();
  for(let f=0;f<1500;f++){ g.spawnT=0; g.player.hp=g.player.maxhp; step(1); g.enemies.forEach(e=>seen.add(e.type)); g.enemies.length=0; }
  ok('knights spawn at L3', seen.has('knight'), 'types seen: '+[...seen].join(','));
}

console.log(results.join('\n'));
console.log(results.every(r=>r.startsWith('PASS'))?'ALL_KNIGHT_TESTS_PASS':'KNIGHT_TESTS_FAILED');
