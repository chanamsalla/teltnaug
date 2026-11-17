// asset-loader probes: success, failure, partial readiness, and safe sprite fallback
const H={};
const calls=[];
const canvas={width:960,height:624,style:{},getContext:()=>ctxP,addEventListener:(t,f)=>{H[t]=f;},getBoundingClientRect:()=>({left:0,top:0,width:960,height:624})};
const ctxP=new Proxy({canvas,drawImage:(...a)=>calls.push(a)},{get(t,p){if(p==='canvas')return canvas;if(p==='measureText')return()=>({width:10});if(!(p in t))t[p]=()=>({addColorStop(){},width:10});return t[p];},set(t,p,v){t[p]=v;return true;}});
global.document={getElementById:()=>canvas,addEventListener:(t,f)=>{H[t]=f;}};
global.window=global;global.addEventListener=(t,f)=>{H[t]=f;};
global.requestAnimationFrame=()=>1;

const pending=[];
global.fetch=async()=>({ok:true,json:async()=>({version:1,images:{good:'good.png',bad:'bad.png'},sprites:{hero:{image:'good',frame:{w:16,h:16},pivot:{x:8,y:14}},'hero.valkyrie':{image:'good',frame:{w:16,h:16},pivot:{x:8,y:14}},'hero.elf':{image:'good',frame:{w:16,h:16},pivot:{x:8,y:14}}}})});
global.Image=class FakeImage{
  set src(v){this._src=v;pending.push(this);}
  get src(){return this._src;}
};

require('./teltnaug.js');
const results=[];
const ok=(name,cond,detail)=>results.push((cond?'PASS':'FAIL')+' '+name+(detail?' — '+detail:''));

(async()=>{
  await Promise.resolve();await Promise.resolve();
  const art=globalThis.__art();
  ok('loader exposes pending state',art.state==='loading'&&art.pending===2,JSON.stringify(art));
  pending.find(i=>i.src.endsWith('good.png')).onload();
  pending.find(i=>i.src.endsWith('bad.png')).onerror(new Error('broken'));
  await new Promise(resolve=>setImmediate(resolve));
  const done=globalThis.__art();
  ok('partial load completes safely',done.state==='partial'&&done.loaded===1&&done.failed===1,JSON.stringify(done));
  ok('smoothing disabled',ctxP.imageSmoothingEnabled===false,String(ctxP.imageSmoothingEnabled));
  ok('loaded sprite draws',globalThis.__drawSprite('hero',0,40,50,{})===true,'draw calls '+calls.length);
  ok('valkyrie sprite uses shared contract',globalThis.__drawSprite('hero.valkyrie',0,40,50,{})===true,'draw calls '+calls.length);
  ok('elf sprite uses shared contract',globalThis.__drawSprite('hero.elf',0,40,50,{})===true,'draw calls '+calls.length);
  ok('missing sprite falls back',globalThis.__drawSprite('missing',0,0,0,{})===false);
  const p={x:10,y:10,dirx:1,diry:0,atkFx:0};
  ok('warrior faces right',globalThis.__heroSpriteFrame(p,0)===16,'frame '+globalThis.__heroSpriteFrame(p,0));
  p.x=12;
  const walk220=globalThis.__heroSpriteFrame({...p,_artX:10},220),walk264=globalThis.__heroSpriteFrame({...p,_artX:10},264);
  ok('warrior walk uses slower movement frames',walk220===19&&walk264===20,'frames '+walk220+','+walk264);
  p.atkFx=.13;
  ok('warrior attack follows combat effect',globalThis.__heroSpriteFrame(p,0)===22,'frame '+globalThis.__heroSpriteFrame(p,0));
  p.atkFx=0;p.hurtFx=.1;
  ok('warrior has two-frame hurt reaction',globalThis.__heroSpriteFrame(p,70)===17,'frame '+globalThis.__heroSpriteFrame(p,70));
  console.log(results.join('\n'));
  console.log(results.every(r=>r.startsWith('PASS'))?'ALL_ART_TESTS_PASS':'ART_TESTS_FAILED');
})().catch(e=>{console.error(e);console.log('ART_TESTS_FAILED');process.exitCode=1;});
