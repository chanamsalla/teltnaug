// Co-op merchant stock is visible to P2; host-authoritative requests buy once for the chosen player.
const H={},texts=[];
const canvas={width:960,height:624,style:{},getContext:()=>ctxP,addEventListener:(t,f)=>{H[t]=f;}};
const ctxP=new Proxy({canvas},{get(t,p){if(p==='canvas')return canvas;if(p==='fillText')return(s,x,y)=>texts.push(String(s));if(p==='measureText')return()=>({width:10});if(!(p in t))t[p]=(...a)=>({addColorStop(){},width:10});return t[p];},set(t,p,v){t[p]=v;return true;}});
global.document={getElementById:()=>canvas,addEventListener(){}};global.window=global;global.addEventListener=(t,f)=>{H[t]=f;};
let rafCb=null,t=0;global.requestAnimationFrame=cb=>{rafCb=cb;return 1;};global.performance={now:()=>t};
let store={};global.localStorage={getItem:k=>store[k]??null,setItem:(k,v)=>{store[k]=String(v);},removeItem:k=>{delete store[k];}};global.location={search:''};
require('./teltnaug.js');
const g=()=>globalThis.__dbg(),n=()=>globalThis.__net(),results=[];
const ok=(label,pass,detail='')=>results.push(`${pass?'PASS':'FAIL'} ${label}${detail?' — '+detail:''}`);
const key=k=>{H.keydown({key:k,preventDefault(){}});H.keyup({key:k,preventDefault(){}});};
const step=count=>{for(let i=0;i<count;i++){t+=16;const cb=rafCb;cb&&cb(t);}};
const sock={sent:[],url:'',readyState:1,send(d){sock.sent.push(JSON.parse(d));},close(){sock.readyState=3;}};

g().state='title';key('1');step(2);
globalThis.__setNetFactory(url=>{sock.url=url;return sock;});
g().state='title';key('g');key('j');'ABCD'.split('').forEach(key);
sock.onmessage({data:JSON.stringify({t:'room',code:'ABCD',role:'guest'})});
sock.onmessage({data:JSON.stringify({t:'welcome',v:1})});
const p1=JSON.parse(JSON.stringify(g().player)),p2=JSON.parse(JSON.stringify(g().player));
p1.hp=40;p1.gold=500;p2.hp=20;p2.gold=500;
const stock=[
  {it:{n:'FULL HEAL',p:200,d:'restore all HP'},sold:false},
  {it:{n:'BOMB',p:150,d:'carry a bomb'},sold:false},
  {it:{n:'+1 LIFE',p:100,d:'one more life'},sold:false}
];
sock.onmessage({data:JSON.stringify({t:'s',v:1,st:'shop',lv:2,low:false,pl:[p1,p2],en:[],it:[],pr:[],rm:[],tp:[],cr:[],card:null,pend:null,rush:false,daily:false,shop:stock.map(s=>({it:s.it,sold:s.sold}))})});
texts.length=0;step(1);
ok('P2 receives and sees current shop stock',g().state==='shop'&&texts.some(x=>x.includes('FULL HEAL'))&&texts.some(x=>x.includes('BOMB')),`state=${g().state}; labels=${texts.filter(x=>x.includes('FULL HEAL')||x.includes('BOMB')).join(',')}`);
ok('guest shop identifies P2 purchase controls',texts.some(x=>x.includes('P2')||x.includes('PLAYER 2')));
key('1');
const request=sock.sent.find(m=>m.t==='buy'&&m.i===0);
ok('guest can request a shop item',!!request,JSON.stringify(request||null));
ok('guest purchase targets P2 and is host-authoritative',g().player2.hp===20&&g().player.gold===500);

// The host processes the guest's request against its authoritative stock and player state.
n().role='host';n().peerV=1;g().state='shop';g().player=p1;g().player2=p2;g().players=[p1,p2];g().shopStock=[
  {it:{n:'FULL HEAL',p:200,d:'restore all HP',f:p=>{p.hp=p.maxhp;}},sold:false},
  {it:{n:'BOMB',p:150,d:'carry a bomb',f:p=>{p.bombs++;}},sold:false},
  {it:{n:'+1 LIFE',p:100,d:'one more life',f:p=>{p.lives++;}},sold:false}
];
sock.onmessage({data:JSON.stringify({t:'buy',i:0})});
ok('host applies item to P2 and deducts shared gold once',p2.hp===p2.maxhp&&p1.gold===300&&g().shopStock[0].sold===true,`p2hp=${p2.hp}; gold=${p1.gold}; sold=${g().shopStock[0].sold}`);
sock.onmessage({data:JSON.stringify({t:'buy',i:0})});
ok('duplicate guest request cannot rebuy a sold item',p1.gold===300&&g().shopStock[0].sold===true,`gold=${p1.gold}`);
key('2');
ok('host can buy an item for P1',p1.bombs===1&&p1.gold===150,`bombs=${p1.bombs}; gold=${p1.gold}`);
key('k');
ok('local P2 controls can select items for P2',p2.lives===4&&p1.gold===50,`p2lives=${p2.lives}; gold=${p1.gold}`);

console.log(results.join('\n'));
console.log(results.every(x=>x.startsWith('PASS'))?'ALL_COOP_SHOP_TESTS_PASS':'COOP_SHOP_TESTS_FAILED');
if(results.some(x=>x.startsWith('FAIL')))process.exitCode=1;
