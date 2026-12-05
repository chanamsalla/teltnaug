// Phase 6 item-icon probes: sheet contract, frame mapping (rest/bob, reserved frames,
// determinism), sprite draw integration + procedural fallback. Pins the REAL manifest.
const fs=require('fs'), path=require('path');
const H={};
const calls=[];
const canvas={width:960,height:624,style:{},getContext:()=>ctxP,addEventListener:(t,f)=>{H[t]=f;},getBoundingClientRect:()=>({left:0,top:0,width:960,height:624})};
const ctxP=new Proxy({canvas,drawImage:(...a)=>calls.push(a)},{get(t,p){if(p==='canvas')return canvas;if(p==='measureText')return()=>({width:10});if(!(p in t))t[p]=()=>({addColorStop(){},width:10});return t[p];},set(t,p,v){t[p]=v;return true;}});
global.document={getElementById:()=>canvas,addEventListener:(t,f)=>{H[t]=f;}};
global.window=global;global.addEventListener=(t,f)=>{H[t]=f;};
global.requestAnimationFrame=()=>1;

const manifest=JSON.parse(fs.readFileSync(path.join(__dirname,'..','assets','manifest.json'),'utf8'));
const pending=[];
global.fetch=async()=>({ok:true,json:async()=>manifest});
global.Image=class FakeImage{
  set src(v){this._src=v;pending.push(this);}
  get src(){return this._src;}
};

require('./teltnaug.js');
const results=[];
const ok=(name,cond,detail)=>results.push((cond?'PASS':'FAIL')+' '+name+(detail?' — '+detail:''));

// frame bases straight from scripts/item_icons.py's sheet contract
const ITEM_CONTRACT={gold:0,food:2,key:4,grail:16,weapon:18,bomb:20,wings:22,cloak:24,ring:26,amulet:28};
const POTION_CONTRACT={red:6,orange:8,blue:10,gold:12,amber:14};
const POTSUB={potRed:'red',potOrg:'orange',potBlue:'blue',potGold:'gold',potAmb:'amber'};
const mkIt=(name)=>name.startsWith('pot')?{type:'potion',sub:POTSUB[name],x:400,y:300}:{type:name,x:400,y:300};
const ALL_NAMES=[...Object.keys(ITEM_CONTRACT),...Object.keys(POTSUB)];

const realNow=Date.now;
const atTime=(t,fn)=>{Date.now=()=>t;try{return fn();}finally{Date.now=realNow;}};
const T0=1000000;

// --- Part 0: fallback BEFORE any sheet loads — every type renders procedurally, no crash ---
{
  globalThis.__build(1);
  const cam=globalThis.__cam;
  cam.x=0;cam.y=0;
  let crashed=0;
  for(const name of ALL_NAMES){
    try{globalThis.__drawItem(mkIt(name));}catch(e){crashed++;}
  }
  try{globalThis.__drawItem({type:'tpad',x:400,y:300,v:0});}catch(e){crashed++;}
  ok('missing sheets: drawItem is procedural for every type (no crash, no drawImage)',crashed===0&&calls.length===0,'crashes '+crashed+' drawImage '+calls.length);
}

