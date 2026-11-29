import { describe, it, expect } from 'vitest';
import {
  ALL_CREATURE_KEYS,
  CREATURE_ARCHETYPES,
  MIN_RIGHT_PILL_MARGIN_PX,
  parseLevelNumber,
  depthZoneForLevel,
  unlockedArchetypesForLevel,
  formatArmorPips,
  getArmorPipStates,
  clampPlateKnockbackX,
  computeRightPillMarginPx,
  computeBarracudaSpeed,
  computeJellyfishPulse,
  computeTigerEnrageMultiplier,
  computeAnglerCloakState,
} from './archetypes';
import {
  computeLaneCenters,
  pickSpawnY,
  buildPiranhaSchoolSlots,
  LANE_COUNT,
  LANE_MARGIN_Y,
  LANE_TOP_MARGIN_Y,
  MIN_LANE_CLEARANCE_PX,
  SPAWN_DECONFLICT_WINDOW_PX,
} from './lanePicker';
import { PiranhaSchoolTracker } from './schoolTracker';

describe('Sea Creature Archetypes — roster, depth-zone unlocks & mechanics', () => {
  it('defines all 8 canonical sea creature archetypes with distinct stats', () => {
    expect(ALL_CREATURE_KEYS).toEqual([
      'reef_shark',
      'piranha',
      'electric_jellyfish',
      'barracuda',
      'great_white',
      'hammerhead',
      'tiger_shark',
      'anglerfish',
    ]);
    expect(Object.keys(CREATURE_ARCHETYPES)).toHaveLength(8);

    expect(CREATURE_ARCHETYPES.reef_shark.width).toBe(136);
    expect(CREATURE_ARCHETYPES.reef_shark.height).toBe(54);
    expect(CREATURE_ARCHETYPES.piranha.width).toBe(52);
    expect(CREATURE_ARCHETYPES.piranha.height).toBe(32);
    expect(CREATURE_ARCHETYPES.electric_jellyfish.width).toBe(66);
    expect(CREATURE_ARCHETYPES.electric_jellyfish.height).toBe(78);
    expect(CREATURE_ARCHETYPES.barracuda.width).toBe(170);
    expect(CREATURE_ARCHETYPES.barracuda.height).toBe(42);
    expect(CREATURE_ARCHETYPES.great_white.width).toBe(170);
    expect(CREATURE_ARCHETYPES.great_white.height).toBe(70);
    expect(CREATURE_ARCHETYPES.hammerhead.width).toBe(162);
    expect(CREATURE_ARCHETYPES.hammerhead.height).toBe(68);
    expect(CREATURE_ARCHETYPES.tiger_shark.width).toBe(186);
    expect(CREATURE_ARCHETYPES.tiger_shark.height).toBe(76);
    expect(CREATURE_ARCHETYPES.anglerfish.width).toBe(144);
    expect(CREATURE_ARCHETYPES.anglerfish.height).toBe(82);

    expect(CREATURE_ARCHETYPES.reef_shark.plateCount).toBe(1);
    expect(CREATURE_ARCHETYPES.piranha.swimHz).toBe(3.8);
    expect(CREATURE_ARCHETYPES.piranha.schoolSizeRange).toEqual([3, 5]);
    expect(CREATURE_ARCHETYPES.electric_jellyfish.killZapperOverride).toBe(12);
    expect(CREATURE_ARCHETYPES.barracuda.stealthLunge?.sprintMult).toBe(1.65);
    expect(CREATURE_ARCHETYPES.barracuda.stealthLunge?.cruiseMult).toBe(1.1);
    expect(CREATURE_ARCHETYPES.great_white.surgeAmplitude).toBe(0.15);
    expect(CREATURE_ARCHETYPES.hammerhead.plateCount).toBe(2);
    expect(CREATURE_ARCHETYPES.hammerhead.plateKnockbackPx).toBe(35);
    expect(CREATURE_ARCHETYPES.tiger_shark.plateCount).toBe(3);
    expect(CREATURE_ARCHETYPES.tiger_shark.plateKnockbackPx).toBe(30);
    expect(CREATURE_ARCHETYPES.tiger_shark.finalKillScoreMultiplier).toBe(1.5);
    expect(CREATURE_ARCHETYPES.anglerfish.ghostCloak?.minAlpha).toBe(0.3);
  });

  it('unlocks archetypes progressively across Levels 1–30 and 6 Depth Zones', () => {
    expect(parseLevelNumber('level-1')).toBe(1);
    expect(parseLevelNumber('level-16')).toBe(16);
    expect(parseLevelNumber('level-30')).toBe(30);
    expect(parseLevelNumber('custom')).toBe(1);

    expect(depthZoneForLevel(1)).toBe(1);
    expect(depthZoneForLevel(5)).toBe(1);
    expect(depthZoneForLevel(6)).toBe(2);
    expect(depthZoneForLevel(11)).toBe(3);
    expect(depthZoneForLevel(16)).toBe(4);
    expect(depthZoneForLevel(21)).toBe(5);
    expect(depthZoneForLevel(26)).toBe(6);

    expect(unlockedArchetypesForLevel(1)).toEqual(['reef_shark']);
    expect(unlockedArchetypesForLevel(2)).toEqual(['reef_shark', 'piranha']);
    expect(unlockedArchetypesForLevel(4)).toEqual([
      'reef_shark',
      'piranha',
      'electric_jellyfish',
    ]);
    expect(unlockedArchetypesForLevel(6)).toEqual([
      'reef_shark',
      'piranha',
      'electric_jellyfish',
      'barracuda',
    ]);
    expect(unlockedArchetypesForLevel(8)).toEqual([
      'reef_shark',
      'piranha',
      'electric_jellyfish',
      'barracuda',
      'great_white',
    ]);
    expect(unlockedArchetypesForLevel(11)).toContain('hammerhead');
    expect(unlockedArchetypesForLevel(15)).not.toContain('tiger_shark');
    expect(unlockedArchetypesForLevel(16)).toContain('tiger_shark');
    expect(unlockedArchetypesForLevel(20)).not.toContain('anglerfish');
    expect(unlockedArchetypesForLevel(21)).toEqual([...ALL_CREATURE_KEYS]);
  });

  it('formats Hammerhead (2-word) and Tiger Shark (3-word) armor pips accurately', () => {
    expect(formatArmorPips(1, 0)).toBe('');
    expect(formatArmorPips(2, 0)).toBe('● ○');
    expect(formatArmorPips(2, 1)).toBe('✓ ●');
    expect(formatArmorPips(3, 0)).toBe('● ○ ○');
    expect(formatArmorPips(3, 1)).toBe('✓ ● ○');
    expect(formatArmorPips(3, 2)).toBe('✓ ✓ ●');
    expect(getArmorPipStates(3, 1)).toEqual(['broken', 'active', 'queued']);
  });

  it('clamps multi-word plate knockback dynamically (<= viewportW - Math.max(76, pillHalfWidth + 16)) including edge-sniped short Plate 1 -> XLONG Plate 2 across 800px-1920px', () => {
    expect(MIN_RIGHT_PILL_MARGIN_PX).toBe(76);
    expect(computeRightPillMarginPx(90)).toBe(76);
    expect(computeRightPillMarginPx(191)).toBe(96 + 16); // 112 px for 13-char 21px XLONG words!

    // Mid-screen break: full +35 px knockback
    expect(clampPlateKnockbackX(480, 35, 800, 100)).toBe(515);
    // Near right margin with standard pill (viewportW - 76 = 724): clamps cleanly at 724
    expect(clampPlateKnockbackX(705, 35, 800, 100)).toBe(724);
    // Wide 21px XLONG pill ('bioluminescen', pillWidth = 191 -> margin = 112):
    // Even when short Plate 1 ('reef') is sniped at viewportW - 80 or viewportW - 50,
    // Plate 2 X is pulled cleanly inside viewportW - 112 so pillRightEdge <= viewportW - 16!
    for (const vw of [800, 1024, 1280, 1440, 1920]) {
      for (const edgeOffset of [80, 50, -40]) {
        const prevX = vw - edgeOffset;
        const clamped = clampPlateKnockbackX(prevX, 35, vw, 191);
        expect(clamped).toBe(vw - 112);
        const pillRightEdge = clamped + 191 / 2;
        expect(pillRightEdge).toBeLessThanOrEqual(vw - 16);
      }
    }
  });

  it('computes Barracuda Stealth Ambush sprint (1.65x outer 35%) -> cruise (1.10x) curve', () => {
    // Outer 35% of 1000 px viewport is x >= 650
    const entry = computeBarracudaSpeed(820, 1000);
    expect(entry.speedMultiplier).toBe(1.65);
    expect(entry.sprinting).toBe(true);

    const boundary = computeBarracudaSpeed(650, 1000);
    expect(boundary.speedMultiplier).toBe(1.65);
    expect(boundary.sprinting).toBe(true);

    const midTransition = computeBarracudaSpeed(638, 1000);
    expect(midTransition.speedMultiplier).toBeGreaterThan(1.1);
    expect(midTransition.speedMultiplier).toBeLessThan(1.65);

    const cruise = computeBarracudaSpeed(500, 1000);
    expect(cruise.speedMultiplier).toBe(1.1);
    expect(cruise.sprinting).toBe(false);
  });

  it('computes Electric Jellyfish pulsatile drift (0.45x..1.30x) and Tiger +8% plate enrage', () => {
    const trough = computeJellyfishPulse(-Math.PI / 2);
    const peak = computeJellyfishPulse(Math.PI / 2);
    expect(trough.horizontalMultiplier).toBeCloseTo(0.45, 5);
    expect(peak.horizontalMultiplier).toBeCloseTo(1.3, 5);
    expect(peak.upwardSpeedFactor).toBeGreaterThan(trough.upwardSpeedFactor);

    expect(computeTigerEnrageMultiplier(0)).toBeCloseTo(1.0, 5);
    expect(computeTigerEnrageMultiplier(1)).toBeCloseTo(1.08, 5);
    expect(computeTigerEnrageMultiplier(2)).toBeCloseTo(1.16, 5);
  });

  it('computes Anglerfish Ghost-Lure Cloak (0.30 alpha trough, instant 1.0 uncloak on prefix or <=280px)', () => {
    // Half-cycle (1.3s of 2.6s): deepest cloak (0.30 body alpha) while lure glows 1.0
    const cloaked = computeAnglerCloakState({
      elapsedSec: 1.3,
      highlightedLength: 0,
      x: 620,
      diverX: 80,
    });
    expect(cloaked.bodyAlpha).toBeCloseTo(0.3, 5);
    expect(cloaked.lureAlpha).toBeCloseTo(1.0, 5);
    expect(cloaked.cloaked).toBe(true);

    // Prefix matched at same position & timestamp -> snaps immediately to 1.0
    const prefixUncloaked = computeAnglerCloakState({
      elapsedSec: 1.3,
      highlightedLength: 1,
      x: 620,
      diverX: 80,
    });
    expect(prefixUncloaked.bodyAlpha).toBe(1.0);
    expect(prefixUncloaked.cloaked).toBe(false);

    // Unmatched but within 280 px of diver (x = 350, diverX = 80 -> dist 270) -> snaps to 1.0
    const proximityUncloaked = computeAnglerCloakState({
      elapsedSec: 1.3,
      highlightedLength: 0,
      x: 350,
      diverX: 80,
    });
    expect(proximityUncloaked.bodyAlpha).toBe(1.0);
    expect(proximityUncloaked.cloaked).toBe(false);
  });
});

