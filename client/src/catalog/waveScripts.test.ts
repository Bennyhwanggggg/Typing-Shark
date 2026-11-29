import { describe, it, expect } from 'vitest';
import {
  buildWaveScript,
  getAllowedCreaturesForLevel,
  getZoneProfileForLevel,
  levelCatalog,
  splitQuotaAcrossWaves,
  ZONE_PROFILES,
} from './index';

describe('WaveScripts & small-quota safety (waveScripts.test.ts)', () => {
  it('splits Level 1 small quota (fishQuota = 5) into [1, 1, 1, 2] with zero empty 0-fish waves', () => {
    const quotas = splitQuotaAcrossWaves(5);
    expect(quotas).toEqual([1, 1, 1, 2]);
    expect(quotas.every((q) => q >= 1)).toBe(true);

    const l1Waves = levelCatalog.findWaveScript(1)!;
    expect(l1Waves).toBeDefined();
    expect(l1Waves.totalQuota).toBe(5);
    expect(l1Waves.waves.map((w) => w.quota)).toEqual([1, 1, 1, 2]);
    expect(l1Waves.waves.every((w) => w.quota > 0)).toBe(true);
    expect(l1Waves.waves[l1Waves.waves.length - 1].breatherAfterMs).toBe(0);
  });

  it('guarantees zero empty waves and exact quota conservation for tiny quotas (1..10) and all 30 campaign levels', () => {
    for (const tinyQuota of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]) {
      const script = buildWaveScript(1, tinyQuota);
      expect(script.waves.length).toBeGreaterThanOrEqual(1);
      expect(script.waves.every((w) => w.quota >= 1)).toBe(true);
      const sum = script.waves.reduce((acc, w) => acc + w.quota, 0);
      expect(sum).toBe(tinyQuota);
    }

    for (let n = 1; n <= 30; n++) {
      const lvl = levelCatalog.findById(`level-${n}`)!;
      const script = levelCatalog.findWaveScript(n)!;
      expect(script.levelNumber).toBe(n);
      expect(script.waves).toHaveLength(4);
      expect(script.waves.every((w) => w.quota >= 1)).toBe(true);

      const sum = script.waves.reduce((acc, w) => acc + w.quota, 0);
      expect(sum).toBe(lvl.fishQuota);

      for (const beat of script.waves) {
        const vw = beat.variantWeights;
        const wSum =
          vw.blueShark + vw.orangeShark + vw.greenShark + vw.jelly + vw.piranha;
        expect(wSum).toBeCloseTo(1.0, 3);
      }
    }
  });

  it('rejects invalid non-positive or non-integer fish quotas fail-fast', () => {
    expect(() => splitQuotaAcrossWaves(0)).toThrow(/expected integer >= 1/);
    expect(() => splitQuotaAcrossWaves(-3)).toThrow(/expected integer >= 1/);
    expect(() => splitQuotaAcrossWaves(2.5)).toThrow(/expected integer >= 1/);
  });

  it('maps levels 1–30 cleanly across 6 Depth Zones and unlocks creature archetypes progressively', () => {
    expect(ZONE_PROFILES).toHaveLength(6);
    expect(getZoneProfileForLevel(1).zoneName).toBe('Surface Shallows');
    expect(getZoneProfileForLevel(6).zoneName).toBe('Coral Gardens');
    expect(getZoneProfileForLevel(11).zoneName).toBe('Kelp Forest');
    expect(getZoneProfileForLevel(16).zoneName).toBe('Twilight Drop-off');
    expect(getZoneProfileForLevel(21).zoneName).toBe('Midnight Abyss');
    expect(getZoneProfileForLevel(26).zoneName).toBe('Hadal Trench');

    expect(getAllowedCreaturesForLevel(1)).toEqual(['reef_shark']);
    expect(getAllowedCreaturesForLevel(2)).toContain('piranha');
    expect(getAllowedCreaturesForLevel(4)).toContain('electric_jellyfish');
    expect(getAllowedCreaturesForLevel(6)).toContain('barracuda');
    expect(getAllowedCreaturesForLevel(8)).toContain('great_white');
    expect(getAllowedCreaturesForLevel(11)).toContain('hammerhead');
    expect(getAllowedCreaturesForLevel(16)).toContain('tiger_shark');
    expect(getAllowedCreaturesForLevel(21)).toContain('anglerfish');
    expect(getAllowedCreaturesForLevel(30)).toHaveLength(8);
  });
});
