# Recent Changes (last 20)

> **GENERATED FILE — do not hand-edit.** Regenerate with
> `scripts/recent-changes.sh`. This digest is the fast path for an agent
> to learn what recently changed and why. For the full curated history see
> [`change_log/`](../change_log/); for the routing index see [`AGENTS.md`](../AGENTS.md).

## Curated change log (most recent 20)

One line per `change_log/` entry, newest first. Read the linked
`change_summary.md` (≤300 words each) for the what/why/testing.

- [`0036-wave-director-and-star-mastery`](../change_log/0036-wave-director-and-star-mastery/change_summary.md) — 0036 — 6-Zone WaveDirector, Zero-Softlock Wave-Clear Rule & 1–3 Star Mastery
- [`0036-natural-diver-swim-animation`](../change_log/0036-natural-diver-swim-animation/change_summary.md) — 0036 — Anatomically Connected ~1.4x Scuba Diver & Natural Swimming Animation
- [`0036-boss-megalodon-intro-and-helpers`](../change_log/0036-boss-megalodon-intro-and-helpers/change_summary.md) — 0034 — Colossal Megalodon Boss Intro Animation & Helper Sea Creatures
- [`0035-skeleton-zap-and-bite-wounded-fx`](../change_log/0035-skeleton-zap-and-bite-wounded-fx/change_summary.md) — 0035 — X-Ray Skeleton Vibrate-Shrink-Vanish Zap Death & Creature Bite + Wounded Diver FX
- [`0033-underwater-audio-boss-music`](../change_log/0033-underwater-audio-boss-music/change_summary.md) — 0033 — Procedural Web Audio Sound Effects, Underwater Ambience, and Boss Battle Music
- [`0030-rebalance-level-progression-and-speeds`](../change_log/0030-rebalance-level-progression-and-speeds/change_summary.md) — 0030 — Rebalance 30-level campaign quotas, progressive word complexity, and swim speeds
- [`0030-diving-motion-depth-progression`](../change_log/0030-diving-motion-depth-progression/change_summary.md) — 0030 — Active Diving-Motion Backdrop, Per-Level Water Darkening, DiveTransition & Boss-Only Seabed
- [`0029-sea-creature-variety-behaviors`](../change_log/0029-sea-creature-variety-behaviors/change_summary.md) — 0029 — Sea Creature Variety & Distinct Depth-Zone Behaviors
- [`0028-spine-animation-ocean-backdrop`](../change_log/0028-spine-animation-ocean-backdrop/change_summary.md) — 0028 — Continuous Spine-Mesh Animation Engine & 6-Zone Underwater Backdrop
- [`0027-static-typescript-catalog-and-leaderboard`](../change_log/0027-static-typescript-catalog-and-leaderboard/change_summary.md) — 0027 — Migrate 30-level catalog to static TypeScript, add localStorage leaderboard, and retire Spring Boot backend
- [`0026-multi-word-prefix-matching`](../change_log/0026-multi-word-prefix-matching/change_summary.md) — 0026 — Multi-word prefix matching
- [`0025-deploy-ready-config`](../change_log/0025-deploy-ready-config/change_summary.md) — 0025 — Deploy-ready config (Vercel + Cloud Run)
- [`0024-deployment-plan`](../change_log/0024-deployment-plan/change_summary.md) — 0024 — Deployment plan (Vercel + Google Cloud Run)
- [`0023-frame-based-swim-animation`](../change_log/0023-frame-based-swim-animation/change_summary.md) — 0023 — Frame-based swim animation (no more head-wobble)
- [`0022-browser-test-and-word-quality-fix`](../change_log/0022-browser-test-and-word-quality-fix/change_summary.md) — 0022 — Browser test walkthrough + word-quality fix + launch config
- [`0021-game-polish-variety-boss`](../change_log/0021-game-polish-variety-boss/change_summary.md) — 0021 — Game polish: variety, fluid FX, smoother curve, final boss
- [`0020-agent-harness-setup`](../change_log/0020-agent-harness-setup/change_summary.md) — 0020 — Agent harness setup
- [`0019-speed-and-font-polish`](../change_log/0019-speed-and-font-polish/change_summary.md) — 0019 — Difficulty tuning: slower fish, bigger word labels
- [`0018-xlong-words-10-12-chars`](../change_log/0018-xlong-words-10-12-chars/change_summary.md) — 0018 — XLONG Bucket: 10–12 Character Words
- [`0017-strict-unique-and-longer-words`](../change_log/0017-strict-unique-and-longer-words/change_summary.md) — 0017 — Strict cross-level uniqueness + longer-word variety

## Git commits (last 20)

Raw commit stream, newest first. Descriptive commits are the agent's
session-to-session memory — read these to see what the previous session did.

```
1cf6173  2026-11-29  Merge pull request #33 from Bennyhwanggggg/cursor/boss-megalodon-intro-helpers-ef83
6b27ea8  2026-11-29  fix(boss): align intro diver swim-in and scale check with DiverSwimRig
3ca035f  2026-11-29  fix(test): await level tile render in Menu.test.tsx after mute button addition
f18b684  2026-11-29  feat(boss): add colossal Megalodon intro animation and phase-based helper sea creatures
e474e77  2026-11-29  chore(docs): regenerate recent-changes digest [skip ci]
d3cd4b0  2026-11-29  Merge pull request #34 from Bennyhwanggggg/cursor/wave-director-mastery-2620
6ecc989  2026-11-29  chore(docs): regenerate recent-changes digest [skip ci]
423e508  2026-11-29  Merge pull request #30 from Bennyhwanggggg/cursor/natural-diver-swim-animation-4df4
8906b80  2026-11-29  fix(diver): connect ~1.4x scuba limbs seamlessly and animate natural 0.92Hz swimming
0788379  2026-11-29  feat(gameplay): add 6-zone WaveDirector, zero-softlock wave-clear rule, live HUD, and 1-3 star mastery
05674b8  2026-11-29  chore(docs): regenerate recent-changes digest [skip ci]
f07b3e9  2026-11-29  Merge pull request #31 from Bennyhwanggggg/cursor/skeleton-zap-bite-fx-5214
349d2e1  2026-11-29  feat(fx): add X-ray skeleton vibrate-shrink-vanish zap and creature bite with red diver flash
e79c896  2026-11-29  chore(docs): regenerate recent-changes digest [skip ci]
93e681d  2026-11-29  Merge pull request #29 from Bennyhwanggggg/cursor/diving-background-transition-3bdf
a3b1946  2026-11-29  chore(docs): regenerate recent-changes digest [skip ci]
2113efc  2026-11-29  Merge pull request #27 from Bennyhwanggggg/cursor/level-progression-speed-curve-ce27
b4f6682  2026-11-29  feat(ocean): add active diving background, per-level darkening, DiveTransition, and boss seabed
dff2c53  2026-11-29  chore(docs): regenerate recent-changes digest [skip ci]
f9b5d26  2026-11-29  Merge pull request #28 from Bennyhwanggggg/cursor/underwater-audio-boss-music-a340
```
