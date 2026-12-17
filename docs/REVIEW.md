# Code Review — teltnaug full-game change set (P1 + P2 + QA harness)

**Reviewer:** reviewer profile (independent, per kanban t_86765af3)
**Date:** 2026-12-17
**Reviewed:** `qa/test-harness` @ `4c36286` (diff vs `main` @ `4ed3c3b`, merge-base `4ed3c3b`): 15 commits, 34 files, +2574/−95 — P1 (pause menu, crash screen, difficulty, versioning, CI), P2 (mixer, seeds, touch opts, tutorial, PWA, haptics, E2E, packaging), QA harness (stateprobe, saveprobe, smoketest, PLAYTEST).

## Method (everything below was re-run, not taken on claim)

- `bash tests/run_all.sh` from a **fresh clone** of `qa/test-harness`: **77/77 suites PASS, exit 0**.
- Committed `tests/teltnaug.js` regenerates **byte-identical** from the HTML (git stays clean after a suite run) — the checked-in extraction is not stale.
- `tests/e2e` from a fresh clone: **10/10 PASS, exit 0** (cached chromium-1217).
- `bash scripts/build.sh` from clean state: syntax gate passes, bundle produced — but see SF-4 (checksums) and N-2 (dead weight).
- Targeted probes written for this review (stale-peerV reproduction, asset dead-weight analysis, live-site HTTP mapping, VPS deploy layout inspection).
- **Live publish verified:** the v0.4.0 build was deployed to erickorth.com/teltnaug during this review (checksum-identical to the clean-room `dist/`) and smoke-tested on real Chromium: page paints, SW activates with scope `/teltnaug/`, shell precached (4 entries), offline reload of `/teltnaug/teltnaug.html` paints, zero page errors.
- Full read of the diff: game code (+338/−95), all 9 new probes, CI/e2e workflows, build/deploy scripts, sw.js, manifest, docs.

## What checks out (verified, not assumed)

- **Test quality is real.** Probes assert exact scalars (casual drain ×0.5 / brutal ×1.5 at 1e-12), the full state graph including every transition the code can produce, 16 child-process boot-corruption scenarios (`__proto__` pollution, `Infinity` souls, wrong types, dead storage), geometry-box overlap checks, and dual-rumble call counting with mute/online guards. No trivial `!==undefined` assertions found.
- **Save/load integrity.** Every persistence key has corrupt/wrong-type/adversarial fallbacks to defaults; memory fallback when storage dies mid-session; legacy key migration; `deriveEarned()` ordering (TDZ) fix is correct and commented.
- **Input edge cases.** `visibilitychange` clears keys and analog state; guest pause lockout holds; `p2pick` gating precedes the pause menu; touch routing is correct on all three input paths (keyboard/touch/pad) for pause, tutorial dismiss, and menu navigation — taps during play hit stick/attack only when `!G.paused`, else fall through to `menuTap`.
- **Mixer.** 0% allocates no oscillator; mute wins; per-channel independence; defaults preserve pre-mixer volume; the `SND.start` fanfare rides the host-only SNDQ relay wrapper correctly (`SND` is a `let` and the Proxy wraps methods, so guest replay works).
- **Seeds.** FNV-1a is stable; numeric shortcut correct; daily challenge precedence kept; `G.runSeed` survives both `G` rebuild paths (`restartRun`, `quitToTitle`); replay pinned for level 1 by seedprobe.
- **Tutorial.** World freeze verified (hp invariant over 60 frames); dismissed by any key/tap/pad with pad edges consumed; persisted under the whitelist; never shown online; `TELTNAUG_NO_TUTORIAL` hatch used correctly by `run_all.sh` and cleared by tutorialprobe; self-healing state guard in `draw()`.
- **Difficulty.** Normal is a byte-for-byte no-op (all scalars 1, pinned by diffprobe); casual assist counter and 0.6× multiplier wired through `assistCount`.
- **No debug prints or dead commented-out code** in the game code; the only `console.*` is the intentional first-error `console.error` in `frame()`. `drawTitleLegacy` is an intentional, documented rollback point, not dead code.
- Hardcoded values were genuinely moved to `GAME_CFG` where it mattered; remaining magic numbers are pre-existing layout constants, now single-sourced (`PAUSE_GEO`, `OPTS_GEO`, `VOL_STEPS`).

