# Frontend Architecture — Typing Shark Web Edition

> Companion document to [`../../product_specs/Product_Spec.md`](../../product_specs/Product_Spec.md). This document captures the technology choices and architecture for the browser-based client. Backend choices are covered separately in [`../backend/Backend_Architecture.md`](../backend/Backend_Architecture.md).

---

## 1. Goals & Constraints

From the main product spec:
- **PC/laptop browsers only** (desktop Chrome, Firefox, Safari, Edge — latest 2 versions).
- **60 FPS** rendering target on a 5-year-old laptop.
- **< 30 ms input latency** (typed key → on-screen feedback).
- **≤ 2 MB initial gzipped bundle**, lazy-load assets per zone.
- Real-time online play (1v1 Duel, Battle Royale up to 16 players, Daily Challenge).
- Authoritative server validates all gameplay events (anti-cheat).
- Long-term goal: localized into 12 languages, 100+ achievements, cosmetics.

These goals shape every choice below: we need a **2D-only**, **WebGL-accelerated** renderer with low overhead, plus a **typed, modular UI shell** that's easy to evolve.

---

## 2. Recommended Stack (Summary)

| Layer | Choice | Why |
|---|---|---|
| **Language** | TypeScript 5.x | Type safety across game state, network DTOs, and UI props |
| **Game engine / renderer** | **Phaser 3** (migrate to Phaser 4 when stable) | Batteries-included 2D game framework: WebGL renderer, scene management, input, audio, particles, tweens, asset loader |
| **UI shell (menus, lobbies, profile)** | **React 18** + Vite | Best-in-class for declarative UI, huge ecosystem, fast HMR; Phaser handles canvas, React handles everything around it |
| **State management (UI)** | Zustand | Tiny (~1 KB), no-boilerplate global store; pairs well with React + Phaser bridge |
| **Routing** | React Router v6 | Standard SPA routing for `/play`, `/lobby/:id`, `/profile`, etc. |
| **Build tool** | Vite 5 | ESM-native, sub-second HMR, optimized production builds with Rollup |
| **Network — game** | Native `WebSocket` + STOMP.js client | Matches Spring Boot STOMP backend; pub/sub fits multiplayer fan-out |
| **Network — REST** | TanStack Query + `fetch` | Cache, retries, optimistic updates for leaderboards, profile, shop |
| **Auth** | OIDC via Auth0 / Keycloak SDK | Email + Google + Apple; tokens cached in memory + HttpOnly refresh cookie |
| **i18n** | `react-i18next` + ICU MessageFormat | 12 languages at launch, per-language word-list bundles |
| **Audio** | Phaser's Web Audio wrapper | Spatial SFX for creatures, music ducking |
| **Analytics** | Segment → Amplitude/GA4 | Funnel tracking, retention, mode mix |
| **Error monitoring** | Sentry (browser SDK + sourcemaps) | Crash + perf budget violations |
| **Testing** | Vitest (unit), Playwright (e2e), Storybook (UI) | Fast TS-native unit tests; e2e covers critical lobby/match flows |
| **Lint / format** | ESLint + Prettier + typescript-eslint | Consistent code style, catch common foot-guns |
| **Package manager** | Yarn (Classic 1.22.x) | Mature, ubiquitous, simple onboarding; pinned via Corepack and `packageManager` field in `package.json`; Node version pinned via `.nvmrc` |

### Why Phaser over alternatives?

We compared the leading options for a 2D browser game:

- **Phaser 3** — A complete 2D game framework: WebGL rendering with Canvas fallback, two physics systems, audio, input handling, scene management, tilemaps, cameras, tweens, particles, and a full asset loader. Used by Disney, Google, and Mozilla, with extensive docs and 36k+ GitHub stars. Default recommendation for any 2D browser game.
- **PixiJS** — Best-in-class 2D WebGL *renderer*, ~150 KB gzipped, used by Google/Disney/BBC for interactive content. But it provides **only rendering** — no physics, audio, input, scenes, or tweens. We'd build all of that ourselves or stitch in extra libraries.
- **Babylon.js / Three.js** — Outstanding for 3D; overkill and heavier than needed for our 2D arcade game.
- **Excalibur.js** — TypeScript-first OOP engine. Smaller community than Phaser; less mature ecosystem.
- **Kontra / LittleJS / Kaboom** — Tiny / fun, but limited tooling and smaller communities.

