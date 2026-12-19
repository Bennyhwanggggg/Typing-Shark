/**
 * BonusScene — Phaser 3 Clam & Pearl Bonus Stage.
 *
 * Gameplay & Visual Highlights:
 * - Spawns exact 24 HiDPI clam shells (`4 rows x 6 cols`) nestled across 4 sandy reef terraces,
 *   with 5..7 hidden glowing pearls shuffled fairly across all 24 shells.
 * - Assigns a distinct single lowercase character (`a`–`z`) to each clam so pressing that
 *   character key unambiguously opens that exact clam in one keystroke.
 * - Empty clams award `0` points (with zero `+pts` score popups); only pearl clams award
 *   `+150` points with a golden `+150 PEARL!` popup, radiant pearl orb, and F-Lydian chime.
 * - Respects R1 (`-1` clock sentinel / clamped frame deltas), R3 (registered `clam_*` keys),
 *   R5 (`WeakSet<object>` duplicate keydown guard), and R6 (`WordPill` empty-text visibility).
 */

import Phaser from 'phaser';
import { eventBus, type AudioSfxName } from '../eventBus';
import { ensureDiverAndFxAtlas } from '../rendering/AtlasBuilder';
import { DiverRig } from '../rendering/CombatFx';
import {
  WordPill,
  clampDeltaSec,
  type WordPillRole,
} from '../rendering/CreatureRig';
import {
  CLAM_OPEN_ANIM_DURATION_SEC,
  CLAM_TEXTURE_DPR,
  CLAM_TEXTURE_KEYS,
  ensureClamTextures,
  evaluateClamOpenPose,
} from '../rendering/ClamSprites';
import {
  OCEAN_ZONES,
  hexToCss,
  lerpRgbColor,
  sampleKelpBezierPoint,
  type OceanZoneIndex,
} from '../rendering/UnderwaterBackdrop';
import {
  typingCuesEqual,
  type TypingCueSnapshot,
} from '../systems/TypingSystem';
import {
  BONUS_GRID_ROWS,
  CLAM_PILL_FONT_PX,
  CLAM_PILL_OFFSET_Y_PX,
  ClamBonusSession,
  type ClamBonusOptions,
  type ClamShellState,
} from '../systems/ClamBonus';

export interface BonusSceneInitData {
  zoneNumber?: number;
  seed?: number;
  durationSec?: number;
  maxActiveWords?: number;
  words?: readonly string[];
}

interface ClamActor {
  readonly state: ClamShellState;
  readonly container: Phaser.GameObjects.Container;
  readonly sandPad?: Phaser.GameObjects.Image;
  readonly upperOpen?: Phaser.GameObjects.Image;
  readonly lowerOpen?: Phaser.GameObjects.Image;
  readonly pearlHalo?: Phaser.GameObjects.Arc;
  readonly pearlOrb?: Phaser.GameObjects.Image;
  readonly closedShell?: Phaser.GameObjects.Image;
  readonly fallbackRect?: Phaser.GameObjects.Rectangle;
  readonly queuedDot?: Phaser.GameObjects.Arc;
  readonly pill: WordPill;
  openingActive: boolean;
  openElapsedSec: number;
  revealPopRemainingSec: number;
}

interface FloatingParticle {
  sprite: Phaser.GameObjects.Image | Phaser.GameObjects.Arc;
  vx: number;
  vy: number;
  elapsedSec: number;
  lifeSec: number;
  startScale: number;
  endScale: number;
}

interface FloatingPopup {
  text: Phaser.GameObjects.Text;
  vy: number;
  elapsedSec: number;
  lifeSec: number;
}

const BONUS_CELEBRATION_HOLD_SEC = 0.75;
const BONUS_TIMEOUT_HOLD_SEC = 0.4;
const STATE_EMIT_INTERVAL_SEC = 0.1;

function emitBonusSfx(sfx: AudioSfxName, typedLength?: number): void {
  eventBus.emit(
    'audio:sfx',
    typedLength !== undefined ? { sfx, typedLength } : { sfx },
  );
}

export class BonusScene extends Phaser.Scene {
  private initConfig: BonusSceneInitData = {};
  private session!: ClamBonusSession;
  private actors: Map<number, ClamActor> = new Map();
  private particles: FloatingParticle[] = [];
  private popups: FloatingPopup[] = [];

  private reefBgImage?: Phaser.GameObjects.Image;
  private reefFallbackRect?: Phaser.GameObjects.Rectangle;
  private reefRaysGraphics?: Phaser.GameObjects.Graphics;
  private reefTerraceGraphics?: Phaser.GameObjects.Graphics;
  private timerBarBg?: Phaser.GameObjects.Rectangle;
  private timerBarFill?: Phaser.GameObjects.Rectangle;
  private bannerTitleText?: Phaser.GameObjects.Text;
  private bannerStatusText?: Phaser.GameObjects.Text;
  private diverRig?: DiverRig;

  private seenKeyEvents: WeakSet<object> = new WeakSet();
  private onKeyBound?: (ev: KeyboardEvent) => void;
  private onResizeBound?: (gameSize: Phaser.Structs.Size) => void;

