import { describe, it, expect, vi } from 'vitest';
import { eventBus } from './eventBus';

describe('eventBus', () => {
  it('calls registered listener with correct payload', () => {
    const handler = vi.fn();
    eventBus.on('match:scoreChanged', handler);
    eventBus.emit('match:scoreChanged', {
      score: 42,
      clearTimeSec: 12.4,
      accuracy: 0.95,
      combo: 0,
      multiplier: 1,
    });
    expect(handler).toHaveBeenCalledTimes(1);
    expect(handler).toHaveBeenCalledWith({
      score: 42,
      clearTimeSec: 12.4,
      accuracy: 0.95,
      combo: 0,
      multiplier: 1,
    });
    eventBus.off('match:scoreChanged', handler);
  });

  it('off() removes listener so it is not called again', () => {
    const handler = vi.fn();
    eventBus.on('match:livesChanged', handler);
    eventBus.off('match:livesChanged', handler);
    eventBus.emit('match:livesChanged', { lives: 2 });
    expect(handler).toHaveBeenCalledTimes(0);
  });

  it('supports multiple listeners on the same event', () => {
    const h1 = vi.fn();
    const h2 = vi.fn();
    eventBus.on('match:ended', h1);
    eventBus.on('match:ended', h2);
    eventBus.emit('match:ended', { won: true, score: 100, clearTimeSec: 18.2, accuracy: 1 });
    expect(h1).toHaveBeenCalledTimes(1);
    expect(h2).toHaveBeenCalledTimes(1);
    eventBus.off('match:ended', h1);
    eventBus.off('match:ended', h2);
  });

  it('tracks listenerCount accurately and supports audio:sfx string or structured payloads', () => {
    expect(eventBus.listenerCount('audio:sfx')).toBe(0);
    const onSfx = vi.fn();
    eventBus.on('audio:sfx', onSfx);
    expect(eventBus.listenerCount('audio:sfx')).toBe(1);

    eventBus.emit('audio:sfx', 'diver_wounded');
    eventBus.emit('audio:sfx', { sfx: 'word_zap', typedLength: 5 });
    expect(onSfx).toHaveBeenCalledTimes(2);
    expect(onSfx).toHaveBeenNthCalledWith(1, { sfx: 'diver_wounded' });
    expect(onSfx).toHaveBeenNthCalledWith(2, { sfx: 'word_zap', typedLength: 5 });

    eventBus.off('audio:sfx', onSfx);
    expect(eventBus.listenerCount('audio:sfx')).toBe(0);
  });
});
