import { describe, it, expect, vi } from 'vitest';

vi.mock('phaser', () => ({
  default: {
    WEBGL: 2,
    CANVAS: 1,
    BlendModes: { ADD: 1 },
  },
}));

const {
  ARMOR_PIP_RADIUS_PX,
  WORD_PILL_CORNER_RADIUS_PX,
  WORD_PILL_DEFAULT_FONT_PX,
  WORD_PILL_FIN_CLEARANCE_PX,
  WORD_PILL_STROKE_THICKNESS_PX,
  WordPill,
} = await import('./CreatureRig');

function createInspectableScene() {
  const createdTexts: Array<{
    text: string;
    x: number;
    visible: boolean;
    color: string;
    alpha: number;
    styleSpec: Record<string, unknown>;
  }> = [];
  const createdCircles: Array<{
    x: number;
    y: number;
    radius: number;
    fillColor: number;
    fillAlpha: number;
    strokeWidth: number;
    strokeColor: number;
    destroyed: boolean;
  }> = [];
  let rectState = {
    width: 0,
    height: 0,
    fillColor: 0,
    fillAlpha: 0,
    strokeWidth: 0,
    strokeColor: 0,
    roundedRadius: 0,
  };

  const scene = {
    add: {
      rectangle: (
        _x: number,
        _y: number,
        w: number,
        h: number,
        fillColor = 0,
        fillAlpha = 1,
      ) => {
        rectState = {
          width: w,
          height: h,
          fillColor,
          fillAlpha,
          strokeWidth: 0,
          strokeColor: 0,
          roundedRadius: 0,
        };
        const rect = {
          get width() {
            return rectState.width;
          },
          get height() {
            return rectState.height;
          },
          setSize(nw: number, nh: number) {
            rectState.width = nw;
            rectState.height = nh;
            return rect;
          },
          setRounded(r = 16) {
            rectState.roundedRadius = r;
            return rect;
          },
          setFillStyle(color: number, alpha = 1) {
            rectState.fillColor = color;
            rectState.fillAlpha = alpha;
            return rect;
          },
          setStrokeStyle(lineWidth: number, color: number) {
            rectState.strokeWidth = lineWidth;
            rectState.strokeColor = color;
            return rect;
          },
        };
        return rect;
      },
      text: (_x: number, _y: number, initial: string, styleSpec: Record<string, unknown>) => {
        const rec = {
          text: initial,
          x: 0,
          visible: true,
          color: (styleSpec?.color as string) ?? '#ffffff',
          alpha: 1,
          styleSpec,
          style: styleSpec,
          width:
            initial.length > 0
              ? initial.length * 12.6 + WORD_PILL_STROKE_THICKNESS_PX
              : 0,
          setOrigin: vi.fn(() => rec),
          setText: vi.fn((s: string) => {
            rec.text = s;
            rec.width =
              s.length > 0 ? s.length * 12.6 + WORD_PILL_STROKE_THICKNESS_PX : 0;
            return rec;
          }),
          setVisible: vi.fn((v: boolean) => {
            rec.visible = v;
            return rec;
          }),
          setX: vi.fn((nx: number) => {
            rec.x = nx;
            return rec;
          }),
          setColor: vi.fn((c: string) => {
            rec.color = c;
            return rec;
          }),
          setAlpha: vi.fn((a: number) => {
            rec.alpha = a;
            return rec;
          }),
          destroy: vi.fn(),
        };
        createdTexts.push(rec);
        return rec;
      },
      circle: (
        x: number,
        y: number,
        radius: number,
        fillColor = 0xffffff,
        fillAlpha = 1,
      ) => {
        const c = {
          x,
          y,
          radius,
          fillColor,
          fillAlpha,
          strokeWidth: 0,
          strokeColor: 0,
          destroyed: false,
          setStrokeStyle(lw: number, col: number) {
            c.strokeWidth = lw;
            c.strokeColor = col;
            return c;
          },
          destroy() {
            c.destroyed = true;
          },
        };
        createdCircles.push(c);
        return c;
      },
      container: (_x: number, y: number, list: unknown[] = []) => {
        const items = [...list];
        const cont = {
          x: 0,
          y,
          scale: 1,
          list: items,
          add: vi.fn((child: unknown) => {
            items.push(child);
            return cont;
          }),
          setScale: vi.fn((s: number) => {
            cont.scale = s;
            return cont;
          }),
          destroy: vi.fn(),
        };
        return cont;
      },
    },
  };

  return {
    scene: scene as never,
    createdTexts,
    createdCircles,
    getRectState: () => rectState,
  };
}

