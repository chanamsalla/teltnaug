// Phase 8 §1 title-screen probe. Pins the redesign contract:
//  - fallback safety (no offscreen canvas => plain text logo, never blank/crash)
//  - focus cursor navigation (arrows, wrap both ways) + SPACE activation semantics
//  - EVERY pre-phase-8 hotkey still works unchanged (1-5/h/Enter/m/o/c/d/r/a/g)
//  - discoverability: keycaps, section headers and control hints are rendered
//  - visible focus state: caret + highlight + detail line per focused item
//  - animation purity: identical Date.now => identical draw calls; different now =>
//    same text layout, moving backdrop; title frames never mutate sim state
//  - reduced effects: motes off, glows/logo/vignette still cached-rendered
//  - gamepad d-pad drives the cursor; A still confirms (= scores), unchanged
//  - rollback point: drawTitleLegacy kept in source, dispatch still calls drawTitle
const store={};
global.localStorage={getItem:k=>store[k]??null,setItem:(k,v)=>{store[k]=String(v);},removeItem:k=>{delete store[k];}};
const H={},ops=[];
let createElementThrows=false;
function recCtx(canvas){
  const t={canvas};
  return new Proxy(t,{
    get(o,p){
      if(p==='canvas')return canvas;
      if(p==='measureText')return()=>({width:10});
      if(!(p in o))o[p]=(...a)=>{ops.push([p,a]);return {addColorStop(){},width:10};};
      return o[p];
    },
    set(o,p,v){
      if(p==='globalCompositeOperation'||p==='fillStyle'||p==='globalAlpha')ops.push(['set:'+p,[v]]);
      o[p]=v;return true;
    }
  });
}
const mainCvs={width:960,height:624,style:{},getContext:()=>mainCtx,addEventListener:(t,f)=>{H[t]=f;}};
const mainCtx=recCtx(mainCvs);
global.document={
  getElementById:()=>mainCvs,
  addEventListener:(t,f)=>{H[t]=f;},
  createElement:(tag)=>{
    if(createElementThrows)throw new Error('no offscreen canvas support');
    const c={width:0,height:0,style:{},getContext:()=>recCtx(c)};
    return c;
  }
};
global.window=global;global.addEventListener=(t,f)=>{H[t]=f;};
Object.defineProperty(global,'navigator',{value:{getGamepads:()=>[]},writable:true,configurable:true});
let rafCb=null;global.requestAnimationFrame=cb=>{rafCb=cb;return 1;};
require('./teltnaug.js');
const results=[];
const ok=(name,cond,detail)=>results.push((cond?'PASS':'FAIL')+' '+name+(detail?' — '+detail:''));
let t=0;const step=n=>{for(let i=0;i<n;i++){t+=16;const cb=rafCb;cb&&cb(t);}};
const down=k=>H.keydown({key:k,preventDefault(){}});
const G=()=>globalThis.__dbg();
const goTitle=()=>{const g=G();g.state='title';g.pendingP2=false;g.dailyMode=false;g.rushMode=false;g.titleSel=0;};
const sig=()=>ops.map(o=>o[0]+'|'+String(o[1])).join(';');
const texts=()=>ops.filter(o=>o[0]==='fillText').map(o=>String(o[1][0]));
const hasText=sub=>texts().some(s=>s.includes(sub));

// --- A. happy path: full cached art builds on first title frame ---
goTitle();step(2);
{
  const a=globalThis.__tart();
  ok('title art cache builds (logo+glow+vignette+gradient)',a.fails===0&&a.logo&&a.glow&&a.vig&&a.grad,JSON.stringify(a));
  ok('logo blits from the cached canvas (no per-frame text logo)',ops.some(o=>o[0]==='drawImage'&&o[1][1]===100&&o[1][2]===16));
  ok('cached art is not rebuilt per frame',(()=>{const f=globalThis.__tart().fails;step(3);return globalThis.__tart().fails===f;})());
}

// --- B. focus cursor navigation ---
{
  const n=globalThis.__titleNav();
  ok('cursor covers 5 classes + 8 actions (13 items)',n.items===13&&n.sel===0,'items '+n.items);
  down('ArrowDown');down('ArrowDown');down('ArrowDown');
  ok('ArrowDown advances the cursor',G().titleSel===3,String(G().titleSel));
  down('ArrowUp');
  ok('ArrowUp moves it back',G().titleSel===2,String(G().titleSel));
  G().titleSel=0;down('ArrowUp');
  ok('cursor wraps upward to the last item',G().titleSel===12,String(G().titleSel));
  down('ArrowDown');
  ok('cursor wraps downward to the first item',G().titleSel===0,String(G().titleSel));
}

