# Changelog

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
