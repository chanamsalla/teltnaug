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
require('./teltnaug.js');
const g=()=>globalThis.__dbg(), N=()=>globalThis.__net();
const results=[];
const ok=(name,cond,detail)=>{results.push((cond?'PASS':'FAIL')+' '+name+(detail?' — '+detail:''));};
const kd=k=>H.keydown({key:k,preventDefault(){}});
const ku=k=>H.keyup({key:k,preventDefault(){}});
const press=k=>{kd(k);ku(k);};
let t=0;const frame=()=>{t+=16;rafCb(t);};
// place P1 and P2 at their legal spawn points (arbitrary coords can embed in walls -> de-embed skews deltas)
function placeAtStart(){
  const G=g(); const T=32;
  const r=G.start||{x:2,y:2,w:8,h:6};
  G.player.x=(r.x+r.w/2)*T; G.player.y=(r.y+r.h/2)*T;
  if(G.player2){G.player2.x=(r.x+r.w/2)*T+24;G.player2.y=(r.y+r.h/2)*T+24;}
  G.player.invuln=2; if(G.player2)G.player2.invuln=2;
}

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
ok('4th char auto-connects to relay room path', MOCK.last&&MOCK.last.url==='wss://erickorth.com/teltnaug-ws/r/AB2K', 'url='+(MOCK.last&&MOCK.last.url));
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
ok('host advances to class selection after handshake', g().state==='netready', 'state='+g().state);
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
// 10) Task 3: net guest join -> pickP2 -> remote input -> disconnect keeps host solo
// host side wiring
g().state='title';
press('g');press('h');
inbox({t:'room',code:'TEST',role:'host'});
inbox({t:'hi'});
inbox({t:'hello',v:1});
ok('host: peerV set after compatible hello', N().peerV===1);
ok('host: compatible hello opens class selection', g().state==='netready', 'state='+g().state);
press('1'); // start run with friend waiting -> auto pickreq
ok('host: run start sends pickreq + p2pick frozen', g().p2pick===true&&MOCK.last.sent.some(s=>s.t==='pickreq'), 'p2pick='+g().p2pick);
inbox({t:'cls',n:3});
ok('host: guest cls creates player2 with right class', g().player2&&g().player2.cls===2, 'p2='+(g().player2&&g().player2.cls));
ok('host: p2ok ack sent', MOCK.last.sent.some(s=>s.t==='p2ok'));
ok('host: world unfrozen after pick', g().p2pick===false);
// remote input moves P2 on the host (spawn at the legal start so de-embed can't confound the delta)
placeAtStart();
g().player2.kbx=0;g().player2.kby=0;
inbox({t:'in',mx:1,my:0,atk:false});
const x0=g().player2.x;
for(let i=0;i<12;i++)frame();
ok('host: guest input drives P2 movement', g().player2.x>x0, 'dx='+(g().player2.x-x0).toFixed(1));
inbox({t:'in',mx:0,my:0,atk:false});
// disconnect mid-run: P2 dropped, host keeps playing
inbox({t:'dc'});
ok('host: dc mid-run drops P2, run continues', g().player2===null&&['play','trans','cards','shop'].includes(g().state), 'state='+g().state);
ok('host: vIn cleared after dc', N().peerV===0);
// guest side: pickreq -> netpick screen -> cls sent
g().state='title';
press('g');
press('j');'TEST'.split('').forEach(press);
inbox({t:'room',code:'TEST',role:'guest'});
inbox({t:'welcome',v:1});
inbox({t:'pickreq'});
ok('guest: pickreq opens netpick', g().state==='netpick');
press('4');
ok('guest: class press sends cls + returns to netwait', MOCK.last.sent.some(s=>s.t==='cls'&&s.n===4)&&g().state==='netwait');
inbox({t:'p2ok'});
ok('guest: p2ok keeps netwait', g().state==='netwait');
// guest control streaming: keys mirrored as 'in' while in play
g().state='play';
N().lastInS='';
kd('d');
ok('guest: keydown streams in{mx:1}', MOCK.last.sent.some(s=>s.t==='in'&&s.mx===1), JSON.stringify(MOCK.last.sent.slice(-2)));
ku('d');
ok('guest: keyup streams neutral', MOCK.last.sent.some((s,i)=>s.t==='in'&&s.mx===0&&i>=1));
g().state='title';
// 11) Task 5: meta isolation + session close semantics
const storeKeys=()=>Object.keys(store).filter(k=>k.startsWith('teltnaug_'));
// guest: meta writes must never hit storage
g().state='title'; N().role=null;
press('g');press('j');'MMMM'.split('').forEach(press);
inbox({t:'room',code:'MMMM',role:'guest'});
inbox({t:'welcome',v:1});
globalThis.__setSouls(900); globalThis.__buy('paladin');
ok('guest: no meta keys written to storage', storeKeys().length===0, JSON.stringify(storeKeys()));
// control: solo (no role) writes DO land
N().role=null;
globalThis.__setSouls(900); globalThis.__buy('paladin');
ok('solo control: meta keys written', storeKeys().length>0, JSON.stringify(storeKeys()));
// guest dc mid-play: exits to title with visible reason
press('g');press('j');'NNNN'.split('').forEach(press);
inbox({t:'room',code:'NNNN',role:'guest'});
inbox({t:'welcome',v:1});
g().state='play'; // mirror state
inbox({t:'dc'});
ok('guest dc mid-play -> title with reason', g().state==='title'&&/lost/.test(N().err), 'state='+g().state+' err='+N().err);
// host ending an online run closes the room
press('g');press('h');
inbox({t:'room',code:'PPE',role:'host'});
inbox({t:'hi'});inbox({t:'hello',v:1});
const sock=MOCK.last;
g().state='over';
press('Enter');
ok('host Enter at over closes socket (guest gets dc)', sock._closed===true&&g().state==='title');
// 12) Task 6: card prompts — owner decides; guest picks route through host only for guest-owned xp cards
const mkCard=t=>({n:'C'+t,f:p=>{p.__picked=(p.__picked||0)+1;}});
const arm=(kind,owner)=>{const G3=g();G3.state='cards';G3.cardKind=kind;G3.xpP=owner;G3.cardChoices=[mkCard(0),mkCard(1),mkCard(2)];return G3;};
g().state='title';N().role=null;
press('g');press('h');
inbox({t:'room',code:'CARDS',role:'host'});inbox({t:'hi'});inbox({t:'hello',v:1});
press('1');inbox({t:'cls',n:1});
let G3=arm('xp',g().player2);
inbox({t:'card',i:2});
ok('guest pick applies guest-owned xp card', g().player2.__picked===1&&g().cardChoices===null&&g().state==='play', 'picked='+(g().player2.__picked||0));
G3=arm('xp',g().player2);
press('1');
ok('host keys ignored while guest owns the prompt', g().cardChoices!==null&&g().state==='cards');
inbox({t:'card',i:0});
ok('second guest pick resolves too', g().player2.__picked>=1&&g().state==='play');
G3=arm('xp',g().player);
inbox({t:'card',i:1});
ok('guest msg ignored for host-owned card', g().cardChoices!==null);
press('2');
ok('host decides its own card', g().cardChoices===null&&g().state==='play');
G3=arm(null,g().player); // team level-clear card
inbox({t:'card',i:0});
ok('guest ignored on team card', g().cardChoices!==null);
press('1');
ok('host decides team card', g().cardChoices===null&&g().state==='trans');
// guest side: its keypress in cards sends, never applies locally
N().role=null;g().state='title';
press('g');press('j');'CCCD'.split('').forEach(press);
inbox({t:'room',code:'CCCD',role:'guest'});inbox({t:'welcome',v:1});
g().state='cards';g().cardChoices=[mkCard(0),mkCard(1),mkCard(2)];g().cardKind='xp';g().xpP=g().player;
const p2hp=g().player.hp;
g().player.__picked=0; // team-card test above incremented counters on all players; isolate this subtest
press('3');
ok('guest card key sends, does not apply locally', MOCK.last.sent.some(s=>s.t==='card'&&s.i===2)&&g().cardChoices!==null&&!g().player.__picked);
console.log(results.join('\n'));
console.log(results.every(r=>r.startsWith('PASS'))?'ALL_NET_TESTS_PASS':'NETPROBE_FAIL');
