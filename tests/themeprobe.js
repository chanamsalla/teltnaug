// Level themes: palette/name rotation + enemy mix shift (Task 15)
const H={};
const canvas={width:960,height:624,style:{},getContext:()=>ctxP,addEventListener:(t,f)=>{H[t]=f;}};
const ctxP=new Proxy({canvas},{get(t,p){if(p==='canvas')return canvas;if(p==='measureText')return()=>({width:10});if(!(p in t))t[p]=(...a)=>({addColorStop(){},width:10});return t[p];},set(t,p,v){t[p]=v;return true;}});
global.document={getElementById:()=>canvas,addEventListener:(t,f)=>{H[t]=f;}};
global.window=global;global.addEventListener=(t,f)=>{H[t]=f;};
let rafCb=null;global.requestAnimationFrame=cb=>{rafCb=cb;return 1;};
require('./teltnaug.js');
const down=k=>H.keydown({key:k,preventDefault(){}});
const results=[];
const ok=(name,cond,detail)=>{results.push((cond?'PASS':'FAIL')+' '+name+(detail?' — '+detail:''));};
down('1'); // get into play state so __build works

// 1. theme rotation every 3 levels, cycling through the 5-biome band (phase B adds ICE CRYPT + TOXIC FEN)
{
  const names=[1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16].map(l=>globalThis.__theme(l).name);
  const want=['CRYPT','CRYPT','CRYPT','CATACOMBS','CATACOMBS','CATACOMBS',"DRAGON'S LAIR","DRAGON'S LAIR","DRAGON'S LAIR",'ICE CRYPT','ICE CRYPT','ICE CRYPT','TOXIC FEN','TOXIC FEN','TOXIC FEN','CRYPT'];
  ok('rotation CRYPT->CATACOMBS->LAIR->ICE->FEN->CRYPT', names.join(',')===want.join(','), names.join(','));
}
// 2. palettes differ per theme
{
  const [a,b,c]=[1,4,7].map(l=>globalThis.__theme(l));
  ok('distinct palettes', new Set([a.floorA,b.floorA,c.floorA,a.wallA,b.wallA,c.wallA]).size===6, 'floor/wall colors unique');
}
// 3. enemy mix shifts: CATACOMBS ghost-heavy, LAIR dragon-heavy (400 spawns each)
function mixAt(lvl){globalThis.__setSeed(1337); // fixed sample: statistical mix pins must not flake run-to-run
  globalThis.__build(lvl);
  const g=globalThis.__dbg();
  const count={};
  for(let i=0;i<400;i++){ g.enemies=[]; globalThis.__spawn(); for(const e of g.enemies)count[e.type]=(count[e.type]||0)+1; }
  const total=Object.values(count).reduce((a,b)=>a+b,0);
  return {ghost:(count.ghost||0)/total, dragon:(count.dragon||0)/total, count, total};
}
{
  const cata=mixAt(4), lair=mixAt(7), crypt=mixAt(1);
  ok('sampling produced enemies', cata.total>200&&lair.total>200&&crypt.total>200, 'totals: '+cata.total+'/'+lair.total+'/'+crypt.total);
  ok('catacombs ghost-heavy vs crypt', cata.ghost>crypt.ghost*1.4, 'ghost share cata '+(cata.ghost*100).toFixed(0)+'% vs crypt '+(crypt.ghost*100).toFixed(0)+'%');
  ok('lair dragon-heavy vs catacombs', lair.dragon>cata.dragon*3, 'dragon share lair '+(lair.dragon*100).toFixed(0)+'% vs cata '+(cata.dragon*100).toFixed(0)+'%');
  ok('lair ghost-lean', cata.ghost>lair.ghost*2, 'ghost share cata '+(cata.ghost*100).toFixed(0)+'% vs lair '+(lair.ghost*100).toFixed(0)+'%');
}
// 4. level-1 baseline stays skeleton-heavy (no dragons before L3 regardless of theme)
{
  const crypt=mixAt(1);
  ok('no dragons before level 3', crypt.dragon===0, 'dragon share L1: '+(crypt.dragon*100).toFixed(1)+'%');
}
console.log(results.join('\n'));
console.log(results.every(r=>r.startsWith('PASS'))?'ALL_THEME_TESTS_PASS':'THEME_TESTS_FAILED');
