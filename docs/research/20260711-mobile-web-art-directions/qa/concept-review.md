# Same-composition concept review

Reviewed artifact: `concept-contact-sheet.jpg`  
Original dimensions: four PNG files at 1536×1024  
Delivery dimensions: four WebP files at 1200×800, 139–184 KiB each

## Shared composition check

PASS. All four concepts preserve the same comparison anchors:

- central dark-teal crescent-staff summoner;
- orange fire fox lower-left;
- cyan stone golem lower-right;
- pale green spectral knight above-right;
- antlered boss near top center inside a red circular danger area;
- bone-mask enemy ring, dead tree left, shrine upper-right, rock clusters and amber crystals near bottom;
- pale cyan cone attack from hero toward upper-right;
- readable negative space around the player.

The models vary small counts and exact rock placement, so the images are not pixel-aligned references. They are sufficiently composition-locked for visual-language comparison; the webpage labels them as direction concepts rather than final assets.

## Per-direction visual check

| File | Hero readable | Danger readable | Material delta visible | Unwanted text/UI/logo | Result |
|---|---|---|---|---|---|
| `01-illustrated-outline.webp` | yes | yes | matte paint, irregular outline, muted moss ground | none seen | PASS |
| `02-limited-noir.webp` | yes | yes | charcoal/ivory/teal/vermilion, ink hatching | none seen | PASS |
| `03-prerendered-gothic.webp` | yes | yes | baked stone/leather volume, fixed light, tight shadows | none seen | PASS |
| `04-paper-cut-ink.webp` | yes | yes | xuan paper, hard paper layers, cinnabar and antique gold | none seen | PASS |

## Production caveat

These images validate scene-level taste and small-screen hierarchy only. They do not validate frame-to-frame animation consistency, sprite transparency, anchor alignment, atlas memory or mobile frame time. The selected direction must next pass a bounded battle-slice pipeline before full production.
