// combat status application probes (Task 2)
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
function putE(g,type,dx,dy,hp,dmg){ g.enemies.push({type,x:g.player.x+dx,y:g.player.y+dy,r:12,spd:0,dmg:dmg||0,hp:hp||999,shoot:false,sc:99,wx:0,wt:9,kbx:0,kby:0,hit:0,ang:0,status:{}}); return g.enemies[g.enemies.length-1]; }

// 1. dragon body contact burns
{
  const g=start(0); const p=g.player; p.invuln=0;
  putE(g,'dragon',0,0,999,0);
  step(1);
  ok('dragon contact applies burn', p.status.burn>0, JSON.stringify(p.status));
}
// 2. dragon fireball burns, ghost orb chills
{
  const g=start(0); const p=g.player; p.invuln=0;
  g.projs.push({x:p.x+8,y:p.y,vx:0,vy:0,dmg:0,kind:'fire',life:1,from:'e'});
  step(1);
  ok('fireball applies burn', p.status.burn>0, JSON.stringify(p.status));
  p.status={}; p.invuln=0;
  g.projs.push({x:p.x-8,y:p.y,vx:0,vy:0,dmg:0,kind:'orb',life:1,from:'e'});
  step(1);
  ok('ghost orb applies chill', p.status.chill>0, JSON.stringify(p.status));
}
// 3. burn DoT at 6dps on top of drain
{
  const g=start(0); const p=g.player; p.hp=100000; p.maxhp=100000;
  const a0=p.hp; step(30); const base=a0-p.hp;
  p.hp=100000; p.status.burn=5;
  const b0=p.hp; step(30); const burned=b0-p.hp;
  const extra=burned-base; // 0.5s of 6dps = 3
  ok('burn ~6dps', Math.abs(extra-3)<0.5, 'extra over 0.5s: '+extra.toFixed(2));
}
// 4. DoT shows damage numbers
{
  const g=start(0); const p=g.player;
  p.hp=100000; p.maxhp=100000; p.status.burn=5; g.floaters=[];
  step(35);
  const dotNum=g.floaters.some(f=>f.txt[0]==='-'&&f.col==='#ff7a2a');
  ok('burn shows damage number', dotNum, 'floaters: '+g.floaters.map(f=>f.txt).join(','));
}
// 5. amber potion cleanses everything
{
  const g=start(0); const p=g.player;
  p.status={poison:5,burn:5,chill:5,curse:5};
  g.items.push({x:p.x,y:p.y,type:'potion',sub:'amber',v:0});
  step(3);
  ok('amber cleanses all statuses', Object.keys(p.status).length===0, JSON.stringify(p.status));
}
// 6. chilled dragon contact still chills... no: chill from contact is ghost-only by design; verify dragon contact does NOT chill
{
  const g=start(0); const p=g.player; p.invuln=0;
  putE(g,'dragon',0,0,999,0);
  step(1);
  ok('dragon does not chill', !p.status.chill, JSON.stringify(p.status));
}

console.log(results.join('\n'));
console.log(results.every(r=>r.startsWith('PASS'))?'ALL_STATUSEFFECTS_TESTS_PASS':'STATUSEFFECTS_TESTS_FAILED');
