// class differentiation probes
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

// start fresh as class index cls and place the player on a guaranteed >=10-tile clear horizontal run
function start(cls){
  globalThis.__dbg().state='title';
  down(String(cls+1)); step(3);
  const g=globalThis.__dbg();
  run: for(let y=0;y<44;y++)for(let x=1;x<54;x++){
    let clear=true;
    for(let k=0;k<11;k++) if(g.map[y*64+x+k]!==0){clear=false;break;}
    if(clear){g.player.x=(x+1)*32+16;g.player.y=y*32+16;break run;}
  }
  g.player.invuln=999; g.enemies=[]; g.projs=[];
  g.player.ang=0; g.player.dirx=1; g.player.diry=0;
  return g;
}
function putEnemy(g,dx,dy,hp){ g.enemies.push({type:'skeleton',x:g.player.x+dx,y:g.player.y+dy,r:11,spd:0,dmg:0,hp:hp||999,shoot:false,sc:99,wx:0,wt:9,kbx:0,kby:0,hit:0,ang:0}); return g.enemies[g.enemies.length-1]; }
function placeClearCleaveSpace(g){
  for(let y=2;y<42;y++)for(let x=1;x<62;x++){
    let clear=true;
    for(let oy=-1;oy<=1&&clear;oy++)for(let ox=0;ox<=1;ox++)
      if(g.map[(y+oy)*64+x+ox]!==0){clear=false;break;}
    if(clear){g.player.x=x*32+16;g.player.y=y*32+16;return true;}
  }
  return false;
}

// ---- 1. WARRIOR cleave: one swing hits enemies spread ±48° from facing
{
  const g=start(0);
  const open=placeClearCleaveSpace(g);
  const e1=putEnemy(g,30,0), e2=putEnemy(g,25,25), e3=putEnemy(g,25,-25);
  const hp0=[e1.hp,e2.hp,e3.hp];
  down(' '); step(2); up(' ');
  const hit=[e1,e2,e3].filter((e,i)=>e.hp<hp0[i]).length;
  ok('warrior cleave test has open space',open);
  ok('warrior cleave hits 3-wide', hit===3, hit+' enemies hit');
}
// ---- 2. VALKYRIE narrow arc: a 60° off-angle enemy is missed
{
  const g=start(1);
  const e1=putEnemy(g,25,0), e2=putEnemy(g,20,35);
  const hp0=[e1.hp,e2.hp];
  down(' '); step(2); up(' ');
  const hit=[e1,e2].filter((e,i)=>e.hp<hp0[i]).length;
  ok('valkyrie narrow arc misses 60°', hit===1, hit+' enemies hit (want 1)');
}
// ---- 3. VALKYRIE berserker: kill heals + frenzy
{
  const g=start(1);
  g.player.hp=50;
  const e=putEnemy(g,20,0,5);
  down(' '); step(4); up(' ');
  ok('valk kill heals (50->'+Math.round(g.player.hp)+')', g.player.hp>50 && !g.enemies.includes(e));
  ok('valk frenzy active', g.player.frenzyT>0);
}
// ---- 4. ELF dash: triggers, cd, invuln; and out-covers walking IN THE SAME MAP
{
  const g=start(2);
  for(const k of ['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Shift',' '])up(k); // clear any stuck keys from prior blocks
  const wx0=g.player.x, wy0=g.player.y;
  down('ArrowRight'); step(11); up('ArrowRight');
  const walkDist=Math.hypot(g.player.x-wx0,g.player.y-wy0);
  // return to same x, now dash
  g.player.x=wx0; g.player.y=wy0; g.player.dashT=0; g.player.dashCd=0;
  down('ArrowRight'); step(1);
  const bx=g.player.x, by0=g.player.y;
  down('Shift'); step(1); up('Shift');
  const dashing=g.player.dashT>0, cd=g.player.dashCd, inv=g.player.invuln;
  step(9); up('ArrowRight');
  const dashDist=Math.hypot(g.player.x-bx,g.player.y-by0);
  ok('elf dash triggers', dashing && cd>1 && inv>0, 'cd='+cd.toFixed(2)+' inv='+inv.toFixed(2));
  ok('dash covers > walk', dashDist>walkDist*1.5, 'dash='+dashDist.toFixed(0)+'px walk='+walkDist.toFixed(0)+'px');
}
// ---- 5. dash is ELF-only
{
  const g=start(0); down('Shift'); step(2); up('Shift');
  ok('warrior cannot dash', g.player.dashT<=0);
}
// ---- 6. WIZARD mana: casting spends; empty = zap only; regen over ~2s
{
  const g=start(3);
  const m0=g.player.mana;
  down(' '); step(2); up(' ');
  ok('wizard spends mana', g.player.mana<m0, m0+'->'+g.player.mana.toFixed(0));
  g.player.mana=0; g.player.atkT=0; g.projs=[];
  down(' '); step(1); up(' ');
  ok('no mana = zap not magic', g.projs.some(q=>q.kind==='zap') && !g.projs.some(q=>q.kind==='magic'));
  const mz=g.player.mana;
  step(125);
  ok('mana regens', g.player.mana>mz+15, mz.toFixed(0)+'->'+g.player.mana.toFixed(0)+' in 2s');
}
// ---- 7. per-class drain: wizard drains ~2x warrior
{
  const gw=start(0); const wh0=gw.player.hp; step(125);
  const wd=wh0-gw.player.hp;
  const wz=start(3); const zh0=wz.player.hp; step(125);
  const zd=zh0-wz.player.hp;
  if(zd<wd*1.5)console.log('DIAG: state='+wz.state+' cls='+wz.player.cls+' hp='+wz.player.hp.toFixed(2)+' zh0='+zh0+' drain='+wz.player.mods.drain+' regenT='+wz.player.regenT.toFixed(2)+' status='+JSON.stringify(wz.player.status)+' items='+wz.items.map(i=>i.type).join(',')+' lvl='+wz.level+' hitStop='+wz.hitStop);
  ok('drain wizard > warrior', zd>wd*1.5, 'warrior -'+wd.toFixed(1)+' wizard -'+zd.toFixed(1)+' over 2s');
}
// ---- 8. blue potion: wizard=mana, others=speed
{
  const gw=start(0); gw.player.spdT=0;
  gw.items.push({x:gw.player.x,y:gw.player.y,type:'potion',sub:'blue'});
  step(3);
  ok('blue potion = speed for warrior', gw.player.spdT>0);
  const gz=start(3); gz.player.mana=10;
  gz.items.push({x:gz.player.x,y:gz.player.y,type:'potion',sub:'blue'});
  step(3);
  ok('blue potion = mana for wizard', gz.player.mana===gz.player.maxMana && gz.player.spdT===0, 'mana='+gz.player.mana);
}
console.log(results.join('\n'));
console.log(results.every(r=>r.startsWith('PASS'))?'ALL_CLASS_TESTS_PASS':'SOME_FAILED');
