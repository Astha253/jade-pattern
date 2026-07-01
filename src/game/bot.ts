/**
 * Simple heuristic AI for Jade. Good enough to make solo play feel alive without
 * pretending to be a strong opponent. Pure: picks a card id from the current
 * player's legal moves given the public state.
 */
import { legalMoves } from "./engine";
import type { Card, GameState } from "./types";

/**
 * Choose a card for the player whose turn it is. Priorities:
 *  1. Finish the loop this turn if possible.
 *  2. Land on (bump) an opponent — the bigger the setback inflicted, the better.
 *  3. Otherwise advance as far as possible.
 * Returns null if there is no legal move (shouldn't happen mid-game).
 */
export function chooseBotMove(state: GameState): string | null {
  const playerId = state.currentTurn;
  const cards = legalMoves(state, playerId);
  if (cards.length === 0) return null;

  const me = state.players.find((p) => p.id === playerId);
  if (!me) return null;

  let best: Card | null = null;
  let bestScore = -Infinity;

  for (const card of cards) {
    const newProgress = me.progress + card.value;
    const toTile = (me.position + card.value) % state.ringSize;
    let score = card.value; // baseline: advancement.

    if (newProgress >= state.ringSize) {
      score += 1000; // finishing is always best.
    } else {
      for (const other of state.players) {
        if (other.id === me.id || other.finished) continue;
        if (other.position === toTile) {
          // Bumping is great; bumping someone who was far along is greater.
          score += 50 + other.progress * 2;
        }
      }
    }

    if (score > bestScore) {
      bestScore = score;
      best = card;
    }
  }

  return (best ?? cards[0]).id;
}
