# Prerendered Gothic Combat Demo — Design Contract

## 1. Product and visual direction

This is a playable feasibility slice, not a still. It translates the supplied `03-prerendered-gothic.webp` into a Canvas 2D, pre-rendered-look pipeline: baked sprite volume, a consistent upper-left key light, long lower-right contact shadows, cracked dimensional stone, gothic ruins, and restrained teal/ember combat light. It must read as authored 2.5D art rather than pixel art, flat vector shapes, or real-time 3D.

The memorable moment is the summoner and three materially distinct summons holding a small pool of cold light while skull-like enemies close through a dark carved courtyard.

## 2. Reference extraction

- Composition: high oblique/top-down arena; player near center; enemies distributed around the perimeter; architecture and rock masses frame rather than obscure combat.
- Light: warm upper-left environmental key, cool central combat light, shadows consistently cast down-right.
- Material: charcoal flagstones, worn bronze, bone, black cloth, turquoise spectral glass, orange ember.
- Depth: props have lit upper planes, dark side planes, ambient occlusion, and soft directional shadows.
- Readability: allied silhouettes are taller/brighter; enemies stay bone-forward; VFX use luminous cores with controlled falloff.
- Motion: short recoil/bob and meaningful hit/nova flashes only; no decorative DOM animation.

## 3. Tokens

### Color

- `--ink-950: #07090b` page void
- `--ink-900: #0d1113` panel base
- `--stone-800: #171d1d` arena edge
- `--stone-700: #242b29` flagstone midtone
- `--stone-active-top: #20302d` pressed control top
- `--stone-active-bottom: #101716` pressed control base
- `--bone-200: #d6c5a2` primary bone light
- `--bone-400: #9e8b69` bone shade
- `--bronze-400: #a8733b` warm metal/key light
- `--teal-300: #8ff1dc` allied energy core
- `--teal-500: #43bba9` allied energy body
- `--ember-400: #f18b3d` fire summon and damage warmth
- `--blood-500: #a93f43` enemy health and danger
- `--text-100: #eee8dc` primary UI text
- `--text-400: #a89f91` secondary UI text

### Type

- Display: local Georgia/Cambria serif stack; 24/28 on desktop, 20/24 on mobile, weight 700.
- Body: local system sans stack; 14/20.
- Metrics: local ui-monospace stack; 13/16, tabular numerals.

### Spacing and shape

- Base unit: 4px. Page gaps use 8, 12, 16, 24, and 32px.
- Controls: minimum 44px height and 8px radius.
- Arena: 8px radius, thin bronze-gray rim, clipped 480:300 stage.
- HUD surfaces are shallow carved-metal strips, not floating glass cards.

### Elevation and light recipe

- Page panel: inset top highlight + 0 16px 48px black shadow.
- Control: dark vertical gradient + 1px stone rim + inset upper highlight.
- Scene entities: cached sprite image with painted highlight/shade, then one soft directional contact shadow at runtime.
- VFX: at most three concentric alpha layers plus a white/pale core; use `screen` compositing only for energy passes.

## 4. Layout and responsive behavior

- Desktop: centered shell, header row, 480:300 arena expanded up to available width, metrics aligned right.
- Mobile 390×844: single column; title, metric strip, arena, then two-button row and movement pad. No horizontal overflow.
- Canvas preserves 480×300 logical coordinates and letterboxes internally.
- Touch D-pad is a 3×3 grid with four 52px direction buttons. Pause and restart remain at least 44px.

## 5. Reusable primitives and states

- `metric-cell`: label/value pair; default and live-update states.
- `metal-button`: default, hover, focus-visible, active, and pressed/paused states.
- `direction-button`: default, active-touch, focus-visible, and disabled-while-paused semantics.
- `arena-frame`: default, paused overlay, and restart flash states.
- `health-rail`: normal and low-health color state.

Primitive states are intentionally shown in the live page: pause toggles pressed state and overlay; D-pad buttons expose active touch/keyboard state; all controls have visible keyboard focus.

## 6. Accessibility constraints

- All controls are native buttons with text or `aria-label`; canvas has a concise accessible label.
- Keyboard: WASD/arrows move, Space/P pauses, R restarts. Arrow and Space scrolling is suppressed only while the demo has focus.
- Touch targets are at least 44×44px with adequate separation.
- Text and control borders meet readable contrast against the dark panel.
- `prefers-reduced-motion` disables nonessential UI transitions; simulation remains playable because motion is the game state.
- Status updates are visible without requiring color alone; paused state includes text.

## 7. Motion

- Simulation uses fixed 1/60 steps; rendering interpolates no gameplay state.
- Runtime sprite bob is under 1.2 logical px and conveys locomotion/material float.
- Hit flash lasts exactly as defined by the shared simulation.
- Nova expands once per shared timing and does not create DOM layout work.

## 8. Accepted debt and feasibility boundary

- “Pre-rendered” is approximated with procedural sprites baked once into offscreen canvases at startup. A production pipeline would replace them with authored multi-angle sprite sheets from Blender or a DCC renderer.
- There is no real-time 3D, dynamic normal mapping, skeletal animation, or per-pixel lighting.
- Enemy varieties share a common skull-creature silhouette grammar to control asset count; production requires walk, hit, death, and directional variants for each type.
- Static floor and prop art is also baked once. Production would require modular tiles, occlusion masks, prop depth metadata, and atlas packing.
- Canvas 2D additive VFX are intentionally bounded for mobile readability and fill-rate.
