import Phaser from 'phaser';

export class Creature {
  container: Phaser.GameObjects.Container;
  word: string;
  progress: number = 0;

  private bg: Phaser.GameObjects.Rectangle;
  private label: Phaser.GameObjects.Text;

  constructor(scene: Phaser.Scene, x: number, y: number, word: string) {
    this.word = word;

    const width = Math.max(60, word.length * 12 + 16);
    this.bg = scene.add.rectangle(0, 0, width, 30, 0xff7050);
    this.label = scene.add.text(0, 0, word, {
      fontSize: '14px',
      color: '#ffffff',
      fontFamily: 'monospace',
    }).setOrigin(0.5, 0.5);

    this.container = scene.add.container(x, y, [this.bg, this.label]);
  }

  setProgress(n: number): void {
    this.progress = n;
    const typed = this.word.slice(0, n);
    const remaining = this.word.slice(n);
    this.label.setText(typed + remaining);
    // Rebuild with two parts using rich text workaround via tint on rect
    // Simple approach: show typed in grey, remaining in white via separate texts
    this.label.setText(remaining);
    this.label.setColor('#ffffff');

    // Update background width to match
    const width = Math.max(60, this.word.length * 12 + 16);
    this.bg.setSize(width, 30);
  }

  destroy(): void {
    this.container.destroy();
  }
}
