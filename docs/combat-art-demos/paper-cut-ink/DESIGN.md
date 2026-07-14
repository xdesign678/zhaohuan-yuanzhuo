# Paper-Cut Ink Combat Demo Design System

## 0. Research Log

- Concrete reference: `docs/assets/art-direction-selection/04-paper-cut-ink.webp` — used for parchment material, layered folded silhouettes, bone masks, cinnabar rings, and jade magic; the implementation redraws these cues procedurally rather than embedding the reference.
- Baseline contract: `battle-render-comparison.html` and `js/battle-render-comparison.js` — simulation values and HUD information preserved.
- Skipped lanes: external research and image generation — the supplied art-direction reference is the visual contract and all runtime assets must remain local/offline.

## 1. Atmosphere & Identity

A living shadow-puppet battle staged on worn xuan paper. The signature is the contrast between torn, fibrous ground and crisp, layered paper silhouettes: enemies read as ink-black folded bodies with bone-paper faces, while combat intent appears as sharp cinnabar seals and luminous jade cuts.

## 2. Color

| Role | Token | Value | Usage |
|---|---|---:|---|
| Xuan paper | `--paper` | `#d8c297` | Main field |
| Paper light | `--paper-light` | `#ead9b3` | Fibres and raised edges |
| Paper shadow | `--paper-shadow` | `#9a815f` | Deckle edges and folds |
| Ink | `--ink` | `#171b18` | Primary silhouettes and text |
| Ink wash | `--ink-wash` | `#38443b` | Secondary folded layers |
| Bone | `--bone` | `#e9dcb9` | Masks and high-contrast marks |
| Cinnabar | `--cinnabar` | `#a63f32` | Enemy danger, ritual telegraphs |
| Cinnabar light | `--cinnabar-light` | `#d76a4e` | Hit flashes and active controls |
| Jade | `--jade` | `#4f9a83` | Allies and magic |
| Jade light | `--jade-light` | `#a8d4bd` | Projectiles and focus rings |
| Gold | `--gold` | `#c99131` | Elite and drop accent |

No other UI colors may be introduced without first extending this table. Canvas colors mirror these tokens as numeric constants in `demo.js`.

## 3. Typography

- Display and UI: `"Noto Serif CJK SC", "Songti SC", SimSun, serif`; restrained, woodblock-like, local system fonts only.
- Metrics: `ui-monospace, SFMono-Regular, Consolas, monospace`.
- H1: 24px, 800, line-height 1.15, tracking 0.08em.
- H2: 16px, 700, line-height 1.25.
- Body: 14px, 500, line-height 1.55.
- Caption/metric: 12px, 700, line-height 1.35, tracking 0.06em.

## 4. Spacing & Layout

- Base unit: 4px.
- Tokens: `--s1: 4px`, `--s2: 8px`, `--s3: 12px`, `--s4: 16px`, `--s5: 20px`, `--s6: 24px`, `--s8: 32px`.
- Content max width: 1040px; centered with 16px mobile and 24px desktop gutters.
- Battle canvas keeps a 480:300 logical aspect ratio and fills available width without horizontal overflow.
- At 390x844 the header, canvas, HUD, controls, and feasibility note remain in one vertical flow. Every control is at least 44px.

## 5. Components

### Paper Panel

- Structure: torn-edge container with ink rules and faint fibre overlay.
- Variants: header, battle frame, note.
- States: static; no decorative hover.
- Accessibility: content contrast remains at least 4.5:1.

### Seal Button

- Structure: semantic `button`, square-cut paper outline, text label.
- Variants: primary pause, secondary restart, four directional touch controls.
- States: default, hover, active, keyboard focus, disabled.
- Accessibility: 44px minimum, visible jade focus, `aria-pressed` for pause.
- Motion: 120ms transform and color response only.

### Metric Slip

- Structure: label plus live value; grouped in a semantic HUD.
- Variants: FPS, frame milliseconds, enemy count, renderer.
- States: live value updates, no motion.
- Accessibility: values are visually available; the container is not announced every frame.

### Combat Glyph

- Structure: canvas-drawn layered paper silhouette from reusable path functions.
- Variants: player, three summons, four enemy kinds, elite.
- States: idle, hit, low HP, death burst.
- Accessibility: canvas has a concise text alternative and adjacent live metrics.

## 6. Motion & Interaction

- Simulation uses a fixed 1/60 step; rendering follows `requestAnimationFrame`.
- Idle player motion is autonomous; keyboard or touch input takes priority.
- Shake, hit flash, nova ring, paper scraps, and projectile trails communicate combat state.
- UI transitions are 120ms and use only transform, opacity, or color.
- `prefers-reduced-motion` disables UI transitions; simulation motion remains necessary gameplay information.

## 7. Depth & Surface

Mixed paper layering: tonal shifts create the primary depth; hard offset ink shadows and thin bone edges separate gameplay silhouettes. The xuan ground uses procedural fibres, stains, deckle borders, and stamped grid fragments. No blur-heavy glass or generic rounded cards.

## 8. Accessibility Constraints & Accepted Debt

- Target: WCAG 2.2 AA for DOM UI, keyboard reachability, visible focus, 44px touch controls, semantic pause/restart buttons, and no horizontal overflow at 390px.
- Gameplay supports WASD, arrow keys, P/Space pause, and R restart; touch has four directional buttons.
- Accepted debt: canvas combat entities are not individually exposed to assistive technology. The live HUD exposes aggregate state; a production game would require a richer nonvisual battle narration layer.
- Accepted debt: procedurally approximated paper edges cannot match hand-authored hero assets at every silhouette. A production pipeline would need vector authoring plus baked atlas variants.
