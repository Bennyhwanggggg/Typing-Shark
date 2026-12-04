# 0047 — Reliable laser controls and Enter pause

Normal-level laser firing now suppresses Space browser defaults, ignores held-key repeats, and preserves full energy when no targets are present. The non-shrinking energy track remains visible at zero charge, and a charged meter can be clicked to fire through the event bus. Pause uses Enter in Adventure, boss, and bonus scenes; holding Enter cannot repeatedly toggle it. The boss intro now displays Space to skip.

Affected: HUD/styles, typed event bus, gameplay input handlers, pause UI, controls documentation, unit and live-browser regression suites. Includes the preceding visible pause/resume controls.

Verification: 373 unit tests, lint, typecheck, production build and bundle budget passed. Browser regression checks cover energy-track visibility at 1024/1280/1440px, click-to-fire, empty-track visibility after firing, keyboard laser firing, Enter pause, and boss intro skipping. All 15 browser suites passed across the main run and a targeted rerun of the bonus transition timeout. Final Chrome smoke test and screenshot verified Enter pause/resume and visible energy track. Fresh review found and resolved meter accessibility; no remaining blockers. GitHub Pages deploys automatically on the main-branch push.
