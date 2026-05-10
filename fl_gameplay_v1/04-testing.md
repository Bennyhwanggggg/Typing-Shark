# 04 — Testing

## Unit tests (vitest, jsdom)
- `SpawnSystem.test.ts` — deterministic spawn count given a fixed delta and base rate; ramping math; reset.
- `TypingSystem.test.ts` — lock-on first-letter, leftmost-tie-break, mismatch keeps lock, Backspace cancels, Tab rotates among matching, single-letter piranha completes in one keystroke.
- `ScoringSystem.test.ts` — point math per type, combo thresholds (5/10/20 → x2/x3/x4), miss resets combo, WPM and accuracy math.
- `ZapperSystem.test.ts` — gain math, full threshold, discharge reset.
- `matchStore.test.ts` — initial values for new fields, setters, reset.
- Existing tests for `eventBus`, `api`, `App` smoke render must still pass.

Run via `yarn test`.

## Type check
`npx tsc --noEmit` must exit 0.

## Lint
`yarn lint` must exit 0 (warnings tolerated).

## Build
`yarn build` must exit 0.

## Smoke test (manual unless an automated browser is available)
1. Start backend: `cd server && ./gradlew bootRun`.
2. Start frontend: `cd client && yarn dev`.
3. Open `http://localhost:5173`.
4. Click "Play Adventure Level 1".
5. Sharks (longer rectangles labelled with words) and piranhas (small orange labelled with single letters) appear from the right and swim toward the diver on the left.
6. Type the first letter of a shark to lock it (typed prefix turns green); finish typing the word to zap it (visual destroyed, score increases, zapper bar advances).
7. Type a piranha's letter to instantly zap it.
8. Press **Backspace** to cancel a lock; press **Tab** to rotate among enemies sharing the first letter.
9. Let an enemy reach the diver → 1 life lost (HUD updates from ❤❤❤ → ❤❤).
10. Once Zapper bar reads 100% → press **SPACE** to clear all enemies.
11. Survive to 60 s → "You won!" screen. OR lose all 3 lives → "Game over" screen.
12. Press **Esc** during play → translucent "Paused" overlay; press again to resume.

If a real browser is unavailable in the sandbox, substitute steps 4-12 with: confirm `yarn dev` serves `http://localhost:5173/` returning 200, and confirm `yarn build` produces `dist/`. The render-smoke test in `App.test.tsx` plus the unit tests are the automated coverage.

## Iterate-until-green policy
Same as previous plans: no `@disabled`, no `// eslint-disable`, no degenerate assertions. If a test is hard to write, refactor the logic into a smaller pure function and test that.
