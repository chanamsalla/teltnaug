# Milestone Boss Campaign Tasks

- [x] Task 1: Define and spawn milestone bosses
  - Acceptance: Bosses appear only at 5/10/15/20/25 with unique identities, increasing health, and finality only at 25.
  - Verify: `node tests/milestonebossprobe.js`
  - Files: `gauntlet.html`, `tests/milestonebossprobe.js`, `tests/run_all.sh`

- [x] Task 2: Add distinct boss mechanics
  - Acceptance: Each boss demonstrates its specified signature attack or summon under deterministic frames.
  - Verify: `node tests/milestonebossprobe.js && node tests/bossprobe.js`
  - Files: `gauntlet.html`, `tests/milestonebossprobe.js`

- [x] Task 3: Complete final victory and assist behavior
  - Acceptance: Level-25 boss death wins; earlier deaths do not; `noboss` campaigns remain finishable; endless descent still works.
  - Verify: `node tests/milestonebossprobe.js && node tests/finalbossprobe.js`
  - Files: `gauntlet.html`, `tests/milestonebossprobe.js`, `tests/finalbossprobe.js`

- [x] Task 4: Verify full game and relay
  - Acceptance: No syntax, game-probe, relay, whitespace, or snapshot regressions.
  - Verify: `bash tests/run_all.sh && (cd server && npm test) && git diff --check`
  - Files: generated `tests/gauntlet.js`
