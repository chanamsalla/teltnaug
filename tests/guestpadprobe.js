// guestpadprobe.js — gamepad as online guest: stick/A must ride the 'in' stream;
// guest bomb/dash become wire edges the host executes at P2; guest pause is a no-op.
const H={};
const canvas={width:960,height:624,style:{},getContext:()=>ctxP,addEventListener:(t,f)=>{H[t]=f;}};
const ctxP=new Proxy({canvas},{get(t,p){if(p==='canvas')return canvas;if(p==='measureText')return()=>({width:10});if(!(p in t))t[p]=(...a)=>({addColorStop(){},width:10});return t[p];},set(t,p,v){t[p]=v;return true;}});
global.document={getElementById:()=>canvas,addEventListener:()=>{}};
global.window=global;global.addEventListener=(t,f)=>{H[t]=f;};
let rafCb=null;global.requestAnimationFrame=cb=>{rafCb=cb;return 1;};
let store={};
global.localStorage={getItem:k=>store[k]??null,setItem:(k,v)=>{store[k]=String(v);},removeItem:k=>{delete store[k];}};
const pad={connected:true,axes:[0,0],buttons:Array.from({length:16},()=>({pressed:false,value:0}))};
Object.defineProperty(global,'navigator',{value:{getGamepads:()=>[pad]},writable:true,configurable:true});
const pressPad=(i,on)=>{pad.buttons[i].pressed=on;pad.buttons[i].value=on?1:0;};
require('./teltnaug.js');
const g=()=>globalThis.__dbg(), N=()=>globalThis.__net();
const results=[];
const ok=(name,cond,detail)=>results.push((cond?'PASS':'FAIL')+' '+name+(detail?' — '+detail:''));
let t=0;const frame=()=>{t+=16;rafCb(t);};
const SENT=[];
N().sock={readyState:1,send(d){SENT.push(JSON.parse(d));},close(){}};
const ins=()=>SENT.filter(m=>m.t==='in');

globalThis.__build(2);
const G=g(); G.state='play'; G.spawnT=9e9; G.enemies=[];

// 1) guest stick right -> 'in' mx=1 goes out; d-pad and A too
{
  N().role='guest'; N().peerV=1;
  pad.axes=[0.9,0]; globalThis.__pad();
  ok('guest stick streams mx',ins().some(m=>m.mx===1),JSON.stringify(ins()));
  pad.axes=[0,0]; pressPad(15,true); globalThis.__pad();
  ok('guest d-pad streams mx',ins().some(m=>m.mx===1&&m.my===0),'');
  pressPad(15,false);
  pressPad(0,true); globalThis.__pad();
  ok('guest A streams attack',ins().some(m=>m.atk===true),'');
  pressPad(0,false);
}
// 2) guest RT: bomb rides the wire ONCE as an edge; no phantom local detonation
{
  G.player.bombs=2; // nonzero or the no-detonation assertion below proves nothing
  const bombs0=G.player.bombs;
  SENT.length=0;
  pressPad(7,true); globalThis.__pad();
  const blip=ins().find(m=>m.bomb===1);
  ok('guest RT sends bomb edge',!!blip,JSON.stringify(ins()));
  ok('guest RT does NOT detonate locally',G.player.bombs===bombs0,'bombs '+bombs0+'→'+G.player.bombs);
  pressPad(7,false); globalThis.__pad();
  const n=ins().length; globalThis.__pad(); globalThis.__pad();
  ok('bomb edge fires once per press',ins().filter(m=>m.bomb===1).length===1&&ins().length===n,'sends after release-poll='+(ins().length-n));
}
// 3) guest Start / pause key are no-ops (mirror must not freeze alone)
{
  pressPad(9,true); globalThis.__pad(); pressPad(9,false);
  H.keydown({key:'p',preventDefault(){}}); H.keyup({key:'p',preventDefault(){}});
  ok('guest cannot pause the mirror',G.paused!==true,'paused='+G.paused);
}
// 4) host executes the bomb edge at P2, exactly once, and ignores it while dead
{
  N().role='host'; N().peerV=1;
  G.player2={x:G.player.x+50,y:G.player.y,hp:50,maxhp:50,dead:false,bombs:3,cls:0,mods:{},status:{},invuln:0};
  globalThis.__netMsg({t:'in',mx:0,my:0,atk:false,bomb:1});
  ok('host detonates guest bomb at P2',G.player2.bombs===2,'bombs='+G.player2.bombs);
  globalThis.__netMsg({t:'in',mx:0,my:0,atk:false,bomb:1}); // held blip repeated
  ok('held bomb edge does not machine-gun',G.player2.bombs===2,'bombs='+G.player2.bombs);
  globalThis.__netMsg({t:'in',mx:0,my:0,atk:false});        // edge clears
  globalThis.__netMsg({t:'in',mx:0,my:0,atk:false,bomb:1}); // fresh press
  ok('second press detonates again',G.player2.bombs===1,'bombs='+G.player2.bombs);
  G.player2.dead=true;
  globalThis.__netMsg({t:'in',mx:0,my:0,atk:false}); globalThis.__netMsg({t:'in',mx:0,my:0,atk:false,bomb:1});
  ok('dead P2 cannot bomb',G.player2.bombs===1,'bombs='+G.player2.bombs);
  G.player2.dead=false;
}
// 5) host honors guest dash edge for an elf P2 only
{
  G.player2.cls=0; G.player2.dashCd=0;
  globalThis.__netMsg({t:'in',mx:0,my:0,atk:false}); globalThis.__netMsg({t:'in',mx:0,my:0,atk:false,dash:1});
  ok('non-elf P2 ignores dash edge',!G.player2.dashCd,'dashCd='+G.player2.dashCd);
  G.player2.cls=2;
  globalThis.__netMsg({t:'in',mx:0,my:0,atk:false}); globalThis.__netMsg({t:'in',mx:0,my:0,atk:false,dash:1});
  ok('elf P2 dashes on edge',G.player2.dashCd>0,'dashCd='+G.player2.dashCd);
}
// 6) guest keyboard bomb also rides the wire (parity with pad)
{
  N().role='guest';
  const b0=G.player.bombs; SENT.length=0;
  H.keydown({key:'b',preventDefault(){}}); H.keyup({key:'b',preventDefault(){}});
  ok('guest keyboard bomb streams, no local blast',ins().some(m=>m.bomb===1)&&G.player.bombs===b0,'bombs '+b0+'→'+G.player.bombs);
}
console.log(results.join('\n'));
console.log(results.every(r=>r.startsWith('PASS'))?'ALL_GUEST_PAD_PASS':'ALL_GUEST_PAD_FAILED');
process.exit(results.every(r=>r.startsWith('PASS'))?0:1);
