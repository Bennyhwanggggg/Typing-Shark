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
import { useMatchStore } from '../../state/matchStore';
import { ensureCreatureAtlas } from '../rendering/AtlasBuilder';
import { clampDeltaSec } from '../rendering/CreatureRig';
import {
  fireHarpoonPulse,
  playDiverChompAndMercyWave,
  playZapperDischarge,
} from '../rendering/CombatFx';
import { UnderwaterBackdrop } from '../rendering/UnderwaterBackdrop';

const DIVER_X = 80;
const FALLBACK_HEIGHT = 600;
const SCORE_EMIT_INTERVAL = 100; // ms — throttle to <=10 Hz

function setSceneParticlesPaused(scene: Phaser.Scene, paused: boolean): void {
  const children = scene.children?.list;
  if (!Array.isArray(children)) return;
  for (const child of children) {
    const maybeEmitter = child as unknown as {
      type?: string;
      pause?: () => void;
      resume?: () => void;
    };
    if (maybeEmitter.type === 'ParticleEmitter') {
      if (paused) maybeEmitter.pause?.();
      else maybeEmitter.resume?.();
    }
  }
}

/**
 * Selects a spawn lane Y in `[68, viewportH - 68]` maximizing vertical
 * clearance from active enemies near the right margin so sprites and word
 * pills never spawn stacked on top of each other.
 */
export function pickDeconflictedSpawnY(
  viewportH: number,
  viewportW: number,
  existingEnemies: readonly { x: number; visual: { y: number } }[],
  rng: () => number = Math.random,
): number {
  const minY = 68;
  const maxY = Math.max(minY + 40, viewportH - 68);
  const laneCount = 7;
  const recentNearSpawn = existingEnemies.filter((e) => e.x > viewportW - 260);

  if (recentNearSpawn.length === 0) {
    return Math.round(minY + rng() * (maxY - minY));
  }

  let bestLaneY = Math.round((minY + maxY) / 2);
  let bestClearance = -1;
  const startOffset = Math.floor(rng() * laneCount);

  for (let k = 0; k < laneCount; k++) {
    const idx = (startOffset + k) % laneCount;
    const baseLaneY = minY + ((idx + 0.5) / laneCount) * (maxY - minY);
    const jitter = (rng() * 2 - 1) * 10;
    const candidateY = Math.max(minY, Math.min(maxY, Math.round(baseLaneY + jitter)));

    let minDist = Infinity;
    for (const other of recentNearSpawn) {
      const d = Math.abs(other.visual.y - candidateY);
      if (d < minDist) minDist = d;
    }

    if (minDist > bestClearance) {
      bestClearance = minDist;
      bestLaneY = candidateY;
    }
  }

  return bestLaneY;
}

export class GameScene extends Phaser.Scene {
  private level!: Level;
  private enemies: Enemy[] = [];

  private spawnSystem!: SpawnSystem;
  private typingSystem!: TypingSystem;
  private scoringSystem!: ScoringSystem;
  private zapperSystem!: ZapperSystem;

  private lives = 3;
  private paused = false;
  private pausedAt = -1;
  private gameEnded = false;
  private startTime = 0;
  private lastScoreEmit = 0;
  private nextEnemyId = 1;
  // R5: deduplicate intra-frame Phaser KeyboardManager event queue replays
  private seenKeyEvents = new WeakSet<object>();

  private diver?: DiverEntity;
  private backdrop?: UnderwaterBackdrop;

  constructor() {
    super({ key: 'GameScene' });
  }

  init(data?: { level?: Level }): void {
    // R2 defensive guard: if Phaser auto-started us without data, do nothing.
    if (!data?.level) return;
    this.level = data.level;
    this.enemies = [];
    this.lives = 3;
    this.paused = false;
    this.pausedAt = -1;
    this.gameEnded = false;
    this.startTime = 0;
    this.lastScoreEmit = 0;
    this.nextEnemyId = 1;

    useMatchStore.getState().setFishProcessed(0);

    const wbl =
      this.level.wordsByLength ??
      (() => {
        const short = this.level.words.filter((w) => w.length <= 4);
        const medium = this.level.words.filter((w) => w.length >= 5 && w.length <= 6);
        const long = this.level.words.filter((w) => w.length >= 7 && w.length <= 9);
        const xlong = this.level.words.filter((w) => w.length >= 10);
        const fallback = this.level.words.length > 0 ? this.level.words : ['fish'];
        return {
          short: short.length > 0 ? short : fallback,
          medium: medium.length > 0 ? medium : fallback,
          long: long.length > 0 ? long : fallback,
          xlong: xlong.length > 0 ? xlong : undefined,
        };
      })();

    const vw = this.level.variantWeights ?? {
      blueShark: 0.35,
      orangeShark: 0.25,
      greenShark: 0.15,
      jelly: 0.15,
      piranha: 0.1,
    };

    this.spawnSystem = new SpawnSystem({
      wordsByLength: wbl,
      variantWeights: vw,
      baseSpawnRate: this.level.spawnRate,
      fishQuota: this.level.fishQuota ?? 15,
      maxActive: this.level.maxActive ?? 6,
    });
    this.typingSystem = new TypingSystem();
    this.scoringSystem = new ScoringSystem();
    this.zapperSystem = new ZapperSystem();
  }

