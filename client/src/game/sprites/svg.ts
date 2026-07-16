/**
 * SVG sprite builders — each returns a `data:image/svg+xml;utf8,...` data URL.
 * All SVGs use a fixed viewBox matching the pixel size so Phaser scales correctly.
 *
 * The builders use `<defs>` gradients for sharper, shaded artwork. The `enc()`
 * helper percent-encodes `#`, so gradient refs `url(#id)` become `url(%23id)`;
 * the browser percent-decodes `data:...;utf8,` URLs before parsing, so they
 * resolve correctly. Each sprite is its own SVG document, so gradient ids never
 * collide across sprites.
 *
 * Sizes: diver 64×40, sharks 96×40, mako 96×36, swordfish 104×34, eel 96×40,
 * piranha 28×16, jellyfish 36×40, octopus 40×40, pufferfish 40×40,
 * boss shark 220×110.
 */

function enc(svg: string): string {
  // Encode minimal set of characters required to make a valid data URL
  return (
    'data:image/svg+xml;utf8,' +
    svg
      .replace(/#/g, '%23')
      .replace(/\n/g, ' ')
      .replace(/\s{2,}/g, ' ')
  );
}

/** Diver — 64×40 (blue suit, mask, tank, harpoon) — sharpened with shading. */
export function diverSvg(): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 40" width="64" height="40">
    <defs>
      <linearGradient id="dSuit" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#57a8dd"/>
        <stop offset="1" stop-color="#2a6ea0"/>
      </linearGradient>
    </defs>
    <ellipse cx="30" cy="22" rx="14" ry="10" fill="url(#dSuit)" stroke="#1a5f8f" stroke-width="1"/>
    <path d="M20 26 Q30 32 42 24" stroke="#1a5f8f" stroke-width="1" fill="none" opacity="0.6"/>
    <circle cx="30" cy="12" r="8" fill="#f5c5a0"/>
    <circle cx="30" cy="12" r="8" fill="none" stroke="#d9a778" stroke-width="0.8"/>
    <ellipse cx="30" cy="13" rx="6" ry="4" fill="#0d1b2a" stroke="#7fd4ff" stroke-width="1"/>
    <ellipse cx="28" cy="12" rx="1.6" ry="1.2" fill="#bfefff" opacity="0.8"/>
    <rect x="42" y="14" width="8" height="16" rx="3" fill="#c4ccd2" stroke="#8a929a" stroke-width="1"/>
    <rect x="43.5" y="16" width="2" height="12" rx="1" fill="#eef3f6" opacity="0.7"/>
    <ellipse cx="14" cy="32" rx="8" ry="4" fill="#0d1b2a" transform="rotate(-20,14,32)"/>
    <ellipse cx="20" cy="36" rx="8" ry="4" fill="#0d1b2a" transform="rotate(10,20,36)"/>
    <line x1="44" y1="22" x2="62" y2="20" stroke="#2a6ea0" stroke-width="3" stroke-linecap="round"/>
    <polygon points="62,20 57,16.5 57,23.5" fill="#e8eef2"/>
    <circle cx="39" cy="8" r="1.4" fill="#bfefff" opacity="0.7"/>
    <circle cx="43" cy="4" r="1" fill="#bfefff" opacity="0.5"/>
  </svg>`;
  return enc(svg);
}

/** Great White Shark — 96×40 (slate-blue body, white belly). */
export function sharkGreatWhiteSvg(): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 40" width="96" height="40">
    <defs>
      <linearGradient id="gwBody" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#7c98a8"/>
        <stop offset="0.55" stop-color="#5a7a8c"/>
        <stop offset="1" stop-color="#43606f"/>
      </linearGradient>
    </defs>
    <polygon points="2,22 18,8 18,36" fill="#43606f"/>
    <polygon points="6,22 18,13 18,31" fill="#557183"/>
    <path d="M14 22 Q48 4 92 20 Q70 24 92 24 Q48 40 14 22 Z" fill="url(#gwBody)"/>
    <path d="M20 27 Q52 34 86 25 Q60 30 20 27 Z" fill="#eef2f4"/>
    <polygon points="46,7 60,22 36,22" fill="#4a6a7c"/>
    <polygon points="46,9 56,21 40,21" fill="#5f8091"/>
    <polygon points="54,24 70,33 54,29" fill="#4a6a7c"/>
    <path d="M84 20 Q90 22 93 24 L92 26 Q88 25 84 24 Z" fill="#3c5766"/>
    <line x1="70" y1="15" x2="68" y2="29" stroke="#2f4855" stroke-width="1.5" opacity="0.7"/>
    <line x1="75" y1="14" x2="73" y2="28" stroke="#2f4855" stroke-width="1.5" opacity="0.7"/>
    <circle cx="83" cy="19" r="3" fill="#0b0b0b"/>
    <circle cx="84" cy="18" r="1" fill="#fff" opacity="0.9"/>
    <path d="M84 25 Q89 28 94 24" stroke="#26343d" stroke-width="1.5" fill="none"/>
    <path d="M85 25 l2 2 M88 24.5 l2 2 M91 24 l1.5 2" stroke="#fff" stroke-width="0.8"/>
  </svg>`;
  return enc(svg);
}