  private elapsedSceneSec = -1; // R1 guard: -1 sentinel until first update() tick
  private emitAccumSec = 0;
  private finishHoldElapsedSec = 0;
  private finishDispatched = false;
  private texturesReady = false;
  private lastTypingCue: TypingCueSnapshot | null = null;

  constructor() {
    super({ key: 'BonusScene' });
  }

  init(data?: BonusSceneInitData): void {
    const winOverride =
      import.meta.env.DEV && typeof window !== 'undefined'
        ? (
            window as unknown as {
              __TYPING_SHARK_TEST_BONUS__?: Partial<BonusSceneInitData>;
            }
          ).__TYPING_SHARK_TEST_BONUS__
        : undefined;

    this.initConfig = {
      ...data,
      ...winOverride,
    };

    this.actors.clear();
    this.particles = [];
    this.popups = [];
    this.seenKeyEvents = new WeakSet();
    this.elapsedSceneSec = -1;
    this.emitAccumSec = 0;
    this.finishHoldElapsedSec = 0;
    this.finishDispatched = false;
    this.texturesReady = false;
    this.lastTypingCue = null;
  }

  create(): void {
    const width = this.scale?.width || 1280;
    const height = this.scale?.height || 720;

    ensureDiverAndFxAtlas(this);
    this.texturesReady = ensureClamTextures(this);

    const opts: ClamBonusOptions = {
      zoneNumber: this.initConfig.zoneNumber ?? 1,
      seed: this.initConfig.seed,
      viewportW: width,
      viewportH: height,
      durationSec: this.initConfig.durationSec,
      maxActiveWords: this.initConfig.maxActiveWords,
      words: this.initConfig.words,
    };
    this.session = new ClamBonusSession(opts);

    this.createReefEnvironment(width, height);
    this.createTopBannerAndDiver(width);
    this.createClamActors();

    this.onKeyBound = (ev: KeyboardEvent) => this.onKey(ev);
    this.input?.keyboard?.on?.('keydown', this.onKeyBound);

    this.onResizeBound = (gameSize: Phaser.Structs.Size) => {
      this.handleResize(gameSize.width, gameSize.height);
    };
    this.scale?.on?.('resize', this.onResizeBound);

    const onPauseRequested = () => this.togglePause();
    eventBus.on('match:pauseRequested', onPauseRequested);
    const shutdownEv = Phaser.Scenes?.Events?.SHUTDOWN ?? 'shutdown';
    this.events?.once?.(shutdownEv, () => {
      eventBus.off('match:pauseRequested', onPauseRequested);
      this.cleanupScene();
    });

    // Emit initial telemetry snapshot so BonusHUD renders 0/24 & 0/totalPearls immediately
    eventBus.emit('bonus:stateChanged', this.session.getSummary());
    this.emitTypingCue();
  }

  update(_time: number, delta: number): void {
    if (!this.session || this.finishDispatched) return;

    // R1 guard: initialize scene clock baseline on first update tick
    if (this.elapsedSceneSec < 0) {
      this.elapsedSceneSec = 0;
    }

    const dtSec = clampDeltaSec(delta);
    if (dtSec <= 0 || this.session.isPaused()) return;

    this.elapsedSceneSec += dtSec;
    this.diverRig?.tick(dtSec);
    this.redrawAnimatedReefRays();
    this.stepClamAnimationsAndParticles(dtSec);

    if (!this.session.isCompleted()) {
      const reason = this.session.tick(dtSec);
      this.updateTimerBarVisual();

      this.emitAccumSec += dtSec;
      if (this.emitAccumSec >= STATE_EMIT_INTERVAL_SEC || reason !== 'in_progress') {
        this.emitAccumSec = 0;
        eventBus.emit('bonus:stateChanged', this.session.getSummary());
      }

      if (reason === 'timeout') {
        this.syncWordPillHighlights();
        this.showStageEndBanner("⏱️ TIME'S UP! GREAT HARVEST!", '#fde68a');
      }
      return;
    }

    // Hold briefly so the final clam's hinge animation / pearl burst is clearly visible
    const holdTarget =
      this.session.getEndReason() === 'all_opened'
        ? BONUS_CELEBRATION_HOLD_SEC
        : BONUS_TIMEOUT_HOLD_SEC;
    this.finishHoldElapsedSec += dtSec;
    if (this.finishHoldElapsedSec >= holdTarget && !this.finishDispatched) {
      this.finishDispatched = true;
      const finalSummary = this.session.getSummary();
      eventBus.emit('bonus:stateChanged', finalSummary);
      eventBus.emit('bonus:ended', finalSummary);
    }
  }

  // ── Input & Single-Key Clam Opening ────────────────────────────────────────

  private togglePause(): void {
    if (!this.session || this.finishDispatched) return;
    const nextPaused = !this.session.isPaused();
    this.session.setPaused(nextPaused);
    eventBus.emit('match:paused', { paused: nextPaused });
  }

