const canvas={width:960,height:624,style:{},getContext:()=>new Proxy({},{get(t,p){if(p==='canvas')return canvas;if(p==='measureText')return()=>({width:10});if(!(p in t))t[p]=(...a)=>({addColorStop(){},width:10});return t[p];},set(){return true;}}),addEventListener:()=>{}};
global.document={getElementById:()=>canvas,addEventListener:()=>{}};
global.window=global;global.addEventListener=()=>{};global.requestAnimationFrame=()=>1;
require('./gauntlet.js');
globalThis.__build(1);
const g=globalThis.__dbg();
let out='';
for(let y=0;y<44;y++){let row='';for(let x=0;x<64;x++){const t=g.map[y*64+x];
 let ch=t===1?'#':t===2?'+':t===3?'=':'.';
 const inRoom=r=>x>=r.x&&x<r.x+r.w&&y>=r.y&&y<r.y+r.h;
 if(ch==='.'&&inRoom(g.start))ch='S';
 if(ch==='.'&&inRoom(g.grailRoom))ch='G';
 if(ch==='.'&&inRoom(g.keyRoom))ch='K';
 row+=ch;}out+=row+'\n';}
console.log(out);
console.log('start room',JSON.stringify(g.start),'grail',JSON.stringify(g.grailRoom),'key',JSON.stringify(g.keyRoom));
