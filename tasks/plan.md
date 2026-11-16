# Implementation Plan: Milestone Boss Campaign

## Overview

Replace the normal campaign's generic level-3 cadence and level-9 finale with five data-driven milestone encounters through level 25. Build this in tested vertical slices: progression contract, distinct AI mechanics, visuals/victory, then complete regression verification.

## Architecture Decisions

- Use one `BOSS_DEFS` table and a `bossKind` discriminator so spawn, AI, rendering, and tests share stable identities.
- Keep boss state inside enemy objects so the existing JSON snapshot path carries it automatically.
- Keep boss-rush behavior separate to avoid changing an unrelated mode.
- Reuse current projectile, reinforcement, floater, sound, and particle systems.

## Task List

### Phase 1: Progression foundation

- [x] Add failing milestone spawn/scaling/finality tests.
- [x] Add boss definitions and milestone-only campaign spawning.
- [x] Preserve a finishable `noboss` level-25 path.

### Checkpoint: Progression

- [x] Focused milestone probe passes.
- [x] Existing generation and final-boss probes pass.

### Phase 2: Distinct encounters

- [x] Implement Bone Colossus charge and stomp burst.
- [x] Implement Cinder Wyrm fire fan and capped imp summons.
- [x] Implement Mirror Witch blink, dark spread, and capped doubles.
- [x] Implement Storm Titan lightning pressure and capped gargoyles.
- [x] Implement Sabbra Ascendant's four health phases.

### Checkpoint: Mechanics

- [x] Every signature-mechanic assertion passes deterministically.
- [x] Combat probes run without frame errors.

### Phase 3: Presentation and completion

- [x] Give each boss distinct color, scale, health-bar name, and effects.
- [x] Move victory copy and trigger to level 25.
- [x] Verify score banking and endless descent.

### Checkpoint: Complete

- [x] `bash tests/run_all.sh` passes.
- [x] `(cd server && npm test)` passes.
- [x] `git diff --check` passes.

## Risks and Mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| Summons inflate enemy counts | Performance and unfair fights | Per-boss summon cooldowns and hard type/count caps |
| Random mechanics make tests flaky | Unreliable verification | Seed RNG and assert state transitions/counters |
| Final-boss changes break legacy tests | Regression noise | Update expectations only where campaign semantics intentionally changed |
| Internet co-op diverges | Broken remote play | Keep all AI host-side and verify snapshot fields |
| Level-25 duration is excessive | Player fatigue | Scale health strongly but retain clear damage windows and phase cadence |

## Open Questions

- None blocking under the approved spec.
