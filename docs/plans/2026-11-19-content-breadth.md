# Content Breadth Implementation Plan

> **For Hermes:** implement task-by-task, TDD via probes, one commit per task.

**Goal:** Expand Teltnaug's content: 4 new enemy archetypes, 2 new biomes with hazard tiles, 2 new special rooms, a rescue NPC ally, and a hidden true-final boss.

**Architecture:** Single-file game (`teltnaug.html` is canonical). Each feature extends an existing registry: `ETYPES`/spawn-roll for enemies, `THEMES`/tile constants/`scatterHazards` for biomes, `buildLevel` room-meta pool (`takeR()`) for rooms, `G.players` for the ally, `milestoneBossBrain` for the true final. Regression = headless probes (`tests/*.js`) driven through the `__dbg/__build/__hitwall` debug surface, registered in `tests/run_all.sh` with a unique `ALL_*_PASS` marker.

**Tech stack:** Vanilla JS in one HTML file; Node probes with the canvas/localStorage stubs (copy the stub block from `tests/milestonebossprobe.js`); deploy = scp to VPS per `docs/ONLINE-COOP.md`.

**Conventions (per task):** regenerate probe JS after game edits:
```bash
cd ~/git/gauntlet/tests && sed -n '/^<script>/,/^<\/script>/p' ../teltnaug.html | sed '1d;$d' > teltnaug.js
```
Gate before every deploy: `bash tests/run_all.sh` (exit 0) + `cd server && npm test` (fail 0) + `git diff --check`.

---

## Design defaults (Eric can veto before/during; each is reversible in one commit)

1. **New enemies unlock at L4–L6** so early levels keep the current feel.
2. **Biomes join the existing `themeAt` cycle** (crypt→catacombs→lair→ice→fen, 3 levels each). Hazards never spawn near doors/room centers (existing `scatterHazards` guards already do this — reuse).
3. **Special rooms: exactly one altar per level** (shrine OR gambler), never start/grail/weapon rooms.
4. **Ally is solo+host only for v1** (online guest never sees cages; avoids snapshot-format churn until proven necessary).
5. **True final = "Sabbra Ascends"**: kill her with a no-death run and she regenerates once as an enraged phase-5 form; only then does `win` fire. Guarded by a once-per-level flag so existing `finalbossprobe.js` (single kill → win) stays green by default (its run has a death flag set explicitly, OR ascension requires `G.level===25 && G.runDeaths===0` — probe never satisfies it; verify in E4).

---

## Phase A — New enemy archetypes

### Task A1: Add LOS helper

**Objective:** Line-of-sight raycast used by sniper (and later: healer targeting, burrower surfacing).

**Files:** Modify `teltnaug.html` (add near `hitWall` ~line 1097).

```js
function hasLOS(x0,y0,x1,y1){ // grid DDA: true when no solid tile between points
  const dx=x1-x0, dy=y1-y0, steps=Math.ceil(Math.hypot(dx,dy)/(T/2));
  for(let i=1;i<steps;i++){
    const tx=Math.floor((x0+dx*i/steps)/T), ty=Math.floor((y0+dy*i/steps)/T);
    if(!inMap(tx,ty)||solidTile(G.map[ty*MW+tx]))return false;
  }
  return true;
}
```

**Verify:** `node --check` after extraction; commit `feat: LOS raycast helper`.

### Task A2: ETYPES + spawn bands

**Objective:** Register 4 archetypes with level gates.

**Files:** Modify `teltnaug.html:770` (`ETYPES`), `spawnEnemy` roll (~line where `const dW=`).

```js
  thief:    {hp:18, spd:150,r:9, dmg:6,  pilfer:true},
  healer:   {hp:30, spd:70, r:10,dmg:4,  shoot:true, heal:true},   // its "shoot" unused; keep orb:false
  sniper:   {hp:22, spd:55, r:10,dmg:14, beam:true},
  burrower: {hp:28, spd:120,r:10,dmg:12, burrow:true},
```

