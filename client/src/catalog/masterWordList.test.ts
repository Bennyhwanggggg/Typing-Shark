import { describe, it, expect } from 'vitest';
import {
  MasterWordList,
  validateBucket,
  validateNoCrossBucketDupes,
} from './masterWordList';

describe('MasterWordList invariants', () => {
  it('SHORT bucket meets minimum count (>= 650) and 3–4 char lowercase pattern', () => {
    expect(MasterWordList.SHORT.length).toBeGreaterThanOrEqual(650);
    for (const w of MasterWordList.SHORT) {
      expect(w).toMatch(/^[a-z]+$/);
      expect(w.length).toBeGreaterThanOrEqual(3);
      expect(w.length).toBeLessThanOrEqual(4);
    }
  });

  it('MEDIUM bucket meets minimum count (>= 850) and 5–6 char lowercase pattern', () => {
    expect(MasterWordList.MEDIUM.length).toBeGreaterThanOrEqual(850);
    for (const w of MasterWordList.MEDIUM) {
      expect(w).toMatch(/^[a-z]+$/);
      expect(w.length).toBeGreaterThanOrEqual(5);
      expect(w.length).toBeLessThanOrEqual(6);
    }
  });

  it('LONG bucket meets minimum count (>= 1050) and 7–9 char lowercase pattern (strictly <= 9)', () => {
    expect(MasterWordList.LONG.length).toBeGreaterThanOrEqual(1050);
    for (const w of MasterWordList.LONG) {
      expect(w).toMatch(/^[a-z]+$/);
      expect(w.length).toBeGreaterThanOrEqual(7);
      expect(w.length).toBeLessThanOrEqual(9);
    }
  });

  it('XLONG bucket meets minimum count (>= 560) and 10–13 char lowercase pattern', () => {
    expect(MasterWordList.XLONG.length).toBeGreaterThanOrEqual(560);
    const has13Char = MasterWordList.XLONG.some((w) => w.length === 13);
    expect(has13Char).toBe(true);
    for (const w of MasterWordList.XLONG) {
      expect(w).toMatch(/^[a-z]+$/);
      expect(w.length).toBeGreaterThanOrEqual(10);
      expect(w.length).toBeLessThanOrEqual(13);
    }
  });

  it('total word count across all four buckets exceeds 5,000 curated words', () => {
    const total =
      MasterWordList.SHORT.length +
      MasterWordList.MEDIUM.length +
      MasterWordList.LONG.length +
      MasterWordList.XLONG.length;
    expect(total).toBeGreaterThanOrEqual(5000);
  });

  it('contains no duplicates within any single bucket', () => {
    expect(new Set(MasterWordList.SHORT).size).toBe(MasterWordList.SHORT.length);
    expect(new Set(MasterWordList.MEDIUM).size).toBe(MasterWordList.MEDIUM.length);
    expect(new Set(MasterWordList.LONG).size).toBe(MasterWordList.LONG.length);
    expect(new Set(MasterWordList.XLONG).size).toBe(MasterWordList.XLONG.length);
  });

  it('all words are globally unique across all four buckets', () => {
    const all = [
      ...MasterWordList.SHORT,
      ...MasterWordList.MEDIUM,
      ...MasterWordList.LONG,
      ...MasterWordList.XLONG,
    ];
    expect(new Set(all).size).toBe(all.length);
  });

  it('exported bucket arrays are frozen/immutable at runtime', () => {
    expect(Object.isFrozen(MasterWordList)).toBe(true);
    expect(Object.isFrozen(MasterWordList.SHORT)).toBe(true);
    expect(Object.isFrozen(MasterWordList.MEDIUM)).toBe(true);
    expect(Object.isFrozen(MasterWordList.LONG)).toBe(true);
    expect(Object.isFrozen(MasterWordList.XLONG)).toBe(true);
  });

  it('fail-fast validators reject malformed, out-of-range, duplicate, and undersized buckets', () => {
    expect(() => validateBucket(['Sea'], 3, 4, 1, 'TEST')).toThrow(/does not match/);
    expect(() => validateBucket(['shark'], 3, 4, 1, 'TEST')).toThrow(/expected 3-4/);
    expect(() => validateBucket(['sea', 'sea'], 3, 4, 1, 'TEST')).toThrow(/duplicate/);
    expect(() => validateBucket(['sea'], 3, 4, 5, 'TEST')).toThrow(/requires >= 5/);
    expect(() =>
      validateNoCrossBucketDupes(['sea'], ['coral'], ['dolphin'], ['sea']),
    ).toThrow(/Cross-bucket duplicate/);
  });
});
