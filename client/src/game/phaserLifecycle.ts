import Phaser from 'phaser';

interface InternalSceneManager {
  isBooted?: boolean;
  _pending?: unknown[];
  _start?: unknown[];
}

interface InternalWebGLRenderer {
  gl?: WebGLRenderingContext | WebGL2RenderingContext | null;
}

interface InternalKeyboardManager {
  enabled?: boolean;
  stopListeners?: () => void;
}

export function exposePhaserGameForDiagnostics(game: Phaser.Game): void {
  if (import.meta.env.DEV && typeof window !== 'undefined') {
    (window as unknown as { __phaserGame?: Phaser.Game }).__phaserGame = game;
  }
}

export function clearExposedPhaserGame(game: Phaser.Game | null): void {
  if (!import.meta.env.DEV || !game || typeof window === 'undefined') return;
  const win = window as unknown as { __phaserGame?: Phaser.Game };
  if (win.__phaserGame === game) {
    delete win.__phaserGame;
  }
}

/**
 * Deterministically tears down a `Phaser.Game` instance across rapid React
 * mount/unmount cycles without leaking WebGL contexts or firing post-unmount
 * scene boot callbacks:
 *
 * 1. Immediately detaches global `window` keyboard listeners so an unmounted
 *    game whose RAF loop was paused/stopped can never swallow `Space`/`Enter`.
 * 2. If unmount occurs before Phaser's async `TextureManager` `READY` event,
 *    clears pending auto-start scenes so `SceneManager.bootQueue()` still
 *    creates `systemScene` safely without starting `BootScene`/`BossScene`/`BonusScene`.
 * 3. Listens to `Phaser.Core.Events.DESTROY` and defers `WEBGL_lose_context`
 *    onto a microtask so `WebGLRenderer.destroy()` detaches `webglcontextlost`
 *    and removes the `<canvas>` from the DOM before releasing the GPU slot.
 */
export function destroyPhaserGameCleanly(game: Phaser.Game | null): void {
  if (!game) return;
  clearExposedPhaserGame(game);

  const sceneMgr = game.scene as unknown as InternalSceneManager | undefined;
  const initialGl =
    (game.renderer as unknown as InternalWebGLRenderer | undefined)?.gl ?? null;

  const kbMgr = game.input?.keyboard as unknown as
    | InternalKeyboardManager
    | undefined;
  if (kbMgr) {
    kbMgr.enabled = false;
    kbMgr.stopListeners?.();
  }

  if (sceneMgr && !sceneMgr.isBooted) {
    if (Array.isArray(sceneMgr._pending)) {
      sceneMgr._pending.length = 0;
    }
    if (Array.isArray(sceneMgr._start)) {
      sceneMgr._start.length = 0;
    }
  }

  let contextReleased = false;
  const releaseGlContext = (
    glRef: WebGLRenderingContext | WebGL2RenderingContext | null,
  ): void => {
    if (contextReleased || !glRef) return;
    contextReleased = true;
    try {
      if (typeof glRef.isContextLost === 'function' && glRef.isContextLost()) {
        return;
      }
      glRef.getExtension?.('WEBGL_lose_context')?.loseContext?.();
    } catch {
      // Ignore synthetic/headless WebGL context teardown errors.
    }
  };

  const destroyEvent = Phaser.Core?.Events?.DESTROY ?? 'destroy';
  game.events?.once?.(destroyEvent, () => {
    const liveGl =
      initialGl ??
      (game.renderer as unknown as InternalWebGLRenderer | undefined)?.gl ??
      null;
    queueMicrotask(() => releaseGlContext(liveGl));
  });

  game.destroy(true);
}
