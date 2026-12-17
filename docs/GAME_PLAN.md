# Teltnaug — Game-Readiness Gap Analysis & Feature Roadmap

**Audit date:** 2026-12-17 · **Repo:** `/home/ekorth/git/gauntlet` → `git@github.com:chanamsalla/teltnaug.git` · **Branch:** `main` (clean tree, 158 commits, last commit 2026-12-07 `4ed3c3b`) · **No tags exist.**

---

## 1. Current-state summary

### 1.1 What the repo is

A complete, playable, single-file browser roguelike: descend 25 procedurally generated dungeon levels, fight milestone bosses, bank souls, unlock permanent upgrades. Deployed live at `https://erickorth.com/teltnaug/`.

| Aspect | State |
|---|---|
| Language | Vanilla JS in one HTML file (`teltnaug.html`, 4,099 lines / 228 KB) + Node.js relay (`server/relay.mjs`, ESM) + Python asset scripts (`scripts/*.py`) |
| Build system | **None.** No bundler, no package.json at root. `tests/run_all.sh` extracts the game JS via `sed` into `tests/teltnaug.js` and syntax-checks it with `node --check` |
| Entry point | `teltnaug.html` (open directly or serve statically; `<canvas id="c" width="960" height="624">`) |
| Dependencies | Game: **zero**. Relay: `ws@^8.18.0` only |
| Tests | **68 headless Node probes** in `tests/` (DOM stubbed with Proxies; no browser needed) + 7 relay unit tests (`server/relay.test.mjs` via `node --test`). **Both suites green as of this audit** (run_all exit 0; relay 7/7 pass) |
| CI | **None.** No `.github/workflows`, no lint config, no Makefile. Tests are run manually per `tasks/bug-backlog-plan.md` workflow |
| Persistence | localStorage (`teltnaug_souls_v1`, `teltnaug_unlocks_v1`, `teltnaug_opts_v1`, `teltnaug_ach_v1`, `teltnaug_bestiary_v1`, high scores, daily board) with in-memory fallback (`storageGet`/`metaGet`) |
| Asset pipeline | `scripts/comfy_gen.py`, `sheet_pipeline.py`, `env_tiles.py`, `item_icons.py`, `proj_fx.py`, `boss_remap.py` → sprite sheets in `assets/` + `assets/manifest.json`; runtime falls back to procedural vector art (`ART.state='fallback'`, `drawSprite`) |
| Docs | 7 design plans in `docs/plans/`, `docs/ONLINE-COOP.md`, `docs/DEPLOY-RELAY.md`, `docs/art/art-bible.md`; working docs in `tasks/` (all backlog items closed except two noted below) |

### 1.2 What is playable right now (verified from code, not just README)

- **Core loop:** `buildLevel(level, keepPlayer)` (line 417) carves rooms/corridors (`carveH`/`carveV`), places key → locked door → grail stair. 5 biomes rotate every 3 levels (`themeAt`): Crypt, Catacombs (crumbling), Dragon's Lair (lava), Ice Crypt (slide), Toxic Fen (poison). Hazards: `LAVA/CRMB/HOLE/ICE/POIS` tile types; dart traps, teleporters, secret walls, twin-room portals, Blood Shrines, Gambler's Altars, caged-knight rescues.
- **Classes:** `CLASSES` (line 382) — Warrior (cleave arc), Valkyrie (kill-heal frenzy), Elf (i-frame dash), Wizard (mana spells), Paladin (souls-locked, shockwave).
- **Enemies:** `ETYPES` (line 798) — 12 archetypes (skeleton, ghost, dragon, shielded knight, teleporting mage, poison spider packs, exploding imp, gargoyle, pilfering thief, healer, beam sniper, burrower) + `spawnEnemy()` weighting by level/theme.
- **Bosses:** `BOSS_DEFS` (line 822) at levels 5/10/15/20/25 — Bone Colossus, Cinder Wyrm, Mirror Witch, Storm Titan, Sabbra Ascendant (5 phases; no-death run triggers the hidden **Ascended / Hollow Crown** route, `campaignVictory(..., crown)`).
- **Progression:** odd levels → 3 upgrade cards (`G.state='cards'`), even levels → merchant (`G.state='shop'`); gold → souls at run end (x3 victory bonus); souls → **Merchant of Boons** permanent unlocks; unlock ladder v1 (line 344) derives earned unlocks from achievements.
- **Modes:** solo, local co-op (P2 keyboard/touch), **online co-op** (host-authoritative sim, guest input-stream + 20 Hz world mirror, 4-letter room codes, `?join=CODE` deep link, version-gated via `NETVER=1`), Daily Challenge (date-seeded via `setSeed(dailySeed())`, streaks, private board), Boss Rush, endless descent post-victory.
- **Input:** keyboard (WASD/arrows, remappable attack/dash/pause via `OPT_ROWS`), gamepad (standard mapping; full menu nav added 2026-12-07: A=SPACE on title, B=cancel, d-pad navigates), touch (floating stick + A/B/D/E buttons, auto/on/off, 3 speed tiers).
- **Audio:** procedural WebAudio — 20 SFX (`SND.hit/swing/kill/door/winFanfare/…`) + escalating procedural music (`musicTick`, line 163); persistent mute.
- **Game states:** title, opts, netmenu/netjoin/netwait/netready/netpick, play, trans, cards, shop, merchant, ach, scores, entry (hiscore initials + on-screen keypads), over, win. Pause is a boolean flag (`G.paused`) with a minimal overlay (`drawOverlayMsg('PAUSED', …)`, line 2788).
- **Resilience:** `frame()` (line 3776) reschedules rAF *first* and wraps the tick in try/catch (errors counted in `window.__gErr`, console-only); art fetch failure → vector fallback; localStorage failure → memory fallback; netcode handles room-full, version mismatch, host tab-out (auto-pause + relay message), disconnect → continue solo.

