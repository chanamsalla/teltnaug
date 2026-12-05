// Phase 5 environment tileset probes: sheet contract, frame mapping, wall occlusion,
// prop determinism/safety, sprite draw integration + procedural fallback
const fs=require('fs'), path=require('path');
const H={};
const calls=[];
const canvas={width:960,height:624,style:{},getContext:()=>ctxP,addEventListener:(t,f)=>{H[t]=f;},getBoundingClientRect:()=>({left:0,top:0,width:960,height:624})};
const ctxP=new Proxy({canvas,drawImage:(...a)=>calls.push(a)},{get(t,p){if(p==='canvas')return canvas;if(p==='measureText')return()=>({width:10});if(!(p in t))t[p]=()=>({addColorStop(){},width:10});return t[p];},set(t,p,v){t[p]=v;return true;}});
global.document={getElementById:()=>canvas,addEventListener:(t,f)=>{H[t]=f;}};
global.window=global;global.addEventListener=(t,f)=>{H[t]=f;};
global.requestAnimationFrame=()=>1;

// pin the REAL production manifest + sheets, not a stub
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
const MW=64;
const F=0,W_T=1,DOOR=2,LDOOR=3,LAVA=4,CRMB=5,HOLE=6,ICE=7,POIS=8;
const tileHash=(x,y)=>((x*73856093)^(y*19349663))>>>0; // must mirror the game

const ENV_CONTRACT={
  'env.crypt':{file:'crypt.png'},
  'env.catacombs':{file:'catacombs.png'},
  'env.dragons-lair':{file:'dragons-lair.png'},
  'env.ice-crypt':{file:'ice-crypt.png'},
  'env.toxic-fen':{file:'toxic-fen.png'}
};

// --- Part 0: fallback BEFORE any sheet loads — drawMap must render procedurally, no crash ---
{
  globalThis.__build(1);
  const g=globalThis.__dbg(), cam=globalThis.__cam;
  cam.x=0;cam.y=0;
  globalThis.__drawMap();
  ok('missing sheets fall back to procedural renderer (no drawImage, no crash)',calls.length===0,'drawImage calls: '+calls.length);
}