  public onKey(ev: KeyboardEvent): void {
    if (!ev || typeof ev !== 'object') return;
    // R5 guard: deduplicate Phaser 3.85+ intra-frame KeyboardManager queue replays
    if (this.seenKeyEvents.has(ev)) return;
    this.seenKeyEvents.add(ev);

    if (!this.session || this.finishDispatched) return;
    if (ev.ctrlKey || ev.altKey || ev.metaKey) return;

    if (ev.key === 'Enter') {
      ev.preventDefault?.();
      if (ev.repeat) return;
      eventBus.emit('typing:keyFeedback', {
        key: 'Enter',
        code: ev.code,
        outcome: 'action',
        timestamp: Date.now(),
      });
      this.togglePause();
      return;
    }

    if (this.session.isPaused() || this.session.isCompleted()) return;

    if (ev.key === 'Backspace') {
      ev.preventDefault?.();
      eventBus.emit('typing:keyFeedback', {
        key: 'Backspace',
        code: ev.code,
        outcome: 'action',
        timestamp: Date.now(),
      });
      const bs = this.session.backspace();
      if (bs.kind === 'backspaced') {
        emitBonusSfx('backspace');
        this.syncWordPillHighlights();
      }
      return;
    }

    if (ev.key === 'Tab') {
      ev.preventDefault?.();
      eventBus.emit('typing:keyFeedback', {
        key: 'Tab',
        code: ev.code,
        outcome: 'action',
        timestamp: Date.now(),
      });
      if (this.session.typing.typedLength > 0) {
        this.session.clearPrefix();
        emitBonusSfx('backspace');
        this.syncWordPillHighlights();
      }
      return;
    }

    if (ev.key.length === 1 && /^[a-zA-Z]$/.test(ev.key)) {
      const res = this.session.pressLetter(ev.key);
      if (res.kind === 'noop') return;

      if (res.kind === 'match') {
        eventBus.emit('typing:keyFeedback', {
          key: ev.key.toLowerCase(),
          code: ev.code,
          outcome: 'correct',
          timestamp: Date.now(),
        });
        emitBonusSfx('key_match', res.typedPrefix.length);
        this.syncWordPillHighlights();
        return;
      }

      if (res.kind === 'miss') {
        eventBus.emit('typing:keyFeedback', {
          key: ev.key.toLowerCase(),
          code: ev.code,
          outcome: 'wrong',
          timestamp: Date.now(),
        });
        emitBonusSfx('key_miss');
        this.flashTypoOnCandidates(res.matchingIds);
        return;
      }

      if (res.kind === 'opened') {
        eventBus.emit('typing:keyFeedback', {
          key: ev.key.toLowerCase(),
          code: ev.code,
          outcome: 'correct',
          timestamp: Date.now(),
        });
        this.diverRig?.triggerSpearRecoil();
        this.triggerClamOpenVisuals(
          res.clam,
          res.hasPearl,
          res.pointsEarned,
          res.newlyActivatedClamId,
        );
        this.syncWordPillHighlights();

        const summary = this.session.getSummary();
        eventBus.emit('bonus:stateChanged', summary);

        if (res.allOpened) {
          this.showStageEndBanner(
            `✨ ALL ${this.session.clams.length} CLAMS OPENED! PERFECT REEF SWEEP! ✨`,
            '#5ffbf1',
          );
        }
      }
    }
  }

  private emitTypingCue(): void {
    if (!this.session) return;
    let next: TypingCueSnapshot;
    if (this.session.isCompleted()) {
      next = { targetWord: null, typedPrefix: '', nextKey: null, mode: 'idle' };
    } else {
      const active = this.session
        .getActiveClams()
        .slice()
        .sort((a, b) => (a.row !== b.row ? a.row - b.row : a.col - b.col));
      const suggested = active[0];
      next = suggested
        ? {
            targetWord: suggested.word,
            typedPrefix: '',
            nextKey: suggested.word.charAt(0).toLowerCase() || null,
            mode: 'suggested',
          }
        : { targetWord: null, typedPrefix: '', nextKey: null, mode: 'idle' };
    }

    if (!typingCuesEqual(this.lastTypingCue, next)) {
      this.lastTypingCue = next;
      eventBus.emit('typing:cueChanged', next);
    }
  }

  private syncWordPillHighlights(): void {
    const typedLen = this.session.typing.typedLength;
    const matchingIds = this.session.typing.matchedIds;
    const primaryId = matchingIds[0] ?? null;
    const candidateSet = new Set(matchingIds);

    for (const actor of this.actors.values()) {
      const status = actor.state.status;
      if (status !== 'active') {
        actor.pill.container.setVisible?.(false);
        actor.queuedDot?.setVisible?.(status === 'queued');
        continue;
      }

      actor.queuedDot?.setVisible?.(false);
      actor.pill.container.setVisible?.(true);

      if (typedLen > 0 && candidateSet.has(actor.state.id)) {
        const role: WordPillRole =
          actor.state.id === primaryId ? 'primary' : 'candidate';
        actor.pill.setProgress(typedLen, role);
      } else {
        actor.pill.clearHighlight();
      }
    }

    this.emitTypingCue();
  }

