# Gauntlet Visual Art Bible

## Direction

Gauntlet uses refined 16-bit dark fantasy: crisp SNES-era pixel art, readable top-down silhouettes, restrained animation, and modern light and impact effects. Gameplay information always wins over decoration.

Reference: `visual-direction-16bit-v1.png`.

## Rendering Contract

- World grid: 32×32 logical pixels.
- Hero and common-enemy frame: 32×32 pixels.
- Large-enemy and boss frames: integer multiples of 32; artwork may exceed the collision body.
- Native asset scale: 1×. Upscaling uses integer nearest-neighbour sampling only.
- World positions, sprite destinations, pivots, and camera offsets are rounded to whole pixels at draw time.
- Image smoothing is disabled whenever the canvas context is initialized and before sprite batches.
- Collision, attack reach, and timing continue to use simulation data, never image bounds.
- Every sprite draw must return to the existing primitive renderer when its image or frame is unavailable.

## Sprite-Sheet Layout

Sheets are horizontal frame strips grouped into rows by animation and direction. Frames are addressed through the manifest rather than hard-coded coordinates.

Direction order: `down`, `left`, `right`, `up`.

Hero animation minimums:

| State | Frames per direction | Loop |
| --- | ---: | --- |
| idle | 2 | yes |
| walk | 4 | yes |
| attack | 4 | no |
| hurt | 2 | no |
| downed | 4 total | no |

The first Warrior production slice uses dedicated sheet frames for idle, walk, and attack. Its short hurt reaction alternates the two directional idle silhouettes with a two-pixel recoil, and its persistent co-op downed pose reorients the final directional attack silhouette. This keeps the first shipped sheet compact while preserving distinct visual states; dedicated hurt/downed artwork remains the quality target for the later all-hero polish pass.

Generated sheets that do not return reliable alpha may be produced against a uniform `#00ff00` field, chroma-keyed before resizing, and inspected after conversion. Chroma sources are archival only; runtime sheets must be RGBA PNGs with transparent gutters and no green fringe.

Manifest animation names use lowercase kebab-case. Asset keys use dotted namespaces, for example `hero.warrior`, `enemy.skeleton`, and `boss.bone-colossus`. Filenames use lowercase kebab-case.

## Pivots and Bounds

- Hero/common enemy pivot: bottom-center at `(16, 27)` in a 32×32 frame.
- Flying enemy pivot: bottom-center of its projected ground shadow, not its body center.
- Boss pivot: bottom-center of the occupied ground footprint, declared per sheet.
- Effects use an explicit center or origin pivot in the manifest.
- Soft shadows are centered on the pivot and remain stable across animation frames.
- Transparent padding is allowed only to keep a stable frame grid and pivot.

## Semantic Palette

These colors define relationships, not a mandatory one-to-one paint list. Asset ramps may add intermediate shades while preserving the hierarchy.

| Token | Hex | Use |
| --- | --- | --- |
| `ink-deep` | `#100d18` | outer outlines, deepest void |
| `ink-soft` | `#211a2c` | inner outlines, dark material separation |
| `stone-shadow` | `#302b3d` | cool masonry shadow |
| `stone-mid` | `#565269` | neutral dungeon stone |
| `stone-light` | `#89869a` | worn stone edge light |
| `bone-shadow` | `#6f624d` | aged bone shadow |
| `bone-mid` | `#b7a77f` | bone and parchment |
| `bone-light` | `#ead9a6` | bone highlight, readable text accent |
| `iron` | `#3f4855` | weapons, frames, locks |
| `silver` | `#9caeb8` | metal highlight |
| `gold-shadow` | `#8a5428` | antique gold shadow |
| `gold` | `#d49a3a` | rewards, selected controls |
| `gold-light` | `#ffd76a` | rare highlight, objective emphasis |
| `blood` | `#a9363e` | damage and danger |
| `ember` | `#e35b36` | fire core and volcanic accents |
| `flame` | `#ffb347` | hottest fire highlight |
| `moss` | `#527a4c` | crypt vegetation and poison support |
| `mana` | `#4f86d9` | magic resource and cool spell cores |
| `arcane` | `#8d62c7` | abyss magic and elite effects |
| `spirit` | `#6dc7bd` | ghosts, healing, revive cues |
| `paper` | `#d4c39a` | primary warm UI text |

Class accents remain orange (Warrior), rose (Valkyrie), green (Elf), blue-violet (Wizard), and gold (Paladin). Accents identify ownership; they do not replace material shading.

## Light, Shadow, and Outline Rules

- Default key light comes from upper-left. Top and left planes receive the light ramp; lower-right planes receive shadow.
- Outer silhouettes use `ink-deep`, normally one pixel thick. Avoid double-thick outlines except on bosses or focal UI art.
- Interior separations use `ink-soft` or the darkest local material shade.
- Living ground units receive a soft, flattened oval shadow at roughly 35% opacity. Shadows do not rotate with facing.
- Emissive pixels are reserved for fire, magic, portals, objectives, and boss phase cues. They may break the outline sparingly.
- Highlights form deliberate clusters; avoid isolated single-pixel noise.
- Damage telegraphs must remain legible in grayscale and under reduced effects.

## Environment Rules

- Crypt: cool gray stone, moss, iron, low amber torchlight.
- Catacombs: warm umber masonry, bone, alcoves, dusty gold light.
- Volcanic ruins: charcoal basalt, ember seams, orange-red local light.
- Abyss: violet-black stone, arcane marks, cyan-violet emissive crystals.
- Floor variation must not resemble pickups, traps, doors, or projectiles.
- Wall top edges and blocked boundaries remain readable even without lighting effects.
- Props never cross a collision boundary or hide a hazard silhouette.

## UI and Typography

- UI frames use dark iron and stone, one-pixel inner highlights, antique-gold selection states, and parchment text surfaces only where contrast benefits.
- Body copy remains a system monospace fallback until a licensed bitmap font is added: `monospace`.
- Text must remain readable if all image assets fail.
- Minimum gameplay text size is 12 CSS/logical pixels; critical HUD values use at least 14.
- Color is never the only state indicator: selection, disabled, danger, and readiness also use shape, border, icon, or text changes.

## Asset Acceptance Checklist

Each asset must pass all items before integration:

- Correct transparent background and exact manifest dimensions.
- Stable pivot with no visible foot sliding or frame-to-frame crop jitter.
- Hard pixel edges with no resampling halos or semi-transparent fringe pixels.
- Silhouette identifiable at 1× and in grayscale.
- Palette and upper-left lighting match this document.
- Animation state and facing are unambiguous during normal-speed play.
- Attack anticipation is visible before the existing damage frame.
- Artwork does not imply a larger or smaller collision area than gameplay uses.
- Critical hazards, projectiles, doors, pickups, P1/P2 markers, and boss telegraphs remain visible nearby.
- Missing-sheet and missing-frame tests visibly fall back to primitives.

