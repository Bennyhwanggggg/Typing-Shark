/**
 * SVG sprite builders — each returns a `data:image/svg+xml;utf8,...` data URL.
 * All SVGs use a fixed viewBox matching the pixel size so Phaser scales correctly.
 *
 * Sizes: diver 64×40, sharks 96×40, piranha 28×16, jellyfish 36×40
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

/** Diver — 64×40  (#3a8fc7 suit, flesh face, black mask & flippers) */
export function diverSvg(): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 40" width="64" height="40">
    <!-- Body/suit -->
    <ellipse cx="30" cy="22" rx="14" ry="10" fill="#3a8fc7" stroke="#1a5f8f" stroke-width="1"/>
    <!-- Head -->
    <circle cx="30" cy="12" r="8" fill="#f5c5a0"/>
    <!-- Mask -->
    <ellipse cx="30" cy="13" rx="6" ry="4" fill="#111" stroke="#555" stroke-width="1"/>
    <!-- Tank -->
    <rect x="42" y="14" width="8" height="16" rx="3" fill="#aaa" stroke="#888" stroke-width="1"/>
    <!-- Left flipper -->
    <ellipse cx="14" cy="32" rx="8" ry="4" fill="#111" transform="rotate(-20,14,32)"/>
    <!-- Right flipper -->
    <ellipse cx="20" cy="36" rx="8" ry="4" fill="#111" transform="rotate(10,20,36)"/>
    <!-- Arm with harpoon -->
    <line x1="44" y1="22" x2="62" y2="20" stroke="#3a8fc7" stroke-width="3" stroke-linecap="round"/>
    <!-- Harpoon tip -->
    <polygon points="62,20 58,17 58,23" fill="#ddd"/>
  </svg>`;
  return enc(svg);
}

/** Great White Shark — 96×40  (#5a7a8c body, white belly, red gills) */
export function sharkGreatWhiteSvg(): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 40" width="96" height="40">
    <!-- Body -->
    <ellipse cx="48" cy="22" rx="44" ry="14" fill="#5a7a8c"/>
    <!-- Belly -->
    <ellipse cx="48" cy="26" rx="36" ry="8" fill="#e8e8e8"/>
    <!-- Tail -->
    <polygon points="4,22 16,10 16,34" fill="#4a6a7c"/>
    <!-- Dorsal fin -->
    <polygon points="48,8 58,22 38,22" fill="#4a6a7c"/>
    <!-- Pectoral fin -->
    <polygon points="52,24 66,32 52,30" fill="#4a6a7c"/>
    <!-- Gills -->
    <line x1="70" y1="16" x2="68" y2="28" stroke="#c0302a" stroke-width="1.5"/>
    <line x1="75" y1="15" x2="73" y2="27" stroke="#c0302a" stroke-width="1.5"/>
    <!-- Eye -->
    <circle cx="82" cy="20" r="3" fill="#111"/>
    <circle cx="83" cy="19" r="1" fill="#fff"/>
    <!-- Mouth -->
    <path d="M86 24 Q90 27 94 24" stroke="#fff" stroke-width="1.5" fill="none"/>
  </svg>`;
  return enc(svg);
}

/** Hammerhead Shark — 96×40  (#6c7a8c body, distinctive T-head) */
export function sharkHammerheadSvg(): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 40" width="96" height="40">
    <!-- Body -->
    <ellipse cx="46" cy="22" rx="42" ry="13" fill="#6c7a8c"/>
    <!-- Belly -->
    <ellipse cx="46" cy="26" rx="34" ry="7" fill="#d0d8e0"/>
    <!-- Tail -->
    <polygon points="4,22 16,10 16,34" fill="#5a6a7c"/>
    <!-- Dorsal fin -->
    <polygon points="46,9 56,22 36,22" fill="#5a6a7c"/>
    <!-- Pectoral fin -->
    <polygon points="50,24 64,32 50,30" fill="#5a6a7c"/>
    <!-- Hammer head (T-shape) -->
    <rect x="82" y="12" width="12" height="16" rx="5" fill="#6c7a8c" stroke="#5a6a7c" stroke-width="1"/>
    <!-- Eyes on hammer ends -->
    <circle cx="84" cy="14" r="2.5" fill="#111"/>
    <circle cx="84.8" cy="13.2" r="0.8" fill="#fff"/>
    <circle cx="84" cy="26" r="2.5" fill="#111"/>
    <circle cx="84.8" cy="25.2" r="0.8" fill="#fff"/>
    <!-- Gills -->
    <line x1="74" y1="17" x2="72" y2="27" stroke="#8aabb0" stroke-width="1.5"/>
    <line x1="79" y1="16" x2="77" y2="26" stroke="#8aabb0" stroke-width="1.5"/>
    <!-- Mouth -->
    <path d="M88 22 Q92 25 96 22" stroke="#fff" stroke-width="1.5" fill="none"/>
  </svg>`;
  return enc(svg);
}

/** Tiger Shark — 96×40  (#7a6a4a body, dark vertical stripes) */
export function sharkTigerSvg(): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 40" width="96" height="40">
    <!-- Body -->
    <ellipse cx="48" cy="22" rx="44" ry="14" fill="#7a6a4a"/>
    <!-- Belly -->
    <ellipse cx="48" cy="26" rx="36" ry="8" fill="#d4c8a8"/>
    <!-- Tail -->
    <polygon points="4,22 16,10 16,34" fill="#5a4a2a"/>
    <!-- Dorsal fin -->
    <polygon points="48,8 58,22 38,22" fill="#5a4a2a"/>
    <!-- Pectoral fin -->
    <polygon points="52,24 66,32 52,30" fill="#5a4a2a"/>
    <!-- Tiger stripes -->
    <line x1="56" y1="10" x2="54" y2="34" stroke="#3a2a0a" stroke-width="3" stroke-opacity="0.7"/>
    <line x1="64" y1="10" x2="62" y2="34" stroke="#3a2a0a" stroke-width="3" stroke-opacity="0.7"/>
    <line x1="72" y1="11" x2="70" y2="33" stroke="#3a2a0a" stroke-width="3" stroke-opacity="0.7"/>
    <!-- Gills -->
    <line x1="70" y1="16" x2="68" y2="28" stroke="#6a5a3a" stroke-width="1.5"/>
    <line x1="75" y1="15" x2="73" y2="27" stroke="#6a5a3a" stroke-width="1.5"/>
    <!-- Eye -->
    <circle cx="82" cy="20" r="3" fill="#111"/>
    <circle cx="83" cy="19" r="1" fill="#fff"/>
    <!-- Mouth -->
    <path d="M86 24 Q90 27 94 24" stroke="#fff" stroke-width="1.5" fill="none"/>
  </svg>`;
  return enc(svg);
}

