import type Phaser from 'phaser';
import { eventBus } from './eventBus';
import { normalizeKeyboardEventToKeyId } from '../keyboard/keyboardModel';
import { useKeyboardAssistStore } from '../state/keyboardAssistStore';

/**
 * Observes a Phaser parent container and invokes `game.scale.setParentSize(w, h)`
 * (for `Phaser.Scale.RESIZE`) whenever its CSS layout dimensions change
 * (e.g. toggling Keyboard Assist Mode ON/OFF mid-game without a window resize event).
 */
export function observePhaserContainerSize(
  container: HTMLElement,
  getGame: () => Phaser.Game | null,
): () => void {
  const syncSize = () => {
    const game = getGame();
    if (!game || !game.scale) return;
    const rect = container.getBoundingClientRect();
    const nextW = Math.round(rect.width || container.clientWidth);
    const nextH = Math.round(rect.height || container.clientHeight);
    if (nextW < 100 || nextH < 100) return;
    if (
      Math.round(game.scale.width) === nextW &&
      Math.round(game.scale.height) === nextH
    ) {
      return;
    }
    if (typeof game.scale.setParentSize === 'function') {
      game.scale.setParentSize(nextW, nextH);
    } else if (typeof game.scale.resize === 'function') {
      game.scale.resize(nextW, nextH);
    }
  };

  let ro: ResizeObserver | null = null;
  if (typeof ResizeObserver !== 'undefined') {
    ro = new ResizeObserver(() => {
      syncSize();
    });
    ro.observe(container);
  }

  window.addEventListener('resize', syncSize);
  const rafId =
    typeof requestAnimationFrame === 'function'
      ? requestAnimationFrame(syncSize)
      : 0;

  return () => {
    if (rafId && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(rafId);
    }
    ro?.disconnect();
    window.removeEventListener('resize', syncSize);
  };
}

/**
 * Bridges decoupled Phaser scene typing events (`typing:cueChanged` and
 * `typing:keyFeedback`) onto `useKeyboardAssistStore` for the React dock.
 */
export function subscribeKeyboardAssistBridge(
  isActive: () => boolean,
): () => void {
  const store = useKeyboardAssistStore.getState();
  store.reset();

  const onCueChanged = (cue: {
    targetWord: string | null;
    typedPrefix: string;
    nextKey: string | null;
    mode: 'locked' | 'suggested' | 'idle';
  }) => {
    if (!isActive()) return;
    useKeyboardAssistStore.getState().setCue(cue);
  };

  const onKeyFeedback = (payload: {
    key: string;
    code?: string;
    outcome: 'correct' | 'wrong' | 'action';
    timestamp: number;
  }) => {
    if (!isActive()) return;
    const keyId = normalizeKeyboardEventToKeyId(payload.key, payload.code);
    if (!keyId) return;
    useKeyboardAssistStore.getState().setFeedback({
      keyId,
      outcome: payload.outcome,
      timestamp: payload.timestamp,
    });
  };

  eventBus.on('typing:cueChanged', onCueChanged);
  eventBus.on('typing:keyFeedback', onKeyFeedback);

  return () => {
    eventBus.off('typing:cueChanged', onCueChanged);
    eventBus.off('typing:keyFeedback', onKeyFeedback);
    useKeyboardAssistStore.getState().reset();
  };
}
