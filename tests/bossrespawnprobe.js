// Boss-death-wipe regression: killPlayer's respawn path wipes G.enemies (room clear on
// respawn). Before the fix that erased the milestone boss forever (it only spawns in
// buildLevel) and let boss-rush's empty-room wave timer skip the whole wave. Pins:
// milestone boss returns after a player death WITH ITS DAMAGE REMEMBERED, a SLAIN boss does not,
// the flag resets per level, rush preserves the wounded wave boss (and a slain wave boss lets the
// empty room advance the wave instead of re-fighting it), OPTS.noboss is respected, and the
// restored boss + its hp reach guests through the snapshot.
const store={};
global.localStorage={getItem:k=>store[k]??null,setItem:(k,v)=>{store[k]=String(v);},removeItem:k=>{delete store[k];}};
let rafCb=null;
const ctxP=new Proxy({},{get(t,p){if(p==='canvas')return{width:960,height:624};if(p==='measureText')return()=>({width:10});if(!(p in t))t[p]=(...a)=>({addColorStop(){},width:10});return t[p];},set(t,p,v){t[p]=v;return true;}});
const canvas={width:960,height:624,style:{},getContext:()=>ctxP,addEventListener:()=>{},getBoundingClientRect:()=>({left:0,top:0,width:960,height:624})};
global.document={getElementById:()=>canvas,addEventListener:()=>{}};
global.window=global;global.addEventListener=()=>{};
global.requestAnimationFrame=cb=>{rafCb=cb;return 1;};
global.fetch=async()=>{throw new Error('offline');};
global.Image=class{set src(v){}get src(){return '';}};

require('./teltnaug.js');
const results=[];
const ok=(name,cond,detail)=>results.push((cond?'PASS':'FAIL')+' '+name+(detail?' — '+detail:''));
let t=0;const step=n=>{for(let i=0;i<n;i++){t+=16;const cb=rafCb;cb&&cb(t);}};
const G=()=>globalThis.__dbg();

// die once with lives to spare (respawn path, not game-over)
const die=()=>{const g=G(),p=g.player;g.state='play';p.dead=false;p.invuln=0;p.lives=3;p.hp=1;globalThis.__damagePlayer(9999,0,0,p);return p;};

// --- 1. milestone boss (level 5) survives a player death, remembering its damage ---
globalThis.__build(5);
{
  const g=G();g.state='play';
  const b=g.enemies.find(e=>e.boss);
  ok('level 5 builds with its milestone boss',!!b,b&&b.name+' kind '+b.bossKind);
  ok('bossSlain starts falsy on a fresh build',!g.bossSlain,'bossSlain '+g.bossSlain);
  b.hp=137; // wound the guardian before dying
  const p=die();
  ok('respawn keeps lives accounting',p.lives===2&&p.hp===p.maxhp,'lives '+p.lives);
  const b2=g.enemies.find(e=>e.boss);
  ok('boss returns after the player-death wipe',!!b2,'enemies '+g.enemies.length);
  ok('returned boss remembers its damage (hp preserved, not reset)',b2&&b&&b2.bossKind===b.bossKind&&b2.name===b.name&&b2.hp===137,b2&&(b2.name+' hp '+b2.hp+'/'+b2.hpMax));
  ok('wipe restored exactly the boss (no phantom mobs)',g.enemies.length===1,'enemies '+g.enemies.length);
}

// --- 2. a SLAIN boss stays dead through player deaths ---
{
  const g=G(),p=g.player;
  const b=g.enemies.find(e=>e.boss);
  b.hp=1;globalThis.__damageEnemy(b,999,1,{att:p});
  ok('boss death sets bossSlain',g.bossSlain===true,'bossSlain '+g.bossSlain);
  ok('slain boss removed from the room',!g.enemies.some(e=>e.boss),'enemies '+g.enemies.length);
  die();
  ok('no boss respawn after it was slain',!g.enemies.some(e=>e.boss),'enemies '+g.enemies.length);
}

// --- 3. the flag resets on the next build ---
globalThis.__build(5);
{
  const g=G();
  ok('bossSlain resets on a fresh level build',!g.bossSlain,'bossSlain '+g.bossSlain);
  ok('fresh build has its boss again',!!g.enemies.find(e=>e.boss));
}

// --- 4. boss rush preserves the wounded wave boss; a slain one advances the wave ---
{
  globalThis.__build(1);
  const g=G();g.state='play';g.rushMode=true;g.level=2;g.player.invuln=9999;
  globalThis.__spawnRushBoss(2);
  const rb=g.enemies.find(e=>e.boss);
  ok('rush wave 2 boss present',!!rb&&rb.name==='THE RED DRAKE',rb&&rb.name);
  rb.hp=91; // wound it before dying
  die();
  g.player.invuln=9999;
  const rb2=g.enemies.find(e=>e.boss);
  ok('rush boss returns remembering its damage',!!rb2&&rb2.name==='THE RED DRAKE'&&rb2.hp===91,rb2&&(rb2.name+' hp '+rb2.hp));
  step(200); // > the 2s quiet-beat that advances waves when the room is empty
  ok('wave did not skip while the restored boss lives',G().level===2,'level '+G().level);
  ok('restored rush boss still fighting after 200 frames',!!G().enemies.find(e=>e.boss));
  // slain wave boss + player death: the empty room must advance the wave, not re-fight it
  {
    const g2=G();
    const rb3=g2.enemies.find(e=>e.boss);
    rb3.hp=1;globalThis.__damageEnemy(rb3,999,1,{att:g2.player});
    ok('rush wave boss slain',!g2.enemies.some(e=>e.boss),'enemies '+g2.enemies.length);
    die();
    ok('no re-fight after slaying the wave boss',!G().enemies.some(e=>e.boss),'enemies '+G().enemies.length);
    G().spawnT=9999; // freeze the room spawner so the "quiet" beat measures an actually-empty room
    step(150); // > the 2s quiet beat
    ok('empty room advances to wave 3 with a fresh boss',G().level===3&&!!G().enemies.find(e=>e.boss),'level '+G().level+' enemies '+G().enemies.length);
  }
}

// --- 5. OPTS.noboss is respected on both spawn paths ---
{
  globalThis.__setOpt('noboss',true);
  globalThis.__build(5);
  const g=G();g.state='play';
  ok('noboss build has no milestone boss',!g.enemies.some(e=>e.boss),'enemies '+g.enemies.length);
  die();
  ok('noboss death wipe spawns nothing',!g.enemies.some(e=>e.boss),'enemies '+g.enemies.length);
  globalThis.__setOpt('noboss',false);
}

// --- 6. guests receive the restored boss, damage and all, through the snapshot ---
{
  globalThis.__build(5);
  const g=G();g.state='play';
  const boss=g.enemies.find(e=>e.boss);
  const name=boss.name;
  boss.hp=77;
  die();
  const snap=globalThis.__buildSnap();
  ok('snapshot carries the restored boss and its hp to guests',snap.en&&snap.en.length===1&&snap.en[0].boss===true&&snap.en[0].name===name&&snap.en[0].hp===77,JSON.stringify(snap.en&&snap.en.map(e=>({boss:e.boss,name:e.name,hp:e.hp}))));
}

console.log(results.join('\n'));
console.log(results.every(r=>r.startsWith('PASS'))?'ALL_BOSSRESPAWN_TESTS_PASS':'BOSSRESPAWN_TESTS_FAILED');
if(!results.every(r=>r.startsWith('PASS')))process.exitCode=1;