# Backend Architecture — Typing Shark Web Edition (Phase 2 Edge Target)

> Companion document to [`../../product_specs/Product_Spec.md`](../../product_specs/Product_Spec.md) and [`../deployment/Deployment_Plan.md`](../deployment/Deployment_Plan.md). The browser client is covered in [`../frontend/Frontend_Architecture.md`](../frontend/Frontend_Architecture.md).

---

## 1. Current Status: 100% Static Phase 1 vs Serverless Edge Phase 2

- **Phase 1 (Current — Live in Repo):** Typing Shark runs as a **100% static TypeScript SPA** hosted on GitHub Pages (`client/`). The earlier stateless Java 21 / Spring Boot prototype (`server/`) has been retired:
  - The 2,301-word `MasterWordList` and deterministic 30-level `LevelRepository` (`SHUFFLE_SEED = 8675309`) run directly in the browser under `client/src/catalog/`.
  - Top local runs persist in `window.localStorage` behind an async `LeaderboardRepository` contract (`client/src/leaderboard/`).
- **Phase 2 (Planned Target):** Online capabilities — global high-score leaderboards, 1v1 Duel, Battle Royale (up to 16 players), and Daily Challenge synchronization — are designed around **Cloudflare Workers**, **Cloudflare D1**, and **Cloudflare Durable Objects**, called over HTTPS/WSS with CORS from the static GitHub Pages client.

---

## 2. Phase 2 Recommended Edge Stack

| Concern | Choice | Why |
|---|---|---|
| **API & Edge Compute** | **Cloudflare Workers** (TypeScript) | Shares TypeScript types (`dto.ts`, catalog seed logic) directly with `client/`; `< 5 ms` global startup across 300+ edge locations; zero JVM cold starts |
| **Global Leaderboard DB** | **Cloudflare D1** (Managed SQLite) | SQL queries, indexed top-N leaderboard reads, idempotent `ON CONFLICT(run_id) DO UPDATE` upserts, generous free tier |
| **Real-Time Race Rooms** | **Cloudflare Durable Objects** (WebSocket Hibernation) | Strongly consistent single-threaded actor per match room; native WebSocket fan-out for 2–16 players without external RabbitMQ/Redis brokers |
| **Rate Limiting & Abuse Guard** | Cloudflare WAF / Worker Rate Limiting binding | Protects public leaderboard submission and matchmaking endpoints at the edge |
| **Client Transport** | `fetch` (CORS REST) + native `WebSocket` | Zero heavy protocol framing libraries (`@stomp/stompjs` removed); sub-KB JSON messages |

---

## 3. Leaderboard Service Contract (Workers + D1)

The frontend `LeaderboardRepository` (`client/src/leaderboard/types.ts`) already models the exact payload shape required by D1:

### Endpoints
- `GET /api/leaderboard?limit=10` — returns the top `N` `LeaderboardEntry` records ordered by `score DESC, defeated_boss DESC, max_level DESC, accuracy DESC, clear_time_sec ASC`.
- `POST /api/leaderboard` — validates and upserts a `NewLeaderboardEntry` by `runId`:
  - Rejects implausible metrics (`score < 0`, `clearTimeSec < 0`, `accuracy < 0 || accuracy > 1`, `maxLevel < 1 || maxLevel > 30`).
  - Upserts on `run_id` keeping `MAX(score)`, latest/best `clear_time_sec`, `MAX(max_level)`, and `MAX(defeated_boss)` so a single campaign run updates in place as the player clears levels.

### CORS Policy
- `Access-Control-Allow-Origin`: locked to the production GitHub Pages origin (plus `http://localhost:5173` / `http://localhost:4173` in dev environments).
- `Access-Control-Allow-Methods`: `GET, POST, OPTIONS`.

---

## 4. Real-Time Multiplayer Race Runtime (Durable Objects)

### Room Lifecycle
1. **Lobby & Matchmaking (`MatchmakerDO` / `POST /api/rooms/join`):** Pairs 2 players for 1v1 Duel or gathers up to 16 players for Battle Royale, returning `{ roomId, wsUrl }`.
2. **Connect (`WSS /api/rooms/:roomId/ws`):** Upgraded inside `RaceRoomDO` using the Durable Objects WebSocket Hibernation API.
3. **Deterministic Word Stream:** `RaceRoomDO` seeds the shared `MasterWordList` PRNG once at countdown start so all racers face an identical, fair sequence of creatures.
4. **Authoritative Event Validation:** Clients send compact `{ type: "word_completed", word, clientTs }` frames; `RaceRoomDO` verifies the word is active for that player, updates score/attacks, and broadcasts room state snapshots/deltas at 10–20 Hz.
5. **Result Persistence:** On match end, final placements and best WPMs are written to D1.

---

## 5. Open Questions

_No outstanding open questions at this time._
