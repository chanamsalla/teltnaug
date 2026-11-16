# Teltnaug Clone — Feature Expansion Implementation Plan

> **Superseded:** This is a historical plan, not the current implementation guide. Its task list,
> including the level-9 final boss, has been superseded. Use the current plans instead:
> [Milestone Boss Campaign](2026-11-15-milestone-bosses.md),
> [Online Co-op](2026-11-15-online-coop.md), and
> [Visual Overhaul](2026-11-15-visual-overhaul.md). Do not use this document to decide current
> campaign progression or remaining work.

**Goal:** evolve the 4-class Teltnaug clone into a replayable roguelite: combat variety (statuses, new enemies, boss), a between-level upgrade/shop economy, powers, richer dungeons, co-op, and a winnable campaign.

**Architecture:** stays ONE self-contained file (`teltnaug.html`, single `<script>`). All new systems hang off two small foundations (Task 0): a **status-effect map** on player/enemies and a **named modifier bag** (`p.mods`) that every combat/movement/HUD read funnels through. Cards, XP, shop, weapon tiers, and meta-unlocks are all just *sources* that write into `p.mods`. Tests stay headless (Node, DOM-stubbed, frame-stepped).

**Tech stack:** vanilla JS, Canvas 2D, WebAudio, localStorage; Node harness in `tests/`.

**Conventions**
- Score = gold. Kill-chain multiplier feeds it (Task 1).
- New pickups reuse the `items[]` array + `revealRoom()` spawn logic.
- New keys must never collide with: arrows/WASD, space, shift, P, H, Enter, 1-4.
- `globalThis.__dbg()/__hs()/__build()` exist; add `__setSeed()`-style hooks only if a task needs determinism.

---

## Phase 0 — Foundations

### Task 0.1 — Test runner script
**Objective:** one command runs every suite; the pre-commit gate for all later tasks.
**Create:** `tests/run_all.sh` — regenerates `tests/teltnaug.js` from the html, `node --check`, runs smoke/class/hiscore/stick/probe/gencheck, prints one PASS/FAIL line each, exits nonzero on any failure.
**Verify:** `bash tests/run_all.sh` → all green (current suites pass as of baseline).
**Commit:** `test: add full-suite runner script`

### Task 0.2 — Status-effect framework
**Objective:** generic timed statuses on player AND enemies; no gameplay change yet.
**Modify:** `teltnaug.html` — add `status:{}` to `newPlayer()` and to `ETYPES` spawn objects; `tickStatuses(ent,dt)` decrements timers, applies per-second effects via a `STATUS_DEFS` table (`poison:{dps}, chill:{speedMul}, burn:{dps}, curse:{dmgMul}, slow:{...}` — defs only, application points wired in Task 2).
**Test:** `tests/statusprobe.js` — apply poison → HP falls over time; timer expires; chill multiplies speed.
**Commit:** `feat: generic status-effect framework`

### Task 0.3 — Modifier bag (`p.mods`)
**Objective:** single place for all future upgrades; combat/movement/HUD read from it.
**Modify:** `teltnaug.html` — `p.mods={dmg:1,spd:1,arc:1,drain:1,lifesteal:0,thorns:0,goldMul:1,manaRegen:1,might:0,...}`; refactor existing damage/speed/drain computations to multiply through mods (e.g. `sp=c.spd*p.mods.spd`, drain `c.drain*p.mods.drain`). Behavior must be IDENTICAL to baseline with default mods.
**Test:** `tests/modsprobe.js` — defaults reproduce baseline damage/speed numbers (compare vs. frozen constants); setting `mods.dmg=2` doubles enemy damage taken.
**Commit:** `refactor: funnel combat/movement math through player modifier bag`

---

## Phase 1 — Cheap multipliers (high impact, low cost)

### Task 1 — Kill-chain combo multiplier
**Objective:** chained kills without taking a hit multiply gold; feeds hiscores + Valkyrie.
**Modify:** `p.combo`, `p.comboT` (reset window ~3s, shrinks per kill: `comboT=3`); on kill `combo++`, floater `x2!` etc.; gold from pickups AND kill drops scaled by `1+0.1*combo` × `mods.goldMul`; damage taken resets combo to 0. HUD: streak counter near gold when combo≥2. `SND.tick` pitch rises with combo.
**Test:** `tests/probcombo.js` — 3 kills quickly → gold from 3rd drop ≥ 1.2× base; take damage → combo 0; wait > comboT → decays.
**Commit:** `feat: kill-chain combo multiplier feeding gold and HUD`