  create(): void {
    if (import.meta.env.DEV) {
      (window as unknown as { __phaserGame: Phaser.Game }).__phaserGame = this.game;
    }

    ensureCreatureAtlas(this);

    // R1: never capture this.time.now in create(); rebase on first update() tick.
    this.startTime = -1;
    this.pausedAt = -1;
    if (this.time) this.time.paused = false;
    this.spawnSystem.reset();

    // ── Vibrant 6-Zone Underwater Compositor ───────────────────────────────
    this.backdrop = new UnderwaterBackdrop(this, { levelId: this.level?.id });

    // ── Diver (continuous flipper kick + 2.8s regulator bubble bursts) ─────
    this.diver = createDiver(this, DIVER_X, (this.scale.height || FALLBACK_HEIGHT) / 2);

    const onResize = (gameSize: Phaser.Structs.Size) => {
      this.backdrop?.resize(gameSize.width, gameSize.height);
      this.diver?.setBaseY(gameSize.height / 2);
    };
    this.scale.on(Phaser.Scale.Events.RESIZE, onResize);

    this.input.keyboard?.off('keydown', this.onKey, this);
    this.input.keyboard?.on('keydown', this.onKey, this);
    this.events?.once?.(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off?.(Phaser.Scale.Events.RESIZE, onResize);
      this.input.keyboard?.off('keydown', this.onKey, this);
      this.backdrop?.destroy();
      this.backdrop = undefined;
    });

