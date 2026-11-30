// sndprobe.js — online SFX + shake relay: the guest never simulates, so host-fired gameplay
// sounds must ride the snapshot ('q') and replay there; shake peaks ride 'sh' and decay locally.
const H={};
const canvas={width:960,height:624,style:{},getContext:()=>ctxP,addEventListener:(t,f)=>{H[t]=f;}};
const ctxP=new Proxy({canvas},{get(t,p){if(p==='canvas')return canvas;if(p==='measureText')return()=>({width:10});if(!(p in t))t[p]=(...a)=>({addColorStop(){},width:10});return t[p];},set(t,p,v){t[p]=v;return true;}});
global.document={getElementById:()=>canvas,addEventListener:()=>{}};
global.window=global;global.addEventListener=(t,f)=>{H[t]=f;};
let rafCb=null;global.requestAnimationFrame=cb=>{rafCb=cb;return 1;};
let store={};
global.localStorage={getItem:k=>store[k]??null,setItem:(k,v)=>{store[k]=String(v);},removeItem:k=>{delete store[k];}};
require('./teltnaug.js');
const g=()=>globalThis.__dbg(), N=()=>globalThis.__net();
const results=[];
const ok=(name,cond,detail)=>results.push((cond?'PASS':'FAIL')+' '+name+(detail?' — '+detail:''));
let t=0;const frame=()=>{t+=16;rafCb(t);};
const SENT=[];
N().sock={readyState:1,send(d){SENT.push(JSON.parse(d));},close(){}};
const snaps=()=>SENT.filter(m=>m.t==='s');

globalThis.__build(3);
const G=g(); G.state='play'; G.spawnT=9e9; G.enemies=[];

// 1) host WITH peer: fired SFX ride the next snapshot, deduped, queue drained after send
{
  N().role='host'; N().peerV=1;
  globalThis.__sndFire('hit'); globalThis.__sndFire('hit'); globalThis.__sndFire('swing');
  for(let i=0;i<4;i++)frame(); // >0.05s so at least one snapshot goes out
  const s=snaps().find(m=>m.q);
  ok('host relays fired SFX in snapshot',!!s&&Array.isArray(s.q)&&s.q.includes('hit')&&s.q.includes('swing'),JSON.stringify(s&&s.q));
  ok('SFX deduped within a snapshot window',!!s.q&&!s.q.includes('kill')&&s.q.filter(k=>k==='hit').length===1,'q='+JSON.stringify(s.q));
  const n=snaps().length;
  for(let i=0;i<6;i++)frame(); // no new sounds fired
  const later=snaps().slice(n).find(m=>m.q);
  ok('queue drains (later snapshots carry no stale SFX)',!later,JSON.stringify(later&&later.q));
}
// 2) host WITHOUT peer: sounds play but nothing is queued onto the wire
{
  N().role='host'; N().peerV=0;
  const n0=snaps().length;
  globalThis.__sndFire('door');
  for(let i=0;i<6;i++)frame();
  ok('no peer: no SFX traffic',snaps().length===n0,'snaps added='+(snaps().length-n0));
}
// 3) guest replays q (tap observes) without re-queueing; junk keys must not throw
{
  N().role='guest'; N().peerV=1;
  const heard=[]; globalThis.__sndTap(k=>heard.push(k));
  let threw=false;
  try{
    globalThis.__netMsg({t:'s',v:1,st:'play',lv:1,pl:[{cls:0,x:1,y:1,hp:10,maxhp:10,dead:false}],en:[],it:[],pr:[],rm:[],tp:[],cr:[],card:null,pend:null,rush:false,daily:false,low:false,p2:0,q:['hit','swing','no_such_sound']});
  }catch(e){threw=true;}
  ok('guest replays host SFX',heard.includes('hit')&&heard.includes('swing'),'heard='+heard);
  ok('junk SFX key ignored',!threw,'threw='+threw);
  SENT.length=0;
  for(let i=0;i<6;i++)frame();
  ok('guest never re-queues onto the wire',!snaps().length,'sent='+snaps().length);
  globalThis.__sndTap(null);
}
// 4) shake relay: snapshot carries sh, guest applies it and netTick decays it
{
  N().role='guest';
  globalThis.__netMsg({t:'s',v:1,st:'play',lv:1,pl:[{cls:0,x:1,y:1,hp:10,maxhp:10,dead:false}],en:[],it:[],pr:[],rm:[],tp:[],cr:[],card:null,pend:null,rush:false,daily:false,low:false,p2:0,sh:10});
  const gshake=globalThis.__shake();
  ok('guest takes shake peak',gshake>5&&gshake<=10,'shake='+gshake.toFixed(1));
  for(let i=0;i<40;i++)frame(); // ~0.64s at dt*24 decay -> 0
  ok('guest shake decays to zero',globalThis.__shake()<0.1,'shake='+globalThis.__shake().toFixed(2));
}
// 5) solo local game (no NET role): sounds play, nothing queues
{
  N().role=null;
  // applySnap in test 4 replaced G.player with a minimal snapshot player; restore a real one so update() is valid
  globalThis.__build(3); const GG=g(); GG.state='play'; GG.spawnT=9e9; GG.enemies=[];
  globalThis.__sndFire('gold');
  for(let i=0;i<6;i++)frame();
  ok('solo play: no SFX relay traffic',!snaps().length&&!SENT.some(m=>m.t==='s'),'');
}
console.log(results.join('\n'));
console.log(results.every(r=>r.startsWith('PASS'))?'ALL_SND_PASS':'ALL_SND_FAILED');
process.exit(results.every(r=>r.startsWith('PASS'))?0:1);
