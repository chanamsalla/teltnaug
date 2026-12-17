// Save/load serialization probe: every persisted key survives corrupt, missing, wrong-typed and
// hostile storage, and the game still boots and plays. Covers the save path the acceptance
// criteria call out — state machine, scoring and run data all live in localStorage:
//   opts / hiscores / souls / unlocks / achievements / bestiary / rush / daily / mute
// Two halves:
//   A. in-process: boot-from-empty defaults, save->reload round-trips, lazy readers (rush/daily)
//      validating garbage, and the memory fallback when storage dies mid-session (quota/private mode).
//   B. child-process boots: module-level loads (optsLoad/hsLoad/achLoad/metaLoad/muteLoad) run at
//      require time, so a corrupt-at-boot store needs a fresh process per scenario. Each child
//      seeds the store, requires the game, and asserts sane fallbacks.
const { execFileSync } = require('child_process');
process.env.TELTNAUG_NO_TUTORIAL='1';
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
const g=()=>globalThis.__dbg(),O=()=>globalThis.__opts();
const results=[];
const ok=(name,cond,detail)=>{results.push((cond?'PASS':'FAIL')+' '+name+(detail?' — '+detail:''));};

const K={MUTE:'teltnaug_mute_v1',HS:'teltnaug_hiscores_v1',OPTS:'teltnaug_opts_v1',ACH:'teltnaug_ach_v1',
         BEST:'teltnaug_bestiary_v1',RUSH:'teltnaug_rush_v1',DAILY:'teltnaug_daily_v1',
         SOULS:'teltnaug_souls_v1',UNLOCKS:'teltnaug_unlocks_v1'};
const OPT_KEYS=['attack','dash','pause','drain','gentle','noboss','difficulty','touch','touchspd','reducedfx','lighting','musicVol','sfxVol','tutorialSeen'];
// TELTNAUG_NO_TUTORIAL makes the game flip tutorialSeen=true at boot (probe escape hatch),
// so "defaults" must be evaluated against the flag the process actually runs with.
const TUT_SEEN=process.env.TELTNAUG_NO_TUTORIAL?true:false;
const optsDefault=()=>{const d=O();return d.attack===' '&&d.dash==='Shift'&&d.pause==='p'&&d.difficulty==='normal'&&
  d.drain===false&&d.gentle===false&&d.noboss===false&&d.touch==='auto'&&d.touchspd==='slow'&&
  d.reducedfx===false&&d.lighting===true&&d.musicVol==='100'&&d.sfxVol==='100'&&d.tutorialSeen===TUT_SEEN;};