### Task 2 — Status effects in combat (poison, chill, burn, curse)
**Objective:** statuses visible + consequential; enemies apply them, player can too later.
**Modify:** spiders→poison (Task 8 enemy or bridge: dragons apply **burn** now, later mage applies **chill**, curse from a new amber potion), player green tint when poisoned, blue when chilled, orange smoke when burning; DoT tick damage numbers; potion `amber` = clears all statuses. Drain of HP while poisoned must NOT feel unfair: ~4 dps.
**Test:** `tests/statuseffects.js` — poisoned player loses HP over time (measured), chill reduces moved distance ~30%, curse halves melee damage dealt, amber cleanses.
**Commit:** `feat: poison/chill/burn/curse statuses with visuals + cleanse potion`

### Task 3 — Screen juice pack
**Objective:** hit-stop, crit numbers, low-health vignette.
**Modify:** global `hitStop` timer that skips entity updates (not draw) ~40ms on kills (never during transitions); 12% crit chance ×2 dmg drawn as large orange damage number; red pulsing vignette when hp<25%.
**Test:** `tests/juiceprobe.js` — crit lands (stub `rand` to force), damage doubled on crit; hit-stop defers next frame's enemy movement; vignette state flag at low HP.
**Commit:** `feat: hit-stop, crits, low-health vignette`

### Task 4 — Item flavor text
**Objective:** pickup floaters get personality.
**Modify:** item pickup floaters pick from arrays (`['SHiny gold!','Mine!','GOLD!']` etc.); keep `+N GOLD` number.
**Test:** none beyond suite (cosmetic) — assert floaters still created.
**Commit:** `feat: item flavor text on pickup`

---

## Phase 2 — Powers (very Teltnaug)

### Task 5 — Wings of Flight
**Objective:** temporary powerup: player ignores walls (arcade original).
**Modify:** `p.flyT`; pickup `wings` item (rare in rooms/drops); while flying: skip `hitWall` in movement, draw wings +羽 reduced sprite alpha, enemies can still hit; doors irrelevant; 8s timer, HUD pip. Cannot fly out of map bounds.
**Test:** `tests/probfly.js` — walking into wall moves player while flying, not when expired; grail room still enterable/exitable normally.
**Commit:** `feat: wings of flight powerup`

### Task 6 — Invisibility cloak
**Objective:** `cloak` item: enemies ignore player for 6s (first hit breaks it).
**Modify:** `p.cloakT`; enemy AI skips targeting (keeps last wander); attacking ends it; drawn as translucent hero + shimmer.
**Test:** `tests/probcloak.js` — enemies within chase range do not home in while cloaked; first `playerAttack` call ends cloak.
**Commit:** `feat: invisibility cloak powerup`

### Task 7 — Ring of Regeneration + Amulet of Wonder + Bombs
**Objective:** three more pickups. Regen ring: +6hp/s for 10s. Amulet of Wonder: random effect (giant screen-clear zap / full heal / haste storm / gold shower — 4 outcomes, announce with floater). Bomb vial: usable via **B** key, explodes at player position (radius 70, 60 dmg, breaks doors? no — enemies only).
**Modify:** items + `p.regenT`; bomb count `p.bombs` (start 0, pickup +1, max 3); explosion = instant AoE + particles + shake.
**Test:** `tests/testpowers.js` — regen heals measured; Wonder produces exactly one of 4 defined effects; bomb damages packed enemies, doesn't damage player.
**Commit:** `feat: regen ring, amulet of wonder, bomb vials`

---

## Phase 3 — Enemy variety & bosses

