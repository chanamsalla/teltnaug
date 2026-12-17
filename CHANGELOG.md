# Changelog

## 2026-12-17 — v0.5.0: review should-fixes (SF-1..SF-4) + nits, on top of P1/P1-4/P2 + QA harness

Release task t_d05aec02. Merges `fix/review-should-fixes` (t_dbd4925c, off `qa/test-harness` @ 4c36286) into local `main` @ 6da1d08, which already carried P1 core features, the P1-4 second gamepad, the P2 polish set, the QA test harness, and the independent review record (`docs/REVIEW.md`, t_86765af3). Version **0.4.0 → 0.5.0** (`GAME_CFG.version` in `teltnaug.html` + root `package.json` + `tests/e2e/package.json`/lock mirror it). This entry details the review fixes; the P1-4 / P2 / QA work below already has its own entries.

### Fixed (review should-fixes, docs/REVIEW.md)
- **SF-1 — stale `NET.peerV`/`NET.greeted` after `netLeave()` (regression, reproduced).** `netClose()` now clears peer state on **every** exit path (quit/leave/reconnect), matching `netDown()`. A stale `peerV` made every later **solo** run's pause menu show the online 2-row variant (no RESTART RUN) until reload. `pauseprobe` case 5 no longer manually zeroes `peerV` after the quit (the manual reset masked the bug): it asserts the quit path clears peer state itself, then starts a fresh solo run and asserts the full 3-row menu returns.
- **SF-2 — crash overlay unreachable for errors thrown before `draw()`.** `frame()` wrapped every stage in ONE `try/catch`, so an error in a pre-draw stage (`pollGamepad`/`musicTick`/`update`/`netTick`) skipped `draw()` and the P1-6 crash screen never painted — a silent frozen canvas, the exact failure P1-6 replaces. Each stage now runs under its own `frameStage()` guard; streak/threshold logic unchanged, and a fully clean frame still resets the streak. `crashsurfaceprobe` gains case 6: a pad without `.axes` makes `pollGamepad` throw every frame while `update`/`draw` stay healthy — asserts the crash state escalates **and** the crash screen paints (fillText spy).
- **SF-3 — service worker did not intercept navigations; offline play failed at the canonical live URL.** The fetch handler only answered `CACHEABLE` extension paths, so the directory navigation `https://erickorth.com/teltnaug/` was never intercepted — an offline reload there failed with `ERR_INTERNET_DISCONNECTED` (reviewer confirmed on real Chromium; E2E passed only because it navigated to `/teltnaug.html` directly). P2-5's "offline play after one visit" acceptance was therefore not met at the deployed URL. `fetch()` now handles `mode==='navigate'` **before** the `CACHEABLE` guard (network-first, caching the ok response, falling back to the exact cached navigation then the precached `./index.html`); `SHELL` precaches `./index.html` alongside `./teltnaug.html`; **CACHE `teltnaug-v1` → `teltnaug-v2`** so clients pick up the new handler + entry. New top-level `index.html` is a **byte copy** of `teltnaug.html` (the live host serves the game at the directory URL via it); `run_all.sh` and `build.sh` gate on this invariant (`cmp`) so the precached navigation fallback can never drift.
- **SF-4 — `build.sh` wrote a `SHA256SUMS` that can never verify.** The redirect created `SHA256SUMS` before `find . -type f` enumerated it, so the file hashed its own empty-file entry and `sha256sum -c` **always** reported `./SHA256SUMS: FAILED` — the deploy-verification artifact was broken by construction. `SHA256SUMS*` is now excluded from the enumeration and staged through `SHA256SUMS.tmp` + `mv` (the tmp suffix matters — the redirect creates it before `find` runs too; same race one name over). `build.sh` also bundles the new `index.html` into `dist/`. **Acceptance met: `cd dist && sha256sum -c SHA256SUMS` exits 0 with zero FAILED lines (38/38 OK).**

### Fixed (review nits)
- **N-1 — crash screen reported the cumulative error count as "in a row".** The "N frame errors in a row" line now reports the **streak** (`__gErrStreak`), not the cumulative `__gErr` — a 47-error session with a 10-frame streak used to read "47 in a row".
- **N-6 — version metadata drift.** `tests/e2e/package-lock.json` 0.3.0 → 0.4.0 to match `tests/e2e/package.json` (and now 0.5.0 with this release); dependency pins untouched.

### In this release (previously landed, see their own entries)
- **P1-4 — second gamepad for local co-op** (t_ae652f75): pad[1] drives P2 end to end, pad-navigable P2 class select, per-pad edge memory, `rndSpot()` solid-tile fix (grail-on-door soft-lock).
- **P2 polish** (t_0a74dec7): audio mixer, custom `?seed=`, first-run tutorial, opts bottom-chrome, PWA/offline, Playwright E2E, packaging, haptics.
- **QA test harness** (t_599c92c0): state-machine transition probe (53 checks), save/load corruption probe (41 checks incl. child-process boot + legacy migration + dead-storage fallback), hardened smoke test, `docs/PLAYTEST.md` 16-item manual checklist.
- **Review record** (t_86765af3): independent review of the P1+P2+QA change set (`docs/REVIEW.md`) + live publish verification.