  private flashTypoOnCandidates(matchingIds: readonly number[]): void {
    if (matchingIds.length > 0) {
      for (const id of matchingIds) {
        this.actors.get(id)?.pill.flashTypo();
      }
      return;
    }
    const firstActive = this.session.getActiveClams()[0];
    if (firstActive) {
      this.actors.get(firstActive.id)?.pill.flashTypo();
    }
  }

  private triggerClamOpenVisuals(
    clam: ClamShellState,
    hasPearl: boolean,
    pointsEarned: number,
    newlyActivatedClamId: number | null,
  ): void {
    emitBonusSfx('clam_open');
    if (hasPearl) {
      emitBonusSfx('pearl_found');
    }

    const actor = this.actors.get(clam.id);
    if (actor) {
      actor.openingActive = true;
      actor.openElapsedSec = 0;
      actor.pill.container.setVisible?.(false);
      actor.queuedDot?.setVisible?.(false);
      actor.closedShell?.clearTint?.();
      actor.lowerOpen?.setVisible?.(true);
      if (hasPearl) {
        actor.pearlHalo?.setVisible?.(true);
        actor.pearlOrb?.setVisible?.(true);
      }

      this.spawnBubbleBurst(clam.x, clam.y - 6, hasPearl ? 7 : 4);
      if (hasPearl && pointsEarned > 0) {
        this.spawnPearlSparkleBurst(clam.x, clam.y - 6, 10);
        this.spawnScorePopup(
          clam.x,
          clam.y - 22,
          `+${pointsEarned} PEARL!`,
          true,
        );
      }
    }

    if (newlyActivatedClamId !== null) {
      const revealed = this.actors.get(newlyActivatedClamId);
      if (revealed) {
        revealed.closedShell?.clearTint?.();
        revealed.queuedDot?.setVisible?.(false);
        revealed.pill.container.setVisible?.(true);
        revealed.pill.clearHighlight();
        revealed.revealPopRemainingSec = 0.18;
      }
    }
  }

  // ── Reef Seabed & Clam Actors Construction ─────────────────────────────────

  private createReefEnvironment(width: number, height: number): void {
    const zoneIdx = Math.min(6, Math.max(1, this.session.zoneNumber)) as OceanZoneIndex;
    const zonePalette = OCEAN_ZONES[zoneIdx];

    const painted = this.paintReefGradientTexture(zonePalette.gradientStops);
    if (painted && typeof this.add?.image === 'function') {
      this.reefBgImage = this.add
        .image(0, 0, 'bonus_reef_gradient')
        .setOrigin(0, 0);
      this.reefBgImage.setDisplaySize?.(width, height);
      this.reefBgImage.setDepth?.(-40);
    } else if (typeof this.add?.rectangle === 'function') {
      this.reefFallbackRect = this.add
        .rectangle(0, 0, width, height, zonePalette.gradientStops[1])
        .setOrigin(0, 0);
      this.reefFallbackRect.setDepth?.(-40);
    }

    if (typeof this.add?.graphics === 'function') {
      this.reefRaysGraphics = this.add.graphics();
      this.reefRaysGraphics.setDepth?.(-30);
      if (Phaser.BlendModes?.ADD !== undefined) {
        this.reefRaysGraphics.setBlendMode?.(Phaser.BlendModes.ADD);
      }

      this.reefTerraceGraphics = this.add.graphics();
      this.reefTerraceGraphics.setDepth?.(-20);
    }

    this.drawStaticReefTerraces(width, height);
    this.redrawAnimatedReefRays();
  }

  private paintReefGradientTexture(
    stops: [number, number, number, number],
  ): boolean {
    if (typeof document === 'undefined' || !this.textures) return false;
    const isJsdom =
      typeof window !== 'undefined' &&
      Boolean(window.navigator?.userAgent?.includes('jsdom'));
    if (isJsdom) return false;

    const key = 'bonus_reef_gradient';
    const texW = 4;
    const texH = 512;
    let canvas: HTMLCanvasElement;
    let existingTex: Phaser.Textures.CanvasTexture | undefined;

    if (this.textures.exists?.(key)) {
      existingTex = this.textures.get?.(key) as Phaser.Textures.CanvasTexture;
      if (!existingTex || typeof existingTex.getCanvas !== 'function') return false;
      canvas = existingTex.getCanvas();
    } else {
      canvas = document.createElement('canvas');
      canvas.width = texW;
      canvas.height = texH;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return false;

    const topWater = lerpRgbColor(stops[0], 0x22d3ee, 0.38);
    const midWater = lerpRgbColor(stops[1], 0x0284c7, 0.34);
    const reefSlope = lerpRgbColor(stops[2], 0x0e7490, 0.35);
    const deepSand = lerpRgbColor(stops[3], 0x1e293b, 0.35);

    const grad = ctx.createLinearGradient(0, 0, 0, texH);
    grad.addColorStop(0, hexToCss(topWater));
    grad.addColorStop(0.24, hexToCss(midWater));
    grad.addColorStop(0.62, hexToCss(reefSlope));
    grad.addColorStop(1, hexToCss(deepSand));
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, texW, texH);

    if (!existingTex && typeof this.textures.addCanvas === 'function') {
      this.textures.addCanvas(key, canvas);
    } else {
      existingTex?.refresh?.();
    }
    return Boolean(this.textures.exists?.(key));
  }

