# Online co-op (Gauntlet vs a friend, over the internet)

**Play now: <https://erickorth.com/gauntlet/>** — every completed, test-green feature is published to this URL. Copy `gauntlet.html` to
`root@72.60.65.251:/var/www/html/gauntlet/index.html` and copy any referenced `assets/` files to the matching paths beneath `/var/www/html/gauntlet/assets/` (no container restart needed). Use SSH key `~/.ssh/nagomiayako`, create a timestamped HTML backup first, and verify local/remote checksums plus public HTTPS responses after upload.

Press **G** at the title → **H** to host (share the 4-letter room code) or **J** to join with a code.
Host and guest each pick a class; then the dungeon is co-op — the host's machine simulates,
the guest's screen mirrors it over `wss://erickorth.com/gauntlet-ws`.

- Guest controls: same keys as solo P1 (WASD/arrows + attack). To the host you are player two.
- Cards: each level-up card belongs to whoever leveled up — that player decides. Team cards: host decides (v1).
- Shop: host drives it for the team (v1).
- If the connection drops: the host continues solo; the guest returns to the title with a reason.
- Nothing online touches the guest's souls/unlocks/high-scores — the host's save owns the run.
- Playing locally/offline is completely unaffected: no network code runs unless you host or join.

Server code + deployment: `server/` and `docs/DEPLOY-RELAY.md`.
Full design: `docs/plans/2026-11-15-online-coop.md`.

Latest visual deployment: 2026-11-15, Paladin sprite slice. Production backup: `index.html.bak-paladin-20261115T2310Z`. See the visual-overhaul plan for all per-hero deployment records.
