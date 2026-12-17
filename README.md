# Teltnaug

A browser-based dungeon action game with procedurally generated levels and online co-op.

**Play now:** <https://erickorth.com/teltnaug/> — single HTML file, zero dependencies, zero install.

## How the game works

You are a hero descending 25 procedurally generated levels of the maze to seize the grail — and whatever waits beyond it.

**The run.** Each level is rooms and corridors carved fresh: clear monsters, find the key, unlock the door, reach the grail stair. Every 5th level a milestone boss guards the way (Bonequake → Cinder → … → Sabbra at level 25). Die and the run ends — but the souls you banked persist. Your **first run opens with a HOW TO PLAY overlay** (world frozen while you read; any key, tap, or button continues).

**Between levels.** Odd levels offer three upgrade **cards** (damage, speed, lifesteal, relics…); even levels summon a **merchant** selling boons for gold. Gold is shared between co-op heroes and becomes souls when the run ends.

**The dungeon fights back.** Five biomes rotate every three levels — Crypt, Catacombs (crumbling floors), Dragon's Lair (lava), Ice Crypt (slick momentum-slide tiles), Toxic Fen (poison). Dart traps, teleporter pads, secret walls that open on a bump, twin-room portals, Blood Shrines (30 hp for +2 damage all run), Gambler's Altars (50 gold, even money), and caged knights you can free into an escort ally.

**Souls & unlocks.** Souls bank at the end of every run (more with better play — the x3 run bonus kicks in at high gold). Spend them at the **Merchant of Boons** on the title screen for permanent unlocks: the Paladin class, starting bombs, regen charm, an extra life.

**The Hollow Crown.** Beat Sabbra without dying once and she *ascends* instead of dying — phase 5, every mechanic at once. Slay the Ascended and the Hollow Crown is yours: a hidden achievement and a +50 soul tithe.

**Extra modes.** Daily Challenge (date-seeded run, private streak), Boss Rush (endless milestone waves), achievements & bestiary, local co-op, and online co-op over a room code.

## How to play

### Keyboard — P1
| Key | Action |
|---|---|
| Arrows **or** WASD | Move |
| `Space` | Attack (hold to swing) |
| `Shift` | Dash — invulnerable burst (**Elf only**) |
| `B` | Bomb (opens locked doors, hurts everything) |
| `E` | Interact — shrines, altars, rescue caged knight (hold) |
| `P` | Pause — opens the pause menu: **Resume / Restart run / Quit to title** (arrows + `Enter`; `P`/`Esc` resume; souls bank before restart/quit, same as a death) |

### Keyboard — P2 (local co-op)
| Key | Action |
|---|---|
| `J` / `K` / `I` / `L` | Move (left / down / up / right) |
| `U` | Attack |
| `O` | Dash (Elf) |

### Controller (P1 / P2 / guest)
Standard Gamepad API — Xbox, PS4/5, Switch Pro. Left stick **and** d-pad move (0.3 deadzone), **A** attack & menu confirm, **X/B** dash (Elf), **right trigger** bomb, **Start** opens/closes the pause menu (d-pad navigates it, **A** confirms, **B** resumes).

**Second controller (local co-op):** a second plugged-in pad drives P2 once couch co-op is armed with `C` — stick/d-pad move, **A** attack, **X/B** dash (Elf), **Start** joins the run (on the P2 class pick: d-pad moves the cursor, **A** confirms, **B** cancels). P2 can mix keyboard and pad at the same time. *Online stays pad[0]-only: a guest's controller streams to the host, and the host's P2 is the remote guest.*

### Touch (phones & tablets)
Appears automatically on touch devices — never on a PC. Press anywhere on the **left half** to drop a floating thumb-stick (drag to move); right-side buttons are **A** attack (hold to swing), **B** bomb, **D** dash (Elf), **E** interact (appears near shrines/cages); corner icon opens the pause menu (rows are tappable; a tap anywhere else resumes). Menus are fully tappable — class circles, mode chips, card/shop zones, BACK buttons. Keyboard or controller input retracts the overlay instantly. Force it on/off in Options → `TOUCH CONTROLS` (auto / on / off). *Online: a guest's finger-stick streams to the host like a controller, and a `?join=CODE` link lets a phone join without typing the code.*

