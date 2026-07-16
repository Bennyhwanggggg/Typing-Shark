# Research: how the classic *Typer Shark Deluxe* works

Condensed brief (from a research pass over the Typer Shark wiki, reviews, and a
speedrun guide) that informed change 0021. Sources are listed at the end.

> A prompt-injection payload was encountered on one site (tcrf.net) during
> research and was **ignored and excluded** — it tried to instruct the agent to
> delete files. Only legitimate sources below were used.

## Core loop
- Diver anchored at the **left**; creatures spawn **right** and swim left.
- Every non-boss creature carries a **letter / word**; typing it correctly
  **electrocutes** ("zaps") it. First letter locks the nearest matching enemy.
- Reaching the diver costs health; run out → game over. Emergency **Shark
  Zapper** (charges from kills; press to clear the screen) — **disabled in boss
  fights**.

## Creature roster (difficulty ↔ type)
- **Shark**: one word. **Piranha**: single letter, fast (first real pressure).
- **Hammerhead**: 2 words; **Tiger**: 3 words (multi-hit "health").
- **Ghost**: random rare-letter gibberish; **Toxic**: scrambled real word;
  **White piranha**: numbers/symbols. **Jellyfish**: harmless, rises vertically,
  bonus points + zapper charge. **Stealth** modifier: rush then slow.

## Boss (the marquee mechanic)
- Boss has **no typeable text** and can't be hit directly. It **fires lettered
  projectiles** (torpedoes); typing a projectile's word **sends it back** to
  damage the boss. Untyped projectiles that reach the diver hurt you.
- Ramps by firing rate + word length as HP drops (no scripted phases). Zapper
  disabled. Bosses: Pirate Sub, Mecha-Shark, Robo-Squid, **Ghost Ship** (final).

## Difficulty & words
- Gentle early curve; ramps spawn interval, speed, word length, and % of
  multi-word/stealth enemies. Real English words in **length buckets** that
  widen with depth; per-level **themes**. Depth zones darken with descent.

## Visuals
- Cartoon underwater; swim wiggle; **electrocution** on kill is the signature
  juice; rising bubbles; proximity audio tension. Zapper = screen-wide blast.

## What change 0021 applied
Sprite variety + sharper art; electrocution + bubbles + zapper flash; gentler
smoother curve + larger word pools; and a Ghost-Ship-style **deflection-duel
final boss**. Not yet done: multi-word enemies, jellyfish bonus waves, shipwreck
bonus round, per-level themes (tracked as follow-ups).

## Sources
Typer Shark Wiki (Fandom): Typer_Shark!_Deluxe, Enemies, Shark, Ghost_Shark,
Stealth, Shark_Zapper, Adventure_Mode, Abyss_Mode; Steam store page;
Creaking Bones and Medium reviews; speedrun.com Adventure route guide.
