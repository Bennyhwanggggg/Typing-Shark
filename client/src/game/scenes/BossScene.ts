/**
 * BossScene — the final-boss "deflection duel", modelled on Typer Shark's boss
 * fights. A giant shark (Megalodon) hovers on the right and cannot be typed
 * directly. It fires lettered projectiles that swim toward the diver; typing a
 * projectile's word reverses it, sending it back to damage the boss. Untyped
 * projectiles that reach the diver cost a life. The Shark Zapper is disabled.
 *
 * Self-contained: it preloads its own textures and owns a single scene (no
 * Boot/Preload chain), driven by BossGame.tsx.
 */
import Phaser from 'phaser';
import { eventBus } from '../eventBus';
import { TypingSystem } from '../systems/TypingSystem';
import type { Targetable } from '../systems/TypingSystem';
import { ScoringSystem } from '../systems/ScoringSystem';
import { createDiver } from '../entities/Diver';
import type { DiverEntity } from '../entities/Diver';
import { sparkBurst } from '../entities/zapFx';
import { SPRITE_KEYS, SPRITE_SIZES, frameKey, animKey } from '../sprites/svg';
import { loadCreatureTextures, createCreatureAnims } from '../sprites/loadSprites';
import { makeBubbleTexture, makeSparkTexture, BUBBLE_KEY } from '../sprites/textures';

const DIVER_X = 90;
const FALLBACK_HEIGHT = 600;
const BOSS_MAX_HP = 12;
const START_LIVES = 3;
const MAX_ACTIVE_PROJECTILES = 4;
const SCORE_EMIT_INTERVAL = 100;

// Word banks by boss-health band (ramps up as the boss weakens).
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
  typed: Phaser.GameObjects.Text;
  remain: Phaser.GameObjects.Text;
  bg: Phaser.GameObjects.Rectangle;
}

export class BossScene extends Phaser.Scene {
  private typingSystem = new TypingSystem();
  private scoringSystem = new ScoringSystem();
  private diver?: DiverEntity;
  private boss?: Phaser.GameObjects.Container;
  private bossImage?: Phaser.GameObjects.Sprite;

  private projectiles: Projectile[] = [];
  private hp = BOSS_MAX_HP;
  private lives = START_LIVES;
  private nextId = 1;
  private startTime = -1;
  private lastScoreEmit = 0;
  private nextFireAt = 0;
  private gameEnded = false;

  constructor() {
    super({ key: 'BossScene' });
  }

  preload(): void {
    loadCreatureTextures(this);
    makeBubbleTexture(this);
    makeSparkTexture(this);
  }

  create(): void {
    if (import.meta.env.DEV) {
      (window as unknown as { __phaserGame: Phaser.Game }).__phaserGame = this.game;
    }
    this.typingSystem = new TypingSystem();
    this.scoringSystem = new ScoringSystem();
    this.projectiles = [];
    this.hp = BOSS_MAX_HP;
    this.lives = START_LIVES;
    this.nextId = 1;
    this.startTime = -1;
    this.lastScoreEmit = 0;
    this.nextFireAt = 1200; // brief grace before the first shot
    this.gameEnded = false;

    const w = this.scale.width || 800;
    const h = this.scale.height || FALLBACK_HEIGHT;

    // Darker, deeper background for the final encounter.
    const bg = this.add.rectangle(0, 0, w, h, 0x04122a).setOrigin(0, 0);

    if (this.textures.exists(BUBBLE_KEY)) {
      const bubbles = this.add.particles(0, 0, BUBBLE_KEY, {
        x: { min: 0, max: w },
        y: h + 10,
        speedY: { min: -30, max: -70 },
        scale: { min: 0.3, max: 0.9 },
        alpha: { start: 0.5, end: 0 },
        lifespan: { min: 4000, max: 9000 },
        frequency: 260,
        blendMode: 'ADD',
      });
      bubbles.setDepth(-1);
    }

    // Register the swim animations now that frame textures are loaded.
    createCreatureAnims(this);

    this.diver = createDiver(this, DIVER_X, h / 2);

    // Boss — large Megalodon on the right, swimming in place with a slow idle bob.
    const bossSize = SPRITE_SIZES.boss;
    this.bossImage = this.add.sprite(0, 0, frameKey(SPRITE_KEYS.boss, 0)).setFlipX(true);
    if (this.anims.exists(animKey(SPRITE_KEYS.boss))) {
      this.bossImage.play({ key: animKey(SPRITE_KEYS.boss), repeat: -1, frameRate: 7 });
    }
    this.boss = this.add.container(w - bossSize.w / 2 - 20, h / 2, [this.bossImage]);
    this.tweens.add({
      targets: this.boss,
      y: { from: h / 2 - 18, to: h / 2 + 18 },
      duration: 2200,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });

    this.scale.on(Phaser.Scale.Events.RESIZE, (gs: Phaser.Structs.Size) => {
      bg.setSize(gs.width, gs.height);
      this.diver?.container.setY(gs.height / 2);
      this.boss?.setX(gs.width - bossSize.w / 2 - 20);
    });

    this.input.keyboard?.on('keydown', this.onKey, this);

    eventBus.emit('match:livesChanged', { lives: this.lives });
    eventBus.emit('match:zapperChanged', { chargePct: 0 });
    eventBus.emit('boss:hpChanged', { hpPct: 100 });
    this.emitScore();
  }

