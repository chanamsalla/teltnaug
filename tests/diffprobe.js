// Difficulty tiers (P1-5): casual / normal / brutal from GAME_CFG.difficulties — one scalar
// table applied at the drain, spawn-interval, spawn-cap and boss-HP sites; casual counts as one
// assist (hiscore * flag + 0.6x), brutal never does. normal must be a byte-for-byte no-op.
const H={};
const canvas={width:960,height:624,style:{},getContext:()=>ctxP,addEventListener:(t,f)=>{H[t]=f;}};
const ctxP=new Proxy({canvas},{get(t,p){if(p==='canvas')return canvas;if(p==='measureText')return()=>({width:10});if(!(p in t))t[p]=(...a)=>({addColorStop(){},width:10});return t[p];},set(t,p,v){t[p]=v;return true;}});
global.document={getElementById:()=>canvas,addEventListener:(t,f)=>{H[t]=f;}};
global.window=global;global.addEventListener=(t,f)=>{H[t]=f;};
let rafCb=null;global.requestAnimationFrame=cb=>{rafCb=cb;return 1;};
const store={};
global.localStorage={getItem:k=>(k in store)?store[k]:null,setItem:(k,v)=>{store[k]=String(v);},removeItem:k=>{delete store[k];}};
require('./teltnaug.js');
const g=()=>globalThis.__dbg(), O=()=>globalThis.__opts();
let t=0;const step=n=>{for(let i=0;i<n;i++){t+=16;const cb=rafCb;cb&&cb(t);}};
const down=k=>H.keydown({key:k,preventDefault(){}}),up=k=>H.keyup({key:k,preventDefault(){}});
const results=[];
const ok=(name,cond,detail)=>{results.push((cond?'PASS':'FAIL')+' '+name+(detail?' — '+detail:''));};
const freshRun=()=>{ // solo warrior, no pressure: no spawns, no enemies, no traps
  g().state='title';down('1');up('1');step(2);
  const G=g();G.spawnT=9e9;G.enemies=[];G.projs=[];G.traps=[];G.pendingP2=false;G.p2pick=false;G.paused=false;
  return G;
};
step(3);

