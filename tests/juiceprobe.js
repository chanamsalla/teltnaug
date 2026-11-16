// juice pack probes: deterministic crits, hit-stop, low-hp flag (Task 3)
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
  g.player.invuln=9999; g.enemies=[]; g.projs=[]; g.spawnT=9e9; g.items=[];
  g.player.ang=0; g.player.dirx=1; g.player.diry=0;
  return g;
}
function putE(g,dx,dy,hp){ g.enemies.push({type:'skeleton',x:g.player.x+dx,y:g.player.y+dy,r:11,spd:0,dmg:0,hp:hp||999999,shoot:false,sc:99,wx:0,wt:9,kbx:0,kby:0,hit:0,ang:0,status:{}}); return g.enemies[g.enemies.length-1]; }
function swing(g,e){ if(e){e.x=g.player.x+28;e.y=g.player.y;e.kbx=0;e.kby=0;} g.player.atkT=0; g.hitStop=0; down(' '); step(2); up(' '); }

// 1. every 8th player hit is a 2x crit
{
  const g=start(0);
  const e=putE(g,28,0,1e9);
  const hits=[]; let prev=e.hp;
  for(let i=0;i<8;i++){ swing(g,e); hits.push(prev-e.hp); prev=e.hp; }
  const base=hits[0];
  ok('7 normal hits then crit', hits.slice(0,7).every(h=>h===base)&&hits[7]===base*2, 'hits='+hits.join(','));
}
// 2. crit floater says CRIT
{
  const g=start(0);
  const e=putE(g,28,0,1e9);
  g.floaters=[];
  for(let i=0;i<8;i++) swing(g,e);
  ok('CRIT floater shown', g.floaters.some(f=>f.txt.startsWith('CRIT')), g.floaters.slice(0,10).map(f=>f.txt).join(','));
}
// 3. lucky crits more often
{
  const g=start(0);
  g.player.mods.lucky=3; // every 5
  const e=putE(g,28,0,1e9);
  const hits=[]; let prev=e.hp;
  for(let i=0;i<5;i++){ swing(g,e); hits.push(prev-e.hp); prev=e.hp; }
  const base=hits[0];
  ok('lucky: crit on hit 5 of 5', hits[4]===base*2, 'hits='+hits.join(','));
}
// 4. hit-stop freezes the world ~45ms after a kill
{
  const g=start(0);
  const victim=putE(g,28,0,1);
  swing(g); // kills it -> hitStop set
  ok('hitStop armed on kill', (g.hitStop||0)>0, 'hitStop='+(g.hitStop||0).toFixed(3));
  const watcher=putE(g,-150,0,1e99); watcher.spd=400; watcher.dmg=0; watcher.type='ghost';
  const x0=watcher.x;
  step(2); // ~33ms < 45ms -> frozen
  const dxFrozen=watcher.x-x0;
  step(6); // past the freeze
  const dxAfter=watcher.x-x0;
  ok('world frozen during hitStop', dxFrozen===0, 'moved '+dxFrozen.toFixed(2)+' during stop');
  ok('world resumes after hitStop', dxAfter>5, 'moved '+dxAfter.toFixed(2)+' after');
}
// 5. low-hp flag
{
  const g=start(0); const p=g.player;
  p.hp=p.maxhp; step(1);
  const hi=g.lowHp;
  p.hp=p.maxhp*0.2; step(1);
  ok('lowHp flag toggles', !hi&&g.lowHp===true, 'full:'+hi+' at20%:'+g.lowHp);
}
// 6. DoT kills do not count toward crit rhythm (quiet)
{
  const g=start(0);
  const e=putE(g,300,0,5);
  e.status.poison=2;
  step(80);
  ok('DoT does not increment crit counter', (g.player.critCount||0)===0, 'critCount='+(g.player.critCount||0));
}

console.log(results.join('\n'));
console.log(results.every(r=>r.startsWith('PASS'))?'ALL_JUICE_TESTS_PASS':'JUICE_TESTS_FAILED');
