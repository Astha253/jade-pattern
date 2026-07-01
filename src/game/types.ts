/**
 * Core domain types for the Jade game engine.
 *
 * Jade is a card-driven race game in the Ludo / Pachisi family. Each player owns
 * one piece of their chosen jade colour. A piece begins on its colour's start
 * tile and must travel one full loop of the ring (back to its start) to finish.
 * Cards move a piece 1 or 2 steps. Landing on a tile occupied by an opponent
 * bumps that opponent back to its own start. First to finish wins; the rest are
 * ranked runner-up 1, 2, 3…
 *
 * These types are pure data — no DOM, no React, no sockets — so the server can
 * own them authoritatively and the client can reuse them unchanged.
 */

/** The five selectable jade colours. Order here is the canonical seat order. */
export const JADE_COLORS = ["jade", "amber", "rose", "sky", "violet"] as const;
export type JadeColor = (typeof JADE_COLORS)[number];

/** A move card. Value is how many tiles the played piece advances. */
export interface Card {
  id: string;
  value: 1 | 2;
}

export interface GamePlayer {
  id: string;
  name: string;
  color: JadeColor;
  /** Tile index this player started on and must return to to finish. */
  startTile: number;
  /** Current tile index on the ring, or -1 once finished (off the board). */
  position: number;
  /** Steps travelled from the start tile (0…ringSize). ringSize = a full loop. */
  progress: number;
  finished: boolean;
  /** 1 = winner, 2 = runner-up 1, … Assigned in finishing order. null until done. */
  rank: number | null;
  /** This player's private hand of cards. */
  hand: Card[];
  isBot: boolean;
  connected: boolean;
}

export type GameStatus = "playing" | "finished";

/** Records the outcome of a single applied move, for animation + the log. */
export interface MoveResult {
  playerId: string;
  cardValue: 1 | 2;
  fromTile: number;
  toTile: number;
  /** Player ids that were bumped back to their start by this move. */
  bumped: string[];
  /** Set when this move completed the mover's loop. */
  finished: boolean;
  /** Rank assigned if the move finished the player. */
  rank: number | null;
}

export interface GameState {
  /** Number of tiles in the ring (one full loop). */
  ringSize: number;
  /** Tile index each colour starts on, evenly spaced around the ring. */
  startTiles: Record<JadeColor, number>;
  players: GamePlayer[];
  /** Player ids in seating order. */
  turnOrder: string[];
  /** Player id whose turn it currently is. */
  currentTurn: string;
  status: GameStatus;
  /** Ids in the order they completed their loop. */
  finishedOrder: string[];
  /** Most recent move, for the client to animate / log. */
  lastMove: MoveResult | null;
  /** Monotonic turn counter (useful for the UI + reconnects). */
  turnNumber: number;
  /** Seeded RNG state — keeps the engine deterministic & server-authoritative. */
  rng: { seed: number };
  /** Cards waiting to be drawn. Refilled (reshuffled) when empty. */
  deck: Card[];
}

/** Public, per-viewer projection: hides other players' hands. */
export interface PlayerView {
  state: Omit<GameState, "deck"> & { deckCount: number };
  /** The viewing player's own hand (empty for spectators). */
  hand: Card[];
  /** Convenience: is it this viewer's turn? */
  yourTurn: boolean;
  viewerId: string;
}
