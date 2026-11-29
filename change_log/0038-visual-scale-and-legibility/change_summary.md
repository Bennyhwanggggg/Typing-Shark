# 0038 — Visual Scale & Legibility Upgrade (`TSG-9`)

## What changed
Upgraded `WordPill` to bold `21px` high-contrast monospace typography (`rgba(5, 14, 28, 0.93)` rounded backdrop, `2px` border, `6.5px` circular armor pips, and `-halfH - 28` dorsal-fin separation), scaled all 8 sea creature archetypes ~`1.5x` across `archetypes.ts` and the `2x` HiDPI `AtlasBuilder.ts` (fitting all fins and lures strictly inside per-frame UV bounds with zero gutter/border bleed), enforced `[158, viewportH - 96]` HUD-safe lane bounds with `>= 84px` clearance plus strict right-edge pill clamping (`<= viewportW - Math.max(76, pillHalfWidth + 16)`), and enlarged HUD (`Wave`/`Depth`/`Cleared` + Zapper) and `22px–24px` banner typography.

## Why
Small labels, compact fish silhouettes, and `15–16px` HUD/banner text strained peripheral legibility during fast typing waves (`product_specs/gameplay/Gameplay_Spec.md` §13).

## Files / areas affected
- `client/src/game/rendering/CreatureRig.ts` & `WordPill.test.ts` — `21px` bold stroked/shadowed `WordPill`, rounded dark backdrop, `2px` border, `6.5px` armor pips, fixed-left-anchor zero-jitter layout, and R6 empty-text guard.
- `client/src/game/creatures/archetypes.ts`, `AtlasBuilder.ts`, `CreatureEntity.ts`, `Shark.ts`, `Piranha.ts` — ~`1.5x` creature dimensions in the `2048x2048` `2x` DPR atlas with zero border/gutter bleed (`diver_*` and `BossScene.ts` preserved) and strict right-edge plate-reveal clamp.
- `client/src/game/creatures/lanePicker.ts`, `GameScene.ts`, `GameScene.spawn.test.ts`, `archetypes.test.ts` — `[158, viewportH - 96]` HUD-safe lane bounds, `>= 84px` clearance, and 100-spawn zero-pill-overlap verification.
- `client/src/ui/HUD.tsx`, `HUD.scale.test.tsx`, `styles.css`, `e2e/visual-scale-legibility.e2e.mjs` — pill-styled HUD (`Wave`/`Depth`/`Cleared` + Zapper `READY!`), `22px–24px` banners, and WebGL E2E suite.

## Testing / verification
`yarn lint && yarn tsc --noEmit && yarn test && yarn build && VITE_BASE_PATH=/Typing-Shark/ yarn build && node scripts/check-bundle-size.mjs dist && yarn test:e2e` all pass.

## Follow-ups
None.
