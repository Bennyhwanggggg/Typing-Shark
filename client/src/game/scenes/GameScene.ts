import Phaser from 'phaser';
import type { Level } from '../../types/dto';
import { eventBus } from '../eventBus';
import { SpawnSystem } from '../systems/SpawnSystem';
import type { SpawnRequest } from '../systems/SpawnSystem';
import { TypingSystem } from '../systems/TypingSystem';
import { ScoringSystem } from '../systems/ScoringSystem';
import { ZapperSystem } from '../systems/ZapperSystem';
import { createShark } from '../entities/Shark';
import { createPiranha } from '../entities/Piranha';
import { createDiver } from '../entities/Diver';
import type { DiverEntity } from '../entities/Diver';
import type { Enemy } from '../entities/Enemy';
import { playZapDeath } from '../entities/zapFx';
import { resolveEnemyVisual } from '../sprites/variants';
import { BUBBLE_KEY } from '../sprites/textures';
import { useMatchStore } from '../../state/matchStore';

const DIVER_X = 80;
// Fallback if scale isn't ready yet; runtime queries scene.scale.height.
const FALLBACK_HEIGHT = 600;
const SCORE_EMIT_INTERVAL = 100; // ms — throttle to ≤10 Hz

export class GameScene extends Phaser.Scene {
  private level!: Level;
  private enemies: Enemy[] = [];

  private spawnSystem!: SpawnSystem;
  private typingSystem!: TypingSystem;
  private scoringSystem!: ScoringSystem;
  private zapperSystem!: ZapperSystem;

  private lives = 3;
  private paused = false;
  private gameEnded = false;
  private startTime = 0;
  private lastScoreEmit = 0;
  private nextEnemyId = 1;
  private seenKeyEvents = new WeakSet<object>();

  // Phaser objects
  private diver?: DiverEntity;

  constructor() {
    super({ key: 'GameScene' });
  }

  init(data?: { level?: Level }): void {
    // Defensive guard: if Phaser auto-started us without data, do nothing.
    // The real start happens via BootScene → PreloadScene → GameScene chain.
    if (!data?.level) return;
    this.level = data.level;
    this.enemies = [];
    this.lives = 3;
    this.paused = false;
    this.gameEnded = false;
    this.startTime = 0;
    this.lastScoreEmit = 0;
    this.nextEnemyId = 1;

    // Reset fishProcessed in matchStore for the new level.
    useMatchStore.getState().setFishProcessed(0);

    // Build wordsByLength — use the bucketed field if present, otherwise
    // partition the legacy flat words array by word length as a fallback.
    const wbl = this.level.wordsByLength ?? (() => {
      const short = this.level.words.filter((w) => w.length <= 4);
      const medium = this.level.words.filter((w) => w.length >= 5 && w.length <= 6);
      const long = this.level.words.filter((w) => w.length >= 7 && w.length <= 9);
      const xlong = this.level.words.filter((w) => w.length >= 10);
      // Ensure every bucket has at least one word to avoid empty-pool edge cases.
      const fallback = this.level.words.length > 0 ? this.level.words : ['fish'];
      return {
        short: short.length > 0 ? short : fallback,
        medium: medium.length > 0 ? medium : fallback,
        long: long.length > 0 ? long : fallback,
        xlong: xlong.length > 0 ? xlong : undefined,
      };
    })();

    const vw = this.level.variantWeights ?? {
      blueShark: 0.35, orangeShark: 0.25, greenShark: 0.15, jelly: 0.15, piranha: 0.10,
    };

    this.spawnSystem = new SpawnSystem(
      {
        wordsByLength: wbl,
        variantWeights: vw,
        baseSpawnRate: this.level.spawnRate,
        fishQuota: this.level.fishQuota ?? 15,
        maxActive: this.level.maxActive ?? 6,
      },
    );
    this.typingSystem = new TypingSystem();
    this.scoringSystem = new ScoringSystem();
    this.zapperSystem = new ZapperSystem();
  }