/** Hammerhead Shark — 96×40 (grey body, distinctive T-head). */
export function sharkHammerheadSvg(): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 40" width="96" height="40">
    <defs>
      <linearGradient id="hhBody" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#8c98a8"/>
        <stop offset="0.55" stop-color="#6c7a8c"/>
        <stop offset="1" stop-color="#535f6f"/>
      </linearGradient>
    </defs>
    <polygon points="2,22 16,9 16,35" fill="#535f6f"/>
    <polygon points="6,22 16,14 16,30" fill="#66738a"/>
    <path d="M12 22 Q44 6 80 20 Q60 24 80 24 Q44 38 12 22 Z" fill="url(#hhBody)"/>
    <path d="M18 26 Q46 33 76 24 Q52 29 18 26 Z" fill="#dfe5ec"/>
    <polygon points="44,8 55,22 33,22" fill="#535f6f"/>
    <polygon points="48,24 62,32 48,29" fill="#535f6f"/>
    <path d="M80 12 Q95 11 95 16 L95 28 Q95 33 80 32 Q76 22 80 12 Z" fill="url(#hhBody)" stroke="#4a5666" stroke-width="1"/>
    <circle cx="92" cy="14" r="2.6" fill="#0b0b0b"/>
    <circle cx="93" cy="13.2" r="0.8" fill="#fff"/>
    <circle cx="92" cy="30" r="2.6" fill="#0b0b0b"/>
    <circle cx="93" cy="29.2" r="0.8" fill="#fff"/>
    <line x1="72" y1="16" x2="70" y2="28" stroke="#3f4b59" stroke-width="1.4" opacity="0.7"/>
    <line x1="77" y1="15" x2="75" y2="27" stroke="#3f4b59" stroke-width="1.4" opacity="0.7"/>
  </svg>`;
  return enc(svg);
}

/** Tiger Shark — 96×40 (tan body, dark vertical stripes). */
export function sharkTigerSvg(): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 40" width="96" height="40">
    <defs>
      <linearGradient id="tgBody" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#9a8862"/>
        <stop offset="0.55" stop-color="#7a6a4a"/>
        <stop offset="1" stop-color="#5c4f34"/>
      </linearGradient>
    </defs>
    <polygon points="2,22 18,8 18,36" fill="#5c4f34"/>
    <polygon points="6,22 18,13 18,31" fill="#726340"/>
    <path d="M14 22 Q48 4 92 20 Q70 24 92 24 Q48 40 14 22 Z" fill="url(#tgBody)"/>
    <path d="M20 27 Q52 34 86 25 Q60 30 20 27 Z" fill="#ece3cb"/>
    <polygon points="46,7 60,22 36,22" fill="#5a4a2a"/>
    <polygon points="54,24 70,33 54,29" fill="#5a4a2a"/>
    <g stroke="#33260c" stroke-width="2.6" stroke-opacity="0.65" stroke-linecap="round">
      <line x1="50" y1="10" x2="48" y2="32"/>
      <line x1="58" y1="9" x2="56" y2="33"/>
      <line x1="66" y1="10" x2="64" y2="32"/>
      <line x1="74" y1="12" x2="72" y2="30"/>
    </g>
    <circle cx="83" cy="19" r="3" fill="#0b0b0b"/>
    <circle cx="84" cy="18" r="1" fill="#fff"/>
    <path d="M84 25 Q89 28 94 24" stroke="#3a2c10" stroke-width="1.5" fill="none"/>
  </svg>`;
  return enc(svg);
}

