# 0021 — Game polish: variety, fluid FX, smoother curve, final boss

## What changed
A large gameplay-polish pass, informed by deep research on PopCap's *Typer Shark
Deluxe* (see `topics/typer-shark-research.md`), moving this clone closer to the
classic across four fronts the user asked for.

- **Sprite variety + sharper art.** Rewrote `sprites/svg.ts` with `<defs>`
  gradient shading and added creatures — **mako, swordfish, eel, octopus,
  pufferfish**, plus a giant **boss Megalodon**. A new `resolveEnemyVisual()`
  decouples visual shape from the spawn variant, so each level shows a rich mix
  of shapes instead of three recoloured sharks (tints dropped; natural colours).
- **More fluid animations / juice.** Added the signature **electrocution zap +
  dissolve** on word completion (`entities/zapFx.ts`), a **screen-wide flash**
  on Shark-Zapper discharge, and ambient **rising bubbles** (`sprites/textures.ts`).
- **Smoother difficulty.** Reshaped `LevelRepository` into a gentle, near-
  continuous curve (speed 38→122 px/s, spawn 0.35→1.17/s, no tier cliffs) and
  softened the in-run ramp. Enlarged per-level word pools (44→55/68 words) for
  far more typing-text variety; wired `xlong` into the frontend type.
- **Final boss.** New `BossScene` + `BossGame` deflection duel: the Megalodon
  fires lettered torpedoes; typing one sends it back to damage the boss (HP bar,
  3 bands, zapper disabled). Clearing level 30 launches it; a DEV-only menu
  button reaches it directly.

Also fixed pre-existing backend checkstyle debt (`xLong*`→`xlong*` naming) that
was failing `checkstyleMain`.

## Files
- Frontend: `sprites/{svg,textures,variants}.ts`, `entities/{Enemy,Shark,Piranha,zapFx}.ts`, `scenes/{GameScene,PreloadScene,BossScene}.ts`, `BossGame.tsx`, `App.tsx`, `ui/Menu.tsx`, `eventBus.ts`, `types/dto.ts`, + tests.
- Backend: `catalog/LevelRepository.java`, `MasterWordList.java`, `dto/Words.java`, `LevelRepositoryCursorBoundsTest.java`.

## Testing / verification
Frontend: ESLint clean, `tsc` clean, **169/169 vitest**, build + bundle-size
pass. Backend: `checkstyleMain checkstyleTest test` **BUILD SUCCESSFUL**.
Live-Chrome: menu, sharpened diver, enemies rendering with varied real textures
(great-white/tiger/swordfish — no `__MISSING`), and the boss firing torpedoes
with a working HP bar (12→11 on hit) all confirmed via screenshots.

## Follow-ups
- Multi-word hammerhead/tiger enemies + jellyfish bonus waves + shipwreck bonus
  round (research recs #1/#6) are not yet implemented.
- Consider theming per-level word sets.
