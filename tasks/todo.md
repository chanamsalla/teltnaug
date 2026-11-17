# Milestone Boss Campaign Tasks

- [x] Task 1: Define and spawn milestone bosses
  - Acceptance: Bosses appear only at 5/10/15/20/25 with unique identities, increasing health, and finality only at 25.
  - Verify: `node tests/milestonebossprobe.js`
  - Files: `teltnaug.html`, `tests/milestonebossprobe.js`, `tests/run_all.sh`

- [x] Task 2: Add distinct boss mechanics
  - Acceptance: Each boss demonstrates its specified signature attack or summon under deterministic frames.
  - Verify: `node tests/milestonebossprobe.js && node tests/bossprobe.js`
  - Files: `teltnaug.html`, `tests/milestonebossprobe.js`

- [x] Task 3: Complete final victory and assist behavior
  - Acceptance: Level-25 boss death wins; earlier deaths do not; `noboss` campaigns remain finishable; endless descent still works.
  - Verify: `node tests/milestonebossprobe.js && node tests/finalbossprobe.js`
  - Files: `teltnaug.html`, `tests/milestonebossprobe.js`, `tests/finalbossprobe.js`

- [x] Task 4: Verify full game and relay
  - Acceptance: No syntax, game-probe, relay, whitespace, or snapshot regressions.
  - Verify: `bash tests/run_all.sh && (cd server && npm test) && git diff --check`
  - Files: generated `tests/teltnaug.js`

## Current bug and feature backlog

See [`bug-backlog-plan.md`](bug-backlog-plan.md) for scope, acceptance criteria, dependencies, and release workflow.

- [ ] Task 1: Align combat hitboxes and allow melee damage at overlap. Melee overlap and monster/player body separation are published and pushed (`6bc10f0`, `bfca461`); player/monster footprint alignment and broader attack coverage remain.
- [ ] Task 2: Fix green-potion refresh behavior.
- [ ] Task 3: Ensure bomb screen shake ends.
- [ ] Task 4: Prevent host tab-out freezes and crashes.
- [ ] Task 5: Remove stray dots from an empty join-code field.
- [ ] Task 6: Make intended shop items available to player 2.
- [ ] Task 7: Keep players together after resurrection or teleport.
- [ ] Task 8: Let player 2 enter qualifying high-score initials.
- [ ] Task 9: Fix overlapping menu elements.
- [ ] Task 10: Slow animation playback slightly without changing simulation speed.
- [ ] Task 11: Define and implement the first-boss key drop.
- [ ] Task 12: Define and implement boon voting.