### Title screen keys
`1`–`5` pick class & start (Paladin unlocks at the merchant) · `C` arm local co-op (P2 then presses `Enter` — or the second pad's **Start** — and picks a class with `1`–`5` or the pad) · `G` online co-op · `D` daily challenge · `R` boss rush · `M` merchant of boons · `O` options (rebind attack/dash/pause; assists: reduced drain, gentle, no bosses; difficulty: casual / normal / brutal — casual flags your hiscore like an assist and scales the dungeon down, brutal scales it up; MUSIC/SFX volume 0–100 %; touch controls auto/on/off) · `A` achievements & bestiary.

**Seeded runs.** Open `?seed=4242` (or any text, e.g. `?seed=bring-it-on`) and every run this session plays the same dungeon — the seed is printed on the title and both end screens, so you can share it and compare runs. Daily challenge keeps its own date seed.

Shop screens take `1`–`4`; card picks take `1`–`3`.

### Online co-op
Host: title → `G` → host → share the 4-letter room code.
Guest: title → `G` → join → type the code. The host simulates everything (including the guest's hero); the guest streams input and mirrors the world at 20 Hz — map, doors, sounds, and screen shake all relay. Guests never touch local saves. If the connection drops, the run continues solo.

## How to run

### Build
There is no compile step — the game is one dependency-free HTML file (`teltnaug.html`); the browser is the runtime. For a deployable artifact tree (page + PWA shell + art + checksums), run:

```sh
npm run build          # -> dist/  (scripts/build.sh: syntax gate + bundle + SHA256SUMS)
```

What plays the role of a build gate is the probe suite below: `bash tests/run_all.sh` must exit 0 before any change lands, and GitHub Actions runs it (game probes + relay tests) on every push and PR. A nightly Playwright lane (`tests/e2e/`) exercises the real page in headless Chromium.

### Play it
The whole game is `teltnaug.html`. Either open the file directly in a modern browser (Chrome/Edge/Firefox/Safari), or serve the repo:

```sh
python3 -m http.server 8000
# → http://localhost:8000/teltnaug.html
```

Online co-op talks to the public relay (`wss://erickorth.com/teltnaug-ws`), so it works from a local file too. Gamepad access requires a secure context (https or localhost).

All progress — high scores, souls, unlocks, achievements, options (including difficulty) — persists in `localStorage` and survives reloads and browser restarts; a missing or corrupt store falls back to defaults instead of crashing. If the game ever hits persistent rendering errors it shows a **crash screen** with the error and a reload hint rather than freezing silently — reloading is always safe.

### Run the test suite
Every feature is pinned by headless Node probes (77 suites) — no browser needed:

```sh
bash tests/run_all.sh          # exit 0 = all green; regenerates tests/teltnaug.js from the HTML
bash tests/run_all.sh 2>&1 | grep '^FAIL'   # what broke?
```

Individual probes run standalone once extracted: `node tests/doorprobe.js`, etc.

The suite covers logic end to end — state-machine transitions (`stateprobe.js`), save/load
under corrupt/missing/hostile storage (`saveprobe.js`), scoring, and a full menu → play →
death → restart smoke session (`smoketest.js`). What probes can't verify — feel, audio
output, readability, touch, haptics, offline PWA — is a 16-item manual checklist in
[`docs/PLAYTEST.md`](docs/PLAYTEST.md), run before every release.

The Playwright E2E lane (P2-7) runs the **real page** in headless Chromium — load, paint, start a run, zero console errors for 10 s, and an offline reload through the service worker:

```sh
cd tests/e2e && npm install && node e2e.mjs    # or: npm run test:e2e from the repo root
```

It reuses any Chromium it finds (`$TELTNAUG_E2E_CHROME`, Playwright's registry, `~/.cache/ms-playwright`, or a system chrome). CI runs it nightly and on `v*` tags (`.github/workflows/e2e.yml`).

### Run the co-op relay yourself (optional)
The relay is a tiny Node WebSocket server (`server/`) that pairs host and guest by room code:

```sh
cd server
npm ci
npm test        # relay unit tests
npm start       # ws://127.0.0.1:8790
```

Production deployment (Docker behind Caddy at `wss://erickorth.com/teltnaug-ws`): see [`docs/DEPLOY-RELAY.md`](docs/DEPLOY-RELAY.md). `scripts/deploy.sh` automates the relay half (gates → scp → docker rebuild → public smoke; SSH target via `TELTNAUG_SSH_HOST`/`TELTNAUG_SSH_KEY`).

### Releases
Version lives in two places that must move together: `GAME_CFG.version` in the HTML (shown as a badge on the title screen) and `package.json`. Tag releases `v<X.Y.Z>` after CI is green on the release commit.

## Project layout

```
teltnaug.html        the entire game (one file: engine, art-as-code, audio synth, netcode)
manifest.webmanifest PWA install metadata (fullscreen landscape)
sw.js                cache-first service worker — offline play after one visit
assets/              production sprite sheets (manifest + heroes/ + enemies/; vector fallback if missing) + PWA icons
server/              online co-op relay (Node, Docker)
tests/               77 headless regression probes + run_all.sh gate + e2e/ (Playwright)
docs/                design plans, online co-op & relay deployment docs, manual playtest checklist
scripts/             build (artifact bundle) + deploy helper (relay redeploy with gates) + icon generator
CHANGELOG.md         dated release history
```

## Docs

- [Online co-op](docs/ONLINE-COOP.md) — protocol, states, guest mirror
- [Relay deployment](docs/DEPLOY-RELAY.md) — container, Caddy route, update flow
- [Manual playtest](docs/PLAYTEST.md) — 16-item release checklist for feel/audio/readability
- Design plans: [`docs/plans/`](docs/plans/)
