// Verify that bomb-triggered screen shake is visible and then fully settles.
const H={},translations=[];
const canvas={width:960,height:624,style:{},getContext:()=>ctxP,addEventListener:(t,f)=>{H[t]=f;}};
const ctxP=new Proxy({canvas},{get(t,p){if(p==='canvas')return canvas;if(p==='translate')return(...a)=>{translations.push(a);};if(p==='measureText')return()=>({width:10});if(!(p in t))t[p]=(...a)=>({addColorStop(){},width:10});return t[p];},set(t,p,v){t[p]=v;return true;}});
global.document={getElementById:()=>canvas,addEventListener:(t,f)=>{H[t]=f;}};
global.window=global;global.addEventListener=(t,f)=>{H[t]=f;};
let rafCb=null;global.requestAnimationFrame=cb=>{rafCb=cb;return 1;};
require('./teltnaug.js');
let t=0;const step=n=>{for(let i=0;i<n;i++){t+=16;const cb=rafCb;cb&&cb(t);}};
const down=k=>H.keydown({key:k,preventDefault(){}}),up=k=>H.keyup({key:k,preventDefault(){}});
const results=[];
const ok=(name,cond,detail)=>{results.push((cond?'PASS':'FAIL')+' '+name+(detail?' — '+detail:''));};

globalThis.__dbg().state='title';down('1');step(3);
const g=globalThis.__dbg(),p=g.player;
g.spawnT=999;p.bombs=1;
g.enemies=[{type:'skeleton',x:p.x+10,y:p.y,r:11,spd:0,dmg:0,hp:30,shoot:false,sc:99,wx:0,wt:99,kbx:0,kby:0,hit:0,ang:0}];
down('b');up('b');
// Sustained hit stop used to skip shake decay via update's early return.
g.hitStop=5;g.paused=true;
translations.length=0;step(1);
ok('bomb produces visible screen shake',translations.length>0,`canvas translations=${translations.length}`);
let shakeFrames=0;
for(let i=0;i<90;i++){translations.length=0;step(1);if(translations.length)shakeFrames++;}
ok('bomb screen shake ends while paused and hit stop remains active',shakeFrames>0&&translations.length===0&&g.hitStop>0&&g.paused,`shaken frames=${shakeFrames}; final translations=${translations.length}; hitStop=${g.hitStop.toFixed(2)}s`);

for(const line of results)console.log(line);
if(results.some(line=>line.startsWith('FAIL')))process.exitCode=1;
else console.log('ALL_SHAKE_TESTS_PASS');
