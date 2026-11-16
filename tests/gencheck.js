const canvas={width:960,height:624,style:{},getContext:()=>ctxP,addEventListener:()=>{}};
const ctxP=new Proxy({canvas},{get(t,p){if(p==='canvas')return canvas;if(p==='measureText')return()=>({width:10});if(!(p in t))t[p]=(...a)=>({addColorStop(){},width:10});return t[p];},set(t,p,v){t[p]=v;return true;}});
global.document={getElementById:()=>canvas,addEventListener:()=>{}};
global.window=global;global.addEventListener=()=>{};global.requestAnimationFrame=()=>1;
require('./teltnaug.js');
const MW=64,MH=44;
function bfs(g, passLocked){
  const seen=new Set();
  const s=[Math.floor(g.player.y/32)*MW+Math.floor(g.player.x/32)];
  seen.add(s[0]); const q=s;
  while(q.length){
    const i=q.shift(), x=i%MW, y=(i-x)/MW;
    for(const [nx,ny] of [[x+1,y],[x-1,y],[x,y+1],[x,y-1]]){
      if(nx<0||ny<0||nx>=MW||ny>=MH)continue;
      const j=ny*MW+nx, t=g.map[j];
      const pass=t===0||t===4||t===5||t===2||(t===3&&passLocked); // hazards (lava/crumble) count as passable for reachability
      if(pass&&!seen.has(j)){seen.add(j);q.push(j);}
    }
  }
  return seen;
}
let N=500, zeroLock=0, grailFree=0, grailBlockedNoKey=0, spawnBad=0, keyUnreach=0;
for(let n=0;n<N;n++){
  globalThis.__build(1);
  const g=globalThis.__dbg();
  const locked=g.doors.filter(d=>d.locked);
  if(!locked.length)zeroLock++;
  const reachNoKey=bfs(g,false), reachKey=bfs(g,true);
  const gr=g.grailRoom;
  let grailTile=-1;
  outer: for(let y=gr.y;y<gr.y+gr.h;y++)for(let x=gr.x;x<gr.x+gr.w;x++){if(g.map[y*MW+x]===0){grailTile=y*MW+x;break outer;}}
  const noKeyIn=reachNoKey.has(grailTile), keyIn=reachKey.has(grailTile);
  if(!noKeyIn&&keyIn)grailBlockedNoKey++;
  if(noKeyIn)grailFree++;
  if(!reachKey.has(Math.floor(g.player.y/32)*MW+Math.floor(g.player.x/32)))spawnBad++;
  const kr=g.keyRoom;
  let kt=-1;
  outer2:for(let y=kr.y;y<kr.y+kr.h;y++)for(let x=kr.x;x<kr.x+kr.w;x++){if((g.map[y*MW+x]===0)&&reachNoKey.has(y*MW+x)){kt=1;break outer2;}}
  if(kt<0)keyUnreach++;
}
console.log(JSON.stringify({N,zeroLock,grailFree,noKeyLockedGate:grailBlockedNoKey,spawnBad,keyUnreachableNoKey:keyUnreach}));
