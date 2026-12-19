import Phaser from 'phaser';
import type { Level } from '../../types/dto';
import { eventBus } from '../eventBus';
import { SpawnSystem } from '../systems/SpawnSystem';
import type { SpawnRequest, WaveDirectorStatus } from '../systems/SpawnSystem';
import {
  TypingSystem,
  computeTypingCue,
  typingCuesEqual,
  type TypingCueSnapshot,
} from '../systems/TypingSystem';
import { ScoringSystem, calculateStageMastery } from '../systems/ScoringSystem';
import { ZapperSystem } from '../systems/ZapperSystem';
import { createDiver } from '../entities/Diver';
import type { DiverEntity } from '../entities/Diver';
import type { Enemy } from '../entities/Enemy';
import { playZapDeath } from '../entities/zapFx';
import { useMatchStore } from '../../state/matchStore';
import { ensureCreatureAtlas } from '../rendering/AtlasBuilder';
import { clampDeltaSec } from '../rendering/CreatureRig';
import {
  buildLightningBolt,
  clearCombatFx,
  drawJaggedLightning,
  emitAtlasSparks,
  fireHarpoonPulse,
  getActiveCombatFxCounts,
  playDiverChompAndMercyWave,
  playZapperDischarge,
  stepCombatFx,
} from '../rendering/CombatFx';
import { UnderwaterBackdrop } from '../rendering/UnderwaterBackdrop';
import {
  CREATURE_ARCHETYPES,
  parseLevelNumber,
  type CreatureArchetypeKey,
} from '../creatures/archetypes';
import { createCreatureEntity } from '../creatures/CreatureEntity';
import { buildPiranhaSchoolSlots, pickSpawnY } from '../creatures/lanePicker';
import { PiranhaSchoolTracker } from '../creatures/schoolTracker';
import {
  buildWaveScript,
  computeLevelDepthMeters,
  type WaveScript,
} from '../../catalog/waveScripts';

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
 * Selects a de-conflicted spawn lane Y across the 6 soft horizontal lanes
 * (`[96, viewportH - 96]`), enforcing `>= 84 px` clearance from active enemies
 * near the right spawn margin (`x > viewportW - 320`).
 */
export function pickDeconflictedSpawnY(
  viewportH: number,
  viewportW: number,
  existingEnemies: readonly { x: number; visual: { y: number }; rig?: { logicalHeight?: number } }[],
  rng: () => number = Math.random,
): number {
  const occupants = existingEnemies.map((e) => ({
    x: e.x,
    y: e.visual.y,
    halfHeight: ((e.rig?.logicalHeight ?? 62) / 2) + 22,
  }));
  return pickSpawnY(viewportW, viewportH, occupants, rng).y;
}

export class GameScene extends Phaser.Scene {
  private level!: Level;
  private levelNumber = 1;
  private waveScript!: WaveScript;
  private enemies: Enemy[] = [];

  private spawnSystem!: SpawnSystem;
  private typingSystem!: TypingSystem;
  private scoringSystem!: ScoringSystem;
  private zapperSystem!: ZapperSystem;
  private schoolTracker = new PiranhaSchoolTracker(
    CREATURE_ARCHETYPES.piranha.schoolClearBonusPts,
  );

  private lives = 3;
  private threatsCleared = 0;
  private lastAnnouncedWave = 0;
  private wasInDiverDescent = false;
  private paused = false;
  private pausedAt = -1;
  private gameEnded = false;
  private startTime = 0;
  private activeElapsedMs = 0;
  private scoreEmitAccMs = 0;
  private nextEnemyId = 1;
  private lastBannerText = '';
  private lastWaveBannerText = '';
  private lastTypingCue: TypingCueSnapshot | null = null;
  // R5: deduplicate intra-frame Phaser KeyboardManager event queue replays
  private seenKeyEvents = new WeakSet<object>();

  private diver?: DiverEntity;
  private backdrop?: UnderwaterBackdrop;

  constructor() {
    super({ key: 'GameScene' });
  }

