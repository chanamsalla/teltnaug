// touchprobe.js — touch controls: auto/on/off gating (no overlay on a fine-pointer device),
// floating stick -> move axes, buttons -> attack/bomb/dash/interact, keyboard/pad takeover retracts.
const H={};
let RECT={left:0,top:0,width:960,height:624};
let MEDIA={matches:false};
const canvas={width:960,height:624,style:{},
  getContext:()=>ctxP,
  addEventListener:(t,f)=>{H[t]=f;},
  getBoundingClientRect:()=>RECT};
const ctxP=new Proxy({canvas},{get(t,p){if(p==='canvas')return canvas;if(p==='measureText')return()=>({width:10});if(!(p in t))t[p]=(...a)=>({addColorStop(){},width:10});return t[p];},set(t,p,v){t[p]=v;return true;}});
global.document={getElementById:()=>canvas,addEventListener:()=>{}};
global.window=global;global.addEventListener=(t,f)=>{H[t]=f;};
let rafCb=null;global.requestAnimationFrame=cb=>{rafCb=cb;return 1;};
let store={};
global.localStorage={getItem:k=>store[k]??null,setItem:(k,v)=>{store[k]=String(v);},removeItem:k=>{delete store[k];}};
global.matchMedia=q=>({matches:/coarse/.test(q)?MEDIA.matches:false});
Object.defineProperty(global,'navigator',{value:{getGamepads:()=>[]},writable:true,configurable:true});
require('./teltnaug.js');
const g=()=>globalThis.__dbg(), N=()=>globalThis.__net(), K=()=>globalThis.__keys;
const results=[];
const ok=(name,cond,detail)=>results.push((cond?'PASS':'FAIL')+' '+name+(detail?' — '+detail:''));
let t=0;const frame=()=>{t+=16;rafCb(t);};
const kd=k=>H.keydown({key:k,preventDefault(){}}), ku=k=>H.keyup({key:k,preventDefault(){}});
const press=k=>{kd(k);ku(k);};
const SENT=[];N().sock={readyState:1,send(d){SENT.push(JSON.parse(d));},close(){}};
// touch event builders; vw=960 vh=624 so client==canvas coords when RECT is 1:1
const tt=(id,x,y)=>({identifier:id,clientX:x,clientY:y});
const Tstart=(...ts)=>H.touchstart&&H.touchstart({preventDefault(){},changedTouches:ts,touches:ts});
const Tmove=(...ts)=>H.touchmove&&H.touchmove({preventDefault(){},changedTouches:ts});
const Tend=(...ts)=>H.touchend&&H.touchend({preventDefault(){},changedTouches:ts});
const stick=(id,x,y)=>{Tstart(tt(id,x,y));return id;};
const tap=(x,y)=>{Tstart(tt(1,x,y));Tend(tt(1,x,y));};

// start a solo run so state==='play'
function playElf(){
  globalThis.__dbg().state='title';
  globalThis.__setSouls(999); globalThis.__buy('paladin');
  press('3'); press('Enter'); // elf
  const G=g(); G.state='play'; G.spawnT=9e9; G.enemies=[]; G.traps=[]; G.projs=[];
  G.player.invuln=9999; G.player.bombs=2;
  return G;
}

