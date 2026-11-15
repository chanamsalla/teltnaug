// netprobe.js — Task 2: transport layer + title UI (host/join/code entry/handshake) with mock WS
const H={};
const MOCK={last:null};
const canvas={width:960,height:624,style:{},getContext:()=>ctxP,addEventListener:()=>{}};
const ctxP=new Proxy({canvas},{get(t,p){
  if(p==='canvas')return canvas;
  if(p==='measureText')return()=>({width:10});
  if(!(p in t))t[p]=(...a)=>({addColorStop(){},width:10});
  return t[p];
},set(t,p,v){t[p]=v;return true;}});
global.document={getElementById:()=>canvas,addEventListener:()=>{}};
global.window=global;global.addEventListener=(t,f)=>{H[t]=f;};
let rafCb=null;global.requestAnimationFrame=cb=>{rafCb=cb;return 1;};
let store={};
global.localStorage={getItem:k=>store[k]??null,setItem:(k,v)=>{store[k]=String(v);},removeItem:k=>{delete store[k];}};
require('./gauntlet.js');
const g=()=>globalThis.__dbg(), N=()=>globalThis.__net();
const results=[];
const ok=(name,cond,detail)=>{results.push((cond?'PASS':'FAIL')+' '+name+(detail?' — '+detail:''));};
const kd=k=>H.keydown({key:k,preventDefault(){}});
const ku=k=>H.keyup({key:k,preventDefault(){}});
const press=k=>{kd(k);ku(k);};
let t=0;const frame=()=>{t+=16;rafCb(t);};

globalThis.__setNetFactory(url=>{const w={url,sent:[],readyState:1,
  send(d){w.sent.push(JSON.parse(d));},close(){w.readyState=3;w._closed=true;}};MOCK.last=w;return w;});
const inbox=m=>{const w=MOCK.last;w.onmessage&&w.onmessage({data:JSON.stringify(m)});};

// 0) ROOT-CAUSE REGRESSION: on a fresh bare G, entering a menu state must not throw in update
//    ('press O on fresh load -> screen locks up' — fixed via WORLD_STATES gating in frame())
delete window.__gErr;
['opts','ach','scores','netmenu','netjoin','netwait'].forEach(s=>{
  g().state=s;
  frame();
  ok('bare-G frame in '+s+' has no update error', !window.__gErr, 'gErr='+(window.__gErr||0)+' msg='+(window.__gErrMsg||''));
});
g().state='title'; frame();

// 1) room code generator: length + alphabet (no ambiguous glyphs)
let good=true;
for(let i=0;i<500;i++){
  press('g');press('h');
  const c=N().code;
  if(!/^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{4}$/.test(c))good=false;
  press('Escape'); // netwait -> title
  press('Escape'); // hmm: from netwait Escape -> title
}
ok('host codes are 4 chars from safe alphabet (500 draws)', good);

// 2) title -> netmenu -> join flow
press('Escape'); // ensure title (idempotent-ish: title ignores Escape)
ok('title reachable', g().state==='title', 'state='+g().state);
press('g');ok('G opens netmenu', g().state==='netmenu');
press('j');ok('J opens code entry', g().state==='netjoin');
'ab2'.split('').forEach(press);
ok('typing builds buffer uppercased', N().buf==='AB2', 'buf='+N().buf);
press('k');
ok('4th char auto-connects to relay room path', MOCK.last&&MOCK.last.url==='wss://erickorth.com/gauntlet-ws/r/AB2K', 'url='+(MOCK.last&&MOCK.last.url));
inbox({t:'room',code:'AB2K',role:'guest'});
ok('room ack -> netwait, guest role', g().state==='netwait'&&N().role==='guest');
ok('guest sends hello with version', MOCK.last.sent.some(s=>s.t==='hello'&&s.v===1), JSON.stringify(MOCK.last.sent));
frame();ok('netwait draws without exception', true);

// 3) backspace edits buffer
press('Escape'); // netwait -> title
press('g');press('j');
'XY'.split('').forEach(press);press('Backspace');
ok('backspace trims buffer', N().buf==='X', 'buf='+N().buf);
press('Escape');press('Escape');

// 4) host handshake: guest hello accepted -> welcome; wrong version -> badv + drop
press('g');press('h');
inbox({t:'room',code:N().code,role:'host'});
inbox({t:'hi'});
ok('host sees relay hi (greeted)', N().greeted===true);
inbox({t:'hello',v:1});
ok('host welcomes compatible guest', MOCK.last.sent.some(s=>s.t==='welcome'&&s.v===1));
inbox({t:'hello',v:99});
ok('host refuses wrong version with badv', MOCK.last.sent.some(s=>s.t==='badv'));
press('Escape');

// 5) guest-side refusals
press('g');press('j');'ZZZZ'.split('').forEach(press);
inbox({t:'full'});
ok('full room -> netmenu with error', g().state==='netmenu'&&/full/.test(N().err), 'err='+N().err);
press('j');'ZZZZ'.split('').forEach(press);
inbox({t:'badv'});
ok('version mismatch -> netmenu with error', g().state==='netmenu'&&/version/.test(N().err), 'err='+N().err);

// 6) Escape from netwait closes the socket
press('j');'QQQQ'.split('').forEach(press);
inbox({t:'room',code:'QQQQ',role:'guest'});
const w=MOCK.last;
press('Escape');
ok('Escape leaves netwait and closes socket', g().state==='title'&&w._closed===true);

// 7) relay dc -> back to title (pre-run)
press('j');'WWWW'.split('').forEach(press);
inbox({t:'room',code:'WWWW',role:'guest'});
inbox({t:'dc'});
ok('dc pre-run returns to title', g().state==='title');

// 8) local play untouched: 1-5 still starts runs
press('1');
frame();
ok('local solo start unaffected by net code', g().state==='play'||g().state==='trans', 'state='+g().state);

// 9) menu/net states also draw cleanly mid-run (world exists)
delete window.__gErr;
['netmenu','netjoin','netwait','opts','ach','scores'].forEach(s=>{
  G2=g(); G2.state=s;
  try{frame();ok('frame in live-'+s+' clean', !window.__gErr, 'gErr='+(window.__gErr||0)+' '+(window.__gErrMsg||''));}
  catch(e){ok('frame in live-'+s,false,e.message);}
});
g().state='title';
console.log(results.join('\n'));
console.log(results.every(r=>r.startsWith('PASS'))?'ALL_NET_TESTS_PASS':'NETPROBE_FAIL');