**Decision: Phaser 3 today**, with a planned re-evaluation when **Phaser 4** ships (full TypeScript rewrite with smaller bundles and WebGPU focus, currently in beta with expected GA at end of 2025). PixiJS remains a viable fallback if we ever need to maximize raw rendering throughput at the cost of building game systems ourselves.

---

## 3. High-Level Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                          Browser Tab                            │
│                                                                 │
│  ┌───────────────────────────┐    ┌──────────────────────────┐  │
│  │   React UI Shell          │    │   Phaser Game Canvas     │  │
│  │  (menus, HUD overlays,    │◄──►│  (gameplay rendering,    │  │
│  │   lobby, profile, shop)   │    │   input, animation)      │  │
│  └─────────────┬─────────────┘    └─────────────┬────────────┘  │
│                │                                │               │
│                └─────────┬──────────────────────┘               │
│                          │                                      │
│                ┌─────────▼─────────┐                            │
│                │  EventBus + Store │  Zustand global store      │
│                │  (React ↔ Phaser) │  + custom typed event bus  │
│                └─────────┬─────────┘                            │
│                          │                                      │
│        ┌─────────────────┼─────────────────┐                    │
│        │                 │                 │                    │
│  ┌─────▼─────┐    ┌──────▼──────┐   ┌──────▼──────┐             │
│  │ REST API  │    │ STOMP/WS    │   │ Auth (OIDC) │             │
│  │ (TanStack │    │ (Realtime   │   │             │             │
│  │  Query)   │    │  match svc) │   │             │             │
│  └─────┬─────┘    └──────┬──────┘   └──────┬──────┘             │
└────────┼─────────────────┼─────────────────┼────────────────────┘
         │                 │                 │
         ▼                 ▼                 ▼
   Spring Boot API    Match Service     Identity Provider
   (HTTP/2)           (WebSocket)       (Auth0 / Keycloak)
