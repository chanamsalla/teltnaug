// mixerprobe.js — P2-3 audio mixer: MUSIC/SFX volume rows cycle + persist, per-channel gain
// scales the synth (0 = silent, no oscillator), mute still overrides, and runs start with a fanfare.
const H={};
const canvas={width:960,height:624,style:{},getContext:()=>ctxP,addEventListener:(t,f)=>{H[t]=f;}};
const ctxP=new Proxy({canvas},{get(t,p){if(p==='canvas')return canvas;if(p==='measureText')return()=>({width:10});if(!(p in t))t[p]=(...a)=>({addColorStop(){},width:10});return t[p];},set(t,p,v){t[p]=v;return true;}});
global.document={getElementById:()=>canvas,addEventListener:(t,f)=>{H[t]=f;}};
global.window=global;global.addEventListener=(t,f)=>{H[t]=f;};
let rafCb=null;global.requestAnimationFrame=cb=>{rafCb=cb;return 1;};
let store={};
global.localStorage={getItem:k=>store[k]??null,setItem:(k,v)=>{store[k]=String(v);},removeItem:k=>{delete store[k];}};
// stub WebAudio: count oscillators, capture every gain setValueAtTime (the mixer's output)
let oscCount=0, gains=[];
global.AudioContext=class{
  constructor(){this.currentTime=0;this.destination={};}
  createOscillator(){oscCount++;return{type:'',frequency:{setValueAtTime(){},exponentialRampToValueAtTime(){}},connect(){},start(){},stop(){}};}
  createGain(){return{gain:{setValueAtTime(v){gains.push(v);},exponentialRampToValueAtTime(){}},connect(){}};}
};
require('./teltnaug.js');
const g=()=>globalThis.__dbg(), O=()=>globalThis.__opts();
const results=[];
const ok=(name,cond,detail)=>results.push((cond?'PASS':'FAIL')+' '+name+(detail?' — detail: '+detail:''));
let t=0;const step=n=>{for(let i=0;i<n;i++){t+=16;const cb=rafCb;cb&&cb(t);}};
const down=k=>H.keydown({key:k,preventDefault(){}}), up=k=>H.keyup({key:k,preventDefault(){}});
const rowIdx=id=>globalThis.__optRows.findIndex(r=>r.id===id);
const resetAudio=()=>{oscCount=0;gains.length=0;};

