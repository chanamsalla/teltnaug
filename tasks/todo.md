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

- [x] Task 1: Align combat hitboxes and allow melee damage at overlap. Melee overlap, player/monster body separation, and measured radius alignment are published and pushed (`6bc10f0`, `bfca461`, `a47396d`).
- [x] Task 2: Confirm green-potion refresh behavior. The green gem is Ring of Regen; a second pickup refreshes its 10-second regeneration timer (focused probe passed; no code change needed).
- [x] Task 3: Ensure bomb screen shake ends. Shake now decays during hit stop and pause; deployed at `https://erickorth.com/teltnaug/` and pushed as `829da92` (local/server/public SHA-256 `280c9f1e0403a8354faadd727b075bd1762782872e4b1ade80f56113180db79b`).
- [x] Task 4: Prevent host tab-out freezes and crashes. Hiding the host tab pauses the shared game and informs the guest; returning resets the frame clock and resumes only if the pause was automatic. Published at `https://erickorth.com/teltnaug/`, pushed as `c2759ad` (local/server/public SHA-256 `0b1fb27753597d7b9f8f786e5513a0af7930713cab7a8ef20186d573daad6836`); regression probe and relay tests pass.
- [x] Task 5: Remove stray dots from an empty join-code field. Empty field now renders blank; typing/backspace display and clear the code cleanly. Published at `https://erickorth.com/teltnaug/`, pushed as `5d5b38a` (local/server/public SHA-256 `45eed4196105794fb83e84d855a57ad3fd9d955b5bd638da695a15d76ffb0905`); focused probe and relay tests pass.
- [x] Task 6: Make intended shop items available to player 2 in local co-op and online guest play. Published at `https://erickorth.com/teltnaug/`, deployed 2026-11-17 (SHA-256 `be3cb9b5aaddc7b89a49cc08169aa24cecc0370c5107b998c96fa461bc745594`); focused co-op shop probe and relay tests pass. Full suite retains the pre-existing intermittent Sabbra phase-three failure (`shots=`). Backup: `index.html.bak-player2-shop-20261117T032839Z`. GitHub commit `fe2f158` pushed to `origin/main`.
- [x] Task 7: Keep players together after resurrection or teleport. Deployed 2026-11-17; focused co-op and room probes pass. Full suite retains the intermittent Sabbra phase-three failure (`shots=`).
- [x] Task 8: Let local co-op player 2 enter qualifying high-score initials. Published at `https://erickorth.com/teltnaug/`, deployed 2026-11-17 (local/server HTML SHA-256 `bc15ea1407214c83bbc426872b1112cdad486c446f29a5fb8d83e247ae6d4f1e`); full suite and relay tests pass. Backup: `index.html.bak-p2-initials-20261117T1410Z`. Online co-op retains its current shared-name flow.
- [x] Task 9: Fix overlapping title-screen prompts and clipped daily summary; options, co-op, and score-entry screens have geometry regression coverage. Published at `https://erickorth.com/teltnaug/`, deployed 2026-11-17 (local/server/public HTML SHA-256 `7c0fc96c07c7eb94336b35246e5c98c24a5f32ceabd274826b6dc51db7c34283`); public HTTPS returned 200. Backup: `index.html.bak-menu-layout-20261117T1453Z`. Menu probe and relay tests pass; the full suite intermittently reports the pre-existing Sabbra phase-three `shots=` failure, while the isolated milestone probe passes.
- [x] Task 10: Slow hero and monster sprite playback by about 20% without changing simulation speed. Published at `https://erickorth.com/teltnaug/`, deployed 2026-11-17 (local/server/public HTML SHA-256 `38e092acbc6d278b5b9664b5052b452a49030e18a4713e68ca1879a72cdd2417`); public HTTPS returned 200. Backup: `index.html.bak-slower-animation-20261117T1507Z`. Animation/art and relay probes pass; full suite intermittently reports the existing Sabbra phase-three `shots=` failure, while its isolated probe passes.
- [x] Task 11: ~~Define and implement boon voting.~~ Closed won't-fix 2026-11-18: 2-player votes only agree or deadlock; host-picks stands.
