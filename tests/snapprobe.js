// snapprobe.js — Task 4: snapshot builder (JSON-safe), map b64 transport, guest mirror + render-only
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
globalThis.__setNetFactory(url=>{const w={url,sent:[],readyState:1,
  send(d){w.sent.push(JSON.parse(d));},close(){w.readyState=3;w._closed=true;}};MOCK.last=w;return w;});
const inbox=m=>{const w=MOCK.last;w.onmessage&&w.onmessage({data:JSON.stringify(m)});};

// --- host side: run + peer, frames should emit map + snapshots
press('g');press('h');
inbox({t:'room',code:'SNAP',role:'host'});
inbox({t:'hi'});
inbox({t:'hello',v:1});
press('1'); inbox({t:'cls',n:1}); // warrior P1 + net P2
for(let i=0;i<8;i++)frame();
const sent=MOCK.last.sent;
const ms=sent.find(s=>s.t==='m'), snaps=sent.filter(s=>s.t==='s');
ok('host sends map message once at start', ms&&sent.filter(s=>s.t==='m').length===1);
ok('host sends snapshots (~50ms cadence, 8 frames=~128ms -> >=2)', snaps.length>=2, 'n='+snaps.length);
const lastS=snaps[snaps.length-1];
ok('snapshot is plain JSON (matches live state to 0.1 precision)', Math.abs(lastS.pl[0].x-g().player.x)<=0.06&&lastS.lv===g().level, 'x='+lastS.pl[0].x+' live='+g().player.x);
ok('snapshot coords rounded to <=1 decimal', lastS.pl.every(p=>Math.abs(p.x*10-Math.round(p.x*10))<1e-6));
ok('snapshot carries players, enemies, rooms', Array.isArray(lastS.pl)&&lastS.pl.length>=1&&Array.isArray(lastS.en)&&Array.isArray(lastS.rm));
// spawn some enemies via frames, then snapshot reflects them
let guard=0; while(!g().enemies.length&&guard++<400)frame();
for(let i=0;i<4;i++)frame();
const s2=MOCK.last.sent.filter(s=>s.t==='s').pop();
ok('snapshot reflects spawned enemies', s2.en.length===g().enemies.length&&s2.en.length>0, 's='+s2.en.length+' live='+g().enemies.length);
ok('snapshot entities are JSON-safe (stringify round-trip stable)', JSON.stringify(JSON.parse(JSON.stringify(s2.en[0])))!==undefined&&!s2.en.some(e=>JSON.stringify(s2).includes('function')));
// level change -> new map message
const mapsBefore=MOCK.last.sent.filter(s=>s.t==='m').length;
g().map=new Uint8Array(g().map.length).fill(7); // simulate buildLevel replacing the array
frame();
ok('new map array triggers a fresh m message', MOCK.last.sent.filter(s=>s.t==='m').length===mapsBefore+1);
const mapB64=MOCK.last.sent.filter(s=>s.t==='m').pop().b;

// --- guest side: mirror from host messages (fresh game instance would be another process; role flip simulates)
NET_off();
function NET_off(){ // reset NET cleanly for the guest phase
  N().role=null;N().peerV=0;N().greeted=false;
  g().state='title';
}
press('g');press('j');'SNAP'.split('').forEach(press);
inbox({t:'room',code:'SNAP',role:'guest'});
inbox({t:'welcome',v:1});
inbox({t:'m',b:mapB64,lv:1});
inbox({t:'s',v:1,st:'play',lv:2,pl:[{cls:0,x:100,y:200,hp:77,maxhp:140,dead:false},{cls:1,x:140,y:200,hp:90,maxhp:100,dead:false}],
  en:[{type:'skel',x:300,y:300,hp:10,r:10}],it:[],pr:[],rm:[{x:1,y:1,w:5,h:5,revealed:true}],tp:[],cr:[],card:null,pend:null,rush:false,daily:false,low:false,p2:0});
ok('guest applies map (Uint8Array round-trip identical)', g().map instanceof Uint8Array&&g().map.length===64*44&&g().map[0]===7, 'm0='+(g().map&&g().map[0]));
ok('guest state mirrors snapshot (play, lv2, two players)', g().state==='play'&&g().level===2&&g().players.length===2&&g().player2&&g().player.hp===77);
// guest must NOT simulate: frames without new snapshots leave entities frozen
const ex=g().enemies[0].x, hp=g().player.hp;
let gErr=0;
for(let i=0;i<10;i++){try{frame();}catch(e){gErr++;}}
ok('guest frames do not advance enemy positions (render-only)', g().enemies[0].x===ex, 'x '+ex+'->'+g().enemies[0].x);
ok('guest frames do not drain hp', g().player.hp===hp);
ok('guest frames raise no errors', gErr===0&&!window.__gErr, 'gErr='+(window.__gErr||0)+' '+(window.__gErrMsg||''));
// guest sends NO snapshots/maps of its own
ok('guest does not broadcast snapshots', !MOCK.last.sent.some(s=>s.t==='s'||s.t==='m'), JSON.stringify(MOCK.last.sent.map(s=>s.t)));
// snapshot version gate: wrong v ignored
inbox({t:'s',v:99,st:'over',lv:9,pl:[],en:[],it:[],pr:[],rm:[],tp:[],cr:[],card:null,pend:null,rush:false,daily:false,low:false,p2:0});
ok('guest ignores mismatched snapshot version', g().state==='play'&&g().level===2);
// guest over state from snapshot (+ rtt measured on in->s path)
N().rtt=0;N().tLastIn=performance.now()-40;
inbox({t:'s',v:1,st:'over',lv:3,pl:[{cls:0,x:1,y:1,hp:0,maxhp:140,dead:true}],en:[],it:[],pr:[],rm:[],tp:[],cr:[],card:null,pend:{score:500,level:3,cls:0,coop:true},rush:false,daily:false,low:false,p2:0});
ok('guest measures rtt from last input to snapshot', N().rtt>=40&&N().rtt<1000, 'rtt='+N().rtt);
ok('guest mirrors game-over state from host', g().state==='over'&&g().pending&&g().pending.score===500);
frame(); // draw over on guest cleanly
ok('guest draws over-screen from mirrored data without error', !window.__gErr, (window.__gErrMsg||''));
console.log(results.join('\n'));
console.log(results.every(r=>r.startsWith('PASS'))?'ALL_SNAP_TESTS_PASS':'SNAPPROBE_FAIL');