// 1) rows exist with the right shape; defaults keep pre-mixer loudness
{
  ok('MUSIC VOLUME row exists',rowIdx('musicVol')>=0,'');
  ok('SFX VOLUME row exists',rowIdx('sfxVol')>=0,'');
  const mr=globalThis.__optRows[rowIdx('musicVol')],sr=globalThis.__optRows[rowIdx('sfxVol')];
  ok('volume rows cycle 0/25/50/75/100',JSON.stringify(mr.cycle)==='["0","25","50","75","100"]'&&JSON.stringify(sr.cycle)===JSON.stringify(mr.cycle),JSON.stringify(mr.cycle));
  globalThis.__optsReset();
  ok('default volumes are 100% (no loudness regression)',O().musicVol==='100'&&O().sfxVol==='100',JSON.stringify({m:O().musicVol,s:O().sfxVol}));
  ok('sndVol maps percents to gain',globalThis.__sndVol('sfx')===1&&globalThis.__sndVol('music')===1,'');
}
// 2) cycling via the options screen changes + persists; invalid saves fall back
{
  globalThis.__optsReset();
  g().state='title'; step(2);
  down('o'); up('o'); // options
  for(let i=0;i<rowIdx('musicVol');i++){down('ArrowDown');up('ArrowDown');}
  down('Enter'); up('Enter'); // 100 -> 0
  ok('music volume cycles 100->0',O().musicVol==='0',O().musicVol);
  down('Enter'); up('Enter'); down('Enter'); up('Enter'); // 0 -> 25 -> 50
  ok('music volume cycles forward',O().musicVol==='50',O().musicVol);
  for(let i=0;i<rowIdx('sfxVol')-rowIdx('musicVol');i++){down('ArrowDown');up('ArrowDown');}
  down('Enter'); up('Enter'); down('Enter'); up('Enter'); // 100 -> 0 -> 25
  ok('sfx volume cycles independently',O().sfxVol==='25',O().sfxVol);
  down('Escape'); up('Escape');
  globalThis.__optsReload();
  ok('volumes persist across reload',O().musicVol==='50'&&O().sfxVol==='25',JSON.stringify({m:O().musicVol,s:O().sfxVol}));
  store['teltnaug_opts_v1']=JSON.stringify(Object.assign({},O(),{musicVol:'loud',sfxVol:75}));
  globalThis.__optsReload();
  ok('invalid saved volumes fall back to defaults',O().musicVol==='100'&&O().sfxVol==='100',JSON.stringify({m:O().musicVol,s:O().sfxVol}));
  globalThis.__optsReset();
}
// 3) gain wiring: SFX channel scales beeps; 0 silences them entirely
{
  globalThis.__optsReset();
  globalThis.__setOpt('sfxVol','50');
  resetAudio(); globalThis.__snd.hit();
  const g50=gains[gains.length-1];
  ok('sfx 50% scales the beep gain',g50!==undefined&&Math.abs(g50-0.07*0.5)<1e-9,'gain='+g50);
  globalThis.__setOpt('sfxVol','0');
  resetAudio(); globalThis.__snd.hit();
  ok('sfx 0% creates no oscillator',oscCount===0,'osc='+oscCount);
  globalThis.__setOpt('sfxVol','100');
  resetAudio(); globalThis.__snd.hit();
  ok('sfx 100% keeps full gain',Math.abs(gains[gains.length-1]-0.07)<1e-9,'gain='+gains[gains.length-1]);
}
// 4) music channel: musicTick notes scale with MUSIC VOLUME and 0 silences them
{
  globalThis.__optsReset();
  globalThis.__build(1); // real world so update() inside frame() cannot throw into the crash overlay
  const gg=g(); gg.state='play'; gg.paused=false; gg.spawnT=9e9; gg.enemies=[]; gg.level=1;
  gg.player.invuln=9999;
  globalThis.__setOpt('musicVol','100');
  resetAudio(); step(60); // ~1s: at least one bass note (stepDur ~0.42s at 72bpm)
  const m100=gains.slice();
  ok('music plays at 100%',oscCount>0&&m100.length>0,'osc='+oscCount);
  globalThis.__setOpt('musicVol','0');
  resetAudio(); step(60);
  ok('music 0% creates no oscillator',oscCount===0,'osc='+oscCount);
  globalThis.__setOpt('musicVol','50');
  resetAudio(); step(60);
  const m50=gains.slice();
  ok('music 50% halves note gain',m50.length>0&&Math.abs(m50[0]/m100[0]-0.5)<1e-9,'r='+(m50[0]/m100[0]));
  gg.state='title';
  globalThis.__optsReset();
}
// 5) mute overrides the mixer entirely
{
  globalThis.__optsReset();
  globalThis.__setOpt('sfxVol','100');
  globalThis.__toggleMute();
  resetAudio(); globalThis.__snd.hit();
  ok('mute silences even at 100% volume',oscCount===0,'osc='+oscCount);
  globalThis.__toggleMute();
  globalThis.__optsReset();
}
// 6) runs start with a fanfare (start sound requirement)
{
  globalThis.__optsReset();
  globalThis.__setOpt('tutorialSeen',true); // keep the P2-6 first-run overlay out of this probe
  const heard=[]; globalThis.__sndTap(k=>heard.push(k));
  g().state='title'; g().dailyMode=false; g().rushMode=false; step(2);
  down('1'); up('1'); step(3);
  ok('starting a run plays the start fanfare',heard.includes('start'),'heard='+heard);
  globalThis.__sndTap(null);
  g().state='title';
  globalThis.__optsReset();
}
console.log(results.join('\n'));
console.log(results.every(r=>r.startsWith('PASS'))?'ALL_MIXER_TESTS_PASS':'ALL_MIXER_TESTS_FAILED');
process.exit(results.every(r=>r.startsWith('PASS'))?0:1);