// modifier-bag probes (Task 0.3)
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
  g.player.strT=g.player.spdT=g.player.flyT=g.player.cloakT=g.player.regenT=0;
  run: for(let y=0;y<44;y++)for(let x=1;x<54;x++){
    let clear=true;
    for(let k=0;k<11;k++) if(g.map[y*64+x+k]!==0){clear=false;break;}
    if(clear){g.player.x=(x+1)*32+16;g.player.y=y*32+16;break run;}
  }
  g.player.invuln=9999; g.enemies=[]; g.projs=[]; g.spawnT=9e9;
  g.player.ang=0; g.player.dirx=1; g.player.diry=0;
  return g;
}
function putEnemy(g,dx,dy,hp){ g.enemies.push({type:'skeleton',x:g.player.x+dx,y:g.player.y+dy,r:11,spd:0,dmg:0,hp:hp||999,shoot:false,sc:99,wx:0,wt:9,kbx:0,kby:0,hit:0,ang:0,status:{}}); return g.enemies[g.enemies.length-1]; }

// defaults exist and are neutral
{
  const g=start(0);
  const m=g.player.mods;
  ok('mods defaults neutral', m.dmg===1&&m.spd===1&&m.arc===1&&m.drain===1&&m.goldMul===1&&m.manaRegen===1&&m.lifesteal===0&&m.thorns===0, JSON.stringify(m));
}
// dmg x2
{
  const g=start(0); const p=g.player;
  const e=putEnemy(g,28,0,999999);
  const h0=e.hp; p.atkT=0; down(' '); step(2); up(' '); const base=h0-e.hp;
  e.hp=999999; p.mods.dmg=2; p.atkT=0; down(' '); step(2); up(' '); const dbl=999999-e.hp;
  ok('mods.dmg doubles melee', dbl===base*2, base+' -> '+dbl);
}
// spd x2
{
  const g=start(0); const p=g.player;
  const x0=p.x; down('ArrowRight'); step(10); up('ArrowRight'); const base=p.x-x0;
  p.x=x0; // re-walk from the SAME spot so neither walk clamps at the wall differently
  const x1=p.x; p.mods.spd=2; down('ArrowRight'); step(10); up('ArrowRight'); const dbl=p.x-x1;
  ok('mods.spd doubles speed', Math.abs(dbl/base-2)<0.05, (dbl/base).toFixed(3));
}
// drain x0
{
  const g=start(0); const p=g.player; p.hp=100000; p.maxhp=100000;
  const a0=p.hp; step(60); const loss=a0-p.hp;
  ok('drain runs at default', loss>0, 'loss '+loss.toFixed(2));
  p.mods.drain=0; const b0=p.hp; step(60);
  ok('mods.drain=0 stops drain', p.hp===b0, 'hp same: '+(p.hp===b0));
}
// arc x3 widens valkyrie's narrow swing
{
  const g=start(1); const p=g.player;
  const e=putEnemy(g,20,35,999999); // ~60 deg off — outside valkyrie's 0.9rad arc
  p.atkT=0; down(' '); step(2); up(' ');
  const missed=e.hp===999999;
  e.atkFx=0; p.mods.arc=3; p.atkT=0; down(' '); step(2); up(' ');
  const hitWider=e.hp<999999;
  ok('mods.arc widens swing', missed&&hitWider, 'base missed='+missed+' widened hit='+hitWider);
}
// wizard mana regen x2
{
  const g=start(3); const p=g.player;
  p.mana=10; step(30); const r1=p.mana-10;
  p.mana=10; p.mods.manaRegen=2; step(30); const r2=p.mana-10;
  ok('mods.manaRegen doubles regen', Math.abs(r2/r1-2)<0.1, r1.toFixed(1)+' -> '+r2.toFixed(1));
}

console.log(results.join('\n'));
console.log(results.every(r=>r.startsWith('PASS'))?'ALL_MODS_TESTS_PASS':'MODS_TESTS_FAILED');
