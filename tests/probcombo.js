// kill-chain combo probes (Task 1)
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
  g.player.invuln=9999; g.enemies=[]; g.projs=[]; g.spawnT=9e9; g.player.strT=g.player.spdT=g.player.flyT=g.player.cloakT=g.player.regenT=0;
  g.player.ang=0; g.player.dirx=1; g.player.diry=0;
  return g;
}
function putEnemy(g,dx,dy,hp,dmg){ g.enemies.push({type:'skeleton',x:g.player.x+dx,y:g.player.y+dy,r:11,spd:0,dmg:dmg||0,hp:hp||999,shoot:false,sc:99,wx:0,wt:9,kbx:0,kby:0,hit:0,ang:0,status:{}}); return g.enemies[g.enemies.length-1]; }
function killOne(g){ const e=putEnemy(g,28,0,1); g.player.atkT=0; down(' '); step(2); up(' '); step(1); let n=0; while(g.hitStop>0&&n++<12) step(1); return !g.enemies.includes(e); }

// kills build combo, comboT refreshes
{
  const g=start(0); const p=g.player;
  const g0=p.gold;
  ok('kill1', killOne(g), 'combo now '+p.combo);
  ok('kill2', killOne(g), 'combo now '+p.combo);
  ok('kill3', killOne(g), 'combo now '+p.combo);
  ok('combo reaches 3', p.combo===3, 'combo='+p.combo);
  ok('kill coins at least base', p.gold-g0>=3, 'gained '+(p.gold-g0));
  // at high combo the kill coin itself rounds up
  p.combo=11; p.comboT=3; const gh=p.gold;
  killOne(g);
  ok('kill coin scales at high combo', p.gold-gh>=2, 'gained '+(p.gold-gh)+' at combo 11+');
}
// gold pickup scales with combo
{
  const g=start(0); const p=g.player;
  p.combo=3; p.comboT=3;
  const g0=p.gold;
  g.items.push({x:p.x+4,y:p.y,type:'gold',v:100});
  step(3);
  ok('pickup x1.3 at combo 3', p.gold-g0===130, 'gained '+(p.gold-g0));
  p.combo=0; const g1=p.gold;
  g.items.push({x:p.x+4,y:p.y,type:'gold',v:100});
  step(3);
  ok('pickup base with no combo', p.gold-g1===100, 'gained '+(p.gold-g1));
}
// goldMul mod stacks with combo
{
  const g=start(0); const p=g.player;
  p.combo=4; p.comboT=3; p.mods.goldMul=2;
  const g0=p.gold;
  g.items.push({x:p.x+4,y:p.y,type:'gold',v:100});
  step(3);
  ok('goldMul x2 stacks with combo', p.gold-g0===280, 'gained '+(p.gold-g0)+' expected 280 (1.4*2)');
}
// damage resets combo
{
  const g=start(0); const p=g.player;
  killOne(g); killOne(g);
  ok('combo before hit', p.combo===2, 'combo='+p.combo);
  p.invuln=0;
  const e=putEnemy(g,0,0,999,9); // body-contact damage
  step(2);
  ok('damage resets combo', p.combo===0&&p.comboT===0, 'combo='+p.combo+' t='+p.comboT.toFixed(2));
}
// combo decays after window
{
  const g=start(0); const p=g.player;
  p.combo=5; p.comboT=0.5;
  step(40); // ~0.67s
  ok('combo decays when window lapses', p.combo===0, 'combo='+p.combo);
}

console.log(results.join('\n'));
console.log(results.every(r=>r.startsWith('PASS'))?'ALL_COMBO_TESTS_PASS':'COMBO_TESTS_FAILED');
