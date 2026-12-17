// Pause menu (P1-1): the pause key opens a real menu — Resume / Restart run / Quit to title —
// instead of a binary toggle with a text-only overlay. Covers keyboard, touch and gamepad paths,
// the online-run shrink (no restart; quit closes the room), soul banking on abandon, and the
// legacy visibility-pause overlay contract.
const H={};
const canvas={width:960,height:624,style:{},getContext:()=>ctxP,addEventListener:(t,f)=>{H[t]=f;},getBoundingClientRect:()=>({left:0,top:0,width:960,height:624})};
const ctxP=new Proxy({canvas},{get(t,p){if(p==='canvas')return canvas;if(p==='measureText')return()=>({width:10});if(!(p in t))t[p]=(...a)=>({addColorStop(){},width:10});return t[p];},set(t,p,v){t[p]=v;return true;}});
global.document={getElementById:()=>canvas,addEventListener:(t,f)=>{H[t]=f;}};
global.window=global;global.addEventListener=(t,f)=>{H[t]=f;};
let rafCb=null;global.requestAnimationFrame=cb=>{rafCb=cb;return 1;};
const setNav=v=>Object.defineProperty(global,'navigator',{value:v,writable:true,configurable:true});
setNav({}); // no pad at boot
require('./teltnaug.js');
let t=0;const step=n=>{for(let i=0;i<n;i++){t+=16;const cb=rafCb;cb&&cb(t);}};
const down=k=>H.keydown({key:k,preventDefault(){}}),up=k=>H.keyup({key:k,preventDefault(){}});
const tap=(x,y)=>{if(H.touchstart)H.touchstart({preventDefault(){},changedTouches:[{identifier:1,clientX:x,clientY:y}]});};
const results=[];
const ok=(name,cond,detail)=>{results.push((cond?'PASS':'FAIL')+' '+name+(detail?' — '+detail:''));};
const g=()=>globalThis.__dbg(), N=()=>globalThis.__net(), K=globalThis.__keys;
const pm=()=>globalThis.__pauseMenu();
step(3);