  init(data?: { level?: Level; initialLives?: number }): void {
    // R2 defensive guard: if Phaser auto-started us without data, do nothing.
    if (!data?.level) return;
    this.level = data.level;
    this.levelNumber = parseLevelNumber(this.level.id);
    clearCombatFx(this);
    this.enemies = [];
    this.lives =
      typeof data.initialLives === 'number' && Number.isFinite(data.initialLives)
        ? Math.min(3, Math.max(1, Math.round(data.initialLives)))
        : 3;
    this.threatsCleared = 0;
    this.lastAnnouncedWave = 0;
    this.wasInDiverDescent = false;
    this.paused = false;
    this.pausedAt = -1;
    this.gameEnded = false;
    this.startTime = 0;
    this.activeElapsedMs = 0;
    this.scoreEmitAccMs = 0;
    this.nextEnemyId = 1;
    this.lastBannerText = '';
    this.lastWaveBannerText = '';
    this.lastTypingCue = null;
    this.schoolTracker.reset();

    useMatchStore.getState().setFishProcessed(0);

    const wbl =
      this.level.wordsByLength ??
      (() => {
        const words = this.level.words.length > 0 ? this.level.words : ['fish'];
        const short = words.filter((w) => w.length <= 4);
        const medium = words.filter((w) => w.length >= 5 && w.length <= 6);
        const long = words.filter((w) => w.length >= 7 && w.length <= 9);
        const xlong = words.filter((w) => w.length >= 10);
        return {
          short,
          medium,
          long,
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

    const quota = Math.max(1, Math.round(this.level.fishQuota ?? 15));
    this.waveScript = buildWaveScript(this.levelNumber, quota, vw);

    this.spawnSystem = new SpawnSystem({
      wordsByLength: wbl,
      variantWeights: vw,
      baseSpawnRate: this.level.spawnRate,
      fishQuota: quota,
      maxActive: this.level.maxActive ?? 6,
      levelNumber: this.levelNumber,
      archetypeWeights: this.level.archetypeWeights as
        | Partial<Record<CreatureArchetypeKey, number>>
        | undefined,
      waveBeats: this.waveScript.waves,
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
    this.activeElapsedMs = 0;
    this.scoreEmitAccMs = 0;
    this.pausedAt = -1;
    if (this.time) this.time.paused = false;
    this.scoringSystem.enableTickClock();
    this.spawnSystem.reset();
    this.schoolTracker.reset();
    this.threatsCleared = 0;
    this.lastAnnouncedWave = 1;
    this.wasInDiverDescent = false;

    // ── Vibrant 6-Zone Underwater Compositor ───────────────────────────────
    this.backdrop = new UnderwaterBackdrop(this, { levelId: this.level?.id });

    // ── Diver (continuous flipper kick + 2.8s regulator bubble bursts) ─────
    this.diver = createDiver(this, DIVER_X, (this.scale.height || FALLBACK_HEIGHT) / 2);

    const onResize = (gameSize: Phaser.Structs.Size) => {
      const safeW =
        Number.isFinite(gameSize.width) && gameSize.width > 0
          ? Math.max(320, gameSize.width)
          : 800;
      const safeH =
        Number.isFinite(gameSize.height) && gameSize.height > 0
          ? Math.max(240, gameSize.height)
          : FALLBACK_HEIGHT;
      this.backdrop?.resize(safeW, safeH);
      this.diver?.setBaseY(safeH / 2);
      for (const enemy of this.enemies) {
        enemy.clampToViewport?.(safeW, safeH);
      }
    };
    this.scale.on(Phaser.Scale.Events.RESIZE, onResize);

    this.input.keyboard?.off('keydown', this.onKey, this);
    this.input.keyboard?.on('keydown', this.onKey, this);
    const onPauseRequested = () => {
      if (!this.gameEnded) this.togglePause();
    };
    const onZapperRequested = () => {
      if (!this.gameEnded && !this.paused) this.handleSpace();
    };
    eventBus.on('match:zapperRequested', onZapperRequested);
    eventBus.on('match:pauseRequested', onPauseRequested);
    this.events?.once?.(Phaser.Scenes.Events.SHUTDOWN, () => {
      eventBus.off('match:pauseRequested', onPauseRequested);
      eventBus.off('match:zapperRequested', onZapperRequested);
      this.scale.off?.(Phaser.Scale.Events.RESIZE, onResize);
      this.input.keyboard?.off('keydown', this.onKey, this);
      clearCombatFx(this);
      for (const enemy of this.enemies) {
        enemy.destroy();
      }
      this.enemies = [];
      this.diver?.destroy();
      this.diver = undefined;
      this.backdrop?.destroy();
      this.backdrop = undefined;
    });

    const firstWave = this.waveScript?.waves[0];
    if (firstWave) {
      this.spawnWaveBanner(
        `WAVE 1/${this.waveScript.waves.length} — ${firstWave.label.toUpperCase()}`,
      );
    }

    eventBus.emit('match:livesChanged', { lives: this.lives });
    eventBus.emit('match:zapperChanged', { chargePct: 0 });
    this.emitWaveTelemetry();
    this.emitTypingCue();
    this.emitScore();
  }

  update(_time: number, delta: number): void {
    if (this.gameEnded || this.paused) return;

    const now = this.time.now;

    // R1 first-tick rebase
    if (this.startTime === -1) {
      this.startTime = now;
      this.scoringSystem.start(now);
      this.scoringSystem.enableTickClock();
      this.activeElapsedMs = 0;
      this.scoreEmitAccMs = 0;
    }

    // Clamp delta to <= 50 ms (0.05 s) to eliminate hitch teleports, spawn bursts & hidden-tab clock jumps
    const dtSec = clampDeltaSec(delta);
    const clampedDeltaMs = dtSec * 1000;
    this.activeElapsedMs += clampedDeltaMs;
    this.scoringSystem.tick(clampedDeltaMs);
    this.scoreEmitAccMs += clampedDeltaMs;

    this.backdrop?.tick(dtSec);
    this.diver?.tick(dtSec);
    stepCombatFx(this, dtSec);

    // ── 1. WaveDirector Spawn (including ALL remaining queued armor plates) ─
    const activeWords = this.enemies.flatMap((e) =>
      typeof e.remainingWords === 'function' ? e.remainingWords() : [e.word],
    );
    const requests = this.spawnSystem.tick(
      clampedDeltaMs,
      this.enemies.length,
      activeWords,
    );
    if (requests.length > 0) {
      this.spawnBatch(requests);
    }

    this.syncWaveTransitions();

    // ── 2. Advance CreatureRig spine waves, special mechanics & collisions ──
    let removedAnyThisFrame = false;
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const enemy = this.enemies[i];
      if (typeof enemy.tick === 'function') {
        enemy.tick(dtSec);
      } else {
        enemy.visual.x -= enemy.speed * dtSec;
        enemy.x = enemy.visual.x;
      }

      // Path 3: Electric Jellyfish non-lethal top-edge exit (y < -40)
      if (enemy.exitedTopNonLethally?.()) {
        const removedId = enemy.id;
        this.enemies.splice(i, 1);
        enemy.destroy();
        this.threatsCleared++;
        removedAnyThisFrame = true;
        this.typingSystem.onEnemyRemoved(removedId, this.enemies);
        this.syncHighlights();
        continue;
      }

      // Path 4: Diver collision (x <= DIVER_X + 30)
      if (enemy.visual.x <= DIVER_X + 30) {
        const removedId = enemy.id;
        this.schoolTracker.onMemberReachedDiver(enemy.schoolId);
        this.scoringSystem.onEnemyReachedDiver();

        // Detach biting enemy from active targetable list FIRST so TypingSystem
        // never targets a creature mid-bite, then play 310 ms chomp lunge +
        // 2-pulse 0xff4444 diver flash + 'diver_wounded' cue + +90 px mercy wave.
        this.enemies.splice(i, 1);
        this.threatsCleared++;
        removedAnyThisFrame = true;
        this.typingSystem.onEnemyRemoved(removedId, this.enemies);
        this.syncHighlights();

        const diverY =
          this.diver?.container.y ?? (this.scale.height || FALLBACK_HEIGHT) / 2;
        playDiverChompAndMercyWave(
          this,
          DIVER_X,
          diverY,
          enemy,
          this.enemies,
          this.diver,
        );

        this.lives--;
        eventBus.emit('match:livesChanged', { lives: this.lives });
        if (this.lives <= 0) {
          this.emitWaveTelemetry();
          this.endMatch(false);
          return;
        }
      }
    }

    if (this.typingSystem.typedPrefix.length > 0) {
      this.typingSystem.syncTargets(this.enemies);
      this.syncHighlights();
    } else {
      this.emitTypingCue();
    }

    if (requests.length > 0 || removedAnyThisFrame) {
      this.emitWaveTelemetry();
    }

    // ── 3. Zero-AFK Wave-Clear Win Rule ─────────────────────────────────────
    if (this.checkWaveClearWin()) {
      return;
    }

    // ── 4. Throttled score emit ─────────────────────────────────────────────
    if (this.scoreEmitAccMs >= SCORE_EMIT_INTERVAL) {
      this.scoreEmitAccMs = 0;
      this.emitScore();
    }
  }

  private checkWaveClearWin(): boolean {
    if (
      this.startTime !== -1 &&
      this.spawnSystem.isWaveScriptComplete() &&
      this.enemies.length === 0 &&
      this.lives > 0
    ) {
      this.emitWaveTelemetry();
      this.endMatch(true);
      return true;
    }
    return false;
  }

  private syncWaveTransitions(): void {
    const status = this.spawnSystem.getWaveStatus();

    if (status.inDiverDescent && !this.wasInDiverDescent) {
      this.wasInDiverDescent = true;
      this.backdrop?.triggerDiverDescent(
        Math.max(0.5, status.breatherRemainingMs / 1000),
      );
      eventBus.emit('audio:sfx', { sfx: 'wave_descent' });
      this.spawnWaveBanner('⏬ DIVER DESCENT — DEPTH INCREASING');
      this.emitWaveTelemetry();
      return;
    }

    if (!status.inDiverDescent && this.wasInDiverDescent) {
      this.wasInDiverDescent = false;
    }

    if (
      !status.inBreather &&
      !status.isComplete &&
      status.waveIndex > this.lastAnnouncedWave
    ) {
      this.lastAnnouncedWave = status.waveIndex;
      this.spawnWaveBanner(
        `WAVE ${status.waveIndex}/${status.totalWaves} — ${status.waveLabel.toUpperCase()}`,
      );
      this.emitWaveTelemetry();
    }
  }

  private emitWaveTelemetry(): void {
    if (!this.spawnSystem || !this.waveScript) return;
    const status = this.spawnSystem.getWaveStatus();
    const totalThreats = Math.max(
      status.expectedTotalEntities,
      this.threatsCleared + this.enemies.length,
    );
    const progress01 =
      totalThreats > 0 ? Math.min(1, this.threatsCleared / totalThreats) : 0;
    const depthMeters = computeLevelDepthMeters(this.levelNumber, progress01);
    const payload = {
      waveIndex: status.waveIndex,
      totalWaves: status.totalWaves,
      waveLabel: status.waveLabel,
      depthMeters,
      zoneName: this.waveScript.zoneName,
      threatsCleared: this.threatsCleared,
      totalThreats,
      descending: status.inDiverDescent || Boolean(this.backdrop?.isDescending()),
    };
    useMatchStore.getState().setWaveInfo(payload);
    eventBus.emit('match:waveChanged', payload);
  }

  private onKey = (event: KeyboardEvent): void => {
    if (!event || typeof event !== 'object' || this.gameEnded) return;
    if (this.seenKeyEvents.has(event)) return;
    this.seenKeyEvents.add(event);
    if (event.ctrlKey || event.altKey || event.metaKey) return;

    switch (event.key) {
      case 'Enter':
        event.preventDefault?.();
        if (event.repeat) return;
        eventBus.emit('typing:keyFeedback', {
          key: 'Enter',
          code: event.code,
          outcome: 'action',
          timestamp: Date.now(),
        });
        this.togglePause();
        return;

      case ' ':
        event.preventDefault?.();
        if (event.repeat || this.paused) return;
        eventBus.emit('typing:keyFeedback', {
          key: ' ',
          code: event.code,
          outcome: this.zapperSystem.isFull() && this.enemies.length > 0 ? 'correct' : 'action',
          timestamp: Date.now(),
        });
        this.handleSpace();
        return;

      case 'Backspace':
        if (this.paused) return;
        eventBus.emit('typing:keyFeedback', {
          key: 'Backspace',
          code: event.code,
          outcome: 'action',
          timestamp: Date.now(),
        });
        this.handleBackspace();
        return;

      case 'Tab':
        event.preventDefault();
        if (this.paused) return;
        eventBus.emit('typing:keyFeedback', {
          key: 'Tab',
          code: event.code,
          outcome: 'action',
          timestamp: Date.now(),
        });
        this.handleTab();
        return;
    }

    if (this.paused) return;
    if (event.key.length === 1 && /^[a-zA-Z]$/.test(event.key)) {
      this.handleLetter(event.key.toLowerCase(), event.code);
    }
  };

  private handleLetter(letter: string, code?: string): void {
    const result = this.typingSystem.pressLetter(letter, this.enemies);

    switch (result.kind) {
      case 'match': {
        this.scoringSystem.onCorrectChar();
        const primary = this.syncHighlights();
        if (primary) {
          this.fireHarpoonAtEnemy(primary);
        }
        eventBus.emit('typing:keyFeedback', {
          key: letter,
          code,
          outcome: 'correct',
          timestamp: Date.now(),
        });
        eventBus.emit('audio:sfx', {
          sfx: 'key_match',
          typedLength: this.typingSystem.typedPrefix.length,
        });
        break;
      }

      case 'complete': {
        this.scoringSystem.onCorrectChar();
        eventBus.emit('typing:keyFeedback', {
          key: letter,
          code,
          outcome: 'correct',
          timestamp: Date.now(),
        });
        const idx = this.enemies.findIndex((e) => e.id === result.enemyId);
        if (idx !== -1) {
          const enemy = this.enemies[idx];
          const completedWord = enemy.word;
          enemy.setProgress(completedWord.length, 'primary');
          this.fireHarpoonAtEnemy(enemy);

          if (typeof enemy.onPlateCompleted === 'function') {
            const viewportW = this.scale?.width || 800;
            const plateRes = enemy.onPlateCompleted(viewportW);

            if (!plateRes.destroyed) {
              // Multi-word Hammerhead / Tiger Shark intermediate armor plate break
              this.scoringSystem.onZap(completedWord, enemy.type, 1.0);
              this.zapperSystem.gainAmount(plateRes.zapperGainPct);
              eventBus.emit('audio:sfx', { sfx: 'armor_break' });

              const packOrigin = this.diver?.rig.getPackOrigin() ?? {
                x: DIVER_X - 4,
                y: (this.scale?.height || FALLBACK_HEIGHT) / 2 - 8,
              };
              const bolt = buildLightningBolt(
                packOrigin.x,
                packOrigin.y,
                enemy.x,
                enemy.visual.y,
                5,
                14,
                enemy.id,
              );
              drawJaggedLightning(this, bolt, 150);
            } else {
              // Path 1: Typed final-plate kill
              this.scoringSystem.onZap(
                completedWord,
                enemy.type,
                plateRes.scoreMultiplier,
              );
              this.zapperSystem.gainOnZap(completedWord, plateRes.zapperGainPct);

              const killX = enemy.x;
              const killY = enemy.visual.y;
              const killedArchetype = enemy.archetype;
              const killedSchoolId = enemy.schoolId;

              eventBus.emit('audio:sfx', {
                sfx:
                  killedArchetype === 'electric_jellyfish' || enemy.spriteKey === 'jellyfish'
                    ? 'jellyfish_zap'
                    : 'word_zap',
              });

              this.zapEnemyAt(idx);

              if (killedArchetype === 'electric_jellyfish') {
                this.dischargeJellyfishShockSlow(killX, killY);
              }
              if (killedArchetype === 'piranha') {
                const schoolRes =
                  this.schoolTracker.onMemberKilledByPlayer(killedSchoolId);
                if (schoolRes.schoolClearedBonus) {
                  this.scoringSystem.awardBonus(schoolRes.bonusPoints);
                  eventBus.emit('audio:sfx', { sfx: 'school_cleared' });
                  this.spawnFloatingBanner(
                    `SCHOOL CLEARED! +${schoolRes.bonusPoints}`,
                    killX,
                    killY - 26,
                  );
                }
              }

              const prev = useMatchStore.getState().fishProcessed;
              useMatchStore.getState().setFishProcessed(prev + 1);
            }
          } else {
            this.scoringSystem.onZap(completedWord, enemy.type);
            this.zapperSystem.gainOnZap(completedWord);
            eventBus.emit('audio:sfx', {
              sfx:
                enemy.archetype === 'electric_jellyfish' || enemy.spriteKey === 'jellyfish'
                  ? 'jellyfish_zap'
                  : 'word_zap',
            });
            this.zapEnemyAt(idx);
            const prev = useMatchStore.getState().fishProcessed;
            useMatchStore.getState().setFishProcessed(prev + 1);
          }
        }
        this.syncHighlights();
        eventBus.emit('match:zapperChanged', {
          chargePct: this.zapperSystem.chargePct(),
        });
        this.emitWaveTelemetry();
        this.emitScore();
        break;
      }

      case 'miss': {
        this.scoringSystem.onMiss();
        const primary = this.syncHighlights();
        primary?.flashTypo?.();
        eventBus.emit('typing:keyFeedback', {
          key: letter,
          code,
          outcome: 'wrong',
          timestamp: Date.now(),
        });
        eventBus.emit('audio:sfx', { sfx: 'key_miss' });
        this.emitScore();
        break;
      }

      case 'noop':
        break;
    }
  }

  /**
   * Zapping an Electric Jellyfish arcs cyan lightning to nearby threats within
   * `320 px` and applies a `0.5s` `0.45x` shock-slow.
   */
  private dischargeJellyfishShockSlow(jellyX: number, jellyY: number): void {
    const cfg = CREATURE_ARCHETYPES.electric_jellyfish.pulseDrift!;
    for (const other of this.enemies) {
      const dist = Math.hypot(other.x - jellyX, other.visual.y - jellyY);
      if (dist <= cfg.shockRadiusPx) {
        other.applyShockSlow?.(cfg.shockDurationMs / 1000, cfg.shockSlowMult);
        const arc = buildLightningBolt(
          jellyX,
          jellyY,
          other.x,
          other.visual.y,
          5,
          12,
          other.id,
        );
        drawJaggedLightning(this, arc, 220);
        emitAtlasSparks(this, other.x, other.visual.y, 6, 0x5ffbf1);
      }
    }
  }

  private spawnFloatingBanner(label: string, x: number, y: number): void {
    this.lastBannerText = label;
    if (typeof this.add?.text !== 'function') return;
    const w = this.scale?.width || 800;
    const clampedX = Math.max(150, Math.min(w - 150, Math.round(x)));
    const clampedY = Math.max(72, Math.round(y));

    const banner = this.add.text(clampedX, clampedY, label, {
      fontSize: '24px',
      fontFamily:
        '"JetBrains Mono", "Fira Code", ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
      fontStyle: 'bold',
      color: '#FFD166',
      stroke: '#04101f',
      strokeThickness: 5,
      shadow: {
        offsetX: 0,
        offsetY: 2,
        color: 'rgba(0, 0, 0, 0.85)',
        blur: 4,
        stroke: true,
        fill: true,
      },
    });
    banner.setOrigin?.(0.5, 0.5);
    banner.setDepth?.(60);

    this.tweens?.add?.({
      targets: banner,
      y: clampedY - 40,
      alpha: 0,
      duration: 1050,
      ease: 'Cubic.easeOut',
      onComplete: () => banner.destroy?.(),
    });
  }

  private spawnWaveBanner(label: string): void {
    this.lastWaveBannerText = label;
    if (typeof this.add?.text !== 'function') return;
    const w = this.scale?.width || 800;
    const centerX = Math.round(w / 2);
    const startY = 82;

    const banner = this.add.text(centerX, startY, label, {
      fontSize: '22px',
      fontFamily:
        '"JetBrains Mono", "Fira Code", ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
      fontStyle: 'bold',
      color: '#7EF9FF',
      stroke: '#041428',
      strokeThickness: 5,
      shadow: {
        offsetX: 0,
        offsetY: 2,
        color: 'rgba(0, 0, 0, 0.85)',
        blur: 4,
        stroke: true,
        fill: true,
      },
    });
    banner.setOrigin?.(0.5, 0.5);
    banner.setDepth?.(55);

    this.tweens?.add?.({
      targets: banner,
      y: startY - 14,
      alpha: 0,
      duration: 1650,
      ease: 'Sine.easeIn',
      onComplete: () => banner.destroy?.(),
    });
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
    if (!this.zapperSystem.isFull() || this.enemies.length === 0) return;

    eventBus.emit('audio:sfx', { sfx: 'zapper_discharge' });

    const packOrigin = this.diver?.rig.getPackOrigin() ?? {
      x: DIVER_X - 4,
      y: (this.scale.height || FALLBACK_HEIGHT) / 2 - 8,
    };
    playZapperDischarge(this, packOrigin, []);

    // Path 2: Shark Zapper batch kill — splices every enemy & increments threatsCleared
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const enemy = this.enemies[i];
      const killX = enemy.x;
      const killY = enemy.visual.y;
      const schoolId = enemy.schoolId;

      this.scoringSystem.awardZapperKill(enemy.word, enemy.type);
      this.zapEnemyAt(i);

      if (enemy.archetype === 'piranha' && schoolId !== undefined) {
        const schoolRes = this.schoolTracker.onMemberKilledByPlayer(schoolId);
        if (schoolRes.schoolClearedBonus) {
          this.scoringSystem.awardBonus(schoolRes.bonusPoints);
          eventBus.emit('audio:sfx', { sfx: 'school_cleared' });
          this.spawnFloatingBanner(
            `SCHOOL CLEARED! +${schoolRes.bonusPoints}`,
            killX,
            killY - 26,
          );
        }
      }
    }
    this.typingSystem.clearPrefix();
    this.emitTypingCue();

    this.zapperSystem.discharge();
    eventBus.emit('match:zapperChanged', { chargePct: 0 });
    this.emitWaveTelemetry();
    this.emitScore();
  }

  private handleBackspace(): void {
    this.typingSystem.backspace(this.enemies);
    this.syncHighlights();
    eventBus.emit('audio:sfx', { sfx: 'backspace' });
  }

  private handleTab(): void {
    if (this.typingSystem.typedPrefix.length > 0) {
      eventBus.emit('audio:sfx', { sfx: 'backspace' });
    }
    this.typingSystem.clearPrefix();
    this.syncHighlights();
  }

  private emitTypingCue(): void {
    if (!this.typingSystem) return;
    const next = computeTypingCue(this.enemies, this.typingSystem.typedPrefix);
    if (!typingCuesEqual(this.lastTypingCue, next)) {
      this.lastTypingCue = next;
      eventBus.emit('typing:cueChanged', next);
    }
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
      this.emitTypingCue();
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

    this.emitTypingCue();
    return matches[0];
  }

  private computeBaseRampSpeed(): number {
    const elapsedSec = this.activeElapsedMs / 1000;
    const ramp = Math.min(1 + 0.25 * (elapsedSec / 60), 1.6);
    const jitter = 0.92 + Math.random() * 0.16;
    return (this.level.baseSpeed ?? 60) * jitter * ramp;
  }

  private spawnBatch(requests: readonly SpawnRequest[]): void {
    const w = this.scale?.width || 800;
    const h = this.scale?.height || FALLBACK_HEIGHT;
    const baseSpawnX = w + 68;

    // Partition coordinated piranha schools from standalone spawns
    const schoolGroups = new Map<number, SpawnRequest[]>();
    const standalone: SpawnRequest[] = [];

    for (const req of requests) {
      if (req.type === 'piranha' && req.schoolId !== undefined) {
        const list = schoolGroups.get(req.schoolId) ?? [];
        list.push(req);
        schoolGroups.set(req.schoolId, list);
      } else {
        standalone.push(req);
      }
    }

    for (const [schoolId, members] of schoolGroups.entries()) {
      this.schoolTracker.registerSchool(schoolId, members.length);
      const centerY = pickDeconflictedSpawnY(h, w, this.enemies);
      const slots = buildPiranhaSchoolSlots(members.length, baseSpawnX, centerY, h);
      const schoolBaseSpeed = this.computeBaseRampSpeed();

      for (let i = 0; i < members.length; i++) {
        const req = members[i];
        const slot = slots[i];
        const id = this.nextEnemyId++;
        const entity = createCreatureEntity(this, {
          id,
          archetype: 'piranha',
          wordsQueue: req.wordsQueue,
          y: slot.y,
          baseLevelSpeed: schoolBaseSpeed,
          spawnX: slot.spawnX,
          diverX: DIVER_X,
          schoolId,
        });
        this.enemies.push(entity);
      }
    }

    for (const req of standalone) {
      this.spawnEnemy(req);
    }

    if (this.typingSystem.typedPrefix.length > 0) {
      this.syncHighlights();
    } else {
      this.emitTypingCue();
    }
  }

  private spawnEnemy(req: SpawnRequest): void {
    const id = this.nextEnemyId++;
    const w = this.scale?.width || 800;
    const h = this.scale?.height || FALLBACK_HEIGHT;
    const y = pickDeconflictedSpawnY(h, w, this.enemies);
    const spawnX = w + 68;
    const baseLevelSpeed = this.computeBaseRampSpeed();

    const enemy = createCreatureEntity(this, {
      id,
      archetype: req.archetype,
      wordsQueue: req.wordsQueue,
      y,
      baseLevelSpeed,
      spawnX,
      diverX: DIVER_X,
      schoolId: req.type === 'piranha' ? req.schoolId : undefined,
    });

    this.enemies.push(enemy);
    if (this.typingSystem.typedPrefix.length > 0) {
      this.syncHighlights();
    } else {
      this.emitTypingCue();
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

  /** @testOnly — exposes Shark Zapper charge (0..100) for tests. */
  public getZapperChargeForTest(): number {
    return this.zapperSystem.chargePct();
  }

  /** @testOnly — exposes current remaining lives for tests. */
  public getLivesForTest(): number {
    return this.lives;
  }

  /** @testOnly — exposes most recent floating callout banner text. */
  public getLastBannerTextForTest(): string {
    return this.lastBannerText;
  }

  /** @testOnly — exposes most recent wave / Diver Descent banner text. */
  public getLastWaveBannerForTest(): string {
    return this.lastWaveBannerText;
  }

  /** @testOnly — exposes live WaveDirector status & threatsCleared for tests. */
  public getWaveStatusForTest(): WaveDirectorStatus & { threatsCleared: number } {
    return {
      ...this.spawnSystem.getWaveStatus(),
      threatsCleared: this.threatsCleared,
    };
  }

  /** @testOnly — exposes active frame-stepped zap/bite/vignette FX counts. */
  public getActiveCombatFxCountsForTest(): ReturnType<typeof getActiveCombatFxCounts> {
    return getActiveCombatFxCounts(this);
  }

  private zapEnemyAt(index: number): void {
    const enemy = this.enemies[index];
    this.enemies.splice(index, 1);
    this.threatsCleared++;
    this.typingSystem.onEnemyRemoved(enemy.id, this.enemies);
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
        if (this.scoringSystem.startTime >= 0) {
          this.scoringSystem.startTime += pauseDuration;
        }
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
    if (won) {
      const mastery = calculateStageMastery({
        combatScore: snap.score,
        clearTimeSec: snap.clearTimeSec,
        accuracy: snap.accuracy,
        charsTyped: this.scoringSystem.charsTyped,
        livesRemaining: this.lives,
        levelNumber: this.levelNumber,
      });
      eventBus.emit('match:ended', {
        won: true,
        score: mastery.totalScore,
        clearTimeSec: snap.clearTimeSec,
        accuracy: snap.accuracy,
        charsCorrect: this.scoringSystem.charsCorrect,
        charsTyped: this.scoringSystem.charsTyped,
        livesRemaining: this.lives,
        mastery,
      });
      return;
    }

    eventBus.emit('match:ended', {
      won: false,
      score: snap.score,
      clearTimeSec: snap.clearTimeSec,
      accuracy: snap.accuracy,
      charsCorrect: this.scoringSystem.charsCorrect,
      charsTyped: this.scoringSystem.charsTyped,
      livesRemaining: this.lives,
    });
  }
}
