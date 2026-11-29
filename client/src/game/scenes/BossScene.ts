/**
 * BossScene — the final-boss "deflection duel" in the Zone 6 Hadal Trench.
 *
 * Renders the giant Megalodon via `CreatureRig` (continuous 60–120+ FPS spine
 * deformation + X-ray skeleton impact strobes), stationary fixed-anchor
 * `WordPill` torpedo labels with full multi-word prefix highlighting,
 * `DiverRig` flipper kick + regulator bubbles, and Zone 6 hydrothermal vent
 * `UnderwaterBackdrop`.
 */
import Phaser from 'phaser';
import { eventBus } from '../eventBus';
import { TypingSystem } from '../systems/TypingSystem';
import type { Targetable } from '../systems/TypingSystem';
import { hasPrefixCollision } from '../systems/SpawnSystem';
import { ScoringSystem } from '../systems/ScoringSystem';
import { createDiver } from '../entities/Diver';
import type { DiverEntity } from '../entities/Diver';
import { sparkBurst } from '../entities/zapFx';
import { SPRITE_KEYS, SPRITE_SIZES } from '../sprites/svg';
import { ensureCreatureAtlas } from '../rendering/AtlasBuilder';
import {
  CreatureRig,
  WordPill,
  clampDeltaSec,
  type WordPillRole,
} from '../rendering/CreatureRig';
import {
  buildLightningBolt,
  clearCombatFx,
  drawJaggedLightning,
  emitDiverWoundedCue,
  emitRisingBubbles,
  stepCombatFx,
} from '../rendering/CombatFx';
import { UnderwaterBackdrop } from '../rendering/UnderwaterBackdrop';

const DIVER_X = 90;
const FALLBACK_HEIGHT = 600;
const BOSS_MAX_HP = 12;
const START_LIVES = 3;
const MAX_ACTIVE_PROJECTILES = 4;
const SCORE_EMIT_INTERVAL = 100;

const WORDS_EASY = [
  'reef', 'tide', 'kelp', 'wave', 'foam', 'salt', 'crab', 'fish', 'dive', 'sand',
];
const WORDS_MED = [
  'coral', 'ocean', 'shark', 'diver', 'abyss', 'pearl', 'squid', 'whale', 'shoal', 'brine',
];
const WORDS_HARD = [
  'harpoon', 'current', 'trident', 'seaweed', 'torpedo', 'krakens', 'tidalwave', 'leviathan',
  'submarine', 'whirlpool',
];

interface Projectile extends Targetable {
  container: Phaser.GameObjects.Container;
  speed: number;
  highlightedLength: number;
  typed: Phaser.GameObjects.Text;
  remain: Phaser.GameObjects.Text;
  bg: Phaser.GameObjects.Rectangle;
  pill?: WordPill;
}

export class BossScene extends Phaser.Scene {
  private typingSystem = new TypingSystem();
  private scoringSystem = new ScoringSystem();
  private diver?: DiverEntity;
  private backdrop?: UnderwaterBackdrop;
  private boss?: Phaser.GameObjects.Container;
  private bossRig?: CreatureRig;
  private bossBaseY = 300;
  private bossHoverPhase = 0;

  private projectiles: Projectile[] = [];
  private hp = BOSS_MAX_HP;
  private lives = START_LIVES;
  private nextId = 1;
  private startTime = -1;
  private paused = false;
  private pausedAt = -1;
  private lastScoreEmit = 0;
  private nextFireAt = 0;
  private gameEnded = false;
  // R5: deduplicate intra-frame Phaser KeyboardManager event queue replays
  private seenKeyEvents = new WeakSet<object>();

  constructor() {
    super({ key: 'BossScene' });
  }

  preload(): void {
    // Synchronous 2x HiDPI atlas built in create().
  }