// 1. pause key opens the menu; the world freezes; the pause key closes it again
{
  g().state='title'; down('1'); up('1'); step(3);
  ok('run started', g().state==='play', 'state='+g().state);
  const x0=g().player.x;
  down('p'); up('p'); step(2);
  ok('pause key opens the menu', g().paused===true&&pm().open&&pm().sel===0, 'paused='+g().paused+' sel='+pm().sel);
  ok('menu rows: resume/restart/quit', JSON.stringify(pm().rows)===JSON.stringify(['RESUME','RESTART RUN','QUIT TO TITLE']), JSON.stringify(pm().rows));
  step(10);
  ok('world frozen while paused', g().player.x===x0, 'x '+x0+'->'+g().player.x);
  down('p'); up('p'); step(2);
  ok('pause key closes the menu and resumes', g().paused===false&&g().pauseMenu===-1, 'paused='+g().paused);
}
// 2. arrows move the selection (wrapping); ESC resumes
{
  down('p'); up('p');
  down('ArrowDown'); up('ArrowDown');
  ok('ArrowDown moves selection', pm().sel===1, 'sel='+pm().sel);
  down('ArrowUp'); up('ArrowUp');
  ok('ArrowUp moves back', pm().sel===0, 'sel='+pm().sel);
  down('ArrowUp'); up('ArrowUp');
  ok('ArrowUp wraps to the last row', pm().sel===2, 'sel='+pm().sel);
  down('Escape'); up('Escape'); step(1);
  ok('ESC resumes', g().paused===false, 'paused='+g().paused);
  // ENTER on RESUME resumes
  down('p'); up('p'); down('Enter'); up('Enter'); step(1);
  ok('ENTER on RESUME resumes', g().paused===false, 'paused='+g().paused);
}
// 3. RESTART RUN: fresh level 1, same class, souls banked like a death
{
  const before=globalThis.__souls();
  g().player.gold=1200; // 1200/500 = 2 souls (bounty unlock not owned in a fresh store)
  const cls0=g().player.cls;
  down('p'); up('p');
  down('ArrowDown'); up('ArrowDown'); // RESTART RUN
  down('Enter'); up('Enter'); step(3);
  ok('restart starts a fresh run', g().state==='play'&&g().level===1&&g().player.cls===cls0, 'state='+g().state+' lv='+g().level+' cls='+g().player.cls);
  ok('restart banks souls', globalThis.__souls()===before+2, 'souls '+before+'->'+globalThis.__souls());
  ok('restart clears the pause state', g().paused===false&&pm().open===false, 'paused='+g().paused);
}
// 4. QUIT TO TITLE via keyboard
{
  const before=globalThis.__souls();
  g().player.gold=700; // 1 soul banked on quit
  down('p'); up('p');
  down('ArrowDown'); up('ArrowDown'); down('ArrowDown'); up('ArrowDown'); // QUIT TO TITLE
  down('Enter'); up('Enter'); step(2);
  ok('quit returns to the title', g().state==='title', 'state='+g().state);
  ok('quit banks souls too', globalThis.__souls()===before+1, 'souls '+before+'->'+globalThis.__souls());
}
// 5. online run: rows shrink to Resume/Quit; quit closes the room AND clears peer state
{
  N().role='host'; N().peerV=1; N().sock={readyState:1,send(){},close(){}};
  g().state='title'; down('1'); up('1'); step(3);
  ok('online run starts', g().state==='play', 'state='+g().state);
  N().greeted=true; // the friend's 'hi' relay lands after the run begins — peer state the quit path must clear
  down('p'); up('p');
  ok('online rows shrink (no restart)', pm().open&&pm().rows.length===2&&pm().rows[1]==='QUIT TO TITLE', JSON.stringify(pm().rows));
  down('ArrowDown'); up('ArrowDown');
  down('Enter'); up('Enter'); step(2);
  ok('online quit closes the room + title', N().role===null&&g().state==='title', 'role='+N().role+' state='+g().state);
  // SF-1: the quit path itself must clear peer state — the manual zeroing that used to sit here
  // masked a real regression (stale peerV shrank every later solo run's pause menu).
  ok('quit clears peer state', N().peerV===0&&N().greeted===false&&N().sock===null, 'peerV='+N().peerV+' greeted='+N().greeted+' sock='+N().sock);
  // 5b. SF-1 regression: after an online quit, a fresh SOLO run gets the full 3-row menu back
  g().state='title'; down('1'); up('1'); step(3);
  down('p'); up('p'); step(2);
  ok('solo pause menu intact after online quit', pm().open&&JSON.stringify(pm().rows)===JSON.stringify(['RESUME','RESTART RUN','QUIT TO TITLE']), JSON.stringify(pm().rows));
  down('p'); up('p'); step(2); // close + resume — leave a clean state for the next case
}
// 6. touch: corner pause icon opens, rows are tappable, edge taps still resume
{
  globalThis.__setOpt('touch','on');
  g().state='title'; down('1'); up('1'); step(3);
  tap(926,80); step(2); // TPAUSE corner icon
  ok('touch pause icon opens the menu', g().paused===true&&pm().open, 'paused='+g().paused);
  const geo=globalThis.__pauseGeo;
  tap(480,geo.y0); step(2); // RESUME row
  ok('tap RESUME resumes', g().paused===false, 'paused='+g().paused);
  tap(926,80); step(2);
  tap(480,geo.y0+2*geo.pitch); step(2); // QUIT TO TITLE row
  ok('tap QUIT TO TITLE quits', g().state==='title', 'state='+g().state);
  // reopen, tap an edge -> resume (old any-tap-resumes contract)
  down('1'); up('1'); step(3);
  tap(926,80); step(2);
  tap(100,500); step(2);
  ok('tap outside the rows resumes', g().paused===false, 'paused='+g().paused);
  globalThis.__setOpt('touch','auto');
}
// 7. gamepad: Start opens, d-pad navigates, A activates, B resumes
{
  const pad={connected:true,axes:[0,0],buttons:Array.from({length:16},()=>({pressed:false,value:0}))};
  const press=(i,on)=>{pad.buttons[i].pressed=on;pad.buttons[i].value=on?1:0;};
  const tapPad=i=>{press(i,true);globalThis.__pad();press(i,false);globalThis.__pad();};
  setNav({getGamepads:()=>[pad]});
  g().state='title'; down('1'); up('1'); step(3);
  tapPad(9); // Start
  ok('pad Start opens the menu', g().paused===true&&pm().open, 'paused='+g().paused);
  tapPad(13); // d-pad down
  ok('pad d-pad moves the selection', pm().sel===1, 'sel='+pm().sel);
  tapPad(0); // A on RESTART RUN
  step(3);
  ok('pad A activates the row (restart)', g().state==='play'&&g().level===1&&g().paused===false, 'state='+g().state+' lv='+g().level);
  tapPad(9); // Start reopens
  tapPad(1); // B resumes
  ok('pad B resumes', g().paused===false, 'paused='+g().paused);
  setNav({}); // unplug
}
// 8. the guest never opens the menu (its pause would only freeze its own mirror)
{
  g().state='title'; down('1'); up('1'); step(3);
  N().role='guest';
  down('p'); up('p'); step(1);
  ok('guest cannot open the pause menu', g().paused===false, 'paused='+g().paused);
  N().role=null;
}
// 9. legacy pause (visibility auto-pause) keeps the text-only overlay contract and draws safely
{
  g().state='title'; down('1'); up('1'); step(3);
  g().paused=true; g().pauseMenu=-1; step(3); // draw path: plain overlay, no menu
  ok('legacy pause draws without a menu', g().paused===true&&pm().open===false, 'paused='+g().paused);
  g().paused=false; g().pauseMenu=-1; step(1);
}
console.log(results.join('\n'));
console.log(results.every(r=>r.startsWith('PASS'))?'ALL_PAUSE_TESTS_PASS':'PAUSE_TESTS_FAILED');
if(!results.every(r=>r.startsWith('PASS')))process.exitCode=1;