(async()=>{
  // --- Part A: manifest + asset-file contract ---
  {
    const spr=manifest.sprites&&manifest.sprites['items.icons'];
    ok('manifest declares items.icons',!!spr);
    ok('items.icons frame is 32x32',!!spr&&spr.frame.w===32&&spr.frame.h===32,JSON.stringify(spr&&spr.frame));
    ok('items.icons sheet is 8 columns',!!spr&&spr.columns===8,''+(spr&&spr.columns));
    ok('items.icons pivot is centered',!!spr&&spr.pivot.x===16&&spr.pivot.y===16,JSON.stringify(spr&&spr.pivot));
    ok('items image resolves to items/icons.png',!!spr&&manifest.images[spr.image]==='items/icons.png',manifest.images[spr.image]);
    const png=fs.readFileSync(path.join(__dirname,'..','assets','items','icons.png'));
    const pw=png.readUInt32BE(16),ph=png.readUInt32BE(20);
    ok('icons sheet png is 256x128 (8x4 of 32)',pw===256&&ph===128,pw+'x'+ph);
  }

  // --- Part B: frame mapping contract ---
  {
    const ia=globalThis.__ITEM_ART, pa=globalThis.__POTION_ART, isf=globalThis.__itemSpriteFrame;
    ok('ITEM_ART covers all 10 non-potion pickup types',Object.keys(ia).length===10&&Object.keys(ITEM_CONTRACT).every(k=>k in ia),JSON.stringify(Object.keys(ia)));
    ok('POTION_ART covers all 5 potion subs',Object.keys(pa).length===5&&Object.keys(POTION_CONTRACT).every(s=>s in pa),JSON.stringify(Object.keys(pa)));
    let baseBad=0;
    for(const [name,exp] of Object.entries(ITEM_CONTRACT))if(ia[name]!==exp)baseBad++;
    for(const [sub,exp] of Object.entries(POTION_CONTRACT))if(pa[sub]!==exp)baseBad++;
    ok('every frame base matches the sheet contract',baseBad===0,'mismatches: '+baseBad);
    // rest/bob alternation with a pinned clock; reserved frames never selected
    let bobBad=0,resvBad=0,stuckBad=0;
    for(const name of ALL_NAMES){
      const it=mkIt(name);
      const fA=atTime(T0,()=>isf(it));
      const fB=atTime(T0+260,()=>isf(it)); // exactly one tick later -> opposite parity
      const exp=name.startsWith('pot')?POTION_CONTRACT[POTSUB[name]]:ITEM_CONTRACT[name];
      if(!(fA===exp||fA===exp+1)||!(fB===exp||fB===exp+1))bobBad++;
      if(fA===fB)stuckBad++;
      if(fA===30||fA===31||fB===30||fB===31)resvBad++;
    }
    ok('frames are base or base+1 (rest/bob) for every type',bobBad===0,'violations: '+bobBad);
    ok('bob frame flips one clock tick later',stuckBad===0,'stuck: '+stuckBad);
    ok('reserved frames 30/31 never selected',resvBad===0,'hits: '+resvBad);
    ok('unknown type -> -1 (procedural fallback)',isf({type:'nope',x:0,y:0})===-1);
    const fU=atTime(T0,()=>isf({type:'potion',sub:'purple',x:0,y:0}));
    ok('unknown potion sub -> red base 6 or 7',fU===6||fU===7,''+fU);
    ok('tpad has no item frame (-1, stays on env sheet)',isf({type:'tpad',x:0,y:0,v:0})===-1);
    const itG={type:'gold',x:123.5,y:456.25};
    ok('frame mapping deterministic for same clock',atTime(T0+137,()=>isf(itG))===atTime(T0+137,()=>isf(itG)));
  }

  // --- Part C: load the real sheet ---
  await Promise.resolve();await Promise.resolve();await new Promise(r=>setImmediate(r));
  pending.forEach(i=>i.onload&&i.onload());
  await new Promise(r=>setImmediate(r));
  const art=globalThis.__art();
  ok('every manifest image loads (incl. items sheet)',art.loaded===Object.keys(manifest.images).length&&art.failed===0,JSON.stringify(art));
  ok('all 30 used icon frames draw',(()=>{for(let f=0;f<30;f++)if(globalThis.__drawSprite('items.icons',f,100,100,{pivot:{x:16,y:16}})!==true)return false;return true;})());
  ok('unknown item sprite key falls back',globalThis.__drawSprite('items.nope',0,0,0,{})===false);

  // --- Part D: sprite-first draw integration + fallback contract ---
  calls.length=0;
  globalThis.__build(1);
  const cam=globalThis.__cam;
  cam.x=0;cam.y=0;
  atTime(T0,()=>{for(const name of ALL_NAMES)globalThis.__drawItem(mkIt(name));});
  const iconDraws=calls.filter(a=>a[3]===32&&a[4]===32);
  ok('drawItem renders every pickup from the items sheet when loaded',iconDraws.length===ALL_NAMES.length,iconDraws.length+' of '+ALL_NAMES.length);
  ok('every icon draw is unscaled 32px',calls.every(a=>a[3]===32&&a[4]===32&&a[7]===32&&a[8]===32),'offenders: '+calls.filter(a=>!(a[3]===32&&a[4]===32&&a[7]===32&&a[8]===32)).length);
  const srcBad=calls.filter(a=>{const fr=a[1]/32;return !(fr>=0&&fr<30&&Number.isInteger(fr));}).length;
  ok('drawImage source rects are whole icon frames (cols 0-7)',srcBad===0,'bad: '+srcBad);

  // fallback contract: with the sheet entry unresolvable, drawItem goes procedural again
  const spr=manifest.sprites['items.icons'];
  const savedImage=spr.image;
  spr.image='itemsMissing';
  calls.length=0;
  atTime(T0,()=>{for(const name of ALL_NAMES)globalThis.__drawItem(mkIt(name));});
  spr.image=savedImage;
  ok('missing items sheet -> procedural fallback (no icon drawImage, no crash)',calls.filter(a=>a[3]===32&&a[4]===32).length===0,'icon draws: '+calls.filter(a=>a[3]===32&&a[4]===32).length);

  console.log(results.join('\n'));
  console.log(results.every(r=>r.startsWith('PASS'))?'ALL_ITEM_ART_TESTS_PASS':'ITEM_ART_TESTS_FAILED');
})().catch(e=>{console.error(e);console.log('ITEM_ART_TESTS_FAILED');process.exitCode=1;});