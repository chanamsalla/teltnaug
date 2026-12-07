// 2-player local co-op: join, parity, shared gold, camera, revive, hiscore rows (Task 23)
const H={};
const canvas={width:960,height:624,style:{},getContext:()=>ctxP,addEventListener:(t,f)=>{H[t]=f;}};
const ctxP=new Proxy({canvas},{get(t,p){if(p==='canvas')return canvas;if(p==='measureText')return()=>({width:10});if(!(p in t))t[p]=(...a)=>({addColorStop(){},width:10});return t[p];},set(t,p,v){t[p]=v;return true;}});
global.document={getElementById:()=>canvas,addEventListener:(t,f)=>{H[t]=f;}};
global.window=global;global.addEventListener=(t,f)=>{H[t]=f;};
let rafCb=null;global.requestAnimationFrame=cb=>{rafCb=cb;return 1;};
let store={};
global.localStorage={getItem:k=>store[k]??null,setItem:(k,v)=>{store[k]=String(v);},removeItem:k=>{delete store[k];}};
require('./teltnaug.js');
let t=0;const step=n=>{for(let i=0;i<n;i++){t+=16;const cb=rafCb;cb&&cb(t);}};
const down=k=>H.keydown({key:k,preventDefault(){}}), up=k=>H.keyup({key:k,preventDefault(){}});
const results=[];
const ok=(name,cond,detail)=>{results.push((cond?'PASS':'FAIL')+' '+name+(detail?' — '+detail:''));};
const g=()=>globalThis.__dbg();
const T=32;