/** Piranha — 28×16  (#a64626 red body, yellow eye) */
export function piranhaSvg(): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 16" width="28" height="16">
    <!-- Body -->
    <ellipse cx="14" cy="9" rx="12" ry="6" fill="#a64626"/>
    <!-- Belly -->
    <ellipse cx="14" cy="11" rx="8" ry="3.5" fill="#d4745a"/>
    <!-- Tail -->
    <polygon points="2,9 8,4 8,14" fill="#8a3010"/>
    <!-- Dorsal fin -->
    <polygon points="14,3 18,9 10,9" fill="#8a3010"/>
    <!-- Eye -->
    <circle cx="21" cy="8" r="2.5" fill="#f0c000"/>
    <circle cx="21" cy="8" r="1.2" fill="#111"/>
    <!-- Teeth -->
    <polygon points="23,10 25,12 27,10" fill="#fff"/>
    <polygon points="24,10 26,13 28,10" fill="#fff"/>
  </svg>`;
  return enc(svg);
}

/** Jellyfish — 36×40  (#c490d1 dome, #d8a6e6 tentacles) */
export function jellyfishSvg(): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 36 40" width="36" height="40">
    <!-- Dome -->
    <ellipse cx="18" cy="16" rx="16" ry="14" fill="#c490d1" opacity="0.85"/>
    <!-- Inner dome highlight -->
    <ellipse cx="18" cy="14" rx="10" ry="8" fill="#d8a6e6" opacity="0.5"/>
    <!-- Tentacles -->
    <path d="M8 28 Q6 34 8 40" stroke="#d8a6e6" stroke-width="2" fill="none" stroke-linecap="round"/>
    <path d="M13 30 Q11 36 13 40" stroke="#d8a6e6" stroke-width="2" fill="none" stroke-linecap="round"/>
    <path d="M18 31 Q18 36 18 40" stroke="#d8a6e6" stroke-width="2" fill="none" stroke-linecap="round"/>
    <path d="M23 30 Q25 36 23 40" stroke="#d8a6e6" stroke-width="2" fill="none" stroke-linecap="round"/>
    <path d="M28 28 Q30 34 28 40" stroke="#d8a6e6" stroke-width="2" fill="none" stroke-linecap="round"/>
    <!-- Eyes -->
    <circle cx="13" cy="14" r="2" fill="#7a40a0" opacity="0.8"/>
    <circle cx="23" cy="14" r="2" fill="#7a40a0" opacity="0.8"/>
    <!-- Smile -->
    <path d="M13 20 Q18 24 23 20" stroke="#7a40a0" stroke-width="1.5" fill="none" opacity="0.8"/>
  </svg>`;
  return enc(svg);
}

/** Stable key strings for all sprites. */
export const SPRITE_KEYS = {
  diver: 'diver',
  greatWhite: 'shark_great_white',
  hammerhead: 'shark_hammerhead',
  tiger: 'shark_tiger',
  piranha: 'piranha',
  jellyfish: 'jellyfish',
} as const;

export type SpriteKey = typeof SPRITE_KEYS[keyof typeof SPRITE_KEYS];

/** Pixel dimensions for each sprite — use these at call sites, never hard-code. */
export const SPRITE_SIZES: Record<keyof typeof SPRITE_KEYS, { w: number; h: number }> = {
  diver:      { w: 64, h: 40 },
  greatWhite: { w: 96, h: 40 },
  hammerhead: { w: 96, h: 40 },
  tiger:      { w: 96, h: 40 },
  piranha:    { w: 28, h: 16 },
  jellyfish:  { w: 36, h: 40 },
};
