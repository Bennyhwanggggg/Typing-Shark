/**
 * Biomechanical & orthographic word difficulty scorer (`wordDifficulty.ts`).
 *
 * Pure, deterministic, framework-free scoring used by `LevelRepository` to order
 * candidate words within each length bucket from gentle beginner flow (`T1`)
 * through moderate patterns (`T2`) to complex abyssal vocabulary (`T3`).
 */

export type WordTier = 'T1' | 'T2' | 'T3';

export interface WordComplexityBreakdown {
  lengthScore: number;
  keyRarityScore: number;
  sameFingerScore: number;
  consonantClusterScore: number;
  doubleLetterScore: number;
  awkwardPatternScore: number;
  alternationDiscount: number;
  total: number;
}

const CORE_HOME_LETTERS = new Set([
  'e', 'a', 'r', 'i', 'o', 't', 'n', 's', 'l', 'c', 'u', 'd',
]);

const RARE_TRICKY_LETTERS = new Set(['j', 'x', 'q', 'z']);

const LEFT_HAND_KEYS = new Set([
  'q', 'w', 'e', 'r', 't',
  'a', 's', 'd', 'f', 'g',
  'z', 'x', 'c', 'v', 'b',
]);

const VOWELS = new Set(['a', 'e', 'i', 'o', 'u', 'y']);

/**
 * Common same-finger QWERTY bigrams (adjacent reaches on the same finger that
 * slow down touch-typing cadence).
 */
const SAME_FINGER_BIGRAMS = new Set([
  'de', 'ed', 'ce', 'ec', 'lo', 'ol', 'sw', 'ws',
  'fr', 'rf', 'gt', 'tg', 'ft', 'tf', 'br', 'rb',
  'vr', 'rv', 'gr', 'rg', 'ju', 'uj', 'ki', 'ik',
  'mu', 'um', 'hy', 'yh', 'ny', 'yn', 'my', 'ym',
  'jy', 'yj', 'az', 'za', 'sx', 'xs', 'dc', 'cd',
]);

/**
 * Everyday oceanic & high-familiarity 3–4 letter words prioritized at the front
 * of Zone 1 (`T1`) so Levels 1–5 never surface obscure dictionary scraps.
 */
