// seedprobe.js — P2-4 custom seeds: ?seed= boot parse, deterministic dungeon replay (same seed ->
// same level-1 map), daily mode still overrides, and seeded runs print their seed on over/win.
global.location={search:'?seed=4242&touch=off'}; // parsed once at boot, before require()
const H={};
const canvas={width:960,height:624,style:{},getContext:()=>ctxP,addEventListener:(t,f)=>{H[t]=f;}};
const TEXTS=[];
const ctxP=new Proxy({canvas},{get(t,p){if(p==='canvas')return canvas;if(p==='measureText')return()=>({width:10});if(!(p in t))t[p]=(...a)=>({addColorStop(){},width:10});return t[p];},set(t,p,v){t[p]=v;return true;}});
ctxP.fillText=(txt)=>{TEXTS.push(String(txt));};
global.document={getElementById:()=>canvas,addEventListener:(t,f)=>{H[t]=f;}};
global.window=global;global.addEventListener=(t,f)=>{H[t]=f;};
let rafCb=null;global.requestAnimationFrame=cb=>{rafCb=cb;return 1;};
let store={};
global.localStorage={getItem:k=>store[k]??null,setItem:(k,v)=>{store[k]=String(v);},removeItem:k=>{delete store[k];}};
require('./teltnaug.js');
const g=()=>globalThis.__dbg();
const results=[];
const ok=(name,cond,detail)=>results.push((cond?'PASS':'FAIL')+' '+name+(detail?' — detail: '+detail:''));
let t=0;const step=n=>{for(let i=0;i<n;i++){t+=16;const cb=rafCb;cb&&cb(t);}};
const down=k=>H.keydown({key:k,preventDefault(){}}), up=k=>H.keyup({key:k,preventDefault(){}});
const mapHash=()=>{let h=2166136261;const m=g().map;for(let i=0;i<m.length;i++){h^=m[i];h=Math.imul(h,16777619);}return h>>>0;};
const startRun=()=>{g().state='title';step(2);down('1');up('1');step(3);};

// 1) ?seed=4242 parsed at boot; text seeds hash stably; numeric strings pass through
{
  ok('?seed=4242 parsed at boot',globalThis.__customSeed()===4242,'seed='+globalThis.__customSeed());
  const a=globalThis.__seedText('hello'),b=globalThis.__seedText('hello'),c=globalThis.__seedText('hellp');
  ok('text seeds hash stably',a===b&&a!==c&&a>0,'a='+a+' c='+c);
  ok('numeric seed text passes through',globalThis.__seedText('777')===777,'');
  ok('empty seed stays random (0)',globalThis.__seedText('')===0,'v='+globalThis.__seedText(''));
}
// 2) determinism: same seed -> same level-1 map; different seed -> different map
{
  globalThis.__setOpt('tutorialSeen',true);
  globalThis.__setCustomSeed(12345);
  g().dailyMode=false; g().rushMode=false;
  startRun(); const h1=mapHash(); const rs1=g().runSeed;
  startRun(); const h2=mapHash();
  ok('same seed rebuilds the same level-1 map',h1===h2&&h1!==0,h1+' vs '+h2);
  ok('run records its seed',rs1===12345,'runSeed='+rs1);
  globalThis.__setCustomSeed(54321);
  startRun(); const h3=mapHash();
  ok('different seed builds a different map',h3!==h1,h1+' vs '+h3);
}
// 3) daily mode overrides the custom seed (Task 24 semantics preserved)
{
  const d=new Date(),expect=d.getFullYear()*10000+(d.getMonth()+1)*100+d.getDate();
  g().dailyMode=true;
  startRun();
  ok('daily mode overrides ?seed=',g().runSeed===expect,'runSeed='+g().runSeed+' expected='+expect);
  g().dailyMode=false;
}
// 4) over/win screens print the seed for sharing; random runs print none
{
  globalThis.__setCustomSeed(777);
  g().dailyMode=false;
  startRun();
  g().state='over'; TEXTS.length=0; step(1);
  ok('GAME OVER shows the run seed',TEXTS.some(s=>s.includes('seed 777')),JSON.stringify(TEXTS.filter(s=>s.includes('seed'))));
  g().state='win'; g().winSouls=9; TEXTS.length=0; step(1);
  ok('WIN screen shows the run seed',TEXTS.some(s=>s.includes('seed 777')),'');
  g().runSeed=0; g().state='over'; TEXTS.length=0; step(1);
  ok('random runs print no seed',!TEXTS.some(s=>s.includes('seed ')),'');
}
// 5) title advertises a seeded session
{
  globalThis.__setCustomSeed(999);
  g().state='title'; TEXTS.length=0; step(1);
  ok('title shows the active seed',TEXTS.some(s=>s.includes('seeded: 999')),JSON.stringify(TEXTS.slice(0,4)));
  globalThis.__setCustomSeed(0);
  g().state='title'; TEXTS.length=0; step(1);
  ok('unseeded title stays clean',!TEXTS.some(s=>s.includes('seeded:')),'');
}
console.log(results.join('\n'));
console.log(results.every(r=>r.startsWith('PASS'))?'ALL_SEED_TESTS_PASS':'ALL_SEED_TESTS_FAILED');
process.exit(results.every(r=>r.startsWith('PASS'))?0:1);