```

### 3.1 Layer Responsibilities

| Layer | Responsibility |
|---|---|
| **React UI Shell** | All non-canvas UI: nav, lobby, leaderboards, profile, settings, post-match screens, HUD overlays (lives, WPM, timer) on top of canvas |
| **Phaser Game Canvas** | The actual game: spawning creatures, running the level script, capturing keystrokes, animating, applying client-side prediction, sending typed-word events to server |
| **EventBus + Store** | Typed contract between React and Phaser. UI never touches the canvas directly; Phaser never reaches into React DOM |
| **Network Layer** | Two transports: REST (TanStack Query) for catalog/profile/leaderboards; WebSocket (STOMP) for matches |
| **Auth** | OIDC PKCE flow; tokens injected into both REST and WebSocket handshake |

---

## 4. Project Structure

```
client/
├── public/                  # static assets, favicon, robots.txt
├── src/
│   ├── app/                 # React entry, router, providers
│   ├── ui/                  # React components (lobby, profile, HUD)
│   │   ├── components/
│   │   ├── pages/
│   │   └── hooks/
│   ├── game/                # Phaser code
│   │   ├── scenes/          # Boot, Preload, Menu, Adventure, Duel, BR, GameOver
│   │   ├── entities/        # Diver, Creature, PowerUp
│   │   ├── systems/         # Spawning, Typing, Scoring, Prediction
│   │   ├── assets/          # asset manifests per zone
│   │   └── PhaserGame.tsx   # React wrapper component
│   ├── net/                 # HTTP + WebSocket clients
│   │   ├── api/             # generated TS clients from OpenAPI
│   │   ├── ws/              # STOMP client, reconnect logic, topic hooks
│   │   └── dto/             # shared DTO types (also used by game/)
│   ├── state/               # Zustand stores: session, settings, match
│   ├── i18n/                # locale files, formatters
│   ├── analytics/
│   ├── lib/                 # generic utils
│   └── types/
├── tests/
│   ├── unit/                # Vitest
│   └── e2e/                 # Playwright
├── index.html
├── vite.config.ts
├── tsconfig.json
└── package.json
```

---

## 5. Game Loop & Render Path

### 5.1 Phaser Scene Stack
1. **BootScene** — load minimal assets needed for the loading bar (~50 KB).
2. **PreloadScene** — load common assets (UI atlas, base diver sprites, common SFX).
3. **MenuScene** — title screen / mode picker (most users skip via React routing).
4. **GameScene** — the actual play scene. Composed of subsystems:
   - `SpawnSystem` — reads level script, schedules creature spawns.
   - `TypingSystem` — captures keydown, dynamically matches `typedPrefix` across all active creatures simultaneously.
   - `ScoringSystem` — WPM, accuracy, combo multiplier.
   - `EffectsSystem` — particles, shake, harpoon tween.
   - `NetSystem` (online modes only) — sends typed-word events, reconciles authoritative state.
5. **GameOverScene** — results, star rating, replay/next buttons (handed off to React for full UI).

### 5.2 Input Latency Budget
| Step | Budget |
|---|---|
| Keydown event → Phaser handler | < 5 ms |
| Match against active creature | < 1 ms |
| Visual feedback queued | < 5 ms |
| Render next frame (60 FPS = 16.6 ms) | < 16 ms |
| **Total perceived latency** | **< 30 ms** |

For online modes, server-side validation runs **in parallel** with optimistic client feedback (see §6).

### 5.3 Asset Strategy
- **Sprite atlases per zone** — each Depth Zone gets a single 2048×2048 atlas + audio sprite, loaded when the player enters the zone.
- **Lazy code-splitting** — multiplayer modes only load their JS chunks when the user clicks "Online".
- **Cache busting** — content-hashed filenames; `Cache-Control: immutable` for assets, short-TTL for `index.html`.
- **Service Worker (Workbox)** — precache shell + last-played zone for repeat-visit warm starts; **no offline gameplay** (online modes require live server).

---

## 6. Networking

### 6.1 REST (TanStack Query)
Used for stateful but non-real-time data:
- `/api/profile/me`
- `/api/leaderboards/{mode}?period=weekly`
- `/api/levels/{id}/scores`
- `/api/achievements`

OpenAPI spec generates TypeScript clients at build time, ensuring DTOs stay in sync with the Spring Boot API.

### 6.2 WebSocket (STOMP)
Used for real-time match traffic. STOMP is chosen because:
- The backend uses Spring Boot's `@MessageMapping` STOMP support, which natively integrates with a broker for fan-out.
- STOMP gives us a clean pub/sub model for topics like `/topic/match/{matchId}/state` and per-user destinations like `/user/queue/match-events`.
- The protocol has small overhead (~10–20% larger than raw frames) which is acceptable for our message rates (~5–20 msgs/sec per match).

Why **not** raw WebSocket? Raw is lighter but forces us to invent our own routing and broker scaling — STOMP with Spring's broker relay handles fan-out across server instances out of the box.

**Auth on connect:** JWT is passed in the STOMP `CONNECT` headers; the server's `HandshakeInterceptor` validates it during the HTTP upgrade so unauthenticated clients are rejected before the connection opens.

**Reconnect strategy:** STOMP.js client with `reconnectDelay: 2000ms`, exponential backoff capped at 30s, plus a "reconnecting…" overlay in the React HUD. Match server keeps the player's session alive for 10 seconds after disconnect to allow seamless rejoin.

### 6.3 Client-Side Prediction (Online Modes)
For 1v1 Duel and Battle Royale:
1. Player types a word → client immediately animates harpoon, decrements creature locally.
2. In parallel, send `WORD_TYPED` event to server with timestamp + word ID.
3. Server validates (timing plausibility, word match, creature still alive) and either confirms or sends a `CORRECTION` message.
4. On correction, client rolls back the visual state with a small "miss" effect (rare in normal play).

The server is authoritative for **all** scoring, lives, and creature state.

---

## 7. React ↔ Phaser Bridge

A common pitfall is letting React re-render the game canvas. We avoid this with a single mount point:

```tsx
// PhaserGame.tsx
const PhaserGame = memo(({ mode, levelId }: Props) => {
  const containerRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const game = new Phaser.Game({ parent: containerRef.current!, ... });
    bindEventBus(game, eventBus);
    return () => game.destroy(true);
  }, []); // Only mount once
  return <div ref={containerRef} className="phaser-root" />;
});
```

Communication uses a small typed event bus:

```ts
type GameEvents = {
  'match:scoreChanged': { score: number; wpm: number; accuracy: number };
  'match:livesChanged': { lives: number };
  'match:ended': { stars: number; reason: 'win' | 'death' };
  'ui:powerUpUsed': { type: 'freeze' | 'lightning' | 'shield' | 'inkCloud' };
};
```

React HUD subscribes to `match:*` events to update lives/score overlays; React modals push `ui:*` events down to Phaser.

---

## 8. Performance Budget & Monitoring

| Metric | Budget | How measured |
|---|---|---|
| Initial JS bundle (gzipped) | ≤ 2 MB | CI bundle analyzer + size-limit |
| Time to Interactive (TTI) | ≤ 3 s on cable | Lighthouse CI |
| First gameplay frame | ≤ 5 s from click "Play" | Custom RUM marker → Sentry |
| Steady-state FPS | ≥ 58 (95th pct) | `performance.now` sampler → Sentry |
| Input latency (key → frame) | ≤ 30 ms (95th pct) | Same |
| Memory after 10 min play | ≤ 200 MB heap | Chrome DevTools regression test in CI |

CI fails any PR that regresses bundle size > 50 KB or FPS p95 below threshold in the perf smoke test.

---

## 9. Accessibility (Frontend Implementation)

The main spec calls out OpenDyslexic font, colorblind palettes, adjustable font/contrast, screen-reader menus, and one-handed mode. Frontend ownership:
- All React UI: WCAG 2.1 AA contrast, full keyboard navigability, ARIA labels, focus rings.
- Phaser canvas: parallel "live region" with announcements for major events (life lost, level cleared) for screen-reader users.
- Settings menu lets users swap font, palette, and HUD scale at runtime; persisted via Zustand → `localStorage`.

---

## 10. Internationalization

- Library: `react-i18next` with namespace per feature (`menu`, `match`, `shop`).
- Word lists are **separate from UI strings** — loaded on demand per language pack.
- Right-to-left languages **out of scope** for v1 (no Arabic/Hebrew planned at launch).
- Number/date formatting via `Intl.NumberFormat` / `Intl.DateTimeFormat`.

---

## 11. Build, CI & Deployment

- **Vite** for dev + production builds; output is a fully static SPA.
- **CI (GitHub Actions or Bitbucket Pipelines):**
  - `yarn install --frozen-lockfile` → `lint` → `typecheck` → `vitest` → `build` → `playwright` → `size-limit` → upload sourcemaps to Sentry.
- **Hosting:** static bundle on a CDN (CloudFront/Cloudflare); long-cache assets, short-cache `index.html`.
- **Feature flags:** LaunchDarkly or open-source Unleash; toggle Battle Royale, Daily Challenge, etc., independently.

---

## 12. Security (Frontend Concerns)

- **CSP:** strict, with hashed inline scripts; allow only our API + Sentry + analytics origins.
- **Auth tokens:** access token in memory only; refresh token in HttpOnly + Secure + SameSite=Lax cookie.
- **No `dangerouslySetInnerHTML`** in any component without explicit sanitization (DOMPurify) — relevant for community word-list previews.
- **Input throttling:** the client rate-limits typed events to a sane ceiling (~20/sec) to mitigate accidental key-repeat storms.

---

## 13. Open Questions

_No outstanding open questions at this time._
