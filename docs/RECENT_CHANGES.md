# Recent Changes (last 20)

> **GENERATED FILE — do not hand-edit.** Regenerate with
> `scripts/recent-changes.sh`. This digest is the fast path for an agent
> to learn what recently changed and why. For the full curated history see
> [`change_log/`](../change_log/); for the routing index see [`AGENTS.md`](../AGENTS.md).

## Curated change log (most recent 20)

One line per `change_log/` entry, newest first. Read the linked
`change_summary.md` (≤300 words each) for the what/why/testing.

- [`0048-local-progress-persistence`](../change_log/0048-local-progress-persistence/change_summary.md) — 0048 — Local Campaign Progress Persistence & Resume
- [`0047-laser-energy-and-enter-pause`](../change_log/0047-laser-energy-and-enter-pause/change_summary.md) — 0047 — Reliable laser controls and Enter pause
- [`0046-zone-3-to-5-difficulty-rebalance`](../change_log/0046-zone-3-to-5-difficulty-rebalance/change_summary.md) — 0046 — Rebalance Zones 3–5 difficulty curve for smoother mid-campaign progression
- [`0046-visible-pause-controls`](../change_log/0046-visible-pause-controls/change_summary.md) — 0046 — Visible pause and resume controls
- [`0045-one-command-local-dev-onboarding`](../change_log/0045-one-command-local-dev-onboarding/change_summary.md) — 0045 — One-Command Root Local Dev Bootstrap, Developer Guide & Repo Hygiene
- [`0044-fuzz-testing-and-user-journeys`](../change_log/0044-fuzz-testing-and-user-journeys/change_summary.md) — 0044 — Comprehensive Deterministic Fuzz Suites, Full WebGL User Journeys & Edge-Case Hardening
- [`0043-mandatory-single-char-clam-bonus`](../change_log/0043-mandatory-single-char-clam-bonus/change_summary.md) — 0043 — Mandatory Zone-End Single-Character Clam & Pearl Bonus Rules
- [`0042-species-accurate-swim-animations`](../change_log/0042-species-accurate-swim-animations/change_summary.md) — 0042 — Species-Accurate Multi-Frame Sprite Sheets & Marine Locomotion
- [`0041-clear-time-and-precision-stars`](../change_log/0041-clear-time-and-precision-stars/change_summary.md) — 0041 — Clear-Time + Precision 1–3 Star Mastery & WPM Removal
- [`0040-creature-vertical-bounds-enforcement`](../change_log/0040-creature-vertical-bounds-enforcement/change_summary.md) — 0040 — Deterministic Creature Vertical Bounds Enforcement
- [`0040-clam-pearl-bonus-level`](../change_log/0040-clam-pearl-bonus-level/change_summary.md) — 0040 — Clam & Pearl Bonus Stage
- [`0039-github-pages-automatic-cicd`](../change_log/0039-github-pages-automatic-cicd/change_summary.md) — 0039 — Automatic GitHub Actions CI & GitHub Pages CD Pipeline
- [`0038-visual-scale-and-legibility`](../change_log/0038-visual-scale-and-legibility/change_summary.md) — 0038 — Visual Scale & Legibility Upgrade (`TSG-9`)
- [`0036-wave-director-and-star-mastery`](../change_log/0036-wave-director-and-star-mastery/change_summary.md) — 0036 — 6-Zone WaveDirector, Zero-Softlock Wave-Clear Rule & 1–3 Star Mastery
- [`0036-natural-diver-swim-animation`](../change_log/0036-natural-diver-swim-animation/change_summary.md) — 0036 — Anatomically Connected ~1.4x Scuba Diver & Natural Swimming Animation
- [`0036-boss-megalodon-intro-and-helpers`](../change_log/0036-boss-megalodon-intro-and-helpers/change_summary.md) — 0034 — Colossal Megalodon Boss Intro Animation & Helper Sea Creatures
- [`0035-skeleton-zap-and-bite-wounded-fx`](../change_log/0035-skeleton-zap-and-bite-wounded-fx/change_summary.md) — 0035 — X-Ray Skeleton Vibrate-Shrink-Vanish Zap Death & Creature Bite + Wounded Diver FX
- [`0033-underwater-audio-boss-music`](../change_log/0033-underwater-audio-boss-music/change_summary.md) — 0033 — Procedural Web Audio Sound Effects, Underwater Ambience, and Boss Battle Music
- [`0030-rebalance-level-progression-and-speeds`](../change_log/0030-rebalance-level-progression-and-speeds/change_summary.md) — 0030 — Rebalance 30-level campaign quotas, progressive word complexity, and swim speeds
- [`0030-diving-motion-depth-progression`](../change_log/0030-diving-motion-depth-progression/change_summary.md) — 0030 — Active Diving-Motion Backdrop, Per-Level Water Darkening, DiveTransition & Boss-Only Seabed

## Git commits (last 20)

Raw commit stream, newest first. Descriptive commits are the agent's
session-to-session memory — read these to see what the previous session did.

```
ed9c81b  2026-12-05  Merge pull request #44 from Bennyhwanggggg/cursor/local-progress-persistence
4f86662  2026-12-05  test(e2e): schedule user-journeys first and avoid CI SwiftShader contention timeouts
4a466ac  2026-12-05  fix(progress): terminate dead runs on Game Over, gate zone-end bonus unlocks & seed BonusGame deterministically
fc48821  2026-12-05  feat(progress): persist campaign unlocks, stars, best scores & active run locally with Resume
85805ed  2026-12-05  chore(docs): regenerate recent-changes digest [skip ci]
ef933f3  2026-12-05  Merge pull request #45 from Bennyhwanggggg/cursor/rebalance-zones-3-to-5
68b685f  2026-12-05  test(e2e): guard BossScene defeat RAF teardown and g.loop.now stepping
e0871ac  2026-12-05  test(e2e): step BossScene loop deterministically in Journey 5 under CI load
5488505  2026-12-05  feat(catalog): rebalance Zones 3-5 difficulty curve for smoother progression
1ee3146  2026-12-04  chore(docs): regenerate recent-changes digest [skip ci]
d83f584  2026-12-04  fix: preserve laser energy and add Enter pause controls
13750ae  2026-11-30  chore(docs): regenerate recent-changes digest [skip ci]
2c54e27  2026-11-30  Merge pull request #42 from Bennyhwanggggg/cursor/one-command-local-dev-39bf
dc95aef  2026-11-30  feat(dx,docs): add one-command root dev bootstrapper, DEVELOPMENT.md guide, and repo hygiene guards
364a8d5  2026-11-30  chore(docs): regenerate recent-changes digest [skip ci]
1704265  2026-11-30  Merge pull request #41 from Bennyhwanggggg/cursor/fuzz-testing-user-journeys-376e
b28249c  2026-11-30  fix(fuzz,lifecycle): use multi-listener scene mocks, seed Math.random, and dev-gate __phaserGame
183894e  2026-11-30  test(fuzz,e2e): add deterministic fuzz suites, WebGL user journeys & edge-case fixes
a8c84ad  2026-11-30  chore(docs): regenerate recent-changes digest [skip ci]
5fee896  2026-11-30  Merge pull request #40 from Bennyhwanggggg/cursor/clam-bonus-rules-update-0bff
```
