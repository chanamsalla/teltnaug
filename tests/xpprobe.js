// XP kills -> run level-ups via the card picker (Task 12)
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

// 1. kills grant XP
{
  let g=start(0);
  dummy(g); swing();
  ok('kill grants xp', g.player.xp===1&&g.player.xpLvl===1, 'xp='+g.player.xp+' lvl='+g.player.xpLvl);
}
// 2. crossing the threshold opens the xp card picker
{
  let g=start(0);
  g.player.xp=globalThis.__xpneed(1)-1; // one kill short
  dummy(g); swing();
  ok('threshold opens xp picker', g.state==='cards'&&g.cardKind==='xp', 'state='+g.state+' kind='+g.cardKind);
  const names=(g.cardChoices||[]).map(c=>c.n).join(',');
  ok('xp cards are VITALITY/POWER/HASTE', names==='VITALITY,POWER,HASTE', names);
}
// 3. pick applies once, consumes a level, resumes play
{
  let g=start(0);
  g.player.xp=globalThis.__xpneed(1)-1;
  dummy(g); swing(); // triggers
  const mhp0=g.player.maxhp, dmg0=g.player.mods.dmg;
  down('1'); up('1');
  g=globalThis.__dbg();
  ok('pick resumes play', g.state==='play', 'state='+g.state);
  ok('pick consumed one level', g.player.xp===0&&g.player.xpLvl===2, 'xp='+g.player.xp+' lvl='+g.player.xpLvl);
  const changed=(g.player.maxhp!==mhp0)|| (g.player.mods.dmg!==dmg0);
  ok('one stat applied', changed, 'maxhp '+mhp0+'->'+g.player.maxhp+' dmg '+dmg0+'->'+g.player.mods.dmg);
  down('1'); up('1');
  ok('second press no-op', g.player.xp===0&&g.player.xpLvl===2&&g.state==='play', 'state='+g.state+' xp='+g.player.xp+' lvl='+g.player.xpLvl);
}
// 4. double level chains a second prompt, then settles
{
  let g=start(0);
  g.player.xp=75; // need(1)=20, need(2)=53 -> 76 total buys two levels
  dummy(g); swing();
  ok('first xp prompt', g.state==='cards'&&g.cardKind==='xp', 'state='+g.state);
  down('1'); up('1');
  ok('chained second prompt', g.state==='cards'&&g.cardKind==='xp'&&g.player.xpLvl===2, 'state='+g.state+' lvl='+g.player.xpLvl);
  down('1'); up('1');
  ok('settles at level 3', g.state==='play'&&g.player.xpLvl===3, 'state='+g.state+' lvl='+g.player.xpLvl+' xp='+g.player.xp);
}
// 5. XP survives a level descent (grail -> boon -> next level)
{
  let g=start(0);
  g.player.xp=5; g.player.xpLvl=2;
  g.items.push({x:g.player.x,y:g.player.y,type:'grail',v:0});
  step(2);
  ok('grail still shows boon (not xp)', g.state==='cards'&&g.cardKind==='boon', 'state='+g.state+' kind='+g.cardKind);
  down('1'); up('1');
  step(140);
  g=globalThis.__dbg();
  ok('xp persists into next level', g.state==='play'&&g.player.xp===5&&g.player.xpLvl===2, 'state='+g.state+' xp='+g.player.xp+' lvl='+g.player.xpLvl);
}
// 6. no prompt below threshold
{
  let g=start(0);
  g.player.xp=globalThis.__xpneed(1)-1;
  step(20);
  ok('no prompt below threshold', g.state==='play', 'state='+g.state);
}

console.log(results.join('\n'));
console.log(results.every(r=>r.startsWith('PASS'))?'ALL_XP_TESTS_PASS':'XP_TESTS_FAILED');
