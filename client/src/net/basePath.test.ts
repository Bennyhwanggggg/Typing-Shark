import { describe, expect, it } from 'vitest';
import { normalizeBasePath } from './basePath';

describe('normalizeBasePath', () => {
  it('defaults to relative ./ when unset or blank', () => {
    expect(normalizeBasePath()).toBe('./');
    expect(normalizeBasePath('')).toBe('./');
    expect(normalizeBasePath('   ')).toBe('./');
    expect(normalizeBasePath('./')).toBe('./');
  });

  it('preserves root slash /', () => {
    expect(normalizeBasePath('/')).toBe('/');
  });

  it('normalizes GitHub Pages project subpaths to leading and trailing slashes', () => {
    expect(normalizeBasePath('/Typing-Shark/')).toBe('/Typing-Shark/');
    expect(normalizeBasePath('/Typing-Shark')).toBe('/Typing-Shark/');
    expect(normalizeBasePath('Typing-Shark')).toBe('/Typing-Shark/');
    expect(normalizeBasePath('Typing-Shark/')).toBe('/Typing-Shark/');
  });
});