  create(): void {
    // ── DEV smoke hook ──────────────────────────────────────────────────────
    // Playwright smoke reads window.__phaserGame.textures.list to verify keys.
    if (import.meta.env.DEV) {
      (window as unknown as { __phaserGame: Phaser.Game }).__phaserGame = this.game;
    }

    // BUG FIX (change 0010): defer capturing startTime until the first update()
    // tick. At create()-time, this.time.now returns 0 — the scene clock hasn't
    // ticked yet — so reading it here makes startTime always 0. That works for
    // game 1, but on a replay the *Phaser engine* clock has already advanced
    // past durationSeconds (e.g. 60s+), and the very first update() tick
    // computes (now - 0) >= 60000 → instant "You Win".
    //
    // Sentinel value -1 means "not started yet"; first update() captures the
    // real time and re-bases the scoring system, then the rest of update()
    // proceeds normally.
    this.startTime = -1;
    this.spawnSystem.reset();

    // ── Background ─────────────────────────────────────────────────────────
    // Anchor a full-viewport background that re-sizes with the scene.
    const bg = this.add
      .rectangle(0, 0, this.scale.width, this.scale.height, 0x082040)
      .setOrigin(0, 0);

    // ── Rising-bubble ambiance ───────────────────────────────────────────────
    // Soft bubbles drift up from the seabed for underwater feel. Purely
    // decorative; sits just above the background and below everything else.
    if (this.textures.exists(BUBBLE_KEY)) {
      const bubbles = this.add.particles(0, 0, BUBBLE_KEY, {
        x: { min: 0, max: this.scale.width },
        y: this.scale.height + 10,
        speedY: { min: -30, max: -70 },
        speedX: { min: -8, max: 8 },
        scale: { min: 0.3, max: 0.9 },
        alpha: { start: 0.5, end: 0 },
        lifespan: { min: 4000, max: 9000 },
        frequency: 320,
        quantity: 1,
        blendMode: 'ADD',
      });
      bubbles.setDepth(-1);
    }

    // ── Diver ──────────────────────────────────────────────────────────────
    this.diver = createDiver(this, DIVER_X, this.scale.height / 2);

    // ── Resize handling ─────────────────────────────────────────────────────
    // Keep background covering the viewport and re-centre the diver vertically
    // when the browser window resizes.
    this.scale.on(Phaser.Scale.Events.RESIZE, (gameSize: Phaser.Structs.Size) => {
      bg.setSize(gameSize.width, gameSize.height);
      this.diver?.container.setY(gameSize.height / 2);
    });

    // ── Keyboard input ──────────────────────────────────────────────────────
    this.input.keyboard?.off('keydown', this.onKey, this);
    this.input.keyboard?.on('keydown', this.onKey, this);
    this.events?.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.input.keyboard?.off('keydown', this.onKey, this);
    });

    // ── Initial HUD state ───────────────────────────────────────────────────
    eventBus.emit('match:livesChanged', { lives: this.lives });
    eventBus.emit('match:zapperChanged', { chargePct: 0 });
    this.emitScore();
  }

  update(time: number, delta: number): void {
    if (this.gameEnded || this.paused) return;

    const now = this.time.now;

    // First-tick rebase: see comment in create() for why this is necessary.
    if (this.startTime === -1) {
      this.startTime = now;
      this.scoringSystem.start(now);
      this.lastScoreEmit = now;
    }

    // ── 1. Spawn ────────────────────────────────────────────────────────────
    const activeWords = this.enemies.map((e) => e.word);
    const requests = this.spawnSystem.tick(delta, this.enemies.length, activeWords);
    for (const req of requests) {
      this.spawnEnemy(req);
    }

    // ── 2. Move enemies ─────────────────────────────────────────────────────
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const enemy = this.enemies[i];
      // Swim-cycle x-surge: per-enemy phase offset (id * 1.7 prevents alignment)
      // modulates the per-frame distance by a sine wave with period = wigglePeriodMs.
      // Mean of (1 + 0.15*sin) over a full cycle is exactly 1.0, so average swim
      // speed is unchanged — only the *texture* of motion changes.
      const phase = (2 * Math.PI * time) / enemy.wigglePeriodMs + 1.7 * enemy.id;
      const surgeFactor = 1 + 0.15 * Math.sin(phase);
      enemy.visual.x -= enemy.speed * (delta / 1000) * surgeFactor;
      // Keep the Targetable.x in sync so TypingSystem can sort correctly.
      enemy.x = enemy.visual.x;

      if (enemy.visual.x <= DIVER_X + 30) {
        // Enemy reached the diver.
        const removedId = enemy.id;
        this.scoringSystem.onEnemyReachedDiver();
        this.removeEnemy(i);
        this.typingSystem.onEnemyRemoved(removedId, this.enemies);
        this.syncHighlights();
        this.lives--;
        eventBus.emit('match:livesChanged', { lives: this.lives });
        if (this.lives <= 0) {
          this.endMatch(false);
          return;
        }
      }
    }

    // ── 3. Win condition (quota FIRST, then timer) ──────────────────────────
    const fishProcessed = useMatchStore.getState().fishProcessed;
    if (fishProcessed >= (this.level.fishQuota ?? 15)) {
      this.endMatch(true);
      return;
    }
    if (now - this.startTime >= this.level.durationSeconds * 1000) {
      this.endMatch(true);
      return;
    }

    // ── 4. Throttled score emit ─────────────────────────────────────────────
    if (now - this.lastScoreEmit >= SCORE_EMIT_INTERVAL) {
      this.emitScore();
      this.lastScoreEmit = now;
    }
  }

  // ── Key handler ─────────────────────────────────────────────────────────────

  private onKey = (event: KeyboardEvent): void => {
    if (this.gameEnded) return;
    // Phaser 3.85+ KeyboardManager pushes DOM events onto `this.queue` and emits
    // MANAGER_PROCESS on both keydown and keyup without clearing `this.queue`
    // until frame postUpdate, replaying the same KeyboardEvent instance multiple
    // times when keyup or a second key arrives within the same 16.6 ms frame.
    if (this.seenKeyEvents.has(event)) return;
    this.seenKeyEvents.add(event);

    switch (event.key) {
      case 'Escape':
        this.togglePause();
        return;

      case ' ':
        if (this.paused) return;
        this.handleSpace();
        return;

      case 'Backspace':
        if (this.paused) return;
        this.handleBackspace();
        return;

      case 'Tab':
        event.preventDefault();
        if (this.paused) return;
        this.handleTab();
        return;
    }

    if (this.paused) return;
    if (event.key.length === 1 && /^[a-zA-Z]$/.test(event.key)) {
      this.handleLetter(event.key.toLowerCase());
    }
  };

  // ── Input handlers ──────────────────────────────────────────────────────────

  private handleLetter(letter: string): void {
    const result = this.typingSystem.pressLetter(letter, this.enemies);

    switch (result.kind) {
      case 'match':
        this.scoringSystem.onCorrectChar();
        this.syncHighlights();
        break;

      case 'complete': {
        this.scoringSystem.onCorrectChar();
        const idx = this.enemies.findIndex((e) => e.id === result.enemyId);
        if (idx !== -1) {
          const enemy = this.enemies[idx];
          enemy.setProgress(enemy.word.length);
          this.scoringSystem.onZap(enemy.word, enemy.type);
          this.zapperSystem.gainOnZap(enemy.word);
          this.zapEnemyAt(idx);
          // Increment fishProcessed — only on correctly typed words.
          const prev = useMatchStore.getState().fishProcessed;
          useMatchStore.getState().setFishProcessed(prev + 1);
        }
        this.syncHighlights();
        eventBus.emit('match:zapperChanged', {
          chargePct: this.zapperSystem.chargePct(),
        });
        this.emitScore();
        break;
      }

      case 'miss':
        this.scoringSystem.onMiss();
        this.syncHighlights();
        this.emitScore();
        break;

      case 'noop':
        break;
    }
  }

  private handleSpace(): void {
    // §7: Only fires when zapper is full; otherwise ignored.
    if (!this.zapperSystem.isFull()) return;

    // Screen-wide electric blast (classic Shark Zapper juice).
    this.flashScreen(0x8fe3ff, 0.5, 260);

    // Zapper discharge: score each enemy, electrocute all, clear typedPrefix.
    // Note: zapper kills do NOT increment fishProcessed (not typed correctly).
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const enemy = this.enemies[i];
      this.scoringSystem.awardZapperKill(enemy.word, enemy.type);
      this.zapEnemyAt(i);
    }
    this.typingSystem.clearPrefix();

    this.zapperSystem.discharge();
    eventBus.emit('match:zapperChanged', { chargePct: 0 });
    this.emitScore();
  }

  private handleBackspace(): void {
    this.typingSystem.backspace(this.enemies);
    this.syncHighlights();
  }

  private handleTab(): void {
    this.typingSystem.clearPrefix();
    this.syncHighlights();
  }

  // ── Visual helpers ──────────────────────────────────────────────────────────

  private syncHighlights(): void {
    const prefix = this.typingSystem.typedPrefix;
    if (prefix.length === 0) {
      for (const enemy of this.enemies) {
        enemy.clearHighlight();
      }
      return;
    }

    for (const enemy of this.enemies) {
      if (enemy.word.toLowerCase().startsWith(prefix)) {
        enemy.setProgress(prefix.length);
      } else {
        enemy.clearHighlight();
      }
    }
  }

  private spawnEnemy(req: SpawnRequest): void {
    const id = this.nextEnemyId++;
    // Lane Y is bounded by the actual current viewport height so creatures
    // never spawn off-screen vertically when the window is resized.
    const h = this.scale.height || FALLBACK_HEIGHT;
    const y = Phaser.Math.Between(60, h - 60);
    // Spawn just past the right edge so creatures swim *in* rather than popping.
    const spawnX = (this.scale.width || 800) + 40;
    let enemy: Enemy;

    if (req.type === 'shark') {
      // Resolve the sprite key from variant + id. resolveEnemyVisual only ever
      // returns keys registered in PreloadScene (regression R3: an unregistered
      // key makes Phaser fall back to its __MISSING texture — invisible enemy).
      const { spriteKey } = resolveEnemyVisual(req.variant, id);
      // Use baseSpeed from the level to seed the per-enemy speed, with a gentle
      // time-based ramp multiplier and small random jitter.
      const elapsedSec = this.startTime >= 0 ? (this.time.now - this.startTime) / 1000 : 0;
      const ramp = Math.min(1 + 0.25 * (elapsedSec / 60), 1.6);
      const speed = (this.level.baseSpeed ?? 60) * (0.85 + Math.random() * 0.3) * ramp;
      enemy = createShark(this, id, req.word, y, speed, spawnX, spriteKey);
    } else {
      const speed = 90 + Math.random() * 30;
      enemy = createPiranha(this, id, req.word, y, speed, spawnX);
    }

    this.enemies.push(enemy);
    if (this.typingSystem.typedPrefix.length > 0) {
      this.syncHighlights();
    }
  }

  /** @testOnly — exposes internal enemy list for Playwright / unit smoke tests. */
  public getEnemiesForTest(): Enemy[] {
    return this.enemies;
  }

  /** @testOnly — exposes current typedPrefix for Playwright / unit smoke tests. */
  public getTypedPrefixForTest(): string {
    return this.typingSystem.typedPrefix;
  }

  /** Remove enemy by index, calling its destroy() for full tween cleanup. */
  private removeEnemy(index: number): void {
    const enemy = this.enemies[index];
    enemy.destroy();
    this.enemies.splice(index, 1);
  }

  /**
   * Remove enemy from the active list and play the electrocution death FX.
   * The container is detached from `enemies` first so update() no longer moves
   * it; playZapDeath owns the container teardown (do not also call destroy()).
   */
  private zapEnemyAt(index: number): void {
    const enemy = this.enemies[index];
    this.enemies.splice(index, 1);
    playZapDeath(this, enemy);
  }

  /** Brief full-viewport colour flash (zapper discharge / boss hits). */
  private flashScreen(color: number, alpha: number, duration: number): void {
    const flash = this.add
      .rectangle(0, 0, this.scale.width, this.scale.height, color, alpha)
      .setOrigin(0, 0)
      .setDepth(1000);
    this.tweens.add({
      targets: flash,
      alpha: 0,
      duration,
      ease: 'Cubic.easeOut',
      onComplete: () => flash.destroy(),
    });
  }

  // ── Score / pause helpers ───────────────────────────────────────────────────

  private emitScore(): void {
    const snap = this.scoringSystem.snapshot(this.time.now);
    eventBus.emit('match:scoreChanged', snap);
  }

  private togglePause(): void {
    this.paused = !this.paused;
    if (this.paused) {
      this.tweens.pauseAll();
    } else {
      this.tweens.resumeAll();
    }
    eventBus.emit('match:paused', { paused: this.paused });
  }

  private endMatch(won: boolean): void {
    if (this.gameEnded) return;
    this.gameEnded = true;
    this.input.keyboard?.off('keydown', this.onKey, this);

    const snap = this.scoringSystem.snapshot(this.time.now);
    eventBus.emit('match:ended', {
      won,
      score: snap.score,
      wpm: snap.wpm,
      accuracy: snap.accuracy,
    });
  }
}