  create(): void {
    if (import.meta.env.DEV) {
      (window as unknown as { __phaserGame: Phaser.Game }).__phaserGame = this.game;
    }

    ensureCreatureAtlas(this);

    this.typingSystem = new TypingSystem();
    this.scoringSystem = new ScoringSystem();
    this.projectiles = [];
    this.hp = BOSS_MAX_HP;
    this.lives = START_LIVES;
    this.nextId = 1;
    this.startTime = -1;
    this.paused = false;
    this.pausedAt = -1;
    if (this.time) this.time.paused = false;
    this.lastScoreEmit = 0;
    this.nextFireAt = 1200;
    this.gameEnded = false;
    this.bossHoverPhase = 0;

    const w = this.scale.width || 800;
    const h = this.scale.height || FALLBACK_HEIGHT;
    this.bossBaseY = h / 2;

    // Zone 6 Hadal Trench ocean floor with seabed & hydrothermal vent plumes
    this.backdrop = new UnderwaterBackdrop(this, {
      zoneOverride: 6,
      showSeabed: true,
    });

    this.diver = createDiver(this, DIVER_X, h / 2);

    // Colossal Megalodon hovering on the right with continuous 60–120+ FPS spine rig
    const bossSize = SPRITE_SIZES.boss;
    this.bossRig = new CreatureRig(this, {
      id: 99,
      speciesKey: SPRITE_KEYS.boss,
      speed: 78,
      bobAmp: 6,
      bobHz: 0.42,
      minSwimHz: 1.25,
      maxSwimHz: 2.8,
    });
    this.boss = this.add.container(
      w - bossSize.w / 2 - 24,
      this.bossBaseY,
      [this.bossRig.view],
    );
    this.boss.setDepth?.(18);

    const onResize = (gs: Phaser.Structs.Size) => {
      this.backdrop?.resize(gs.width, gs.height);
      this.diver?.setBaseY(gs.height / 2);
      this.bossBaseY = gs.height / 2;
      this.boss?.setX(gs.width - bossSize.w / 2 - 24);
    };
    this.scale.on(Phaser.Scale.Events.RESIZE, onResize);

    this.input.keyboard?.off('keydown', this.onKey, this);
    this.input.keyboard?.on('keydown', this.onKey, this);
    this.events?.once?.(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off?.(Phaser.Scale.Events.RESIZE, onResize);
      this.input.keyboard?.off('keydown', this.onKey, this);
      clearCombatFx(this);
      this.backdrop?.destroy();
      this.backdrop = undefined;
    });

