const H={};
const canvas={width:960,height:624,style:{},getContext:()=>ctxP,addEventListener:(t,f)=>{H[t]=f;}};
const ctxP=new Proxy({canvas},{get(t,p){if(p==='canvas')return canvas;if(p==='measureText')return()=>({width:10});if(!(p in t))t[p]=(...a)=>({addColorStop(){},width:10});return t[p];},set(t,p,v){t[p]=v;return true;}});
global.document={getElementById:()=>canvas,addEventListener:(t,f)=>{H[t]=f;}};
global.window=global;global.addEventListener=(t,f)=>{H[t]=f;};
let rafCb=null;global.requestAnimationFrame=cb=>{rafCb=cb;return 1;};
require('./teltnaug.js');
let t=0;const step=n=>{for(let i=0;i<n;i++){t+=16;const cb=rafCb;cb&&cb(t);}};
const down=k=>H.keydown({key:k,preventDefault(){}}), up=k=>H.keyup({key:k,preventDefault(){}});
down('1'); step(3);
let fails=0;
for(let trial=0;trial<30;trial++){
  globalThis.__build(1);
  const g=globalThis.__dbg();
  const ld=g.doors.find(d=>d.locked);
  const [dx0,dy0]=ld.tiles[0];
  const dirs=[[1,0,'ArrowLeft'],[-1,0,'ArrowRight'],[0,1,'ArrowUp'],[0,-1,'ArrowDown']];
  let tested=false;
  for(const [ox,oy,key] of dirs){
    const sx=dx0+ox, sy=dy0+oy;
    if(g.map[sy*64+sx]===0){
      g.player.x=sx*32+16; g.player.y=sy*32+16; g.player.keys=1; g.player.invuln=999;
      down(key);
      for(let f=0;f<50;f++) step(1);
      up(key);
      tested=true;
      if(g.map[dy0*64+dx0]!==0){
        fails++;
        console.log(`FAIL trial ${trial}: door tiles ${JSON.stringify(ld.tiles)} stand(${sx},${sy}) press ${key}`);
        console.log(`  player tile now ${Math.floor(g.player.x/32)},${Math.floor(g.player.y/32)} pos ${g.player.x.toFixed(0)},${g.player.y.toFixed(0)} keys ${g.player.keys}`);
        // neighbor map values around player
        const px=Math.floor(g.player.x/32), py=Math.floor(g.player.y/32);
        const fi=[['ArrowRight',1,0],['ArrowLeft',-1,0],['ArrowDown',0,1],['ArrowUp',0,-1]].find(d=>d[0]===key);
        console.log(`  tile in press dir from player: ${g.map[(py+fi[2])*64+px+fi[1]]}  (0=F,2=door,3=locked)`);
      }
      break;
    }
  }
}
console.log('fails:',fails,'/30');