### 1.3 Verdict

**This is already a game** — the core loop, progression, co-op, and polish layers are done and regression-pinned. What stands between it and a *shipped, maintainable product* is infrastructure and a short list of player-facing gaps: no CI, no release process, no pause-menu/quit path, single-gamepad local co-op, no difficulty tiers, invisible error reporting, and doc drift. The plan below is ordered accordingly.

---

## 2. Ranked gap list (against a "full game" baseline)

| # | Gap | Severity | Evidence |
|---|-----|----------|----------|
| G1 | **No pause menu / no quit-from-run.** Pause is a binary toggle; a stuck or bored player cannot abandon a run or return to title without reloading the page | High | `G.paused=!G.paused` (line 3444); overlay is text-only (line 2788); no quit/abandon path exists |
| G2 | **No CI.** 68 probes + relay tests exist but run only when a human remembers; regressions can ship | High | No `.github/`; `tests/run_all.sh` is manual per `tasks/bug-backlog-plan.md` |
| G3 | **No release process.** No git tags, no version constant for the *game* (`NETVER=1` is protocol-only), CHANGELOG hand-written, deploy is manual `scp`+docker per `docs/DEPLOY-RELAY.md` | High | `git tag` empty; no root `package.json`/version |
| G4 | **Single gamepad only.** `pollGamepad()` reads the first pad; local-co-op P2 and a second couch player have no controller path; p2 class-pick (`G.p2pick`) is keyboard-only | Medium | Backlog "Input (gamepad)" section, `tasks/bug-backlog-plan.md` line 135 |
| G5 | **No difficulty tiers.** Assists exist (half-drain, gentle spawn, no-boss) but there is no easy/normal/hard selection; `drain` values in `CLASSES`/`ETYPES` are hard-coded | Medium | `OPT_ROWS` assists (line 206); no difficulty knob anywhere |
| G6 | **Errors are invisible to players.** Frame errors are counted and console-logged only; a player hitting a crash loop sees a frozen canvas with no diagnostic or reload hint | Medium | `frame()` catch block (line 3787) |
| G7 | **Opts screen touch collision.** Note + help lines run behind/through the `× BACK` chip on touch devices — known, unfixed | Low | `tasks/bug-backlog-plan.md` "Cosmetic backlog" last item (found 2026-12-07) |
| G8 | **Doc drift.** README claims "57 suites"; actual count is 68 probes. `tools/` directory is empty (pipeline lives in `scripts/`) | Low | README line 70 vs `run_all.sh`; `ls tools/` empty |
| G9 | **No audio mixer.** Mute is binary; no volume sliders or separate music/SFX levels | Low | `MUTE_KEY` only; `OPT_ROWS` has one `music` row |
| G10 | **No seed sharing.** The seeded-RNG infrastructure (`setSeed`/`mulberry32`, line 24) powers only the Daily Challenge; players cannot share/play a custom seed | Low | `setSeed(G.dailyMode?dailySeed():0)` (line 371) |
| G11 | **No PWA / offline install.** Works from any static host but has no web manifest, service worker, or install path; no desktop/mobile packaging | Low | No `<link rel=manifest>`, no SW registration in `teltnaug.html` head |
| G12 | **No browser-level E2E.** Probes stub the DOM with Proxies; real-browser behavior (canvas scaling, audio unlock, gamepad API, touch events) is only verified by hand | Low | `tests/crashhunt.js` stub pattern; no Playwright/Puppeteer anywhere |
| G13 | **Single-file scalability risk.** 4,099 lines / 228 KB in one file; every change regenerates the whole artifact. Workable today (tests extract it cleanly) but merge conflicts and review get harder as features grow | Watch | `teltnaug.html` size; `run_all.sh` sed-extraction design |

