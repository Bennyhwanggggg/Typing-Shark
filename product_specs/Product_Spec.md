# Product Specification: Typing Shark Web Edition

## 1. Overview

- **Product Name:** Typing Shark Web (working title)
- **Platform:** Web browser on PC/laptop only (desktop browsers; mobile/tablet not supported)
- **Target Audience:** Students (ages 8+), casual gamers, professionals looking to improve typing speed/accuracy, ESL learners
- **Genre:** Educational arcade / typing game

---

## 2. Vision & Goals

Recreate the beloved **Typing Shark** experience in the browser, where players type words appearing on swimming sea creatures (piranhas, jellyfish, etc.) before they reach the diver. Modernize the experience with **online multiplayer, leaderboards, accounts, and social features**, while keeping it instantly playable—no install required.

### Success Metrics
- D1 retention ≥ 35%, D7 ≥ 15%
- Avg. session length ≥ 8 minutes
- 25% of weekly actives engage in at least one online mode
- Median WPM improvement of +10 after 30 days of play

---

## 3. Core Gameplay

### 3.1 Game Loop
1. Diver descends into the ocean.
2. Sea creatures swim toward the diver, each labeled with a word.
3. Player types the word; correctly typed creature is "harpooned."
4. If a creature reaches the diver, the diver loses a life (3 lives total).
5. Speed and creature density increase per level.

### 3.2 Creature Types

> **See sub-spec:** [`gameplay/Gameplay_Spec.md`](./gameplay/Gameplay_Spec.md) for the full per-frame mechanics, controls, scoring, Shark Zapper, and multi-word prefix matching behaviour.

| Creature | Behavior | Notes |
|---|---|---|
| Piranha | Single-letter, fast — 1 keystroke kill, lower points | Baseline enemy |
| Jellyfish | Slow, but stuns diver if missed | Bonus points |
| Pufferfish | Requires capitalization/punctuation | Tests accuracy |
| Octopus | Multi-word phrase | High score |
| Shark (Boss) | Long sentence, end-of-level | Perfect typing = bonus life |

### 3.3 Power-Ups (typed special words)
- **Freeze** – pauses all enemies for 3s
- **Lightning** – clears top row
- **Shield** – absorbs one hit
- **Ink Cloud** – slows everything for 5s

### 3.4 Difficulty Scaling
- 30 single-player levels grouped in 6 "depth zones" (Surface → Trench).
- Adaptive difficulty: word length & spawn rate adjust to player WPM.

> **See sub-spec:** [`levels_and_progression/Levels_And_Progression_Spec.md`](./levels_and_progression/Levels_And_Progression_Spec.md) for the full breakdown of zones, per-level parameters, difficulty curves, word lists, and account progression.

---

## 4. Modes

### 4.1 Single Player
- **Adventure** – progressive levels with story/cutscenes.
- **Practice** – choose word lists (common English, code keywords, custom paste, language packs).
- **Time Attack** – survive as long as possible.

### 4.2 Online Modes (NEW)
- **1v1 Duel** – split-screen WebSocket match; whoever loses all lives first loses. Matchmaking by ELO.
- **Battle Royale (up to 16 players)** – everyone shares an ocean; correctly typed words send "junk fish" to opponents.
- **Daily Challenge** – fixed seed, global leaderboard refreshed every 24 hours.

### 4.3 Custom Rooms
- Private lobbies with shareable URL
- Host configurable: word list, difficulty, time limit, power-ups on/off

---

## 5. Online & Social Features

### 5.1 Accounts
- Sign up via email, Google, Apple, or guest play (limited features)
- Profile: avatar (customizable diver skin), country flag, WPM stats, badges

### 5.2 Leaderboards
- Global, country, and friends-only
- Filters: All-time / Monthly / Weekly / Daily
- Per-mode leaderboards (Adventure score, Duel ELO, BR wins, Daily Challenge)

### 5.3 Friends
- Friends list with online presence
- Direct invite to duel
- No in-game chat (reduces moderation burden and keeps focus on gameplay)

### 5.4 Achievements & Progression
- 100+ achievements (e.g., "Type 1,000 words without a typo," "Survive 5 minutes in Trench")
- XP & level system unlocking cosmetics (diver suits, harpoon skins, ocean themes)

> **See sub-spec:** [`levels_and_progression/Levels_And_Progression_Spec.md`](./levels_and_progression/Levels_And_Progression_Spec.md) for detailed XP sources, account level unlocks, zone mastery tracks, and star-rating criteria.

### 5.5 Sharing
- One-click share of match results to clipboard / social with embedded WPM stats

---

## 6. Stats & Learning Tools

- Real-time WPM, accuracy %, error heatmap per finger/key
- Post-match analysis: slowest keys, common mistypes, suggested practice drills
- Weekly progress email opt-in
- Optional integration export to typing-improvement CSV

---

## 7. Technical Requirements

> **See companion docs:**
> - [`../architecture/frontend/Frontend_Architecture.md`](../architecture/frontend/Frontend_Architecture.md) — TypeScript + React + Phaser 3 static client architecture, in-memory 30-level catalog, and render loop.
> - [`../architecture/backend/Backend_Architecture.md`](../architecture/backend/Backend_Architecture.md) — Planned Phase 2 serverless edge backend on Cloudflare Workers + D1 (global leaderboards) + Durable Objects (real-time multiplayer races).

### 7.1 Client
- Targets PC/laptop only (minimum resolution 1280×720, recommended 1920×1080)
- Physical keyboard required (touch input not supported)
- Renders at 60 FPS on a 5-year-old laptop
- Initial bundle ≤ 2 MB gzipped; lazy-load assets per zone
- Works on desktop Chrome, Firefox, Safari, Edge (latest 2 versions); mobile browsers explicitly out of scope
- Keyboard layout detection (QWERTY, AZERTY, Dvorak, Colemak)
- Input latency < 30 ms
- Graceful "unsupported device" landing page shown to mobile/tablet users

### 7.2 Server
- Authoritative server for online matches (server validates word completion against the active per-player game state)
- WebSocket with fallback to long-polling
- Regional game servers (NA, EU, APAC) for < 80 ms ping
- Matchmaking p95 wait < 15s in peak hours

### 7.3 Accessibility
- Dyslexia-friendly font option (OpenDyslexic)
- Colorblind palettes
- Adjustable font size & contrast
- Screen-reader-friendly menus
- One-handed mode (shorter words, slower speed)

---

## 8. Content & Localization

- Word lists: English (US/UK), Spanish, French, German, Portuguese, Japanese romaji, Hindi (Latin), code (Python/JS keywords)
- UI localized into 12 languages at launch
- Community word-list submissions with moderation

---

## 9. Roadmap (Suggested)

| Phase | Timeline | Scope |
|---|---|---|
| **MVP** | Months 1–3 | Single-player Adventure (10 levels), accounts, global leaderboard, daily challenge |
| **v1.0 Launch** | Months 4–6 | 1v1 Duel, friends, full 30 levels |
| **v1.5** | Months 7–9 | Battle Royale, performance polish for low-end laptops |
| **v2.0** | Months 10–12 | Custom word lists, additional languages |

---

## 10. Risks & Mitigations

| Risk | Mitigation |
|---|---|
| Network latency hurting fairness | Regional servers + client-side prediction |
| Trademark on "Typing Shark" | Final name TBD with legal review |
| Low retention vs. install-app competitors | PWA support, push notifications, daily challenge hook |

---

## 11. Open Questions

_No outstanding open questions at this time._
