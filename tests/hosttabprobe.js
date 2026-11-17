// Host tab visibility: pause the authoritative run for both players and resume safely.
const H={},docH={};
const canvas={width:960,height:624,style:{},getContext:()=>ctxP,addEventListener:(t,f)=>{H[t]=f;}};
const ctxP=new Proxy({canvas},{get(t,p){if(p==='canvas')return canvas;if(p==='measureText')return()=>({width:10});if(!(p in t))t[p]=(...a)=>({addColorStop(){},width:10});return t[p];},set(t,p,v){t[p]=v;return true;}});
const doc={hidden:false,getElementById:()=>canvas,addEventListener:(t,f)=>{docH[t]=f;}};
global.document=doc;global.window=global;global.addEventListener=(t,f)=>{H[t]=f;};
let rafCb=null;global.requestAnimationFrame=cb=>{rafCb=cb;return 1;};
let store={};global.localStorage={getItem:k=>store[k]??null,setItem:(k,v)=>{store[k]=String(v);},removeItem:k=>{delete store[k];}};
let t=0;global.performance={now:()=>t};
require('./teltnaug.js');
const g=()=>globalThis.__dbg(),n=()=>globalThis.__net();
const out=[],ok=(label,pass,detail='')=>out.push(`${pass?'PASS':'FAIL'} ${label}${detail?' — '+detail:''}`);
const key=k=>{H.keydown({key:k,preventDefault(){}});H.keyup({key:k,preventDefault(){}});};
const step=count=>{for(let i=0;i<count;i++){t+=16;rafCb&&rafCb(t);}};
const hidden=value=>{doc.hidden=value;docH.visibilitychange&&docH.visibilitychange();};

g().state='title';key('1');step(2);
ok('fixture starts in gameplay',g().state==='play',`state=${g().state}`);
globalThis.__setNetFactory(url=>{const w={url,sent:[],readyState:1,send(d){w.sent.push(JSON.parse(d));},close(){w.readyState=3;}};return w;});
g().state='title';
key('g');key('h');
const sock=n().sock;
if(sock&&sock.onmessage){sock.onmessage({data:JSON.stringify({t:'room',code:'ABCD',role:'host'})});sock.onmessage({data:JSON.stringify({t:'hello',v:1})});}
g().state='play';g().paused=false;
H.keydown({key:'ArrowRight',preventDefault(){}});
const xBeforeHide=g().player.x;
hidden(true);
ok('hidden host pauses the shared run',g().paused===true);
ok('hidden host notifies the guest to pause',!!sock&&sock.sent.some(m=>m.t==='pause'&&m.paused===true));
step(3);
ok('world simulation stays stopped while hidden',g().player.x===xBeforeHide,`x=${g().player.x}`);
hidden(false);
ok('returning host resumes the run',g().paused===false);
ok('returning host notifies the guest to resume',!!sock&&sock.sent.some(m=>m.t==='pause'&&m.paused===false));
const xAfterReturn=g().player.x;step(4);
ok('tab return clears held movement input',g().player.x===xAfterReturn,`x=${g().player.x}`);
// The guest mirrors explicit pause/resume events and never auto-resumes itself.
n().role='guest';
if(sock&&sock.onmessage){sock.onmessage({data:JSON.stringify({t:'pause',paused:true})});}
ok('guest honors host pause',g().paused===true);
if(sock&&sock.onmessage){sock.onmessage({data:JSON.stringify({t:'pause',paused:false})});}
ok('guest honors host resume',g().paused===false);
// A host pause made by the player must survive a tab switch.
n().role='host';g().paused=true;hidden(true);hidden(false);
ok('tab return preserves a pre-existing manual pause',g().paused===true);

console.log(out.join('\n'));
console.log(out.every(x=>x.startsWith('PASS'))?'ALL_HOST_TAB_TESTS_PASS':'HOST_TAB_TESTS_FAILED');
if(out.some(x=>x.startsWith('FAIL')))process.exitCode=1;
