// State-machine transition probe: the graph between game states, not the mechanics inside any
// one state (pause menu depth lives in pauseprobe, hiscore flow in hiscoreprobe). Asserts every
// documented edge — menu round-trips, run start, death -> over/entry, win -> bank/endless,
// restart-fresh-run — plus invalid-input stability (wrong keys in a state must not corrupt it)
// and that no state ever leaves the known state set.
process.env.TELTNAUG_NO_TUTORIAL='1'; // hermetic standalone run (run_all.sh exports it too)
const H={};
const store={};
Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:k=>k in store?store[k]:null,setItem:(k,v)=>{store[k]=String(v);},removeItem:k=>{delete store[k];}}});
const canvas={width:960,height:624,style:{},getContext:()=>ctxP,addEventListener:(t,f)=>{H[t]=f;}};
const ctxP=new Proxy({canvas},{get(t,p){if(p==='canvas')return canvas;if(p==='measureText')return()=>({width:10});if(!(p in t))t[p]=(...a)=>({addColorStop(){},width:10});return t[p];},set(t,p,v){t[p]=v;return true;}});
global.document={getElementById:()=>canvas,addEventListener:(t,f)=>{H[t]=f;}};
global.window=global;global.addEventListener=(t,f)=>{H[t]=f;};
let rafCb=null;global.requestAnimationFrame=cb=>{rafCb=cb;return 1;};
require('./teltnaug.js');
let t=0;const step=n=>{for(let i=0;i<n;i++){t+=16;const cb=rafCb;cb&&cb(t);}};
const down=k=>H.keydown({key:k,preventDefault(){}}),up=k=>H.keyup({key:k,preventDefault(){}});
const tap=k=>{down(k);up(k);};
const g=()=>globalThis.__dbg();
const results=[];
const ok=(name,cond,detail)=>{results.push((cond?'PASS':'FAIL')+' '+name+(detail?' — '+detail:''));};

// every state the renderer/key router knows (teltnaug.html draw() + onKeyDown dispatch)
const KNOWN=new Set(['title','netmenu','netjoin','netpick','netready','netwait','ach','merchant','scores','opts','play','trans','cards','shop','over','win','entry','crash']);
const stateIn=(name)=>{const s=g().state;ok(name+' state known',KNOWN.has(s),'state='+s);};
const goTitle=()=>{ // land on a clean title through the real exit key where possible
  const s=g().state;
  if(s==='title')return;
  if(s==='over'||s==='scores'){tap('Enter');step(2);return;}
  g().state='title';step(1); // direct park: house style, same as hiscoreprobe
};

