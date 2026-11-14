// wall-embedding / stuck bug probes
const H={};
const canvas={width:960,height:624,style:{},getContext:()=>ctxP,addEventListener:(t,f)=>{H[t]=f;}};
const ctxP=new Proxy({canvas},{get(t,p){if(p==='canvas')return canvas;if(p==='measureText')return()=>({width:10});if(!(p in t))t[p]=(...a)=>({addColorStop(){},width:10});return t[p];},set(t,p,v){t[p]=v;return true;}});
global.document={getElementById:()=>canvas,addEventListener:(t,f)=>{H[t]=f;}};
global.window=global;global.addEventListener=(t,f)=>{H[t]=f;};
let rafCb=null;global.requestAnimationFrame=cb=>{rafCb=cb;return 1;};
require('./gauntlet.js');
let t=0;const step=n=>{for(let i=0;i<n;i++){t+=16;const cb=rafCb;cb&&cb(t);}};
const key=k=>H.keydown({key:k,preventDefault(){}}), up=k=>H.keyup({key:k,preventDefault(){}});
const results=[];
const ok=(name,cond,detail)=>{results.push((cond?'PASS':'FAIL')+' '+name+(detail?' — '+detail:''));};

// independent replica of the game's circle-vs-tile collision
const solid=t=>t===1||t===2||t===3;
function embedded(g,x,y,r){
  const x0=Math.floor((x-r)/32),x1=Math.floor((x+r)/32),y0=Math.floor((y-r)/32),y1=Math.floor((y+r)/32);
  for(let ty=y0;ty<=y1;ty++)for(let tx=x0;tx<=x1;tx++){
    if(tx<0||ty<0||tx>=64||ty>=44||!solid(g.map[ty*64+tx]))continue;
    const cx=Math.max(tx*32,Math.min(x,tx*32+32)),cy=Math.max(ty*32,Math.min(y,ty*32+32));
    if((x-cx)**2+(y-cy)**2<r*r)return true;
  }
  return false;
}
function start(){ globalThis.__dbg().state='title'; key('1'); step(3); const g=globalThis.__dbg(); g.enemies=[]; g.projs=[]; return g; }
function putEnemy(g,x,y,dmg){ g.enemies.push({type:'skeleton',x,y,r:11,spd:0,dmg:dmg||10,hp:9999,shoot:false,sc:99,wx:0,wt:9,kbx:0,kby:0,hit:0,ang:0}); }

// find a spot: floor tile with a WALL directly east, and >=3 floor tiles west (room for the attacker)
function wallTrapEast(g){
  for(let y=1;y<43;y++)for(let x=3;x<62;x++){
    if(g.map[y*64+x]===0&&g.map[y*64+x+1]===1&&g.map[y*64+x-1]===0&&g.map[y*64+x-2]===0&&g.map[y*64+x-3]===0)
      return {x,y};
  }
  return null;
}

// ---- 1. contact knockback must not shove the player into the wall east of him
{
  const g=start();
  const spot=wallTrapEast(g);
  ok('found wall trap spot', !!spot, spot?`tile ${spot.x},${spot.y}`:'none in map');
  if(spot){
    g.player.x=spot.x*32+16; g.player.y=spot.y*32+16;
    putEnemy(g,spot.x*32-4,spot.y*32+16,10);      // attacker overlapping 20px west (20 < r+r=22) -> knockback east
    g.player.invuln=0; g.player.hp=200; g.player.maxhp=200;
    step(1);                                        // contact damage + knockback
    ok('knockback does not embed player', !embedded(g,g.player.x,g.player.y,g.player.r),
       embedded(g,g.player.x,g.player.y,g.player.r)?'EMBEDDED at '+g.player.x.toFixed(0)+','+g.player.y.toFixed(0):'free');
    // and he must still be able to move away
    const x0=g.player.x;
    key('ArrowLeft'); step(30); up('ArrowLeft');
    ok('player can still move after hit', g.player.x<x0-20, `moved ${(x0-g.player.x).toFixed(0)}px west`);
    ok('not embedded after fleeing', !embedded(g,g.player.x,g.player.y,g.player.r));
  }
}
// ---- 2. de-embed safety: force the player INSIDE a wall and verify escape
{
  const g=start();
  g.items=[]; // no wandering wings: a mid-test pickup would lawfully pause de-embed (flight grace)
  let placed=false;
  for(let y=1;y<43&&!placed;y++)for(let x=1;x<63;x++){
    if(g.map[y*64+x]===1&&g.map[y*64+x-1]===0){ g.player.x=x*32+16; g.player.y=y*32+16; placed=true; break; }
  }
  ok('force-embedded in wall', embedded(g,g.player.x,g.player.y,g.player.r));
  step(3);
  if(embedded(g,g.player.x,g.player.y,g.player.r)) step(5); // safety net may need a couple more frames
  ok('de-embed safety frees player', !embedded(g,g.player.x,g.player.y,g.player.r),
     embedded(g,g.player.x,g.player.y,g.player.r)?'still embedded':'freed to '+g.player.x.toFixed(0)+','+g.player.y.toFixed(0));
  const x0=g.player.x,y0=g.player.y;
  key('ArrowLeft'); step(20); up('ArrowLeft');
  ok('movement works after de-embed', Math.abs(g.player.x-x0)+Math.abs(g.player.y-y0)>20);
}
// ---- 3. enemy knockback must not embed enemies either
{
  const g=start();
  const spot=wallTrapEast(g);
  if(spot){
    g.player.x=(spot.x-1)*32+16; g.player.y=spot.y*32+16;   // player west of the enemy
    putEnemy(g,spot.x*32+20,spot.y*32+16,0);                 // enemy touching the east wall
    g.player.ang=0; g.player.dirx=1; g.player.diry=0;
    const e=g.enemies[0];
    for(let i=0;i<8;i++){ g.player.atkT=0; key(' '); step(3); up(' '); }  // repeated cleave into the wall
    ok('enemy knockback does not embed enemy', !embedded(g,e.x,e.y,e.r),
       embedded(g,e.x,e.y,e.r)?'enemy EMBEDDED':'free');
  }
}
// ---- 4. fuzz: random movement + damage every frame for 4s, hero must never end a frame embedded
{
  const g=start();
  const spot=wallTrapEast(g);
  if(spot){ g.player.x=spot.x*32+16; g.player.y=spot.y*32+16; }
  g.player.hp=1e6; g.player.maxhp=1e6;
  g.items=[]; g.spawnT=9e9;
  const DIRS=['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'];
  let held=null, embeddedFrames=0;
  for(let f=0;f<240;f++){
    g.items=[]; // wings pickups would let the hero legally fly into walls — keep fuzz about collision
    putEnemy(g, g.player.x+(Math.random()*30-15), g.player.y+(Math.random()*30-15), 5); // constant contact
    if(f%7===0){ if(held)up(held); held=DIRS[Math.random()*4|0]; key(held); }
    step(1);
    if(embedded(g,g.player.x,g.player.y,g.player.r)&&g.player.flyT<=0) embeddedFrames++;
    g.player.invuln=0;  // force damage to land every frame
  }
  if(held)up(held);
  ok('fuzz: never embedded (240 frames of hits)', embeddedFrames===0, embeddedFrames+' embedded frames');
}
console.log(results.join('\n'));
console.log(results.every(r=>r.startsWith('PASS'))?'ALL_STUCK_TESTS_PASS':'SOME_FAILED');
