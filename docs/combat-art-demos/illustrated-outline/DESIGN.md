# Illustrated Outline Combat Slice

## 0. Reference extraction

The concrete contract is `docs/assets/art-direction-selection/01-illustrated-outline.webp`. The build carries forward its olive ruined courtyard, near-black ink contours, skull-faced enemy horde, teal summoner, three materially distinct companions, amber pickups, and restrained mint spell light. The camera remains a readable top-down/isometric-feeling arena rather than copying the reference composition.

## 1. Atmosphere and hierarchy

This is a printed dark-fantasy storybook plate brought to life: matte painted shapes sit inside heavy warm-black contour lines, with broad baked shadows and selective internal hatching. The player is the darkest teal focal silhouette; summons are the brightest color landmarks; enemies form a low-contrast bone-and-charcoal ring.

Hierarchy: player and summons first, elite antler silhouettes second, ordinary skull mobs third, scenery last. Combat VFX never wash out silhouettes.

## 2. Tokens

- Ink: `#171713`; deep ink: `#0b0c09`
- Ground ramp: `#25291d`, `#353927`, `#454735`, `#5a5842`
- Bone ramp: `#7f7359`, `#b8a681`, `#ddd0aa`
- Player teal: `#173f40`, `#236a66`, highlight `#6fd4ba`
- Fire: `#b83f20`, `#ef7b22`, highlight `#ffd06a`
- Stone summon: `#355c57`, `#588f83`, highlight `#9acabb`
- Spell mint: `#5fd7c2`, pale `#b9f5df`
- Danger: `#a33a29`; elite amber: `#e3a83c`
- UI parchment: `#d8c8a2`; UI panel: `#20231a`; UI rule: `#595743`
- Space unit: 4px. Scale: 4, 8, 12, 16, 24, 32.
- Type: local system serif for display (`Georgia`, `Noto Serif SC` fallback); local system sans for metrics.

## 3. Material and depth

Arena depth uses a three-part baked recipe: mottled matte base, offset stone-seam pattern, and a radial center lift with edge vignette. Units use one broad offset ellipse shadow, a 2.4 logical-pixel contour, then two or three flat color planes. No bloom blanket and no translucent glass.

## 4. Layout and responsive behavior

The page is a single-column field report. At 390x844 the header, metric strip, 480:300 canvas, controls, and feasibility note fit without horizontal overflow. Desktop caps at 1040px. The canvas keeps 8:5 aspect ratio; its logical world is always 480x300.

## 5. Primitives and states

- `Metric plaque`: label/value pair; live values use tabular numerals.
- `Ink button`: 48px minimum height; default, hover, focus-visible, pressed, disabled-looking paused label.
- `Direction pad`: five 52px controls; rest, active/pressed, focus-visible. Center button pauses.
- `Arena frame`: heavy ink border, bevel-like parchment inner rule, HUD overlay, paused curtain.
- `Status chip`: renderer label and deterministic-contract label.
- `Summon portrait`: a transparent crop from the same production atlas used in battle; ink-panel frame, clan-color state, level corner marks. Pixel-source enlargement is forbidden in illustrated mode.
- `Spell sigil`: parchment-and-mint vector mark with ready/cooldown states; no pixel sprite inside the illustrated combat HUD.

## 6. Motion

Motion is simulation-driven. Player/summons bob by less than one logical pixel; enemies sway during pursuit; projectiles carry short opaque paint-dab trails; nova is one expanding mint contour plus sparse starbursts. Screen shake remains contract-identical. `prefers-reduced-motion` removes nonessential CSS transitions but does not alter simulation timing.

Single-frame production summons retain a foot anchor and use state-linked transform motion: restrained breathing at idle, a short vertical step on movement, recoil on attack, and a brief squash on hit. Motion never changes gameplay coordinates or collision timing.

## 7. Accessibility and personas

Keyboard player: WASD/arrows, `P`/Space pause, `R` restart. Touch player: labeled 52px directional buttons and separate pause/restart. Metrics are text, not color-only. Focus rings are high-contrast parchment. Canvas has a concise accessible label and the live status uses polite announcements. Controls remain at least 44px.

## 8. Accepted feasibility debt

Character art is procedurally authored Canvas 2D, so it approximates hand-painted contour variation, texture hatching, and bespoke animation rather than proving final production assets. A production pipeline needs layered source art, consistent outline-width guides, directional poses, atlasing, and author-time QA for silhouette collisions at horde density. This slice does prove that the hierarchy, palette, outline weight, shadows, VFX restraint, and target entity load remain readable in one Canvas 2D pass.
