// Gamepad input: stick/dpad/A/X/Start mapped through pollGamepad (Task 20)
const H={};
const canvas={width:960,height:624,style:{},getContext:()=>ctxP,addEventListener:(t,f)=>{H[t]=f;}};
const ctxP=new Proxy({canvas},{get(t,p){if(p==='canvas')return canvas;if(p==='measureText')return()=>({width:10});if(!(p in t))t[p]=(...a)=>({addColorStop(){},width:10});return t[p];},set(t,p,v){t[p]=v;return true;}});
global.document={getElementById:()=>canvas,addEventListener:(t,f)=>{H[t]=f;}};
global.window=global;global.addEventListener=(t,f)=>{H[t]=f;};
let rafCb=null;global.requestAnimationFrame=cb=>{rafCb=cb;return 1;};
// stubbed pad: buttons indexed 0=A 1=B 2=X 7=RT 9=Start 12-15=dpad U D L R
const pad={connected:true,axes:[0,0],buttons:Array.from({length:16},()=>({pressed:false,value:0}))};
const setNav=v=>Object.defineProperty(global,'navigator',{value:v,writable:true,configurable:true});
setNav({getGamepads:()=>[pad]});
require('./teltnaug.js');
let t=0;const step=n=>{for(let i=0;i<n;i++){t+=16;const cb=rafCb;cb&&cb(t);}};
const press=(i,on)=>{pad.buttons[i].pressed=on;pad.buttons[i].value=on?1:0;};
const results=[];
const ok=(name,cond,detail)=>{results.push((cond?'PASS':'FAIL')+' '+name+(detail?' — '+detail:''));};
const K=globalThis.__keys, g=()=>globalThis.__dbg();
step(3); // no crash without a pad at load
// 1. stick axes -> movement keys, deadzone respected
pad.axes=[0.9,-0.8]; globalThis.__pad();
ok('stick right/up mapped', K.padR===true&&K.padU===true&&K.padL===false, JSON.stringify([K.padL,K.padR,K.padU,K.padD]));
pad.axes=[0.2,-0.25]; globalThis.__pad();
ok('deadzone 0.3 respected', !K.padR&&!K.padL&&!K.padU&&!K.padD, 'axes .2/-.25 -> '+JSON.stringify([K.padR,K.padU]));
// 2. d-pad buttons map to directions too
press(15,true); globalThis.__pad();
ok('d-pad right mapped', K.padR===true, 'padR='+K.padR);
press(15,false);
// 3. stick actually moves the player through the real input path
{
  g().state='title'; H.keydown({key:'1',preventDefault(){}}); step(3);
  const p=g().player; p.invuln=9999; g().spawnT=9e9; g().enemies=[];
  const x0=p.x;
  pad.axes=[0.9,0]; step(20);
  ok('stick moves the player', p.x>x0+8, 'dx='+(p.x-x0).toFixed(1));
  pad.axes=[0,0]; step(2);
}
// 4. A attacks in play, confirms menus otherwise
{
  const p=g().player;
  p.atkT=0; press(0,true); globalThis.__pad();
  ok('A held = attack input live', K.padA===true, 'padA='+K.padA);
  press(0,false); globalThis.__pad();
  g().state='scores';
  press(0,true); globalThis.__pad(); press(0,false);
  ok('A confirms in menus (scores->title)', g().state==='title', 'state='+g().state);
}
// 5. X dashes for the elf only
{
  g().state='title'; H.keydown({key:'1',preventDefault(){}}); step(3); // knight: no dash
  const p=g().player; p.dashT=0;
  press(2,true); globalThis.__pad(); press(2,false);
  ok('X on non-elf: no dash', !(p.dashT>0), 'dashT='+p.dashT);
  g().state='title'; H.keydown({key:'3',preventDefault(){}}); step(3); // elf
  const p2=g().player;
  press(2,true); globalThis.__pad(); press(2,false);
  ok('X on elf dashes', p2.dashT>0, 'dashT='+p2.dashT);
}
// 6. Start toggles pause
{
  const gg=g(); gg.paused=false;
  press(9,true); globalThis.__pad(); press(9,false);
  ok('Start pauses', gg.paused===true, 'paused='+gg.paused);
  globalThis.__pad(); // let the release register before pressing again
  press(9,true); globalThis.__pad(); press(9,false);
  ok('Start unpauses', gg.paused===false, 'paused='+gg.paused);
}
// 7. absent pad clears everything (no stuck input)
{
  setNav({getGamepads:()=>[]});
  pad.axes=[0.9,0]; press(0,true);
  globalThis.__pad();
  ok('unplugged pad leaves no stuck keys', !K.padR&&!K.padA, JSON.stringify([K.padR,K.padA]));
}
// ---- Xbox menu report 2026-12-07: pad-only navigation. A on title must activate the
// focused item (SPACE semantics); A used to send Enter = the legacy scores hotkey, so a
// console player could never start a run or reach any title menu. D-pad must navigate
// opts/entry (was title-only) and B must back out (menus had no gamepad cancel).
setNav({getGamepads:()=>[pad]}); // §7 unplugged the pad and left A held — restore both
press(0,false); pad.axes=[0,0]; globalThis.__pad();
const tapPad=i=>{press(i,true);globalThis.__pad();press(i,false);globalThis.__pad();};
// 8. title: A activates the focused item; B backs out
{
  const G=g(); G.state='title';
  G.titleSel=globalThis.__titleItems().findIndex(it=>it.kind==='opts');
  tapPad(0);
  ok('A on title activates the focused item', G.state==='opts', 'state='+G.state);
  tapPad(1);
  ok('B backs out of opts to title', G.state==='title', 'state='+G.state);
}
// 9. opts: d-pad moves the row cursor
{
  const G=g(); G.state='title'; H.keydown({key:'o',preventDefault(){}});
  const rows=globalThis.__optsRows.length;
  const sel0=G.optSel||0;
  tapPad(13);
  ok('d-pad down moves the opts cursor', G.optSel===(sel0+1)%rows, 'sel '+sel0+'->'+G.optSel);
  tapPad(12);
  ok('d-pad up moves the opts cursor back', G.optSel===sel0, 'sel='+G.optSel);
  H.keydown({key:'Escape',preventDefault(){}});
}
// 10. entry: d-pad L/R moves the slot, U/D cycles the letter, A submits
{
  const G=g(); G.state='entry'; G.entry={chars:[0,0,0],pos:0,player:0};
  G.pending={score:0,level:1,cls:0,coop:false};
  tapPad(15);
  ok('d-pad right moves the entry slot', G.entry.pos===1, 'pos='+G.entry.pos);
  tapPad(12);
  ok('d-pad up cycles the letter', G.entry.chars[1]===1, 'chars='+JSON.stringify(G.entry.chars));
  tapPad(0);
  ok('A submits the entry', G.state==='scores', 'state='+G.state);
}
// 11. keyboard paths preserved (plan non-negotiable): Enter=scores on title, SPACE activates
{
  const G=g(); G.state='title'; H.keydown({key:'Enter',preventDefault(){}});
  ok('Enter on title still opens scores (keyboard)', G.state==='scores', 'state='+G.state);
  G.state='title'; G.titleSel=globalThis.__titleItems().findIndex(it=>it.kind==='opts');
  H.keydown({key:' ',preventDefault(){}});
  ok('SPACE still activates the focused item (keyboard)', G.state==='opts', 'state='+G.state);
  H.keydown({key:'Escape',preventDefault(){}});
}
// 12. A in play still attacks — the menu Enter must never fire there
{
  g().state='title'; H.keydown({key:'1',preventDefault(){}}); step(3);
  // startRun -> buildLevel REPLACES the G object (G=ng): re-read via g(), never cache across it
  const p=g().player; p.invuln=9999; g().spawnT=9e9; g().enemies=[];
  press(0,true); globalThis.__pad();
  ok('A held in play = attack input, state stays play', g().state==='play'&&K.padA===true, 'state='+g().state+' padA='+K.padA);
  press(0,false); globalThis.__pad();
}
console.log(results.join('\n'));
console.log(results.every(r=>r.startsWith('PASS'))?'ALL_PAD_TESTS_PASS':'PAD_TESTS_FAILED');
