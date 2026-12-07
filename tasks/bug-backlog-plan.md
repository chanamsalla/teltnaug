# Teltnaug bug and feature backlog

## Workflow

Handle one gameplay change at a time. For each fix: reproduce it, add a focused regression check, implement locally, run relevant checks, publish to the server, verify the live behavior, then push the verified change to GitHub. Mark a task complete only after deployment and push succeed.

## Phase 1: Combat foundation

### Task 1: Align player and monster hitboxes; preserve melee hits on overlap
- [x] Inspect visible sprite bounds, movement collision radii, enemy contact radii, and attack reach. Hero frames are 32×32 at native scale; regular enemy frames are 96×192 drawn at 0.27×.
- [x] Tune hero radii by class to `[11, 9, 9, 8, 10]` and regular monster radii to match their typical rendered widths. Boss-specific radii remain calibrated to their enlarged art.
- [x] Ensure an enemy whose hitbox overlaps the attacking player can still be hit at close range. Deployed as a first slice; wall blocking and ordinary swing arcs remain in effect.
- [x] Add a deterministic regression for a Valkyrie hitting an overlapping enemy outside her swing arc.
- [x] Keep monsters outside living players' collision circles during movement, knockback, and recovery from an existing overlap.
- [x] Preserve contact damage when monster and player bodies touch without overlapping.
- [x] Add deterministic regressions for exact-center overlap and contact damage at the collision boundary.
- [x] Expand overlap attack coverage across all melee heroes and verify player contact damage and separation across enemy classes.
- [x] Limit melee attack reach to the visible swing radius plus monster radius; each melee class now misses a stationary monster at 50 px.
- **Published slice:** commit `6bc10f0` at `https://erickorth.com/teltnaug/`; local, server, and public HTML SHA-256: `f84df41add0ea12a24098c7ee64b0725053116ec90044877be32827f9177e1d9`. Backup: `index.html.bak-hitbox-20261117T0141Z`.
- **Published body-collision fix:** commit `bfca461` at `https://erickorth.com/teltnaug/`; local, server, and public HTML SHA-256: `5e259666f5686fb816f3e553371e3e185fcd2b9674a151986f6ffc0192beb7d4`. Backup: `index.html.bak-body-collision-20261117T0206Z`.
- **Published radius alignment:** commit `a47396d` at `https://erickorth.com/teltnaug/`; local, server, and public HTML SHA-256: `ab7a6b67823d563d584fd3ea7611cabed6be7483de481b77ef22fca963b29266`. Backup: `index.html.bak-hitbox-radii-20261117T0230Z`.
- **Published reach correction:** deployed 2026-11-17; local/server HTML SHA-256 `dd1d10b6c319783a7033f09886557e30f2e0216f96470b04b14c1b60f6dafda7`. Backup: `index.html.bak-melee-range-20261117T133445Z`. The focused 50 px regression and full game suite pass.
- **Dependencies:** None.

## Phase 2: Gameplay and runtime bugs

### Task 2: Green potion refresh
- [x] Confirm the green gem is Ring of Regen and collecting another refreshes `regenT` to 10 seconds.
- [x] Focused regression probe confirms healing continues after a second pickup near timer expiration; no code change was needed.
- **Dependencies:** None.

### Task 3: Bomb screen shake ends
- [x] Reproduced shake persisting while hit stop was active: `update()` returned before reducing the shake timer.
- [x] Decay shake before the hit-stop early return so it settles during pauses and hit stop.
- [x] Added `tests/shakeprobe.js`; verified the probe fails against committed code and passes with the fix.
- **Published:** `https://erickorth.com/teltnaug/`, deployed 2026-11-17; local/server/public HTML SHA-256 `280c9f1e0403a8354faadd727b075bd1762782872e4b1ade80f56113180db79b`.
- **GitHub:** `829da92` pushed to `origin/main` (`git@github.com:chanamsalla/teltnaug.git`).
- **Backup:** `index.html.bak-screen-shake-20261117T024525Z`.
- **Verification:** Focused shake probe and relay suite pass. Full game suite has one pre-existing flaky Sabbra phase-three probe (`shots=`); it also failed against the committed baseline during comparison. *(Resolved 2026-11-19 — off-map drift + probe timing fixed; `milestonebossprobe.js` 400/400 green, see CHANGELOG.)*
- **Dependencies:** None.