// --- C. SPACE activation mirrors each hotkey exactly ---
{
  const acts=[
    ['net',()=>G().state==='netmenu'],['coop',()=>G().pendingP2===true],
    ['merch',()=>G().state==='merchant'],['opts',()=>G().state==='opts'&&G().optSel===0&&G().optCap===false],
    ['ach',()=>G().state==='ach'],['scores',()=>G().state==='scores'],
    ['daily',()=>G().dailyMode===true],['rush',()=>G().rushMode===true],
  ];
  for(let i=0;i<acts.length;i++){
    goTitle();G().titleSel=5+i;down(' ');
    ok('SPACE on '+acts[i][0]+' matches its hotkey semantics',acts[i][1]());
  }
  goTitle();G().titleSel=0;down(' ');
  ok('SPACE on WARRIOR starts the run',G().state==='play'&&G().player&&G().player.cls===0,G().state);
  goTitle();G().titleSel=4;down(' '); // PALADIN is locked in a fresh store
  ok('SPACE on a locked class is refused (no run starts)',G().state==='title',G().state);
  goTitle();
}

// --- D. every pre-phase-8 hotkey still works (regression) ---
{
  const hot=[['1','play'],['h','scores'],['Enter','scores'],['m','merchant'],['o','opts'],['a','ach'],['g','netmenu']];
  for(const [k,st] of hot){goTitle();down(k);ok('hotkey '+JSON.stringify(k)+' -> '+st,G().state===st,G().state);}
  goTitle();down('c');ok('hotkey c arms co-op',G().pendingP2===true);
  goTitle();down('d');ok('hotkey d arms daily',G().dailyMode===true);
  goTitle();down('r');ok('hotkey r arms boss rush',G().rushMode===true);
}

// --- E. discoverability: keycaps, headers, control hints all rendered ---
{
  goTitle();ops.length=0;step(1);
  const caps=['1','2','3','4','5','G','C','M','O','A','H','D','R'].every(c=>hasText(c));
  ok('all 13 keycap labels rendered',caps);
  ok('section headers rendered',hasText('SOLO DESCENT')&&hasText('PARTY & SETTINGS'));
  ok('control hints rendered',hasText('UP/DOWN move focus')&&hasText('SPACE activate')&&hasText('1-5 instant start'));
  ok('hotkey legend rendered',hasText('H scores')&&hasText('M merchant')&&hasText('O options')&&hasText('G online'));
  ok('class stats + locked state rendered',hasText('hp 140  spd 150')&&hasText('[LOCKED]'));
  ok('primary ONLINE CO-OP row rendered',hasText('ONLINE CO-OP'));
}

// --- F. visible focus state per column ---
{
  goTitle();G().titleSel=2;ops.length=0;step(1); // ELF
  ok('focused class shows caret + highlight',ops.some(o=>o[0]==='fillText'&&String(o[1][0])==='\u25b6')&&ops.some(o=>o[0]==='set:fillStyle'&&String(o[1][0])==='rgba(255,220,130,.10)'));
  ok('detail line shows the focused class perk',hasText('SHIFT to dash'));
  goTitle();G().titleSel=5;ops.length=0;step(1); // ONLINE CO-OP
  ok('focused action shows caret + highlight',ops.some(o=>o[0]==='fillText'&&String(o[1][0])==='\u25b6')&&ops.some(o=>o[0]==='set:fillStyle'&&String(o[1][0])==='rgba(140,190,255,.10)'));
  ok('detail line shows the focused action description',hasText('host or join a 4-letter room'));
  goTitle();G().titleSel=12;ops.length=0;step(1); // BOSS RUSH (last)
  ok('detail line follows the cursor to the last item',hasText('endless mini-boss waves'));
  goTitle();
}

