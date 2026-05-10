/**
 * Word-list helpers — pure functions, no Phaser dependency.
 * An injectable `rng` (defaults to Math.random) makes them deterministically testable.
 */

/** Pick a random word from a non-empty array. */
export function pickWord(words: string[], rng: () => number = Math.random): string {
  return words[Math.floor(rng() * words.length)];
}

/** Pick a random lowercase letter a–z. */
export function pickLetter(rng: () => number = Math.random): string {
  return String.fromCharCode(97 + Math.floor(rng() * 26));
}
