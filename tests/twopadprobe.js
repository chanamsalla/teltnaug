// twopadprobe.js — P1-4: the second gamepad drives P2 in local couch co-op.
// pad[0] keeps its byte-identical P1 behavior with pad[1] plugged in; pad[1] is inert
// unless co-op is armed locally (never online: guest streams pad[0], host P2 is remote);
// the P2 class-select screen is navigable on pad[1] (d-pad cursor, A confirm, B cancel).
const H={};
const canvas={width:960,height:624,style:{},getContext:()=>ctxP,addEventListener:(t,f)=>{H[t]=f;}};
const ctxP=new Proxy({canvas},{get(t,p){if(p==='canvas')return canvas;if(p==='measureText')return()=>({width:10});if(!(p in t))t[p]=(...a)=>({addColorStop(){},width:10});return t[p];},set(t,p,v){t[p]=v;return true;}});
global.document={getElementById:()=>canvas,addEventListener:(t,f)=>{H[t]=f;}};
global.window=global;global.addEventListener=(t,f)=>{H[t]=f;};
let rafCb=null;global.requestAnimationFrame=cb=>{rafCb=cb;return 1;};
let store={};
global.localStorage={getItem:k=>store[k]??null,setItem:(k,v)=>{store[k]=String(v);},removeItem:k=>{delete store[k];}};
// stubbed pads: buttons indexed 0=A 1=B 2=X 7=RT 9=Start 12-15=dpad U D L R
const mkPad=()=>({connected:true,axes:[0,0],buttons:Array.from({length:16},()=>({pressed:false,value:0}))});
const pad0=mkPad(),pad1=mkPad();
Object.defineProperty(global,'navigator',{value:{getGamepads:()=>[pad0,pad1]},writable:true,configurable:true});
require('./teltnaug.js');
let t=0;const step=n=>{for(let i=0;i<n;i++){t+=16;const cb=rafCb;cb&&cb(t);}};
const press=(pad,i,on)=>{pad.buttons[i].pressed=on;pad.buttons[i].value=on?1:0;};
const results=[];
const ok=(name,cond,detail)=>{results.push((cond?'PASS':'FAIL')+' '+name+(detail?' — '+detail:''));};
const K=globalThis.__keys, g=()=>globalThis.__dbg();
const down=k=>H.keydown({key:k,preventDefault(){}}), up=k=>H.keyup({key:k,preventDefault(){}});
const tapPad=(pad,i)=>{press(pad,i,true);globalThis.__pad();press(pad,i,false);globalThis.__pad();};
step(3); // no crash at load with two pads present
// 1. unarmed: pad[1] is inert, pad[0] drives P1 exactly as before
{
  g().state='title'; step(2);
  pad1.axes=[0.9,0]; press(pad1,0,true); globalThis.__pad();
  ok('pad[1] inert while co-op unarmed', !K.pad2R&&!K.pad2L&&!K.pad2U&&!K.pad2D&&!K.pad2A, JSON.stringify([K.pad2L,K.pad2R,K.pad2U,K.pad2D,K.pad2A]));
  press(pad1,0,false); pad1.axes=[0,0]; globalThis.__pad();
  down('1'); up('1'); step(3); // P1 warrior
  const p=g().player; p.invuln=9999; g().spawnT=9e9; g().enemies=[];
  const x0=p.x;
  pad0.axes=[0.9,0]; step(15);
  ok('pad[0] still moves P1 with pad[1] plugged in', p.x>x0+8, 'dx='+(p.x-x0).toFixed(1));
  pad0.axes=[0,0]; step(2);
}
// 2. arm co-op, start the run, P2 joins with pad[1] Start (pad twin of ENTER)
{
  g().state='title';  down('c'); up('c');
  ok('C arms co-op at title', g().pendingP2===true, 'pendingP2='+g().pendingP2);
  step(1); // draw path: the armed-co-op title hint must render without frame errors
  ok('armed-co-op title hint draws clean', !window.__gErr, 'err='+window.__gErrMsg);
  down('1'); up('1'); step(3);
  ok('run starts with P2 pending', g().state==='play'&&g().pendingP2===true&&g().player2==null, 'state='+g().state);
  tapPad(pad1,9);
  ok('pad[1] START opens the P2 class pick', g().p2pick===true&&g().p2sel===0, 'p2pick='+g().p2pick+' sel='+g().p2sel);
}
// 3. class select on pad[1]: d-pad moves the cursor (wraps), A confirms, pick lands
{
  step(2); // draw path: the P2 pick overlay with its pad cursor must render without frame errors
  ok('p2pick overlay draws clean (no frame error)', !window.__gErr, 'err='+window.__gErrMsg);
  tapPad(pad1,13);
  ok('d-pad down moves the P2 cursor', g().p2sel===1, 'sel='+g().p2sel);
  tapPad(pad1,12); tapPad(pad1,12);
  ok('d-pad up wraps the cursor backwards', g().p2sel===4, 'sel='+g().p2sel);
  tapPad(pad1,14);
  ok('d-pad left moves the cursor too', g().p2sel===3, 'sel='+g().p2sel);
  tapPad(pad1,15);
  tapPad(pad1,0);
  const p2=g().player2;
  ok('A confirms the selected class', !!p2&&p2.cls===4&&g().p2pick===false&&g().players.length===2, p2?('cls='+p2.cls):'none');
  const paused0=g().paused;
  tapPad(pad1,9); // joined now: Start must not pause (P1 owns pause) nor re-open the pick
  ok('pad[1] START after joining is inert (no pause, no re-pick)', g().paused===paused0&&g().p2pick===false, 'paused='+g().paused);
}
// 4. B cancels the pick (pad twin of ESC); arming survives so P2 can re-join
{
  const gg=g(); gg.player2=null; gg.players=[gg.player]; gg.pendingP2=true; gg.p2pick=true; gg.p2sel=0;
  tapPad(pad1,1);
  ok('B cancels the P2 class pick', gg.p2pick===false&&gg.player2==null, 'p2pick='+gg.p2pick);
  ok('cancel keeps co-op armed for a retry', gg.pendingP2===true, 'pendingP2='+gg.pendingP2);
}
// 5. pad[1] drives P2: stick move, both pads at once, deadzone, A attack, same-frame edges
{
  const gg=g();
  tapPad(pad1,9); // Start re-opens the pick
  tapPad(pad1,13); tapPad(pad1,13); // down down -> ELF
  tapPad(pad1,0); // A confirms: P2 = elf, spawned beside P1 in the start room
  gg.player.invuln=gg.player2.invuln=9999; gg.spawnT=9e9; gg.enemies=[];
  const p2y0=gg.player2.y;
  pad1.axes=[0,0.9]; step(15); // stick down
  ok('pad[1] stick moves P2', gg.player2.y>p2y0+8, 'dy='+(gg.player2.y-p2y0).toFixed(1));
  pad1.axes=[0,0]; step(2);
  const p1x1=gg.player.x, p2x1=gg.player2.x;
  pad0.axes=[-0.9,0]; pad1.axes=[0.9,0]; step(15); // P1 left, P2 right, same frame
  ok('both pads drive at once (P1 left, P2 right)', gg.player.x<p1x1-8&&gg.player2.x>p2x1+8, 'p1dx='+(gg.player.x-p1x1).toFixed(1)+' p2dx='+(gg.player2.x-p2x1).toFixed(1));
  pad0.axes=[0,0]; pad1.axes=[0,0]; step(2);
  pad1.axes=[0.2,-0.25]; globalThis.__pad();
  ok('pad[1] deadzone 0.3 respected', !K.pad2R&&!K.pad2L&&!K.pad2U&&!K.pad2D, JSON.stringify([K.pad2L,K.pad2R,K.pad2U,K.pad2D]));
  pad1.axes=[0,0];
  gg.player2.atkT=0; press(pad1,0,true); step(2); press(pad1,0,false); globalThis.__pad();
  ok('pad[1] A attacks as P2', gg.player2.atkT>0, 'atkT='+gg.player2.atkT);
  gg.player.atkT=0; gg.player2.atkT=0; // per-pad edge memory: both A edges land on the same frame
  press(pad0,0,true); press(pad1,0,true); step(1);
  ok('A on both pads the same frame attacks for both heroes', gg.player.atkT>0&&gg.player2.atkT>0, 'p1='+gg.player.atkT+' p2='+gg.player2.atkT);
  press(pad0,0,false); press(pad1,0,false); globalThis.__pad();
}
// 6. pad[1] X/B dash for an elf P2 only (pad twin of the O key)
{
  const gg=g(); gg.player2.dashCd=0; gg.player2.dashT=0; // P2 is the elf from §5
  tapPad(pad1,2);
  ok('pad[1] X dashes the elf P2', gg.player2.dashCd>0, 'dashCd='+gg.player2.dashCd);
  gg.player2.cls=0; gg.player2.dashCd=0;
  tapPad(pad1,2);
  ok('pad[1] X on non-elf P2: no dash', !(gg.player2.dashCd>0), 'dashCd='+gg.player2.dashCd);
  gg.player2.cls=2;
}
// 7. keyboard digits still pick during p2pick (pad connected changes nothing)
{
  const gg=g(); gg.player2=null; gg.players=[gg.player]; gg.pendingP2=true; gg.p2pick=true; gg.p2sel=0;
  down('4'); up('4');
  ok('keyboard digits still pick during p2pick', !!gg.player2&&gg.player2.cls===3&&!gg.p2pick, 'cls='+(gg.player2&&gg.player2.cls));
}
// 8. online guest: pad path stays pad[0]-only — pad[1] inert, pad[0] rides the wire
{
  const N=()=>globalThis.__net();
  N().role='guest'; N().peerV=1;
  const SENT=[]; N().sock={readyState:1,send(d){SENT.push(JSON.parse(d));},close(){}};
  pad0.axes=[0.9,0]; pad1.axes=[0.9,0]; press(pad1,0,true); globalThis.__pad();
  ok('guest: pad[1] stays inert (pad path is pad[0]-only)', !K.pad2R&&!K.pad2A, JSON.stringify([K.pad2R,K.pad2A]));
  ok('guest: pad[0] still streams to the wire', SENT.some(m=>m.t==='in'&&m.mx===1), JSON.stringify(SENT));
  press(pad1,0,false); pad0.axes=[0,0]; pad1.axes=[0,0]; globalThis.__pad();
  N().role=null; N().peerV=0; N().sock=null;
}
// 9. host with a connected peer: P2 is the remote guest — pad[1] must not double-drive it
{
  const N=()=>globalThis.__net();
  N().role='host'; N().peerV=1;
  const gg=g(); gg.pendingP2=true; // armed-looking local state
  pad1.axes=[0.9,0]; globalThis.__pad();
  ok('host with a peer: pad[1] inert (P2 is the remote guest)', !K.pad2R&&!K.pad2L&&!K.pad2A, JSON.stringify([K.pad2L,K.pad2R,K.pad2A]));
  pad1.axes=[0,0]; N().role=null; N().peerV=0; globalThis.__pad();
}
// 10. unplugging pad[1] mid-run leaves no stuck input
{
  const gg=g(); gg.pendingP2=true;
  pad1.axes=[0.9,-0.8]; press(pad1,0,true); globalThis.__pad();
  ok('armed pad[1] drives keys while connected', K.pad2R===true&&K.pad2U===true&&K.pad2A===true, JSON.stringify([K.pad2R,K.pad2U,K.pad2A]));
  pad1.connected=false; globalThis.__pad();
  ok('unplugged pad[1] leaves no stuck keys', !K.pad2R&&!K.pad2L&&!K.pad2U&&!K.pad2D&&!K.pad2A, JSON.stringify([K.pad2R,K.pad2L,K.pad2U,K.pad2D,K.pad2A]));
  pad1.connected=true; pad1.axes=[0,0]; press(pad1,0,false); globalThis.__pad();
}
// 11. pad[1] stays live once P2 has joined (arming consumed); clears only when no P2 at all
{
  const gg=g();
  pad1.axes=[0.9,0]; press(pad1,0,true); globalThis.__pad();
  ok('pad[1] live while co-op armed', K.pad2R===true&&K.pad2A===true, JSON.stringify([K.pad2R,K.pad2A]));
  gg.pendingP2=false; globalThis.__pad(); // pickP2's end state: P2 joined, arming consumed
  ok('pad[1] stays live after arming is consumed (P2 in the run)', K.pad2R===true&&K.pad2A===true, JSON.stringify([K.pad2R,K.pad2A]));
  gg.player2=null; globalThis.__pad(); // no P2 anywhere: title-bound state
  ok('pad[1] clears when no P2 and co-op unarmed', !K.pad2R&&!K.pad2A, JSON.stringify([K.pad2R,K.pad2A]));
  press(pad1,0,false); pad1.axes=[0,0]; globalThis.__pad();
}
// 12. P1 pad menus unchanged with both pads plugged (A activates, B backs out)
{
  const G=g(); G.state='title';
  G.titleSel=globalThis.__titleItems().findIndex(it=>it.kind==='opts');
  tapPad(pad0,0);
  ok('pad[0] A still activates the focused title item', G.state==='opts', 'state='+G.state);
  tapPad(pad0,1);
  ok('pad[0] B still backs out of opts', G.state==='title', 'state='+G.state);
}
console.log(results.join('\n'));
const allPass=results.every(r=>r.startsWith('PASS'));
console.log(allPass?'ALL_TWOPAD_TESTS_PASS':'TWOPAD_TESTS_FAILED');
process.exit(allPass?0:1);