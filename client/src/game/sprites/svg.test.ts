import { describe, it, expect } from 'vitest';
import {
  diverSvg,
  sharkGreatWhiteSvg,
  sharkHammerheadSvg,
  sharkTigerSvg,
  sharkMakoSvg,
  swordfishSvg,
  eelSvg,
  piranhaSvg,
  jellyfishSvg,
  octopusSvg,
  pufferfishSvg,
  bossSharkSvg,
  SPRITE_KEYS,
  SPRITE_SIZES,
  SPRITE_BUILDERS,
  KEY_TO_SIZE,
  SWIM_FRAME_COUNT,
  buildFrames,
  isAnimated,
  frameKey,
  animKey,
} from './svg';

const BUILDERS: Array<[string, () => string, number, number]> = [
  ['diver',      diverSvg,           64, 40],
  ['greatWhite', sharkGreatWhiteSvg, 96, 40],
  ['hammerhead', sharkHammerheadSvg, 96, 40],
  ['tiger',      sharkTigerSvg,      96, 40],
  ['mako',       sharkMakoSvg,       96, 36],
  ['swordfish',  swordfishSvg,      104, 34],
  ['eel',        eelSvg,             96, 40],
  ['piranha',    piranhaSvg,         28, 16],
  ['jellyfish',  jellyfishSvg,       36, 40],
  ['octopus',    octopusSvg,         40, 40],
  ['pufferfish', pufferfishSvg,      40, 40],
  ['boss',       bossSharkSvg,      220, 110],
];

describe('SVG sprite builders', () => {
  for (const [name, builder, w, h] of BUILDERS) {
    describe(name, () => {
      it('returns a data:image/svg+xml data URL', () => {
        const url = builder();
        expect(url).toMatch(/^data:image\/svg\+xml/);
      });

      it(`decoded body contains viewBox "0 0 ${w} ${h}"`, () => {
        const url = builder();
        // Strip the prefix and decode %23 → # for inspection
        const body = decodeURIComponent(url.replace('data:image/svg+xml;utf8,', ''));
        expect(body).toContain(`viewBox="0 0 ${w} ${h}"`);
      });

      it(`decoded body contains width="${w}" and height="${h}"`, () => {
        const url = builder();
        const body = decodeURIComponent(url.replace('data:image/svg+xml;utf8,', ''));
        expect(body).toContain(`width="${w}"`);
        expect(body).toContain(`height="${h}"`);
      });
    });
  }

  it('SPRITE_KEYS has an entry for every builder', () => {
    const keys = Object.keys(SPRITE_KEYS);
    for (const [name] of BUILDERS) {
      expect(keys).toContain(name);
    }
  });

  it('SPRITE_SIZES keys match SPRITE_KEYS keys', () => {
    expect(Object.keys(SPRITE_SIZES).sort()).toEqual(Object.keys(SPRITE_KEYS).sort());
  });

  it('SPRITE_BUILDERS has a builder for every registered key, all valid data URLs', () => {
    const keyValues = Object.values(SPRITE_KEYS).sort();
    expect(Object.keys(SPRITE_BUILDERS).sort()).toEqual(keyValues);
    for (const build of Object.values(SPRITE_BUILDERS)) {
      expect(build()).toMatch(/^data:image\/svg\+xml/);
    }
  });

  it('KEY_TO_SIZE maps every registered key string to a valid size key', () => {
    for (const keyStr of Object.values(SPRITE_KEYS)) {
      const sizeKey = KEY_TO_SIZE[keyStr];
      expect(sizeKey, `no KEY_TO_SIZE entry for '${keyStr}'`).toBeDefined();
      expect(SPRITE_SIZES[sizeKey]).toBeDefined();
    }
  });
});

describe('swim-frame animation API', () => {
  it('every key except the diver is animated', () => {
    for (const key of Object.values(SPRITE_KEYS)) {
      expect(isAnimated(key)).toBe(key !== SPRITE_KEYS.diver);
    }
  });

  it('buildFrames returns SWIM_FRAME_COUNT distinct valid frames per animated key', () => {
    for (const key of Object.values(SPRITE_KEYS)) {
      if (!isAnimated(key)) {
        expect(buildFrames(key)).toHaveLength(0);
        continue;
      }
      const frames = buildFrames(key);
      expect(frames).toHaveLength(SWIM_FRAME_COUNT);
      for (const url of frames) expect(url).toMatch(/^data:image\/svg\+xml/);
      // Frames must differ (the body actually deforms across the cycle).
      expect(new Set(frames).size).toBeGreaterThan(1);
    }
  });

  it('frameKey / animKey produce stable names', () => {
    expect(frameKey('shark_mako', 3)).toBe('shark_mako_f3');
    expect(animKey('shark_mako')).toBe('shark_mako_swim');
  });

  it('SPRITE_SIZES dimensions match builder viewBox', () => {
    for (const [name, builder, w, h] of BUILDERS) {
      const sizeKey = name as keyof typeof SPRITE_SIZES;
      expect(SPRITE_SIZES[sizeKey]).toEqual({ w, h });
      const url = builder();
      const body = decodeURIComponent(url.replace('data:image/svg+xml;utf8,', ''));
      expect(body).toContain(`viewBox="0 0 ${w} ${h}"`);
    }
  });
});
