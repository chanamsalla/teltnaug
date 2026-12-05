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

Latest visual deployment: 2026-12-05, milestone boss art phase — all five bespoke boss sheets (Bone Colossus, Cinder Wyrm, Mirror Witch, Storm Titan, Sabbra Ascendant) + updated manifest. Production backup: `index.html.bak-bossart-20261205T012148Z`. HTML SHA-256 `2a7b86080286b6e3e74e5f2fee348c5ef50f955cfe5b3af1ed915721740fe550` at commit `228a684`; local/remote/public checksums verified. See the visual-overhaul plan for all per-hero deployment records.
