# Spec: Milestone Boss Campaign

## Objective

Extend the normal campaign through level 25 with a distinct boss every fifth level. Each boss must change how players move or prioritize threats, scale for the later campaign, work in solo and co-op, and remain compatible with host-authoritative internet play. Defeating the level-25 boss ends the campaign and preserves the existing endless-descent option.

## Tech Stack

- Browser game: dependency-free JavaScript embedded in `teltnaug.html`
- Generated test source: `tests/teltnaug.js`
- Tests: headless Node probes under `tests/`
- Relay: Node.js and `ws`; boss simulation remains host-side and requires no protocol change

## Commands

- Focused bosses: `node tests/milestonebossprobe.js`
- Existing boss probes: `node tests/bossprobe.js && node tests/finalbossprobe.js`
- Full game gate: `bash tests/run_all.sh`
- Relay regression gate: `(cd server && npm test)`
- Syntax check: `node --check tests/teltnaug.js`

## Project Structure

- `teltnaug.html`: canonical game source, boss definitions, AI, rendering, progression, and victory
- `tests/teltnaug.js`: generated extraction of the script in `teltnaug.html`
- `tests/milestonebossprobe.js`: milestone spawning, identity, mechanics, scaling, co-op, and victory regressions
- `tests/run_all.sh`: full-suite registration
- `docs/plans/2026-11-15-milestone-bosses.md`: feature contract
- `tasks/plan.md` and `tasks/todo.md`: implementation sequence and progress

## Code Style

Bosses use the existing plain-object enemy model and the existing update loop. A boss has a stable `bossKind` used for behavior and rendering rather than inferring behavior from level or sprite type.

```js
const BOSS_DEFS={
  bone:{level:5,name:'THE BONE COLOSSUS',hp:420,scale:1.8},
};

function spawnMilestoneBoss(level){
  const def=BOSS_DEFS[level];
  if(!def)return null;
  return makeBoss(def);
}
```

## Encounter Design

### Level 5: The Bone Colossus

- Slow, durable melee boss.
- Telegraphs and executes long charges.
- Periodically stomps, launching a radial burst of bone projectiles.
- Establishes the milestone-boss pattern without overwhelming early builds.

### Level 10: The Cinder Wyrm

- Keeps medium range rather than only chasing.
- Fires aimed fans of fire projectiles.
- Summons a small number of imps during the fight.
- Rewards lateral movement and target prioritization.

### Level 15: The Mirror Witch

- Blinks to safe floor positions around the active target.
- Fires dark mirrored spreads.
- Summons spectral doubles represented by ghosts or mages.
- Rewards quickly reacquiring the boss after teleports.

### Level 20: The Storm Titan

- Large, durable area-control boss.
- Fires radial lightning volleys and aimed lightning pressure.
- Calls gargoyle reinforcements at controlled intervals.
- Forces movement while managing durable adds.

### Level 25: Sabbra Ascendant

- Largest sprite, highest health, and final campaign encounter.
- Phase 1: dark projectile fans and spacing.
- Phase 2: summons undead and teleports.
- Phase 3: storm volleys and aggressive pursuit.
- Phase 4: enraged repeated charges at low health.
- Defeat grants the existing victory soul bonus and opens score banking or endless descent.

## Progression Rules

- Normal milestone bosses spawn only on levels 5, 10, 15, 20, and 25.
- Levels 5–20 use `boss:true`; level 25 additionally uses `final:true`.
- Health, damage, and action cadence increase by milestone.
- Ordinary enemy spawning continues, but each boss caps its own reinforcements to prevent runaway enemy counts.
- The `noboss` assist skips levels 5–20. On level 25, collecting the grail completes the campaign without spawning the final boss, so assisted campaigns remain finishable.
- Boss state is ordinary serializable enemy data, so existing internet snapshots mirror it without protocol changes.
- Boss-rush mode remains separate and retains its current alternating arena bosses unless explicitly expanded later.

## Testing Strategy

- Add a focused probe that builds levels 1–25 and asserts bosses exist only on milestone levels.
- Assert every milestone has a unique `bossKind`, name, increasing health, and level-25 `final` status.
- Exercise enough frames to observe each signature mechanic (projectile burst, reinforcement, teleport, or charge).
- Verify co-op targeting does not throw and internet snapshot serialization retains boss fields.
- Verify killing levels 5–20 does not win, killing level 25 does win, and endless descent remains available.
- Verify the `noboss` path can complete level 25 through the grail.
- Run all existing probes to protect generation, combat, co-op, snapshots, and legacy boss behavior.

## Boundaries

- Always: preserve deterministic seeded tests; cap summons; use existing projectile/status systems; keep browser and Node probes green.
- Ask first: add dependencies, alter the relay protocol, replace boss-rush mode, or redesign the procedural map.
- Never: make clients simulate internet boss AI independently; remove existing accessibility assists; disable failing tests.

## Success Criteria

- Exactly five normal-campaign milestone bosses appear at levels 5/10/15/20/25.
- Each boss has a visually and mechanically distinct identity.
- Later bosses have strictly increasing base health and threat.
- Level 25 is the only normal boss whose defeat triggers campaign victory.
- Solo, local co-op, and internet snapshot behavior remain valid.
- The full game and relay suites pass with no skipped tests.

## Door Combat Regression — 2026-11-16

- [x] Melee strikes and Paladin shockwaves cannot damage enemies through solid geometry or closed doors.
- [x] Wizard bolts continue to stop at solid tiles.
- [x] Bombs open regular doors in their blast radius; locked doors remain closed and block blast damage.
- Verification: `node tests/doorcombatprobe.js` and `bash tests/run_all.sh` passed.
- Published: `https://erickorth.com/teltnaug/`; public page returned HTTP 200 and its HTML checksum matched local and production files.
- Production backup: `/var/www/html/teltnaug/index.html.bak-door-combat-20261116T164103Z`.
- Asset backup: `/var/www/html/teltnaug/assets.bak-door-combat-20261116T164103Z.tar.gz`.

## Open Questions

- None blocking. Boss-rush expansion is intentionally outside this feature.
