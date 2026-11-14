// Final boss Sabbra-Man: spawn, phases, victory, endless (Task 19)
const H={};
const canvas={width:960,height:624,style:{},getContext:()=>ctxP,addEventListener:(t,f)=>{H[t]=f;}};
const ctxP=new Proxy({canvas},{get(t,p){if(p==='canvas')return canvas;if(p==='measureText')return()=>({width:10});if(!(p in t))t[p]=(...a)=>({addColorStop(){},width:10});return t[p];},set(t,p,v){t[p]=v;return true;}});
global.document={getElementById:()=>canvas,addEventListener:(t,f)=>{H[t]=f;}};
global.window=global;global.addEventListener=(t,f)=>{H[t]=f;};
let rafCb=null;global.requestAnimationFrame=cb=>{rafCb=cb;return 1;};
let soulsStore={};
global.localStorage={getItem:k=>soulsStore[k]??null,setItem:(k,v)=>{soulsStore[k]=String(v);},removeItem:k=>{delete soulsStore[k];}};
require('./gauntlet.js');
let t=0;const step=n=>{for(let i=0;i<n;i++){t+=16;const cb=rafCb;cb&&cb(t);}};
const down=k=>H.keydown({key:k,preventDefault(){}}), up=k=>H.keyup({key:k,preventDefault(){}});
const results=[];
const ok=(name,cond,detail)=>{results.push((cond?'PASS':'FAIL')+' '+name+(detail?' — '+detail:''));};
function enterGrailRoom(g){
  const gr=g.grailRoom, T=32;
  g.player.x=(gr.x+gr.w/2)*T; g.player.y=(gr.y+gr.h/2)*T+70; // just below the boss
  g.enemies.forEach(e=>{e.sc=0;e.tpCd=0;e.chargeT=0;});
  step(4); // room reveals on entry
}
function toFinal(){ // build level 9, stand in the grail room
  globalThis.__dbg().state='title';
  globalThis.__build(9);
  const g=globalThis.__dbg();
  g.state='play'; g.player.invuln=9999; g.spawnT=9e9;
  enterGrailRoom(g);
  return g;
}
// 1. level 9: boss instead of grail
{
  const g=toFinal();
  const b=g.enemies.find(e=>e.final);
  ok('level 9 spawns the final boss', !!b&&b.type==='sabbra'&&b.hp===600, b?'type='+b.type+' hp='+b.hp:'none');
  ok('boss holds the room, no grail item', !g.items.some(i=>i.type==='grail'), 'items: '+g.items.map(i=>i.type).join(','));
}
// 2. endless: level 10 restores the grail
{
  globalThis.__dbg().state='title';
  globalThis.__build(10);
  const g=globalThis.__dbg(); g.state='play'; g.player.invuln=9999; g.spawnT=9e9;
  enterGrailRoom(g);
  ok('level 10 grail returns', g.items.some(i=>i.type==='grail'), 'items: '+g.items.map(i=>i.type).join(','));
  ok('no final boss on level 10', !g.enemies.some(e=>e.final), 'enemies: '+g.enemies.map(e=>e.type).join(','));
}
// 3. phase 1 (hp>400): dark bolt spreads
{
  const g=toFinal();
  g.projs.length=0; let darkSeen=0;
  for(let i=0;i<200&&darkSeen<3;i++){ step(1); darkSeen+=g.projs.filter(q=>q.kind==='dark'&&q.from==='e').length; }
  ok('phase 1 fires dark bolts', darkSeen>=3, 'dark projs seen: '+darkSeen);
}
// 4. phase 2 (400>=hp>200): raises skeletons
{
  const g=toFinal();
  const b=g.enemies.find(e=>e.final);
  b.hp=300; b.tpCd=0;
  const before=g.enemies.filter(e=>e.type==='skeleton').length;
  step(250);
  const after=g.enemies.filter(e=>e.type==='skeleton').length;
  ok('phase 2 raises the dead', after>before, 'skeletons '+before+'->'+after);
}
// 5. phase 3 (hp<=200): charge frenzy
{
  const g=toFinal();
  const b=g.enemies.find(e=>e.final);
  b.hp=100; b.chargeT=0;
  let dashed=false;
  for(let i=0;i<150&&!dashed;i++){ step(2); if(b.dashT>0)dashed=true; }
  ok('phase 3 charge frenzy dashes', dashed, 'dashT seen='+dashed);
}
// 6. killing the boss -> win state + souls x3 bonus
{
  const g=toFinal();
  const b=g.enemies.find(e=>e.final);
  globalThis.__setSouls(0);
  g.player.gold=1000;
  globalThis.__hurt(b,9999,0,{});
  ok('boss death enters WIN state', g.state==='win', 'state='+g.state);
  ok('souls x3 victory bonus', globalThis.__souls()===6, 'souls='+globalThis.__souls());
  ok('win screen gold intact', g.player.gold>=1000&&g.player.gold<1010, 'gold='+g.player.gold);
}
// 7. ENTER banks the score with the WIN flag
{
  const g=globalThis.__dbg();
  down('Enter'); up('Enter');
  ok('win -> initials entry', g.state==='entry', 'state='+g.state);
  down('Enter'); up('Enter'); // accept CCC
  const hs=globalThis.__hs();
  const me=hs.find(e=>e.s>=1000&&e.s<1010&&e.w===1);
  ok('hiscore row flagged WIN', !!me, 'hs: '+JSON.stringify(hs));
}
// 8. E = endless descent keeps playing
{
  const g=toFinal();
  const b=g.enemies.find(e=>e.final);
  globalThis.__setSouls(0);
  globalThis.__hurt(b,9999,0,{});
  down('e'); up('e');
  ok('endless: E starts descent', g.state==='trans', 'state='+g.state);
  step(115);
  const g2=globalThis.__dbg();
  ok('endless: level 10 plays on', g2.state==='play'&&g2.level===10, 'state='+g2.state+' level='+g2.level);
}
console.log(results.join('\n'));
console.log(results.every(r=>r.startsWith('PASS'))?'ALL_FINALBOSS_TESTS_PASS':'FINALBOSS_TESTS_FAILED');