/** Mako Shark — 96×36 (sleek metallic-blue speedster). */
export function sharkMakoSvg(): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 36" width="96" height="36">
    <defs>
      <linearGradient id="mkBody" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#5fb0e6"/>
        <stop offset="0.55" stop-color="#3a7fc0"/>
        <stop offset="1" stop-color="#255a90"/>
      </linearGradient>
    </defs>
    <polygon points="2,18 16,6 16,30" fill="#255a90"/>
    <polygon points="6,18 16,11 16,25" fill="#3570a8"/>
    <path d="M12 18 Q50 3 94 16 Q74 19 94 20 Q50 33 12 18 Z" fill="url(#mkBody)"/>
    <path d="M18 22 Q54 29 88 21 Q60 25 18 22 Z" fill="#eaf4fb"/>
    <polygon points="48,5 58,18 38,18" fill="#2f6aa5"/>
    <polygon points="54,20 66,28 54,25" fill="#2f6aa5"/>
    <circle cx="86" cy="15" r="2.6" fill="#0b0b0b"/>
    <circle cx="87" cy="14.2" r="0.8" fill="#fff"/>
    <path d="M87 20 Q91 22 95 19" stroke="#1d466f" stroke-width="1.3" fill="none"/>
  </svg>`;
  return enc(svg);
}

/** Swordfish — 104×34 (long bill, silver-blue body). */
export function swordfishSvg(): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 104 34" width="104" height="34">
    <defs>
      <linearGradient id="swBody" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#8fb8cf"/>
        <stop offset="0.55" stop-color="#5f8ba8"/>
        <stop offset="1" stop-color="#446a84"/>
      </linearGradient>
    </defs>
    <polygon points="2,17 16,6 16,28" fill="#446a84"/>
    <path d="M12 17 Q46 4 84 15 Q66 18 84 19 Q46 30 12 17 Z" fill="url(#swBody)"/>
    <path d="M18 20 Q48 26 80 18 Q56 22 18 20 Z" fill="#e7f0f5"/>
    <polygon points="42,5 52,16 34,16" fill="#3d6076"/>
    <polygon points="48,18 60,26 48,22" fill="#3d6076"/>
    <line x1="84" y1="16" x2="103" y2="14" stroke="#c9d6de" stroke-width="3" stroke-linecap="round"/>
    <line x1="84" y1="16" x2="102" y2="15" stroke="#eef3f6" stroke-width="1"/>
    <circle cx="80" cy="14" r="2.4" fill="#0b0b0b"/>
    <circle cx="81" cy="13.3" r="0.7" fill="#fff"/>
  </svg>`;
  return enc(svg);
}