// ---- A1. boot from a MISSING store: everything falls back to sane defaults
{
  ok('missing store: opts at defaults',optsDefault(),JSON.stringify(O()));
  const hs=globalThis.__hs();
  ok('missing store: hiscores seeded (THO 2500)',hs.length===5&&hs[0].n==='THO'&&hs[0].s===2500,JSON.stringify(hs[0]));
  ok('missing store: souls 0',globalThis.__souls()===0,''+globalThis.__souls());
  ok('missing store: no unlocks',!globalThis.__unlock('paladin')&&!globalThis.__unlock('extraLife'),'');
  const a=globalThis.__ach();
  ok('missing store: ach/bestiary empty',JSON.stringify(a.a)==='{}'&&JSON.stringify(a.b)==='{}',JSON.stringify(a));
  ok('missing store: not muted',globalThis.__muted()===false,''+globalThis.__muted());
  ok('missing store: rush board empty',JSON.stringify(globalThis.__rush())==='{"rows":[]}',JSON.stringify(globalThis.__rush()));
  const d=globalThis.__daily();
  ok('missing store: daily board fresh',Array.isArray(d.rows)&&d.rows.length===0&&!d.streak,JSON.stringify(d));
  step(3);
  ok('missing store: game reaches title',g().state==='title','state='+g().state);
}
// ---- A2. save -> reload round-trips (the persistence contract, load side)
{
  globalThis.__setOpt('difficulty','brutal');
  globalThis.__setOpt('touchspd','fast');
  globalThis.__setOpt('musicVol','50');
  ok('opts written to storage',JSON.parse(store[K.OPTS]).difficulty==='brutal','store='+(store[K.OPTS]||'').slice(0,60));
  globalThis.__optsReload();
  ok('opts survive reload',O().difficulty==='brutal'&&O().touchspd==='fast'&&O().musicVol==='50',JSON.stringify(O()));
  globalThis.__setSouls(77);
  globalThis.__metaReload();
  ok('souls survive reload',globalThis.__souls()===77,''+globalThis.__souls());
  globalThis.__setSouls(30);
  ok('buying an unlock persists it',globalThis.__buy('paladin')===true&&globalThis.__unlock('paladin'),'');
  globalThis.__metaReload();
  ok('unlock survives reload',globalThis.__unlock('paladin'),'');
  store[K.HS]=JSON.stringify([{n:'ZZZ',s:99999,l:3,c:1}]);
  globalThis.__hsReload();
  ok('valid hiscore board loads',globalThis.__hs()[0].n==='ZZZ'&&globalThis.__hs()[0].s===99999,JSON.stringify(globalThis.__hs()[0]));
  store[K.MUTE]='1';globalThis.__muteReload();
  ok('mute 1 loads as muted',globalThis.__muted()===true,'');
  store[K.MUTE]='maybe';globalThis.__muteReload();
  ok('garbage mute loads as unmuted',globalThis.__muted()===false,'');
  // corrupt-then-heal: a corrupt store is replaced by the next valid save, not sticky
  store[K.OPTS]='{{{';globalThis.__optsReload();
  // reload from garbage restores OPT_DEFAULTS verbatim — note tutorialSeen returns to false
  // because the TELTNAUG_NO_TUTORIAL boot flag is applied once at require time, not per reload.
  const cd=O();
  ok('corrupt opts reload falls back to defaults',cd.attack===' '&&cd.dash==='Shift'&&cd.difficulty==='normal'&&cd.lighting===true&&cd.musicVol==='100'&&cd.tutorialSeen===false,''+JSON.stringify(cd));
  globalThis.__setOpt('gentle',true);
  globalThis.__optsReload();
  ok('next save heals the corrupt store',O().gentle===true&&JSON.parse(store[K.OPTS]).gentle===true,'store='+store[K.OPTS]);
  globalThis.__setOpt('gentle',false);
}
// ---- A3. lazy readers validate garbage on every call (rush/daily have no boot-time load)
{
  store[K.RUSH]='{"rows":"not-an-array"}';
  store[K.DAILY]='{{{';
  let threw=null;let r=null,d=null;
  try{r=globalThis.__rush();d=globalThis.__daily();}catch(e){threw=e;}
  ok('rush/daily readers never throw on garbage',!threw,threw?threw.message:'');
  ok('rush garbage -> empty board',JSON.stringify(r)==='{"rows":[]}',JSON.stringify(r));
  ok('daily garbage -> fresh board',Array.isArray(d.rows)&&d.rows.length===0&&!d.streak,JSON.stringify(d));
  delete store[K.RUSH];delete store[K.DAILY];
}
// ---- A4. storage dies mid-session (quota exceeded / private mode): memory fallback keeps the run alive
{
  globalThis.__setOpt('lighting',false); // mirrored into _optsMem by optsSave before the write
  const dead={getItem:()=>{throw new Error('storage dead');},setItem:()=>{throw new Error('storage dead');},removeItem:()=>{throw new Error('storage dead');}};
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:dead});
  let threw=null;
  try{
    globalThis.__optsReload();               // storageGet catches -> null -> _optsMem fallback
    globalThis.__setSouls(5);globalThis.__metaReload(); // metaSet mirrors into _metaMem first
    const d=globalThis.__daily();            // lazy reader on dead storage
    tap('1');step(5);                        // and a live run: frames must not crash
    threw=null;
    ok('dead storage: opts reload from memory',O().lighting===false,'lighting='+O().lighting);
    ok('dead storage: souls mirror in memory',globalThis.__souls()===5,''+globalThis.__souls());
    ok('dead storage: daily reader safe',Array.isArray(d.rows),'');
    ok('dead storage: run keeps playing',g().state==='play','state='+g().state);
  }catch(e){threw=e;}
  ok('dead storage: nothing throws',!threw,threw?threw.message:'');
  // restore a working store for any later half
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:k=>k in store?store[k]:null,setItem:(k,v)=>{store[k]=String(v);},removeItem:k=>{delete store[k];}}});
  g().state='title';step(1);
}
// ---- B. corrupt-at-boot scenarios: fresh child process per store state
{
  const CHILD=[
    "const H={};",
    "const store=JSON.parse(process.env.TN_STORE||'{}');",
    "Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:k=>k in store?store[k]:null,setItem:(k,v)=>{store[k]=String(v);},removeItem:k=>{delete store[k];}}});",
    "const canvas={width:960,height:624,style:{},getContext:()=>ctxP,addEventListener:(t,f)=>{H[t]=f;}};",
    "const ctxP=new Proxy({canvas},{get(t,p){if(p==='canvas')return canvas;if(p==='measureText')return()=>({width:10});if(!(p in t))t[p]=(...a)=>({addColorStop(){},width:10});return t[p];},set(t,p,v){t[p]=v;return true;}});",
    "global.document={getElementById:()=>canvas,addEventListener:(t,f)=>{H[t]=f;}};",
    "global.window=global;global.addEventListener=(t,f)=>{H[t]=f;};",
    "let rafCb=null;global.requestAnimationFrame=cb=>{rafCb=cb;return 1;};",
    "require('./teltnaug.js');",
    "const g=globalThis.__dbg(),O=globalThis.__opts(),fail=[];",
    "const chk=(n,c)=>{if(!c)fail.push(n);};",
    "const OPT_KEYS="+JSON.stringify(OPT_KEYS)+";",
    "const optsDefault=()=>{const d=O;const tut=!!process.env.TELTNAUG_NO_TUTORIAL;return d.attack===' '&&d.dash==='Shift'&&d.pause==='p'&&d.difficulty==='normal'&&d.drain===false&&d.gentle===false&&d.noboss===false&&d.touch==='auto'&&d.touchspd==='slow'&&d.reducedfx===false&&d.lighting===true&&d.musicVol==='100'&&d.sfxVol==='100'&&d.tutorialSeen===tut&&Object.keys(d).every(k=>OPT_KEYS.includes(k));};",
    "const CASE=process.env.TN_CASE;",
    "if(g.state!=='title')fail.push('boot state='+g.state);",
    "switch(CASE){",
    "case 'missing':{chk('opts defaults',optsDefault());const hs=globalThis.__hs();chk('hs seeded',hs.length===5&&hs[0].n==='THO');chk('souls 0',globalThis.__souls()===0);chk('ach empty',JSON.stringify(globalThis.__ach().a)==='{}');break;}",
    "case 'opts-corrupt':{chk('defaults after garbage',optsDefault());break;}",
    "case 'opts-wrongtype':{chk('array rejected',optsDefault());break;}",
    "case 'opts-hostile':{",
    "  chk('defaults after hostile',optsDefault());",
    "  chk('no proto pollution',({}).polluted===undefined&&O.polluted===undefined);",
    "  chk('no extra keys',Object.keys(O).every(k=>OPT_KEYS.includes(k)));",
    "  break;}",
    "case 'opts-valid':{chk('difficulty restored',O.difficulty==='casual');chk('drain restored',O.drain===true);chk('volumes restored',O.musicVol==='50'&&O.sfxVol==='0');chk('touchspd restored',O.touchspd==='fast');chk('tutorialSeen restored',O.tutorialSeen===true);break;}",
    "case 'hs-corrupt':{const hs=globalThis.__hs();chk('seed board after garbage',hs.length===5&&hs[0].n==='THO'&&hs[0].s===2500,JSON.stringify(hs.slice(0,1)));break;}",
    "case 'hs-wrongtype':{const hs=globalThis.__hs();chk('seed board after non-array',hs.length===5&&hs[0].n==='THO');break;}",
    "case 'hs-valid':{const hs=globalThis.__hs();chk('valid board loads',hs.length===1&&hs[0].n==='ZZZ'&&hs[0].s===99999,JSON.stringify(hs));break;}",
    "case 'souls-corrupt':{chk('souls 0 after garbage',globalThis.__souls()===0,''+globalThis.__souls());break;}",
    "case 'souls-inf':{const s=globalThis.__souls();chk('souls finite non-negative from Infinity string',Number.isFinite(s)&&s===0,''+s);break;}",
    "case 'unlocks-corrupt':{chk('paladin locked',!globalThis.__unlock('paladin'));chk('extraLife locked',!globalThis.__unlock('extraLife'));break;}",
    "case 'ach-corrupt':{const a=globalThis.__ach();chk('ach empty',JSON.stringify(a.a)==='{}');chk('bestiary empty',JSON.stringify(a.b)==='{}');break;}",
    "case 'rush-daily-corrupt':{chk('rush empty',JSON.stringify(globalThis.__rush())==='{\"rows\":[]}');const d=globalThis.__daily();chk('daily fresh',Array.isArray(d.rows)&&!d.streak);break;}",
    "case 'mute-corrupt':{chk('garbage mute = unmuted',globalThis.__muted()===false);break;}",
    "case 'mute-on':{chk('1 = muted',globalThis.__muted()===true);break;}",
    "case 'all-corrupt':{chk('opts defaults',optsDefault());const hs=globalThis.__hs();chk('hs seeded',hs.length===5);chk('souls 0',globalThis.__souls()===0);chk('ach empty',JSON.stringify(globalThis.__ach().a)==='{}');chk('unmuted',globalThis.__muted()===false);break;}",
    "case 'legacy-migrate':{",
    "  chk('legacy opts migrated',O.difficulty==='brutal'&&O.drain===true,JSON.stringify(O));",
    "  chk('legacy souls migrated',globalThis.__souls()===42,''+globalThis.__souls());",
    "  const hs=globalThis.__hs();chk('legacy hiscores migrated',hs[0].n==='LEG'&&hs[0].s===777,JSON.stringify(hs[0]));",
    "  chk('migration copied to new keys',!!store['teltnaug_opts_v1']&&!!store['teltnaug_souls_v1']&&!!store['teltnaug_hiscores_v1'],JSON.stringify(Object.keys(store)));",
    "  break;}",
    "}",
    "if(fail.length){console.log('CASE_FAIL '+CASE+' :: '+fail.join('; '));process.exit(1);}",
    "console.log('CASE_OK '+CASE);",
  ].join('\n');
  const runCase=(name,seedStore)=>{
    try{
      const out=execFileSync(process.execPath,['-e',CHILD],{cwd:__dirname,
        env:{...process.env,TELTNAUG_NO_TUTORIAL:'1',TN_CASE:name,TN_STORE:JSON.stringify(seedStore)},
        stdio:['ignore','pipe','pipe'],timeout:30000}).toString().trim();
      ok('boot['+name+']',out==='CASE_OK '+name,out.slice(0,120));
    }catch(e){
      const msg=(e.stdout&&e.stdout.toString().trim()||'')+(e.stderr&&e.stderr.toString().trim()||'')+e.message;
      ok('boot['+name+']',false,msg.slice(0,200));
    }
  };
  const GARB='\u0000\u0001\u0002\uffff\u00fe\x1b[0m';
  runCase('missing',{});
  runCase('opts-corrupt',{[K.OPTS]:'{{{not json at all'});
  runCase('opts-wrongtype',{[K.OPTS]:'[1,2,3]'});
  runCase('opts-hostile',{[K.OPTS]:'{"attack":123,"dash":null,"pause":["a"],"drain":"yes","gentle":1,"noboss":{},"difficulty":"nightmare","touch":"ultra","touchspd":"warp","musicVol":"13","sfxVol":null,"lighting":"no","reducedfx":"x","tutorialSeen":1,"extra":"field","__proto__":{"polluted":true}}'});
  runCase('opts-valid',{[K.OPTS]:'{"difficulty":"casual","drain":true,"musicVol":"50","sfxVol":"0","touchspd":"fast","tutorialSeen":true,"attack":"x"}'});
  runCase('hs-corrupt',{[K.HS]:'{"n":"x"}'});
  runCase('hs-wrongtype',{[K.HS]:'[1,2,3,""]'});
  runCase('hs-valid',{[K.HS]:'[{"n":"ZZZ","s":99999,"l":3,"c":1}]'});
  runCase('souls-corrupt',{[K.SOULS]:'abc'});
  runCase('souls-inf',{[K.SOULS]:'Infinity'}); // parseInt('Infinity') -> NaN -> 0; contract: never NaN/Infinity
  runCase('unlocks-corrupt',{[K.UNLOCKS]:'not json'});
  runCase('ach-corrupt',{[K.ACH]:'{{{',[K.BEST]:'[[['});
  runCase('rush-daily-corrupt',{[K.RUSH]:'{"rows":"nope"}',[K.DAILY]:'{{{'});
  runCase('mute-corrupt',{[K.MUTE]:'maybe'});
  runCase('mute-on',{[K.MUTE]:'1'});
  runCase('all-corrupt',{[K.MUTE]:GARB,[K.HS]:GARB,[K.OPTS]:GARB,[K.ACH]:GARB,[K.BEST]:GARB,[K.RUSH]:GARB,[K.DAILY]:GARB,[K.SOULS]:GARB,[K.UNLOCKS]:GARB});
  runCase('legacy-migrate',{'guantlet_opts_v1':'{"difficulty":"brutal","drain":true}','guantlet_souls_v1':'42','guantlet_hiscores_v1':'[{"n":"LEG","s":777,"l":1,"c":0}]'});
}
console.log(results.join('\n'));
const fails=results.filter(r=>r.startsWith('FAIL')).length;
console.log(fails? 'SAVE_CHECK_FAILED ('+fails+')' : 'SAVEPROBE_OK');
process.exit(fails?1:0);