  private drawStaticReefTerraces(width: number, height: number): void {
    const g = this.reefTerraceGraphics;
    if (!g) return;
    g.clear();

    const rowYs = Array.from({ length: BONUS_GRID_ROWS }, (_, r) => {
      const rowClam = this.session.clams.find((c) => c.row === r);
      return rowClam
        ? rowClam.y
        : Math.round(height * (0.28 + r * (0.6 / Math.max(1, BONUS_GRID_ROWS - 1))));
    });

    const sandColors = [0xd97706, 0xb45309, 0x92400e, 0x78350f, 0x451a03];
    const crestColors = [0xfde68a, 0xfcd34d, 0xfbbf24, 0xf59e0b, 0xd97706];

    for (let r = 0; r < rowYs.length; r++) {
      const shelfY = rowYs[r] - 8;
      const colorIdx = Math.min(r, sandColors.length - 1);
      const sandFill = lerpRgbColor(sandColors[colorIdx], 0x0f4c5c, 0.42 + r * 0.07);
      const crestStroke = lerpRgbColor(crestColors[colorIdx], 0x67e8f9, 0.25 + r * 0.08);

      g.fillStyle(sandFill, 0.62);
      g.beginPath();
      g.moveTo(0, height);
      const segs = 28;
      for (let s = 0; s <= segs; s++) {
        const x = (s / segs) * width;
        const dune =
          Math.sin(x * 0.011 + r * 1.4) * 7 +
          Math.cos(x * 0.024 + r * 0.8) * 3.5;
        g.lineTo(x, shelfY + dune);
      }
      g.lineTo(width, height);
      g.closePath();
      g.fillPath();

      // Sunlit sand-ripple crest line along each reef terrace
      g.lineStyle(1.8, crestStroke, 0.34);
      g.beginPath();
      for (let s = 0; s <= segs; s++) {
        const x = (s / segs) * width;
        const dune =
          Math.sin(x * 0.011 + r * 1.4) * 7 +
          Math.cos(x * 0.024 + r * 0.8) * 3.5;
        if (s === 0) g.moveTo(x, shelfY + dune);
        else g.lineTo(x, shelfY + dune);
      }
      g.strokePath();
    }

    const coralSpots = [
      { x: 34, y: height * 0.42, c: 0xf472b6 },
      { x: width - 36, y: height * 0.38, c: 0xfb923c },
      { x: 42, y: height * 0.76, c: 0x2dd4bf },
      { x: width - 42, y: height * 0.74, c: 0xc084fc },
    ];
    for (const spot of coralSpots) {
      g.lineStyle(3.2, spot.c, 0.68);
      for (let branch = -2; branch <= 2; branch++) {
        g.beginPath();
        g.moveTo(spot.x, spot.y + 18);
        g.lineTo(spot.x + branch * 7, spot.y - 12 + Math.abs(branch) * 4);
        g.strokePath();
      }
    }
  }

  private redrawAnimatedReefRays(): void {
    const g = this.reefRaysGraphics;
    if (!g) return;
    g.clear();

    const width = this.scale?.width || 1280;
    const height = this.scale?.height || 720;
    const t = Math.max(0, this.elapsedSceneSec);

    const rayCount = 6;
    for (let i = 0; i < rayCount; i++) {
      const ox = width * (0.12 + (i / (rayCount - 1)) * 0.76);
      const sway = Math.sin(t * 0.55 + i * 1.2) * 26;
      const alpha = 0.085 + 0.035 * Math.sin(t * 0.9 + i * 1.9);
      g.fillStyle(0xe0f2fe, alpha);
      g.beginPath();
      g.moveTo(ox - 22, 0);
      g.lineTo(ox + 22, 0);
      g.lineTo(ox + sway + 68, height * 0.88);
      g.lineTo(ox + sway - 68, height * 0.88);
      g.closePath();
      g.fillPath();
    }

    const stalks = [
      { x: 20, y: height - 8, h: 135, phase: 0.3 },
      { x: width - 22, y: height - 8, h: 145, phase: 1.9 },
    ];
    g.lineStyle(3.5, 0x14b8a6, 0.42);
    for (const st of stalks) {
      g.beginPath();
      g.moveTo(st.x, st.y);
      for (let s = 1; s <= 7; s++) {
        const pt = sampleKelpBezierPoint(st.x, st.y, st.h, t, st.phase, s / 7);
        g.lineTo(pt.x, pt.y);
      }
      g.strokePath();
    }
  }

