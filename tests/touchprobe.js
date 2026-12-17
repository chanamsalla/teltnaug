// touchprobe.js — touch controls: auto/on/off gating (no overlay on a fine-pointer device),
// floating stick -> move axes, buttons -> attack/bomb/dash/interact, keyboard/pad takeover retracts.
const H={};
let RECT={left:0,top:0,width:960,height:624};
let MEDIA={matches:false};
const canvas={width:960,height:624,style:{},
  getContext:()=>ctxP,
  addEventListener:(t,f)=>{H[t]=f;},
  getBoundingClientRect:()=>RECT};
const TEXTS=[]; // fillText(text,x,y,font) capture [text,y,font] — §27/§28 hint/chip collision checks
const ctxP=new Proxy({canvas},{get(t,p){if(p==='canvas')return canvas;if(p==='measureText')return()=>({width:10});if(p==='fillText')return(s,x,y)=>{TEXTS.push([String(s),typeof y==='number'?y:null,t.font||'']);};if(!(p in t))t[p]=(...a)=>({addColorStop(){},width:10});return t[p];},set(t,p,v){t[p]=v;return true;}});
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
  const geo=globalThis.__optsGeo(); // P1-5: single-source geometry (drawOpts and menuTap agree by construction)
  tap(480,geo.y0+idx*geo.pitch);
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
// 23) analog stick easing — half press distinctly slower than full; full = slow-tier 65%.
//     MEASURED AT THE INPUT LEVEL (K().tx, synchronous on Tmove — same technique as §24c), not by
//     displacement: single-frame delta measurements flaked in-suite three times (half=0.6/full=0.0,
//     half=0.8/full=0.0, half=8.0/full=2.0 — maze variants, stairs teleports and forced-spawn
//     knockback all corrupt a one-frame delta; standalone was always green). End-to-end movement is
//     still covered below, leniently (moved>=1 of 4 directions — immune to walls and teleports).
{
  RECT={left:0,top:0,width:960,height:624}; // undo test 10's 2x rect: dx magnitudes matter here
  const pre=globalThis.__dbg(); pre.dailyMode=false; pre.rushMode=false; pre.pendingP2=false;
  N().role=''; N().peerV=0; N().sock=null; // test 18 left us as an online guest — guests stream mx instead of writing K().tx
  const G=playElf(); globalThis.__setOpt('touch','on'); MEDIA.matches=true; globalThis.__setOpt('touchspd','slow');
  G.pendingP2=false; G.p2pick=false; G.paused=false;
  // 23a) eased curve at the axis level: dz=26, cap=64, exp=1.3, slow tier 0.65
  stick(1,400,312);
  Tmove(tt(1,445,312)); const half=Math.abs(K().tx); // dx=45 -> raw=(45-26)/38=0.5 -> 0.5^1.3 * 0.65 ~= 0.264
  Tmove(tt(1,520,312)); const full=Math.abs(K().tx); // dx=120 > cap -> ag()=1 -> 0.65
  Tend(tt(1,520,312));
  ok('half stick magnitude clearly below full',half>0&&half<full*0.6,'half='+half.toFixed(3)+' full='+full.toFixed(3));
  ok('half stick matches the eased curve at slow tier',Math.abs(half-0.65*Math.pow((45-26)/38,1.3))<0.02,'half='+half.toFixed(4)+' want~'+(0.65*Math.pow((45-26)/38,1.3)).toFixed(4));
  ok('full stick = slow tier exactly (0.65)',Math.abs(full-0.65)<1e-9,'full='+full.toFixed(6));
  // 23b) end-to-end: a full stick physically moves the elf in at least one direction
  const p=G.player;
  let moved=0;
  for(const [ux,uy] of [[1,0],[-1,0],[0,1],[0,-1]]){
    const sx=p.x,sy=p.y;
    Tstart(tt(1,400,312)); Tmove(tt(1,400+ux*120,312+uy*120));
    for(let i=0;i<5;i++)frame();
    Tend(tt(1,400+ux*120,312+uy*120));
    if(Math.hypot(p.x-sx,p.y-sy)>1)moved++;
  }
  ok('full stick physically moves the elf (>=1 of 4 directions)',moved>=1,'moved='+moved+'/4');
}
// 24) TOUCH MOVE SPEED option cycles slow -> normal -> fast -> slow via row tap
{
  g().state='opts'; globalThis.__setOpt('touch','on'); MEDIA.matches=true;
  globalThis.__setOpt('touchspd','slow');
  const geo=globalThis.__optsGeo(),sIdx=globalThis.__optRows.findIndex(r=>r.id==='touchspd'); // P1-5: index shifted by the new DIFFICULTY row — derive, don't hardcode
  tap(480,geo.y0+sIdx*geo.pitch); ok('speed row cycles slow->normal',globalThis.__opts().touchspd==='normal',globalThis.__opts().touchspd);
  tap(480,geo.y0+sIdx*geo.pitch); ok('speed row cycles normal->fast',globalThis.__opts().touchspd==='fast',globalThis.__opts().touchspd);
  tap(480,geo.y0+sIdx*geo.pitch); ok('speed row cycles fast->slow',globalThis.__opts().touchspd==='slow',globalThis.__opts().touchspd);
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
// 26) hiscore initials entry on touch — letters/slot/controls via taps (user report 2026-12-06:
//     the entry screen was a keyboard-only dead end, same class of bug as netjoin)
{
  playElf(); globalThis.__setOpt('touch','on'); MEDIA.matches=true;
  const G=g(); G.pending={score:1234,level:3,cls:2,coop:false}; G.entry={chars:[2,2,2],pos:2,player:0}; G.state='entry';
  // design geometry (mirrors TKEY pitch): row0 y=478 A-M, row1 y=524 N-Z, row2 y=570 ◀(350) ▶(480) ✓(610) w=110 h=44; slot boxes at (480+(i-1)*72, 312)
  tap(60,478); ok('letter tap sets the slot and advances',G.entry.chars[2]===0&&G.entry.pos===0,'chars='+G.entry.chars+' pos='+G.entry.pos); // 'A'
  tap(480,524); ok('row-2 letter tap sets slot 0',G.entry.chars[0]===19&&G.entry.pos===1,'chars='+G.entry.chars+' pos='+G.entry.pos);       // 'T'=19
  tap(900,524); ok('rightmost letter tap sets slot 1',G.entry.chars[1]===25&&G.entry.pos===2,'chars='+G.entry.chars+' pos='+G.entry.pos);    // 'Z'=25
  tap(350,570); ok('slot-left control moves back',G.entry.pos===1,'pos='+G.entry.pos);
  tap(480,570); ok('slot-right control moves forward',G.entry.pos===2,'pos='+G.entry.pos);
  tap(408,312); ok('tapping a slot box selects it',G.entry.pos===0,'pos='+G.entry.pos);                                                    // slot 0 box, d=(0-2+3)%3=1
  const TE=globalThis.__tentry&&globalThis.__tentry();
  ok('entry keypad geometry exported single-source (29 keys)',Array.isArray(TE)&&TE.length===29,TE?('len='+TE.length):'missing');
  if(Array.isArray(TE)){
    const ctl=c=>TE.find(b=>b.ch===c);
    ok('controls map to the existing arrow/Enter keys',ctl('\u25c0')&&ctl('\u25c0').k==='ArrowLeft'&&ctl('\u25b6')&&ctl('\u25b6').k==='ArrowRight'&&ctl('\u2713')&&ctl('\u2713').k==='Enter',JSON.stringify(TE.filter(b=>b.k)));
    ok('letter keys sit at the tapped positions',TE.some(b=>b.ch==='T'&&b.cx===480&&b.cy===524)&&TE.some(b=>b.ch==='\u2713'&&b.cx===610&&b.cy===570),'');
  } else { ok('controls map to the existing arrow/Enter keys',false,'no TENTRY'); ok('letter keys sit at the tapped positions',false,'no TENTRY'); }
  tap(610,570); // ✓ = Enter → saves 'TZA' and shows the board
  ok('confirm key carves the name and shows the board',g().state==='scores','state='+g().state);
  ok('name was saved to the hiscore store',(store['teltnaug_hiscores_v1']||'').includes('TZA'),(store['teltnaug_hiscores_v1']||'').slice(0,80));
  // keyboard parity: letters now work on the entry screen too (additive — arrows/Enter/Backspace unchanged)
  G.entry={chars:[2,2,2],pos:0,player:0}; G.state='entry';
  press('q'); ok('typing a letter on the keyboard sets the slot too',G.entry.chars[0]===16&&G.entry.pos===1,'chars='+G.entry.chars+' pos='+G.entry.pos);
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
// 27) touch hints must clear the TBACK chip box (chip center y=580, h=44 → 558..602).
//     Vision QA 2026-12-07: 'TAP AN ITEM TO BUY' (merchant) and 'TAP A ROW TO CHANGE IT' (opts)
//     were drawn at VH-14=562, so the chip's top border cut through both. Glyph box estimate for
//     13px monospace: cap top ≈ baseline-13, AA halo +1, descender ≈ baseline+4 (measured on the
//     live canvas 2026-12-07: baseline 616 → glyph rows 602..615, touching the chip's 601..602 border);
//     2px clearance required. (§23..§26 sit above §19..§22 in this file — numbering is historical.)
{
  globalThis.__setOpt('touch','on'); MEDIA.matches=true;
  const TOP=558,BOT=602;
  const box=s=>{const e=TEXTS.filter(([t])=>t===s).pop();return e&&e[1]!==null?{y:e[1],y0:e[1]-14,y1:e[1]+4}:null;};
  const clears=b=>!!b&&(b.y1<=TOP-2||b.y0>=BOT+2)&&b.y0>=0&&b.y1<=624;
  g().state='title'; globalThis.__setSouls(999); press('m'); frame(); frame();
  ok('merchant screen open for hint check',g().state==='merchant','state='+g().state);
  const mh=box('TAP AN ITEM TO BUY');
  ok('merchant hint clears BACK chip',clears(mh),mh?'baseline='+mh.y:'hint not drawn');
  g().state='opts'; frame(); frame();
  const oh=box('TAP A ROW TO CHANGE IT');
  ok('opts hint clears BACK chip',clears(oh),oh?'baseline='+oh.y:'hint not drawn');
}
// 28) P2-1 opts bottom chrome: the note/help lines must never drift into the TBACK chip (chip
//     box 558..602) as rows are added, and touch must not be shown the keyboard-only help.
//     Glyph box = baseline-px .. baseline+4 (§27 estimator, font size parsed from the capture).
{
  const NOTE='assists and CASUAL difficulty flag your hiscore (*) and multiply the score by 0.6 each';
  const HELP='UP/DOWN select   ENTER change (keys: press any key)   ESC back';
  const HINT='TAP A ROW TO CHANGE IT';
  const px=f=>{const m=/(\d+)px/.exec(f||'');return m?+m[1]:13;};
  const boxes=s=>TEXTS.filter(([t])=>t===s).map(([,y,f])=>({y,y0:y-px(f),y1:y+4})).pop();
  const overlaps=(a,b)=>a&&b&&a.y0<b.y1&&b.y0<a.y1;
  const chipFree=b=>!!b&&b.y1<=556&&b.y0>=0&&b.y1<=624; // >=2px clear of the 558..602 chip box
  // touch mode: chip + hint shown, keyboard help suppressed
  globalThis.__setOpt('touch','on'); MEDIA.matches=true;
  press('Escape'); // any keydown retracts a stale touch overlay (TOUCH.on=false)
  g().state='opts'; g().optSel=0; TEXTS.length=0; frame(); frame();
  const nT=boxes(NOTE),hT=boxes(HELP),hiT=boxes(HINT);
  ok('touch: opts note drawn below the last row',!!nT,'note='+JSON.stringify(nT));
  ok('touch: note clears the BACK chip',chipFree(nT),nT?'box '+nT.y0+'..'+nT.y1:'');
  ok('touch: keyboard help suppressed',!hT,hT?'help drawn at '+hT.y:'');
  ok('touch: tap hint drawn below the chip',!!hiT&&hiT.y0>=604,'hint='+JSON.stringify(hiT));
  ok('touch: note and hint do not overlap each other',!overlaps(nT,hiT),'');
  // keyboard mode: help shown, hint suppressed
  globalThis.__setOpt('touch','off');
  press('q'); // a real keydown retracts the finger overlay (TOUCH.on=false) — same as any keyboard input
  g().state='opts'; TEXTS.length=0; frame(); frame();
  const nK=boxes(NOTE),hK=boxes(HELP),hiK=boxes(HINT);
  ok('keyboard: opts note + help drawn',!!nK&&!!hK,'note='+!!nK+' help='+!!hK);
  ok('keyboard: tap hint suppressed',!hiK,'');
  ok('keyboard: note clears help',!overlaps(nK,hK),'');
  globalThis.__setOpt('touch','auto');
}
console.log(results.join('\n'));
console.log(results.every(r=>r.startsWith('PASS'))?'ALL_TOUCH_PASS':'ALL_TOUCH_FAILED');
process.exit(results.every(r=>r.startsWith('PASS'))?0:1);