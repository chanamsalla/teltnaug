// Regression coverage for melee attacks when the player and monster hitboxes overlap.
const H={};
const canvas={width:960,height:624,style:{},getContext:()=>ctxP,addEventListener:(t,f)=>{H[t]=f;}};
const ctxP=new Proxy({canvas},{get(t,p){if(p==='canvas')return canvas;if(p==='measureText')return()=>({width:10});if(!(p in t))t[p]=(...a)=>({addColorStop(){},width:10});return t[p];},set(t,p,v){t[p]=v;return true;}});
global.document={getElementById:()=>canvas,addEventListener:(t,f)=>{H[t]=f;}};
global.window=global;global.addEventListener=(t,f)=>{H[t]=f;};
let rafCb=null;global.requestAnimationFrame=cb=>{rafCb=cb;return 1;};
require('./teltnaug.js');
let t=0;const step=n=>{for(let i=0;i<n;i++){t+=16;const cb=rafCb;cb&&cb(t);}};
const down=k=>H.keydown({key:k,preventDefault(){}}), up=k=>H.keyup({key:k,preventDefault(){}});
let failures=0;
const ok=(name,cond,detail)=>{console.log((cond?'PASS':'FAIL')+' '+name+(detail?' — '+detail:''));if(!cond)failures++;};

function startValkyrie(){
  globalThis.__dbg().state='title';
  down('2');step(3);
  const g=globalThis.__dbg();
  run: for(let y=0;y<44;y++)for(let x=1;x<54;x++){
    let clear=true;
    for(let k=0;k<11;k++)if(g.map[y*64+x+k]!==0){clear=false;break;}
    if(clear){g.player.x=(x+1)*32+16;g.player.y=y*32+16;break run;}
  }
  g.player.invuln=999;g.enemies=[];g.projs=[];g.player.ang=0;g.player.dirx=1;g.player.diry=0;
  return g;
}

{
  const radii=globalThis.__hitboxRadii();
  for(const [cls,name] of [[0,'warrior'],[1,'Valkyrie'],[2,'elf'],[4,'paladin']]){
    const g=startValkyrie(),p=g.player;
    p.cls=cls;p.r=radii.players[cls];p.ang=Math.PI;
    if(cls===1)ok('Valkyrie uses its measured body radius',p.r===9,`radius=${p.r}`);
    const e={type:'skeleton',x:p.x+18,y:p.y,r:11,spd:0,dmg:0,hp:999,shoot:false,sc:99,wx:0,wt:9,kbx:0,kby:0,hit:0,ang:0};
    g.enemies.push(e);
    down(' ');step(2);up(' ');
    ok(`${name} hits an overlapping enemy outside the swing arc`,e.hp<999,`player r=${p.r}, enemy r=${e.r}, center distance=18`);
  }
}

{
  const g=startValkyrie();
  g.spawnT=100;
  const p=g.player;
  const e={type:'skeleton',x:p.x,y:p.y,r:11,spd:0,dmg:0,hp:999,shoot:false,sc:99,wx:0,wt:99,kbx:0,kby:0,hit:0,ang:0};
  g.enemies=[e];
  step(2);
  const separation=Math.hypot(e.x-p.x,e.y-p.y);
  ok('monster body is separated from player',separation>=p.r+e.r-0.01,`distance=${separation.toFixed(2)}, minimum=${p.r+e.r}`);
}

{
  const g=startValkyrie();
  g.spawnT=100;
  const p=g.player;
  p.invuln=0;
  const e={type:'skeleton',x:p.x+p.r+11+0.1,y:p.y,r:11,spd:0,dmg:9,hp:999,shoot:false,sc:99,wx:0,wt:99,kbx:0,kby:0,hit:0,ang:Math.PI};
  g.enemies=[e];
  const hp=p.hp;
  step(2);
  const separation=Math.hypot(e.x-p.x,e.y-p.y);
  ok('touching monster still deals contact damage',p.hp<hp,`hp=${hp}->${p.hp}`);
  ok('contact damage does not require body overlap',separation>=p.r+e.r-0.01,`distance=${separation.toFixed(2)}, minimum=${p.r+e.r}`);
}

{
  for(const [cls,name] of [[0,'warrior'],[1,'Valkyrie'],[2,'elf'],[4,'paladin']]){
    const g=startValkyrie(),p=g.player;
    p.cls=cls;p.r=globalThis.__hitboxRadii().players[cls];p.ang=0;p.wTier=1;
    const e={type:'skeleton',x:p.x+50,y:p.y,r:11,spd:0,dmg:0,hp:999,shoot:false,sc:99,wx:0,wt:9,kbx:0,kby:0,hit:0,ang:0};
    g.enemies.push(e);
    down(' ');step(2);up(' ');
    ok(`${name} swing cannot hit a monster 50px away`,e.hp===999,`hp=${e.hp}`);
  }
}

{
  const radii=globalThis.__hitboxRadii?globalThis.__hitboxRadii():null;
  ok('hero radii match their visible body footprints',!!radii&&JSON.stringify(radii.players)==='[11,9,9,8,10]',JSON.stringify(radii&&radii.players));
  ok('monster radii match scaled sprite widths',!!radii&&JSON.stringify(radii.enemies)==='{"skeleton":11,"ghost":9,"dragon":11,"knight":11,"mage":11,"spider":12,"imp":11,"gargoyle":13,"thief":9,"healer":10,"sniper":10,"burrower":10,"sabbra":18}',JSON.stringify(radii&&radii.enemies));
  const g=startValkyrie(),p=g.player;
  g.spawnT=100;p.invuln=0;
  for(const [type,r] of Object.entries(radii.enemies)){
    p.hp=p.maxhp;
    const e={type,x:p.x+p.r+r+0.1,y:p.y,r,spd:0,dmg:1,hp:999,shoot:false,sc:99,wx:0,wt:99,kbx:0,kby:0,hit:0,ang:Math.PI,expl:false};
    g.enemies=[e];
    const hp=p.hp;
    step(1);
    const separation=Math.hypot(e.x-p.x,e.y-p.y);
    ok(`${type} contacts without overlapping`,p.hp<hp&&separation>=p.r+r-0.01,`distance=${separation.toFixed(1)}, minimum=${p.r+r}`);
  }
}

if(failures)process.exitCode=1;
else console.log('ALL_HITBOX_TESTS_PASS');
