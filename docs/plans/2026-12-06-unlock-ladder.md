# Unlock Ladder v1 — feat-gated "earned" unlocks (2026-12-06)

User direction 2026-12-06: "What else can we do to make this fun??" → idea #2 (unlock
ladder) chosen: "Unlock conditions for classes/perks/cosmetics — every unlock is a
reason to return."

## Scope (one cohesive change)

The souls economy already exists (`UNLOCK_ITEMS`, `buyUnlock`, merchant screen on `M`,
`bankSouls` = gold/500 at run end, 13 achievements in `ACH`, per-type kill counts in
`BEST`). v1 adds a second acquisition path — **earned unlocks derived from
achievements** — with three feats:

| id | feat (ACH id) | effect | kind |
|----|---------------|--------|------|
| `dragonskin` | `dragon` (DRAGONSLAYER, slay a dragon) | burn & poison **status** DoT on the player is halved (`pDot *= 0.5`, P1 only; tile poison untouched) | defensive |
| `bounty` | `exterminator` (EXTERMINATOR, 100 lifetime kills) | `bankSouls` pays +25% (`gold/500 × 1.25`) — speeds the ladder itself, meta-only, cannot touch hiscore boards | economy |
| `crowned` | `crown` (HOLLOW CROWN, slay the Ascended) | cosmetic: small gold crown above P1's head in `drawPlayer` | flex |

### Non-goals / invariants

- No new classes, no new save keys (earned state is **derived** from persisted `ACH` —
  `deriveEarned()` runs at boot after `metaLoad()` and inside `ach()`; old saves with
  the feats already earned get the unlocks retroactively on next load).
- Default runs unchanged: every effect is gated on `UNLOCKS.<id>` and none are owned
  by default. Boards/scores unaffected (souls never feed hiscores; daily/rush runs
  still don't feed the meta).
- Co-op: host-authoritative — effects apply to P1 (host) only; guests never write meta
  (existing `metaSet` guard) and mirror snapshots, so guests are untouched.
- Keyboard-only paths and all existing menu paths preserved (merchant number keys
  already index `UNLOCK_ITEMS.length`).

## Tasks

1. [x] Recon: souls economy, merchant draw, `ach()`, `tickStatuses`/`pDot` (:1580),
   `drawPlayer` (:2465), `__metaReset` (:3847), metaprobe harness (15 checks).
2. [x] `UNLOCK_ITEMS`: add `req:'<achId>'` + 3 earned entries (never purchasable — `buyUnlock` refuses any `req` item outright).
3. [x] `reqMet(it)` + `deriveEarned()` (persist via `unlocksSave`, floater
   `EARNED: <name>` during play); called at end of `ach()` and as the **last statement
   before `</script>`** — NOT beside `metaLoad()`: `metaSet` reads `NET`, which is
   declared ~3,500 lines later, so an early boot call TDZ-throws on saves that have
   earned unlocks (caught in live verify of publish 1; pinned by a metaprobe
   localStorage-stub regression check).
4. [x] `buyUnlock`: refuses feat-gated ids (`if(it.req)return false;`) — earned items
   are never purchasable; purchased rows keep the `OWNED` badge.
5. [x] Effects: `pDot *= 0.5` when `UNLOCKS.dragonskin && p===G.player` (status DoT on
   the host's own player only — tile poison, enemy DoT, damage/AI untouched);
   `bankSouls ×1.25` when `UNLOCKS.bounty` (meta-only, cannot touch hiscore boards);
   gold crown glyph at end of `drawPlayer` when `UNLOCKS.crowned && p===G.player`.
6. [x] `drawMerchant`: 7 rows on single-sourced `MERCH_Y0=252`/`MERCH_PITCH=42`
   (shared by draw + touch hit-test — the old 290/54 magic numbers were duplicated);
   badges `EARNED`/`READY`/`feat locked`/`OWNED`/price; feat rows append
   `[feat: <ACH name>]` — **name only**: with the feat description the row measured
   949 px on a 960 px canvas (full-bleed), name-only measures 709 px; footer becomes
   dynamic `PRESS 1-<UNLOCK_ITEMS.length>`.
7. [x] Tests: `tests/metaprobe.js` §7 — derivation idempotent + retro-unlock on boot,
   feat-purchase refusal, dragonskin DoT halving measured (burn 11.52 → 5.76 over 120
   frames × 16 ms), bounty banking (2000 g → 5 souls vs 4), crowned renders, merchant
   7-row geometry from captured `fillText`, dynamic hint, boot TDZ regression.
8. [x] Full suite green ×2 (68/68 exit 0), published per discipline, live browser
   verify (seeded `{dragon,crown}` → EARNED rows retro-derived; crown confirmed above
   the player's head by vision on a fresh run), records, commit, push.

## Shipped — 2026-12-07

- **Live build:** sha256 `95445b4e8e1d9e5f7e8040f07b78fe97e06b836dda2644ff1e416d0e46bf9867`
  (226,604 B), backup `index.html.bak-unlockladderfit-20261207T174409Z`; local ==
  server == public, HTTP 200.
- **Publish lineage:** build 1 `cb7ada5c…` (TDZ boot crash — page dead for anyone with
  dragon/crown feats; superseded same day) → build 2 `4ab535ce…` (TDZ fix, live-verified
  retro-derive) → build 3 `95445b4e…` (feat-hint fit 949→709 px + coprobep hardening).
- **Test state:** metaprobe 29/29 `ALL_META_TESTS_PASS`; suite 68/68 exit 0 ×2.
  `coprobep` hardened test-only (team-wipe → entry now waits up to 12 frames — P1 can
  land DOWNED while P2's projectile resolves a frame later; plus a legible guard
  replacing the TypeError crash seen in one suite-load run, 0/20 standalone flakes).
- **Known cosmetic (backlogged, pre-existing):** `TAP AN ITEM TO BUY` (teltnaug.html
  `:3733`, `VH-14`) overlaps the `× BACK` chip outline on the merchant screen —
  positions untouched by this change.

## Verification

- `node tests/metaprobe.js` → `ALL_META_TESTS_PASS` (new checks included).
- DoT measurement: same burn setup, hp loss with vs without `dragonskin` ≈ 0.5.
- Banking: gold 2000, die → `__souls()` delta 5 with `bounty`, 4 without.
- Merchant layout: no text past canvas edge (menulayoutprobe + browser vision).