// 1. config shape + defaults
{
  const cfg=globalThis.__cfg;
  const d=cfg.difficulties;
  ok('three tiers configured',d&&d.casual&&d.normal&&d.brutal,Object.keys(d||{}).join(','));
  ok('default tier is normal',cfg.defaultDifficulty==='normal'&&O().difficulty==='normal','def='+cfg.defaultDifficulty+' opts='+O().difficulty);
  ok('normal tier is a no-op (all scalars 1)',d.normal.drainMul===1&&d.normal.spawnCapMul===1&&d.normal.spawnIntMul===1&&d.normal.bossHpMul===1,JSON.stringify(d.normal));
  ok('casual counts as an assist',d.casual.assist===true&&d.brutal.assist===false,'');
}
// 2. drain scalar: casual halves the per-frame HP drain vs normal (exact, warrior drain 0.7/s)
{
  const measure=tier=>{
    globalThis.__setOpt('difficulty',tier);
    const G=freshRun();
    const h0=G.player.hp;step(1);
    return h0-G.player.hp;
  };
  const dn=measure('normal'),dc=measure('casual'),db=measure('brutal');
  ok('normal drains at the base rate',dn>0&&Math.abs(dn-0.7*0.016)<1e-9,'dn='+dn);
  ok('casual drain = normal x 0.5 exactly',Math.abs(dc-dn*0.5)<1e-12,'dc='+dc+' dn*0.5='+dn*0.5);
  ok('brutal drain = normal x 1.5 exactly',Math.abs(db-dn*1.5)<1e-9,'db='+db);
  globalThis.__setOpt('difficulty','normal');
}
// 3. spawn-interval scalar: the reset cadence scales exactly (gentle assist multiplies on top)
{
  const measure=tier=>{
    globalThis.__setOpt('difficulty',tier);
    const G=freshRun();
    G.spawnT=0.001;step(1); // one frame: spawnT<=0 fires, cadence resets
    return G.spawnT;
  };
  const base=Math.max(0.7,2.3-1*0.15); // level 1 cadence
  const tn=measure('normal'),tc=measure('casual'),tb=measure('brutal');
  ok('normal cadence = base exactly',Math.abs(tn-base*1)<1e-12,'tn='+tn+' base='+base);
  ok('casual cadence = base x 1.4 exactly',Math.abs(tc-base*1.4)<1e-9,'tc='+tc);
  ok('brutal cadence = base x 0.75 exactly',Math.abs(tb-base*0.75)<1e-9,'tb='+tb);
  ok('gentle assist still stacks on top',(()=>{globalThis.__setOpt('difficulty','casual');globalThis.__setOpt('gentle',true);const G=freshRun();G.spawnT=0.001;step(1);const v=G.spawnT;globalThis.__setOpt('gentle',false);globalThis.__setOpt('difficulty','normal');return Math.abs(v-base*1.4*1.6)<1e-9;})(),'');
  globalThis.__setOpt('difficulty','normal');
}
// 4. boss-HP scalar: milestone boss HP scales by the tier (BOSS_DEFS[5].hp = 420)
{
  const bossHp=tier=>{
    globalThis.__setOpt('difficulty',tier);
    const G=freshRun();
    const e=globalThis.__milestoneBoss(5);
    return e?e.hp:-1;
  };
  ok('normal boss hp = 420 unchanged',bossHp('normal')===420,'hp='+bossHp('normal'));
  ok('casual boss hp = round(420 x 0.75) = 315',bossHp('casual')===315,'hp='+bossHp('casual'));
  ok('brutal boss hp = round(420 x 1.4) = 588',bossHp('brutal')===588,'hp='+bossHp('brutal'));
  globalThis.__setOpt('difficulty','normal');
}
// 5. spawn-cap scalar: at 8 live enemies on level 1 (cap = round((8+3) x mul)), casual (8) is
//    full and refuses; normal (11) and brutal (15) still spawn. Dummies are never updated (no
//    frame steps between fill and assert), so the cap gate is the only thing under test.
{
  const capTest=tier=>{
    globalThis.__setOpt('difficulty',tier);
    const G=freshRun();
    G.enemies=Array.from({length:8},()=>({x:0,y:0,type:'skeleton',r:10,spd:0,dmg:0,hp:1,hpMax:1,status:{}}));
    globalThis.__spawn();
    return G.enemies.length;
  };
  ok('casual cap (8) refuses the 9th enemy',capTest('casual')===8,'n='+capTest('casual'));
  ok('normal cap (11) spawns the 9th',capTest('normal')>=9&&capTest('normal')<=12,'n='+capTest('normal')); // spider packs add 4 — count the delta, not the exact total
  ok('brutal cap (15) spawns the 9th',capTest('brutal')>=9&&capTest('brutal')<=12,'n='+capTest('brutal'));
  globalThis.__setOpt('difficulty','normal');
}
// 6. persistence: the tier survives reload; invalid saved values fall back to normal
{
  globalThis.__setOpt('difficulty','brutal');
  globalThis.__optsReload();
  ok('chosen tier survives reload',O().difficulty==='brutal','diff='+O().difficulty);
  store['teltnaug_opts_v1']=JSON.stringify(Object.assign({},O(),{difficulty:'nightmare'}));
  globalThis.__optsReload();
  ok('invalid saved tier falls back to the default',O().difficulty==='normal','diff='+O().difficulty);
  globalThis.__optsReset();
}
// 7. the options screen exposes the row and cycles it (keyboard path used by testopts/menulayout)
{
  const rows=globalThis.__optRows;
  const i=rows.findIndex(r=>r.id==='difficulty');
  ok('DIFFICULTY row exists in OPT_ROWS',i>=0,'idx='+i);
  ok('row cycles the tier list',rows[i]&&Array.isArray(rows[i].cycle)&&rows[i].cycle.join(',')==='casual,normal,brutal',rows[i]?rows[i].cycle.join(','):'missing');
}
console.log(results.join('\n'));
console.log(results.every(r=>r.startsWith('PASS'))?'ALL_DIFF_TESTS_PASS':'DIFF_TESTS_FAILED');
if(!results.every(r=>r.startsWith('PASS')))process.exitCode=1;