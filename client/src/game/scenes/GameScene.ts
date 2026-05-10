import Phaser from 'phaser';
import type { Level } from '../../types/dto';
import { eventBus } from '../eventBus';
import { SpawnSystem } from '../systems/SpawnSystem';
import { TypingSystem } from '../systems/TypingSystem';
import { ScoringSystem } from '../systems/ScoringSystem';
import { ZapperSystem } from '../systems/ZapperSystem';
import { createShark } from '../entities/Shark';
import { createPiranha } from '../entities/Piranha';
import { createDiver } from '../entities/Diver';
import type { DiverEntity } from '../entities/Diver';
import type { Enemy } from '../entities/Enemy';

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

    this.spawnSystem = new SpawnSystem(this.level.words, this.level.spawnRate);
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
    this.input.keyboard?.on('keydown', this.onKey, this);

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
    const requests = this.spawnSystem.tick(delta);
    for (const req of requests) {
      this.spawnEnemy(req.type, req.word);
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
        this.typingSystem.onEnemyRemoved(enemy.id);
        this.scoringSystem.onEnemyReachedDiver();
        this.removeEnemy(i);
        this.lives--;
        eventBus.emit('match:livesChanged', { lives: this.lives });
        if (this.lives <= 0) {
          this.endMatch(false);
          return;
        }
      }
    }

    // ── 3. Win condition ────────────────────────────────────────────────────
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
      case 'lock':
        this.scoringSystem.onCorrectChar();
        this.updateHighlight(result.enemyId);
        break;

      case 'progress':
        this.scoringSystem.onCorrectChar();
        this.updateHighlight(result.enemyId, result.typedLength);
        break;

      case 'complete': {
        this.scoringSystem.onCorrectChar();
        const idx = this.enemies.findIndex((e) => e.id === result.enemyId);
        if (idx !== -1) {
          const enemy = this.enemies[idx];
          this.scoringSystem.onZap(enemy.word, enemy.type);
          this.zapperSystem.gainOnZap(enemy.word);
          this.removeEnemy(idx);
        }
        eventBus.emit('match:zapperChanged', {
          chargePct: this.zapperSystem.chargePct(),
        });
        this.emitScore();
        break;
      }

      case 'miss':
        this.scoringSystem.onMiss();
        this.emitScore();
        break;

      case 'noop':
        break;
    }
  }

  private handleSpace(): void {
    // §7: Only fires when zapper is full; otherwise ignored.
    if (!this.zapperSystem.isFull()) return;

    // Zapper discharge: score each enemy, remove all.
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const enemy = this.enemies[i];
      this.scoringSystem.awardZapperKill(enemy.word, enemy.type);
      this.typingSystem.onEnemyRemoved(enemy.id);
      this.removeEnemy(i);
    }

    this.zapperSystem.discharge();
    eventBus.emit('match:zapperChanged', { chargePct: 0 });
    this.emitScore();
  }

  private handleBackspace(): void {
    // Cancel lock — restore visual.
    const wasLocked = this.typingSystem.activeId;
    this.typingSystem.cancelLock();
    if (wasLocked !== null) {
      const enemy = this.enemies.find((e) => e.id === wasLocked);
      enemy?.clearHighlight();
    }
  }

  private handleTab(): void {
    const result = this.typingSystem.switchLockSameLetter(this.enemies);
    if (result.kind === 'lock') {
      // Clear old highlights, apply to new target.
      for (const e of this.enemies) e.clearHighlight();
      this.updateHighlight(result.enemyId);
    }
  }

  // ── Visual helpers ──────────────────────────────────────────────────────────

  private updateHighlight(enemyId: number, typedLength?: number): void {
    // Clear all highlights first (only one target at a time).
    for (const e of this.enemies) e.clearHighlight();
    const target = this.enemies.find((e) => e.id === enemyId);
    if (target) {
      const len = typedLength ?? this.typingSystem.typedLength;
      target.setProgress(len);
    }
  }

  private spawnEnemy(type: 'shark' | 'piranha', word: string): void {
    const id = this.nextEnemyId++;
    // Lane Y is bounded by the actual current viewport height so creatures
    // never spawn off-screen vertically when the window is resized.
    const h = this.scale.height || FALLBACK_HEIGHT;
    const y = Phaser.Math.Between(60, h - 60);
    // Spawn just past the right edge so creatures swim *in* rather than popping.
    const spawnX = (this.scale.width || 800) + 40;
    let enemy: Enemy;

    if (type === 'shark') {
      const elapsedSec = (this.time.now - this.startTime) / 1000;
      const speed =
        (40 + Math.random() * 20) *
        Math.min(1 + 0.4 * (elapsedSec / 60), 2.0);
      enemy = createShark(this, id, word, y, speed, spawnX);
    } else {
      const speed = 90 + Math.random() * 30;
      enemy = createPiranha(this, id, word, y, speed, spawnX);
    }

    this.enemies.push(enemy);
  }

  /** @testOnly — exposes internal enemy list for Playwright / unit smoke tests. */
  public getEnemiesForTest(): Enemy[] {
    return this.enemies;
  }

  /** Remove enemy by index, calling its destroy() for full tween cleanup. */
  private removeEnemy(index: number): void {
    const enemy = this.enemies[index];
    enemy.destroy();
    this.enemies.splice(index, 1);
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