### Tests
Each fix was **mutation-verified** (reverting it fails its new assertion; the SF-3 mutant reproduced the reviewer's exact `ERR_INTERNET_DISCONNECTED`). On the merge result: full suite **78/78 exit 0** (SF fixes extend the existing `crashsurf`/`pause`/`net`/`smoke` probes rather than adding suites), relay **7/7**, Playwright E2E **11/11** incl. the new **offline directory-URL** case on cached chromium-1217, `scripts/build.sh` exit 0 with `sha256sum -c` **38/38 OK, zero FAILED**.

## 2026-12-17 — P2 polish: mixer, seeds, first-run tutorial, opts layout, PWA, E2E + packaging

Implements the P2 list from `docs/GAME_PLAN.md` (task t_0a74dec7) plus the onboarding/differentiator rows from the feature benchmarks. Branch `feat/p2-polish`, one commit per feature area; suite grew to **75 probes** (all green) and gains a real-browser Playwright E2E lane. Version 0.3.0 → 0.4.0.

### Added
- **Audio mixer (P2-3)** — two new Options rows, **MUSIC VOLUME** and **SFX VOLUME** (0/25/50/75/100 %, persisted through the cycle-row whitelist like every other row — the 2026-12-05 persistence bug class is closed by construction). `beep()` grew a channel parameter; each channel's gain is multiplied at `setValueAtTime`, and a 0 % channel allocates **no oscillator at all** (truly silent, zero cost). The music sequencer rides the `music` channel; everything else is `sfx`; mute still short-circuits before all of it. `SND.start` — a four-note run-start fanfare — rides the existing SFX relay wrapper, so guests hear it through the normal snapshot queue with no netcode change.
- **Custom seeds (P2-4)** — `?seed=` boot param: numeric (`?seed=4242`) or arbitrary text (FNV-1a hashed to a uint32). A seeded run replays the **exact same level 1** — pinned by a deterministic-replay probe (same seed → identical map hash; different seed → different map). Daily mode keeps precedence (Task 24 semantics). The seed is printed on the title (when one is armed), the GAME OVER and WIN screens, and rides the existing `G.runSeed` through both `G`-replacing rebuild paths (`buildLevel`, `buildRushWave`).
- **First-run tutorial (P2-6)** — the genre's documented onboarding gap (Gungeon-style completion loss): the first solo run opens with a **HOW TO PLAY** overlay — real bound keys, the door→key→grail objective loop, the life-drain warning — with the world **frozen** (`G.paused`) so the drain can't eat the reading time. Any key, tap, or pad button dismisses it (pad edges are consumed — no double-fire); `OPTS.tutorialSeen` persists the skip forever through the boolean whitelist. Online host/guest runs never see it (the room prompts are the onboarding there); boss rush gets the same contract. Headless suites model experienced players via a documented `TELTNAUG_NO_TUTORIAL` escape hatch that `run_all.sh` sets (browsers never set it; `tutorialprobe.js` clears it to exercise the real path).
- **PWA / offline play (P2-5)** — `manifest.webmanifest` (fullscreen landscape, generated gem icons — `scripts/gen-icons.mjs`, a zero-dependency PNG encoder on `node:zlib`), and a minimal **cache-first service worker** (`sw.js`) that precaches the shell + art so the game loads with **zero network after one online visit**. Registration is http(s)-only and failure-silent — an enhancement, never a gate. Install-precaching is per-entry (one missing asset can't wedge install — caught live in the E2E lane).
- **Playwright E2E (P2-7)** — `tests/e2e/e2e.mjs`: the **real shipped page** in headless Chromium (no DOM stubs): loads and paints, class pick starts a run, **zero console/page errors across 10 s of play**, manifest + icons serve, service worker activates, shell precaches, and the page **still loads and paints offline** (`ctx.setOffline(true)` + reload). Built-in zero-dependency static server; browser resolution falls back through `$TELTNAUG_E2E_CHROME` → Playwright's registry → any cached `ms-playwright` build → system chrome. Runs nightly + on `v*` tags + manual dispatch via `.github/workflows/e2e.yml`; locally `npm run test:e2e`.
- **Packaging** — `scripts/build.sh` (`npm run build`): syntax-gates the shipped JS, bundles the deployable artifact tree into `dist/` (page + PWA shell + all art), and writes `SHA256SUMS` for byte-for-byte deploy verification.
- **Gamepad haptics (P2-8)** — guarded `dual-rumble` pulses where the pad supports them: a strong hit-rumble when a hero takes damage, light telegraph pulses when a boss skill or charge countdown crosses into the sub-half-second windup window (same window the sprite frames and amber charge-arrow use — one uniform scan covers all five milestone bosses, each countdown checked independently). Mute does not silence haptics; unsupported pads are a silent no-op that can never throw into the frame.

### Fixed
- **Options screen bottom chrome (P2-1)** — the 2026-12-07 backlog item, now live again because the two mixer rows pushed the note/help lines into the BACK chip's box. `drawOpts` is touch-aware and anchored to the **last row** instead of the row count: the note sits just below it (clears rows and chip), touch drops the keyboard-only help and uses the tap hint **below the chip** (the proven merchant pattern, y=620), keyboard keeps its help line. The chip gate is `menuTouchShown()` — the same predicate `drawTouch` uses, so hint and chip can never disagree.

### Tests
- **mixerprobe** (new, 18 checks): row wiring + cycle steps, percent→gain mapping at every step, 0 % allocates no oscillator, music/sfx independence, mute precedence, persistence + invalid-value fallback, run-start fanfare audible through `__sndTap`.
- **seedprobe** (new, 13 checks): `?seed=` boot parse, FNV-1a stability, deterministic level-1 replay (FNV map hash), daily precedence, seed printing on over/win/title, random runs print none.
- **tutorialprobe** (new, 20 checks): first-run overlay up + world frozen, real bindings rendered, dismiss via key/tap/pad, `tutorialSeen` persistence, second-run skip, online + rush contracts, self-heal on forced state change.
- **touchprobe §28** (new): opts bottom-chrome geometry in both modes — note clears the chip box in touch mode, keyboard help suppressed on touch / shown on keyboard, tap hint below the chip, no text overlap.
- **hapticsprobe** (new, 11 checks): hit rumble magnitudes, invuln-window silence, fan-out to every connected pad, boss skill/charge telegraph crossings (independent, one pulse per crossing), and no-actuator/missing-API silence. Full suite **75/75 exit 0**; E2E **10/10** on real Chromium (cached build 1217 fallback).

## 2026-12-17 — Second gamepad for local co-op (P1-4)

Task t_ae652f75 — the last deferred P1 item from the task 5a9e1d7 roadmap: couch co-op P2 was keyboard-only (`J/K/I/L` + `U` + `O`). A second connected gamepad now drives P2 end to end, and the P2 class-select screen is fully pad-navigable. Branch `feat/p1-second-gamepad`, one commit per feature area; single-file HTML, zero new dependencies.

### Added
- **pad[1] → P2 (local couch co-op only)** — `pollGamepad()` now enumerates every connected pad (`pollPads()`): P1 = the first connected pad (byte-identical handling to the old first-pad-wins read), P2 = the second. Pad[1] is inert unless local couch co-op is armed (`G.pendingP2` / `G.player2` / `G.p2pick`) — and never online: a guest's pad[0] streams its input to the host and the host's P2 is the remote guest, so a local pad[1] must not double-drive it. Pad[1] bindings are the pad twins of P2's keyboard: stick/d-pad move (0.3 deadzone, merged into the same `updatePlayer` call as `IJKL` — keyboard and pad work at the same time), **A** attack, **X/B** dash (Elf), **Start** joins as P2 (twin of ENTER in play).
- **P2 class select on pad** — the `G.p2pick` screen gets a pad path: d-pad moves a ▶ cursor (`G.p2sel`, wraps), **A** confirms, **B** cancels (twin of ESC; arming survives so P2 can retry). Keyboard `1`–`5` unchanged. The overlay now lists the five classes with the cursor mark, and the title hints (footer line + LOCAL CO-OP row) mention the pad join route.
- **Per-pad edge memory** — `padPrev`/`pad2Prev` with a shared `PAD_RESET` clear on unplug/disarm, so two pads can never eat each other's button edges; unplugging pad[1] mid-run leaves no stuck input. Touch takeover now also considers a second pad's real input.

### Fixed
- **Items could spawn inside solid tiles (pre-existing, found by the regression sweep)** — `rndSpot()` never checked tile solidity, so roughly 1 run in 100 placed an item — occasionally the level-ending **grail** — on a locked-door tile. A grail on a door tile is effectively unreachable (the pickup radius barely covers the adjacent-tile sliver): a soft-lock risk on every no-boss-assist level 25, surfacing as a rare `finalboss` probe flake (stress: 3/300 on the feature branch, 1/300 on the base branch). `rndSpot()` now skips solid tiles (doors/walls/holes); the 300-iteration stress of the failing scenario went to 0/300.

### Tests
- **twopadprobe** (new, 32 checks, registered in `run_all.sh` as `twopad`): two-pad stub — pad[1] inert while unarmed, pad[0] unchanged with pad[1] plugged in, join via pad Start, full p2pick pad navigation (cursor wrap, A confirm, B cancel, retry stays armed), stick move, both pads driving at once, deadzone, A attack + same-frame edges on both pads, elf-only dash, keyboard digit parity, guest pad[0]-only streaming, host-with-peer inertness, unplug/disarm key clearing, and clean draw of the new overlay + title hint.
- **finalbossprobe §9** hardened (test-only): the hero stands at a wall-safe offset inside the pickup radius instead of the exact grail pixel, so the win check no longer depends on item placement geometry.
- Full suite **72/72 exit 0 ×2**; relay tests 7/7. The widest regression sweep of any P1 item stayed green: testpad, touchprobe, guestpadprobe, coprobep, netprobe, loopprobe, pauseprobe, titleprobe.

## 2026-12-17 — P1 core features: pause menu, crash surface, difficulty tiers, CI + release tooling

Implements the P1 list from `docs/GAME_PLAN.md` (task t_66924d49). Branch `feat/p1-core-features`, one commit per feature area; suite grew 68 → 72 probes, all green.

### Added
- **Pause menu (P1-1)** — the pause key (`P`, rebindable) / pad Start now opens a real menu instead of a binary toggle with a text-only overlay: **Resume / Restart run / Quit to title**, identical entry point (`pauseRowAction`) for keyboard (arrows+Enter, ESC/P resume), touch (corner icon opens; rows tappable via single-source `PAUSE_GEO`; taps outside rows still resume — old contract) and gamepad (d-pad navigates, A confirms, B resumes). Restart/quit bank souls first, same as a death. `G.paused` still freezes the world exactly as before; visibility auto-pause keeps the old overlay (`G.pauseMenu=-1`). **Online runs shrink to Resume/Quit** — restart would teleport the peer's mirrored world, so quit routes through `netLeave` (peer's socket death already lands them on the title). Guests can never open it. No protocol change; NETVER stays 1.
- **Crash surface (P1-6)** — the rAF loop is freeze-proof (every frame is try/caught, `window.__gErr` banner), but persistent breakage froze the game silently behind that banner. Now `frame()` tracks a consecutive-error streak (any clean frame resets it); at `GAME_CFG.crash.errThreshold` (10) the game enters the new terminal `crash` state and draws an explicit **TELTNAUG CRASHED** screen: the error message, the count, and the reload hint (F5). `crash` is not a WORLD_STATE, so the broken world stays frozen; the glitch banner still covers transient recovery.
- **Difficulty tiers (P1-5)** — `GAME_CFG.difficulties`: **casual** (drain ×0.5, spawn cap ×0.7, interval ×1.4, boss HP ×0.75 — counts as one assist: hiscore `*` flag + 0.6×), **normal** (all ×1, byte-for-byte no-op), **brutal** (drain ×1.5, cap ×1.35, interval ×0.75, boss HP ×1.4 — no flag, no bonus). One scalar table, applied at the four existing choke points (life drain, spawn cadence, live-enemy cap, milestone-boss HP); assist toggles keep stacking on top. New persisted `DIFFICULTY` cycle row in Options (invalid saves fall back to normal); title OPTIONS row shows the current tier.
- **CI + release tooling (P1-2/P1-3, committed earlier on the branch)** — `.github/workflows/ci.yml` (game probes + relay tests, Node 22 to match the relay Dockerfile); `GAME_CFG` config module with `version` (title-screen badge, bottom-right) + `globalThis.__cfg` probe hook; root `package.json` (manifest only, zero dependencies — the game stays a single dependency-free HTML file); `scripts/deploy.sh` (relay redeploy: gates → scp → docker rebuild → public smoke).

### Fixed
- **Options screen re-geometry** — the 12th row no longer fit the old 34px pitch (note/help lines would fall off the 624px canvas). `OPTS_GEO` (y0 112, pitch 32) is now the single source for `drawOpts` **and** the `menuTap` hit test (same convention as the merchant rows); the touch BACK chip no longer collides with the note/help lines — this also clears the 2026-12-07 backlog item ("opts note line runs behind the chip fill, help line cut by the chip border").

### Tests
- **pauseprobe** (new, 27 checks): open/close via all three input paths, world freeze, wrap-around selection, restart + quit semantics (fresh level 1, same class, souls banked), online shrink + `netLeave` teardown, touch row taps + edge-resume, guest lockout, legacy overlay draw path.
- **crashsurfaceprobe** (new, 14 checks): error counting, streak reset on repair, escalation exactly at the threshold, loop liveness, frozen world, terminal-state stability.
- **diffprobe** (new, 21 checks): exact scalars at every site (drain ×0.5/×1.5, cadence ×1.4/×0.75, boss HP 420→315/588, cap 8 refuses the 9th at 8 live enemies), gentle stacking (×1.6×1.4 exact), persistence + invalid-value fallback, row cycle.
- **menulayoutprobe**: pause menu layout pinned for both row counts (bounds + overlap). **touchprobe**: opts row taps now derive coordinates from the exported `__optsGeo()` instead of hardcoding the pre-insertion index. Full suite **72/72 exit 0**.

## 2026-12-07 — Gamepad menu support: A activates, B cancels, d-pad navigates everywhere

### Fixed
- **Controller could not select menu options (Xbox/Edge report)** — the pad worked in play, but the title was a console dead end: A sent only `Enter`, which on the title is the legacy *scores* hotkey, so a controller player could never start a run or reach any title menu item; opts and initials entry were entirely pad-dead (d-pad drove the title cursor only) and menus had no cancel (B/Start were play-only dash/pause). Now: **A on the title sends SPACE** (activates the focused item — class starts a run, menus open), **A elsewhere in menus sends Enter** (confirm), **B sends Escape in every menu** (cancel/back), and **the d-pad navigates opts rows and entry slots/letters** (left/right slot, up/down letter). Keyboard paths untouched (Enter→scores, SPACE→activate, ESC→back all preserved).
- **Latent `padEdge` double-call edge-eating**: `padEdge` mutates `padPrev`, and the old dash line `(padEdge(gp,2)||padEdge(gp,1))` short-circuited — B was never polled on frames where X fired. With B now also being menu-cancel, all button edges (A/B/X/Start/bomb/d-pad 12–15) are computed exactly once per frame and consumed by gated branches; B-dash in play is unchanged.
- Pad-disconnect reset now clears d-pad indices 12–15 too (was 0/1/2/7/9).

### Tests
- testpad **§8–§12** (new): A-on-title opens the focused item; B backs out of opts; d-pad moves the opts cursor down/up; d-pad moves the entry slot right and letter up; A submits the entry; keyboard Enter/SPACE title paths preserved; A held in play stays attack input. Reproduction required two harness fixes: §7 had left the pad stub unplugged with A held (everything after was vacuously passing — stub restored before the menu sections), and `buildLevel` **replaces the `G` object** (`G=ng`), so any reference cached across `startRun` goes stale — §12 re-reads via `g()`.
- titleprobe **§J** updated: it had pinned the old behavior (A→Enter→scores); it now asserts the new semantics (A activates the focused title item, scores targeted via the `__titleItems()` hook).
- Full suite **68/68 exit 0 ×2**. Published `bak-gpadmin-20261207T190813Z`; live sha256 `2772cf1059043be6a15a6e2d9156c3ab9108f0dd0ed1d5a18ed5009a03e8413b` (228,126 B) local == server == public, HTTP 200. Verified live on the public build with a fake standard-mapping pad overriding `navigator.getGamepads`: A on title → opts opened, d-pad → opts cursor moved, B → title, title d-pad → focus moved. Real Xbox hardware over Edge is not testable from here; standard mapping (0=A, 1=B, 12–15=d-pad) is the Xbox contract, and the user's report confirms the pad is already seen in play.

## 2026-12-07 — Touch chrome fix: menu hints clear the BACK chip

### Fixed
- **`TAP AN ITEM TO BUY` / `TAP A ROW TO CHANGE IT` were drawn through the `× BACK` chip** (pre-existing; found in unlock-ladder vision QA): both hints sat at `VH-14`=562, inside the chip's box (558..602), so the chip border cut through the text on every touch device. Merchant hint moved below the chip (y=620 — live pixel scan: chip border row 602, hint glyphs 606..619, 3 px clear, 5 px off the canvas bottom); opts hint moved above the chip (y=536 — between the last option row and the chip top). Keyboard layouts untouched.
- **metaprobe's `fillText` capture stored X as Y** (test-only): the stub signature `(x,y)` dropped the text argument, so the "merchant rows stay on canvas" bounds check had been reading the X axis (every centered row = 480). Fixed to `(s,x,y)`; the check now measures real baselines (maxY=540, the footer) and still passes.

### Tests
- touchprobe **§27** (new): `fillText` capture + glyph-box clearance assertion for both hints against the chip box, with the glyph-box estimate calibrated against a live-canvas pixel scan (13 px caps run baseline−13..baseline + 1 px AA halo — the first attempt at y=616 *passed* the naive estimate yet touched the border on screen; the scan caught it, the estimate was tightened, and the hint moved to 620).
- Full suite 68/68 exit 0 ×2; metaprobe 29/29. Published `bak-hintchip-20261207T181048Z` (build 4, first pass) then `bak-hintchip2-20261207T182454Z` (build 5, final); live sha256 `cd0d625a…466d` (226,946 B) local == server == public, HTTP 200. Verified live: pixel-scanned gap on the merchant screen (3 px clear) + vision pass on merchant and opts (no touching, hint fully on-screen).
- Backlogged (pixel-scanned, own change needed): the opts screen's reddish note line (baseline 580) runs behind the chip's translucent fill and the keyboard help line (baseline 610) is cut by the chip's bottom border — needs a touch-aware `drawOpts`.

## 2026-12-07 — Unlock ladder v1: feat-gated earned unlocks

### Added
- **Three earned unlocks derived from existing achievements** — a second acquisition path in the souls economy: **DRAGONSKIN** (DRAGONSLAYER feat: burn/poison status DoT on the host's own player halved — tile poison, enemy DoT, damage and AI untouched), **SOUL BOUNTY** (EXTERMINATOR feat: +25% souls when banking gold at run end — meta-only, cannot touch hiscore boards), **CROWNED** (HOLLOW CROWN feat: cosmetic gold crown above P1's head). Earned state is **derived** from persisted `ACH` (`deriveEarned()`, idempotent) — no new save keys, no migration; old saves retro-unlock on next boot.
- **Merchant relayout** — 7 rows on single-sourced `MERCH_Y0`/`MERCH_PITCH` geometry shared by draw and touch hit-test (the old 290/54 magic numbers were duplicated and silently broke when the row count changed); badges `EARNED`/`READY`/`feat locked`/`OWNED`/price; feat rows append a `[feat: <name>]` tag — name only, since name+description measured 949 px on a 960 px canvas (full-bleed) vs 709 px name-only; footer `PRESS 1-<n>` derives from the item count.
- Feat-gated items are never purchasable (`buyUnlock` refuses any `req` item); the four purchased unlocks keep their exact behavior and `OWNED` badge.

### Fixed
- **Boot crash for players with earned unlocks** (caught in live verification of the first publish): the boot-time `deriveEarned()` beside `metaLoad()` reached `metaSet` → `NET` before `const NET` was initialized — the page rendered but never booted for anyone holding the dragon/crown feats. The boot call moved to the end of the script, and metaprobe now stubs `localStorage` with an earned-ACH save to pin the regression.

### Tests
- metaprobe **29/29**: derivation idempotence + retro-unlock, feat-purchase refusal, DoT halving measured (burn 11.52 → 5.76 over 120 frames), bounty banking (2000 g → 5 souls vs 4), crown rendering, merchant 7-row geometry asserted from captured `fillText`, dynamic hint, boot-TDZ regression.
- `coprobep` hardened (test-only): team-wipe → entry now waits up to 12 frames (P1 can land DOWNED while P2's projectile resolves a frame later) plus a legible guard replacing the TypeError crash seen in one suite-load run; 0 flakes in 20 standalone runs.
- Full suite 68/68 exit 0 ×2. Published `bak-unlockladderfit-20261207T174409Z`; live sha256 `95445b4e…9867` (226,604 B) local == server == public; verified live: seeded `{dragon,crown}` ACH → EARNED rows retro-derived on boot, crown confirmed above the player's head by vision on a fresh run, row-6 hint fits with clear margins.

## 2026-12-06 — Touch fix: on-screen initials keypad for high-score entry

- **High-score initials could not be entered on touch** (user report) — the entry screen only accepted physical keys. Added an on-screen keypad in the bottom sheet: `A-M`, `N-Z` rows plus `◀ ▶` slot pick and `✓` confirm. One geometry table (`TENTRY`) drives draw and hit-test; taps route through the existing key handler, which also gained an additive letter branch so physical typing works on this screen too. Covers all three boards (global, daily, boss rush) since they share the entry state.
- Test hardening alongside: touchprobe §23 (analog-stick easing) rewritten at the input level after three in-suite flukes from single-frame displacement; end-to-end movement coverage kept (lenient).
- Published `bak-entrykeys-20261206T031342Z`; live sha256 `e4bfca46…e591f` (223,502 B) local == server == public; verified live with real TouchEvents (tapped T, A, ✓ → "ACT" saved at rank 0) and a vision pass (no clipped/overlapping keys).

## 2026-12-06 — Touch fix: on-screen room-code keypad for co-op join

- **Touch co-op code entry impossible on phones** (user report) — the JOIN flow only accepted physical keypresses. Added an on-screen keypad in the bottom sheet: `0-9` + `←` + `✕`, `A-M`, `N-Z` (alphabetical rows — room codes are random, easier to scan than QWERTY). One geometry table drives both drawing and hit-testing; taps route through the existing `onKeyDown`, so keyboard behavior is untouched. The old CANCEL chip is replaced by the `✕` key (its box overlapped keypad row 2). Hint line switches to "tap the keys below" on touch.
- Published `bak-netjoinkeys-20261206T022145Z`; live sha256 `bc328948…14c` (221,635 B) local == server == public; verified live with real TouchEvents (typed `4CT`, backspaced to `4C`) and a vision pass (no clipped/overlapping keys).

## 2026-12-06 — Touch fix: move-speed choice persists + tiers retuned

### Fixed
- **TOUCH MOVE SPEED / TOUCH CONTROLS silently reverted on every reload** — `optsSave` wrote the full options blob but `optsLoad` only restored the keybind strings and the five boolean rows; the two cycle rows were never read back, so any chosen stick speed (or forced touch mode) reset to defaults each session. Cycle values are now whitelist-restored (`auto/on/off`, `slow/normal/fast`); invalid saved values fall back to defaults. Closes the long-standing follow-up logged in the visual-overhaul plan.
- **Stick felt too slow** (user report) — the slow tier ran at 50% of keyboard speed on top of the eased curve (≈24% at three-quarter tilt). Tiers retuned to **slow 65% / normal 85% / fast 100%**; the eased mid-range curve and 26 px deadzone are unchanged.

### Tests
- `touchprobe` 54 checks: persistence round-trip through `__optsReload`, invalid-value fallback, exact per-tier multipliers at full deflection, and the two guest-stream checks re-pinned to the new cap. Full suite 68/68 exit 0 ×2.
- Published `bak-touchspd-20261206T020308Z`; live sha256 `2e050544…e94d` (220,165 B) local == server == public; verified live in-browser: set `normal`, hard reload, choice persisted.

## 2026-12-05 — Phase 8 §1: title screen redesign

### Added
- **Two-column title layout** — left "SOLO DESCENT" (5 class rows with numbered keycaps 1–5, hp/spd stats, PALADIN lock state), right "PARTY & SETTINGS" (8 action rows with letter keycaps G/C/M/O/A/H/D/R, ONLINE CO-OP bordered as the primary choice), plus a fixed-position detail line describing the focused item.
- **Visible focus cursor** — ArrowUp/ArrowDown move a wrapping cursor (`G.titleSel`, preserved across scores/game-over returns), SPACE activates; caret + tinted highlight per column. Purely additive: every pre-existing hotkey (1–5, h/Enter, m, o, c, d, r, a, g) keeps its exact semantics, and the gamepad d-pad now drives the cursor through the existing key-event bridge (A still confirms).
- **Keycap discoverability** — every shortcut is drawn as a keycap box next to its row, with a full hotkey legend line.

### Changed
- **Restrained animated backdrop** — cached vertical gradient, two flickering torch glows, 16 drifting motes, and a vignette, all pure functions of `Date.now()` (no RNG, no sim state, no protocol change; identical frames at a frozen clock are probe-pinned). `reducedfx` drops the motes; the whole art layer caches once in `TART` and degrades to the plain legacy title if offscreen canvas fails.
- **Rollback point preserved** — the old renderer is kept verbatim as `drawTitleLegacy()` until Phase 8 verification closes.

### Tests
- `tests/titleprobe.js` — 54 checks (fallback safety, cursor navigation/wrap, SPACE↔hotkey parity for all 13 items, locked-class refusal, full hotkey regression, discoverability rendering, focus-state rendering, animation purity, sim invariance, reducedfx, gamepad d-pad, rollback presence) + `run title` gate; suite now 68 groups, green ×2.
- Published `bak-phase8s1-20261205T232127Z`; live sha256 `d5efe03d…dd000` (219,685 B) verified local == server == public; live 60 fps (p95 16.8 ms, 0 frames >33 ms), vision review clean.

## 2026-12-05 — Phase 7 complete: lighting & atmosphere

### Added
- **Dynamic lighting** — per-theme ambient darkness mask (half-res 480×288 offscreen buffer, ICE CRYPT darkest and capped at .62 alpha for readability) punched out by light pools: torch props (reusing the Phase 5 `envPropFrame` hash, cached per map), lava pools, a player-local light (r=120) for every living player, and boss environmental lighting (phase-2 radius ×1.22), plus a faint additive warm glow so torches/lava read as light sources. Falloff blobs are created once and cached — zero per-frame gradient creation.
- **Entity shadows** — soft oval ground shadows for enemies with grounded (.3 alpha) and flying (.16, dropped lower for altitude read) variants; underground burrowers draw none.
- **Theme atmosphere** — restrained per-theme haze: crypt/catacomb dust, dragon-lair embers, ice-crypt spectral motes, toxic-fen spores, and drifting fog layers. Pure function of (index, time): no RNG consumption, no allocation, host/guest identical.
- **LIGHTING option** — new settings row (default on, not an assist: no hiscore flag, no score scaling). Turning it off is the documented rollback to unlit rendering; reduced effects skip the haze but keep the mask. If offscreen-canvas support is ever missing, lighting disables itself silently instead of blanking the screen.
- **`tests/lightingprobe.js`** (30 checks, wired into `run_all.sh` as `lighting`) — fallback safety, option wiring/persistence, cached-gradient pin (3 gradients, steady state), torch/lava caches re-derived from the map and matched exactly, player/boss light pins, grounded/flying/underground shadow variants, darkest-theme readability caps, and the key contract: **90 daily-seeded frames with lighting on vs off are byte-identical** — lighting is render-only.

### Changed
- **Options-screen layout** — row pitch retightened again (start 174, 34 px rows) for the 11th row; the `menulayout` gate caught the footer overflow (y=648) before publish.

### Published
- 2026-12-05: published to `https://erickorth.com/teltnaug/` (commit `e7cd19e`). Live HTML SHA-256 `79b671097763cd4433b955ea749fc34599677d6b198e81e389a4b4b124764ea6` — workspace, server, and public HTTPS identical, HTTP 200. Production backup: `index.html.bak-phase7-20261205T212935Z`. Full suite: 67/67 probe groups green, run twice. Live browser verification: 60 fps locked (avg 16.67 ms, p95 16.7 ms, zero frames over 33 ms) in idle and 12-enemy boss fights with lighting on; screenshots confirmed smooth light pools, readable player/hazards, undimmed HUD. Phase 7 verification boxes ticked in the plan — Phase 7 is complete; next up is Phase 8 (UI/menu redesign).

## 2026-12-05 — Phase 6 complete: shake audit + reduced-effects option (close-out)

### Added
- **REDUCED EFFECTS option** — a new options-menu settings row (comfort/accessibility, deliberately NOT an assist: no hiscore flag, no score scaling). When on, camera shake scales to 0.35× at the single render chokepoint and particle bursts fade twice as fast, halving on-screen density. Persisted across reloads like the other options.
- **`tests/reducedfxprobe.js`** (13 checks, wired into `run_all.sh` as `reducedfx`) — full-vs-reduced shake amplitude measured from captured `ctx.translate` calls, the simulation never displaced while the camera shakes (collision-legibility pin), particle fade 2× both ways, row wiring, assist-row isolation, and storage persistence.

### Changed
- **Screen-shake audit** — trigger table catalogued end to end: crit 2 → door/boss-roar/death 10 → boss slain 12 → victory 18 (decay 24/s, ≈0.4 s from 10). Shake is a camera-only translate; the HUD and the low-health vignette draw outside the shake restore, so no effect can displace collision-critical information. Values kept as-is; the reduced option covers photosensitivity/accessibility.
- **Options-screen layout** — row pitch tightened (start 184, 36 px rows, was 190/38) so the footer stays inside the 624 px canvas with the extra row; the `menulayout` gate caught the overflow before publish.

### Fixed
- **`optsLoad` allowlist** — new boolean options were silently dropped on reload; `reducedfx` is now in the boolean list (the same gap predates this change for `touch`/`touchspd`, tracked as a follow-up).

### Published
- 2026-12-05: published to `https://erickorth.com/teltnaug/` (commit `cc56f04`). Live HTML SHA-256 `761003d4cbfa573891b97048be2edd853de92a8b023a7055aa906507d6c3e20e` — local, server, and public HTTPS identical, HTTP 200. Production backup: `index.html.bak-phase6close-20261205T204305Z`. Full suite: 66/66 probe groups green, run twice. Phase 6 verification boxes (effects don't hide collision-critical information; combat/item/status/boss/accessibility tests pass) ticked in the plan — Phase 6 is complete; next up is Phase 7 (lighting/atmosphere).

## 2026-12-05 — Boss fix: player death no longer deletes the boss

### Fixed
- **Boss vanished when the player died** — `killPlayer`'s respawn path clears `G.enemies` (room clear on respawn), which permanently deleted milestone bosses (they spawn once, in `buildLevel`) and, in boss rush, let the empty-room wave timer treat the wipe as a clear and skip the whole wave. Now the respawn wipe preserves a surviving boss as the **same entity** — it remembers its damage, phase and timers across the player's death (no full-hp reset). Slain bosses stay dead (`G.bossSlain` set on boss death, resets per level build; `OPTS.noboss` respected), and a slain rush wave boss lets the empty room advance the wave legitimately instead of forcing a re-fight. Guests receive the restored boss and its hp through the existing enemy snapshot sync; no protocol change, host remains authoritative.
- **`tests/bossrespawnprobe.js`** (21 checks, wired into `run_all.sh` as `bossrespawn`) — milestone boss returns after a death remembering its hp, a slain boss stays dead, the flag resets on rebuild, rush preserves the wounded wave boss without skipping it across 200 frames, a slain wave boss + death advances to the next wave, `noboss` respected on both paths, and the snapshot carries the restored boss and its hp to guests.

### Published
- 2026-12-05: published to `https://erickorth.com/teltnaug/` (commits `5876e92`, `de195ba`, `d4084c1`). Live HTML SHA-256 `c150e1d5538933fff0969c1ea22d9bc0d695c442ffda30fdcf8de0913ed55b8f` — local, server, and public HTTPS identical, HTTP 200. Production backups: `index.html.bak-bosshp-20261205T202145Z` (pre-hp-preservation), `index.html.bak-bossrespawn-20261205T190309Z` (pre-fix). Full suite: 65/65 probes green, run twice.

## 2026-12-05 — Phase 5: environment tiles and props across all five themes

### Added
- **Themed environment tilesets** — `scripts/env_tiles.py` generates five deterministic 256×192 sheets (8×6 grid of 32px frames) in `assets/env/`: crypt, catacombs, dragons-lair, ice-crypt, toxic-fen. Frame contract: row0 floors 0–4 · row1 walls 8–11 · row2 doors 16–20 · row3 hazards 24–31 · row4 props 32–39 · row5 secret+tpad 40–43; unused slots are fully transparent so the contract stays stable.
- **Sprite-first map renderer** — `drawMap()` routes every tile through `envFrameFor()`: floor variants deterministic off the existing `tileHash` (plain A/B, cracked, accent inlay); walls follow a three-way occlusion rule (face frames where floor meets wall, capstone tops on a mass's north edge, staggered block-course interior frames 12/13 inside the mass, A/B variants); doors are closed/locked slabs; lava and poison animate on two frames; crumble floors stage 26–28 off `G.crumbs`; pits, frozen floor, teleport pads (42/43 + glow pulse), and a cracked-stone secret-wall proximity hint (frame 41, within 3.2 tiles only — discoverable up close, never obvious from afar).
- **Door-open FX** — opening a door pushes a local-only `{i,t}` entry that draws the slab-retract frames (18–20) over the opened tile for 330ms. Purely visual: never broadcast via `netTiles`, never in snapshots, guests unaffected.
- **Non-colliding props** — torches, bones, rubble, urns, chains, crystals and banners placed at ~1/13 density on floor tiles whose four neighbors are all walkable floor (a prop never crosses a collision boundary and never crowds a hazard, door, or secret). Placement is a pure function of `tileHash(tx,ty)`: daily-seed stable and identical on host and guest with zero protocol change. Props ride the map layer, so keys, grails, hazards, enemies, and players keep foreground priority.
- **`tests/envartprobe.js`** (45 checks, wired into `run_all.sh` as `envart`) — manifest/PNG contract for all five sheets, floor determinism + variant coverage, wall occlusion on a real built level (232 faces / 222 capstone tops / 1275 interior blocks on level 1), crumble stage mapping, lava/poison animation, prop safety across all five themes (240 props, 0 violations), every 48-frame draw per sheet, and both fallback paths: missing sheets → procedural renderer (zero drawImage calls), unknown key → `false`.

### Changed
- **Hazard legibility fixes from sheet QA** — lava and poison use fixed theme-independent palettes (charcoal crust + orange veins / near-black basin + green pool + glowing bubbles) so a hazard never reads as theme decor; crumble stage 0 now always shows cracks (2/4/7 black cracks + corner chips by stage) so every CRMB tile reads as a hazard at a glance; urn clay tints toward the wall palette; lair crystal recolored cool gray-blue so it no longer reads as fire.
- **`assets/manifest.json`** — five new `env.*` images + sprite entries (32×32 frames, 8 columns, top-left pivot for tile alignment).
- **Live-QA fix-forward (v1→v3)** — three rounds of deployed-and-played visual QA caught what offline montages missed: repeating capstone stripes bleeding across interior wall masses (fixed with dedicated block-course frames 12/13 + three-way occlusion in `envFrameFor`), doors reading as barred windows (softened plank seams + ring handle), then as ice grates / green cage bars in the ice-crypt and toxic-fen (doors now use a fixed theme-independent wood/iron palette — `6e4322`/`4a2c14` planks, `6a6a72`/`3a3a42` bands — the same rule as the fixed hazard palettes). Sheet seeds are ordinals instead of process-randomized `hash(theme)`; byte-identical regeneration verified by sha256 diff.

### Held non-negotiables
- Gameplay timing, collision, damage, AI, progression, and the network protocol are unchanged; host stays authoritative; missing sheet or frame falls back to the original procedural renderer (rollback point: theme-by-theme asset flags).

### Published
- 2026-12-05: **Phase 5 published** to `https://erickorth.com/teltnaug/` in three iterations — v1 initial sheets (live QA caught stripe bleed + door misreads), v2 interior wall-mass frames + three-way occlusion + ring handles + stable seed (commits `85aa8f8`, `1cd7436`), v3 theme-independent door palette (commit `4e1ef37`). Live HTML SHA-256 `9013510fa0c8e4e7eefedaf8e7d4a4f8746834c5a32da0654920b85b8edcf6ba` (unchanged v2→v3). v3 env sheets — crypt `9cba76cff4ca68fb34ff0c9b70ced1c71898da1b30c4cae848d24d2ba2767e44`, catacombs `a6855007410cdb7e2099376231e070e0d708af52f94188c595811f31a76c3d66`, dragons-lair `62a5edb0ef093c3fdb6c79a160a805a77f383bc127fe9c4a62aaac9b665566f6`, ice-crypt `f4006755485a318ca12fbb8ba42ca3d546d15063bd98908fd8f2e08bf1ef1138`, toxic-fen `8c92e786e835718edfd7a4a75ae682e71804555379bd2160355765a22cbb3fda` — local, remote, and public HTTPS checksums all verified identical. Production backups: `assets/env.bak-envartv2-20261205T043122Z` (v3 assets), `index.html.bak-envartv1-20261205T030619Z` (v2 HTML), `index.html.bak-envart-20261205T023937Z` (v1 HTML), `index.html.bak-bossart-20261205T012148Z` (pre-Phase 5). Live verification: loader 17/17 assets; vision QA passed all five themes plus a lava close-up (charcoal crust + glowing veins read as a hazard at 6× and judge-confirmed dangerous at 1×); fen locked-door canvas readback wood 664 / iron 226 / theme-green bleed 0.

## 2026-12-05 — Sabbra Ascendant lands: void-violet demon king (boss art 5/5)

### Added
- **The Sabbra Ascendant** (level 25, the final milestone boss) is the fifth bespoke boss: a broad-shouldered, four-clawed crouching demon king — void-violet body with abyssal-magenta emissive accents across chest, horn rims and eyes — produced through the committed generate→remap→sheet template and declared as `boss.sabbra-ascendant` (frame 192×192, 4 columns, pivot 95,174 measured from the idle foot baseline). The source render is archived as `sabbra-ascendant-source-v1.png`. `BOSS_SPRITES` routes bossKind `sabbra`. **All five milestone bosses now have bespoke art.**

### Changed
- **Sabbra palette recipe** — `acc_pct=10, v_floor=0.45`, reusing the storm calibration: the source is a high-contrast inked render (fg V p5=0.00 med=0.40 p95=0.83) whose white linework maps onto the violet ramp as bright-violet highlights over a void-dark body; no smooth pre-pass (the 3×3 median would soften the inked linework). The defaults (3.0/0.55) put only 1.22% of figure pixels in the accent ("token pixels"); the tuned pass lands 4.72% in coherent magenta wedges and scored **9/10 SHIP vs the shipped bone-colossus** in the half-scale A/B montage — the highest score of the five bosses.
- **`scripts/sheet_pipeline.py`** gains a foot-gutter parameter (argv[5], default 8 = the previous hard-coded value). Wide-stance sources clipped on the deep lunge frames: the tilt swings the outer foot corners ~(foot half-width)×sin(tilt) below the pivot line and the paste clips at the cell bottom. Sabbra's four-claw crouch (tilt −10..−16°) clipped frames 10–12 flat at gutter 8 — bottom rows ending in wide flat bands exactly at row 191; gutter 16 restores natural taper (final-row widths 5/5/1 px, worst margins L18 R19 T41 B4, zero frames touching any cell edge). Default behavior proven neutral: pre-/post-patch regeneration of all four existing sheets is byte-identical (stash A/B), and the committed storm-titan.png still reproduces exactly through the full pipeline.
- **Source selection**: 20 renders across 5 prompt iterations (flat-magenta demand → fixed non-keyable backgrounds; violet/obsidian phrasing → red/orange and gray-backdrop misses; inked-linework phrasing → the winner). The winner keyed as a single connected component (384,208 px, zero stray components — the only render in the set needing no cleanup pass) off a flat backdrop. Sheet metrics: idle foot baseline median 174, center-x median 95.

### Published
- 2026-12-05: **milestone boss art phase published** to `https://erickorth.com/teltnaug/` — all five boss sheets + updated manifest (12 images). HTML SHA-256 `2a7b86080286b6e3e74e5f2fee348c5ef50f955cfe5b3af1ed915721740fe550` at commit `228a684`; production backup `index.html.bak-bossart-20261205T012148Z`; local, remote, and public HTTPS checksums all verified identical.

## 2026-12-04 — Storm Titan lands: electric-blue stone gargoyle (boss art 4/5)

### Added
- **The Storm Titan** (milestone boss) is the fourth bespoke boss: a hulking stone gargoyle colossus — smooth gray-stone ramp with an electric storm-blue accent glow across chest, shoulders and crest — produced through the committed generate→remap→sheet template and declared as `boss.storm-titan` (frame 192×192, 4 columns, pivot 95,182 measured from the idle foot baseline). The source render is archived as `storm-titan-source-v1.png`. `BOSS_SPRITES` routes bossKind `storm`; sabbra-ascendant keeps its generic visual until its sheet lands.

### Changed
- **`scripts/boss_remap.py`** — `smooth` mode now handles border-touching figures: when the foreground touches the frame, `remap()` pads a transparent margin before the 3×3 median so the `np.roll` wrap can never pull opposite-border pixels into the window (the storm source's wing/horn tips graze all four borders). Bone/cinder/mirror outputs remain byte-identical (verified by stash A/B re-run).
- **Storm palette recipe** — `smooth=1` with the *linear* ramp (opposite of mirror's flat bands): the source is a clean painterly render rather than dither mud, and the smooth-linear sheet scored **8.5/10 at half scale** ("most finished 16-bit boss") with the lowest edge density of three tonal variants (20.6% vs 26.5% flat+smooth, 33.8% flat). Accent tuning `acc_pct=10, v_floor=0.45` was calibrated by A/B against the shipped bone-colossus: the defaults (3.0/0.55) put only 0.98% of figure pixels in the blue accent and read as "token pixels" (4/10 NOT SHIP); the tuned pass lands ~5% blue in coherent clusters and scored **7.5/10 SHIP** — glow identity legible at native size, silhouette genre-correct, shading cleaner than the reference (sheet edge density 80.4% vs bone 93.1%).
- **Source selection**: 8 renders across 2 batches; the winner keyed as a single connected component off a flat backdrop with no detached props (no cleanup pass needed). Sheet metrics: worst margins L10 R16 T43 B3 → no clipping in any of the 16 frames; idle foot baseline median 182, center-x median 95.

## 2026-12-04 — Mirror Witch lands: violet cel-shaded sorceress (boss art 3/5)

### Added
- **The Mirror Witch** (milestone boss) is the third bespoke boss: a hooded sorceress in bulky layered violet robes — flat 4-band cel shading, arcane accents — produced through the committed generate→remap→sheet template and declared as `boss.mirror-witch` (frame 192×192, 4 columns, pivot 96,182 measured from the idle foot baseline). The source render is archived as `mirror-witch-source-v1.png`. `BOSS_SPRITES` routes bossKind `mirror`; storm-titan and sabbra-ascendant keep their generic visuals until their sheets land.

### Changed
- **`scripts/boss_remap.py`** gains two per-palette cleanup modes for muddy AI-render sources: `smooth` (3×3 foreground-only median pre-pass — collapses checkerboard dither before the ramp; speckle metric 58.6%→40.7%) and `flat` (nearest-stop assignment — exactly `len(ramp)` flat tone bands, no interpolation). Validation: the raw render's linear-interpolation ramp produced a 292-color continuum that read as static at game size (3-4/10 on dark-floor composites); 8-level quantization was worse still (edge density 70.5% vs 64.1% linear — band-boundary wiggle on mottled sources); the winning recipe (smooth + flat4) measures 48.8% pre-sheet edge density and a **7/10 relative read vs the shipped bone-colossus** at native size — "comparable, arguably cleaner". Bone and cinder outputs remain byte-identical (both modes are opt-in per palette).
- **Mirror source cleanup**: the chosen render carried a detached staff prop as a second connected component; the largest-component pass (pure-Python BFS labeling, no new dependencies) keeps the 204,554-px figure and drops the staff plus 169 speck components. Sheet metrics: WORST L27 R155 T48 B191 → no clipping in any of the 16 frames; idle foot baseline median 182, center-x median 96.

## 2026-12-04 — Cinder Wyrm lands: hot ember-core fire boss (boss art 2/5)

### Added
- **The Cinder Wyrm** (level 10, the medium-range fire caster) is the second bespoke boss: a bulky horned fire wyrm — charcoal basalt body, hot ember-core glow — produced through the committed generate→remap→sheet template and declared as `boss.cinder-wyrm` (frame 192×192, 4 columns, pivot 96,181 measured from the idle foot baseline). The source render is archived as `cinder-wyrm-source-v1.png`. `BOSS_SPRITES` routes bossKind `cinder`; the remaining three milestone bosses keep their generic visuals until their sheets land.

### Changed
- **`scripts/boss_remap.py`** is now the committed, parameterized remap step the template was missing: flood-key the backdrop, then ramp-map onto art-bible palette tokens with a per-palette driver — bone keeps Rec.709 luminance (reproduces the committed bone v2 byte-for-byte), while saturated chromatic bosses use max-channel value, because Rec.709 luminance badly underestimates bright orange/violet bodies and crushes them into the dark stops. Emissive accents are rank-based (top N% brightest) so they stay sparse by construction. The cinder recipe (hotter ramp, 15% accents, floor 0.45) validated 8/10 on a dark-floor composite vs 4/10 for the first attempt; per-palette tuned defaults make `boss_remap.py SRC OUT cinder` reproduce it exactly.
- **`tests/bossartprobe.js`** reworked into a table-driven contract (`BOSS_CONTRACT` rows + per-bossKind coverage): every implemented boss must draw all 16 frames, every unimplemented kind must fall back safely, and sprite keys must follow `boss.<kebab-case>`. Landing a future boss is one table row plus the manifest/`BOSS_SPRITES` entries.

## 2026-12-04 — Bone Colossus refined: bulky colossus, 192px cells, no clipping

### Changed
- **Rebuilt to live up to the "colossus" name** — the first bespoke boss sheet read as a thin, lanky skeleton. Regenerated from a new full-body source and palette-snapped to a bone-dominant ramp, it now reads as a massive, broad bone golem: pale bone body, skull head, dark crack lines, ember glow deep in the rib cage. Same 16-frame idle/walk/windup/attack/charge/hurt/cast layout and the same state-driven `bossSpriteFrame` mapping — no gameplay, timing, collision, or AI changes.
- **Boss cells enlarged 128px → 192px** (an integer multiple of 32, which the art bible permits for boss frames) — the bulkier figure plus its lunge/tilt frames overflowed a 128px cell and clipped (whole right shoulders cut on attack/charge). The larger cell restores ~10px of margin per side and the boss now renders bigger on screen (≈4.4× hero height). `sheet_pipeline.py` takes a cell-size argument and passes already-alpha-keyed sources through without re-keying.
- **Contract updated to match** — `boss.bone-colossus` is now frame 192×192, pivot 95,182 (the measured idle foot baseline); `tests/bossartprobe.js` pins the 768×768 sheet. The keyed source is archived as `bone-colossus-source-v2.png`, replacing the lanky v1 source.

## 2026-12-04 — Milestone boss art begins: The Bone Colossus (visual overhaul)

### Added
- **Bespoke boss sprites** — milestone bosses now support dedicated 4×4 animation sheets (128px cells, drawn at native scale) instead of an upscaled generic enemy sprite. A `bossSpriteFrame` mapper picks frames purely from existing AI state (hurt recoil, dash/charge, cast-on-skill-fire, sub-half-second windup telegraph, walk via position delta, idle) — no gameplay, timing, collision, or AI changes. `drawEnemy` renders the sheet outside the generic size wrapper, keeps the boss aura, and safely falls back to the old sprite path when a sheet is missing or fails to load, so no boss can ever render blank.
- **The Bone Colossus** (level 5) is the first bespoke boss, produced through the repo's existing generate→sheet pipeline (chroma-key, bone-cream luminance ramp, 4×4 idle/walk/windup/attack/charge/hurt/cast) and declared as `boss.bone-colossus` in the asset manifest (frame 128×128, 4 columns, pivot 64,118 bottom-center). The source render is kept at `assets/bosses/bone-colossus-source-v1.png`. The other four milestone bosses keep their generic visuals until their sheets land.
- **`tests/bossartprobe.js`** (18 assertions) pins the frame-state mapping, the real manifest + PNG contract (512×512, 128px cells, pivot), and that every frame index draws while missing/unimplemented boss sprites fall back safely. Registered in the suite gate — now 57 probes.

## 2026-12-04 — HOLLOW CROWN carry-over fix

### Fixed
- **The crown was unreachable in real play** — `startRun` seeded the flawless-run bookkeeping (`runDeaths`/`ascended`/`crownWin`) on the old world object, but `buildLevel` replaces `G` wholesale on every level build and only carried `player`/`player2`/`dailyMode` over. At level 25 `G.runDeaths` was `undefined`, so the `runDeaths===0` flawless check never held: Sabbra could not ascend, and the HOLLOW CROWN, its achievement, and the +50-soul tithe were dead content outside tests. The rebuild now carries the three flags, mirroring `dailyMode`.
- **Regression coverage** — `tests/crownprobe.js` gains six real-path assertions: a run started with actual keypresses from the title, descended through the real `trans`→`buildLevel` path, and slain through ascension to the crowned win — with no hand-set flags (the old probe masked the bug by assigning them directly). `finalbossprobe.js` kill tests now stain the run explicitly, since a flawless first blow correctly ascends instead of winning.

## 2026-12-01 — Touch controls (phones & tablets)

### Added
- **Play overlay, finger-gated** — floating thumb-stick (press anywhere on the left half; the press point becomes the stick center, 26px deadzone), attack / bomb / elf-dash buttons, contextual **E** that appears only near the cage/shrine/altar, and a corner pause icon (tap anywhere to resume). Pinned in `tests/touchprobe.js` (33 assertions).
- **Three-layer PC immunity** — the overlay never appears on a desktop: `auto` requires a coarse/no-hover primary pointer *and* a real `touchstart`; any keyboard press or live gamepad input retracts it mid-session; Options → `TOUCH CONTROLS` forces auto/on/off (persisted).
- **Whole-game finger support** — taps synthesize each screen's own keys: class circles (title & online pick), title mode chips (daily/rush/co-op/merchant/online/bestiary/options/scores), card & shop tap zones, merchant items, options row toggles, ✕ BACK chips, pause-resume, end-screen continue.
- **Online co-op from a phone** — guest finger-stick streams to the host through the existing input wire (like the guest gamepad fix), and a `?join=CODE` link connects instantly — no code typing required on a touch keyboard.

### Fixed
- **Touch/menu coordinate space** — finger mapping now uses the raw canvas bitmap space (including the 48px HUD strip) instead of the world viewport, removing a ~40px vertical offset between where menu chrome drew and where taps registered.

## 2026-11-21 — Content breadth (phases A–E)

### Added
- **Four enemy archetypes** — Thief (pilfers gold, flees, hoards a bounty), Healer (LOS-gated pulse heal of nearby wounded), Sniper (telegraphed hitscan beam, LOS-gated, hops out of melee), Burrower (hunts underground through walls, unhittable until its lunge). Level-gated across the campaign with silhouette art. Pinned in `tests/archprobe.js`.
- **Two new biomes** — Ice Crypt (slick ICE tiles: momentum slide, reduced grip) and Toxic Fen (POIS tiles: 4 hp/s green-vignette DoT), joining the 5-theme rotation via `themeAt`. Pinned in `tests/bioprobe.js`.
- **Two offering rooms** — Blood Shrine (pay 30 hp for +2 run damage) and Gambler's Altar (wager 50 gold on an even-money relic roll); one offering per level. Pinned in `tests/altarprobe.js`.
- **The Cage Knight** — a rescue NPC: caged rooms from L4+, 1 s hold-E channel with progress ring; freed knight escorts as an ally bot (12 dmg swings, takes contact hits, 15 gold death drop). Pinned in `tests/npcprobe.js`.
- **The Hollow Crown (true final)** — kill Sabbra with a deathless run and she *ascends* instead of dying: phase 5 combines every prior mechanic (blink volleys, 8-dir storm ring, summons, dashes) at restored 40% health. Slay the Ascended for the HOLLOW CROWN achievement, `'THE HOLLOW CROWN IS YOURS'` win screen, and a +50 soul tithe. Any death in the run keeps the classic ending. Pinned in `tests/crownprobe.js` + `tests/finalbossprobe.js`.

### Fixed
- **Probe flakiness across the suite** — measurement loops now clear reveal-spawned dart traps and teleporter-pad blinks per frame (both could strike the pinned test hero mid-assertion), theme-mix sampling runs on a fixed seed, and the co-op camera pin measures against the edge-clamped center after smoothing settles. 300–400 green hammer runs each.

Plan: `docs/plans/2026-11-19-content-breadth.md`. Published to `https://erickorth.com/teltnaug/`.

## 2026-11-19

### Fixed
- **Entities could drift off the world edge** — `hitWall` treated out-of-bounds tiles as walkable, so anything reaching a map-edge room could leave the map entirely (bosses, monsters, and the player). Off-map is now solid. This was the root cause of the milestone-boss probe flakes: an off-map boss spawned its bursts inside walls where they died unseen.
- **Boss summons could silently fizzle** — `summonBossAdds` summoned nothing when all 24 ring candidates hit walls (boss pinned near a wall); the add now falls back to the boss's own tile, which separation then shoves out.
- **Mirror Witch blink could fizzle in tight rooms** — `blinkBoss` stands pat when the 190–290 px ring around the player has no open landing spot; it now panic-blinks to a tight ring around itself instead.
- **`milestonebossprobe.js` flakiness** — assertions sampled fixed 2-frame windows vulnerable to hit-stop freezes, wall geometry, and degenerate player placement (inside walls / distance 0). The probe now retries until conditions hold, counts boss casts cumulatively (geometry kills individual shots), and places the player at a verified-open spot via the new `__hitwall` debug export. 400/400 green runs (was ~5–32% random failures).

## 2026-11-16

### Changed
- Renamed the game and relay to Teltnaug; published at `https://erickorth.com/teltnaug/` with co-op at `wss://erickorth.com/teltnaug-ws`.
- Existing browser scores, settings, sound preference, souls, and unlocks migrate to the renamed storage keys on first read.

## 2026-11-15

### Fixed
- **Boss lava damage** — bosses now take/ignore hazard damage correctly (covered by `tests/bossprobe.js`, `tests/finalbossprobe.js`).
- **Online co-op: guest class-pick screen did not auto-open after connecting** — the handshake now moves the host to a `netready` state on guest `hello`, so the pick offer reaches the guest without needing keys pressed first. Pinned in `tests/netprobe.js`. (Fixed by Eric.)
- Fresh-load menu freeze (update running on a worldless `G` in menu states — gated by `WORLD_STATES`).
- Room-code entry collided with the mute hotkey (`n`).

### Added
- **Online co-op v1** — host-authoritative sync over `wss://erickorth.com/teltnaug-ws` (room codes, class pick, guest input streaming, 20Hz snapshots, per-level map, card-pick routing, meta isolation, disconnect handling, RTT badge). Docs: `docs/ONLINE-COOP.md`, `docs/DEPLOY-RELAY.md`.
- **Milestone boss campaign** — unique bosses at levels 5/10/15/20/25 with signature mechanics; finality only at 25. Plan: `docs/plans/2026-11-15-milestone-bosses.md`.
- **Visual overhaul Phases 0–3** — art bible, fallback-safe pixel-art asset loader (`assets/manifest.json`), all five hero sprite slices, and common enemy production art (Skeleton, Knight, Spider, Imp, Ghost, Mage, Gargoyle, Dragon). Plan: `docs/plans/2026-11-15-visual-overhaul.md`.
- Game published at `https://erickorth.com/teltnaug/`; relay containerized on the VPS behind caddy.

## 2026-11-13 and earlier
- Feature expansion (see `docs/plans/2026-11-13-feature-expansion.md`): classes, co-op local, daily, boss rush, achievements/bestiary, gamepad, themes, shops/cards, and the full regression suite.
