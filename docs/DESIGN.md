# Art Direction Selection Page — Design System

Scope: `docs/art-direction-selection.html` and its QA showcase only. This document does not redefine the visual system of the production game.

## 0. Research Log

- Concrete reference: the `output-webpage` workflow mandates a warm Claude-style reading surface; loaded Layer A `minimalist-skill.md` and Layer B `claude.md` in full, plus the separate Claude color, typography and layout references.
- Product references: seven official survivor-game store pages/screenshots were inspected for the content and comparison imagery; no trademarked screenshot is embedded in the final page.
- Image direction drafts: four same-composition original game-art concepts at `assets/art-direction-selection/01-*.webp` through `04-*.webp`; all four remain choices, so none is treated as the webpage chrome reference.
- Lazyweb UI exploration: not routed because this is not an open-ended greenfield brand choice; the required output workflow already supplies the concrete Claude editorial reference and the page must not drift toward an unrelated app UI.
- React tooling: not applicable. This repository is a static, no-build HTML project with no `package.json` or React runtime.

## 1. Atmosphere & Identity

A quiet art director's review table: warm paper, restrained annotations and large, honest image comparisons. The signature is the **selected proof rail** — each direction reads like a magazine plate, while the chosen card receives a terracotta side rail and a persistent plain-language conclusion. The page must feel considered and visual, never like a generic SaaS pricing grid.

## 2. Color

### Palette

| Role | Token | Light | Dark | Usage |
|---|---|---|---|---|
| Surface / primary | `--surface-primary` | `#f5f4ed` | `#171715` | Page canvas |
| Surface / secondary | `--surface-secondary` | `#eeece2` | `#20201e` | Quiet bands, metric tracks |
| Surface / elevated | `--surface-elevated` | `#faf9f5` | `#292925` | Cards, nav, summary dock |
| Surface / inverse | `--surface-inverse` | `#242421` | `#e9e6dc` | Dark conclusion band / inverse controls |
| Text / primary | `--text-primary` | `#171716` | `#f1eee5` | Headings and main copy |
| Text / secondary | `--text-secondary` | `#5e5d59` | `#bbb7ad` | Body and supporting copy |
| Text / tertiary | `--text-tertiary` | `#7a7871` | `#96928a` | Metadata and labels |
| Border / default | `--border-default` | `#d8d5ca` | `#3b3a36` | Cards and separators |
| Border / interactive | `--border-interactive` | `#8c8980` | `#767269` | Buttons; at least 3:1 against their surface |
| Border / subtle | `--border-subtle` | `#e8e5dc` | `#31312e` | Section dividers |
| Accent / primary | `--accent-primary` | `#b85b3c` | `#df7b58` | Selected rail, primary actions |
| Accent / hover | `--accent-hover` | `#98462e` | `#ef9575` | Hover/pressed accent |
| Accent / soft | `--accent-soft` | `#f0ded4` | `#4b2e25` | Selected tint, not decoration |
| Status / success | `--status-success` | `#426549` | `#86b28d` | Feasible / recommended |
| Status / warning | `--status-warning` | `#8a6422` | `#d5aa59` | Conditional directions |
| Status / reject | `--status-reject` | `#8c4039` | `#dc8178` | Not recommended |
| Focus | `--focus-ring` | `#2f6f91` | `#72b2d2` | Keyboard focus only |
| Text on inverse | `--text-on-inverse` | `#f1eee5` | `#171716` | Copy on inverse surface |

### Rules

- All CSS colors resolve through these tokens. No pure white, pure black, cool gray canvas or gradient.
- Terracotta is scarce: selected state, key action and one or two first-screen conclusion marks only.
- Game concept images own their internal palettes; webpage chrome stays warm-neutral so it does not bias the choice.

## 3. Typography

### Font stacks

- Reading / editorial: `Georgia, "Songti SC", "Noto Serif SC", serif`.
- UI / headings: `-apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif`.
- No external font request; Chinese text must render immediately offline.

### Scale

| Level | Token | Size | Weight | Line height | Usage |
|---|---|---|---:|---:|---|
| Display | `--type-display` | `clamp(2.25rem, 1.78rem + 2vw, 3.75rem)` | 600 | 1.08 | Hero title |
| H2 | `--type-h2` | `clamp(1.75rem, 1.52rem + 0.98vw, 2.5rem)` | 600 | 1.2 | Section title |
| H3 | `--type-h3` | `clamp(1.25rem, 1.13rem + 0.5vw, 1.625rem)` | 600 | 1.3 | Card title |
| Lead | `--type-lead` | `clamp(1.125rem, 1.08rem + 0.2vw, 1.25rem)` | 400 | 1.65 | First-screen explanation |
| Body | `--type-body` | `1.0625rem` | 400 | 1.65 | Reading copy |
| UI | `--type-ui` | `0.9375rem` | 500 | 1.5 | Buttons and nav |
| Small | `--type-small` | `0.875rem` | 400 | 1.55 | Evidence notes |
| Label | `--type-label` | `0.75rem` | 600 | 1.4 | Overline and rank |