/** Moray Eel — 96×40 (green sinuous body). */
export function eelSvg(): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 40" width="96" height="40">
    <defs>
      <linearGradient id="eelBody" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#7fae5a"/>
        <stop offset="0.55" stop-color="#5a8a3c"/>
        <stop offset="1" stop-color="#3f6a28"/>
      </linearGradient>
    </defs>
    <path d="M4 20 Q22 6 40 20 Q58 34 76 20 Q86 12 94 18 Q88 20 94 22 Q86 28 76 24 Q58 38 40 24 Q22 12 8 24 Q2 22 4 20 Z" fill="url(#eelBody)" stroke="#345c22" stroke-width="1"/>
    <path d="M12 20 Q26 12 40 21 Q56 31 72 21" stroke="#a7d183" stroke-width="1.4" fill="none" opacity="0.6"/>
    <g fill="#2f5220" opacity="0.5">
      <circle cx="30" cy="17" r="1.4"/><circle cx="46" cy="23" r="1.4"/><circle cx="62" cy="19" r="1.4"/>
    </g>
    <circle cx="88" cy="17" r="2.4" fill="#f4e03a"/>
    <circle cx="88.6" cy="16.6" r="1.1" fill="#0b0b0b"/>
    <path d="M90 21 Q93 22 95 20" stroke="#243f18" stroke-width="1.2" fill="none"/>
  </svg>`;
  return enc(svg);
}

/** Jellyfish — 36×40 (translucent dome + trailing tentacles). */
export function jellyfishSvg(): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 36 40" width="36" height="40">
    <defs>
      <radialGradient id="jelDome" cx="0.5" cy="0.4" r="0.6">
        <stop offset="0" stop-color="#ecc8f5"/>
        <stop offset="0.7" stop-color="#c490d1"/>
        <stop offset="1" stop-color="#a86fbd"/>
      </radialGradient>
    </defs>
    <path d="M6 30 Q4 36 6 40 M11 31 Q9 37 11 40 M18 32 Q18 37 18 40 M25 31 Q27 37 25 40 M30 30 Q32 36 30 40"
      stroke="#d8a6e6" stroke-width="2" fill="none" stroke-linecap="round" opacity="0.85"/>
    <path d="M2 18 Q2 2 18 2 Q34 2 34 18 Q34 24 28 26 Q18 24 8 26 Q2 24 2 18 Z" fill="url(#jelDome)" opacity="0.92"/>
    <ellipse cx="18" cy="12" rx="9" ry="6" fill="#f3ddf8" opacity="0.5"/>
    <circle cx="13" cy="15" r="1.8" fill="#7a40a0" opacity="0.85"/>
    <circle cx="23" cy="15" r="1.8" fill="#7a40a0" opacity="0.85"/>
    <path d="M13 20 Q18 24 23 20" stroke="#7a40a0" stroke-width="1.4" fill="none" opacity="0.85"/>
  </svg>`;
  return enc(svg);
}

/** Octopus — 40×40 (round head + eight curling arms). */
export function octopusSvg(): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40" width="40" height="40">
    <defs>
      <radialGradient id="octHead" cx="0.4" cy="0.35" r="0.7">
        <stop offset="0" stop-color="#ff9c7a"/>
        <stop offset="0.7" stop-color="#e8663f"/>
        <stop offset="1" stop-color="#c04a28"/>
      </radialGradient>
    </defs>
    <g stroke="#d2542f" stroke-width="3" fill="none" stroke-linecap="round">
      <path d="M12 26 Q6 34 10 40"/><path d="M16 28 Q12 36 16 40"/>
      <path d="M20 29 Q20 36 20 40"/><path d="M24 28 Q28 36 24 40"/>
      <path d="M28 26 Q34 34 30 40"/><path d="M9 24 Q2 30 6 36"/>
      <path d="M31 24 Q38 30 34 36"/>
    </g>
    <ellipse cx="20" cy="18" rx="15" ry="14" fill="url(#octHead)"/>
    <circle cx="14" cy="16" r="3.2" fill="#fff"/>
    <circle cx="14" cy="16" r="1.6" fill="#0b0b0b"/>
    <circle cx="26" cy="16" r="3.2" fill="#fff"/>
    <circle cx="26" cy="16" r="1.6" fill="#0b0b0b"/>
    <ellipse cx="20" cy="12" rx="7" ry="4" fill="#ffd0bd" opacity="0.5"/>
  </svg>`;
  return enc(svg);
}

/** Pufferfish — 40×40 (round spiky body). */
export function pufferfishSvg(): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40" width="40" height="40">
    <defs>
      <radialGradient id="pufBody" cx="0.42" cy="0.38" r="0.65">
        <stop offset="0" stop-color="#ffe08a"/>
        <stop offset="0.7" stop-color="#f0b84a"/>
        <stop offset="1" stop-color="#c98f2a"/>
      </radialGradient>
    </defs>
    <g fill="#e0a838">
      <polygon points="20,1 23,7 17,7"/><polygon points="1,20 7,17 7,23"/>
      <polygon points="20,39 17,33 23,33"/><polygon points="39,20 33,23 33,17"/>
      <polygon points="6,6 12,9 9,12"/><polygon points="34,6 31,12 28,9"/>
      <polygon points="6,34 9,28 12,31"/><polygon points="34,34 28,31 31,28"/>
    </g>
    <circle cx="20" cy="20" r="15" fill="url(#pufBody)"/>
    <g fill="#c98f2a" opacity="0.5">
      <circle cx="16" cy="24" r="1"/><circle cx="22" cy="26" r="1"/><circle cx="26" cy="22" r="1"/>
    </g>
    <circle cx="14" cy="17" r="3" fill="#fff"/>
    <circle cx="14.5" cy="17" r="1.5" fill="#0b0b0b"/>
    <circle cx="25" cy="17" r="3" fill="#fff"/>
    <circle cx="25.5" cy="17" r="1.5" fill="#0b0b0b"/>
    <path d="M16 27 Q20 30 24 27" stroke="#8a5f18" stroke-width="1.4" fill="none"/>
  </svg>`;
  return enc(svg);
}