  private createTopBannerAndDiver(width: number): void {
    this.diverRig = new DiverRig(this, 68, 96);

    if (typeof this.add?.text === 'function') {
      this.bannerTitleText = this.add
        .text(
          width / 2,
          68,
          `🦪 PEARL REEF BONUS · ${this.session.zoneName.toUpperCase()}`,
          {
            fontSize: '16px',
            fontFamily:
              'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
            fontStyle: 'bold',
            color: '#fef08a',
            stroke: '#041226',
            strokeThickness: 3,
          },
        )
        .setOrigin(0.5, 0.5);
      this.bannerTitleText.setDepth?.(25);

      this.bannerStatusText = this.add
        .text(
          width / 2,
          104,
          'Press any clam letter to open it — hidden pearls award +150 pts (empty shells = 0 pts)!',
          {
            fontSize: '13px',
            fontFamily:
              'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
            fontStyle: 'bold',
            color: '#bae6fd',
            stroke: '#041226',
            strokeThickness: 2.5,
          },
        )
        .setOrigin(0.5, 0.5);
      this.bannerStatusText.setDepth?.(25);
    }

    if (typeof this.add?.rectangle === 'function') {
      const barW = Math.min(380, Math.round(width * 0.32));
      this.timerBarBg = this.add
        .rectangle(width / 2, 87, barW, 8, 0x041226, 0.85)
        .setOrigin(0.5, 0.5);
      this.timerBarBg.setStrokeStyle?.(1.5, 0x38bdf8, 0.65);
      this.timerBarBg.setDepth?.(25);

      this.timerBarFill = this.add
        .rectangle(width / 2 - barW / 2 + 1, 87, barW - 2, 5, 0x5ffbf1, 0.95)
        .setOrigin(0, 0.5);
      this.timerBarFill.setDepth?.(26);
    }
  }

  private updateTimerBarVisual(): void {
    if (!this.timerBarBg || !this.timerBarFill) return;
    const frac = Math.max(
      0,
      Math.min(1, this.session.getRemainingSec() / this.session.durationSec),
    );
    const fullW = Math.max(4, (this.timerBarBg.width || 320) - 2);
    this.timerBarFill.width = fullW * frac;
    const rem = this.session.getRemainingSec();
    const color = rem <= 5 ? 0xfb7185 : rem <= 10 ? 0xfbbf24 : 0x5ffbf1;
    this.timerBarFill.setFillStyle?.(color, 0.96);
  }

  private showStageEndBanner(message: string, colorHex: string): void {
    if (!this.bannerStatusText) return;
    this.bannerStatusText.setText?.(message);
    this.bannerStatusText.setColor?.(colorHex);
  }

  private createClamActors(): void {
    const invScale = 1 / CLAM_TEXTURE_DPR;

    for (const clam of this.session.clams) {
      const children: Phaser.GameObjects.GameObject[] = [];
      let sandPad: Phaser.GameObjects.Image | undefined;
      let upperOpen: Phaser.GameObjects.Image | undefined;
      let lowerOpen: Phaser.GameObjects.Image | undefined;
      let pearlHalo: Phaser.GameObjects.Arc | undefined;
      let pearlOrb: Phaser.GameObjects.Image | undefined;
      let closedShell: Phaser.GameObjects.Image | undefined;
      let fallbackRect: Phaser.GameObjects.Rectangle | undefined;
      let queuedDot: Phaser.GameObjects.Arc | undefined;

      if (this.texturesReady && typeof this.add?.image === 'function') {
        sandPad = this.add.image(0, 10, CLAM_TEXTURE_KEYS.SAND_PAD);
        sandPad.setScale?.(invScale);
        children.push(sandPad);

        upperOpen = this.add.image(0, -6, CLAM_TEXTURE_KEYS.UPPER_OPEN);
        upperOpen.setOrigin?.(0.5, 0.94);
        upperOpen.setScale?.(invScale, invScale * 0.12);
        upperOpen.setVisible?.(false);
        children.push(upperOpen);

        lowerOpen = this.add.image(0, 2, CLAM_TEXTURE_KEYS.LOWER_OPEN);
        lowerOpen.setScale?.(invScale);
        lowerOpen.setVisible?.(false);
        children.push(lowerOpen);

        if (typeof this.add?.circle === 'function') {
          pearlHalo = this.add.circle(0, -1, 18, 0xfef08a, 0.28);
          if (Phaser.BlendModes?.ADD !== undefined) {
            pearlHalo.setBlendMode?.(Phaser.BlendModes.ADD);
          }
          pearlHalo.setVisible?.(false);
          children.push(pearlHalo);
        }

        pearlOrb = this.add.image(0, -1, CLAM_TEXTURE_KEYS.PEARL_ORB);
        pearlOrb.setScale?.(0);
        pearlOrb.setVisible?.(false);
        children.push(pearlOrb);

        closedShell = this.add.image(0, -10, CLAM_TEXTURE_KEYS.CLOSED);
        closedShell.setOrigin?.(0.5, 0.24);
        closedShell.setScale?.(invScale);
        if (clam.status === 'queued') {
          closedShell.setTint?.(0x94a3b8);
        }
        children.push(closedShell);
      } else if (typeof this.add?.rectangle === 'function') {
        fallbackRect = this.add.rectangle(0, 0, 68, 42, 0xbe185d, 0.92);
        children.push(fallbackRect);
      }

      if (typeof this.add?.circle === 'function') {
        queuedDot = this.add.circle(0, -18, 4, 0x7dd3fc, 0.72);
        queuedDot.setStrokeStyle?.(1.2, 0x082f49, 0.9);
        queuedDot.setVisible?.(clam.status === 'queued');
        children.push(queuedDot);
      }

      const pill = new WordPill(this, clam.word, {
        fontSizePx: CLAM_PILL_FONT_PX,
        yOffset: CLAM_PILL_OFFSET_Y_PX,
      });
      pill.container.setVisible?.(clam.status === 'active');
      children.push(pill.container);

      const container = this.add.container(clam.x, clam.y, children);
      container.setDepth?.(12 + clam.row);

      this.actors.set(clam.id, {
        state: clam,
        container,
        sandPad,
        upperOpen,
        lowerOpen,
        pearlHalo,
        pearlOrb,
        closedShell,
        fallbackRect,
        queuedDot,
        pill,
        openingActive: false,
        openElapsedSec: 0,
        revealPopRemainingSec: 0,
      });
    }
  }