describe('WordPill — 21px High-Contrast Typography, Backdrop, Pips & R6 Guard', () => {
  it('renders bold 21px monospace text with dark stroke, rounded rgba(5, 14, 28, 0.93) backdrop, and 2px border', () => {
    const { scene, createdTexts, getRectState } = createInspectableScene();
    const pill = new WordPill(scene, 'barracuda', {
      yOffset: -21 - WORD_PILL_FIN_CLEARANCE_PX,
    });

    expect(pill.getFontSizePx()).toBe(WORD_PILL_DEFAULT_FONT_PX);
    expect(WORD_PILL_DEFAULT_FONT_PX).toBe(21);
    expect(pill.getPillHeight()).toBe(33);
    expect(pill.container.y).toBe(-49);

    for (const txt of createdTexts.slice(0, 2)) {
      expect(txt.styleSpec.fontSize).toBe('21px');
      expect(txt.styleSpec.fontStyle).toBe('bold');
      expect(txt.styleSpec.strokeThickness).toBe(WORD_PILL_STROKE_THICKNESS_PX);
      expect(txt.styleSpec.stroke).toBe('#020814');
    }

    const rect = getRectState();
    expect(rect.fillColor).toBe(0x050e1c);
    expect(rect.fillAlpha).toBeCloseTo(0.93, 3);
    expect(rect.strokeWidth).toBe(2);
    expect(rect.roundedRadius).toBe(WORD_PILL_CORNER_RADIUS_PX);
  });

  it('preserves fixed-left-anchor zero-jitter layout, primary/candidate colors, R6 empty-text guard, and 120ms typo-flash', () => {
    const { scene, createdTexts, getRectState } = createInspectableScene();
    const pill = new WordPill(scene, 'shark', { yOffset: -55 });

    const [typedRec, remainRec] = createdTexts;
    const fixedLeft = pill.getFixedLeftX();
    const fixedWidth = pill.getPillWidth();

    // R6: empty prefix must be hidden initially while full remainder is visible
    expect(typedRec.visible).toBe(false);
    expect(remainRec.visible).toBe(true);

    // Candidate highlight: warm gold (#FFD166)
    pill.setProgress(2, 'candidate');
    expect(typedRec.visible).toBe(true);
    expect(typedRec.color).toBe('#FFD166');
    expect(typedRec.x).toBe(fixedLeft);
    expect(remainRec.x).toBeCloseTo(fixedLeft + 2 * 12.6, 5);
    expect(pill.getPillWidth()).toBe(fixedWidth);

    // Primary highlight: bright electric cyan (#5FFBF1) + 1.05x pop
    pill.setProgress(3, 'primary');
    expect(typedRec.color).toBe('#5FFBF1');
    expect(remainRec.color).toBe('#FFFFFF');
    expect(typedRec.x).toBe(fixedLeft);
    expect(remainRec.x).toBeCloseTo(fixedLeft + 3 * 12.6, 5);
    expect(pill.getPillWidth()).toBe(fixedWidth);

    // 120ms red typo-flash (#FF6B6B) shakes then restores primary style cleanly
    pill.flashTypo(0.12);
    expect(typedRec.color).toBe('#FF6B6B');
    expect(getRectState().strokeColor).toBe(0xef4444);
    pill.tick(0.05);
    expect(Math.abs(pill.container.x)).toBeLessThanOrEqual(3);
    pill.tick(0.1);
    expect(pill.container.x).toBe(0);
    expect(typedRec.color).toBe('#5FFBF1');

    // Full word completion: R6 hides empty remainText
    pill.setProgress(5, 'primary');
    expect(typedRec.visible).toBe(true);
    expect(remainRec.visible).toBe(false);

    // Clearing resets typedText to hidden (R6)
    pill.clearHighlight();
    expect(typedRec.visible).toBe(false);
    expect(remainRec.visible).toBe(true);
  });

  it('renders 6.5px multi-word armor pips ([● ○] -> [✓ ●] and [● ○ ○] -> [✓ ● ○]) while keeping container.list[0..2] intact', () => {
    const { scene, createdCircles } = createInspectableScene();
    const pill = new WordPill(scene, 'coral', {
      yOffset: -62,
      armorTotal: 3,
    });

    expect(pill.getArmorPipRadiusPx()).toBe(ARMOR_PIP_RADIUS_PX);
    expect(ARMOR_PIP_RADIUS_PX).toBe(6.5);
    expect(pill.getArmorPipCount()).toBe(3);
    expect(pill.getArmorPipsLabel()).toBe('[● ○ ○]');
    expect(createdCircles.filter((c) => !c.destroyed)).toHaveLength(3);
    for (const c of createdCircles) {
      expect(c.radius).toBe(6.5);
    }

    // container.list[0..2] must stay [bg, typedText, remainText] for E2E snapshot compatibility
    expect(pill.container.list[0]).toBe(pill.bg);
    expect(pill.container.list[1]).toBe(pill.typedText);
    expect(pill.container.list[2]).toBe(pill.remainText);

    pill.setArmorPips(3, 1);
    expect(pill.getArmorPipsLabel()).toBe('[✓ ● ○]');
    const activeCircles = createdCircles.filter((c) => !c.destroyed);
    expect(activeCircles).toHaveLength(3);
    expect(activeCircles[0].fillColor).toBe(0x34d399); // broken
    expect(activeCircles[1].fillColor).toBe(0x5ffbf1); // active
    expect(activeCircles[2].fillColor).toBe(0x0b192e); // queued
  });
});
