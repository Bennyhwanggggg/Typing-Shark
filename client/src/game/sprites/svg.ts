/**
 * SVG sprite builders — each returns a `data:image/svg+xml;utf8,...` data URL.
 *
 * Creatures are animated as real frame-by-frame swim cycles rather than a
 * single image that rotates (which reads as a "wobbling head"). The generic
 * `fishFrame(opts, phase)` draws a fish whose body follows a travelling sine
 * wave — amplitude grows toward the tail, the head stays steady, and the caudal
 * fin sweeps — so cycling frames looks like genuine swimming. Each sprite key
 * gets `SWIM_FRAME_COUNT` frames sampled across one full phase (0→2π), which
 * PreloadScene loads as textures and turns into a looping Phaser animation.
 *
 * Sizes are fixed per key (see SPRITE_SIZES); frames never change the viewBox.
 */

function enc(svg: string): string {
  return (
    'data:image/svg+xml;utf8,' +
    svg
      .replace(/#/g, '%23')
      .replace(/\n/g, ' ')
      .replace(/\s{2,}/g, ' ')
  );
}

/** Number of frames generated per animated creature. */
export const SWIM_FRAME_COUNT = 8;

const TAU = Math.PI * 2;
const n1 = (v: number) => Math.round(v * 10) / 10;

// ── Generic swimming fish ─────────────────────────────────────────────────────

interface FishOpts {
  w: number;
  h: number;
  dark: string;   // dorsal (top) colour
  light: string;  // flank (mid) colour
  belly: string;  // ventral (bottom) colour
  fin: string;    // fins / tail colour
  amp: number;    // peak tail displacement (px)
  waves?: number; // body wavelengths (fraction of a full sine along the body)
  thickness?: number; // body height multiplier (1 = full)
  stripes?: string;   // vertical stripe colour (tiger)
  hammer?: boolean;   // hammerhead T-head
  bill?: boolean;     // swordfish rostrum
  eel?: boolean;      // long thin sinuous body
  teeth?: boolean;    // toothy grin (boss / piranha)
  eye?: string;       // eye colour (default black)
  eyeGlow?: string;   // inner eye glow (boss)
}

/** Build one swim frame of a generic fish at the given phase (radians). */
function fishFrame(o: FishOpts, phase: number): string {
  const { w, h } = o;
  const cy = h / 2;
  const noseX = o.bill ? w * 0.72 : w - 2;
  const tailBaseX = w * (o.eel ? 0.14 : 0.2);
  const bodyLen = noseX - tailBaseX;
  const maxHalf = (h / 2 - 2) * (o.thickness ?? 1);
  const amp = o.amp;
  const waves = o.waves ?? 0.85;
  const N = 16;

  // Lateral displacement of the centreline: a travelling wave, amplitude
  // increasing toward the tail (u: 0 at head → 1 at tail).
  const disp = (x: number): number => {
    const u = Math.max(0, Math.min(1.15, (noseX - x) / bodyLen));
    return amp * Math.pow(u, 1.5) * Math.sin(phase + waves * TAU * u);
  };
  // Body half-height profile: thin at nose, fat around the shoulder, taper to tail.
  const halfH = (x: number): number => {
    const u = Math.max(0, Math.min(1, (noseX - x) / bodyLen));
    const p = Math.sin(Math.PI * (0.12 + 0.82 * u));
    return maxHalf * Math.max(0.14, p);
  };

  const top: string[] = [];
  const bot: string[] = [];
  for (let i = 0; i <= N; i++) {
    const x = noseX - bodyLen * (i / N);
    const d = disp(x);
    const hh = halfH(x);
    top.push(`${n1(x)} ${n1(cy + d - hh)}`);
  }
  for (let i = N; i >= 0; i--) {
    const x = noseX - bodyLen * (i / N);
    const d = disp(x);
    const hh = halfH(x);
    bot.push(`${n1(x)} ${n1(cy + d + hh)}`);
  }
  const bodyPath = `M${top.join(' L')} L${bot.join(' L')} Z`;

  // Caudal fin (tail) — sweeps with the wave; the tail lags the body.
  const dBase = disp(tailBaseX);
  const dTip = amp * 1.35 * Math.sin(phase + waves * TAU * 1.15);
  const tailY = cy + dTip;
  const spread = h * 0.42;
  const fx = tailBaseX;
  const tail =
    `<path d="M${n1(fx)} ${n1(cy + dBase - maxHalf * 0.5)} ` +
    `L0 ${n1(tailY - spread)} L0 ${n1(tailY + spread)} ` +
    `L${n1(fx)} ${n1(cy + dBase + maxHalf * 0.5)} Z" fill="${o.fin}"/>`;

  // Dorsal + pectoral fins, anchored to the moving centreline.
  const dorsalX = noseX - bodyLen * 0.42;
  const dDorsal = disp(dorsalX);
  const dorsalH = o.eel ? maxHalf * 0.5 : maxHalf * 1.15;
  const dorsal = o.eel
    ? ''
    : `<path d="M${n1(dorsalX)} ${n1(cy + dDorsal - maxHalf * 0.7)} ` +
      `L${n1(dorsalX + 10)} ${n1(cy + dDorsal - maxHalf * 0.7 - dorsalH)} ` +
      `L${n1(dorsalX + 16)} ${n1(cy + dDorsal - maxHalf * 0.7)} Z" fill="${o.fin}"/>`;
  const pecX = noseX - bodyLen * 0.5;
  const dPec = disp(pecX);
  const pec =
    `<path d="M${n1(pecX)} ${n1(cy + dPec + maxHalf * 0.5)} ` +
    `L${n1(pecX + 12)} ${n1(cy + dPec + maxHalf * 0.9 + 5)} ` +
    `L${n1(pecX + 16)} ${n1(cy + dPec + maxHalf * 0.5)} Z" fill="${o.fin}"/>`;

  // Head details near the (steady) nose.
  const headX = noseX - Math.min(12, w * 0.14);
  const dHead = disp(headX);
  const eyeCol = o.eye ?? '#0b0b0b';
  const eyeR = Math.max(2, h * 0.09);
  const eye =
    `<circle cx="${n1(headX)}" cy="${n1(cy + dHead - h * 0.12)}" r="${n1(eyeR)}" fill="${eyeCol}"/>` +
    (o.eyeGlow
      ? `<circle cx="${n1(headX + 0.6)}" cy="${n1(cy + dHead - h * 0.12 - 0.4)}" r="${n1(eyeR * 0.4)}" fill="${o.eyeGlow}"/>`
      : `<circle cx="${n1(headX + 0.6)}" cy="${n1(cy + dHead - h * 0.12 - 0.5)}" r="${n1(eyeR * 0.33)}" fill="#fff"/>`);

  const mouthY = cy + dHead + h * 0.14;
  const mouth = o.teeth
    ? `<path d="M${n1(headX)} ${n1(mouthY)} Q${n1((headX + noseX) / 2)} ${n1(mouthY + h * 0.12)} ${n1(noseX)} ${n1(mouthY - h * 0.02)}" stroke="#141b23" stroke-width="${n1(h * 0.05)}" fill="none"/>` +
      `<path d="M${n1(headX + 3)} ${n1(mouthY)} l${n1(h * 0.05)} ${n1(h * 0.12)} l${n1(h * 0.05)} ${n1(-h * 0.12)} Z" fill="#fff"/>` +
      `<path d="M${n1(headX + 3 + h * 0.16)} ${n1(mouthY - 1)} l${n1(h * 0.05)} ${n1(h * 0.12)} l${n1(h * 0.05)} ${n1(-h * 0.12)} Z" fill="#fff"/>`
    : `<path d="M${n1(headX)} ${n1(mouthY)} Q${n1((headX + noseX) / 2)} ${n1(mouthY + h * 0.08)} ${n1(noseX)} ${n1(mouthY)}" stroke="${o.fin}" stroke-width="1.2" fill="none"/>`;

  // Variant extras.
  let extra = '';
  if (o.stripes) {
    const g: string[] = [];
    for (let k = 0; k < 4; k++) {
      const x = noseX - bodyLen * (0.3 + k * 0.14);
      const d = disp(x);
      g.push(`<line x1="${n1(x)}" y1="${n1(cy + d - maxHalf * 0.8)}" x2="${n1(x - 2)}" y2="${n1(cy + d + maxHalf * 0.8)}" stroke="${o.stripes}" stroke-width="2.4" stroke-opacity="0.6"/>`);
    }
    extra += g.join('');
  }
  if (o.hammer) {
    const d = disp(noseX);
    extra +=
      `<rect x="${n1(noseX - 4)}" y="${n1(cy + d - h * 0.42)}" width="10" height="${n1(h * 0.84)}" rx="4" fill="${o.light}" stroke="${o.dark}" stroke-width="1"/>` +
      `<circle cx="${n1(noseX + 2)}" cy="${n1(cy + d - h * 0.34)}" r="2.2" fill="#0b0b0b"/>` +
      `<circle cx="${n1(noseX + 2)}" cy="${n1(cy + d + h * 0.34)}" r="2.2" fill="#0b0b0b"/>`;
  }
  if (o.bill) {
    const d = disp(noseX);
    extra += `<line x1="${n1(noseX - 2)}" y1="${n1(cy + d)}" x2="${n1(w)}" y2="${n1(cy + d - 1)}" stroke="#c9d6de" stroke-width="3" stroke-linecap="round"/>`;
  }

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">
    <defs><linearGradient id="b" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${o.dark}"/>
      <stop offset="0.5" stop-color="${o.light}"/>
      <stop offset="1" stop-color="${o.belly}"/>
    </linearGradient></defs>
    ${tail}
    ${dorsal}
    <path d="${bodyPath}" fill="url(#b)"/>
    ${pec}
    ${extra}
    ${eye}
    ${mouth}
  </svg>`;
  return enc(svg);
}

// Per-variant fish parameters.
const FISH: Record<string, FishOpts> = {
  greatWhite: { w: 96, h: 40, dark: '#7c98a8', light: '#5a7a8c', belly: '#e8eef2', fin: '#43606f', amp: 5, waves: 0.8 },
  tiger:      { w: 96, h: 40, dark: '#9a8862', light: '#7a6a4a', belly: '#ece3cb', fin: '#5a4a2a', amp: 5, waves: 0.85, stripes: '#33260c' },
  hammerhead: { w: 96, h: 40, dark: '#8c98a8', light: '#6c7a8c', belly: '#dfe5ec', fin: '#535f6f', amp: 5, waves: 0.85, hammer: true },
  mako:       { w: 96, h: 36, dark: '#5fb0e6', light: '#3a7fc0', belly: '#eaf4fb', fin: '#255a90', amp: 4.5, waves: 0.9, thickness: 0.85 },
  swordfish:  { w: 104, h: 34, dark: '#8fb8cf', light: '#5f8ba8', belly: '#e7f0f5', fin: '#3d6076', amp: 4, waves: 0.9, thickness: 0.8, bill: true },
  eel:        { w: 96, h: 40, dark: '#7fae5a', light: '#5a8a3c', belly: '#a7d183', fin: '#3f6a28', amp: 8, waves: 1.6, thickness: 0.5, eel: true, eye: '#f4e03a' },
  piranha:    { w: 28, h: 16, dark: '#c85a34', light: '#a64626', belly: '#e59074', fin: '#7a2a0c', amp: 2, waves: 0.9, teeth: true, eye: '#f5c518' },
  boss:       { w: 220, h: 110, dark: '#5b6b7a', light: '#38485a', belly: '#d9e0e6', fin: '#232f3c', amp: 12, waves: 0.75, teeth: true, eye: '#0b0b0b', eyeGlow: '#ff5a3c' },
};

// ── Named single-frame builders (frame 0) — kept for existing tests/callers ───
export const diverSvg = (): string => {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 40" width="64" height="40">
    <defs><linearGradient id="dSuit" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#57a8dd"/><stop offset="1" stop-color="#2a6ea0"/>
    </linearGradient></defs>
    <ellipse cx="30" cy="22" rx="14" ry="10" fill="url(#dSuit)" stroke="#1a5f8f" stroke-width="1"/>
    <circle cx="30" cy="12" r="8" fill="#f5c5a0" stroke="#d9a778" stroke-width="0.8"/>
    <ellipse cx="30" cy="13" rx="6" ry="4" fill="#0d1b2a" stroke="#7fd4ff" stroke-width="1"/>
    <ellipse cx="28" cy="12" rx="1.6" ry="1.2" fill="#bfefff" opacity="0.8"/>
    <rect x="42" y="14" width="8" height="16" rx="3" fill="#c4ccd2" stroke="#8a929a" stroke-width="1"/>
    <ellipse cx="14" cy="32" rx="8" ry="4" fill="#0d1b2a" transform="rotate(-20,14,32)"/>
    <ellipse cx="20" cy="36" rx="8" ry="4" fill="#0d1b2a" transform="rotate(10,20,36)"/>
    <line x1="44" y1="22" x2="62" y2="20" stroke="#2a6ea0" stroke-width="3" stroke-linecap="round"/>
    <polygon points="62,20 57,16.5 57,23.5" fill="#e8eef2"/>
  </svg>`;
  return enc(svg);
};
export const sharkGreatWhiteSvg = (): string => fishFrame(FISH.greatWhite, 0);
export const sharkHammerheadSvg = (): string => fishFrame(FISH.hammerhead, 0);
export const sharkTigerSvg = (): string => fishFrame(FISH.tiger, 0);
export const sharkMakoSvg = (): string => fishFrame(FISH.mako, 0);
export const swordfishSvg = (): string => fishFrame(FISH.swordfish, 0);
export const eelSvg = (): string => fishFrame(FISH.eel, 0);
export const piranhaSvg = (): string => fishFrame(FISH.piranha, 0);
export const bossSharkSvg = (): string => fishFrame(FISH.boss, 0);

// ── Drifters (pulse/sway animation) ───────────────────────────────────────────
export function jellyfishFrame(phase: number): string {
  const squash = Math.sin(phase);           // dome pulse
  const ry = 14 - squash * 2.5;
  const domeY = 16 + squash * 1.5;
  const sway = Math.sin(phase) * 2;          // tentacle sway
  const t = (x0: number, dir: number) =>
    `<path d="M${x0} 28 Q${x0 + dir * 2 + sway * dir} 34 ${x0 + sway} 40" stroke="#d8a6e6" stroke-width="2" fill="none" stroke-linecap="round" opacity="0.85"/>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 36 40" width="36" height="40">
    <defs><radialGradient id="jd" cx="0.5" cy="0.4" r="0.6">
      <stop offset="0" stop-color="#ecc8f5"/><stop offset="0.7" stop-color="#c490d1"/><stop offset="1" stop-color="#a86fbd"/>
    </radialGradient></defs>
    ${t(6, -1)}${t(11, -1)}${t(18, 0)}${t(25, 1)}${t(30, 1)}
    <path d="M2 ${n1(domeY + 2)} Q2 ${n1(domeY - ry)} 18 ${n1(domeY - ry)} Q34 ${n1(domeY - ry)} 34 ${n1(domeY + 2)} Q34 ${n1(domeY + 8)} 28 ${n1(domeY + 10)} Q18 ${n1(domeY + 8)} 8 ${n1(domeY + 10)} Q2 ${n1(domeY + 8)} 2 ${n1(domeY + 2)} Z" fill="url(#jd)" opacity="0.92"/>
    <circle cx="13" cy="${n1(domeY)}" r="1.8" fill="#7a40a0" opacity="0.85"/>
    <circle cx="23" cy="${n1(domeY)}" r="1.8" fill="#7a40a0" opacity="0.85"/>
    <path d="M13 ${n1(domeY + 5)} Q18 ${n1(domeY + 9)} 23 ${n1(domeY + 5)}" stroke="#7a40a0" stroke-width="1.4" fill="none" opacity="0.85"/>
  </svg>`;
  return enc(svg);
}
export const jellyfishSvg = (): string => jellyfishFrame(0);

export function octopusFrame(phase: number): string {
  const curl = Math.sin(phase) * 3;
  const arm = (x0: number, dir: number, i: number) =>
    `<path d="M${x0} 26 Q${n1(x0 + dir * 6 + curl * Math.sin(i))} 34 ${n1(x0 + dir * 4 - curl)} 40" stroke="#d2542f" stroke-width="3" fill="none" stroke-linecap="round"/>`;
  const headY = 18 - Math.sin(phase) * 1.2;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40" width="40" height="40">
    <defs><radialGradient id="oh" cx="0.4" cy="0.35" r="0.7">
      <stop offset="0" stop-color="#ff9c7a"/><stop offset="0.7" stop-color="#e8663f"/><stop offset="1" stop-color="#c04a28"/>
    </radialGradient></defs>
    ${arm(12, -1, 0)}${arm(16, -1, 1)}${arm(20, 0, 2)}${arm(24, 1, 3)}${arm(28, 1, 4)}${arm(9, -1, 5)}${arm(31, 1, 6)}
    <ellipse cx="20" cy="${n1(headY)}" rx="15" ry="14" fill="url(#oh)"/>
    <circle cx="14" cy="${n1(headY - 2)}" r="3.2" fill="#fff"/><circle cx="14" cy="${n1(headY - 2)}" r="1.6" fill="#0b0b0b"/>
    <circle cx="26" cy="${n1(headY - 2)}" r="3.2" fill="#fff"/><circle cx="26" cy="${n1(headY - 2)}" r="1.6" fill="#0b0b0b"/>
  </svg>`;
  return enc(svg);
}
export const octopusSvg = (): string => octopusFrame(0);

export function pufferfishFrame(phase: number): string {
  const puff = 1 + Math.sin(phase) * 0.06;
  const r = 15 * puff;
  const spike = 6 * puff;
  const spikes: string[] = [];
  for (let a = 0; a < 8; a++) {
    const ang = (a / 8) * TAU;
    const bx = 20 + Math.cos(ang) * r;
    const by = 20 + Math.sin(ang) * r;
    const tx = 20 + Math.cos(ang) * (r + spike);
    const ty = 20 + Math.sin(ang) * (r + spike);
    const px = 20 + Math.cos(ang + 0.25) * r;
    const py = 20 + Math.sin(ang + 0.25) * r;
    spikes.push(`<polygon points="${n1(bx)},${n1(by)} ${n1(tx)},${n1(ty)} ${n1(px)},${n1(py)}" fill="#e0a838"/>`);
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40" width="40" height="40">
    <defs><radialGradient id="pb" cx="0.42" cy="0.38" r="0.65">
      <stop offset="0" stop-color="#ffe08a"/><stop offset="0.7" stop-color="#f0b84a"/><stop offset="1" stop-color="#c98f2a"/>
    </radialGradient></defs>
    ${spikes.join('')}
    <circle cx="20" cy="20" r="${n1(r)}" fill="url(#pb)"/>
    <circle cx="14" cy="17" r="3" fill="#fff"/><circle cx="14.5" cy="17" r="1.5" fill="#0b0b0b"/>
    <circle cx="25" cy="17" r="3" fill="#fff"/><circle cx="25.5" cy="17" r="1.5" fill="#0b0b0b"/>
    <path d="M16 27 Q20 30 24 27" stroke="#8a5f18" stroke-width="1.4" fill="none"/>
  </svg>`;
  return enc(svg);
}
export const pufferfishSvg = (): string => pufferfishFrame(0);

// ── Keys / sizes / registries ─────────────────────────────────────────────────
export const SPRITE_KEYS = {
  diver: 'diver',
  greatWhite: 'shark_great_white',
  hammerhead: 'shark_hammerhead',
  tiger: 'shark_tiger',
  mako: 'shark_mako',
  swordfish: 'swordfish',
  eel: 'eel',
  piranha: 'piranha',
  jellyfish: 'jellyfish',
  octopus: 'octopus',
  pufferfish: 'pufferfish',
  boss: 'boss_shark',
} as const;

export type SpriteKey = typeof SPRITE_KEYS[keyof typeof SPRITE_KEYS];

export const SPRITE_SIZES: Record<keyof typeof SPRITE_KEYS, { w: number; h: number }> = {
  diver:      { w: 64, h: 40 },
  greatWhite: { w: 96, h: 40 },
  hammerhead: { w: 96, h: 40 },
  tiger:      { w: 96, h: 40 },
  mako:       { w: 96, h: 36 },
  swordfish:  { w: 104, h: 34 },
  eel:        { w: 96, h: 40 },
  piranha:    { w: 28, h: 16 },
  jellyfish:  { w: 36, h: 40 },
  octopus:    { w: 40, h: 40 },
  pufferfish: { w: 40, h: 40 },
  boss:       { w: 220, h: 110 },
};

/** Single-frame builders (frame 0) per key — used for tests + the static diver. */
export const SPRITE_BUILDERS: Record<SpriteKey, () => string> = {
  [SPRITE_KEYS.diver]: diverSvg,
  [SPRITE_KEYS.greatWhite]: sharkGreatWhiteSvg,
  [SPRITE_KEYS.hammerhead]: sharkHammerheadSvg,
  [SPRITE_KEYS.tiger]: sharkTigerSvg,
  [SPRITE_KEYS.mako]: sharkMakoSvg,
  [SPRITE_KEYS.swordfish]: swordfishSvg,
  [SPRITE_KEYS.eel]: eelSvg,
  [SPRITE_KEYS.piranha]: piranhaSvg,
  [SPRITE_KEYS.jellyfish]: jellyfishSvg,
  [SPRITE_KEYS.octopus]: octopusSvg,
  [SPRITE_KEYS.pufferfish]: pufferfishSvg,
  [SPRITE_KEYS.boss]: bossSharkSvg,
};

export const KEY_TO_SIZE: Record<string, keyof typeof SPRITE_SIZES> = {
  diver: 'diver',
  shark_great_white: 'greatWhite',
  shark_hammerhead: 'hammerhead',
  shark_tiger: 'tiger',
  shark_mako: 'mako',
  swordfish: 'swordfish',
  eel: 'eel',
  piranha: 'piranha',
  jellyfish: 'jellyfish',
  octopus: 'octopus',
  pufferfish: 'pufferfish',
  boss_shark: 'boss',
};

/** Which keys have a multi-frame swim/pulse animation (everything but the diver). */
const FISH_KEY_TO_OPTS: Partial<Record<SpriteKey, FishOpts>> = {
  [SPRITE_KEYS.greatWhite]: FISH.greatWhite,
  [SPRITE_KEYS.hammerhead]: FISH.hammerhead,
  [SPRITE_KEYS.tiger]: FISH.tiger,
  [SPRITE_KEYS.mako]: FISH.mako,
  [SPRITE_KEYS.swordfish]: FISH.swordfish,
  [SPRITE_KEYS.eel]: FISH.eel,
  [SPRITE_KEYS.piranha]: FISH.piranha,
  [SPRITE_KEYS.boss]: FISH.boss,
};

const DRIFTER_FRAME: Partial<Record<SpriteKey, (p: number) => string>> = {
  [SPRITE_KEYS.jellyfish]: jellyfishFrame,
  [SPRITE_KEYS.octopus]: octopusFrame,
  [SPRITE_KEYS.pufferfish]: pufferfishFrame,
};

/** Texture key for frame `i` of an animated sprite. */
export const frameKey = (key: string, i: number): string => `${key}_f${i}`;
/** Phaser animation key for an animated sprite. */
export const animKey = (key: string): string => `${key}_swim`;

/** True for every key that should be animated as a sprite (all but the diver). */
export function isAnimated(key: string): boolean {
  return key in FISH_KEY_TO_OPTS || key in DRIFTER_FRAME;
}

/** Build the SWIM_FRAME_COUNT frame data URLs for an animated key (else []). */
export function buildFrames(key: string): string[] {
  const fishOpts = FISH_KEY_TO_OPTS[key as SpriteKey];
  const drifter = DRIFTER_FRAME[key as SpriteKey];
  const out: string[] = [];
  for (let i = 0; i < SWIM_FRAME_COUNT; i++) {
    const phase = (i / SWIM_FRAME_COUNT) * TAU;
    if (fishOpts) out.push(fishFrame(fishOpts, phase));
    else if (drifter) out.push(drifter(phase));
  }
  return out;
}
