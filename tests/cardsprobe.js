// pick-1-of-3 upgrade cards (Task 11)
const H={};
const canvas={width:960,height:624,style:{},getContext:()=>ctxP,addEventListener:(t,f)=>{H[t]=f;}};
const ctxP=new Proxy({canvas},{get(t,p){if(p==='canvas')return canvas;if(p==='measureText')return()=>({width:10});if(!(p in t))t[p]=(...a)=>({addColorStop(){},width:10});return t[p];},set(t,p,v){t[p]=v;return true;}});
global.document={getElementById:()=>canvas,addEventListener:(t,f)=>{H[t]=f;}};
global.window=global;global.addEventListener=(t,f)=>{H[t]=f;};
let rafCb=null;global.requestAnimationFrame=cb=>{rafCb=cb;return 1;};
const src=require('fs').readFileSync('./gauntlet.js','utf8');
require('./gauntlet.js');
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
const snap=p=>JSON.stringify({m:p.mods,hp:p.hp,mhp:p.maxhp,mn:p.mana,mx:p.maxMana});

// 1. grail pickup opens the card picker with 3 distinct cards
{
  let g=start(0);
  g.items.push({x:g.player.x,y:g.player.y,type:'grail',v:0});
  step(2);
  ok('grail opens cards', g.state==='cards', 'state='+g.state);
  const cs=g.cardChoices||[];
  ok('3 distinct cards', cs.length===3&&new Set(cs.map(c=>c.n)).size===3, 'cards: '+cs.map(c=>c.n).join(' / '));
}
// 2. pressing 1 applies the chosen card exactly once and resumes the descent
{
  let g=start(0);
  g.items.push({x:g.player.x,y:g.player.y,type:'grail',v:0});
  step(2);
  const before=snap(g.player);
  down('1'); up('1');
  ok('pick applies a mod', snap(g.player)!==before, 'player changed');
  ok('cards state exits to trans', g.state==='trans', 'state='+g.state);
  const after=snap(g.player);
  down('1'); up('1');
  ok('second press is a no-op', snap(g.player)===after, 'state='+g.state);
  const lvl0=g.level;
  step(120); // 2s transition
  g=globalThis.__dbg(); // buildLevel REPLACES G: must re-fetch
  ok('level advances after card', g.state==='play'&&g.level===lvl0+1, 'state='+g.state+' level='+g.level);
  // grail is reveal-gated: entering the grail room must place it
  const gr=g.grailRoom;
  g.player.x=(gr.x+gr.w/2)*32; g.player.y=(gr.y+gr.h/2)*32; g.player.invuln=9999;
  step(3);
  ok('new grail spawns on new level', g.items.some(i=>i.type==='grail')||g.state==='cards',
     'grails:'+g.items.filter(i=>i.type==='grail').length+' state:'+g.state);
}
// 3. pool integrity: shape + declared keys + real consumers in the game source
{
  const whitelist=['dmg','spd','arc','drain','goldMul','manaRegen','lifesteal','thorns','lucky','proj','shred','king','maxMana'];
  const cards=globalThis.__cards;
  let bad=[];
  for(const cd of cards){
    if(typeof cd.n!=='string'||typeof cd.d!=='string'||typeof cd.f!=='function'||!Array.isArray(cd.k))bad.push(cd.n+' shape');
    for(const k of cd.k){
      if(!whitelist.includes(k))bad.push(cd.n+':'+k);
      // key must be consumed somewhere besides its card definition and the default bag
      const uses = (k==='maxMana'
        ? (src.match(/p\.maxMana/g)||[]).length
        : (src.match(new RegExp('mods\\.'+k+'\\b','g'))||[]).length);
      const uses2=(src.match(new RegExp('\\b'+k+':','g'))||[]).length; // bag default + card
      if(uses<2&&uses+uses2<4)bad.push(cd.n+':'+k+' unconsumed('+uses+'/'+uses2+')');
    }
  }
  ok('all '+cards.length+' cards well-formed & consumed', bad.length===0, bad.join(', '));
}
// 4. the exotic consumers actually work in-game
{
  // SHIELDBREAKER: front hit becomes full damage, guard untouched
  let g=start(0);
  g.player.mods.shred=1;
  const e={type:'knight',x:g.player.x+36,y:g.player.y,r:12,spd:0,dmg:12,hp:100000,shoot:false,sc:99,wx:0,wt:9,kbx:0,kby:0,hit:0,ang:0,status:{},shield:true,guard:3,face:Math.PI};
  g.enemies.push(e);
  down(' '); step(2); up(' ');
  ok('shieldbreaker ignores guard', e.guard===3&&100000-e.hp>30, 'guard='+e.guard+' dmg='+(100000-e.hp));
  // VAMPIRE FANG
  g=start(0);
  g.player.mods.lifesteal=1; g.player.hp=g.player.maxhp-60;
  const d={type:'skeleton',x:g.player.x+36,y:g.player.y,r:11,spd:0,dmg:0,hp:100000,shoot:false,sc:99,wx:0,wt:9,kbx:0,kby:0,hit:0,ang:0,status:{}};
  g.enemies.push(d);
  const h0=g.player.hp;
  down(' '); step(2); up(' ');
  ok('lifesteal heals on hit', g.player.hp>h0+0.5, h0.toFixed(1)+' -> '+g.player.hp.toFixed(1));
  // THORNS
  g=start(0);
  g.player.mods.thorns=1; g.player.invuln=0;
  const m={type:'skeleton',x:g.player.x+20,y:g.player.y,r:11,spd:0,dmg:5,hp:100000,shoot:false,sc:99,wx:0,wt:9,kbx:0,kby:0,hit:0,ang:0,status:{}};
  g.enemies.push(m);
  step(2);
  ok('thorns punish contact', 100000-m.hp>=8, 'dmg='+(100000-m.hp));
  // COMBO KING
  g=start(0);
  g.player.mods.king=1; g.player.combo=0;
  const k1={type:'skeleton',x:g.player.x+36,y:g.player.y,r:11,spd:0,dmg:0,hp:1,shoot:false,sc:99,wx:0,wt:9,kbx:0,kby:0,hit:0,ang:0,status:{}};
  g.enemies.push(k1);
  const gold0=g.player.gold;
  down(' '); step(2); up(' ');
  ok('combo king doubles kill gold', g.player.gold-gold0>=2, 'gold+'+(g.player.gold-gold0));
  // ARROWSTORM (wizard)
  g=start(3);
  g.player.mods.proj=1;
  down(' '); step(2); up(' ');
  const np=g.projs.filter(q=>q.from==='p').length;
  ok('arrowstorm adds a projectile', np===2, 'projs='+np);
  // GOLD RUSH pickup
  g=start(0);
  g.player.mods.goldMul=1.25;
  g.items.push({x:g.player.x,y:g.player.y,type:'gold',v:100});
  const gg0=g.player.gold;
  step(2);
  ok('gold rush boosts pickups', g.player.gold-gg0>=125, 'gold+'+(g.player.gold-gg0));
}
// 5. picker deals without duplicates over many draws
{
  let dup=0;
  for(let i=0;i<200;i++){
    const c=globalThis.__pick();
    if(c.length!==3||new Set(c.map(x=>x.n)).size!==3)dup++;
  }
  ok('pickCards never duplicates (200 draws)', dup===0, 'dups:'+dup);
  let dead=0;
  for(let i=0;i<200;i++){
    if(globalThis.__pick({cls:0}).some(x=>x.cls&&!x.cls.includes(0)))dead++;
    if(globalThis.__pick({cls:3}).length!==3)dead++;
  }
  ok('class filter: no dead mana cards for melee, wizard still gets 3', dead===0, 'bad:'+dead);
}

console.log(results.join('\n'));
console.log(results.every(r=>r.startsWith('PASS'))?'ALL_CARDS_TESTS_PASS':'CARDS_TESTS_FAILED');