### Task 4: Host tab-out stability
- [x] Reproduced the missing visibility behavior with `tests/hosttabprobe.js` (the probe failed before the fix).
- [x] Pause solo and host gameplay on tab hide; clear held keyboard/network input and reset the frame clock on return. Preserve any manual pause that was already active.
- [x] Send host pause/resume messages so the online guest sees the same paused state; the guest does not auto-resume independently.
- [x] Regression probe covers hidden simulation freeze, pause/resume messages, guest handling, cleared movement, and preservation of manual pause.
- **Published:** `https://erickorth.com/teltnaug/`, deployed 2026-11-17; local/server/public HTML SHA-256 `0b1fb27753597d7b9f8f786e5513a0af7930713cab7a8ef20186d573daad6836`.
- **GitHub:** `c2759ad` pushed to `origin/main` (`git@github.com:chanamsalla/teltnaug.git`).
- **Backup:** `index.html.bak-host-tab-20261117T030713Z`.
- **Verification:** `tests/hosttabprobe.js` passes; relay suite passes (7/7). Full game suite still hits the pre-existing intermittent Sabbra phase-three probe (`shots=`), previously observed against baseline code.
- **Dependencies:** None.

## Phase 3: Co-op behavior

### Task 5: Join-code placeholder
- [x] Keep the empty join field blank; remove the dotted placeholder.
- [x] Added `tests/joincodeprobe.js` covering empty display, uppercase typing, spacing, backspace editing, and clearing.
- **Published:** `https://erickorth.com/teltnaug/`, deployed 2026-11-17; local/server/public HTML SHA-256 `45eed4196105794fb83e84d855a57ad3fd9d955b5bd638da695a15d76ffb0905`.
- **GitHub:** `5d5b38a` pushed to `origin/main` (`git@github.com:chanamsalla/teltnaug.git`).
- **Backup:** `index.html.bak-join-code-20261117T031109Z`.
- **Verification:** Join-code probe passes; relay suite passes (7/7). Full game suite retains the pre-existing intermittent Sabbra phase-three probe failure (`shots=`).
- **Dependencies:** None.

### Task 6: Player 2 shop items
- [x] Ensure player 2 can see and select the shop items intended for their player, both locally and as the online guest.
- [x] Ensure selecting or buying an item cannot duplicate team purchases; the host validates guest requests against shared stock and gold.
- [x] Add regression coverage for guest snapshot visibility, guest requests, host-authoritative purchase validation, and local P2 selection.
- **Published:** `https://erickorth.com/teltnaug/`, deployed 2026-11-17; local/server/public HTML SHA-256 `be3cb9b5aaddc7b89a49cc08169aa24cecc0370c5107b998c96fa461bc745594`; HTTPS returned 200.
- **GitHub:** `fe2f158` pushed to `origin/main` (`git@github.com:chanamsalla/teltnaug.git`).
- **Backup:** `index.html.bak-player2-shop-20261117T032839Z`.
- **Verification:** focused co-op shop probe passes; complete suite passes except the pre-existing intermittent Sabbra phase-three probe failure (`shots=`); relay suite passes.
- **Dependencies:** None.

### Task 7: Resurrection and teleport grouping
- [x] Reproduce the 34 px separation after resurrection and dead teammates left behind by teleport.
- [x] Place revived players at a nearby safe, non-overlapping location; teleport the entire party, including dead players, to nearby safe positions.
- [x] Add deterministic coverage for resurrection grouping and teleporting a dead teammate.
- **Published:** `https://erickorth.com/teltnaug/`, deployed 2026-11-17; local/server HTML SHA-256 `6f3d8c4326f8cbaabc6481175d14fd730964cf6a777323db08ddc56b09e4d6f1`; manifest returns HTTP 200.
- **Backup:** `index.html.bak-regroup-spacing-20261117T135559Z`.
- **Verification:** Co-op and room probes pass; full suite retains the intermittent Sabbra phase-three failure (`shots=`).
- **Dependencies:** Task 1, if shared collision placement helpers are changed.

### Task 8: Player 2 high-score initials
- [x] Allow local co-op player 2 to enter initials when their score qualifies.
- [x] Preserve player 1’s score and initials flow; online co-op keeps its existing shared-name behavior.
- [x] Add regression coverage proving both players’ qualifying score rows retain their own initials and partner class.
- **Published:** `https://erickorth.com/teltnaug/`, deployed 2026-11-17; local/server HTML SHA-256 `bc15ea1407214c83bbc426872b1112cdad486c446f29a5fb8d83e247ae6d4f1e`; HTTPS returned 200.
- **Backup:** `index.html.bak-p2-initials-20261117T1410Z`.
- **Verification:** Full game suite and relay suite pass.
- **Dependencies:** None.
- **Dependencies:** None.

## Phase 4: Presentation

### Task 9: Menu overlap
- [x] Reproduce the title control/help prompt collision and clipped daily score summary; verify that the 960×624 canvas scales uniformly to fit smaller browser viewports.
- [x] Reflowed title class rows and lower prompts so text stays inside the canvas without collisions.
- [x] Added bounds and overlap regression checks for title states, options, online co-op/class selection, and solo/co-op score entry.
- **Published:** `https://erickorth.com/teltnaug/`, deployed 2026-11-17; local/server/public HTML SHA-256 `7c0fc96c07c7eb94336b35246e5c98c24a5f32ceabd274826b6dc51db7c34283`; HTTPS returned 200.
- **Backup:** `index.html.bak-menu-layout-20261117T1453Z`.
- **Verification:** Menu layout probe and relay suite pass. Full suite intermittently fails the existing Sabbra phase-three `shots=` check; isolated milestone probe passes.
- **Dependencies:** None.

