What changed
- Hardened two Playwright suites (`clam-bonus` and `user-journeys-and-fuzz`) to continue through dive transitions using the transition’s built-in keyboard skip path (`Space`/`Enter`) instead of clicking a transient overlay node.

Why
- `Frontend CI` on `main` failed in `Headless Playwright WebGL E2E & User Journeys` with actionability timeouts while clicking transition UI that can auto-complete and detach during Playwright stability checks. Using the documented keyboard continuation path removes this race while preserving behavior coverage.

Files / areas affected
- `client/e2e/clam-bonus.e2e.mjs`
- `client/e2e/user-journeys-and-fuzz.e2e.mjs`

Testing / verification
- `npm run typecheck`
- `npm run build`
- `yarn test:e2e` (all 17 suites passed)

Follow-ups
- Monitor the PR CI rerun on `Frontend CI`; if any additional interaction flakes appear, centralize transition continuation in a shared E2E helper.
