// Room variety: vaults, dart traps, teleporter pads, secret walls (Task 16)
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
  if(g.state!=='play')return g;
  g.player.invuln=9999; g.enemies=[]; g.projs=[]; g.spawnT=9e9;
  g.player.strT=g.player.spdT=g.player.flyT=g.player.cloakT=0;
  g.player.ang=0; g.player.dirx=1; g.player.diry=0;
  return g;
}
const RC=r=>({x:(r.x+r.w/2)*T+16,y:(r.y+r.h/2)*T+16});
const dist=(ax,ay,bx,by)=>Math.hypot(ax-bx,ay-by);
const T=32; // world tile px (matches engine const); used only for probe math

// 1. metas assigned per level, on distinct non-special rooms
{
  let bad=0, secrets=0;
  for(let i=0;i<25;i++){
    const g=start(0);
    const special=[g.start,g.grailRoom,g.weaponRoom];
    const used=[g.vaultRoom,g.trapRoom,...(g.teleRooms||[])];
    if(!g.vaultRoom||!g.trapRoom)bad++;
    if(new Set(used.filter(Boolean)).size!==used.filter(Boolean).length)bad++; // duplicates
    for(const u of used)if(u&&special.includes(u))bad++;
    if(g.secret)secrets++;
  }
  ok('vault+trap always set, rooms distinct/non-special', bad===0, 'bad:'+bad);
  ok('secret placed on ~every level', secrets>=23, 'secrets: '+secrets+'/25');
}
// 2. teleporter pad swaps the player to the twin
{
  const g=start(0);
  const twin=g.rooms[g.rooms.indexOf(g.start)===0?2:0];
  const tc=RC(twin);
  g.items.push({x:g.player.x,y:g.player.y,type:'tpad',tx:tc.x,ty:tc.y});
  const x0=g.player.x;
  step(2);
  ok('pad swaps position', Math.abs(g.player.x-tc.x)<1&&Math.abs(g.player.y-tc.y)<1, 'moved ('+x0.toFixed(0)+')->('+g.player.x.toFixed(0)+','+g.player.y.toFixed(0)+')');
  ok('pad persists (not consumed)', g.items.some(it=>it.type==='tpad'), 'items');
  const x1=g.player.x;
  g.player.tpLock=0; step(2); // standing on the twin end: its own pad isn't here, no retrigger
  ok('no ping-pong', Math.abs(g.player.x-x1)<1, 'x '+x1.toFixed(0)+' -> '+g.player.x.toFixed(0));
}
// 3. vault: corner gold + gargoyles on entry
// 2b. in co-op, a portal keeps the party and shared camera together
{
  globalThis.__dbg().state='title';
  down('c');up('c');down('1');up('1');step(3);down('Enter');up('Enter');down('2');up('2');step(2);
  const gg=globalThis.__dbg(), twin=gg.rooms[gg.rooms.indexOf(gg.start)===0?2:0], tc=RC(twin);
  gg.player2.x=gg.player.x+80;gg.player2.y=gg.player.y;
  gg.items.push({x:gg.player.x,y:gg.player.y,type:'tpad',tx:tc.x,ty:tc.y});
  step(2);
  const partyGap=dist(gg.player.x,gg.player.y,gg.player2.x,gg.player2.y);
  const cam=globalThis.__cam;
  step(38); // let camera smoothing settle on the post-portal positions
  const camCx=cam.x+canvas.width/2,camCy=cam.y+(canvas.height-48)/2;
  const mapW=64*32,mapH=(gg.map.length/64)*32; // the camera can't center past the map edge — measure vs the clamped center
  const expX=Math.min(Math.max(tc.x,canvas.width/2),mapW-canvas.width/2),expY=Math.min(Math.max(tc.y,(canvas.height-48)/2),mapH-(canvas.height-48)/2);
  ok('co-op portal moves both players together', dist(gg.player.x,gg.player.y,tc.x,tc.y)<2&&partyGap<48, 'gap='+partyGap.toFixed(0));
  ok('camera remains centered on teleported party', dist(camCx,camCy,expX,expY)<80, 'camera distance='+dist(camCx,camCy,expX,expY).toFixed(0));
}
// Dead teammates travel with the party so they can be revived at the destination.
{
  globalThis.__dbg().state='title';
  down('c');up('c');down('1');up('1');step(3);down('Enter');up('Enter');down('2');up('2');step(2);
  const gg=globalThis.__dbg(), twin=gg.rooms[gg.rooms.indexOf(gg.start)===0?2:0], tc=RC(twin);
  gg.player2.dead=true;gg.player2.x=gg.player.x+80;gg.player2.y=gg.player.y;
  gg.items.push({x:gg.player.x,y:gg.player.y,type:'tpad',tx:tc.x,ty:tc.y});
  step(2);
  const gap=dist(gg.player.x,gg.player.y,gg.player2.x,gg.player2.y);
  ok('portal carries a dead teammate with the party',gg.player2.dead&&gap<48,'dead='+gg.player2.dead+' gap='+gap.toFixed(0));
  ok('teleported players do not overlap',gap>=gg.player.r+gg.player2.r+2,'gap='+gap.toFixed(0));
}
// 3. vault: corner gold + gargoyles on entry
{
  const g=start(0);
  const r=g.vaultRoom, c=RC(r);
  g.player.x=c.x; g.player.y=c.y; step(3);
  const garg=g.enemies.filter(e=>e.type==='gargoyle').length;
  const goldIn=g.items.filter(it=>it.type==='gold'&&it.x>r.x*T&&it.x<(r.x+r.w)*T&&it.y>r.y*T&&it.y<(r.y+r.h)*T).length;
  ok('vault spawns 2 gargoyles', garg===2, 'gargoyles: '+garg);
  ok('vault has 4 corner gold', goldIn>=4, 'gold in room: '+goldIn);
  ok('vault consumed', g.vaultRoom===null, 'vaultRoom='+g.vaultRoom);
}
// 4. dart traps damage a player standing on the line
{
  const g=start(0);
  const r=g.trapRoom, c=RC(r);
  g.player.x=c.x; g.player.y=c.y; step(3);
  ok('traps placed on reveal', g.traps.length>=2, 'traps: '+g.traps.length);
  const tr=g.traps[0];
  g.player.x=(tr.x1+tr.x2)/2; g.player.y=tr.y;
  g.player.invuln=0; g.player.hp=g.player.maxhp;
  const hp0=g.player.hp;
  step(120); // > one full 1.5s trap cycle
  ok('trap line damages', g.player.hp<hp0, 'hp '+hp0+' -> '+g.player.hp.toFixed(0));
}
// 5. secret wall: bump opens, loot appears, pocket was sealed before
{
  let g=null, sec=null;
  for(let i=0;i<12;i++){ g=start(0); if(g.secret){sec=g.secret;break;} }
  ok('secret exists', !!sec, sec?'':'none in 12 levels');
  if(sec){
    const wx=(sec.dx+0.5)*T, wy=(sec.dy+0.5)*T;
    const rc=RC(sec.room);
    const dx=rc.x-wx, dy=rc.y-wy, d=Math.hypot(dx,dy)||1;
    g.player.x=wx+dx/d*28; g.player.y=wy+dy/d*28; // approach from the room side
    step(3);
    ok('bump opens secret', sec.opened===true, 'opened='+sec.opened);
    const loot=g.items.filter(it=>dist(it.x,it.y,(sec.x+0.5)*T,(sec.y+0.5)*T)<24);
    ok('hidden loot in pocket', loot.length>=1, 'loot: '+loot.length);
  }
}
console.log(results.join('\n'));
console.log(results.every(r=>r.startsWith('PASS'))?'ALL_ROOMS_TESTS_PASS':'ROOMS_TESTS_FAILED');
