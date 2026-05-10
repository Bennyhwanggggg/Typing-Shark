import { describe, it, expect } from 'vitest';
import {
  diverSvg,
  sharkGreatWhiteSvg,
  sharkHammerheadSvg,
  sharkTigerSvg,
  piranhaSvg,
  jellyfishSvg,
  SPRITE_KEYS,
  SPRITE_SIZES,
} from './svg';

const BUILDERS: Array<[string, () => string, number, number]> = [
  ['diver',      diverSvg,           64, 40],
  ['greatWhite', sharkGreatWhiteSvg, 96, 40],
  ['hammerhead', sharkHammerheadSvg, 96, 40],
  ['tiger',      sharkTigerSvg,      96, 40],
  ['piranha',    piranhaSvg,         28, 16],
  ['jellyfish',  jellyfishSvg,       36, 40],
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
    expect(keys).toContain('diver');
    expect(keys).toContain('greatWhite');
    expect(keys).toContain('hammerhead');
    expect(keys).toContain('tiger');
    expect(keys).toContain('piranha');
    expect(keys).toContain('jellyfish');
  });

  it('SPRITE_SIZES keys match SPRITE_KEYS keys', () => {
    expect(Object.keys(SPRITE_SIZES).sort()).toEqual(Object.keys(SPRITE_KEYS).sort());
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