// 1. arm at title with C, join in-game with ENTER + class pick
{
  g().state='title'; step(2);
  down('c'); up('c');
  ok('C arms co-op at title', g().pendingP2===true, 'pendingP2='+g().pendingP2);
  down('1'); up('1'); step(3); // P1 warrior
  ok('run starts solo with P2 still pending', g().state==='play'&&g().player2==null&&g().pendingP2===true, 'state='+g().state);
  down('Enter'); up('Enter');
  ok('ENTER opens P2 class pick', g().p2pick===true, 'p2pick='+g().p2pick);
  down('5'); up('5'); step(2);
  const p2=g().player2;
  ok('P2 joins as PALADIN with own state', !!p2&&p2.cls===4&&p2.hp>175&&p2.hp<=180&&g().players.length===2, p2?('cls='+p2.cls+' hp='+p2.hp):'none');
  ok('P2 spawns beside P1', Math.hypot(p2.x-g().player.x,p2.y-g().player.y)<60, 'dist='+Math.hypot(p2.x-g().player.x,p2.y-g().player.y).toFixed(0));
}
// 2. independent controls: P2 IJKL + U, P1 arrows untouched
{
  const gg=g(); gg.player.invuln=gg.player2.invuln=9999; gg.spawnT=9e9; gg.enemies=[];
  gg.player.x=10*T; gg.player.y=10*T; gg.player2.x=14*T; gg.player2.y=10*T;
  const p1x=gg.player.x, p2y=gg.player2.y;
  down('i'); step(20); up('i');
  ok('P2 moves on IJKL', gg.player2.y<p2y-8, 'dy='+(p2y-gg.player2.y).toFixed(1));
  gg.player2.atkT=0; down('u'); step(1); up('u');
  ok('P2 attacks on U', gg.player2.atkT>0, 'atkT='+gg.player2.atkT);
  gg.player.atkT=0; down(' '); step(1); up(' ');
  ok('P1 still attacks on SPACE', gg.player.atkT>0, 'atkT='+gg.player.atkT);
}
// 3. camera frames the midpoint of both heroes (both alive)
{
  const gg=g();
  gg.player.x=600; gg.player.y=800; gg.player2.x=800; gg.player2.y=1000;
  step(2);
  const cam=globalThis.__cam;
  const ex=Math.min(Math.max((gg.player.x+gg.player2.x)/2-480,0),2048-960), ey=Math.min(Math.max((gg.player.y+gg.player2.y)/2-288,0),1408-576);
  ok('camera = midpoint of heroes', Math.abs(cam.x-ex)<2&&Math.abs(cam.y-ey)<2, 'cam='+cam.x.toFixed(0)+','+cam.y.toFixed(0)+' want '+ex.toFixed(0)+','+ey.toFixed(0));
}
// 4. P1 dead + P2 alive is NOT game over
{
  const gg=g();
  gg.player.invuln=0; gg.player.lives=0; gg.player.hp=1; gg.player2.invuln=9999;
  gg.projs.push({x:gg.player.x,y:gg.player.y,vx:0,vy:0,dmg:999,kind:'dark',life:0.1,from:'e'});
  step(3);
  ok('P1 death with lives<0 marks body only', gg.player.dead===true&&gg.state==='play', 'dead='+gg.player.dead+' state='+gg.state);
  ok('P2 untouched, run continues', gg.player2&&!gg.player2.dead, 'p2dead='+(gg.player2&&gg.player2.dead));
}
// 5. shared gold pool: P2 pickups credit the team, P2 mirrors P1
{
  const gg=g();
  const g0=gg.player.gold;
  gg.items.push({x:gg.player2.x,y:gg.player2.y,type:'gold',v:40});
  step(4);
  ok('P2 pickup credits shared pool', gg.player.gold>=g0+40, 'gold '+g0+'->'+gg.player.gold);
  ok('P2 gold mirrors P1', gg.player2.gold===gg.player.gold, gg.player2.gold+' vs '+gg.player.gold);
}
// 6. revive: stand on the body 2s, costs P2 one life, P1 back at 30hp
{
  const gg=g();
  gg.player2.x=gg.player.x; gg.player2.y=gg.player.y;
  const lv=gg.player2.lives;
  step(20); // 0.32s: not yet
  ok('revive needs the full 2s', gg.player.dead===true, 'dead='+gg.player.dead);
  gg.player2.x=gg.player.x; gg.player2.y=gg.player.y;
  step(150); // ~2.4s total standing
  ok('revive completes at 2s', gg.player.dead===false&&gg.player.hp>25&&gg.player.hp<=31, 'dead='+gg.player.dead+' hp='+gg.player.hp);
  ok('revive costs one P2 life', gg.player2.lives===lv-1, 'lives '+lv+'->'+gg.player2.lives);
  const reviveGap=Math.hypot(gg.player.x-gg.player2.x,gg.player.y-gg.player2.y);
  ok('revived players stay together',reviveGap<30,'gap='+reviveGap.toFixed(1));
  ok('revived players do not overlap',reviveGap>=gg.player.r+gg.player2.r+2,'gap='+reviveGap.toFixed(1));
}
// 7. both dead ends the run; hiscore gets one row per hero, same team score
{
  const gg=g();
  gg.player.gold=1000;
  for(const q of [gg.player,gg.player2]){ q.invuln=0; q.lives=0; q.hp=1; }
  gg.projs.push({x:gg.player.x,y:gg.player.y,vx:0,vy:0,dmg:999,kind:'dark',life:0.1,from:'e'});
  gg.projs.push({x:gg.player2.x,y:gg.player2.y,vx:0,vy:0,dmg:999,kind:'dark',life:0.1,from:'e'});
  // wait up to 12 frames for the entry state — P1 can land DOWNED while P2's projectile resolves a frame later,
  // so the double-death -> entry transition is not always complete after a fixed step(3) (suite-load flake, 2026-12-07)
  for(let i=0;i<12&&gg.state!=='entry';i++)step(1);
  ok('team wipe ends the run', gg.state==='entry', 'state='+gg.state+' dead='+gg.player.dead+'/'+gg.player2.dead);
  if(!gg.entry){ok('entry object exists after wipe',false,'state='+gg.state);process.exit(1);} // legible FAIL instead of a TypeError crash in setEntryName
  const setEntryName=name=>{
    for(let i=0;i<3;i++){
      while(gg.entry.pos!==i){down('ArrowLeft');up('ArrowLeft');}
      const want=name.charCodeAt(i)-65;
      for(let n=(want-gg.entry.chars[i]+26)%26;n>0;n--){down('ArrowUp');up('ArrowUp');}
    }
  };
  setEntryName('ONE');down('Enter');up('Enter');
  const p2Entry=gg.state==='entry'&&gg.entry.player===1;
  ok('P2 receives a separate initials turn',p2Entry,'state='+gg.state+' player='+(gg.entry&&gg.entry.player));
  if(p2Entry){setEntryName('TWO');down('Enter');up('Enter');step(2);}
  const rows=globalThis.__hs().filter(e=>e.s===1000);
  ok('P1 and P2 initials are saved to their own rows', rows.length===2&&rows.some(e=>e.n==='ONE'&&e.c===gg.pending.cls)&&rows.some(e=>e.n==='TWO'&&e.c===gg.pending.cls2), JSON.stringify(rows));
  ok('co-op rows retain paired classes', rows.length===2&&rows.every(e=>e.c2!==undefined), JSON.stringify(rows));
  ok('co-op submit unlocks BROTHERHOOD', globalThis.__ach().a.coop===1, JSON.stringify(globalThis.__ach().a));
}
// 8. solo runs never see any of this
{
  g().state='title';
  down('2'); up('2'); step(3);
  ok('plain start stays solo', g().player2==null&&!g().pendingP2&&g().players.length===1, 'p2='+g().player2+' pend='+g().pendingP2);
}
// 9. damage attribution: kills credit the hero who swung, XP card follows the leveled hero
{
  const gg=g(); gg.state='title';
  down('c'); up('c'); // arm while still on the title
  down('1'); up('1'); step(3);
  down('Enter'); up('Enter'); down('3'); up('3'); step(2); // P2 = ELF
  const gg2=g();
  gg2.spawnT=9e9; gg2.enemies=[];
  const mkE=()=>({x:gg2.player2.x+20,y:gg2.player2.y,hp:1,r:12,dmg:0,type:'slime',face:0,status:{},guard:0,kbx:0,kby:0});
  gg2.enemies.push(mkE());
  globalThis.__hurt(gg2.enemies[0],999,0,{quiet:true,att:gg2.player2});
  ok('kill credited to P2, not P1', gg2.player2.combo===1&&gg2.player2.xp===1&&gg2.player.combo===0&&gg2.player.xp===0,
     'p1 c/x='+gg2.player.combo+'/'+gg2.player.xp+' p2 c/x='+gg2.player2.combo+'/'+gg2.player2.xp);
  gg2.player2.xp=51; gg2.enemies.push(mkE()); // 51+1 kill ≥ xpNeed(1)=51: exactly one level owed
  globalThis.__hurt(gg2.enemies[0],999,0,{quiet:true,att:gg2.player2});
  ok('P2 level-up opens cards for P2', gg2.state==='cards'&&gg2.xpP===gg2.player2, 'state='+gg2.state+' xpP='+(gg2.xpP===gg2.player2?'p2':'other'));
  down('1'); up('1'); step(2);
  ok('P2 levels alone, P1 untouched, play resumes', gg2.player2.xpLvl===2&&gg2.player.xpLvl===1&&gg2.state==='play', 'p2lvl='+gg2.player2.xpLvl+' p1lvl='+gg2.player.xpLvl+' state='+gg2.state);
}
console.log(results.join('\n'));
console.log(results.every(r=>r.startsWith('PASS'))?'ALL_COOP_TESTS_PASS':'COOP_TESTS_FAILED');
