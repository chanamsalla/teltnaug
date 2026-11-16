const H={};
const canvas={width:960,height:624,style:{},getContext:()=>ctxP,addEventListener:(t,f)=>{H[t]=f;}};
const ctxP=new Proxy({canvas},{get(t,p){if(p==='canvas')return canvas;if(p==='measureText')return()=>({width:10});if(!(p in t))t[p]=(...a)=>({addColorStop(){},width:10});return t[p];},set(t,p,v){t[p]=v;return true;}});
global.document={getElementById:()=>canvas,addEventListener:(t,f)=>{H[t]=f;}};
global.window=global;global.addEventListener=(t,f)=>{H[t]=f;};
let rafCb=null;global.requestAnimationFrame=cb=>{rafCb=cb;return 1;};
require('./teltnaug.js');
let t=0;const step=n=>{for(let i=0;i<n;i++){t+=16;const cb=rafCb;cb&&cb(t);}};
const down=k=>H.keydown({key:k,preventDefault(){}}), up=k=>H.keyup({key:k,preventDefault(){}});
down('1'); step(5);
let g=globalThis.__dbg();
const ld=g.doors.find(d=>d.locked);
const [dx0,dy0]=ld.tiles[0];
console.log('door tiles',JSON.stringify(ld.tiles));
const dirs=[[1,0,'ArrowLeft'],[-1,0,'ArrowRight'],[0,1,'ArrowUp'],[0,-1,'ArrowDown']];
for(const [ox,oy,key] of dirs){
  const sx=dx0+ox, sy=dy0+oy;
  const mt=g.map[sy*64+sx];
  if(mt===0){
    g.player.x=sx*32+16; g.player.y=sy*32+16; g.player.keys=1; g.player.invuln=99;
    console.log('stand tile',sx,sy,'press',key);
    down(key); step(30); up(key);
    console.log('player tile:',Math.floor(g.player.x/32),Math.floor(g.player.y/32),'keys',g.player.keys,'door map now:',g.map[dy0*64+dx0]);
    break;
  }
}
