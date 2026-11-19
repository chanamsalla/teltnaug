// Campaign milestone bosses: levels, identities, scaling, and finality.
const H={};
const canvas={width:960,height:624,style:{},getContext:()=>ctxP,addEventListener:(t,f)=>{H[t]=f;}};
const ctxP=new Proxy({canvas},{get(t,p){if(p==='canvas')return canvas;if(p==='measureText')return()=>({width:10});if(!(p in t))t[p]=(...a)=>({addColorStop(){},width:10});return t[p];},set(t,p,v){t[p]=v;return true;}});
global.document={getElementById:()=>canvas,addEventListener:(t,f)=>{H[t]=f;}};
global.window=global;global.addEventListener=(t,f)=>{H[t]=f;};
let rafCb=null;global.requestAnimationFrame=cb=>{rafCb=cb;return 1;};
let store={};global.localStorage={getItem:k=>store[k]??null,setItem:(k,v)=>{store[k]=String(v);},removeItem:k=>{delete store[k];}};
require('./teltnaug.js');
const g=()=>globalThis.__dbg();
const results=[];
const ok=(name,cond,detail)=>results.push((cond?'PASS':'FAIL')+' '+name+(detail?' — '+detail:''));
const expected=new Map([[5,'bone'],[10,'cinder'],[15,'mirror'],[20,'storm'],[25,'sabbra']]);
const found=[];
let now=0;const step=n=>{for(let i=0;i<n;i++){now+=16;rafCb(now);}};
// Step until a condition holds, tolerating transient global pauses (hit-stop) and
// cast-cooldown/edge-pin timing jitter; budget is in frames (16ms each).
const until=(cond,budget=120)=>{let n=0;while(!cond()&&n<budget){step(1);n++;}return cond();};
// Count distinct spawned shots of a kind over time (geometry/walls can kill individual
// projectiles the frame they spawn; a boss that CAN cast will accumulate casts).
const castCount=(G,kind,min,budget=240)=>{
  const seen=new Set();let f=0;
  const bump=()=>{for(const q of G.projs)if(q.kind===kind&&!seen.has(q))seen.add(q);};
  while(f<budget){bump();if(seen.size>=min)return true;step(1);f++;}
  bump();return seen.size>=min;
};
function encounter(level,atBoss){
  g().state='title';globalThis.__build(level);
  const G=g(),boss=G.enemies.find(e=>e.boss);
  G.spawnT=9e9;G.enemies=G.enemies.filter(e=>e===boss);G.projs=[];
  G.player.invuln=9999;
  if(atBoss){
    // Blink checks want the player ON the boss's tile: the blink landing-ring is
    // centered on the player, and around the boss spawn that ring is open room.
    G.player.x=boss.x;G.player.y=boss.y;
  }else{
    // Place the player at a VERIFIED-OPEN spot ~40px from the boss: an offset that
    // crosses a wall degenerates boss casts (aim at a wall kills every spawned shot).
    const pr=G.player.r||10,D=40;
    const offs=[[D,0],[-D,0],[0,D],[0,-D],[D*.7,D*.7],[-D*.7,D*.7],[D*.7,-D*.7],[-D*.7,-D*.7]];
    let px=boss.x,py=boss.y;
    for(const[ox,oy]of offs){if(!globalThis.__hitwall(boss.x+ox,boss.y+oy,pr)){px=boss.x+ox;py=boss.y+oy;break;}}
    G.player.x=px;G.player.y=py;
  }
  boss.skillT=0;boss.summonT=0;boss.sc=0;boss.chargeT=0;
  return {G,boss};
}