**Explicitly NOT gaps (design decisions, verified):** no mid-run save (roguelike permadeath is the genre contract; souls/meta persist); no i18n (single-language hobby-scale scope); no analytics/telemetry (privacy-consistent); no accounts (room-code co-op is deliberate).

---

## 3. Feature lists

### P1 — must-have to call it a finished, shippable game

| ID | Feature | Why P1 | Touch points |
|----|---------|--------|--------------|
| P1-1 | **Pause menu with resume / restart-run / quit-to-title** | Player dead-end today (G1) | `teltnaug.html`: extend pause branch at line 3444 into a state or `G.pauseMenu` flag; add rows + handlers near `drawOverlayMsg('PAUSED…')` (line 2788); route quit through `netLeave()` (line 3982) for online; new probe `tests/pauseprobe.js` + `run_all.sh` entry |
| P1-2 | **GitHub Actions CI** running `bash tests/run_all.sh` + `cd server && npm test` on push/PR | Protects the 68-probe investment (G2) | New `.github/workflows/ci.yml`; no repo changes needed — suite is already headless and exit-coded |
| P1-3 | **Version + release process:** root `package.json` (or `VERSION` const in HTML) bumped per release, git tags `vX.Y.Z`, CHANGELOG entry required, one-command deploy script | No way to know what's live (G3) | New `package.json` at repo root; `VERSION` const near `NETVER` (line 3899); new `scripts/deploy.sh` codifying the manual flow in `docs/DEPLOY-RELAY.md`; show version on title screen (`drawTitle`) |
| P1-4 | **Second gamepad for local co-op P2** (and pad path for `G.p2pick` class select) | Couch co-op is half-broken with two pads (G4) | `teltnaug.html`: `pollGamepad()` (single-pad read) → enumerate `navigator.getGamepads()` and bind pad[1] to P2; extend p2pick handler (keyboard-only today); regression in `tests/testpad.js` style probe |
| P1-5 | **Difficulty tiers (Casual / Normal / Brutal)** built from existing assists + `drain`/spawn scalars | Assists are hidden toggles, not a difficulty choice (G5) | `teltnaug.html`: add `OPT_ROWS` cycle row or title-screen selector; map tier → `{drainMul, spawnMul, bossHpMul}` applied in `newPlayer()`/`spawnEnemy()`/`BOSS_DEFS` scaling; flag hiscore rows like assists do |
| P1-6 | **Visible crash/error surface:** after N frame errors, show an overlay with error message + reload hint instead of silent freeze | A frozen canvas with no explanation is a support nightmare (G6) | `teltnaug.html` `frame()` catch (line 3787): escalate `window.__gErr` ≥ threshold to `G.state='crash'` + draw message; keep loop alive; probe in `tests/crashhunt.js` |

### P2 — nice-to-have polish

| ID | Feature | Touch points |
|----|---------|--------------|
| P2-1 | Fix opts-screen note/help vs BACK-chip collision on touch (known bug) | `drawOpts` in `teltnaug.html`; follow the §27 touchprobe pattern from `tests/touchprobe.js`; re-run `menulayoutprobe.js` |
| P2-2 | Fix doc drift: README "57 suites" → 68; delete or populate empty `tools/` | `README.md`, `tools/` |
| P2-3 | Audio mixer: music + SFX volume sliders (persist in `OPTS`) | `OPT_ROWS` (line 206), `ac()`/`SND` synth (line 94+), `musicTick` (line 163) |
| P2-4 | Custom seeds: seed input on title (or `?seed=` URL param), seed shown on death screen for sharing | `setSeed` call site (line 371), `startRun()` (line 369), daily-board pattern (`dailyLoad`, line 290) |
| P2-5 | PWA: web manifest + service worker + install prompt; offline play | `teltnaug.html` `<head>`, new `sw.js`, `assets/manifest.json` extension |
| P2-6 | First-run tutorial / control hints overlay (dismissible, remembered in `OPTS`) | title-state draw path; reuse `OPTS` persistence (`optsSave`/`optsLoad`, line 223) |
| P2-7 | Browser E2E smoke (Playwright): load page, start run, assert canvas renders + no console errors | New `e2e/` dir; complements the stub-based probes (G12) |
| P2-8 | Gamepad haptics (rumble on hit/boss telegraph) where supported | `pollGamepad()` + `vibrationActuator` API |
| P2-9 | Split `teltnaug.html` into modules **only if** the file passes ~6k lines or CI needs per-module tests; keep single-file build output | `tests/run_all.sh` extraction step; only after P1-2 CI exists (G13) |