const BEGINNER_FRIENDLY_SHORTS = new Set([
  // 3-char oceanic & everyday words
  'sea', 'fin', 'oar', 'bay', 'rod', 'eel', 'net', 'bow', 'ray', 'jet',
  'tug', 'pod', 'fog', 'hop', 'hug', 'jam', 'jar', 'jaw', 'jug', 'kit',
  'lab', 'lap', 'log', 'lot', 'low', 'mud', 'mug', 'nap', 'nod', 'nut',
  'oak', 'oat', 'owl', 'paw', 'pay', 'peg', 'pen', 'pet', 'rag', 'ram',
  'ran', 'rap', 'rat', 'rib', 'row', 'rub', 'rug', 'run', 'sum', 'sun',
  'tab', 'tan', 'tap', 'tar', 'tip', 'top', 'tow', 'toy', 'try', 'tub',
  'van', 'web', 'win', 'zap', 'zoo', 'ace', 'age', 'aid', 'aim', 'air',
  'arm', 'art', 'ash', 'bag', 'bar', 'bat', 'bed', 'bee', 'big', 'bit',
  'bug', 'bun', 'bus', 'cab', 'can', 'cap', 'car', 'cat', 'cod', 'cot',
  'cub', 'cup', 'cut', 'dam', 'den', 'dew', 'dig', 'dim', 'dip', 'dot',
  'ear', 'egg', 'elk', 'elm', 'end', 'era', 'eye', 'fan', 'far', 'fed',
  'few', 'fig', 'fit', 'fix', 'fly', 'fun', 'fur', 'gap', 'gas', 'gem',
  'gum', 'gym', 'hat', 'hay', 'hen', 'hit', 'hot',
  // 4-char oceanic & everyday words
  'swim', 'fish', 'dive', 'wave', 'kelp', 'reef', 'salt', 'surf', 'tide', 'tuna',
  'crab', 'gill', 'sand', 'foam', 'seal', 'wake', 'hull', 'mast', 'sail', 'calm',
  'deep', 'blue', 'cave', 'clam', 'cord', 'cove', 'crew', 'curl', 'dart', 'deck',
  'dock', 'dune', 'dusk', 'fang', 'flap', 'flat', 'flip', 'flow', 'frog', 'gale',
  'glow', 'gull', 'gust', 'haul', 'haze', 'helm', 'hide', 'hike', 'hook', 'isle',
  'keel', 'knot', 'lace', 'lake', 'lamp', 'leap', 'line', 'link', 'lock', 'loft',
  'loop', 'lure', 'mist', 'neck', 'nook', 'orca', 'pack', 'pail', 'pair', 'pale',
  'palm', 'park', 'pass', 'path', 'peak', 'peel', 'pike', 'pile', 'pine', 'pink',
  'plot', 'plum', 'pond', 'pool', 'puff', 'pull', 'pump', 'rack', 'rain', 'ramp',
  'reel', 'ring', 'rise', 'rock', 'roll', 'rope', 'rush', 'rust', 'sale', 'save',
  'scan', 'sink', 'skip', 'slip', 'slow', 'snap', 'soak', 'sole', 'sort', 'span',
  'spin', 'spot', 'stem', 'step', 'stir', 'stop', 'swan', 'swap', 'sway', 'tame',
  'task', 'team', 'test', 'thaw', 'thin', 'tilt', 'time', 'toss', 'trap', 'trim',
  'trip', 'tusk', 'vast', 'vent', 'vest', 'wade', 'ward', 'warm', 'wash', 'weed',
  'wild', 'wind', 'wing', 'wise', 'wish', 'worm', 'wrap', 'wren', 'year', 'zone',
  'zoom', 'bait', 'bank', 'bell', 'bolt', 'bond', 'boom', 'brew', 'brim', 'camp',
  'carp', 'cast', 'chat', 'chop', 'clap', 'club', 'coil', 'colt', 'comb', 'cone',
  'cook', 'cool', 'corn', 'cost', 'crop', 'crow', 'curb', 'damp', 'dash', 'data',
  'date', 'deal', 'dear', 'desk', 'dial', 'dirt', 'disk', 'down', 'draw', 'drip',
  'drop', 'drum', 'dump', 'even', 'exam', 'fact', 'fair', 'fall', 'fame', 'farm',
  'fast', 'feat', 'feel', 'fell', 'felt', 'fern', 'file', 'film', 'firm', 'fist',
  'flag', 'fold', 'fond', 'font', 'food', 'foot', 'ford', 'fork', 'form', 'fort',
  'free', 'fund', 'fuse', 'gain', 'gate', 'gave', 'gaze', 'gift', 'give', 'glad',
  'glen', 'gown', 'grab', 'gram', 'grin', 'grip', 'grit', 'grow', 'hail', 'half',
  'hall', 'halt', 'hand', 'hang', 'hard', 'harp', 'heal', 'heap', 'hear', 'heat',
  'heel', 'herd', 'hill', 'hint', 'hire', 'hold', 'home', 'horn', 'hose', 'host',
  'hour', 'hunt',
]);

/**
 * Uncommon / archaic short words pushed toward `T3` within the SHORT bucket so
 * early warm-up levels never surface awkward trigrams.
 */