// --- G. animation purity + sim invariance ---
{
  const realNow=Date.now;let fakeNow=1700000000000;Date.now=()=>fakeNow;
  goTitle();ops.length=0;step(1);const s1=sig();
  ops.length=0;step(1);const s2=sig();
  ok('same clock => byte-identical draw calls (pure f(now))',s1===s2,s1===s2?'':'len '+s1.length+' vs '+s2.length);
  fakeNow+=500;ops.length=0;step(1);const s3=sig();
  ok('different clock => backdrop animates',s1!==s3);
  const t1=s1.split(';').filter(x=>x.startsWith('fillText')).join(';');
  const t3=s3.split(';').filter(x=>x.startsWith('fillText')).join(';');
  ok('text layout is static while the backdrop moves',t1===t3,t1===t3?'':'text differs');
  const g0=G();const snap=JSON.stringify({s:g0.state,sel:g0.titleSel,d:g0.dailyMode,r:g0.rushMode,p:g0.pendingP2,paused:!!g0.paused});
  fakeNow+=5000;step(3);
  const g1=G();const snap2=JSON.stringify({s:g1.state,sel:g1.titleSel,d:g1.dailyMode,r:g1.rushMode,p:g1.pendingP2,paused:!!g1.paused});
  ok('title frames never mutate sim/menu state',snap===snap2,snap+' -> '+snap2);
  Date.now=realNow;goTitle();
}

// --- H. reduced effects: motes off, cached art still renders ---
{
  globalThis.__setOpt('reducedfx',true);goTitle();ops.length=0;step(1);
  const motes=ops.filter(o=>o[0]==='set:fillStyle'&&/^rgba\(255,205,150,/.test(String(o[1][0]))).length;
  ok('reduced effects skip the drifting motes',motes===0,'motes '+motes);
  ok('reduced effects still render glows + logo + vignette',ops.filter(o=>o[0]==='drawImage').length>=3,String(ops.filter(o=>o[0]==='drawImage').length));
  globalThis.__setOpt('reducedfx',false);goTitle();ops.length=0;step(1);
  const motes2=ops.filter(o=>o[0]==='set:fillStyle'&&/^rgba\(255,205,150,/.test(String(o[1][0]))).length;
  ok('motes return when reduced effects are off',motes2===16,'motes '+motes2);
}

// --- I. fallback safety: broken offscreen canvas => plain title, never a crash ---
{
  createElementThrows=true;globalThis.__tartReset();
  let threw=null;
  try{goTitle();step(2);}catch(e){threw=e;}
  ok('title renders without crashing when canvas support fails',threw===null,threw?String(threw).slice(0,80):'');
  const a=globalThis.__tart();
  ok('art failure is recorded and art stays null',a.fails>=1&&!a.logo&&!a.glow&&!a.vig,JSON.stringify(a));
  ok('plain text fallback logo renders',hasText('TELTNAUG'));
  createElementThrows=false;globalThis.__tartReset();step(1);
  ok('art cache rebuilds after support returns',globalThis.__tart().logo===true);
}

// --- J. gamepad: d-pad drives the cursor, A activates the focused item (2026-12-07:
// title A sends SPACE = titleActivate; the old A=>Enter=>scores dead end is gone) ---
{
  const setNav=v=>Object.defineProperty(global,'navigator',{value:{getGamepads:()=>v?[v]:[]},writable:true,configurable:true});
  const mkPad=pressed=>({connected:true,buttons:Array.from({length:16},(_,i)=>({pressed:pressed.includes(i),value:pressed.includes(i)?1:0})),axes:[0,0,0,0]});
  goTitle();setNav(mkPad([]));step(1); // prime padPrev with an idle pad
  setNav(mkPad([13]));step(1);
  ok('gamepad d-pad down advances the title cursor',G().titleSel===1,String(G().titleSel));
  setNav(mkPad([12]));step(1);
  ok('gamepad d-pad up moves it back',G().titleSel===0,String(G().titleSel));
  G().titleSel=globalThis.__titleItems().findIndex(it=>it.kind==='scores');
  setNav(mkPad([0]));step(1);
  ok('gamepad A activates the focused title item (scores via titleActivate)',G().state==='scores',G().state);
  setNav(null);step(1);goTitle();
}

// --- K. rollback point kept in source ---
{
  const src=require('fs').readFileSync(__dirname+'/teltnaug.js','utf8');
  ok('legacy title renderer preserved for rollback',src.includes('function drawTitleLegacy'));
  ok('dispatch still routes title state to drawTitle()',src.includes("state==='title'){drawTitle();"));
}

console.log(results.join('\n'));
console.log(results.every(r=>r.startsWith('PASS'))?'ALL_TITLE_TESTS_PASS':'TITLE_TESTS_FAILED');
if(!results.every(r=>r.startsWith('PASS')))process.exitCode=1;