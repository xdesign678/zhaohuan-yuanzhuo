# Same-composition ImageGen prompt set

Purpose: direction validation for a mobile-web horde-survivor game. These are original concepts, not final production sprites and not copies of any named game.

## Shared composition lock

- 3:2 landscape gameplay concept, orthographic top-down with a slight three-quarter view; camera and object positions must remain identical in all four outputs.
- Center: one young summoner in a dark teal robe, facing upper-right, holding a crescent staff.
- Three summons: small orange fire fox at lower-left of the hero; squat cyan stone golem at lower-right; pale green spectral knight above-right.
- Enemy layout: a readable ring of roughly 24 small bone-mask creatures, plus one large antlered boss centered near the top edge.
- Arena landmarks: cracked square plaza, dead tree on the left, small shrine at upper-right, three rock clusters, scattered amber pickup crystals near the bottom.
- Combat language: one clean red circular danger telegraph under the boss, one pale cyan cone attack from the hero, compact impact sparks; the center around the hero stays readable.
- No UI, text, numbers, logos, trademarks, border, caption or watermark.
- Avoid full-screen fog, bloom, noisy particles and overly dark silhouettes.

## A — illustrated-outline

Taxonomy: `stylized-concept`  
Style-only delta: premium hand-illustrated 2D, expressive irregular dark outlines, matte painted color blocks, gently textured muted moss-and-stone ground, baked contact shadows, warm amber pickups and restrained cyan magic. Characters use chunky, memorable silhouettes and consistent outline width. Dense but highly readable, polished indie game art, production-friendly sprite-atlas thinking.

## B — limited-noir

Taxonomy: `stylized-concept`  
Style-only delta: limited-palette dark ink illustration using charcoal near-black, bone ivory, desaturated teal and a strictly reserved vermilion danger color. Crisp hand-inked contours, sparse woodcut hatching, almost no soft transparency, flat graphic lighting, strong negative space around the hero, sophisticated horror-book atmosphere, extremely clear at small mobile size.

## C — prerendered-gothic

Taxonomy: `stylized-concept`  
Style-only delta: original pre-rendered gothic 2.5D diorama look, high-quality sculpted stone and leather materials baked into 2D sprites, fixed warm rim light from upper-left, cool ambient ground, tight contact shadows, sharp silhouette rims and compact opaque spell shapes. Mature late-1990s dark-fantasy pre-rendered mood reinterpreted with clean modern readability; no real-time 3D UI and no volumetric fog.

## D — paper-cut-ink

Taxonomy: `stylized-concept`  
Style-only delta: original Chinese paper-cut and ink-wash flat 2D language, warm xuan-paper ground, hard layered paper edges, black-green ink creatures, warm white hero, cinnabar red reserved for danger, antique gold pickups, restrained dry-brush texture, carved seal-like attack shapes, subtle paper-fiber grain, elegant and unmistakably original while remaining clear at small mobile size.

## Acceptance checks

1. Same central hero, three summon identities, boss/enemy count, landmarks, attacks and crystal locations are recognizably consistent across all four.
2. The only material change is visual language: outline, palette, texture, lighting and surface treatment.
3. The hero and red danger telegraph are immediately identifiable at thumbnail size.
4. Each image contains no text, UI, number, logo or watermark.

## Output mapping

| Direction | Generated original | Project PNG | Web delivery asset |
|---|---|---|---|
| A | `exec-f42108ce-6c83-4b68-954b-bbfe7a6f114e.png` | `01-illustrated-outline.png` | `01-illustrated-outline.webp` |
| B | `exec-d88058b0-2439-442b-a79d-4dd585d0404b.png` | `02-limited-noir.png` | `02-limited-noir.webp` |
| C | `exec-90385310-f3c5-4cdd-be6b-fc1100b9d3d7.png` | `03-prerendered-gothic.png` | `03-prerendered-gothic.webp` |
| D | `exec-0a3b4e79-fe61-4120-9710-780165e999d1.png` | `04-paper-cut-ink.png` | `04-paper-cut-ink.webp` |

Generated originals remain under `/root/.codex/generated_images/019f5041-96cb-7812-97bc-c13f779db623/`; optimized project assets are under `docs/assets/art-direction-selection/`.
