import { describe, it, expect } from 'vitest';
import {
  ALL_CREATURE_KEYS,
  CREATURE_ARCHETYPES,
  parseLevelNumber,
  depthZoneForLevel,
  unlockedArchetypesForLevel,
  formatArmorPips,
  getArmorPipStates,
  clampPlateKnockbackX,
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

  it('clamps multi-word plate knockback inside viewport so Word 2 pill never goes off-screen right', () => {
    // Mid-screen break: full +35 px knockback
    expect(clampPlateKnockbackX(480, 35, 800)).toBe(515);
    // Near right margin (viewportW - 48 = 752): clamps cleanly at 752
    expect(clampPlateKnockbackX(735, 35, 800)).toBe(752);
    // Sniped right at spawnX (785 > 752): never pushes further right than prevX (785)
    expect(clampPlateKnockbackX(785, 35, 800)).toBe(785);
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

describe('7-Lane Spawn De-Confliction (pickSpawnY)', () => {
  it('prevents vertical stacking near spawnX across 100 simulated spawns', () => {
    const viewportW = 960;
    const viewportH = 640;
    const centers = computeLaneCenters(viewportH);
    expect(centers).toHaveLength(LANE_COUNT);
    expect(centers[0]).toBe(75);
    expect(centers[LANE_COUNT - 1]).toBe(viewportH - 75);

    // Deterministic LCG
    let seed = 42;
    const rng = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    const active: { x: number; y: number }[] = [];
    for (let step = 0; step < 100; step++) {
      // Advance existing creatures leftward between spawns so up to ~5 remain in spawn window
      for (const c of active) {
        c.x -= 48;
      }
      while (active.length > 0 && active[0].x < 80) {
        active.shift();
      }

      const nearBefore = active.filter((c) => c.x > viewportW - 260);
      const { y } = pickSpawnY(viewportW, viewportH, active, rng);
      expect(y).toBeGreaterThanOrEqual(75);
      expect(y).toBeLessThanOrEqual(viewportH - 75);

      // As long as fewer than 7 enemies occupy the right-edge spawn window,
      // the newly picked lane must never stack on top of an existing spawn-zone enemy.
      if (nearBefore.length < LANE_COUNT) {
        for (const existing of nearBefore) {
          expect(Math.abs(y - existing.y)).toBeGreaterThanOrEqual(45);
        }
      }
      active.push({ x: viewportW + 40, y });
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
