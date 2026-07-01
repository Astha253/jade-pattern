import type { JadeColor } from "./types";
import { JADE_COLORS } from "./types";

/**
 * Tunable game constants. Kept in one place so the board feel (length, pace,
 * hand size) is easy to adjust without touching engine logic.
 */

/** Tiles in one full loop. 20 tiles → ~10–20 turns per player, casual length. */
export const RING_SIZE = 20;

/** Spacing between the five start tiles, so they sit evenly around the ring. */
export const START_SPACING = RING_SIZE / JADE_COLORS.length; // 4

/** Cards held in hand. Choosing which of these to play is the game's "tactic". */
export const HAND_SIZE = 3;

/** Minimum / maximum players a game supports. */
export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 5;

/** Even spread of start tiles around the ring, keyed by colour. */
export const START_TILES: Record<JadeColor, number> = JADE_COLORS.reduce(
  (acc, color, i) => {
    acc[color] = i * START_SPACING;
    return acc;
  },
  {} as Record<JadeColor, number>,
);

/** Display metadata for each colour (hex + readable label). */
export const COLOR_META: Record<JadeColor, { label: string; hex: string }> = {
  jade: { label: "Jade", hex: "#34d399" },
  amber: { label: "Amber", hex: "#fbbf24" },
  rose: { label: "Rose", hex: "#f472b6" },
  sky: { label: "Sky", hex: "#60a5fa" },
  violet: { label: "Violet", hex: "#a78bfa" },
};