In `spawnEnemy`, after the existing roll bands (keep order; new bands use fresh sub-rolls so existing weights stay identical):

```js
  if(L>=4&&rand()<0.10)type='thief';
  if(L>=6&&rand()<0.07)type='healer';
  if(L>=5&&rand()<0.08)type='sniper';
  if(L>=4&&rand()<0.08)type='burrower';
```

**Verify:** probe asserts types spawn (A5); commit.

### Task A3: Pilfer thief

**Objective:** Thief steals gold on contact, flees, drops doubled when killed.

**Files:** Modify enemy brain (the `else if(e.bossKind===...)` chain's mob branch — find where per-type behavior lives, e.g. imp `expl` handling), plus melee/contact damage site, plus `damageEnemy` death drop.

- On contact (inside existing player-contact logic): `if(e.pilfer&&p.gold>0){const n=Math.min(p.gold,8+10*rand()|0);p.gold-=n;e.steal=(e.steal||0)+n;e.flee=2.5;floater('-'+n+'g',p.x,p.y-20,'#ffd85a');}`
- Brain: `if(e.flee>0){e.flee-=dt; vx=-dx/d*e.spd*1.25; vy=-dy/d*e.spd*1.25;} else {/* normal chase */}`
- Death drop: in the enemy-death gold drop, add `(e.steal||0)*2` when `e.pilfer`.

**Verify:** probe: spawn thief, force contact, assert gold moved; kill it, assert doubled drop.

### Task A4: Healer + sniper + burrower brains

**Objective:** The three remaining archetypes.

**healer** (keeps distance, pulse-heals allies):
```js
  if(e.heal){
    if(d<150){vx=-dx/d*e.spd;vy=-dy/d*e.spd;}
    if(e.sc<=0){
      for(const q of G.enemies) if(q!==e&&!q.dead&&q.hp<q.hpMax&&dist(e.x,e.y,q.x,q.y)<140&&hasLOS(e.x,e.y,q.x,q.y)){
        q.hp=Math.min(q.hpMax,q.hp+q.hpMax*0.18);floater('+HP',q.x,q.y-24,'#7dff9a');
      }
      e.sc=2.4;SND.potion();
    }
  }
```

**sniper** (telegraphed hitscan beam at range, blink away when closed):
```js
  if(e.beam){
    if(d<130&&e.tpCd<=0){tpTo(e,tgt);e.tpCd=2;}           // reuse mage teleport if present; else random 120px hop with hitWall check
    else if(d>190&&hasLOS(e.x,e.y,tgt.x,tgt.y)){
      vx=vy=0;e.charge=(e.charge||0)+dt;
      if(e.charge>0.9){ // FIRE
        if(hasLOS(e.x,e.y,tgt.x,tgt.y)&&distToLine(e,tgt)<tgt.r+4)hurtPlayer(e,tgt,e.dmg);
        e.charge=0;e.sc=1.4; // beam flash via parts: push 20 part objects along the ray
      } else { /* telegraph: push a red dot part at tgt each frame */ }
    } else { vx=dx/d*e.spd*0.6;vy=dy/d*e.spd*0.6; }
  }
```
NOTE: `tpTo`/`distToLine`/`hurtPlayer` may not exist — at implementation time reuse the mage `tp` code path (search `e.tp&&`), inline a 6-line point-to-segment distance, and use the existing contact-damage call site for the hit. Keep the telegraph honest: always `hasLOS` twice (before fire, after).

**burrower** (unhittable underground, lunges):
```js
  if(e.burrow){
    e.dug=(e.dug||0)+dt;
    if(!e.grounded){
      e.alpha=0.25;
      vx=dx/d*e.spd*1.5;vy=dy/d*e.spd*1.5;
      if(d<48||e.dug>4){e.grounded=true;e.dug=0;e.alpha=1;shake=Math.max(shake||0,4);floater('!',e.x,e.y-24,'#ff8030');}
    } else {
      vx=dx/d*e.spd*0.7;vy=dy/d*e.spd*0.7;
      if(e.dug>2.5){e.grounded=false;e.dug=0;}
    }
  }
```
And in the player melee damage path: `if(e.burrow&&!e.grounded)continue;` (search for where swing damage iterates enemies). Contact damage to player: same guard so an underground burrower can't hurt anyone.

**Verify:** probe per mechanic; commit.

### Task A5: `tests/archprobe.js` + run_all registration

Probe asserts: (1) all 4 types spawn across a 10k `spawnEnemy` calls at L6; (2) thief steals gold and dies doubled; (3) healer raises an ally's hp; (4) sniper beam damages a stationary player at 250px with LOS, and does NOT at 250px behind a wall; (5) burrower unhittable while `!grounded`. Register in `tests/run_all.sh`: `run arch archprobe.js ALL_ARCHETYPES_PASS`.

**Verify:** `node tests/archprobe.js` + `bash tests/run_all.sh` exit 0; commit.

### Task A6: Vector art + bestiary entries

Silhouettes in the enemy draw switch (thief: slim hooded dagger shape; healer: robed staff with green glow; sniper: angular long-staff; burrower: mandibles), palette per art bible (`docs/art/art-bible.md`). Bestiary name/description rows for the 4 types (follow `BEST` pattern). Probe: not needed (cosmetic) — but `gencheck` must stay green. Commit.

---

## Phase B — Biomes: Ice Crypt & Toxic Fen

### Task B1: Tile constants + draw colors

Modify `teltnaug.html:21`: `const W_T=1, F=0, DOOR=2, LDOOR=3, LAVA=4, CRMB=5, HOLE=6, ICE=7, POIS=8;` — `solidTile` untouched (non-solid). Draw loop: ICE = `#9fdfff` floor gloss with white edge specks (use `fCount` for edge shine like LAVA's glow treatment); POIS = `#4a6b1f` with a sine-bubbled darker inner (time-based, same pattern as LAVA animation). Probe `bioprobe.js` asserts tile render branch reachable (map contains 7s/8s after themed builds).

### Task B2: THEMES entries

Append two entries to `THEMES` (line ~ the const):
```js
  {name:'ICE CRYPT',   floorA:'#1e2c3b', floorB:'#1a2735', wallA:'#2f4658', wallB:'#283c4c', edge:'#5f8aa8', shade:'#101a24', door:'#3a5f80', doorDk:'#24405a', ghostW:0.14, dragonW:0.10},
  {name:'TOXIC FEN',   floorA:'#22301a', floorB:'#1c2815', wallA:'#32481f', wallB:'#2a3c1a', edge:'#6f9a3a', shade:'#101a0c', door:'#557a2c', doorDk:'#3a5520', ghostW:0.30, dragonW:0.05},
```
`themeAt` cycles automatically (length 5).

### Task B3: scatterHazards gating

Extend the `kind` line: `const th=themeAt(level); const kind=th.name==='CATACOMBS'?CRMB:th.name==="DRAGON'S LAIR"?LAVA:th.name==='ICE CRYPT'?ICE:th.name==='TOXIC FEN'?POIS:0;`

### Task B4: ICE slide physics

Player movement site (search for `kbx` velocity integration): if the tile under player center is ICE, use lower damping (`v*=0.94` instead of the normal stop) and +15% accel — slide feel without changing enemy pathing (enemies keep normal damping). Probe: player velocity after input-release on ICE > on F.

### Task B5: POIS damage + visual

In the hazard-tick site (where LAVA damages: search `===LAVA`): add `if(tile===POIS){hurtPlayer(…,3*dt-ish DoT via p.invuln-safe path — use the same DoT pattern as poison spider on player if present, else accumulate p.poisT and tick 4hp/s)`; green vignette: reuse screen-flash/vignette hook while standing in it. Probe: standing on POIS reduces hp over 2s; F tile doesn't.

### Task B6: bioprobe.js + gate + deploy checkpoint

Assert: levels cycling hits both new themes (L10 = ICE CRYPT index check), hazards spawn, ICE slide, POIS DoT. Register `run bio bioprobe.js ALL_BIOMES_PASS`. Full gate + deploy + CHANGELOG. Commit.

---

## Phase C — Special rooms: Blood Shrine & Gambler's Altar

### Task C1: Altar room meta

In `buildLevel` room-meta section (after `G.trapRoom=takeR()`): `G.altarRoom=takeR(); G.altarType=rand()<0.5?'shrine':'gambler';` Draw: pedestal + glyph (red/gold). Interact: standing within 30px shows prompt floater (once per second) "E: …"; `keys.e` edge-trigger handled where `keys` is polled.

### Task C2: Blood Shrine

`E` on shrine: `p.hp-=30` (refuse if hp≤35), permanent run damage `p.dmgBonus=(p.dmgBonus||0)+2` (wire into the player-damage calc — search where weapon dmg is summed; if `dmgBonus` exists use it). Floater '+2 MIGHT'. One use per level (set `G.altarUsed=true`).

### Task C3: Gambler's Altar

`E` on gambler: needs ≥50 gold; consume 50 → `rand()<0.5`: lose it (floater 'THE HOUSE WINS') else spawn 3 reward items at random spots in the room from `['gold','red','ring','potion']` (one chosen as amulet-grade `ring`). One use per level.

### Task C4: roomsprobe.js

Assert: one altar per level (not start/grail/weapon), shrine refuses at low HP and grants exactly +2 once, gambler consumes/refuses/50-50 both outcomes reachable (stub `rand` deterministically via probe-side seed override if `Math.random` stub is used). Register `run rooms roomsprobe.js ALL_ROOMS_PASS`. Commit.

---

## Phase D — Rescue NPC: the Cage Knight

### Task D1: Cage entity

`buildLevel` (level≥4, one per level): `G.cageRoom=takeR(); G.cage={x,y,free:false}` at room center via `rndSpot`. Draw: bars + knight silhouette. `E` within 30px: 1.0s channel (hold E; progress ring), then free → D2, cage removed, `SND.door()`.

### Task D2: Ally fake-player

```js
function spawnAlly(x,y){
  const a={x,y,r:11,hp:60,hpMax:60,dead:false,ally:true,face:0,atkT:0,kbx:0,kby:0,hit:0,status:{}};
  G.players.push(a);return a;
}
```
Update in the world loop (before enemies): bot brain — follow `nearest human` keeping 90–160px; swing (dmg 12, radius 34, `hitWall` arc check like player melee) at nearest enemy <40px every 0.8s; takes contact damage like a player (existing contact loop hits all `G.players` — ally hp drops, knockback applies). Death: `a.dead=true; addItem-style gold drop 15g + floater 'KNIGHT FALLS'`. Level rebuild: allies are not re-created (fresh `G.players` from `ng.players=[G.player]` — cage spawns per level). Draw: reuse hero knight frame at 0.8 scale with `globalAlpha` tint; hp bar above.

### Task D3: Targeting + co-op guard

Enemy targeting loops `G.players` and will attack the ally automatically (verify in probe). Guard: skip cage spawn when `NET.role==='guest'` (guest world is host-driven — cages on host only; guest rendering comes from snapshots, so also confirm snapshot serialization ignores non-player `G.players` entries safely — if snapshots iterate `G.players`, include ally in the snapshot payload as a position+hp entry).

### Task D4: npcprobe.js

Assert: cage exists L≥4; channel frees → ally in `G.players`; ally deals damage to adjacent enemy within 1s; enemy `tgt` can become the ally; ally dies and drops gold; ally gone after `__build` (level rebuild). Register `run npc npcprobe.js ALL_NPC_PASS`. Full gate + deploy + CHANGELOG. Commit.

---

## Phase E — The Hollow Crown (true final)

### Task E1: Track run deaths

`G.runDeaths` initialized at run start (where a new run's level 1 is built — search for the run-start path, likely `startRun`/first `buildLevel(1)`), incremented wherever a player enters `dead` (search `q.dead=true` / `playerDead`). Co-op: any player.

### Task E2: Ascension trigger

Where Sabbra dies (the branch that sets `G.state='win'` ~line 1068): before win,
```js
  if(e.final&&!G.ascended&&G.runDeaths===0&&!OPTS.fastwin){
    G.ascended=true; e.hp=e.hpMax*0.4; e.ascend=true; e.col='#fff2c8';
    floater('SABBRA ASCENDS!',e.x,e.y-40,'#ffd85a'); shake=10; SND.door();
  } else { /* existing win */ }
```
`OPTS.fastwin` optional opt-out not built (YAGNI) — remove from condition at implementation; keep the guard flags real (`G.ascended` once-per-level; `G.runDeaths===0`).

### Task E3: Phase 5 brain

In `milestoneBossBrain` sabbra `else` branch: `if(e.ascend){e.phase=5; ...}` — combo of all: blink every 2.0s (aimed dark 7 → 11 shots, storm zap 8-dir ring, 3 skeleton summons per cast), move speed ×1.2, dash charge every 5s. Keep telegraphs identical to existing phases (reuse `aimedBossShots`/`radialBossShots`/`summonBossAdds`/`blinkBoss` — all already robust).

### Task E4: finalbossprobe compat (critical)

Run existing `tests/finalbossprobe.js`: it kills sabbra — if that probe's world has `runDeaths===0` it would now hit ascension. Fix: the probe kills the final and expects `win`; update the probe to kill twice (`__hurt` again after ascension) OR set `G.runDeaths=1` before the killing blow. **Prefer updating the probe to assert BOTH behaviors: first kill → ascends (assert `e.ascend`), second kill → win.** Existing behavior stays pinned, new behavior pinned, in one probe.

### Task E5: Achievement + crown bonus

`ACH_DEFS`: `crown` — "Slay the Ascended" (title 'HOLLOW CROWN'). Win overlay for ascended kill: text 'THE HOLLOW CROWN IS YOURS' + extra +50 souls. Probe `crownprobe.js`: no-death kill ascends once, second kill wins + ach fires; death-run kill goes straight to win. Register `run crown crownprobe.js ALL_CROWN_PASS`. Full gate + deploy + CHANGELOG. Commit.

---

## Phase F — Release checkpoint

1. `bash tests/run_all.sh` exit 0 (new probes: arch, bio, rooms, npc, crown + updated finalboss).
2. `cd server && npm test` fail 0; `git diff --check` clean.
3. Flake hammer: `for i in $(seq 1 200); do node tests/<each new probe> | grep -E '^FAIL'; done` — must be empty (new mechanics are random; hammer before deploying).
4. Deploy per `docs/ONLINE-COOP.md`: timestamped `.bak-<label>-<stamp>` beside live file, `scp teltnaug.html → root@72.60.65.251:/var/www/html/teltnaug/index.html`, `chown root:root`, `chmod 644`, sha256 local==remote, `curl -sI` 200.
5. CHANGELOG entries per phase; push `origin/main`.

**Out of scope (deferred):** production sprites for new enemies (fallback-safe vector art ships first, sheet_pipeline later), ally for online guest, `fastwin` opt-out, new synth sounds beyond existing palette, 6th biome.

**Risks:**
- `tpTo`/`hurtPlayer`/`distToLine` don't exist yet (A4) — inline minimal versions at the call sites; probe pins behavior.
- Snapshot format for ally (D3) — if `players` serialization is positional, an extra entry could shift guest roster indices; probe/net regression check required before deploy (`netprobe.js` must stay green; if serialization breaks, gate ally to `NET.role==='none'||'host'` AND exclude from snapshot).
- `finalbossprobe` semantics change (E4) — update in the same commit as the ascension so the suite never goes red.