---

## 4. Suggested implementation order

Rationale: stop the bleeding first (CI protects everything after), then close player-facing dead-ends, then polish. Each item is independently shippable and probe-gated, matching the repo's existing "one verified task at a time" workflow in `tasks/bug-backlog-plan.md`.

1. **P1-2 CI** — half a day; zero risk to game code; every later change gets automatic regression coverage.
2. **P1-1 Pause menu** — biggest player-facing dead-end; small, self-contained diff; new `pauseprobe.js`.
3. **P1-6 Crash surface** — small; rides on the same `frame()` area as pause work; prevents "frozen game" reports.
4. **P1-3 Version + release process + deploy script** — needed before any of the above ships; also fixes G8 doc drift as a side quest.
5. **P1-5 Difficulty tiers** — medium; touches balance scalars, so land it with CI green and a focused probe.
6. **P1-4 Second gamepad** — medium; touches input polling shared by all modes; needs the widest regression sweep (testpad, touch, coop probes).
7. **P2-1 → P2-4** (opts collision, doc drift, mixer, seeds) — polish queue, any order.
8. **P2-5 → P2-8** (PWA, tutorial, E2E, haptics) — expansion queue.
9. **P2-9** — revisit file splitting only when pain is real.

---

## 5. Implementation checklist (executable by workers)

Each step: reproduce → focused regression probe → implement → `bash tests/run_all.sh` green → `(cd server && npm test)` green → update `CHANGELOG.md` → commit. Do not push without explicit approval.

