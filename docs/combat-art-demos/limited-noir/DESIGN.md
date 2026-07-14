# Limited Noir combat demo

## Direction

This slice translates the selected concept into a line-led, four-color runtime rather than tinting the existing pixel sprites. Charcoal carries the world and body masses; ivory carries bone planes and readable contours; teal is reserved for allies, magic, pickups and health; vermilion is reserved for imminent danger and elite rings. Sparse orange distinguishes the fire summon without expanding the general effects palette.

The ground is a procedurally inked masonry field. Enemies share a bone-mask silhouette grammar while retaining four shape families. The player and summons use clearer teal/ivory outlines so the battle remains readable at a 390 × 844 mobile viewport.

## Shared simulation contract

- 480 × 300 logical world, fixed 1/60 update step, deterministic `0x51a7cafe` seed.
- One player, three summons, 44 starting enemies, 96-enemy cap.
- Enemy definitions, summon orbit speeds/fire rates, player speed, projectile speed/damage, spawn curve, 4.4-second nova cycle, collision distances, health behavior, 90-second reset, and effect cap match `js/battle-render-comparison.js`.
- WASD/arrows move; idle mode auto-cruises. P or Space pauses, R restarts. On-screen controls are pointer/touch friendly and at least 44 px.

## Feasibility and limitations

The demo is genuinely live Canvas 2D: no screenshot, remote asset, CDN, or runtime package is used. The renderer can support the current 96-enemy ceiling with low-cost vector paths and one canvas. It proves the palette, silhouette hierarchy, magic/danger grammar, and mobile interaction model.

The figures are intentionally procedural approximations, not production animation. Final art would need authored multi-angle silhouette sheets, controlled line-weight at different scales, per-creature attacks/hit poses, environment tile variation, and atlas export tooling. Canvas path construction per entity is acceptable for this comparison slice, but production should precompile stable silhouettes into local atlases or cached `Path2D` objects. The current danger ring anticipates the nova for readability; this is a visual telegraph only and does not change its timing or damage.
