# Shared UI icon source-sheet contract

P1-7 uses one deterministic 4×4 source sheet for the 16 shared UI icons. The
source is an original PNG, not a runtime asset or a hand-edited output.

## Sheet contract

- The file must be a single, square PNG of at least `1024×1024` pixels. The
  processor deterministically resizes it to exactly `1024×1024` before crop.
- The sheet is always a complete `4×4` grid. Each normalized cell is exactly
  `256×256`; cells are read left-to-right, then top-to-bottom.
- The background is pure `#ff00ff` at the four outer corners and is removed by
  exact chroma-keying. Keep the background connected to the cell edges.
- Each cell contains exactly one centered icon with about 70–80% coverage:
  warm-black outline, bone-colored body, one restrained amber or mint accent,
  and top-left light. No text, labels, frame borders, shadows, watermarks, or
  neighboring-cell bleed.
- The row-major names are fixed and are part of the contract:

  `shop`, `codex`, `quests`, `achievements`, `adventure`, `daily`, `stats`,
  `kills`, `gold`, `summons`, `music-on`, `music-off`, `pause`, `endless`,
  `hyper`, `reaper`.

## Deterministic processing

From the repository root, process a source sheet with:

```bash
node scripts/build-ui-icons.mjs \
  --input assets/illustrated-outline/source-sheets/shared-ui/ui-icons-a-4x4.png
```

The default output directory is
`assets/illustrated-outline/runtime/shared/ui/icons/`. The processor validates
the PNG, dimensions, complete grid, corner chroma, and non-empty cells before
writing anything. Every cell is keyed, trimmed, fit within a `112×112` content
box, centered on a transparent `128×128` canvas, and encoded with the existing
ImageMagick lossy-WebP convention (`quality=90`).

For tests or local experiments, use a temporary directory override. Custom
output directories must not be inside `source-sheets` or the production
runtime tree:

```bash
node scripts/build-ui-icons.mjs \
  --input /tmp/ui-icons-fixture.png \
  --output-dir /tmp/ui-icons-output
```

The command writes only the 16 named `.webp` files. It does not create a
manifest, modify gameplay files, or install a sample asset in production.