describe('PiranhaSchoolTracker — wipe bonus vs diver-hit tainting', () => {
  it('awards +25 pts ONLY when every member of the school is killed by the player', () => {
    const tracker = new PiranhaSchoolTracker(25);
    tracker.registerSchool(1, 4);

    expect(tracker.onMemberKilledByPlayer(1)).toEqual({ schoolClearedBonus: false, bonusPoints: 0 });
    expect(tracker.onMemberKilledByPlayer(1)).toEqual({ schoolClearedBonus: false, bonusPoints: 0 });
    expect(tracker.onMemberKilledByPlayer(1)).toEqual({ schoolClearedBonus: false, bonusPoints: 0 });
    expect(tracker.onMemberKilledByPlayer(1)).toEqual({ schoolClearedBonus: true, bonusPoints: 25 });
    expect(tracker.activeSchoolCount).toBe(0);
  });

  it('taints the school if any fish reaches the diver so killing survivors awards 0 bonus', () => {
    const tracker = new PiranhaSchoolTracker(25);
    tracker.registerSchool(2, 3);

    expect(tracker.onMemberKilledByPlayer(2).schoolClearedBonus).toBe(false);
    tracker.onMemberReachedDiver(2); // 2nd fish hits diver -> school tainted!
    const last = tracker.onMemberKilledByPlayer(2);
    expect(last).toEqual({ schoolClearedBonus: false, bonusPoints: 0 });
    expect(tracker.activeSchoolCount).toBe(0);
  });
});

