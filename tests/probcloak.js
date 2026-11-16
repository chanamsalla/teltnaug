// invisibility cloak probes (Task 6)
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
  down(String(cls+1)); step(3);
  const g=globalThis.__dbg();
  g.player.invuln=9999; g.enemies=[]; g.projs=[]; g.spawnT=9e9; g.items=[]; g.player.strT=g.player.spdT=g.player.flyT=g.player.cloakT=g.player.regenT=0;
  g.player.ang=0; g.player.dirx=1; g.player.diry=0;
  return g;
}
function putE(g,dx,dy,hp,dmg,shoot){ g.enemies.push({type:'skeleton',x:g.player.x+dx,y:g.player.y,r:11,spd:100,dmg:dmg||0,hp:hp||9999,shoot:!!shoot,sc:0,wx:Math.PI,wt:999,kbx:0,kby:0,hit:0,ang:0,status:{}}); return g.enemies[g.enemies.length-1]; }

// 1. cloak pickup grants time
{
  const g=start(0); const p=g.player;
  g.items.push({x:p.x,y:p.y,type:'cloak',v:0});
  step(3);
  ok('cloak pickup grants cloakT', p.cloakT>5, 'cloakT='+p.cloakT.toFixed(2));
}
// 2. enemies stop homing while cloaked (wander away), home in when visible
{
  const g=start(0); const p=g.player;
  const e=putE(g,-150,0); e.type='ghost'; // ghosts ignore walls so homing is measurable anywhere
  const d0=Math.hypot(p.x-e.x,p.y-e.y);
  step(60);
  const visClosure=d0-Math.hypot(p.x-e.x,p.y-e.y); // should be large positive (chase)
  g.player.cloakT=5;
  const e2=putE(g,-150,0); e2.type='ghost';
  const c0=Math.hypot(p.x-e2.x,p.y-e2.y);
  step(60);
  const cloakClosure=c0-Math.hypot(p.x-e2.x,p.y-e2.y); // should be negative (wanders away)
  ok('visible enemy closes', visClosure>60, 'closed '+visClosure.toFixed(0)+'px');
  ok('cloaked enemy does not close', cloakClosure<0, 'closure '+cloakClosure.toFixed(0)+'px (negative = moving away)');
}
// 3. shooters hold fire while cloaked
{
  const g=start(0); const p=g.player;
  const e=putE(g,-200,0,9999,0,true); e.type='ghost';
  for(let f=0;f<60&&e.sc<=0;f++)step(1); // should fire almost immediately at 200px
  const shotWhenVisible=e.sc>0; // sc resets to 2.2 only when a shot actually happens
  e.sc=0; g.projs=[]; p.cloakT=5;
  step(30);
  ok('cloaked: no enemy shots', shotWhenVisible&&g.projs.length===0, 'shotWhenVisible='+shotWhenVisible+' projs after cloaked frames='+g.projs.length);
}
// 4. attacking breaks the cloak
{
  const g=start(0); const p=g.player;
  p.cloakT=5; p.atkT=0;
  down(' '); step(2); up(' ');
  ok('attack breaks cloak', p.cloakT===0, 'cloakT='+p.cloakT);
}
// 5. contact damage still lands while cloaked (bodies are real)
{
  const g=start(0); const p=g.player;
  p.invuln=0; p.cloakT=5;
  const e=putE(g,0,0,9999,12); e.spd=0;
  const hp0=p.hp;
  step(2);
  ok('contact damage while cloaked', p.hp<hp0, 'hp '+hp0+' -> '+p.hp);
}
// 6. cloak expires on its own
{
  const g=start(0); const p=g.player;
  p.cloakT=0.3; step(30);
  ok('cloak expires', p.cloakT<=0, 'cloakT='+p.cloakT.toFixed(2));
}

console.log(results.join('\n'));
console.log(results.every(r=>r.startsWith('PASS'))?'ALL_CLOAK_TESTS_PASS':'CLOAK_TESTS_FAILED');
