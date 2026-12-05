// boss sprite probes: frame-state mapping, manifest/asset-file contract, draw + safe fallback
const fs=require('fs'), path=require('path');
const H={};
const calls=[];
const canvas={width:960,height:624,style:{},getContext:()=>ctxP,addEventListener:(t,f)=>{H[t]=f;},getBoundingClientRect:()=>({left:0,top:0,width:960,height:624})};
const ctxP=new Proxy({canvas,drawImage:(...a)=>calls.push(a)},{get(t,p){if(p==='canvas')return canvas;if(p==='measureText')return()=>({width:10});if(!(p in t))t[p]=()=>({addColorStop(){},width:10});return t[p];},set(t,p,v){t[p]=v;return true;}});
global.document={getElementById:()=>canvas,addEventListener:(t,f)=>{H[t]=f;}};
global.window=global;global.addEventListener=(t,f)=>{H[t]=f;};
global.requestAnimationFrame=()=>1;

// pin the REAL production manifest + sheet, not a stub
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

(async()=>{
  // --- Part A: bossSpriteFrame state mapping (pure logic) ---
  const bsf=globalThis.__bossSpriteFrame;
  ok('boss sprite map routes bone -> boss.bone-colossus',
    globalThis.__bossSprites&&globalThis.__bossSprites.bone==='boss.bone-colossus',JSON.stringify(globalThis.__bossSprites));
  ok('hurt beats all other states -> 14',bsf({hit:1,skillT:3,dashT:0,x:0,y:0},0)===14,''+bsf({hit:1,skillT:3,dashT:0,x:0,y:0},0));
  const dash={hit:0,skillT:3,dashT:.5,x:0,y:0};
  ok('dash -> charge frames 12/13',bsf({...dash},0)===12&&bsf({...dash},95)===13,bsf({...dash},0)+','+bsf({...dash},95));
  ok('skill cooldown near fire -> windup 8/9',bsf({hit:0,skillT:.3,sc:-1,dashT:0,x:0,y:0},0)===8,''+bsf({hit:0,skillT:.3,sc:-1,dashT:0,x:0,y:0},0));
  ok('skill just fired -> cast 15 for 380ms',bsf({hit:0,skillT:3.2,sc:-1,dashT:0,x:0,y:0,_artSkPrev:0.1},1000)===15);
  const walk={hit:0,skillT:3,sc:-1,dashT:0,x:5,y:5,_artX:0,_artY:0};
  ok('moved -> walk frames 4-7',(f=>f>=4&&f<=7)(bsf({...walk},0)),''+bsf({...walk},0));
  ok('stationary on cooldown -> idle 0-3',bsf({hit:0,skillT:3,sc:-1,dashT:0,x:0,y:0,_artX:0,_artY:0},0)<=3);

  // --- Part B: manifest + asset-file contract (grows per boss via the table) ---
  const BOSS_CONTRACT={
    'boss.bone-colossus':{file:'bone-colossus.png',pivot:{x:95,y:182}},
    'boss.cinder-wyrm':{file:'cinder-wyrm.png',pivot:{x:96,y:181}},
    'boss.mirror-witch':{file:'mirror-witch.png',pivot:{x:96,y:182}},
    'boss.storm-titan':{file:'storm-titan.png',pivot:{x:95,y:182}},
    'boss.sabbra-ascendant':{file:'sabbra-ascendant.png',pivot:{x:95,y:174}}
    // all five milestone bosses landed
  };
  for(const key of Object.keys(BOSS_CONTRACT)){
    const c=BOSS_CONTRACT[key];
    const spr=manifest.sprites&&manifest.sprites[key];
    ok('manifest declares '+key,!!spr);
    ok(key+' frame is 192x192',!!spr&&spr.frame.w===192&&spr.frame.h===192,JSON.stringify(spr&&spr.frame));
    ok(key+' sheet is 4 columns',!!spr&&spr.columns===4,''+(spr&&spr.columns));
    ok(key+' pivot is bottom-center of footprint',!!spr&&spr.pivot.x===c.pivot.x&&spr.pivot.y===c.pivot.y,JSON.stringify(spr&&spr.pivot));
    ok(key+' image resolves to bosses/'+c.file,!!spr&&manifest.images[spr.image]==='bosses/'+c.file,manifest.images[spr.image]);
    const png=fs.readFileSync(path.join(__dirname,'..','assets','bosses',c.file));
    const pw=png.readUInt32BE(16),ph=png.readUInt32BE(20);
    ok(key+' sheet png is 768x768 (4x4 of 192)',pw===768&&ph===768,pw+'x'+ph);
  }

  // --- Part C: draw integration + safe fallback (via real loader) ---
  await Promise.resolve();await Promise.resolve();await new Promise(r=>setImmediate(r));
  pending.forEach(i=>i.onload&&i.onload());
  await new Promise(r=>setImmediate(r));
  const art=globalThis.__art();
  ok('every manifest image loads',art.loaded===Object.keys(manifest.images).length&&art.failed===0,JSON.stringify(art));
  ok('bone colossus sheet draws',globalThis.__drawSprite('boss.bone-colossus',0,100,100,{})===true,'draws '+calls.length);
  ok('every animated boss frame index draws',[0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15].every(f=>globalThis.__drawSprite('boss.bone-colossus',f,100,100,{})===true));
  // per-boss coverage: implemented kinds must draw, unimplemented must fall back
  const KIND2KEY={bone:'bone-colossus',cinder:'cinder-wyrm',mirror:'mirror-witch',storm:'storm-titan',sabbra:'sabbra-ascendant'};
  const bmap=globalThis.__bossSprites||{};
  const FR=[0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15];
  ok('boss sprite map follows boss.<kebab-case> naming',Object.keys(KIND2KEY).every(k=>!bmap[k]||bmap[k]==='boss.'+KIND2KEY[k]),JSON.stringify(bmap));
  ok('every implemented boss draws all 16 frames',Object.keys(KIND2KEY).filter(k=>bmap[k]).every(k=>FR.every(f=>globalThis.__drawSprite(bmap[k],f,100,100,{})===true)));
  ok('unimplemented boss kinds fall back safely (no blank screen)',Object.keys(KIND2KEY).filter(k=>!bmap[k]).every(k=>globalThis.__drawSprite('boss.'+KIND2KEY[k],0,0,0,{})===false));
  ok('unknown sprite key falls back',globalThis.__drawSprite('nope',0,0,0,{})===false);

  console.log(results.join('\n'));
  console.log(results.every(r=>r.startsWith('PASS'))?'ALL_BOSS_ART_TESTS_PASS':'BOSS_ART_TESTS_FAILED');
})().catch(e=>{console.error(e);console.log('BOSS_ART_TESTS_FAILED');process.exitCode=1;});