### Task 8 — Shielded knight
**Objective:** enemy with front block: hits from front deal 20% until guard breaks (3 hits), then 3s stunned-open.
**Test:** front hit → chip damage + guard counter; back hit → full; guard break → `stun` status applied (add generic `e.stunT` — stuns already exist from Warrior shockwave? no, that doesn't exist yet — if absent add `e.stunT` skip-movement here).
**Commit:** `feat: shielded knight enemy with front guard`

### Task 9 — Teleporting mage + spider swarm + exploder imp
**Objective:** 3 new enemy archetypes. Mage: casts chill bolt, teleports away when player within 60px. Spiders: spawn in packs of 4, weak (hp 12), poison on contact. Imp: walks at player, explodes on contact or death near player (radius 50, 12 dmg — dangerous to fight at close range).
**Test:** `tests/enemiesprobe.js` — mage teleport triggers on proximity; spiders spawn in packs; imp explosion damages player, spiders apply poison.
**Commit:** `feat: mage, spider pack, exploder imp enemies`

### Task 10 — Mini-boss every 3 levels
**Objective:** levels divisible by 3: 1 elite (giant skeleton / red dragon variant: 3× hp, ring of orbiting fireballs OR charge attack), guards the grail room entrance (outside the lock — player must beat or dodge), drops guaranteed big treasure (250+ gold + a potion).
**Test:** `tests/bossprobe.js` — boss spawns on lvl 3/6/9 with 3×hp; dies → drops treasure; grail still locked-behind-key invariant preserved (gencheck must stay green).
**Commit:** `feat: mini-boss guarding grail every 3rd level`

---

## Phase 4 — Roguelite progression

### Task 11 — Pick-1-of-3 upgrade cards on level clear
**Objective:** after grabbing grail, show 3 random cards; pick with 1/2/3 (or click); apply to `p.mods`. New state `state='cards'`. Card pool (~14, all mods-safe): WIDE SWING arc+30%, MIGHTY BLOW dmg+20%, VIGOR maxhp+25 +heal, SWIFT spd+12%, VAMPIRE lifesteal 1hp per hit, THORNS 8 dmg on contact, GOLD RUSH goldMul+25%, MANA WELL capacity+40, HYDRO manaRegen×2, IRONBLOOD drain×0.7, LUCKY charm crit+10%, ARROWSTORM (wizard: +1 projectile), SHIELDBREAKER ignores knight guard, COMBO KING combo gold×2.
**Test:** `tests/cardsprobe.js` — grail → state cards, 3 cards shown; pressing 1 applies its mod once; state returns to play/next level; card pool entries all reference existing mod keys (guard against typos).
**Commit:** `feat: pick-1-of-3 upgrade cards between levels`

### Task 12 — XP and mid-run level-ups
**Objective:** kills grant XP (`xpNeed=20*lvl^1.4`); on level: brief pause + pick +5 maxhp / +10% dmg / +8% spd (same card UI, `state='cards'` reuse with kind='xp'). Small XP bar under health.
**Test:** `tests/xpprobe.js` — kill grants XP; threshold → card prompt; stat applied once; no double-firing during transition.
**Commit:** `feat: XP, run-level ups reusing card picker`

### Task 13 — Weapon tiers as pickups
**Objective:** 3 tiers per class weapon (sword→axe→flameblade; bow tiers for… currently wizard only ranged — tiers apply to ALL as generic `dmg`/`arc`/`proj+1` bumps). `weapon` item, guaranteed 1 per level in a room; pickup message "SWORD → AXE!". Persist through deaths within run, reset per run.
**Test:** `tests/weapontiers.js` (name: `tests/probtiers.js`) — pickup bumps tier stats; tier maxes at 3.
**Commit:** `feat: weapon tier pickups with visible weapon change`

### Task 14 — Meta unlocks via Souls
**Objective:** each run banks `souls = floor(gold/500)` to localStorage (`teltnaug_souls_v1` + memory fallback). Spend on title screen (M = merchant of boons, separate screen from hiscores): UNLOCK 5th class Paladin (souls 30: heavy hammer, innate shockwave 8s), starting bonus items (bomb start 10, regen charm 15), extra starting life 20. Persist unlocks (`teltnaug_unlocks_v1`); title shows locked classes dim.
**Test:** `tests/metaprobe.js` — souls persist + spend; locked class selectable only after unlock; unlocks survive `__hsReload`-style reload of both stores.
**Commit:** `feat: souls bank, title-screen boon shop, unlockable Paladin class`

---

## Phase 5 — Dungeon & world

### Task 15 — Level themes
**Objective:** every 3 levels swap palette + name: CRYPT (current) → CATACOMBS (greens; more ghosts) → DRAGON'S LAIR (reds; more dragons) → repeat harder. Applied via theme table used by `drawMap` + spawn weights + banner on level start.
**Test:** `tests/themeprobe.js` — lvl 4/7 report CATACOMBS, spawn weights shift (sample 200 spawns).
**Commit:** `feat: themed level tiers with palette + enemy mix shift`

### Task 16 — Room variety: trap rooms, teleporter, treasure vault, secret walls
**Objective:** room meta-types assigned in `revealRoom`. Trap room: dart traps (timed lines of fire, 8 dmg), extra treasure. Teleporter room: pair of pads (step on → swap places with twin). Treasure vault: locked (needs key? NO — locked door is grail-only rule; vault = 4 corner gold + gargoyle guardians spawn on entry). Secret walls: 1 per level, looks like wall, bump reveals + hidden loot; draw subtle crack when adjacent.
**Test:** `tests/roomsprobe.js` — gencheck stays 500/500 (vault/secret don't break grail lock); secret wall opens on bump and is never the grail seal; teleporter swaps player position to twin pad.
**Commit:** `feat: trap rooms, teleporters, vaults, secret walls`

### Task 17 — Environmental hazards: lava + crumbling floors
**Objective:** lava tiles (new tile type, draw orange glow): walkable but 20dps while standing, drops in enemies kill them instantly. Crumble tiles: after 0.8s standing become pits (impassable, drawn as hole) — forces movement in fights. Theme-gated (lava in lair, crumble in catacombs).
**Test:** `tests/hazardprobe.js` — lava damages player, kills enemy skeleton standing in it; crumble tile becomes impassable after dwell; BFS gencheck unaffected (hazards never seal doors; assert with BFS treating hazard tiles as passable).
**Commit:** `feat: lava and crumbling floor hazards`

---

## Phase 6 — Economy & structure

### Task 18 — The Merchant (between-level shop)
**Objective:** on level clear, ~50% chance the card picker is replaced by the MERCHANT screen: 4 items w/ prices (full heal 200g, +1 life 500g, bomb 150g, random potion 100g, weapon tier 400g, "cursed" gamble: 300g for random Wonder effect), spend gold, ENTER to leave. Teltnaug's canonical NPC.
**Test:** `tests/shopprobe.js` — gold deducted, item delivered, can't overspend (clamped), ENTER proceeds; shop-vs-card alternation deterministic by level parity (testable) rather than pure random.
**Commit:** `feat: between-level merchant shop with gold economy`

### Task 19 — Final boss + campaign win condition
**Objective:** campaign structure: level 9 = SABBRAMAN's lair — final boss (phases: ranged dark bolts → summon skeletons → charge frenzy; ~600hp) in the grail room replacing the grail. Killing him: `state='win'` screen (score + souls ×3 bonus), hiscore entry works for wins too (suffix W). Endless mode continues past 9 for arcade runs.
**Test:** `tests/finalbossprobe.js` — level 9 spawns boss not grail; boss phases advance at HP thresholds; kill → win state → name entry → hiscore row marked win; endless: level 10 still generates.
**Commit:** `feat: Sabbra-Man final boss, campaign victory, endless continues`

---

## Phase 7 — Input & presentation

### Task 20 — Gamepad support
**Objective:** Gamepad API poll: left stick move (deadzone 0.3), A=attack, X/B=shift-dash, Start=pause, A/1-4 menu; pad state merged into the same `keys` abstraction.
**Test:** `tests/testpad.js` — poll function maps a stubbed `navigator.getGamepads` to movement/attack booleans; deadzone respected.
**Commit:** `feat: gamepad input`

### Task 21 — Remappable controls + assist options
**Objective:** OPTIONS screen (O at title): key remap menu (attack/dash/pause), assist toggles: half drain, gentle spawn rate, no-boss — each halves score×0.6 (fair, noted on hiscore rows with `*`). Persist options.
**Test:** `tests/testopts.js` — remap changes key handling; assist flags change drain/spawn and set score-suffix flag.
**Commit:** `feat: options screen — remapping + assists with score flag`

### Task 22 — Escalating music + sfx pass
**Objective:** tiny WebAudio sequencer: looping 8-step bassline whose tempo/timbre escalates with enemy count & level; new sfx: status apply, card pick, shop coin, boss roar, win fanfare. All synth, no assets. Must stay quiet/mutable: MUTE toggle persisted.
**Test:** headless — `MUTED` flag silences (audio calls guarded), sequencer step counter advances on frame ticks; no crashes when AudioContext absent (already guarded).
**Commit:** `feat: procedural escalating music + full sfx pass + mute`

### Task 23 — Co-op: second local player
**Objective:** P2 joins with **Enter** at class screen: independent keyboard (IJKL move, U attack, O dash — documented). Full parity: independent hp/lives/mods/combo; screen camera = midpoint of players, both must be dead for run-over; shared gold pool (team score), individual hiscore entry (name + both classes). Revive: standing on teammate body 2s revives them at 30hp, 1 life cost.
**Test:** `tests/coprobep.js` — P2 spawns/joins, has independent state; P1 dead + P2 alive ≠ game over; shared gold accrues to both rows at hiscore; camera midpoint formula.
**Commit:** `feat: 2-player local co-op with shared gold and revive`

---

## Suggested commit order (dependency-safe)

0.1 → 0.2 → 0.3 → 1 → 2 → 3 → 4 → 5 → 6 → 7 → 8 → 9 → 10 → 11 → 12 → 13 → 14 → 15 → 16 → 17 → 18 → 19 → 20 → 21 → 22 → 23

## Global Definition of Done (every task)
1. `bash tests/run_all.sh` fully green, run 3×.
2. New probe file exists for gameplay-visible behavior (no untested mechanics).
3. File remains ONE html, zero dependencies; headless harness still loads it unmodified.
4. `git commit` with the message above; file size < ~180KB (refactor before adding if exceeded).
