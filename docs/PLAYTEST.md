# Manual Playtest Checklist

The automated suite (`npm test` / `bash tests/run_all.sh`, 77 probes) plus the nightly
Playwright lane (`tests/e2e/`) cover logic, state, saves, generation, and error-free boot.
What they cannot cover: how the game *feels*, what it *sounds* like, and whether it is
*readable* on real hardware. Run this checklist before every release build.

- **Build:** `teltnaug.html` (open directly, or `npm run build` → `dist/`)
- **Time:** ~20–30 minutes
- **Record:** date, build/commit, device, pass/fail + notes per item

## Feel & control

1. **Movement response** — Arrow keys move instantly; no input lag or sticky keys after
   rapid direction changes. Attack (Space) fires on press, not on release.
2. **Combat readability** — When hit, you can tell *what* hit you: enemy contact, hazard
   (spikes/fire), or drain. Knockback and the low-HP pulse read clearly mid-fight.
3. **Dash feel** — Shift dash has a distinct wind-up/commit; you cannot dash through walls
   or cancel it at will. On touch devices the dash button is reachable without moving.
4. **Pause & menu flow** — P opens pause mid-combat; RESUME/RESTART/QUIT all work;
   resuming returns to the exact same moment (no lost state, no free hit).

## Audio (listen on speakers AND headphones)

5. **Mixer rows** — Options → Music/SFX volume rows: each slider row audibly changes its
   bus; muting SFX silences hits/deaths but music continues (and vice versa).
6. **No audio glitches** — Level transitions, boss fanfare, and game-over sting do not
   clip, overlap wrongly, or leave a stuck looping tone.
7. **First-audio unlock** — On a fresh load, the first user input starts audio cleanly
   (browsers block autoplay); no double-start or delayed first blip.

## Readability & presentation

8. **HUD legibility** — HP bar, keys, gold, level, and lives are readable at a glance
   against both dark and bright rooms; low-HP state is obvious without reading numbers.
9. **Text fit** — No truncated or overflowing strings in: score entry (3 initials),
   hiscore table (long names like `WIZ99`), shop item names, achievement popups,
   and the win screen. Check at the smallest supported window size.
10. **Tutorial (first run only)** — On a fresh profile the first-run tutorial appears,
    freezes the world, and dismisses on any input; it never reappears after dismissal
    (reload to confirm persistence).

## Touch & device (phone/tablet)

11. **Touch controls** — D-pad and buttons respond where drawn (no dead zones/ghost taps);
    opts layout adapts to touch (auto-detected or forced in Options); two-thumb play is
    comfortable in portrait and landscape.
12. **Haptics** — On a device with vibration, hits/deaths trigger rumble; on devices
    without it (or when disabled) nothing errors.

## Persistence & offline (real browser, not the probe stub)

13. **Save integrity across reload** — Change options (difficulty, volumes, a keybind),
    earn a hiscore, reload: everything persists. Then corrupt one key via DevTools
    (`localStorage.setItem('teltnaug_opts_v1','{{{')`), reload: the game boots to a
    playable title with default options (this is covered by `saveprobe.js`, but verify
    the *browser* path too — private mode / quota errors behave the same).
14. **Offline / PWA** — With the service worker installed, turn off the network (or use
    DevTools offline): the game still boots and plays a full run from cache. Install prompt
    works; icons render.
15. **Seeded replay** — Load `teltnaug.html?seed=TESTSEED1`, play, die, reload with the
    same URL: the level layout matches (same rooms/doors/locations). Different seed →
    different layout.

## Netplay (optional, needs two devices)

16. **Co-op smoke** — Host a game, join with the code from a second device: both players
    spawn, act, and the shared run ends cleanly for both (see `docs/ONLINE-COOP.md`).

---
*Anything that fails here is a release blocker unless explicitly waived in the release
notes. File automated probes for anything on this list that later proves scriptable.*