const ARCHAIC_OR_AWKWARD_SHORTS = new Set([
  'gnu', 'ohm', 'urn', 'pew', 'sty', 'ado', 'aft', 'aye', 'bog', 'bot',
  'cog', 'dab', 'dub', 'ewe', 'fad', 'fib', 'foe', 'hag', 'hex', 'hob',
  'imp', 'jag', 'jot', 'jut', 'lop', 'lug', 'maw', 'mob', 'mod', 'nab',
  'nag', 'nib', 'nil', 'nip', 'nit', 'nob', 'nun', 'orb', 'ply', 'pry',
  'pub', 'pug', 'pun', 'pus', 'rut', 'sag', 'sob', 'sod', 'sop', 'sow',
  'sue', 'sup', 'tat', 'tog', 'tot', 'via', 'vie', 'vim', 'vow', 'wok',
  'woo', 'yak', 'yam', 'yap', 'yaw', 'yen', 'yew', 'yip', 'yon', 'zit',
  'clew', 'jibe', 'scud', 'sump', 'weft', 'writ', 'yawl', 'berm', 'bole',
  'brad', 'cant', 'daub', 'dour', 'gird', 'glut', 'goad', 'alga', 'eddy',
]);

/** Compute detailed biomechanical & orthographic complexity breakdown for `word`. */
export function scoreWordComplexityBreakdown(rawWord: string): WordComplexityBreakdown {
  const word = rawWord.toLowerCase();
  const len = word.length;
  if (len === 0) {
    return {
      lengthScore: 0,
      keyRarityScore: 0,
      sameFingerScore: 0,
      consonantClusterScore: 0,
      doubleLetterScore: 0,
      awkwardPatternScore: 0,
      alternationDiscount: 0,
      total: 0,
    };
  }

  const lengthScore = 5.5 * Math.max(0, len - 3);

  let keyRarityScore = 0;
  for (let i = 0; i < len; i++) {
    const ch = word[i];
    if (CORE_HOME_LETTERS.has(ch)) {
      keyRarityScore += 0;
    } else if (RARE_TRICKY_LETTERS.has(ch)) {
      keyRarityScore += 4.5;
    } else {
      keyRarityScore += 1.4;
    }
  }

  let sameFingerCount = 0;
  let doubleLetterCount = 0;
  let handTransitions = 0;
  for (let i = 0; i < len - 1; i++) {
    const a = word[i];
    const b = word[i + 1];
    const bigram = a + b;
    if (SAME_FINGER_BIGRAMS.has(bigram)) {
      sameFingerCount++;
    }
    if (a === b) {
      doubleLetterCount++;
    }
    if (LEFT_HAND_KEYS.has(a) !== LEFT_HAND_KEYS.has(b)) {
      handTransitions++;
    }
  }

  let consonantRun = 0;
  let consonantClusters = 0;
  for (let i = 0; i < len; i++) {
    if (!VOWELS.has(word[i])) {
      consonantRun++;
      if (consonantRun === 3) {
        consonantClusters += 1;
      } else if (consonantRun >= 4) {
        consonantClusters += 1.5;
      }
    } else {
      consonantRun = 0;
    }
  }

  const sameFingerScore = 3.0 * sameFingerCount;
  const consonantClusterScore = 3.5 * consonantClusters;
  const doubleLetterScore = 2.0 * doubleLetterCount;

  let awkwardPatternScore = 0;
  if (len <= 4) {
    if (ARCHAIC_OR_AWKWARD_SHORTS.has(word)) {
      awkwardPatternScore += 14.0;
    } else if (!BEGINNER_FRIENDLY_SHORTS.has(word)) {
      awkwardPatternScore += 3.5;
    }
  }
  if (/^(kn|gn|wr|ps|pt|pn|rh|mn)/.test(word) || /(gm|mb|mn|bt)$/.test(word)) {
    awkwardPatternScore += 4.0;
  }

  const alternationRatio = len > 1 ? handTransitions / (len - 1) : 0;
  const alternationDiscount = 2.0 * alternationRatio;

  const rawTotal =
    lengthScore +
    keyRarityScore +
    sameFingerScore +
    consonantClusterScore +
    doubleLetterScore +
    awkwardPatternScore -
    alternationDiscount;

  const total = Number(Math.max(0, rawTotal).toFixed(4));

  return {
    lengthScore: Number(lengthScore.toFixed(4)),
    keyRarityScore: Number(keyRarityScore.toFixed(4)),
    sameFingerScore: Number(sameFingerScore.toFixed(4)),
    consonantClusterScore: Number(consonantClusterScore.toFixed(4)),
    doubleLetterScore: Number(doubleLetterScore.toFixed(4)),
    awkwardPatternScore: Number(awkwardPatternScore.toFixed(4)),
    alternationDiscount: Number(alternationDiscount.toFixed(4)),
    total,
  };
}

