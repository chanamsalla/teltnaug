const handlers = {};
global.addEventListener = (t,f)=>{handlers[t]=f;};
const canvas={width:960,height:624,style:{},getContext:()=>ctxP,addEventListener:(t,f)=>{handlers[t]=f;}};
const ctxP=new Proxy({canvas},{get(t,p){if(p==='canvas')return canvas;if(p==='measureText')return()=>({width:10});if(!(p in t))t[p]=(...a)=>({addColorStop(){},width:10});return t[p];},set(t,p,v){t[p]=v;return true;}});
global.document={getElementById:()=>canvas,addEventListener:(t,f)=>{handlers[t]=f;}};
global.window=global;
let rafCb=null;global.requestAnimationFrame=cb=>{rafCb=cb;return 1;};
require('./teltnaug.js');
let t=0;const step=n=>{for(let i=0;i<n;i++){t+=16;const cb=rafCb;cb&&cb(t);}};
const down=k=>handlers.keydown({key:k,preventDefault(){}}), up=k=>handlers.keyup({key:k,preventDefault(){}});
down('2'); step(5);
let g=globalThis.__dbg();
const gr=g.grailRoom;
g.player.x=(gr.x+gr.w/2)*32; g.player.y=(gr.y+gr.h/2)*32;
step(10);
g=globalThis.__dbg();
const grail=g.items.find(i=>i.type==='grail');
console.log('grail spawned:',!!grail,'| grail not stuck in door:',grail?(g.map[Math.floor(grail.y/32)*64+Math.floor(grail.x/32)]===0||g.map[Math.floor(grail.y/32)*64+Math.floor(grail.x/32)]===1||'on special'):false);
let held=[];
for(let i=0;i<400 && g.items.includes(grail);i++){
  g.player.invuln=1;
  const dx=grail.x-g.player.x, dy=grail.y-g.player.y;
  const want=new Set([...(dx>2?['ArrowRight']:dx<-2?['ArrowLeft']:[]),...(dy>2?['ArrowDown']:dy<-2?['ArrowUp']:[])]);
  for(const k of held) if(!want.has(k)) up(k);
  for(const k of want) if(!held.includes(k)) down(k);
  held=[...want]; step(1); g=globalThis.__dbg();
}
for(const k of held) up(k);
console.log('grail picked:',!g.items.includes(grail),'state',g.state,'gold',g.player.gold);
if(g.state==='cards'){down('1');up('1');step(2);} // pick a boon to resume the descent
step(220);
g=globalThis.__dbg();
console.log('after transition: state',g.state,'level',g.level,'gold',g.player.gold,'lives',g.player.lives);
// locked door + key flow on fresh level
const ld=g.doors.find(d=>d.locked);
if(!ld){console.log('NO LOCKED DOOR FOUND');process.exit(1);}
const [dx0,dy0]=ld.tiles[0];
// stand on a floor tile adjacent to the door, walk into it
const dirs=[[1,0,'ArrowLeft','ArrowRight'],[-1,0,'ArrowRight','ArrowLeft'],[0,1,'ArrowUp','ArrowDown'],[0,-1,'ArrowDown','ArrowUp']];
let placed=false;
for(const [ox,oy,pressKey] of dirs){
  const sx=dx0+ox, sy=dy0+oy;
  if(g.map[sy*64+sx]===0){
    g.player.x=sx*32+16; g.player.y=sy*32+16; g.player.keys=1; g.player.invuln=99;
    down(pressKey); step(50); up(pressKey); placed=true; break;
  }
}
g=globalThis.__dbg();
console.log('locked door',placed?'tested':'no adjacent floor','->',g.map[dy0*64+dx0]===0?'OPENED with key':'STILL LOCKED','keys left',g.player.keys);