    eventBus.emit('match:livesChanged', { lives: this.lives });
    eventBus.emit('match:zapperChanged', { chargePct: 0 });
    eventBus.emit('boss:hpChanged', { hpPct: 100 });
    eventBus.emit('audio:sfx', { sfx: 'boss_intro' });
    this.emitScore();
  }

  update(_time: number, delta: number): void {
    if (this.gameEnded || this.paused) return;
    const now = this.time.now;
    if (this.startTime === -1) {
      this.startTime = now;
      this.scoringSystem.start(now);
      this.lastScoreEmit = now;
    }

    const dtSec = clampDeltaSec(delta);

    this.backdrop?.tick(dtSec);
    this.diver?.tick(dtSec);
    stepCombatFx(this, dtSec);

    this.bossRig?.tick(dtSec, 72 + (BOSS_MAX_HP - this.hp) * 4);
    this.bossHoverPhase = (this.bossHoverPhase + dtSec * 1.45) % (Math.PI * 64);
    if (this.boss) {
      this.boss.y = this.bossBaseY + Math.sin(this.bossHoverPhase) * 18;
    }

    if (now - this.startTime >= this.nextFireAt) {
      if (this.projectiles.length < MAX_ACTIVE_PROJECTILES) this.fireProjectile();
      this.nextFireAt = now - this.startTime + this.fireInterval();
      this.bossRig?.playChompLunge();
    }

    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.container.x -= p.speed * dtSec;
      p.x = p.container.x;
      p.pill?.tick(dtSec);
      if (p.container.x <= DIVER_X + 24) {
        const removedId = p.id;
        this.destroyProjectile(i);
        this.typingSystem.onEnemyRemoved(removedId, this.projectiles);
        this.syncHighlights();
        this.loseLife();
        if (this.gameEnded) return;
      }
    }

    if (now - this.lastScoreEmit >= SCORE_EMIT_INTERVAL) {
      this.emitScore();
      this.lastScoreEmit = now;
    }
  }

  private fireInterval(): number {
    if (this.hp > 8) return 2200;
    if (this.hp > 4) return 1650;
    return 1150;
  }

  private wordBank(): string[] {
    if (this.hp > 8) return WORDS_EASY;
    if (this.hp > 4) return WORDS_MED;
    return WORDS_HARD;
  }

  private fireProjectile(): void {
    const activeWords = this.projectiles.map((p) => p.word);
    const bank = this.wordBank().filter((w) => !hasPrefixCollision(w, activeWords));
    const pool = bank.length > 0 ? bank : this.wordBank();
    const word = pool[Math.floor(Math.random() * pool.length)];

    const h = this.scale.height || FALLBACK_HEIGHT;
    const y = Phaser.Math.Between(74, h - 74);
    const startX = (this.boss?.x ?? this.scale.width) - 85;
    const speed = 55 + (BOSS_MAX_HP - this.hp) * 5;

    const body = this.add.ellipse(0, 14, 28, 12, 0xff6b3d).setStrokeStyle(1.5, 0xfef08a);
    const pill = new WordPill(this, word, {
      fontSizePx: 19,
      yOffset: -6,
    });

    const container = this.add.container(startX, Math.round(y), [body, pill.container]);
    container.setDepth?.(16);

    const p: Projectile = {
      id: this.nextId++,
      word,
      x: startX,
      speed,
      highlightedLength: 0,
      container,
      typed: pill.typedText,
      remain: pill.remainText,
      bg: pill.bg,
      pill,
    };
    this.projectiles.push(p);

    if (this.typingSystem.typedPrefix.length > 0) {
      this.syncHighlights();
    }
    eventBus.emit('audio:sfx', { sfx: 'torpedo_launch' });
  }

  private onKey = (event: KeyboardEvent): void => {
    if (this.gameEnded) return;
    if (this.seenKeyEvents.has(event)) return;
    this.seenKeyEvents.add(event);

    if (event.key === 'Escape') {
      this.togglePause();
      return;
    }
    if (this.paused) return;

    if (event.key === 'Tab') {
      event.preventDefault();
      if (this.typingSystem.typedPrefix.length > 0) {
        eventBus.emit('audio:sfx', { sfx: 'backspace' });
      }
      this.typingSystem.clearPrefix();
      this.syncHighlights();
      return;
    }
    if (event.key === 'Backspace') {
      this.typingSystem.backspace(this.projectiles);
      this.syncHighlights();
      eventBus.emit('audio:sfx', { sfx: 'backspace' });
      return;
    }
    if (event.key.length === 1 && /^[a-zA-Z]$/.test(event.key)) {
      this.handleLetter(event.key.toLowerCase());
    }
  };

  private handleLetter(letter: string): void {
    const result = this.typingSystem.pressLetter(letter, this.projectiles);
    switch (result.kind) {
      case 'match':
        this.scoringSystem.onCorrectChar();
        this.diver?.rig.triggerSpearRecoil();
        this.syncHighlights();
        eventBus.emit('audio:sfx', {
          sfx: 'key_match',
          typedLength: this.typingSystem.typedPrefix.length,
        });
        break;
      case 'complete': {
        this.scoringSystem.onCorrectChar();
        this.diver?.rig.triggerSpearRecoil();
        const idx = this.projectiles.findIndex((p) => p.id === result.enemyId);
        if (idx !== -1) {
          const p = this.projectiles[idx];
          this.scoringSystem.onZap(p.word, 'shark');
          this.projectiles.splice(idx, 1);
          this.deflectToBoss(p);
        }
        this.syncHighlights();
        this.emitScore();
        break;
      }
      case 'miss': {
        this.scoringSystem.onMiss();
        const primary = this.syncHighlights();
        primary?.pill?.flashTypo();
        eventBus.emit('audio:sfx', { sfx: 'key_miss' });
        this.emitScore();
        break;
      }
    }
  }

  private syncHighlights(): Projectile | undefined {
    const prefix = this.typingSystem.typedPrefix;
    if (prefix.length === 0) {
      for (const p of this.projectiles) {
        this.setProgress(p, 0, 'idle');
      }
      return undefined;
    }
    const matches = this.projectiles
      .filter((p) => p.word.toLowerCase().startsWith(prefix))
      .sort((a, b) => (a.x !== b.x ? a.x - b.x : a.id - b.id));
    const primaryId = matches[0]?.id ?? null;

    for (const p of this.projectiles) {
      if (p.word.toLowerCase().startsWith(prefix)) {
        this.setProgress(
          p,
          prefix.length,
          p.id === primaryId ? 'primary' : 'candidate',
        );
      } else {
        this.setProgress(p, 0, 'idle');
      }
    }
    return matches[0];
  }

  private setProgress(
    p: Projectile,
    typedLength: number,
    role: WordPillRole = 'primary',
  ): void {
    p.highlightedLength = typedLength;
    if (p.pill) {
      p.pill.setProgress(typedLength, role);
      return;
    }
    const typedSlice = p.word.slice(0, typedLength);
    const remainSlice = p.word.slice(typedLength);
    p.typed.setText(typedSlice);
    p.typed.setVisible(typedSlice.length > 0);
    p.remain.setText(remainSlice);
    p.remain.setVisible(remainSlice.length > 0);
    p.bg.setStrokeStyle(typedLength > 0 ? 1.5 : 1, typedLength > 0 ? 0x7ee08f : 0xff6a4a);
    (p as unknown as { layout?: () => void }).layout?.();
  }

  /** @testOnly — exposes internal projectiles for Playwright / unit tests. */
  public getProjectilesForTest(): Projectile[] {
    return this.projectiles;
  }

  /** @testOnly — exposes current typedPrefix for Playwright / unit tests. */
  public getTypedPrefixForTest(): string {
    return this.typingSystem.typedPrefix;
  }

  /** @testOnly — exposes ocean backdrop compositor for seabed/zone verification. */
  public getBackdropForTest(): UnderwaterBackdrop | undefined {
    return this.backdrop;
  }

  private deflectToBoss(p: Projectile): void {
    eventBus.emit('audio:sfx', { sfx: 'torpedo_deflect' });
    const targetX = (this.boss?.x ?? this.scale.width) - 40;
    const targetY = this.boss?.y ?? p.container.y;
    if (p.pill) {
      p.pill.setProgress(p.word.length, 'primary');
    } else {
      p.typed.setText(p.word);
      p.typed.setVisible(true);
      p.typed.setColor('#8fe3ff');
      p.remain.setText('');
      p.remain.setVisible(false);
    }
    this.tweens.add({
      targets: p.container,
      x: targetX,
      y: targetY,
      duration: 210,
      ease: 'Quad.easeIn',
      onComplete: () => {
        p.pill?.destroy();
        p.container.destroy(true);
        this.damageBoss();
      },
    });
  }

  private damageBoss(): void {
    if (this.gameEnded) return;
    this.hp = Math.max(0, this.hp - 1);
    eventBus.emit('audio:sfx', { sfx: 'boss_impact' });
    eventBus.emit('boss:hpChanged', { hpPct: (this.hp / BOSS_MAX_HP) * 100 });

    if (this.boss) {
      const bx = this.boss.x;
      const by = this.boss.y;
      sparkBurst(this, bx - 40, by, 18);
      const bolt = buildLightningBolt(bx - 95, by - 12, bx + 45, by + 10, 6, 18);
      drawJaggedLightning(this, bolt, 150);

      // Brief X-ray Megalodon skeleton strobe on impact
      this.bossRig?.setXrayMode(true);
      this.time?.delayedCall?.(55, () => this.bossRig?.setXrayMode(false));
      this.time?.delayedCall?.(105, () => this.bossRig?.setXrayMode(true));
      this.time?.delayedCall?.(155, () => this.bossRig?.setXrayMode(false));
    }

    this.flashScreen(0xff5a3c, 0.24, 180);
    if (this.hp <= 0) this.defeatBoss();
  }

  private defeatBoss(): void {
    if (this.gameEnded) return;
    this.gameEnded = true;
    this.input.keyboard?.off('keydown', this.onKey, this);
    this.bossRig?.stopMotion();
    this.bossRig?.setXrayMode(true);

    if (this.boss) {
      for (let i = 0; i < 5; i++) {
        this.time?.delayedCall?.(i * 120, () => {
          if (this.boss) {
            const sx = this.boss.x + Phaser.Math.Between(-70, 70);
            const sy = this.boss.y + Phaser.Math.Between(-35, 35);
            sparkBurst(this, sx, sy, 14);
            emitRisingBubbles(this, sx, sy, 6, true);
          }
        });
      }
      this.flashScreen(0x7ef9ff, 0.52, 420);
      this.tweens.add({
        targets: this.boss,
        y: (this.scale.height || FALLBACK_HEIGHT) + 220,
        angle: 35,
        alpha: 0,
        duration: 920,
        delay: 300,
        ease: 'Cubic.easeIn',
      });
    }
    this.time?.delayedCall?.(1300, () => this.endMatch(true));
  }

  private loseLife(): void {
    this.lives--;
    this.scoringSystem.onEnemyReachedDiver();
    this.diver?.playWoundedFlash();
    emitDiverWoundedCue();
    this.flashScreen(0xff4444, 0.14, 210);
    eventBus.emit('match:livesChanged', { lives: this.lives });
    if (this.lives <= 0) this.endMatch(false);
  }

  private togglePause(): void {
    this.paused = !this.paused;
    if (this.paused) {
      this.pausedAt = this.time?.now ?? 0;
      this.tweens?.pauseAll?.();
      this.anims?.pauseAll?.();
      if (this.time) this.time.paused = true;
      this.backdrop?.setPaused(true);
    } else {
      const pauseDur =
        this.pausedAt >= 0 ? Math.max(0, (this.time?.now ?? 0) - this.pausedAt) : 0;
      if (this.startTime !== -1 && pauseDur > 0) {
        this.startTime += pauseDur;
        this.lastScoreEmit += pauseDur;
        this.scoringSystem.startTime += pauseDur;
      }
      this.pausedAt = -1;
      if (this.time) this.time.paused = false;
      this.tweens?.resumeAll?.();
      this.anims?.resumeAll?.();
      this.backdrop?.setPaused(false);
    }
    eventBus.emit('match:paused', { paused: this.paused });
  }

  private destroyProjectile(index: number): void {
    this.projectiles[index].pill?.destroy();
    this.projectiles[index].container.destroy(true);
    this.projectiles.splice(index, 1);
  }

  private flashScreen(color: number, alpha: number, duration: number): void {
    const flash = this.add
      .rectangle(0, 0, this.scale.width, this.scale.height, color, alpha)
      .setOrigin(0, 0)
      .setDepth(1000);
    this.tweens.add({
      targets: flash,
      alpha: 0,
      duration,
      onComplete: () => flash.destroy(),
    });
  }

  private emitScore(): void {
    const effectiveNow =
      this.paused && this.pausedAt >= 0 ? this.pausedAt : this.time.now;
    eventBus.emit('match:scoreChanged', this.scoringSystem.snapshot(effectiveNow));
  }

  private endMatch(won: boolean): void {
    if (this.gameEnded && !won) return;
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