// 0) auto mode, FINE pointer: a touch must NOT engage the overlay (the PC requirement)
{
  const G=playElf();
  globalThis.__setOpt('touch','auto'); MEDIA.matches=false;
  Tstart(tt(1,200,300));
  ok('auto+fine-pointer: touch does not engage',K().tR!==true&&K().tA!==true&&!globalThis.__touchOn(),'overlay appeared on a PC-class device');
  Tend(tt(1,200,300));
}
// 1) auto mode, COARSE pointer: touch engages, stick drives move axes
{
  const G=playElf();
  globalThis.__setOpt('touch','auto'); MEDIA.matches=true;
  // press left half, drag right -> mx right. stick center at x=200, move to x=300 (dx>deadzone 26)
  Tstart(tt(1,200,312));
  ok('auto+coarse: touch engages overlay',globalThis.__touchOn()===true,'touchOn='+globalThis.__touchOn());
  Tmove(tt(1,300,312));
  ok('stick drag right -> move-right axis',K().tR===true&&K().tL!==true,'tR='+K().tR);
  Tmove(tt(1,100,312)); // dx=-100 past deadzone
  ok('stick drag left -> move-left axis',K().tL===true&&K().tR!==true,'tL='+K().tL);
  Tmove(tt(1,200,200)); // dy=-112 -> up
  ok('stick drag up -> move-up axis',K().tU===true,'tU='+K().tU);
  Tend(tt(1,200,200));
  ok('stick release clears axes',!K().tR&&!K().tL&&!K().tU&&!K().tD,'axes reset='+(K().tR||K().tL||K().tU||K().tD));
}
// 2) deadzone: a tiny drag must not move
{
  const G=playElf(); globalThis.__setOpt('touch','auto'); MEDIA.matches=true;
  Tstart(tt(1,200,312)); Tmove(tt(1,210,312)); // dx=10 < 26
  ok('stick deadzone ignores tiny drift',!K().tR&&!K().tL,'dx10 tR='+K().tR);
  Tend(tt(1,200,312));
}
// 3) attack button (right side) press=down, release=up
{
  const G=playElf(); globalThis.__setOpt('touch','auto'); MEDIA.matches=true;
  const ax=0.86*960, ay=0.74*624;
  Tstart(tt(1,ax,ay));
  ok('attack button engages',K().tA===true,'tA='+K().tA);
  Tend(tt(1,ax,ay));
  ok('attack button releases',K().tA!==true,'tA='+K().tA);
}
// 4) bomb button fires once (edge), spends a bomb
{
  const G=playElf(); globalThis.__setOpt('touch','auto'); MEDIA.matches=true;
  const bx=0.71*960, by=0.85*624;
  const n0=G.player.bombs;
  Tstart(tt(1,bx,by));
  ok('bomb button detonates once',G.player.bombs===n0-1,'bombs '+n0+'→'+G.player.bombs);
  Tmove(tt(1,bx,by)); // holding/moving must not re-fire
  ok('bomb is an edge not a level',G.player.bombs===n0-1,'bombs='+G.player.bombs);
  Tend(tt(1,bx,by));
}
// 5) dash button: elf dashes (dashCd set)
{
  const G=playElf(); globalThis.__setOpt('touch','auto'); MEDIA.matches=true;
  G.player.dashCd=0;
  Tstart(tt(1,0.955*960,0.55*624));
  ok('dash button dashes for elf',G.player.dashCd>0,'dashCd='+G.player.dashCd);
  Tend(tt(1,0.955*960,0.55*624));
}
// 6) interact button sets e-held (cage channel) and clears on release — E shows only with an interactable near (ctx button)
{
  const G=playElf(); globalThis.__setOpt('touch','auto'); MEDIA.matches=true;
  G.altarRoom=null; G.cage={x:G.player.x,y:G.player.y,free:false};
  Tstart(tt(1,0.635*960,0.6*624));
  ok('interact sets E-held',K().e===true,'e='+K().e);
  Tend(tt(1,0.635*960,0.6*624));
  ok('interact release clears E',K().e!==true,'e='+K().e);
}
// 7) keyboard takeover retracts overlay + clears axes
{
  const G=playElf(); globalThis.__setOpt('touch','auto'); MEDIA.matches=true;
  Tstart(tt(1,200,312)); Tmove(tt(1,300,312));
  ok('pre-takeover overlay on',globalThis.__touchOn()===true&&K().tR===true,'');
  kd('a'); // real keyboard press
  ok('keyboard press retracts overlay',globalThis.__touchOn()===false,'touchOn='+globalThis.__touchOn());
  ok('keyboard takeover clears touch axes',!K().tR,'tR='+K().tR);
  ku('a'); // release the takeover key so it can't leak a held-left into later tests
  Tend(tt(1,300,312));
}
// 8) 'off' disables even on a coarse device; 'on' forces even on fine
{
  const G=playElf(); globalThis.__setOpt('touch','off'); MEDIA.matches=true;
  Tstart(tt(1,200,312)); Tmove(tt(1,300,312));
  ok('off: no overlay even on coarse',!globalThis.__touchOn(),'touchOn='+globalThis.__touchOn());
  Tend(tt(1,300,312));
  globalThis.__setOpt('touch','on'); MEDIA.matches=false;
  Tstart(tt(1,200,312)); Tmove(tt(1,300,312));
  ok('on: overlay forces even on fine pointer',globalThis.__touchOn()===true&&K().tR===true,'touchOn='+globalThis.__touchOn());
  Tend(tt(1,300,312));
}
// 9) guest stick streams mx over the wire (finger -> host P2)
{
  const G=playElf();
  N().role='guest'; N().peerV=1; globalThis.__setOpt('touch','on'); MEDIA.matches=true;
  SENT.length=0;
  Tstart(tt(1,200,312)); Tmove(tt(1,300,312));
  const ins=SENT.filter(m=>m.t==='in');
  ok('guest finger-stick streams mx',ins.some(m=>m.mx>=0.64&&m.mx<=0.66),JSON.stringify(ins)); // slow default caps at 0.65 (retuned 2026-12-05)
  Tend(tt(1,200,312));
}
// 10) scaled canvas: rect width != VW must still map stick correctly
{
  const G=playElf(); globalThis.__setOpt('touch','on'); MEDIA.matches=true;
  RECT={left:0,top:0,width:1920,height:1248}; // 2x display size
  // drag to client x=200..400 => canvas dx=(400-200)*960/1920=100 > deadzone
  Tstart(tt(1,400,624)); Tmove(tt(1,600,624));
  ok('scaled canvas maps finger drag to axes',K().tR===true,'tR='+K().tR);
  RECT={left:0,top:0,width:960,height:624};
  Tend(tt(1,400,624));
}
// 11) menu touch: title class circle starts the run (coarse + auto)
{
  N().role=null;
  const G0=g(); G0.state='title';
  globalThis.__setOpt('touch','auto'); MEDIA.matches=true;
  tap(480,500); // elf circle center (raw px, bottom sheet)
  ok('title class-circle tap starts run as elf',g().state==='play'&&g().player&&g().player.cls===2,'state='+g().state+' cls='+(g().player&&g().player.cls));
}
// 11b) the same tap must NOT start anything on a fine-pointer PC (auto)
{
  const G0=g(); G0.state='title';
  globalThis.__setOpt('touch','auto'); MEDIA.matches=false;
  tap(480,500);
  ok('fine-pointer title tap is inert',g().state==='title','state='+g().state);
}
// 12) title chip row: OPTIONS chip opens opts
{
  const G0=g(); G0.state='title';
  globalThis.__setOpt('touch','on'); MEDIA.matches=true;
  tap(480+(6-3.5)*960*0.117,580); // OPTS chip (index 6 of 8)
  ok('OPTS chip opens options',g().state==='opts','state='+g().state);
}
// 13) options row tap toggles that row; BACK chip returns
{
  globalThis.__setOpt('drain',false); g().optSel=0;
  const idx=globalThis.__optRows.findIndex(r=>r.id==='drain');
  tap(480,190+idx*38);
  ok('opts row tap toggles that row',globalThis.__opts().drain===true&&g().optSel===idx,'drain='+globalThis.__opts().drain+' sel='+g().optSel);
  tap(480,580); // ✕ BACK chip (bottom sheet)
  ok('opts BACK chip returns to title',g().state==='title','state='+g().state);
}
// 14) in-game pause icon pauses; any tap resumes
{
  const G=playElf(); globalThis.__setOpt('touch','on'); MEDIA.matches=true;
  tap(926,80);
  ok('pause icon pauses',G.paused===true,'paused='+G.paused);
  tap(400,300);
  ok('tap resumes from pause',G.paused===false,'paused='+G.paused);
}
// 15) contextual E: hidden far from interactables (tap inert), live near the cage
{
  const G=playElf(); globalThis.__setOpt('touch','on'); MEDIA.matches=true;
  G.cage=null; G.altarRoom=null;
  tap(0.635*960,0.6*624);
  ok('E inert when nothing is near',!K().e,'e='+K().e);
  G.cage={x:G.player.x,y:G.player.y,free:false};
  Tstart(tt(1,0.635*960,0.6*624)); // assert while held: release clears E by design
  ok('E live near the cage',K().e===true,'e='+K().e);
  Tend(tt(1,0.635*960,0.6*624));
}
// 16) netpick class circle picks and advances
{
  const G=playElf(); g().state='netpick'; globalThis.__setOpt('touch','on'); MEDIA.matches=true;
  tap(480,500);
  ok('netpick circle tap advances to netwait',g().state==='netwait','state='+g().state);
}
// 17) game-over screen: tap continues to title
{
  const G=playElf(); g().state='over'; globalThis.__setOpt('touch','on'); MEDIA.matches=true;
  tap(480,300);
  ok('over screen tap returns to title',g().state==='title','state='+g().state);
}
// 18) guest touch buttons ride the wire exactly like the guest gamepad: bomb/dash edges + attack hold
{
  const G=playElf();
  N().role='guest'; N().peerV=1; globalThis.__setOpt('touch','on'); MEDIA.matches=true;
  SENT.length=0;
  Tstart(tt(1,0.71*960,0.85*624)); // bomb
  ok('guest touch bomb sends wire edge',SENT.some(m=>m.t==='in'&&m.bomb===1),JSON.stringify(SENT));
  Tend(tt(1,0.71*960,0.85*624));
  SENT.length=0;
  Tstart(tt(1,0.955*960,0.55*624)); // dash
  ok('guest touch dash sends wire edge',SENT.some(m=>m.t==='in'&&m.dash===1),JSON.stringify(SENT));
  Tend(tt(1,0.955*960,0.55*624));
  SENT.length=0;
  Tstart(tt(1,0.86*960,0.74*624)); // attack held
  ok('guest touch attack streams atk=true',SENT.some(m=>m.t==='in'&&m.atk===true),JSON.stringify(SENT));
  Tend(tt(1,0.86*960,0.74*624));
  ok('guest touch release streams atk=false',SENT.some(m=>m.t==='in'&&m.atk===false),JSON.stringify(SENT));
}
// 23) analog stick: eased magnitude — half press distinctly slower than full; full = 85% of keyboard
{
  RECT={left:0,top:0,width:960,height:624}; // undo test 10's 2x rect: dx magnitudes matter here
  const pre=globalThis.__dbg(); pre.dailyMode=false; pre.rushMode=false; pre.pendingP2=false;
  N().role=''; N().peerV=0; N().sock=null; // test 18 left us as an online guest — guests don't simulate locally by design
  const G=playElf(); globalThis.__setOpt('touch','on'); MEDIA.matches=true;
  G.pendingP2=false; G.p2pick=false; G.paused=false;
  const p=G.player; G.spawnT=0;
  // find an open direction (maze seed varies with test-run state)
  p.x=208;p.y=312; // known-open spot (matches fresh-run probe)
  let D=null;
  for(const [ux,uy] of [[1,0],[-1,0],[0,1],[0,-1]]){
    const sx=p.x,sy=p.y;
    Tstart(tt(1,400,312)); Tmove(tt(1,400+ux*120,312+uy*120));
    for(let i=0;i<5;i++)frame();
    if(Math.hypot(p.x-sx,p.y-sy)>1){D=[ux,uy];Tend(tt(1,400+ux*120,312+uy*120));break;}
    Tend(tt(1,400,312));
  }
  ok('analog test has an open direction',!!D,JSON.stringify(D));
  if(D){
    const [ux,uy]=D;
    Tstart(tt(1,400,312));
    Tmove(tt(1,400+ux*45,312+uy*45)); // dx=45: eased curve -> ~0.35
    const x0=p.x,y0=p.y; frame(); const half=Math.hypot(p.x-x0,p.y-y0);
    Tmove(tt(1,400+ux*120,312+uy*120)); // full deflection -> capped 0.85
    const x1=p.x,y1=p.y; for(let i=0;i<5;i++)frame(); const full=Math.hypot(p.x-x1,p.y-y1)/5;
    Tend(tt(1,400+ux*120,312+uy*120));
    const kk=D[0]===1?'ArrowRight':D[0]===-1?'ArrowLeft':(D[1]===1?'ArrowDown':'ArrowUp'); // same single axis as the stick so walls affect both references equally
    const x2=p.x,y2=p.y; for(let i=0;i<5;i++){kd(kk);frame();} const kb=Math.hypot(p.x-x2,p.y-y2)/5; ku(kk);

    ok('half stick clearly slower than full',half>0&&half<full*0.6,'half='+half.toFixed(1)+' full='+full.toFixed(1));
    ok('full stick = slow option speed (65% of keyboard)',Math.abs(full-kb*0.65)<kb*0.1,'full='+full.toFixed(2)+' kb='+kb.toFixed(2));
  }
}
// 24) TOUCH MOVE SPEED option cycles slow -> normal -> fast -> slow via row tap
{
  g().state='opts'; globalThis.__setOpt('touch','on'); MEDIA.matches=true;
  globalThis.__setOpt('touchspd','slow');
  tap(480,190+8*38); ok('speed row cycles slow->normal',globalThis.__opts().touchspd==='normal',globalThis.__opts().touchspd);
  tap(480,190+8*38); ok('speed row cycles normal->fast',globalThis.__opts().touchspd==='fast',globalThis.__opts().touchspd);
  tap(480,190+8*38); ok('speed row cycles fast->slow',globalThis.__opts().touchspd==='slow',globalThis.__opts().touchspd);
}
// 24b) TOUCH MOVE SPEED / TOUCH CONTROLS choices persist — a saved choice must survive reload
//      (user report 2026-12-05: the stick reverts to slow every session; optsLoad dropped both keys)
{
  globalThis.__setOpt('touchspd','fast'); globalThis.__setOpt('touch','on');
  globalThis.__optsReload();
  ok('TOUCH MOVE SPEED choice survives reload',globalThis.__opts().touchspd==='fast',globalThis.__opts().touchspd);
  ok('TOUCH CONTROLS choice survives reload',globalThis.__opts().touch==='on',globalThis.__opts().touch);
  store['teltnaug_opts_v1']=JSON.stringify(Object.assign({},globalThis.__opts(),{touchspd:'bogus',touch:'nope'}));
  globalThis.__optsReload();
  ok('invalid saved cycle values fall back to defaults',globalThis.__opts().touchspd==='slow'&&globalThis.__opts().touch==='auto',JSON.stringify({s:globalThis.__opts().touchspd,t:globalThis.__opts().touch}));
  globalThis.__setOpt('touchspd','slow');
}
// 24c) tier multipliers at full stick deflection: slow 65% / normal 85% / fast 100% of keyboard
//      (retuned 2026-12-05 — slow was 50% + the eased curve made mid-tilt crawl; user report: too slow)
{
  playElf(); globalThis.__setOpt('touch','on'); MEDIA.matches=true;
  const tiers=[['slow',.65],['normal',.85],['fast',1]];
  for(const [tier,mult] of tiers){
    globalThis.__setOpt('touchspd',tier);
    stick(2,400,312); Tmove(tt(2,520,312)); // dx=120 -> beyond the 64px cap -> ag()=1 -> tx=±mult
    ok(tier+' tier = '+(mult*100)+'% of keyboard on full stick',Math.abs(Math.abs(K().tx)-mult)<1e-9,'tx='+K().tx);
    Tend(tt(2,520,312));
  }
  globalThis.__setOpt('touchspd','slow');
}
// 25) netjoin code entry on touch — taps on an on-screen keypad enter the room code
//     (user report 2026-12-06: no way to type a 4-char code on a phone; entry was keyboard-only)
{
  playElf(); globalThis.__setOpt('touch','on'); MEDIA.matches=true;
  N().buf=''; globalThis.__dbg().state='netjoin';
  // geometry (design constants): pitch 70x46, keys 62x40, row centers y=478/524/570, each row centered;
  // row0 = 0-9 + ← + ✕ (12 keys, j-th at cx=480+(j-5.5)*70), row1 = A-M, row2 = N-Z (13 keys, cx=480+(j-6)*70)
  tap(375,478); ok('keypad taps enter the first code char',N().buf==='4','buf='+N().buf);      // '4' j=4 row0
  tap(200,524); ok('letter row 1 tap appends',N().buf==='4C','buf='+N().buf);                   // 'C' j=2 row1
  tap(480,570); ok('letter row 2 tap appends',N().buf==='4CT','buf='+N().buf);                  // 'T' j=6 row2
  tap(795,478); ok('backspace key deletes',N().buf==='4C','buf='+N().buf);                      // '←' j=10 row0
  const TK=globalThis.__tkey&&globalThis.__tkey();
  ok('keypad geometry exported single-source (38 keys)',Array.isArray(TK)&&TK.length===38,TK?('len='+TK.length):'missing');
  if(Array.isArray(TK)){
    const at=(ch)=>TK.find(b=>b.ch===ch);
    ok('exported geometry matches the tapped positions',at('4')&&at('4').cx===375&&at('4').cy===478&&at('C')&&at('C').cx===200&&at('T')&&at('T').cx===480&&at('T').cy===570,JSON.stringify([at('4'),at('C'),at('T')]));
    ok('special keys are Backspace/Escape mapped',TK.some(b=>b.ch==='\u2190')&&TK.some(b=>b.ch==='\u2715'),'');
  } else ok('special keys are Backspace/Escape mapped',false,'no TKEY');
  tap(865,478); ok('cancel key leaves code entry',g().state==='netmenu','state='+g().state);    // '✕' j=11 row0
}
// 19) merchant: row taps buy without leaving; the big bottom BACK chip exits (the old corner chip was missed on phones)
{
  globalThis.__dbg().state='title'; globalThis.__setSouls(999);
  press('m'); ok('merchant open',g().state==='merchant','state='+g().state);
  globalThis.__setOpt('touch','on'); MEDIA.matches=true;
  tap(480,290); // item row 1
  ok('merchant row tap buys and stays',g().state==='merchant','state='+g().state);
  tap(480,580); // BACK chip (sheet)
  ok('merchant BACK exits to title',g().state==='title','state='+g().state);
}
// 20) opts: BACK chip exits to title
{
  g().state='opts'; globalThis.__setOpt('touch','on'); MEDIA.matches=true;
  tap(480,580);
  ok('opts BACK chip exits to title',g().state==='title','state='+g().state);
}
// 21) netready: was a keyboard-only dead-end — class row taps start the run, CANCEL exits
{
  N().role='host'; g().state='netready'; globalThis.__setOpt('touch','on'); MEDIA.matches=true;
  tap(480,340); // class row 3 (y=260+2*40)
  ok('netready row tap picks class and starts',g().state==='play','state='+g().state);
}
// 22) netwait: CANCEL chip exits the room back to netmenu/title
{
  N().role='host'; g().state='netwait'; globalThis.__setOpt('touch','on'); MEDIA.matches=true;
  tap(480,580);
  ok('netwait CANCEL leaves room',g().state==='netmenu'||g().state==='title','state='+g().state);
}
console.log(results.join('\n'));
console.log(results.every(r=>r.startsWith('PASS'))?'ALL_TOUCH_PASS':'ALL_TOUCH_FAILED');
process.exit(results.every(r=>r.startsWith('PASS'))?0:1);