### Task 10: Slow animation playback slightly
- [x] Identify wall-clock sprite frame timing: hero walk/idle at 110/320 ms and monster idle/move at 180 ms.
- [x] Slow sprite playback by about 20% while leaving simulation updates, combat attack timing, and immediate hurt/attack rows unchanged.
- [x] Add regression checks for hero and co-op hero synchronization, monster idle cadence, immediate responses, and unchanged movement under different wall-clock animation pacing.
- **Published:** `https://erickorth.com/teltnaug/`, deployed 2026-11-17; local/server/public HTML SHA-256 `38e092acbc6d278b5b9664b5052b452a49030e18a4713e68ca1879a72cdd2417`; HTTPS returned 200.
- **Backup:** `index.html.bak-slower-animation-20261117T1507Z`.
- **Verification:** Animation/art and relay tests pass. Full suite intermittently fails the existing Sabbra phase-three `shots=` check; isolated milestone probe passes.
- **Dependencies:** None.

## Phase 5: Feature ideas

### Task 11: Boon voting — CLOSED (won't fix)
- Decision 2026-11-18: dropped. With a maximum of two players, a "vote" can only agree (redundant confirmation, added latency) or deadlock (which needs a tiebreak rule anyway). Voting only pays off at 3+ participants. Current behavior stands: the host picks the team boon; the guest keeps its own level-up picks (host-validated, Task 6 pattern).
- If online groups ever grow past 2, revisit as a party-scale feature rather than retro-fitting this spec.

## Release checkpoints

- After each task, run its focused regression check and relevant existing probes.
- Before publishing, run the project suite and relay checks; investigate any failure against the current baseline.
- Publish one verified task at a time, smoke-test the live game, then push the deployed commit to `origin/main`.
- Record each live URL, commit, and verification result beside the completed task in `tasks/todo.md`.

## Open details to resolve during implementation

- Confirm the exact refresh behavior expected from the green potion from its current implementation and UI.
- Player 2 shop coverage includes local co-op and the online guest; clarify separately whether high-score initials should support both.
- Define boon voting and tie/timeout behavior before implementing that feature.

## Input (gamepad) backlog

- ~~**Menus unreachable with a controller**~~ **FIXED 2026-12-07** (sha `2772cf1059043be6a15a6e2d9156c3ab9108f0dd0ed1d5a18ed5009a03e8413b`): A-on-title sent the legacy scores hotkey instead of activating the focused item (console dead end); opts/entry were pad-dead; no gamepad cancel in menus. Now A=SPACE on title / Enter in other menus, B=Escape in menus, d-pad navigates title+opts+entry; `padEdge` edges computed once per frame (fixes latent B-eaten-by-X short-circuit before B could double as cancel). Regression: testpad §8–§12 + titleprobe §J.
- **Single-pad only**: `pollGamepad` reads the first connected pad; a second controller (local co-op P2 or guest) is not mapped — P2 remains keyboard/touch. Needs its own reproduce + regression if picked up.
- **Class digits in co-op p2pick** (`pendingP2` + Enter flow) are keyboard-only by design; a pad path for P2 class pick would follow the single-pad work above.

## Cosmetic backlog

- ~~**Merchant touch chrome overlap**~~ **FIXED 2026-12-07** (build 5, sha `cd0d625a6f73dcaae28f9f3bfd4803b715a16fdbda0ffa3464a46fd9558b466d`): the `TAP AN ITEM TO BUY` (merchant) and `TAP A ROW TO CHANGE IT` (opts) hints were drawn at `VH-14`=562, inside the `× BACK` chip box (558..602). Hints moved: merchant → y=620 (below the chip; live pixel scan: border row 602, glyphs 606..619, 3px clear, 5px off canvas bottom), opts → y=536 (between the last option row 514 and the chip top 558). Regression: touchprobe §27 (fillText capture + glyph-box clearance, estimate calibrated against the live-canvas pixel scan); pre-existing opts note/help collisions below are NOT covered by it.
- **Opts screen: note + help lines collide with the BACK chip** (found 2026-12-07, live pixel scan of build 5): the reddish note line (`assists flag your hiscore…`, baseline 580, glyphs ~567..584) runs behind the chip's translucent fill — its middle (~x 330..630) is dimmed/hidden; and the keyboard help line (`UP/DOWN select ENTER change…`, baseline 610, glyphs ~597..610) is cut by the chip's bottom border (rows 601..602 cross the glyph tops). Needs a touch-aware `drawOpts` (e.g. on touch: drop the keyboard-only help line, move the note above the chip, keep the §27-style hint placement) — own change with its own reproduce + regression; then re-run touchprobe §20 + menulayoutprobe.
