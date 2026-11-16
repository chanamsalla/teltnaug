# Teltnaug rename

**Status: complete — published 2026-11-16**

## Completed

- [x] Renamed the game entry point, generated source, relay package, tests, and project documentation to Teltnaug.
- [x] Moved the public game to `https://erickorth.com/teltnaug/` and retired the previous path.
- [x] Changed the co-op endpoint to `wss://erickorth.com/teltnaug-ws` and deployed the relay on the `teltnaug-net` Docker network.
- [x] Added browser-storage migration so existing scores, options, sound settings, souls, and unlocks copy to the new keys on first read.
- [x] Added `tests/brandprobe.js` for save migration coverage.
- [x] Backed up the previous web directory, relay source, and Caddy configuration on the server under `/var/backups/teltnaug-migration-20261116T224058Z/`.
- [x] Verified the new page returns HTTP 200, the previous path returns 404, and the public relay smoke test passes.
- [x] Scanned repository file contents and names for stale product references; none remain.

## Verification

- `tests/brandprobe.js`: passed.
- `server/smoke.mjs`: passed against the deployed WebSocket relay.
- `https://erickorth.com/teltnaug/`: HTTP 200.
- `bash tests/run_all.sh`: all probes passed except the class probe's Warrior cleave case, which reported two targets instead of three on both runs. The milestone boss probe failed once on randomized projectile timing and passed on rerun.
- `git diff --check`: passed.
