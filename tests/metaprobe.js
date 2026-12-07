// Souls banking, merchant unlocks, paladin, persistence (Task 14)
const H={};
const canvas={width:960,height:624,style:{},getContext:()=>ctxP,addEventListener:(t,f)=>{H[t]=f;}};
const texts=[]; // fillText capture [text, y] — merchant layout bounds checks (unlock ladder v1)
const ctxP=new Proxy({canvas},{get(t,p){if(p==='canvas')return canvas;if(p==='measureText')return()=>({width:10});if(p==='fillText')return(s,x,y)=>{texts.push([String(s),typeof y==='number'?y:null]);};if(!(p in t))t[p]=(...a)=>({addColorStop(){},width:10});return t[p];},set(t,p,v){t[p]=v;return true;}}); // fillText(text,x,y) — capture the Y axis (was (x,y)=>... storing X as "y": the 2026-12-07 bounds check read 480 = VW/2 for every centered row)
global.document={getElementById:()=>canvas,addEventListener:(t,f)=>{H[t]=f;}};
global.window=global;global.addEventListener=(t,f)=>{H[t]=f;};
let rafCb=null;global.requestAnimationFrame=cb=>{rafCb=cb;return 1;};
// localStorage stub seeded with an earned ACH save: boot-time deriveEarned must survive the
// unlocksSave->metaSet->NET path (TDZ regression — a boot call next to metaLoad() threw on real saves)
const store={teltnaug_ach_v1:JSON.stringify({dragon:1})};
global.localStorage={getItem:k=>(k in store?store[k]:null),setItem:(k,v)=>{store[k]=String(v);},removeItem:k=>{delete store[k];}};
let bootErr=null;
try{require('./teltnaug.js');}catch(e){bootErr=e;}
let t=0;const step=n=>{for(let i=0;i<n;i++){t+=16;const cb=rafCb;cb&&cb(t);}};
const down=k=>H.keydown({key:k,preventDefault(){}}), up=k=>H.keyup({key:k,preventDefault(){}});
const results=[];
const ok=(name,cond,detail)=>{results.push((cond?'PASS':'FAIL')+' '+name+(detail?' — '+detail:''));};
ok('boots with earned-ACH save (deriveEarned TDZ regression)',!bootErr,bootErr?'THREW: '+bootErr.message:'');
const toTitle=()=>{globalThis.__dbg().state='title';step(1);};
function start(cls){
  toTitle();
  down(String((cls||0)+1)); step(3);
  const g=globalThis.__dbg();
  if(g.state!=='play')return g;
  g.player.invuln=9999; g.enemies=[]; g.projs=[]; g.spawnT=9e9; g.items=[];
  g.player.strT=g.player.spdT=g.player.flyT=g.player.cloakT=0;
  g.player.ang=0; g.player.dirx=1; g.player.diry=0;
  return g;
}

globalThis.__hsReset&&globalThis.__hsReset();
globalThis.__metaReset();