  private stepClamAnimationsAndParticles(dtSec: number): void {
    const invScale = 1 / CLAM_TEXTURE_DPR;
    const t = Math.max(0, this.elapsedSceneSec);

    for (const actor of this.actors.values()) {
      actor.pill.tick?.(dtSec);

      if (actor.revealPopRemainingSec > 0) {
        actor.revealPopRemainingSec = Math.max(0, actor.revealPopRemainingSec - dtSec);
        const u = 1 - actor.revealPopRemainingSec / 0.18;
        const pop = 0.86 + 0.14 * Math.min(1, u * 1.25);
        actor.pill.container.setScale?.(pop);
      }

      if (actor.openingActive) {
        actor.openElapsedSec += dtSec;
        const pose = evaluateClamOpenPose(
          actor.openElapsedSec,
          CLAM_OPEN_ANIM_DURATION_SEC,
        );

        actor.closedShell?.setVisible?.(pose.closedVisible);
        if (pose.closedVisible) {
          actor.closedShell?.setScale?.(invScale, invScale * pose.closedScaleY);
          if (actor.closedShell) {
            actor.closedShell.y = -10 + pose.closedOffsetY;
          }
        }

        if (pose.openVisible) {
          actor.lowerOpen?.setVisible?.(true);
          actor.upperOpen?.setVisible?.(true);
          actor.upperOpen?.setScale?.(invScale, invScale * pose.upperLidScaleY);
        }

        if (actor.state.hasPearl) {
          actor.pearlOrb?.setVisible?.(true);
          actor.pearlOrb?.setScale?.(invScale * pose.pearlScale);
          actor.pearlHalo?.setVisible?.(true);
        }

        if (pose.done) {
          actor.openingActive = false;
        }
      } else if (actor.state.status !== 'opened' && actor.closedShell) {
        const breathe =
          1 + 0.022 * Math.sin(t * 2.1 + actor.state.id * 0.73);
        actor.closedShell.setScale?.(invScale, invScale * breathe);
      } else if (actor.state.status === 'opened' && actor.state.hasPearl) {
        const pulse = 0.88 + 0.16 * Math.sin(t * 4.2 + actor.state.id);
        actor.pearlHalo?.setScale?.(pulse);
        actor.pearlHalo?.setAlpha?.(0.22 + 0.12 * Math.sin(t * 3.4 + actor.state.id));
      }
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.elapsedSec += dtSec;
      if (p.elapsedSec >= p.lifeSec) {
        p.sprite.destroy?.();
        this.particles.splice(i, 1);
        continue;
      }
      const k = p.elapsedSec / p.lifeSec;
      p.sprite.x += p.vx * dtSec;
      p.sprite.y += p.vy * dtSec;
      const sc = p.startScale + (p.endScale - p.startScale) * k;
      p.sprite.setScale?.(sc);
      p.sprite.setAlpha?.(Math.max(0, 1 - k * k));
    }

    for (let i = this.popups.length - 1; i >= 0; i--) {
      const pop = this.popups[i];
      pop.elapsedSec += dtSec;
      if (pop.elapsedSec >= pop.lifeSec) {
        pop.text.destroy?.();
        this.popups.splice(i, 1);
        continue;
      }
      const k = pop.elapsedSec / pop.lifeSec;
      pop.text.y += pop.vy * dtSec;
      pop.text.setAlpha?.(k < 0.65 ? 1 : Math.max(0, (1 - k) / 0.35));
    }
  }

  private spawnBubbleBurst(x: number, y: number, count: number): void {
    if (!this.texturesReady || typeof this.add?.image !== 'function') return;
    const inv = 1 / CLAM_TEXTURE_DPR;
    for (let i = 0; i < count; i++) {
      const spread = (i - (count - 1) / 2) * 8;
      const sprite = this.add.image(x + spread * 0.5, y, CLAM_TEXTURE_KEYS.BUBBLE);
      sprite.setDepth?.(32);
      sprite.setScale?.(inv * 0.85);
      this.particles.push({
        sprite,
        vx: spread * 1.4,
        vy: -52 - (i % 3) * 18,
        elapsedSec: 0,
        lifeSec: 0.62 + (i % 3) * 0.14,
        startScale: inv * 0.85,
        endScale: inv * 0.35,
      });
    }
  }