    eventBus.emit('match:livesChanged', { lives: this.lives });
    eventBus.emit('match:zapperChanged', { chargePct: 0 });
    this.emitScore();
  }

  update(_time: number, delta: number): void {
    if (this.gameEnded || this.paused) return;

    const now = this.time.now;

    // R1 first-tick rebase
    if (this.startTime === -1) {
      this.startTime = now;
      this.scoringSystem.start(now);
      this.lastScoreEmit = now;
    }

    // Clamp delta to <= 50 ms (0.05 s) to eliminate hitch teleports & spawn bursts
    const dtSec = clampDeltaSec(delta);
    const clampedDeltaMs = dtSec * 1000;

    this.backdrop?.tick(dtSec);
    this.diver?.tick(dtSec);

    // ── 1. Spawn (passing activeWords for PR #19 prefix collision avoidance) ─
    const activeWords = this.enemies.map((e) => e.word);
    const requests = this.spawnSystem.tick(
      clampedDeltaMs,
      this.enemies.length,
      activeWords,
    );
    for (const req of requests) {
      this.spawnEnemy(req);
    }

    // ── 2. Advance CreatureRig spine waves & 2*swimPhase thrust surge ──────
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const enemy = this.enemies[i];
      if (typeof enemy.tick === 'function') {
        enemy.tick(dtSec);
      } else {
        enemy.visual.x -= enemy.speed * dtSec;
        enemy.x = enemy.visual.x;
      }

      if (enemy.visual.x <= DIVER_X + 30) {
        const removedId = enemy.id;
        this.scoringSystem.onEnemyReachedDiver();

        // Detach biting enemy first, then fire jaw-chomp + crimson shake + +90 px mercy pushback
        this.enemies.splice(i, 1);
        const diverY =
          this.diver?.container.y ?? (this.scale.height || FALLBACK_HEIGHT) / 2;
        playDiverChompAndMercyWave(
          this,
          DIVER_X,
          diverY,
          enemy,
          this.enemies,
          this.diver?.rig,
        );
        enemy.destroy();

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

  private onKey = (event: KeyboardEvent): void => {
    if (this.gameEnded) return;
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

  private handleLetter(letter: string): void {
    const result = this.typingSystem.pressLetter(letter, this.enemies);

    switch (result.kind) {
      case 'match': {
        this.scoringSystem.onCorrectChar();
        const primary = this.syncHighlights();
        if (primary) {
          this.fireHarpoonAtEnemy(primary);
        }
        break;
      }

      case 'complete': {
        this.scoringSystem.onCorrectChar();
        const idx = this.enemies.findIndex((e) => e.id === result.enemyId);
        if (idx !== -1) {
          const enemy = this.enemies[idx];
          enemy.setProgress(enemy.word.length, 'primary');
          this.fireHarpoonAtEnemy(enemy);
          this.scoringSystem.onZap(enemy.word, enemy.type);
          this.zapperSystem.gainOnZap(enemy.word);
          this.zapEnemyAt(idx);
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

      case 'miss': {
        this.scoringSystem.onMiss();
        const primary = this.syncHighlights();
        primary?.flashTypo?.();
        this.emitScore();
        break;
      }

      case 'noop':
        break;
    }
  }

  private fireHarpoonAtEnemy(target: Enemy): void {
    this.diver?.rig.triggerSpearRecoil();
    const tip = this.diver?.rig.getSpearTip() ?? {
      x: DIVER_X + 34,
      y: (this.scale.height || FALLBACK_HEIGHT) / 2,
    };
    fireHarpoonPulse(this, tip.x, tip.y, target);
  }

  private handleSpace(): void {
    if (!this.zapperSystem.isFull()) return;

    const packOrigin = this.diver?.rig.getPackOrigin() ?? {
      x: DIVER_X - 4,
      y: (this.scale.height || FALLBACK_HEIGHT) / 2 - 8,
    };
    playZapperDischarge(this, packOrigin, []);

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

  /**
   * Synchronizes stationary WordPill prefix highlights across ALL matching
   * enemies: closest threat receives `'primary'` (electric cyan), while
   * additional shared-prefix candidates receive `'candidate'` (warm gold).
   */
  private syncHighlights(): Enemy | undefined {
    const prefix = this.typingSystem.typedPrefix;
    if (prefix.length === 0) {
      for (const enemy of this.enemies) {
        enemy.clearHighlight();
      }
      return undefined;
    }

    const matches = this.enemies
      .filter((e) => e.word.toLowerCase().startsWith(prefix))
      .sort((a, b) => (a.x !== b.x ? a.x - b.x : a.id - b.id));

    const primaryId = matches[0]?.id ?? null;

    for (const enemy of this.enemies) {
      if (enemy.word.toLowerCase().startsWith(prefix)) {
        enemy.setProgress(
          prefix.length,
          enemy.id === primaryId ? 'primary' : 'candidate',
        );
      } else {
        enemy.clearHighlight();
      }
    }

    return matches[0];
  }

  private spawnEnemy(req: SpawnRequest): void {
    const id = this.nextEnemyId++;
    const w = this.scale.width || 800;
    const h = this.scale.height || FALLBACK_HEIGHT;
    const y = pickDeconflictedSpawnY(h, w, this.enemies);
    const spawnX = w + 42;
    let enemy: Enemy;

    if (req.type === 'shark') {
      const { spriteKey } = resolveEnemyVisual(req.variant, id);
      const elapsedSec =
        this.startTime >= 0 ? (this.time.now - this.startTime) / 1000 : 0;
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

  /** @testOnly — exposes ocean backdrop compositor for zone/pause verification. */
  public getBackdropForTest(): UnderwaterBackdrop | undefined {
    return this.backdrop;
  }

  /** @testOnly — exposes articulated diver rig for flipper/bubble verification. */
  public getDiverForTest(): DiverEntity | undefined {
    return this.diver;
  }

  /** @testOnly — exposes pause flag for deterministic tests. */
  public isPausedForTest(): boolean {
    return this.paused;
  }

  private zapEnemyAt(index: number): void {
    const enemy = this.enemies[index];
    this.enemies.splice(index, 1);
    const packOrigin = this.diver?.rig.getPackOrigin() ?? {
      x: DIVER_X - 4,
      y: (this.scale.height || FALLBACK_HEIGHT) / 2 - 8,
    };
    playZapDeath(this, enemy, undefined, packOrigin);
  }

  private emitScore(): void {
    const effectiveNow =
      this.paused && this.pausedAt >= 0 ? this.pausedAt : this.time.now;
    const snap = this.scoringSystem.snapshot(effectiveNow);
    eventBus.emit('match:scoreChanged', snap);
  }

  public togglePause(): void {
    this.paused = !this.paused;
    if (this.paused) {
      this.pausedAt = this.time?.now ?? 0;
      this.tweens?.pauseAll?.();
      this.anims?.pauseAll?.();
      if (this.time) this.time.paused = true;
      this.backdrop?.setPaused(true);
      setSceneParticlesPaused(this, true);
    } else {
      const now = this.time?.now ?? 0;
      const pauseDuration =
        this.pausedAt >= 0 ? Math.max(0, now - this.pausedAt) : 0;
      if (this.startTime !== -1 && pauseDuration > 0) {
        this.startTime += pauseDuration;
        this.lastScoreEmit += pauseDuration;
        this.scoringSystem.startTime += pauseDuration;
      }
      this.pausedAt = -1;
      if (this.time) this.time.paused = false;
      this.tweens?.resumeAll?.();
      this.anims?.resumeAll?.();
      this.backdrop?.setPaused(false);
      setSceneParticlesPaused(this, false);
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