describe('Soft-Lane Spawn De-Confliction (pickSpawnY)', () => {
  it('enforces HUD-safe [158, viewportH - 96] margins and >= 84px clearance across 100 simulated spawns', () => {
    const viewportW = 1280;
    const viewportH = 720;
    const centers = computeLaneCenters(viewportH);
    expect(centers).toHaveLength(LANE_COUNT);
    expect(centers[0]).toBe(LANE_TOP_MARGIN_Y);
    expect(LANE_TOP_MARGIN_Y).toBe(158);
    expect(LANE_MARGIN_Y).toBe(96);
    expect(MIN_LANE_CLEARANCE_PX).toBe(84);
    expect(centers[LANE_COUNT - 1]).toBe(viewportH - LANE_MARGIN_Y);

    // Deterministic LCG
    let seed = 42;
    const rng = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    const active: { x: number; y: number }[] = [];
    for (let step = 0; step < 100; step++) {
      // Advance existing creatures leftward between spawns so up to 5 remain in spawn window
      for (const c of active) {
        c.x -= 78;
      }
      while (active.length > 0 && active[0].x < 80) {
        active.shift();
      }

      const nearBefore = active.filter((c) => c.x > viewportW - SPAWN_DECONFLICT_WINDOW_PX);
      const { y } = pickSpawnY(viewportW, viewportH, active, rng);
      expect(y).toBeGreaterThanOrEqual(LANE_TOP_MARGIN_Y);
      expect(y).toBeLessThanOrEqual(viewportH - LANE_MARGIN_Y);

      // As long as fewer than LANE_COUNT enemies occupy the right-edge spawn window,
      // the newly picked lane must keep >= 84px vertical clearance from every spawn-zone occupant.
      if (nearBefore.length < LANE_COUNT) {
        for (const existing of nearBefore) {
          expect(Math.abs(y - existing.y)).toBeGreaterThanOrEqual(MIN_LANE_CLEARANCE_PX);
        }
      }
      active.push({ x: viewportW + 68, y });
    }
  });

  it('builds non-overlapping V-echelon slots for 3–5 piranha schools even near top/bottom edges', () => {
    for (const edgeY of [75, 300, 565]) {
      const slots = buildPiranhaSchoolSlots(5, 840, edgeY, 640);
      expect(slots).toHaveLength(5);
      for (let i = 0; i < slots.length; i++) {
        expect(slots[i].y).toBeGreaterThanOrEqual(64);
        expect(slots[i].y).toBeLessThanOrEqual(640 - 64);
        if (i > 0) {
          expect(slots[i].spawnX).toBeGreaterThan(slots[i - 1].spawnX);
        }
      }
    }
  });
});