/** Deterministic biomechanical + orthographic complexity score (>= 0). */
export function scoreWordComplexity(word: string): number {
  return scoreWordComplexityBreakdown(word).total;
}

/**
 * Deterministic comparator ordering words from lowest complexity (`T1`) to
 * highest complexity (`T3`), breaking ties by length then code-point order.
 */
export function compareByComplexity(a: string, b: string): number {
  const diff = scoreWordComplexity(a) - scoreWordComplexity(b);
  if (diff !== 0) return diff;
  if (a.length !== b.length) return a.length - b.length;
  return a < b ? -1 : a > b ? 1 : 0;
}

/**
 * Partition `words` deterministically into three equal-ish complexity tertiles:
 * - `T1`: gentlest third (high-frequency home keys, smooth hand alternation)
 * - `T2`: middle third (moderate reach, 1 cluster/double)
 * - `T3`: toughest third (longer/rarer letters, consonant clusters, tricky bigrams)
 */
export function partitionIntoTertiles(words: readonly string[]): {
  T1: string[];
  T2: string[];
  T3: string[];
} {
  const sorted = [...words].sort(compareByComplexity);
  const n = sorted.length;
  const cut1 = Math.ceil(n / 3);
  const cut2 = Math.ceil((2 * n) / 3);
  return {
    T1: sorted.slice(0, cut1),
    T2: sorted.slice(cut1, cut2),
    T3: sorted.slice(cut2),
  };
}

/**Classify an individual word into global campaign difficulty tier (`T1` / `T2` / `T3`). */
export function classifyWordTier(word: string): WordTier {
  const c = scoreWordComplexity(word);
  if (word.length <= 6 && c < 18) return 'T1';
  if (word.length <= 9 && c < 36) return 'T2';
  return 'T3';
}

/** Mean character length across a word list (`0` when empty). */
export function meanWordLength(words: readonly string[]): number {
  if (words.length === 0) return 0;
  let sum = 0;
  for (const w of words) sum += w.length;
  return sum / words.length;
}

/** Maximum character length across a word list (`0` when empty). */
export function maxWordLength(words: readonly string[]): number {
  if (words.length === 0) return 0;
  let max = 0;
  for (const w of words) {
    if (w.length > max) max = w.length;
  }
  return max;
}

/** Mean biomechanical complexity across a word list (`0` when empty). */
export function meanWordComplexity(words: readonly string[]): number {
  if (words.length === 0) return 0;
  let sum = 0;
  for (const w of words) sum += scoreWordComplexity(w);
  return sum / words.length;
}

/**
 * Ratio in `[0, 1]` of adjacent character pairs typed by alternating left/right
 * hands on a standard QWERTY layout. Used to prioritize smooth high-cadence
 * words (`>= 0.65`) for fast Barracuda Stealth Ambush sprints.
 */
export function handAlternationRatio(rawWord: string): number {
  const word = rawWord.toLowerCase();
  if (word.length <= 1) return 0;
  let transitions = 0;
  for (let i = 0; i < word.length - 1; i++) {
    if (LEFT_HAND_KEYS.has(word[i]) !== LEFT_HAND_KEYS.has(word[i + 1])) {
      transitions++;
    }
  }
  return transitions / (word.length - 1);
}