- [x] **1. CI (P1-2):** create `.github/workflows/ci.yml` — jobs: `game` (checkout, setup-node 22, `bash tests/run_all.sh`), `relay` (`cd server && npm ci && npm test`). Verify: push branch, Actions green; deliberately break a probe once to confirm red. — done 2026-12-17 (t_66924d49, 8a25309): game + relay jobs on main/feat/fix/chore pushes and PRs; the P2-7 `e2e.yml` lane runs nightly and on `v*` tags.
- [x] **2. Pause menu (P1-1):** in `teltnaug.html`, replace binary `G.paused` toggle (line 3444) with a pause menu (Resume / Restart run / Quit to title; keyboard + pad d-pad/A/B nav reusing the 2026-12-07 menu-nav pattern). Quit routes co-op runs through `netLeave()` (line 3982). Draw at the `drawOverlayMsg('PAUSED'…)` site (line 2788). Add `tests/pauseprobe.js` (menu opens, each row acts, online quit notifies guest); register in `run_all.sh`. — done 2026-12-17 (t_66924d49, 1306741): three rows across keyboard/touch/pad with `PAUSE_GEO` as the single hit-test source; online runs shrink to Resume/Quit via `netLeave`; pauseprobe (27 checks).
- [x] **3. Crash surface (P1-6):** in `frame()` catch (line 3787), after ≥10 consecutive frame errors set `G.state='crash'` and draw the `window.__gErrMsg` + "reload the page" hint; loop stays alive. Extend `tests/crashhunt.js` to force a throw and assert the overlay state. — done 2026-12-17 (t_66924d49, 0360727): terminal `crash` state paints message + count + F5 hint; crashsurfaceprobe. (SF-2 in docs/REVIEW.md tracks the remaining pre-draw-throw gap.)
- [x] **4. Version & release (P1-3):** add `VERSION` const next to `NETVER` (line 3899) + root `package.json` mirroring it; render on title screen; create `scripts/deploy.sh` from the `docs/DEPLOY-RELAY.md` manual steps (game HTML + relay); tag `v0.3.0` at current HEAD after first CI-green commit; fix README test count (57→68) and remove/populate empty `tools/`. — done 2026-12-17 (t_66924d49, 470d992): `GAME_CFG.version` + title badge, root `package.json`, `scripts/deploy.sh`, README counts fixed. v0.4.0 published to erickorth.com/teltnaug 2026-12-17 (t_86765af3); **no git tag exists yet** — tagging rides the next release.
- [x] **5. Difficulty (P1-5):** add difficulty cycle (Casual/Normal/Brutal) to `OPT_ROWS` + title or opts; apply `drainMul`/`spawnMul`/boss-HP multipliers in `newPlayer()`, `spawnEnemy()`, `BOSS_DEFS` scaling; decide + document hiscore-flagging behavior; probe `tests/diffprobe.js`. — done 2026-12-17 (t_66924d49, 5539651): `GAME_CFG.difficulties` table applied at the four choke points (drain ×0.5/×1/×1.5, spawn cap ×0.7/×1/×1.35, interval ×1.4/×1/×0.75, boss HP ×0.75/×1/×1.4); casual flags hiscores like an assist; diffprobe.
- [x] **6. Second gamepad (P1-4):** change `pollGamepad()` to index pads (`getGamepads()[i]`), bind pad[1]→P2 in local co-op, add pad path to `G.p2pick` class select; extend the testpad probe with a two-pad stub; verify online-guest pad path still uses pad[0] only. — done 2026-12-17 (t_ae652f75, 56e5390..f44c96d, merged into main ee287c9): `pollPads()` enumerates every pad — pad[1] drives P2 when local couch co-op is armed and `!NET.role` (guests stay pad[0]-only); p2pick is pad-navigable (▶ cursor, A confirm, B cancel); per-pad edge memory; plus the `rndSpot` solid-tile fix (grail-on-locked-door softlock, 3/300 → 0/300). twopadprobe (32 checks).
- [x] **7. Opts touch collision (P2-1)** — done 2026-12-17: touch-aware `drawOpts` anchored to the last row (note clears the chip; touch drops the keyboard help and uses the below-chip tap hint — merchant pattern; gate is `menuTouchShown()`, the same predicate `drawTouch` uses). touchprobe §28 + menulayoutprobe re-run.
- [x] **8. Mixer (P2-3)** — done 2026-12-17: MUSIC/SFX rows (0/25/50/75/100 % percent-cycle, whitelist-persisted), per-channel gain in `beep()`, zero-gain channels allocate no oscillator, run-start fanfare `SND.start` rides the SFX relay. `mixerprobe` 18 checks.
- [x] **9. Seeds (P2-4)** — done 2026-12-17: `?seed=` param (numeric or FNV-1a text), deterministic level-1 replay pinned by `seedprobe`, seed printed on title/over/win, `G.runSeed` carried across both `G`-replacing rebuilds; daily keeps precedence. (Title-screen seed *entry* UI omitted — the URL param covers sharing; revisit if users ask.)
- [x] **10. PWA (P2-5)** — done 2026-12-17: `manifest.webmanifest` + generated gem icons (`scripts/gen-icons.mjs`, zero-dep PNG encoder) + cache-first `sw.js` (per-entry precache); offline load verified in real Chromium by the E2E lane (`ctx.setOffline` + reload).
- [x] **11. Tutorial (P2-6)** — done 2026-12-17: first-run HOW TO PLAY overlay (world frozen via `G.paused`), dismiss on any key/tap/pad, `OPTS.tutorialSeen` persisted; online runs skip it. `tutorialprobe` 20 checks.
- [x] **12. E2E (P2-7)** — done 2026-12-17: `tests/e2e/e2e.mjs` (Playwright, real page): load + paint, run start, zero console errors for 10 s, manifest/SW/offline-reload assertions; nightly + `v*` tag + manual via `.github/workflows/e2e.yml`.
- [x] **13. Haptics (P2-8)** — done 2026-12-17: guarded `dual-rumble` on player hit + boss skill/charge telegraph crossings (each countdown checked independently); `hapticsprobe` 11 checks incl. no-actuator silence.
- [ ] **14. Module split (P2-9)** — **deferred by the plan's own condition**: `teltnaug.html` is ~4.4k lines, under the ~6k threshold, and CI does not need per-module tests (the sed-extraction gate works). Revisit when the file passes 6k lines or a second maintainer hits merge pain.

---

*Audit method: repo inspected at commit `4ed3c3b`; test suites executed live during this audit (game suite 68/68 exit 0; relay 7/7 pass); no commits, pushes, or deployments performed.*