# Online co-op (Teltnaug vs a friend, over the internet)

**Play now: <https://erickorth.com/teltnaug/>** — every completed, test-green feature is published to this URL. Copy `teltnaug.html` to
`root@72.60.65.251:/var/www/html/teltnaug/index.html` and copy any referenced `assets/` files to the matching paths beneath `/var/www/html/teltnaug/assets/` (no container restart needed). Use SSH key `~/.ssh/nagomiayako`, create a timestamped HTML backup first, and verify local/remote checksums plus public HTTPS responses after upload.

Press **G** at the title → **H** to host (share the 4-letter room code) or **J** to join with a code.
Host and guest each pick a class; then the dungeon is co-op — the host's machine simulates,
the guest's screen mirrors it over `wss://erickorth.com/teltnaug-ws`.

- Guest controls: same keys as solo P1 (WASD/arrows + attack). To the host you are player two.
- Cards: each level-up card belongs to whoever leveled up — that player decides. Team cards: host decides (v1).
- Shop: both players see the same four items and shared team gold. The host buys for P1 with `1`–`4`; the guest uses `1`–`4` to request a purchase for P2. The host validates stock, gold, and duplicate requests. Locally, P1 uses `1`–`4` and P2 uses `I`/`J`/`K`/`L` to buy for their own character; the host advances with Enter.
- If the connection drops: the host continues solo; the guest returns to the title with a reason.
- Nothing online touches the guest's souls/unlocks/high-scores — the host's save owns the run.
- Playing locally/offline is completely unaffected: no network code runs unless you host or join.

Server code + deployment: `server/` and `docs/DEPLOY-RELAY.md`.
Full design: `docs/plans/2026-11-15-online-coop.md`.

Latest visual deployment: 2026-12-05, Phase 5 environment art — five themed environment tilesets, sprite-first map renderer, and the live-QA fix-forward (interior wall-mass frames, theme-independent door palette). Published v1→v3; live HTML SHA-256 `9013510fa0c8e4e7eefedaf8e7d4a4f8746834c5a32da0654920b85b8edcf6ba` at commit `1cd7436`+ (HTML unchanged v2→v3, sheets at `4e1ef37`); local/remote/public HTTPS checksums verified for all five env sheets. Production backups: `assets/env.bak-envartv2-20261205T043122Z`, `index.html.bak-envartv1-20261205T030619Z`, `index.html.bak-envart-20261205T023937Z`, `index.html.bak-bossart-20261205T012148Z`. Per-sheet SHA-256 record: CHANGELOG `### Published` under the Phase 5 entry. See the visual-overhaul plan for all per-hero deployment records.