## Findings

### BLOCKERS

None.

### SHOULD-FIX

**SF-1. Stale `NET.peerV`/`NET.greeted` after `netLeave()` — solo runs keep the online pause menu until reload.** *(regression introduced by this change set; reproduced)*
`netClose()` (teltnaug.html:4240) and `netLeave()` (:4242) do not reset `NET.peerV`/`NET.greeted`, unlike `netDown()` (:4246) which does. `onlineRun()` (:61) and `pauseRows()` (:3627) are new consumers that treat `peerV` as "a peer is connected". Repro (probe in review workspace): host an online run → pause → QUIT TO TITLE → start a solo run → pause menu shows only `RESUME / QUIT TO TITLE` (RESTART RUN gone, hint says "online run: quit only"), and `restartRun()` (:3679) would refuse. Persists until page reload because nothing else clears `peerV` on the solo path.
**Fix:** in `netLeave()` add `NET.peerV=0;NET.greeted=false;` (or reset them in `netClose()` so every exit path matches `netDown()`).
**Test gap:** `tests/pauseprobe.js:83` manually zeroes `peerV` after the online-quit case, which masks the bug — after the fix, assert the quit path clears `peerV` itself.

**SF-2. Crash overlay is unreachable for errors thrown before `draw()`.**
`frame()` (teltnaug.html:4021-4039) wraps `pollGamepad → musicTick → update → netTick → draw` in a single try/catch. If the recurring error is in `pollGamepad`, `musicTick`, or `netTick` (all run in every state, including `crash`), `draw()` never executes and the crash screen is never painted — the player gets a silently frozen canvas, exactly the failure P1-6 exists to replace. The covered case works only because `crash` is absent from `WORLD_STATES`, so `update` stops throwing and `draw` recovers (pinned by crashsurfaceprobe).
**Fix:** give each stage its own try/catch (or hoist the crash check so `draw()` runs whenever `G.state==='crash'`), keeping the streak/threshold logic as-is.