  update(time: number, delta: number): void {
    if (this.gameEnded) return;
    const now = this.time.now;
    if (this.startTime === -1) {
      this.startTime = now;
      this.scoringSystem.start(now);
      this.lastScoreEmit = now;
    }

    // Fire on cadence (interval shrinks as the boss weakens).
    if (now - this.startTime >= this.nextFireAt) {
      if (this.projectiles.length < MAX_ACTIVE_PROJECTILES) this.fireProjectile();
      this.nextFireAt = now - this.startTime + this.fireInterval();
      this.telegraphLunge();
    }

    // Move projectiles left toward the diver.
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.container.x -= p.speed * (delta / 1000);
      p.x = p.container.x;
      if (p.container.x <= DIVER_X + 24) {
        this.typingSystem.onEnemyRemoved(p.id);
        this.destroyProjectile(i);
        this.loseLife();
        if (this.gameEnded) return;
      }
    }

    if (now - this.lastScoreEmit >= SCORE_EMIT_INTERVAL) {
      this.emitScore();
      this.lastScoreEmit = now;
    }
  }

  // ── Boss firing ─────────────────────────────────────────────────────────────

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
    // Avoid duplicate leading letters among active projectiles so first-letter
    // locking is unambiguous (classic-game design constraint).
    const activeLeads = new Set(this.projectiles.map((p) => p.word[0]));
    const bank = this.wordBank().filter((w) => !activeLeads.has(w[0]));
    const pool = bank.length > 0 ? bank : this.wordBank();
    const word = pool[Math.floor(Math.random() * pool.length)];

    const h = this.scale.height || FALLBACK_HEIGHT;
    const y = Phaser.Math.Between(70, h - 70);
    const startX = (this.boss?.x ?? this.scale.width) - 80;
    const speed = 55 + (BOSS_MAX_HP - this.hp) * 5; // faster as boss weakens

    const font = { fontSize: '20px', fontFamily: 'monospace', fontStyle: 'bold' } as const;
    const typed = this.add.text(0, 0, '', { ...font, color: '#7EE08F' }).setOrigin(0, 0.5);
    const remain = this.add.text(0, 0, word, { ...font, color: '#ffffff' }).setOrigin(0, 0.5);
    const bgW = word.length * 12 + 16;
    const bg = this.add.rectangle(0, 0, bgW, 24, 0x2a0d0d, 0.8).setStrokeStyle(1, 0xff6a4a);
    // Torpedo body under the label.
    const body = this.add.ellipse(0, 16, 26, 12, 0xff7a4a).setStrokeStyle(1, 0xffd0bd);
    layout();

    const container = this.add.container(startX, y, [body, bg, typed, remain]);

    const p: Projectile = { id: this.nextId++, word, x: startX, speed, container, typed, remain, bg };
    this.projectiles.push(p);

    function layout(): void {
      const total = typed.width + remain.width;
      const left = -total / 2;
      typed.setX(left);
      remain.setX(left + typed.width);
      bg.setSize(Math.max(total + 16, 20), 24);
    }
    (p as unknown as { layout: () => void }).layout = layout;
  }

  private telegraphLunge(): void {
    if (!this.bossImage) return;
    this.tweens.add({
      targets: this.bossImage,
      scaleX: { from: 1, to: 1.08 },
      duration: 120,
      yoyo: true,
      ease: 'Quad.easeOut',
    });
  }

  // ── Input ─────────────────────────────────────────────────────────────────

  private onKey = (event: KeyboardEvent): void => {
    if (this.gameEnded) return;
    if (event.key === 'Tab') {
      event.preventDefault();
      const r = this.typingSystem.switchLockSameLetter(this.projectiles);
      if (r.kind === 'lock') this.highlight(r.enemyId);
      return;
    }
    if (event.key === 'Backspace') {
      const was = this.typingSystem.activeId;
      this.typingSystem.cancelLock();
      if (was !== null) this.clearHighlight(was);
      return;
    }
    if (event.key.length === 1 && /^[a-zA-Z]$/.test(event.key)) {
      this.handleLetter(event.key.toLowerCase());
    }
  };

  private handleLetter(letter: string): void {
    const result = this.typingSystem.pressLetter(letter, this.projectiles);
    switch (result.kind) {
      case 'lock':
        this.scoringSystem.onCorrectChar();
        this.highlight(result.enemyId);
        break;
      case 'progress':
        this.scoringSystem.onCorrectChar();
        this.highlight(result.enemyId, result.typedLength);
        break;
      case 'complete': {
        this.scoringSystem.onCorrectChar();
        const idx = this.projectiles.findIndex((p) => p.id === result.enemyId);
        if (idx !== -1) {
          const p = this.projectiles[idx];
          this.scoringSystem.onZap(p.word, 'shark');
          this.projectiles.splice(idx, 1);
          this.deflectToBoss(p);
        }
        this.emitScore();
        break;
      }
      case 'miss':
        this.scoringSystem.onMiss();
        this.emitScore();
        break;
    }
  }

  private highlight(id: number, typedLength?: number): void {
    for (const p of this.projectiles) this.setProgress(p, 0);
    const t = this.projectiles.find((p) => p.id === id);
    if (t) this.setProgress(t, typedLength ?? this.typingSystem.typedLength);
  }

  private clearHighlight(id: number): void {
    const t = this.projectiles.find((p) => p.id === id);
    if (t) this.setProgress(t, 0);
  }

  private setProgress(p: Projectile, typedLength: number): void {
    p.typed.setText(p.word.slice(0, typedLength));
    p.remain.setText(p.word.slice(typedLength));
    (p as unknown as { layout?: () => void }).layout?.();
  }

  // ── Deflection / damage ─────────────────────────────────────────────────────

  private deflectToBoss(p: Projectile): void {
    // Fly the typed projectile back into the boss, then apply damage.
    const targetX = this.boss?.x ?? this.scale.width;
    const targetY = this.boss?.y ?? p.container.y;
    p.typed.setColor('#8fe3ff');
    p.remain.setText('');
    this.tweens.add({
      targets: p.container,
      x: targetX,
      y: targetY,
      duration: 220,
      ease: 'Quad.easeIn',
      onComplete: () => {
        p.container.destroy(true);
        this.damageBoss();
      },
    });
  }

  private damageBoss(): void {
    if (this.gameEnded) return;
    this.hp = Math.max(0, this.hp - 1);
    eventBus.emit('boss:hpChanged', { hpPct: (this.hp / BOSS_MAX_HP) * 100 });
    if (this.boss) sparkBurst(this, this.boss.x, this.boss.y, 18);
    this.flashScreen(0xff5a3c, 0.28, 200);
    if (this.bossImage) {
      this.tweens.add({
        targets: this.bossImage,
        angle: { from: -8, to: 8 },
        duration: 55,
        yoyo: true,
        repeat: 2,
      });
    }
    if (this.hp <= 0) this.defeatBoss();
  }

  private defeatBoss(): void {
    if (this.gameEnded) return;
    this.gameEnded = true;
    this.input.keyboard?.off('keydown', this.onKey, this);
    // Big sink + fade of the boss with repeated sparks.
    if (this.boss) {
      for (let i = 0; i < 5; i++) {
        this.time.delayedCall(i * 120, () => {
          if (this.boss) sparkBurst(this, this.boss.x + Phaser.Math.Between(-60, 60), this.boss.y + Phaser.Math.Between(-30, 30), 12);
        });
      }
      this.flashScreen(0xffffff, 0.6, 400);
      this.tweens.add({
        targets: this.boss,
        y: (this.scale.height || FALLBACK_HEIGHT) + 200,
        angle: 180,
        alpha: 0,
        duration: 900,
        delay: 300,
        ease: 'Cubic.easeIn',
      });
    }
    this.time.delayedCall(1300, () => this.endMatch(true));
  }

  private loseLife(): void {
    this.lives--;
    this.scoringSystem.onEnemyReachedDiver();
    this.flashScreen(0xff2a2a, 0.3, 200);
    eventBus.emit('match:livesChanged', { lives: this.lives });
    if (this.lives <= 0) this.endMatch(false);
  }

  // ── Helpers ─────────────────────────────────────────────────────────────────

  private destroyProjectile(index: number): void {
    this.projectiles[index].container.destroy(true);
    this.projectiles.splice(index, 1);
  }

  private flashScreen(color: number, alpha: number, duration: number): void {
    const flash = this.add
      .rectangle(0, 0, this.scale.width, this.scale.height, color, alpha)
      .setOrigin(0, 0)
      .setDepth(1000);
    this.tweens.add({ targets: flash, alpha: 0, duration, onComplete: () => flash.destroy() });
  }

  private emitScore(): void {
    eventBus.emit('match:scoreChanged', this.scoringSystem.snapshot(this.time.now));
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
