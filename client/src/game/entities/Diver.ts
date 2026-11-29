/**
 * Diver — factory wrapping `DiverRig` (continuous scissor flipper-kick,
 * buoyancy float, spear recoil, subtle 2-pulse `0xff4444` wounded flash +
 * `-7 px` recoil, and 2.8s regulator bubbles).
 */
import Phaser from 'phaser';
import { DiverRig } from '../rendering/CombatFx';

export interface DiverEntity {
  container: Phaser.GameObjects.Container;
  rig: DiverRig;
  tick(dtSec: number): void;
  setBaseY(y: number): void;
  playWoundedFlash(): void;
  destroy(): void;
}

export function createDiver(
  scene: Phaser.Scene,
  x: number,
  y: number,
): DiverEntity {
  const rig = new DiverRig(scene, x, y);

  return {
    container: rig.container,
    rig,
    tick(dtSec: number) {
      rig.tick(dtSec);
    },
    setBaseY(nextY: number) {
      rig.setBaseY(nextY);
    },
    playWoundedFlash() {
      rig.playWoundedFlash();
    },
    destroy() {
      rig.destroy();
    },
  };
}
