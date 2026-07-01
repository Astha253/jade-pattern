/**
 * Tiny deterministic PRNG (mulberry32). The whole engine is seeded so the server
 * is authoritative and reproducible, and so a replay/test produces identical
 * results. Never use Math.random() inside the engine — thread RNG state through.
 */
export interface RngState {
  seed: number;
}

export function createRng(seed?: number): RngState {
  // 32-bit seed; default to a time-based one when not provided.
  const s = (seed ?? Date.now()) >>> 0;
  return { seed: s || 1 };
}

/** Returns a float in [0, 1) and advances the RNG state in place. */
export function nextFloat(rng: RngState): number {
  let t = (rng.seed += 0x6d2b79f5) >>> 0;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/** Integer in [min, max] inclusive. */
export function nextInt(rng: RngState, min: number, max: number): number {
  return min + Math.floor(nextFloat(rng) * (max - min + 1));
}

/** Fisher–Yates shuffle (returns a new array; advances RNG). */
export function shuffle<T>(rng: RngState, input: readonly T[]): T[] {
  const arr = input.slice();
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(nextFloat(rng) * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}