**SF-3. Service worker does not intercept navigations — offline play fails at the canonical live URL.**
The fetch handler (sw.js:38-51) only responds to paths matching `CACHEABLE` (file extensions). The live entry URL `https://erickorth.com/teltnaug/` is a directory navigation; it is never intercepted, so an offline reload of the URL people actually use fails. **Confirmed live** (reviewer, real Chromium): with the SW registered via `/teltnaug/teltnaug.html` and a fresh context, `setOffline(true)` + navigate to `/teltnaug/` → `net::ERR_INTERNET_DISCONNECTED` / `chrome-error://` page, while the same offline nav to `/teltnaug/teltnaug.html` paints fine. (It can appear to "work" for a moment only because the browser's HTTP cache may still hold the directory HTML from an earlier online visit — fragile and time-boxed, not the SW doing its job.) The E2E lane passes because it navigates to `/teltnaug.html` directly. The comment at sw.js:35 ("navigation fallback is handled by the fetch handler instead") is inaccurate as written. P2-5's acceptance ("offline play after one visit") is therefore not met for the deployed URL.
**Fix:** in the fetch handler, before the `CACHEABLE` guard: `if(e.request.mode==='navigate'){e.respondWith(fetch(e.request).then(r=>{...cache ok...}).catch(()=>caches.match('./index.html')));return;}` — precache `./index.html` (the host's directory index) alongside `./teltnaug.html`, and correct the comment.

**SF-4. `build.sh` writes a `SHA256SUMS` that can never verify.**
`scripts/build.sh:29`: the redirect creates `SHA256SUMS` **before** `find . -type f` enumerates it, so the file hashes itself — its own entry is the hash of an empty file. Verified from a clean clone: `sha256sum -c SHA256SUMS` reports `./SHA256SUMS: FAILED` while every real file passes. The deploy-verification artifact is broken by construction.
**Fix:** `find . -type f ! -name SHA256SUMS | sort | xargs sha256sum > SHA256SUMS.tmp && mv SHA256SUMS.tmp SHA256SUMS`.

### NITS

**N-1. Crash screen reports the cumulative error count as "in a row".**
teltnaug.html:2818 prints `window.__gErr` (total since boot) in the string "N frame errors in a row". A session with 47 total errors and a 10-frame streak reads "47 frame errors in a row". Use the streak (or reword). The glitch banner's "glitch xN" is fine.

**N-2. `dist/` bundles 16.7 MB of dead pipeline source sheets.**
`scripts/build.sh:26` (`cp -r assets`) ships every `*-source-v*.png` (16 of 18 files, 88% of asset bytes — verified against `assets/manifest.json`, which never references them). The live host has never carried them. Exclude `*source*` from the bundle (or list runtime files explicitly) so the deploy artifact is ~2.2 MB.

**N-3. CI never runs on `qa/**` branches.**
`.github/workflows/ci.yml:10` filters `push` to `[main, 'feat/**', 'fix/**', 'chore/**']`; the QA harness branch (`qa/test-harness`) and any future `qa/**`/`review/**` work gets no CI. Add `'qa/**'` (or drop the branch filter and keep PR + push-to-main).

**N-4. README overclaims seed determinism.**
README.md:51: "every run this session plays the same dungeon" — the seed pins **level 1**; level 2+ layout draws diverge with play (the CHANGELOG's "replays the exact same level 1" is accurate). Reword to match.

**N-5. Online guests never see the run seed.**
`buildSnap()` (teltnaug.html:4192) does not carry `runSeed`, and `applySnap` never sets it, so the guest's over/win screens omit the seed line — P2-4's share-the-seed story reaches hosts only. Add `runSeed` to the snapshot (it is one scalar) if seed sharing in co-op is wanted.

**N-6. Version metadata drift.**
`tests/e2e/package-lock.json:3` still says `0.3.0` while `tests/e2e/package.json:3` says `0.4.0` (npm ci tolerates it, but bump the lock). README's "version lives in two places" is now three (`GAME_CFG.version`, root `package.json`, `tests/e2e/package.json`). Also: **no git tag exists for v0.4.0** (or anything) — P1-3's "tag the release after CI green" step has never been exercised; do it once CI is confirmed green on the release commit.

**N-7. Live web-root hygiene (pre-existing, outside this diff).**
`/var/www/html/teltnaug/` publicly serves a 14 MB `assets.bak-*.tar.gz` and 20+ `index.html.bak-*` files. Not sensitive (game art), but worth a cleanup pass and a backup-outside-webroot convention going forward.

**N-8. Duplicated opts geometry in the touch fallback.**
teltnaug.html:3861 hardcodes `{y0:112,pitch:32}` as the opts-menu fallback; `OPTS_GEO` (teltnaug.html:3452) is the single source of truth and would drift if tuned. Reference the constant.

## Verdict

**Needs one more pass — small, fully enumerated, ~15 lines total — before this is treated as done.** The change set is well-built: the test suite is meaningful (not decorative), the clean-room re-runs are green (77/77 + E2E 10/10 + build gate), and no blocker-class defect (data loss, crash-loop, broken core loop, save corruption) was found. But SF-1 is a player-visible regression this work introduced, SF-3 means a headline P2-5 acceptance criterion is not actually met at the deployed URL, and SF-4 makes the release-verification artifact fail by construction. None of the four requires redesign; all are localized with the fixes above.

**Ship guidance:** the built artifact is a strict improvement over what is live today (the live site still serves the pre-P1 `main` build) and was published to erickorth.com/teltnaug on review day per the task comment; the four should-fixes should land on a follow-up branch and be re-released (shell files `sw.js`/`manifest.webmanifest` are unaffected by SF-1, so a code-only hotfix can ship as a single-file `index.html`/`teltnaug.html` update without touching the PWA layer).