// 1. dying banks floor(gold/500) souls
{
  const g=start(0);
  g.player.gold=1200; g.player.lives=0;
  g.player.invuln=0; g.player.hp=0; g.hpAcc=1e6;
  for(let i=0;i<150&&['play','dead'].includes(globalThis.__dbg().state);i++)step(1); // let the death fully resolve
  ok('souls banked on death', globalThis.__souls()===2, 'souls='+globalThis.__souls()+' state='+globalThis.__dbg().state);
  // clear the initials screen if it opened
  step(2);
  if(globalThis.__dbg().state==='entry'){down('Enter');step(2);}
  toTitle();
}
// 2. buy deducts, marks unlocked, single-purchase
{
  globalThis.__setSouls(50);
  ok('buy paladin ok', globalThis.__buy('paladin')===true&&globalThis.__souls()===20&&globalThis.__unlock('paladin')===true, 'souls='+globalThis.__souls());
  ok('double-buy refused', globalThis.__buy('paladin')===false&&globalThis.__souls()===20, 'souls='+globalThis.__souls());
  ok('broke refused', globalThis.__buy('regenCharm')===true && globalThis.__buy('extraLife')===false, 'souls='+globalThis.__souls()+' (regen charm took the last 20, extraLife@20 must refuse)');
}
// 3. locked class refuses; unlocked selects paladin
{
  globalThis.__metaReset();
  toTitle();
  down('5'); step(3);
  ok('locked paladin refuses entry', globalThis.__dbg().state==='title', 'state='+globalThis.__dbg().state);
  globalThis.__setSouls(30); globalThis.__buy('paladin');
  toTitle();
  down('5'); step(3);
  const g=globalThis.__dbg();
  ok('unlocked paladin plays', g.state==='play'&&g.player.cls===4, 'state='+g.state+' cls='+g.player.cls);
}
// 4. unlocks + souls survive reload (memory-fallback store)
{
  globalThis.__metaReset();
  globalThis.__setSouls(30);
  ok('buy bomb kit', globalThis.__buy('bombStart')===true, 'souls='+globalThis.__souls());
  globalThis.__metaReload();
  ok('souls persist reload', globalThis.__souls()===20, 'souls='+globalThis.__souls());
  ok('unlocks persist reload', globalThis.__unlock('bombStart')===true, 'bombStart='+globalThis.__unlock('bombStart'));
}
// 5. start bonuses apply on run start
{
  globalThis.__setSouls(100);
  globalThis.__buy('bombStart'); globalThis.__buy('regenCharm'); globalThis.__buy('extraLife');
  const g=start(0);
  ok('bomb kit granted', g.player.bombs===1, 'bombs='+g.player.bombs);
  ok('regen charm granted', g.player.regenT>0, 'regenT='+g.player.regenT.toFixed(1));
  ok('extra life granted', g.player.lives===4, 'lives='+g.player.lives);
}
// 6. paladin shockwave damages nearby enemies on its timer
{
  globalThis.__buy('paladin');
  const g=start(4);
  const e={type:'skeleton',x:g.player.x+60,y:g.player.y,r:11,spd:0,dmg:0,hp:100000,shoot:false,sc:99,wx:0,wt:9,kbx:0,kby:0,hit:0,ang:0,status:{}};
  g.enemies.push(e);
  const far={type:'skeleton',x:g.player.x+300,y:g.player.y,r:11,spd:0,dmg:0,hp:100000,shoot:false,sc:99,wx:0,wt:9,kbx:0,kby:0,hit:0,ang:0,status:{}};
  g.enemies.push(far);
  g.player.shockT=0.04;
  step(4);
  ok('shockwave hits within radius', e.hp===100000-15, 'hp lost='+(100000-e.hp));
  ok('shockwave spares distant', far.hp===100000, 'hp lost='+(100000-far.hp));
  ok('shockwave reset timer', g.player.shockT>7, 'shockT='+g.player.shockT.toFixed(1));
}
// 7. unlock ladder v1 (2026-12-06): feat-gated earned unlocks derived from ACH
{
  const hasHook=typeof globalThis.__grantAch==='function'&&typeof globalThis.__derive==='function';
  ok('ladder probe hooks exported (__grantAch/__derive)', hasHook, 'grant='+typeof globalThis.__grantAch+' derive='+typeof globalThis.__derive);
  const ach=id=>{if(hasHook)globalThis.__grantAch(id);};
  const derive=()=>{if(hasHook)globalThis.__derive();};

  // 7a. feat-locked items are never purchasable, even with a full wallet
  globalThis.__setSouls(100);
  ok('feat-locked unlock refuses purchase', hasHook&&globalThis.__buy('dragonskin')===false&&globalThis.__souls()===100, 'souls='+globalThis.__souls());

  // 7b. status DoT harness: drain zeroed, traps/enemies/items cleared, regen cleared, burn pinned at 10s
  //     burn is 6 dps -> 120 frames x 16ms = 1.92s -> ~11.52 hp; dragonskin must halve that
  const lossWith=(burn,frames)=>{const g=start(0);if(g.state!=='play')throw new Error('start failed: '+g.state);
    g.player.mods.drain=0;const hp0=g.player.hp;
    for(let i=0;i<frames;i++){g.enemies=[];g.projs=[];g.traps=[];g.items=[];g.spawnT=9e9;
      g.player.regenT=0;
      if(burn)g.player.status={burn:10};
      step(1);}
    return hp0-g.player.hp;};
  const F=120;
  const noDot=lossWith(false,F);
  const baseDot=lossWith(true,F)-noDot;
  ok('burn DoT baseline measurable', baseDot>9&&baseDot<14, 'dot='+baseDot.toFixed(2)+' noise='+noDot.toFixed(2));

  // 7c. DRAGONSLAYER feat earns DRAGONSKIN; DoT halves; still never purchasable
  ach('dragon'); derive();
  ok('dragonskin earned from DRAGONSLAYER feat', hasHook&&globalThis.__unlock('dragonskin')===true&&globalThis.__buy('dragonskin')===false, 'owned='+globalThis.__unlock('dragonskin'));
  const skinDot=lossWith(true,F)-lossWith(false,F);
  ok('dragonskin halves status DoT', hasHook&&skinDot>4&&skinDot<8&&skinDot<baseDot*0.7, 'skin='+skinDot.toFixed(2)+' base='+baseDot.toFixed(2));

  // 7d. EXTERMINATOR feat earns SOUL BOUNTY: banking 2000g pays 5 souls instead of 4
  ach('exterminator'); derive();
  ok('bounty earned from EXTERMINATOR feat', hasHook&&globalThis.__unlock('bounty')===true);
  globalThis.__setSouls(0);
  {const g=start(0);g.player.gold=2000;g.player.lives=0;g.player.regenT=0; // regenT=0: section 5 bought REGEN CHARM — regen would heal hp off 0 and block the death
   g.player.invuln=0;g.player.hp=0;g.hpAcc=1e6;
   for(let i=0;i<150&&['play','dead'].includes(globalThis.__dbg().state);i++)step(1);
   ok('bounty banks 2000g as 5 souls (+25%)', hasHook&&globalThis.__souls()===5, 'souls='+globalThis.__souls());
   step(2);if(globalThis.__dbg().state==='entry'){down('Enter');step(2);}toTitle();}

  // 7e. HOLLOW CROWN feat earns CROWNED (cosmetic): owned + renders without crashing
  ach('crown'); derive();
  ok('crowned earned from HOLLOW CROWN feat', hasHook&&globalThis.__unlock('crowned')===true);
  {const g=start(0);g.player.invuln=0;g.traps=[];step(30);
   ok('crowned renders without crash', globalThis.__dbg().state==='play','state='+globalThis.__dbg().state);}

  // 7f. merchant fits 7 rows: badges, dynamic hint, nothing past the canvas edge
  toTitle();texts.length=0;down('m');step(2);
  const mt=texts.slice();
  ok('merchant lists all 7 unlocks', [1,2,3,4,5,6,7].every(n=>mt.some(t=>t[0].indexOf(n+':')===0)), 'rows='+[1,2,3,4,5,6,7].filter(n=>mt.some(t=>t[0].indexOf(n+':')===0)).length);
  ok('merchant shows 3 EARNED badges', hasHook&&new Set(mt.filter(t=>/EARNED/.test(t[0])).map(t=>t[0])).size===3, 'earned='+new Set(mt.filter(t=>/EARNED/.test(t[0])).map(t=>t[0])).size+' (step(2) renders two frames — dedupe)');
  ok('merchant rows stay on canvas', mt.every(t=>t[1]===null||t[1]<=620), 'maxY='+Math.max.apply(null,mt.map(t=>t[1]||0)));
  ok('merchant hint is dynamic 1-7', mt.some(t=>/1-7/.test(t[0])));
  down('Escape');step(1);
}
globalThis.__metaReset();
console.log(results.join('\n'));
console.log(results.filter(r=>r.startsWith('PASS')).length+'/'+results.length+' -> '+(results.every(r=>r.startsWith('PASS'))?'ALL_META_TESTS_PASS':'META_TESTS_FAILED'));