### Rules

- UI sans for headings, nav, controls and metrics; serif for sustained reading paragraphs and conclusions.
- Chinese display phrases are wrapped deliberately; no one-character orphan line is accepted in screenshots.
- Body never below 14px; touch labels stay at 15px.

## 4. Spacing & Layout

### Base unit and tokens

All spacing is based on 4px: `--space-1: 4px`, `--space-2: 8px`, `--space-3: 12px`, `--space-4: 16px`, `--space-5: 20px`, `--space-6: 24px`, `--space-8: 32px`, `--space-10: 40px`, `--space-12: 48px`, `--space-16: 64px`, `--space-20: 80px`, `--space-24: 96px`.

### Grid

- Full comparison width: `1200px`; reading width: `720px`; site margin: `clamp(16px, 4vw, 64px)`.
- Mobile: one column at `<768px`; two-column direction grid at `>=768px`.
- Sticky nav: 56px mobile, 68px desktop. Fixed selection dock respects bottom safe area.
- Breakpoints tested: 375px, 390px, 768px and 1280px. The 390×844 viewport is the functional hard gate.

## 5. Components

### StickyNav

- **Structure**: `nav > brand + desktop links + menu button`; mobile menu is a separate controlled region.
- **States**: desktop/default, mobile closed/open, hover, focus.
- **Spacing**: `--space-3`, `--space-4`, site margin.
- **Accessibility**: landmarks, anchor `href`, `aria-expanded`, Escape close, 44×44 menu target.
- **Motion**: opacity/transform, 180ms; none when reduced motion is requested.

### RecommendationBand

- **Structure**: overline, direct conclusion, two short evidence points, jump action.
- **Variants**: normal and inverse chapter band.
- **Accessibility**: semantic heading, no color-only meaning.

### DirectionCard

- **Structure**: figure/image, rank + title, verdict, score, plain summary, six-field details, choose button.
- **Variants**: recommended, performance, premium, distinctive.
- **States**: default, hover, focus-within, selected, active, disabled specimen.
- **Accessibility**: each image has specific alt text; button exposes `aria-pressed`; selected rail is paired with text; entire card is not a fake button.
- **Motion**: selected/hover uses `transform` and ring opacity only, 150ms.

### EvidenceNote

- **Structure**: visible `观察` or `推断` label plus copy and source link.
- **States**: observation, inference, limitation.
- **Accessibility**: meaning is stated in text, not only color.

### SelectionDock

- **Structure**: current direction name, fit summary and a link to the production-slice plan.
- **States**: default recommended selection and changed selection.
- **Accessibility**: `aria-live="polite"`, does not cover focused content, safe-area padding, close is not required because it is compact.

### MetricBar

- **Structure**: label, numeric value, track and fill.
- **States**: static; fill width is data-driven but does not animate on load.
- **Accessibility**: numeric score remains visible; bar is decorative.

### SourceLink

- **Structure**: descriptive game/document title and source class.
- **States**: default, hover, focus, visited.
- **Accessibility**: no generic “点击这里”; external link clearly named.

## 6. Motion & Interaction

- Micro state: 150ms ease-out; menu: 180ms ease-out; no decorative entrance cascades.
- Only `transform` and `opacity` transition. The page never animates layout, width, height, margin or padding.
- Selection state changes immediately, scroll position is preserved and summary copy updates in `aria-live`.
- `prefers-reduced-motion: reduce` removes smooth scroll and all non-essential transitions.

## 7. Depth & Surface

Strategy: **mixed tonal shift + warm ring**.

- Default cards: elevated surface plus 1px warm border, no heavy shadow.
- Hover/focus: a 1px warm ring and at most 2px upward transform.
- Selected: terracotta left rail, soft accent tint and whisper shadow `0 8px 28px rgba(23, 23, 22, 0.08)`.
- Chapter band: inverse surface creates the only large tonal break.
- Images are the dimensional focal material; no CSS gradient, glassmorphism or decorative blob is allowed.

## 8. Accessibility Constraints & Accepted Debt

### Constraints

- WCAG 2.2 AA target: 4.5:1 normal text and 3:1 large text/UI boundaries.
- Full keyboard path: skip link → nav → direction buttons → sources; visible `:focus-visible` ring.
- Minimum 44×44 touch target, responsive zoom, safe areas and no horizontal overflow.
- Meaning never relies on color; dark mode and reduced motion are supported.
- Images have dimensions to prevent CLS and specific Chinese alt text.
- Primary personas: a phone user making a quick visual choice; a cautious owner who needs evidence boundaries; a motor-limited keyboard/switch user; a low-vision user at increased text size.

### Accepted debt

None at design time. Any visual, keyboard, CJK, contrast, performance or persona failure must be fixed or explicitly added here with affected users, severity and exit condition before delivery.
