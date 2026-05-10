# 02 — Architecture

## High-level diagram

```
┌──────────────────────────────────────────────────────────┐
│              GameScene (Phaser, 800×600)                 │
│                                                          │
│  Diver(x≈80)                                  Right edge │
│      ┃                                              │    │
│      ┃   ←   Shark(word, locked) ←──── Shark   ←   │    │
│      ┃              ↑                              │    │
│      ┃           active target                     │    │
│      ┃                                              │    │
│      ┃   ←   Piranha("e")     ←      Piranha       │    │
│      ┃                                              │    │
│  ┌───┸─── HUD overlay (React) ────────────────────┐ │    │
│  │ Score 1240  WPM 38  Acc 97%   ❤❤❤   ⚡85%  x2  │ │    │
│  └───────────────────────────────────────────────┘ │    │
│                                                          │
│  Composed of pure-logic systems + Phaser visuals:        │
│   - SpawnSystem  → decides when/what to spawn            │
│   - TypingSystem → owns active target + key handling     │
│   - ScoringSystem→ score, combo, WPM, accuracy           │
│   - ZapperSystem → charge / discharge                    │
│   - CollisionSystem → enemy.x ≤ diver.x → lose life      │
└──────────────────────────────────────────────────────────┘
```

## Coordinate system & motion
- Playfield is `800 × 600`. Diver fixed at `x = 80, y = 300`.
- Each enemy spawned at `x = 820, y = random[60..540]`.
- Each frame: `enemy.x -= enemy.speed * (delta / 1000)` (pixels per second).
- Speeds:
  - Piranha: `90 + Math.random() * 30` px/s
  - Shark: `40 + Math.random() * 20` px/s, scaled by `1 + 0.4 * (elapsed / level.durationSeconds)` so it ramps over the level.

## Module layout
```
client/src/game/
├── PhaserGame.tsx                     (existing, minor wiring update)
├── eventBus.ts                        (existing — extend with new events)
├── levels.ts                          (existing fallback)
├── scenes/
│   ├── BootScene.ts                   (unchanged)
│   ├── PreloadScene.ts                (unchanged)
│   └── GameScene.ts                   (REWRITTEN to host the systems)
├── entities/
│   ├── Enemy.ts                       (NEW — base enemy interface)
│   ├── Shark.ts                       (NEW)
│   └── Piranha.ts                     (NEW)
└── systems/                           (NEW folder)
    ├── SpawnSystem.ts
    ├── TypingSystem.ts
    ├── ScoringSystem.ts
    ├── ZapperSystem.ts
    └── words.ts                       (helpers: pickWord, pickLetter)
```

The four "system" classes are **pure TypeScript** with no Phaser dependency, so they're trivially unit-testable. The `GameScene` owns Phaser visuals (Containers, Texts, Rects) and delegates state mutation to the systems.

## Data flow per frame
```
Phaser.update(delta)
  └─► SpawnSystem.tick(delta) ──spawn?──► GameScene.spawnEnemy(type)
  └─► For each enemyVisual:
        enemyVisual.x -= speed * delta/1000
        if enemyVisual.x ≤ DIVER_X:
            CollisionSystem fires → ScoringSystem.onEnemyReached(enemy)
            GameScene.removeEnemy(enemyVisual)
  └─► If elapsed ≥ level.durationSeconds → end(won=true)
  └─► If lives ≤ 0 → end(won=false)
```

## Key handling
```
keydown(event)
  ├─ if event.key === 'Escape'   → togglePause()
  ├─ if event.key === ' ' && Zapper.full → discharge() ── clears all enemyVisuals
  ├─ if event.key === 'Backspace'        → TypingSystem.cancelLock()
  ├─ if event.key === 'Tab'              → TypingSystem.switchLockSameLetter()
  ├─ if event.key.length === 1 && /^[a-z]$/i.test(event.key)
  │      → TypingSystem.pressLetter(event.key.toLowerCase())
  │           ├─ on completion → ScoringSystem.onZap(enemy) ; Zapper.gainOnZap(enemy)
  │           └─ on miss        → ScoringSystem.onMiss()
```

## Events emitted to React
- `match:scoreChanged   { score, wpm, accuracy, combo }`
- `match:livesChanged   { lives }`
- `match:zapperChanged  { chargePct }`   (NEW)
- `match:paused         { paused: boolean }` (NEW)
- `match:ended          { won, score, wpm, accuracy }`

The HUD subscribes to all of them and pipes into the existing Zustand store (extended with `combo` and `zapperPct`).

## Pause behaviour
- `Esc` toggles a `paused` boolean; spawn timer paused; all enemy speeds frozen via Phaser `time.paused = true`.
- React renders a translucent "Paused — press Esc to resume" overlay.