step(3);
// ---- 1. boot contract
{
  ok('boots to the title',g().state==='title','state='+g().state);
  stateIn('boot');
}
// ---- 2. menu round-trips: every title hotkey has a documented way back
{
  goTitle();tap('h');step(2);
  ok('title h -> scores',g().state==='scores','state='+g().state);
  tap('Enter');step(2);
  ok('scores Enter -> title',g().state==='title','state='+g().state);

  goTitle();tap('Enter');step(2); // Enter doubles as the scores hotkey
  ok('title Enter -> scores',g().state==='scores','state='+g().state);
  tap('Escape');step(2);
  ok('scores Escape -> title',g().state==='title','state='+g().state);

  goTitle();tap('o');step(2);
  ok('title o -> opts',g().state==='opts','state='+g().state);
  tap('ArrowDown');step(1);
  ok('opts ArrowDown moves selection',g().optSel===1,'sel='+g().optSel);
  tap('Escape');step(2);
  ok('opts Escape -> title',g().state==='title','state='+g().state);

  goTitle();tap('m');step(2);
  ok('title m -> merchant',g().state==='merchant','state='+g().state);
  tap('Escape');step(2);
  ok('merchant Escape -> title',g().state==='title','state='+g().state);
  goTitle();tap('m');step(2);tap('m');step(2);
  ok('merchant m -> title',g().state==='title','state='+g().state);

  goTitle();tap('a');step(2);
  ok('title a -> ach',g().state==='ach','state='+g().state);
  tap('Enter');step(2);
  ok('ach Enter -> title',g().state==='title','state='+g().state);
  goTitle();tap('a');step(2);tap('a');step(2);
  ok('ach a -> title',g().state==='title','state='+g().state);

  goTitle();tap('g');step(2);
  ok('title g -> netmenu',g().state==='netmenu','state='+g().state);
  tap('Escape');step(2);
  ok('netmenu Escape -> title',g().state==='title','state='+g().state);
}
// ---- 3. run start + pause-menu quit edge
{
  goTitle();tap('1');step(3);
  ok('title 1 starts warrior run',g().state==='play'&&g().level===1&&g().player&&g().player.cls===0,
     'state='+g().state+' lv='+g().level);
  stateIn('play');
  tap('p');step(2);
  ok('play p opens pause menu',g().paused===true&&globalThis.__pauseMenu().open,'paused='+g().paused);
  tap('ArrowDown');tap('ArrowDown');tap('Enter');step(3); // QUIT TO TITLE
  ok('pause QUIT -> title',g().state==='title','state='+g().state);
}
// ---- 4. death -> GAME OVER (non-qualifying) -> restart is a fresh run
{
  const killRun=(gold)=>{ // hiscoreprobe's dieWith pattern: fresh run, set gold, force deaths
    goTitle();tap('1');step(3);
    const G=g();G.player.gold=gold;G.items=[];G.spawnT=9e9;
    for(let i=0;i<12&&g().state==='play';i++){
      const gg=g();
      gg.enemies.push({type:'skeleton',x:gg.player.x,y:gg.player.y,r:11,spd:0,dmg:999,hp:9999,shoot:false,sc:99,wx:0,wt:9,kbx:0,kby:0,hit:0,ang:0,status:{}});
      gg.player.invuln=0;step(2);
    }
    return g();
  };
  let G=killRun(0); // 0 gold never qualifies -> plain GAME OVER
  ok('death with 0 gold -> over',G.state==='over','state='+G.state);
  stateIn('over');
  tap('Enter');step(2);
  ok('over Enter -> title',g().state==='title','state='+g().state);
  tap('1');step(3);
  G=g();
  // hp is not byte-exact maxhp: the 0.7/s drain has already ticked a few frames — near-full is the contract
  ok('restart is a fresh run',g().state==='play'&&G.level===1&&G.player.gold===0&&G.player.lives===3&&G.player.hp>G.player.maxhp-1,
     'state='+g().state+' lv='+G.level+' gold='+G.player.gold+' lives='+G.player.lives+' hp='+G.player.hp.toFixed(2));
  G=killRun(3000); // qualifying death -> initials entry
  ok('qualifying death -> entry',G.state==='entry','state='+G.state);
  ok('entry pending score captured',G.pending&&G.pending.score===3000,JSON.stringify(G.pending));
  ok('entry starts at CCC pos2',JSON.stringify(G.entry.chars)==='[2,2,2]'&&G.entry.pos===2,JSON.stringify(G.entry));
  tap('Enter');step(2);
  ok('entry Enter -> scores',g().state==='scores','state='+g().state);
  const hs=globalThis.__hs();
  ok('CCC 3000 tops the board',hs[0]&&hs[0].n==='CCC'&&hs[0].s===3000,JSON.stringify(hs[0]));
  ok('board persisted',/CCC/.test(store.teltnaug_hiscores_v1||''),'key missing');
  tap('Enter');step(2);
  ok('scores Enter -> title (G replaced)',g().state==='title','state='+g().state);
}
// ---- 5. win screen edges: bank (entry), direct scores, endless descent
{
  goTitle();tap('1');step(3);
  let G=g();G.state='win';G.player.gold=5000;G.level=25;step(1);
  tap('Enter');step(2);
  ok('win + qualifying gold -> entry',g().state==='entry','state='+g().state);
  ok('win pending flagged',g().pending&&g().pending.win===true,JSON.stringify(g().pending));
  tap('Enter');step(2);
  ok('entry -> scores after win bank',g().state==='scores','state='+g().state);

  tap('Enter');step(2); // back to title
  tap('1');step(3);
  G=g();G.state='win';G.player.gold=0;step(1);
  tap('Enter');step(2);
  ok('win + 0 gold -> scores directly',g().state==='scores','state='+g().state);

  tap('Enter');step(2);
  tap('1');step(3);
  G=g();G.state='win';G.level=3;step(1);
  tap('e');step(2);
  ok('win E -> trans (endless descent)',g().state==='trans','state='+g().state);
  step(120); // 1.6s transition builds the next level
  G=g();
  ok('endless descent lands on level 4',G.level===4&&['cards','shop','play'].includes(G.state),
     'lv='+G.level+' state='+G.state);
}
// ---- 6. invalid-input stability: wrong keys must not corrupt a state
{
  goTitle();
  for(const k of ['Tab','F1','z','q','6','9','ArrowLeft','Shift']){tap(k);step(1);}
  ok('title ignores unknown keys',g().state==='title','state='+g().state);
  const sel=g().titleSel||0;
  ok('titleSel stays in range',sel>=0&&sel<globalThis.__titleItems().length,'sel='+sel);

  goTitle();tap('1');step(3);
  const G=g();G.player.gold=0;G.items=[];G.spawnT=9e9;
  for(let i=0;i<12&&g().state==='play';i++){
    const gg=g();
    gg.enemies.push({type:'skeleton',x:gg.player.x,y:gg.player.y,r:11,spd:0,dmg:999,hp:9999,shoot:false,sc:99,wx:0,wt:9,kbx:0,kby:0,hit:0,ang:0,status:{}});
    gg.player.invuln=0;step(2);
  }
  ok('reached over for stability pass',g().state==='over','state='+g().state);
  for(const k of ['w',' ','p','Escape','1','h']){tap(k);step(1);}
  ok('over ignores every key but Enter',g().state==='over','state='+g().state);

  tap('Enter');step(2); // title
  tap('h');step(2);     // scores
  for(const k of ['w','1','p','o']){tap(k);step(1);}
  ok('scores ignores every key but Enter/Escape/h',g().state==='scores','state='+g().state);
  tap('Escape');step(2);

  // entry keypad wrap-around (hiscoreprobe covers typing; this covers the edges)
  goTitle();tap('1');step(3);
  const G2=g();G2.player.gold=3000;G2.items=[];G2.spawnT=9e9;
  for(let i=0;i<12&&g().state==='play';i++){
    const gg=g();
    gg.enemies.push({type:'skeleton',x:gg.player.x,y:gg.player.y,r:11,spd:0,dmg:999,hp:9999,shoot:false,sc:99,wx:0,wt:9,kbx:0,kby:0,hit:0,ang:0,status:{}});
    gg.player.invuln=0;step(2);
  }
  ok('reached entry for keypad edges',g().state==='entry','state='+g().state);
  tap('ArrowLeft');step(1);tap('ArrowLeft');step(1); // pos 2 -> 1 -> 0
  ok('walked entry cursor to pos 0',g().entry.pos===0,'pos='+g().entry.pos);
  tap('Backspace');step(1);
  ok('Backspace at pos 0 stays 0',g().entry.pos===0,'pos='+g().entry.pos);
  tap('ArrowLeft');step(1);
  ok('ArrowLeft wraps 0 -> 2',g().entry.pos===2,'pos='+g().entry.pos);
  tap('ArrowRight');step(1);
  ok('ArrowRight wraps 2 -> 0',g().entry.pos===0,'pos='+g().entry.pos);
  tap('Escape');step(1); // entry has no Escape exit by design; verify it stays put, then park
  ok('entry ignores Escape (no dead-end escape hatch)',g().state==='entry','state='+g().state);
  g().state='title';step(1);
}
// ---- 7. opts key-capture edge: Escape cancels the capture, state survives
{
  goTitle();tap('o');step(2);
  tap('Enter');step(1); // ATTACK KEY row -> capture mode
  ok('Enter on a key row arms capture',g().optCap===true,'optCap='+g().optCap);
  tap('Escape');step(1);
  ok('Escape cancels capture without leaving opts',g().optCap===false&&g().state==='opts','cap='+g().optCap+' state='+g().state);
  tap('Escape');step(2);
  ok('opts Escape -> title',g().state==='title','state='+g().state);
}
console.log(results.join('\n'));
const fails=results.filter(r=>r.startsWith('FAIL')).length;
console.log(fails? 'STATE_CHECK_FAILED ('+fails+')' : 'STATEPROBE_OK');
process.exit(fails?1:0);