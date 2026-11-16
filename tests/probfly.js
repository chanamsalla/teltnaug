// wings of flight probes (Task 5)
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
const ok=(name,cond,detail)=>{results.push((cond?'PASS':'FAIL')+' '+name+(detail?' — '+detail:''));}
const W_T=1;

function start(cls){
  globalThis.__dbg().state='title';
  down(String(cls+1)); step(3);
  const g=globalThis.__dbg();
  g.player.invuln=9999; g.enemies=[]; g.projs=[]; g.spawnT=9e9; g.items=[];
  g.player.ang=0; g.player.dirx=1; g.player.diry=0;
  return g;
}
// floor tile with open tile east and a pure wall 2 east; place player there; return wall tile x
function faceWall(g){
  for(let y=1;y<43;y++)for(let x=2;x<49;x++){
    if(g.map[y*64+x]===0&&g.map[y*64+x+1]===0&&g.map[y*64+x+2]===W_T){
      g.player.x=(x+0.5)*32; g.player.y=y*32+16;
      return x+2;
    }
  }
  return -1;
}
function walkRight(g,frames){
  down('ArrowRight'); step(frames); up('ArrowRight');
}

// 1. wings pickup grants flight time
{
  const g=start(0); const p=g.player;
  g.items.push({x:p.x,y:p.y,type:'wings',v:0});
  step(3);
  ok('wings pickup grants flyT', p.flyT>7, 'flyT='+p.flyT.toFixed(2));
}
// 2. wall blocks walking; flight passes into/through the wall tile
{
  const g=start(0); const p=g.player;
  const wx=faceWall(g);
  ok('found wall spot', wx>0, 'wall tile x='+wx);
  p.flyT=0;
  walkRight(g,30);
  const walkTile=Math.floor(p.x/32);
  p.y=(Math.floor(p.y/32))*32+16;
  p.flyT=5;
  walkRight(g,30);
  const flyTile=Math.floor(p.x/32);
  ok('walking never enters wall tile', walkTile<wx, 'walked to tile '+walkTile+' (wall at '+wx+')');
  ok('flight enters wall tile', flyTile>=wx, 'flew to tile '+flyTile+' (wall at '+wx+')');
}
// 3. flight expiry restores collision
{
  const g=start(0); const p=g.player;
  const wx=faceWall(g);
  p.flyT=5; walkRight(g,40); // fly through/into solid
  p.flyT=0.15; step(12);     // expire -> de-embed snaps to free spot
  const row=Math.floor(p.y/32);
  walkRight(g,25);
  const tile=Math.floor(p.x/32);
  // whichever side it snapped to, walking must stop at the wall, not sit inside it
  const insideSolid=g.map[row*64+tile]===W_T;
  ok('no re-entry into walls after expiry', !insideSolid, 'tile '+tile+' solid='+insideSolid);
}
// 4. cannot fly out of map bounds
{
  const g=start(0); const p=g.player;
  p.flyT=9; p.x=40; p.y=200;
  down('ArrowLeft'); step(80); up('ArrowLeft');
  const left=p.x;
  p.y=200; down('ArrowUp'); step(150); up('ArrowUp');
  ok('stays inside map', left>=32&&p.x>=32&&p.y>=32, 'x='+p.x.toFixed(0)+' y='+p.y.toFixed(0));
}

console.log(results.join('\n'));
console.log(results.every(r=>r.startsWith('PASS'))?'ALL_FLY_TESTS_PASS':'FLY_TESTS_FAILED');