  private spawnPearlSparkleBurst(x: number, y: number, count: number): void {
    if (!this.texturesReady || typeof this.add?.image !== 'function') return;
    const inv = 1 / CLAM_TEXTURE_DPR;
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2;
      const speed = 46 + (i % 2) * 28;
      const sprite = this.add.image(x, y, CLAM_TEXTURE_KEYS.SPARKLE);
      sprite.setDepth?.(34);
      if (Phaser.BlendModes?.ADD !== undefined) {
        sprite.setBlendMode?.(Phaser.BlendModes.ADD);
      }
      sprite.setScale?.(inv * 0.95);
      this.particles.push({
        sprite,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 18,
        elapsedSec: 0,
        lifeSec: 0.52,
        startScale: inv * 1.05,
        endScale: inv * 0.12,
      });
    }
  }

  private spawnScorePopup(
    x: number,
    y: number,
    label: string,
    isPearl: boolean,
  ): void {
    if (typeof this.add?.text !== 'function') return;
    const text = this.add
      .text(x, y, label, {
        fontSize: isPearl ? '18px' : '15px',
        fontFamily:
          '"JetBrains Mono", "Fira Code", ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
        fontStyle: 'bold',
        color: isPearl ? '#fef08a' : '#7ef9ff',
        stroke: '#041226',
        strokeThickness: 3,
      })
      .setOrigin(0.5, 0.5);
    text.setDepth?.(40);
    this.popups.push({
      text,
      vy: isPearl ? -38 : -30,
      elapsedSec: 0,
      lifeSec: isPearl ? 0.95 : 0.68,
    });
  }

  private handleResize(width: number, height: number): void {
    if (!this.session) return;
    const safeW =
      Number.isFinite(width) && width > 0 ? Math.min(15360, Math.max(640, width)) : 1280;
    const safeH =
      Number.isFinite(height) && height > 0 ? Math.min(8640, Math.max(420, height)) : 720;

    this.session.updateViewport(safeW, safeH);
    this.reefBgImage?.setDisplaySize?.(safeW, safeH);
    this.reefFallbackRect?.setSize?.(safeW, safeH);
    this.bannerTitleText?.setPosition?.(safeW / 2, 68);
    this.bannerStatusText?.setPosition?.(safeW / 2, 104);

    if (this.timerBarBg && this.timerBarFill) {
      const barW = Math.min(380, Math.round(safeW * 0.32));
      this.timerBarBg.setPosition?.(safeW / 2, 87);
      this.timerBarBg.width = barW;
      this.timerBarFill.setPosition?.(safeW / 2 - barW / 2 + 1, 87);
      this.updateTimerBarVisual();
    }

    for (const actor of this.actors.values()) {
      actor.container.setPosition?.(actor.state.x, actor.state.y);
    }

    this.drawStaticReefTerraces(safeW, safeH);
    this.redrawAnimatedReefRays();
  }

  private cleanupScene(): void {
    if (this.onKeyBound) {
      this.input?.keyboard?.off?.('keydown', this.onKeyBound);
      this.onKeyBound = undefined;
    }
    if (this.onResizeBound) {
      this.scale?.off?.('resize', this.onResizeBound);
      this.onResizeBound = undefined;
    }
    for (const p of this.particles) p.sprite.destroy?.();
    this.particles = [];
    for (const pop of this.popups) pop.text.destroy?.();
    this.popups = [];
    this.diverRig?.destroy();
    this.diverRig = undefined;
  }

  // ── Test & E2E Inspection Helpers ──────────────────────────────────────────

  public getBonusSnapshotForTest() {
    const summary = this.session.getSummary();
    const clams = this.session.clams.map((c) => {
      const actor = this.actors.get(c.id);
      const pillVisible = Boolean(actor?.pill.container.visible);
      const pillW = actor?.pill.getPillWidth() ?? 0;
      const pillH = actor?.pill.getPillHeight() ?? 0;
      const pillCenterY = c.y + CLAM_PILL_OFFSET_Y_PX;
      return {
        id: c.id,
        row: c.row,
        col: c.col,
        x: c.x,
        y: c.y,
        word: c.word,
        hasPearl: c.hasPearl,
        status: c.status,
        pointsAwarded: c.pointsAwarded,
        closedTextureKey: actor?.closedShell?.texture?.key ?? null,
        pearlVisible: Boolean(actor?.pearlOrb?.visible),
        pillVisible,
        typedText: actor?.pill.typedText.text ?? '',
        typedVisible: Boolean(actor?.pill.typedText.visible),
        remainText: actor?.pill.remainText.text ?? '',
        pillBounds: {
          left: c.x - pillW / 2,
          right: c.x + pillW / 2,
          top: pillCenterY - pillH / 2,
          bottom: pillCenterY + pillH / 2,
        },
      };
    });

    return {
      ...summary,
      paused: this.session.isPaused(),
      typedPrefix: this.session.typing.typedPrefix,
      matchedIds: [...this.session.typing.matchedIds],
      activePopups: this.popups.map((p) => String(p.text.text ?? '')),
      clams,
    };
  }
}