(async()=>{
  // --- Part A: manifest + asset-file contract ---
  for(const key of Object.keys(ENV_CONTRACT)){
    const c=ENV_CONTRACT[key];
    const spr=manifest.sprites&&manifest.sprites[key];
    ok('manifest declares '+key,!!spr);
    ok(key+' frame is 32x32',!!spr&&spr.frame.w===32&&spr.frame.h===32,JSON.stringify(spr&&spr.frame));
    ok(key+' sheet is 8 columns',!!spr&&spr.columns===8,''+(spr&&spr.columns));
    ok(key+' pivot is top-left (tile-aligned)',!!spr&&spr.pivot.x===0&&spr.pivot.y===0,JSON.stringify(spr&&spr.pivot));
    ok(key+' image resolves to env/'+c.file,!!spr&&manifest.images[spr.image]==='env/'+c.file,manifest.images[spr.image]);
    const png=fs.readFileSync(path.join(__dirname,'..','assets','env',c.file));
    const pw=png.readUInt32BE(16),ph=png.readUInt32BE(20);
    ok(key+' sheet png is 256x192 (8x6 of 32)',pw===256&&ph===192,pw+'x'+ph);
  }
  const es=globalThis.__envSprites||{};
  ok('env sprite map covers all 5 themes',Object.keys(es).length===5&&Object.keys(ENV_CONTRACT).every(k=>Object.values(es).includes(k)),JSON.stringify(es));
  ok('every level theme routes to a declared env sheet',[1,2,3,4,5,6,7,8,9,10,11,12,13,14,15].every(lv=>{const nm=globalThis.__themeAt(lv).name;return !!es[nm]&&!!manifest.sprites[es[nm]];}));

  // --- Part B: frame mapping on a real built level ---
  const eff=globalThis.__envFrameFor, epf=globalThis.__envPropFrame;
  globalThis.__build(1); const g1=globalThis.__dbg();
  {
    let bad=0; const seen=new Set(); let n=0;
    for(let y=0;y<44;y++)for(let x=0;x<64;x++){
      if(g1.map[y*MW+x]!==F)continue;
      const h=tileHash(x,y);
      const a=eff(F,x,y,h,0), b=eff(F,x,y,h,12345); // floor frames never animate
      if(a!==b||!(a>=0&&a<=4))bad++;
      seen.add(a);n++;
    }
    ok('floor frames deterministic and inside row0 contract',bad===0&&n>100,'floor tiles: '+n);
    ok('floor variation uses multiple hash-driven variants',seen.size>=2,[...seen].join(','));
  }
  {
    let bad=0,faces=0,tops=0,ins=0;
    for(let y=0;y<44;y++)for(let x=0;x<64;x++){
      if(g1.map[y*MW+x]!==W_T)continue;
      const h=tileHash(x,y);
      const fr=eff(W_T,x,y,h,0);
      const southOpen=(y+1>=44)||g1.map[(y+1)*MW+x]!==W_T;
      const northOpen=(y-1<0)||g1.map[(y-1)*MW+x]!==W_T;
      const want=southOpen?(h%4?9:10):(northOpen?(h%4?8:11):(h%4?12:13));
      if(fr!==want)bad++;
      if(southOpen)faces++;else if(northOpen)tops++;else ins++;
    }
    ok('wall occlusion: face at floor edge, capstone top at mass edge, interior blocks inside',bad===0&&faces>0&&tops>0&&ins>0,'faces '+faces+' tops '+tops+' interior '+ins);
  }
  {
    const h=tileHash(5,5);
    ok('door -> closed slab 16',eff(DOOR,5,5,h,0)===16);
    ok('locked door -> locked slab 17',eff(LDOOR,5,5,h,0)===17);
    ok('hole -> pit 29',eff(HOLE,5,5,h,0)===29);
    ok('ice -> frozen floor 4',eff(ICE,5,5,h,0)===4);
    ok('lava animates between 24/25',eff(LAVA,5,5,h,0)===24&&eff(LAVA,5,5,h,350)===25);
    ok('poison animates between 30/31',eff(POIS,5,5,h,0)===30&&eff(POIS,5,5,h,420)===31);
    const idx=5*MW+5; g1.crumbs=g1.crumbs||{};
    g1.crumbs[idx]=0.1; ok('crumble stage 0 -> 26',eff(CRMB,5,5,h,0)===26);
    g1.crumbs[idx]=0.5; ok('crumble stage 1 -> 27',eff(CRMB,5,5,h,0)===27);
    g1.crumbs[idx]=0.9; ok('crumble stage 2 -> 28',eff(CRMB,5,5,h,0)===28);
    delete g1.crumbs[idx];
    ok('unknown tile falls back (-1)',eff(99,5,5,h,0)===-1);
  }

  // --- Part C: props across all five themes — deterministic + collision-safe ---
  {
    let props=0,floors=0,bad=0; const frames=new Set();
    for(const lv of [1,4,7,10,13]){ // themeAt: indices 0..4 -> every theme
      globalThis.__build(lv); const g=globalThis.__dbg();
      for(let y=0;y<44;y++)for(let x=0;x<64;x++){
        if(g.map[y*MW+x]===F)floors++;
        const pf=epf(x,y);
        if(pf<0)continue;
        props++; frames.add(pf);
        if(epf(x,y)!==pf)bad++; // deterministic: same tile -> same frame
        for(const [dx,dy] of [[0,0],[1,0],[-1,0],[0,1],[0,-1]]){
          if(g.map[(y+dy)*MW+(x+dx)]!==F)bad++; // never crosses a collision boundary or crowds a hazard/door
        }
      }
    }
    ok('props appear on real levels',props>0,'props: '+props+' across '+floors+' floor tiles');
    ok('props deterministic and confined to fully-open floor',bad===0,'violations: '+bad);
    ok('prop frames inside row4 contract',[...frames].every(f=>f>=32&&f<=39),[...frames].join(','));
  }

  // --- Part D: draw integration with real sheets + fallback contract ---
  await Promise.resolve();await Promise.resolve();await new Promise(r=>setImmediate(r));
  pending.forEach(i=>i.onload&&i.onload());
  await new Promise(r=>setImmediate(r));
  const art=globalThis.__art();
  ok('every manifest image loads (incl. 5 env sheets)',art.loaded===Object.keys(manifest.images).length&&art.failed===0,JSON.stringify(art));
  ok('all 5 sheets draw all 48 contract frames',Object.keys(ENV_CONTRACT).every(k=>{for(let f=0;f<48;f++)if(globalThis.__drawSprite(k,f,100,100,{pivot:{x:0,y:0}})!==true)return false;return true;}));
  ok('unknown env sprite key falls back',globalThis.__drawSprite('env.nope',0,0,0,{})===false);

  calls.length=0;
  globalThis.__build(1);
  const g=globalThis.__dbg(), cam=globalThis.__cam;
  cam.x=0;cam.y=0;
  globalThis.__drawMap();
  const envDraws=calls.filter(a=>a[3]===32&&a[4]===32);
  ok('drawMap renders tiles from env sheets when loaded',envDraws.length>200,'32px drawImage calls: '+envDraws.length+' of '+calls.length);
  ok('every env draw is unscaled 32px (no seams/resampling)',calls.every(a=>a[3]===32&&a[4]===32&&a[7]===32&&a[8]===32),'offenders: '+calls.filter(a=>!(a[3]===32&&a[4]===32&&a[7]===32&&a[8]===32)).length);

  console.log(results.join('\n'));
  console.log(results.every(r=>r.startsWith('PASS'))?'ALL_ENV_ART_TESTS_PASS':'ENV_ART_TESTS_FAILED');
})().catch(e=>{console.error(e);console.log('ENV_ART_TESTS_FAILED');process.exitCode=1;});