/** Piranha — 28×16 (red body, single-letter carrier). */
export function piranhaSvg(): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 16" width="28" height="16">
    <defs>
      <linearGradient id="pirBody" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#c85a34"/>
        <stop offset="1" stop-color="#8a3010"/>
      </linearGradient>
    </defs>
    <polygon points="2,9 9,4 9,14" fill="#7a2a0c"/>
    <ellipse cx="15" cy="9" rx="11" ry="6" fill="url(#pirBody)"/>
    <path d="M8 11 Q16 14 24 10 Q16 12 8 11 Z" fill="#e59074"/>
    <polygon points="14,3 18,9 10,9" fill="#7a2a0c"/>
    <polygon points="15,10 20,13 15,12" fill="#7a2a0c"/>
    <circle cx="21" cy="7" r="2.4" fill="#f5c518"/>
    <circle cx="21.4" cy="7" r="1.1" fill="#0b0b0b"/>
    <polygon points="23,10 24.5,12.5 26,10" fill="#fff"/>
    <polygon points="24.5,10 26,13 27.5,10" fill="#fff"/>
  </svg>`;
  return enc(svg);
}

/** Boss — Megalodon — 220×110 (giant apex shark for the final encounter). */
export function bossSharkSvg(): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 220 110" width="220" height="110">
    <defs>
      <linearGradient id="bossBody" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#5b6b7a"/>
        <stop offset="0.5" stop-color="#38485a"/>
        <stop offset="1" stop-color="#232f3c"/>
      </linearGradient>
    </defs>
    <polygon points="6,58 40,20 40,96" fill="#232f3c"/>
    <polygon points="16,58 40,32 40,84" fill="#33455a"/>
    <path d="M30 58 Q110 8 214 50 Q170 60 214 64 Q110 106 30 58 Z" fill="url(#bossBody)" stroke="#1a232e" stroke-width="2"/>
    <path d="M44 70 Q120 92 200 66 Q140 82 44 70 Z" fill="#d9e0e6"/>
    <polygon points="104,16 132,54 78,54" fill="#2c3a49"/>
    <polygon points="104,22 124,52 86,52" fill="#3b4c5e"/>
    <polygon points="120,62 156,86 120,74" fill="#2c3a49"/>
    <g stroke="#1a232e" stroke-width="3" opacity="0.6">
      <line x1="160" y1="40" x2="156" y2="66"/>
      <line x1="170" y1="38" x2="166" y2="64"/>
      <line x1="180" y1="38" x2="176" y2="62"/>
    </g>
    <circle cx="196" cy="46" r="7" fill="#0b0b0b"/>
    <circle cx="198" cy="43" r="2.4" fill="#ff5a3c"/>
    <path d="M188 62 Q205 74 214 54" stroke="#141b23" stroke-width="4" fill="none"/>
    <g fill="#ffffff">
      <polygon points="190,60 194,68 186,68"/>
      <polygon points="198,58 202,67 194,67"/>
      <polygon points="206,56 210,65 202,65"/>
      <polygon points="190,64 186,58 194,58"/>
      <polygon points="199,64 195,58 203,58"/>
    </g>
  </svg>`;
  return enc(svg);
}

/** Stable key strings for all sprites. */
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

/** Pixel dimensions for each sprite — use these at call sites, never hard-code. */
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

/** Map every sprite KEY string → its builder. Used by PreloadScene. */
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

/** Map sprite KEY string → SPRITE_SIZES key (inverse of SPRITE_KEYS). */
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
