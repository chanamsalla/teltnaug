// Environmental hazards: lava, crumbling floors (Task 17)
const H={};
const canvas={width:960,height:624,style:{},getContext:()=>ctxP,addEventListener:(t,f)=>{H[t]=f;}};
const ctxP=new Proxy({canvas},{get(t,p){if(p==='canvas')return canvas;if(p==='measureText')return()=>({width:10});if(!(p in t))t[p]=(...a)=>({addColorStop(){},width:10});return t[p];},set(t,p,v){t[p]=v;return true;}});
global.document={getElementById:()=>canvas,addEventListener:(t,f)=>{H[t]=f;}};
global.window=global;global.addEventListener=(t,f)=>{H[t]=f;};
let rafCb=null;global.requestAnimationFrame=cb=>{rafCb=cb;return 1;};
require('./teltnaug.js');
let t=0;const step=n=>{for(let i=0;i<n;i++){t+=16;const cb=rafCb;cb&&cb(t);}};
const down=k=>H.keydown({key:k,preventDefault(){}}), up=k=>H.keyup({key:k,preventDefault(){}});
const results=[];
const ok=(name,cond,detail)=>{results.push((cond?'PASS':'FAIL')+' '+name+(detail?' — '+detail:''));};
const MW=64,T=32,LAVA=4,CRMB=5,HOLE=6;
const findTiles=(g,val)=>{const out=[];for(let y=0;y<44;y++)for(let x=0;x<64;x++)if(g.map[y*MW+x]===val)out.push({x,y,k:y*MW+x});return out;};

// 1. theme-gated placement: catacombs crumble, lair lava, crypt neither
{
  globalThis.__build(1); const g1=globalThis.__dbg();
  globalThis.__build(4); const g4=globalThis.__dbg();
  globalThis.__build(7); const g7=globalThis.__dbg();
  ok('crypt has no hazards', findTiles(g1,LAVA).length===0&&findTiles(g1,CRMB).length===0);
  ok('catacombs scatter crumble', findTiles(g4,CRMB).length>10, 'crumble tiles: '+findTiles(g4,CRMB).length);
  ok('lair scatters lava', findTiles(g7,LAVA).length>10, 'lava tiles: '+findTiles(g7,LAVA).length);
}
// 2. hazards never touch doors (doors can never be sealed off)
{
  let bad=0;
  for(const lv of [4,7]){
    globalThis.__build(lv);
    const g=globalThis.__dbg();
    for(const tile of findTiles(g,LAVA).concat(findTiles(g,CRMB))){
      for(let yy=tile.y-1;yy<=tile.y+1;yy++)for(let xx=tile.x-1;xx<=tile.x+1;xx++)
        if(xx>=0&&yy>=0&&xx<64&&yy<44){const v=g.map[yy*MW+xx];if(v===2||v===3)bad++;}
    }
  }
  ok('hazards never adjacent to doors', bad===0, 'violations: '+bad);
}
// 3. lava burns the player (~20 dps)
{
  globalThis.__build(7);
  const g=globalThis.__dbg();
  const lav=findTiles(g,LAVA);
  g.player.x=(lav[0].x+0.5)*T; g.player.y=(lav[0].y+0.5)*T;
  g.player.invuln=9999; g.player.hp=g.player.maxhp;
  g.enemies=[]; g.spawnT=9e9;
  step(30); // ~0.48s
  const lost=g.player.maxhp-g.player.hp;
  ok('lava damages player', lost>=5&&lost<=15, 'hp lost in 0.5s: '+lost.toFixed(1));
}
// 4. lava kills enemies instantly
{
  globalThis.__build(7);
  const g=globalThis.__dbg();
  const lav=findTiles(g,LAVA);
  g.enemies=[]; g.spawnT=9e9; g.player.invuln=9999;
  g.enemies.push({type:'skeleton',x:(lav[0].x+0.5)*T,y:(lav[0].y+0.5)*T,r:11,spd:0,dmg:0,hp:30,shoot:false,sc:99,wx:0,wt:9,kbx:0,kby:0,hit:0,ang:0,status:{}});
  step(2);
  ok('lava kills enemy', g.enemies.length===0, 'enemies left: '+g.enemies.length);
}
// 5. crumble holds for 0.8s, then collapses to a hole
{
  globalThis.__build(4);
  const g=globalThis.__dbg();
  const crm=findTiles(g,CRMB);
  g.player.x=(crm[0].x+0.5)*T; g.player.y=(crm[0].y+0.5)*T;
  g.player.invuln=9999; g.enemies=[]; g.spawnT=9e9;
  step(30); // 0.48s — should hold
  const mid=g.map[crm[0].k];
  step(40); // total ~1.1s — should collapse
  const end=g.map[crm[0].k];
  ok('crumble holds briefly', mid===CRMB, 'tile after 0.5s: '+mid);
  ok('crumble collapses to hole', end===HOLE, 'tile after 1.1s: '+end);
}
// 6. holes are impassable
{
  globalThis.__build(4);
  const g=globalThis.__dbg();
  const crm=findTiles(g,CRMB);
  const tile=crm[0];
  g.player.x=(tile.x+0.5)*T; g.player.y=(tile.y+0.5)*T;
  g.player.invuln=9999; g.enemies=[]; g.spawnT=9e9;
  step(70); // collapse underfoot
  ok('collapsed', g.map[tile.k]===HOLE, 'tile: '+g.map[tile.k]);
  // step off to the left, then try to walk back in
  g.player.x=(tile.x-1.5)*T; g.player.y=(tile.y+0.5)*T;
  // only valid if the left neighbor is walkable; else approach from above
  if(g.map[tile.y*MW+tile.x-1]!==0){g.player.x=(tile.x+0.5)*T;g.player.y=(tile.y-1.5)*T;}
  down('ArrowRight'); step(40); up('ArrowRight');
  const inHole=Math.abs(g.player.x-(tile.x+0.5)*T)<10&&Math.abs(g.player.y-(tile.y+0.5)*T)<10;
  ok('cannot walk into hole', !inHole, 'player at ('+g.player.x.toFixed(0)+','+g.player.y.toFixed(0)+')');
}
console.log(results.join('\n'));
console.log(results.every(r=>r.startsWith('PASS'))?'ALL_HAZARD_TESTS_PASS':'HAZARD_TESTS_FAILED');
