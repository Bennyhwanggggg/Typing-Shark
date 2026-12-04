# 0046 — Visible pause and resume controls

Added a Pause / Resume button to Adventure, boss, and bonus HUDs and a Resume button to the pause overlay. The overlay now fills the viewport even when its parent has no layout height.

Players can take a break without knowing the Esc shortcut. Controls use the typed event bus to invoke existing scene pause behavior; scene shutdown removes request listeners, and clicking releases button focus so typing and Space continue working.

Affected: HUD, BonusGame, PauseOverlay, new shared PauseButton, eventBus, three gameplay scenes, gameplay pause specification, HUD spacing, and the live-canvas animation regression suite.

Verification: lint, TypeScript, 371 unit tests, production build and bundle budget passed. Node 25 unit tests require NODE_OPTIONS=--no-experimental-webstorage to use jsdom storage. Chrome smoke test verified clicking Pause, the full-screen overlay, and clicking Resume; screenshot inspected. All 15 browser suites passed across the full run and targeted rerun: the initial HUD-height failure was fixed with tighter padding, then the layout suite passed. The animation suite verified frozen creature positions and swim/backdrop phases through the new button. Self-review checked scene listener cleanup, end-state guards, and focus release.