globalThis.__setOpt('noboss',false);
for(let level=1;level<=25;level++){
  g().state='title';globalThis.__build(level);
  const bosses=g().enemies.filter(e=>e.boss);
  if(expected.has(level)){
    ok('level '+level+' has exactly one milestone boss',bosses.length===1,'count='+bosses.length);
    if(bosses[0]){
      found.push(bosses[0]);
      ok('level '+level+' boss identity',bosses[0].bossKind===expected.get(level),'kind='+bosses[0].bossKind);
      ok('level '+level+' final flag',!!bosses[0].final===(level===25),'final='+!!bosses[0].final);
    }
  }else ok('level '+level+' has no campaign boss',bosses.length===0,'count='+bosses.length);
}
ok('milestone health strictly increases',found.length===5&&found.every((e,i)=>i===0||e.hpMax>found[i-1].hpMax),found.map(e=>e.hpMax).join(','));
ok('milestone names are unique',new Set(found.map(e=>e.name)).size===5,found.map(e=>e.name).join(','));

{
  const {G}=encounter(5);
  ok('Bone Colossus uses radial bone stomp',castCount(G,'bone',8),'bone shots='+G.projs.filter(q=>q.kind==='bone').length);
}
{
  const {G,boss}=encounter(25);
  const tx=Math.floor(boss.x/32),ty=Math.floor(boss.y/32);
  G.map[ty*64+tx]=4; // LAVA
  boss.x=tx*32+16;boss.y=ty*32+16;
  G.player.x=boss.x+120;G.player.y=boss.y;
  step(1);
  ok('campaign boss survives lava hazard',G.enemies.includes(boss)&&boss.hp>0,'alive='+G.enemies.includes(boss)+' hp='+boss.hp);
}
{
  const {G}=encounter(10);
  ok('Cinder Wyrm breathes a fire fan',castCount(G,'fire',3),'fire shots='+G.projs.filter(q=>q.kind==='fire').length);
  ok('Cinder Wyrm calls imps',until(()=>G.enemies.some(e=>!e.boss&&e.type==='imp')),'enemies='+G.enemies.map(e=>e.type).join(','));
}
{
  const {G,boss}=encounter(15,true),x=boss.x,y=boss.y;
  ok('Mirror Witch blinks',until(()=>Math.hypot(boss.x-x,boss.y-y)>80,240),'moved='+Math.hypot(boss.x-x,boss.y-y).toFixed(0));
  ok('Mirror Witch creates spectral doubles',until(()=>G.enemies.some(e=>!e.boss&&(e.type==='ghost'||e.type==='mage'))),'enemies='+G.enemies.map(e=>e.type).join(','));
}
{
  const {G}=encounter(20);
  ok('Storm Titan casts radial lightning',castCount(G,'zap',8),'zap shots='+G.projs.filter(q=>q.kind==='zap').length);
  ok('Storm Titan calls gargoyles',until(()=>G.enemies.some(e=>!e.boss&&e.type==='gargoyle'),300),'enemies='+G.enemies.map(e=>e.type).join(','));
}
{
  const {G,boss}=encounter(25);
  ok('Sabbra phase one casts darkness',castCount(G,'dark',1),'shots='+G.projs.map(q=>q.kind).join(','));
  G.projs=[];boss.hp=boss.hpMax*0.6;boss.skillT=boss.summonT=boss.sc=0;
  ok('Sabbra phase two summons undead',until(()=>G.enemies.some(e=>e!==boss&&e.type==='skeleton')),'enemies='+G.enemies.map(e=>e.type).join(','));
  G.projs=[];boss.hp=boss.hpMax*0.4;boss.skillT=boss.sc=0;
  ok('Sabbra phase three calls the storm',castCount(G,'zap',1),'shots='+G.projs.map(q=>q.kind).join(','));
  boss.hp=boss.hpMax*0.1;boss.chargeT=0;
  ok('Sabbra final phase enrages and charges',until(()=>boss.phase===4&&boss.dashT>0),'phase='+boss.phase+' dash='+boss.dashT);
}

console.log(results.join('\n'));
console.log(results.every(r=>r.startsWith('PASS'))?'ALL_MILESTONE_BOSSES_PASS':'MILESTONE_BOSSES_FAILED');
