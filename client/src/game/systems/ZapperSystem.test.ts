import { describe, it, expect } from 'vitest';
import { ZapperSystem } from './ZapperSystem';

describe('ZapperSystem', () => {
  it('gainOnZap("shark") adds +10 charge (5 chars × 2)', () => {
    const z = new ZapperSystem();
    z.gainOnZap('shark');
    expect(z.charge).toBe(10);
  });

  it('gainOnZap("e") adds +2 charge (1 char × 2)', () => {
    const z = new ZapperSystem();
    z.gainOnZap('e');
    expect(z.charge).toBe(2);
  });

  it('chained gains accumulate correctly', () => {
    const z = new ZapperSystem();
    z.gainOnZap('shark'); // +10
    z.gainOnZap('fish');  // +8
    z.gainOnZap('e');     // +2
    expect(z.charge).toBe(20);
  });

  it('charge is capped at 100', () => {
    const z = new ZapperSystem();
    for (let i = 0; i < 20; i++) z.gainOnZap('shark'); // 20×10=200
    expect(z.charge).toBe(100);
  });

  it('isFull() returns true at charge >= 100', () => {
    const z = new ZapperSystem();
    z.charge = 100;
    expect(z.isFull()).toBe(true);
  });

  it('isFull() returns false below 100', () => {
    const z = new ZapperSystem();
    z.charge = 99;
    expect(z.isFull()).toBe(false);
  });

  it('discharge() resets charge to 0', () => {
    const z = new ZapperSystem();
    z.charge = 100;
    z.discharge();
    expect(z.charge).toBe(0);
    expect(z.isFull()).toBe(false);
  });

  it('chargePct() returns same value as charge', () => {
    const z = new ZapperSystem();
    z.charge = 55;
    expect(z.chargePct()).toBe(55);
  });

  it('gainOnZap supports explicit +12% archetype override (Electric Jellyfish & Tiger Shark)', () => {
    const z = new ZapperSystem();
    z.gainOnZap('ray', 12);
    expect(z.charge).toBe(12);
    z.gainAmount(4); // multi-word armor plate break
    expect(z.charge).toBe(16);
  });
});
