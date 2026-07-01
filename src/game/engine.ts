/**
 * Pure, deterministic Jade game engine.
 *
 * Everything here is a pure function of (state, action) → new state. There is no
 * I/O, randomness comes only from the seeded RNG carried in the state, and no
 * function mutates its argument — callers always use the returned state. The
 * server treats this as the single source of truth; the client reuses it for
 * local / vs-bot play.
 */
import {
  COLOR_META,
  HAND_SIZE,
  MAX_PLAYERS,
  MIN_PLAYERS,
  RING_SIZE,
  START_TILES,
} from "./config";
import { createRng, type RngState, shuffle } from "./rng";
import type {
  Card,
  GamePlayer,
  GameState,
  JadeColor,
  MoveResult,
  PlayerView,
} from "./types";

export interface SeatInput {
  id: string;
  name: string;
  color: JadeColor;
  isBot?: boolean;
}

let cardCounter = 0;
function makeCard(value: 1 | 2): Card {
  return { id: `c${(cardCounter++).toString(36)}`, value };
}

/** A balanced draw pile: equal 1s and 2s, sized to comfortably outlast a game. */
function buildDeck(rng: RngState): Card[] {
  const cards: Card[] = [];
  for (let i = 0; i < 40; i++) {
    cards.push(makeCard(1));
    cards.push(makeCard(2));
  }
  return shuffle(rng, cards);
}

/** Draw one card, reshuffling a fresh deck in place when the pile runs dry. */
function draw(state: GameState): Card {
  if (state.deck.length === 0) {
    state.deck = buildDeck(state.rng);
  }
  return state.deck.pop()!;
}

export class GameError extends Error {}

/**
 * Create a fresh game from a list of seated players. Seats must have 2–5 unique
 * colours. The first player in `seats` takes the first turn.
 */
export function createGame(seats: SeatInput[], seed?: number): GameState {
  if (seats.length < MIN_PLAYERS || seats.length > MAX_PLAYERS) {
    throw new GameError(
      `Jade needs ${MIN_PLAYERS}–${MAX_PLAYERS} players (got ${seats.length}).`,
    );
  }
  const colors = new Set(seats.map((s) => s.color));
  if (colors.size !== seats.length) {
    throw new GameError("Every player must pick a different jade colour.");
  }

  const rng = createRng(seed);
  const state: GameState = {
    ringSize: RING_SIZE,
    startTiles: { ...START_TILES },
    players: [],
    turnOrder: seats.map((s) => s.id),
    currentTurn: seats[0].id,
    status: "playing",
    finishedOrder: [],
    lastMove: null,
    turnNumber: 1,
    rng,
    deck: buildDeck(rng),
  };

  state.players = seats.map((seat) => {
    const startTile = START_TILES[seat.color];
    const player: GamePlayer = {
      id: seat.id,
      name: seat.name,
      color: seat.color,
      startTile,
      position: startTile,
      progress: 0,
      finished: false,
      rank: null,
      hand: [],
      isBot: seat.isBot ?? false,
      connected: true,
    };
    return player;
  });

  // Deal opening hands.
  for (const player of state.players) {
    for (let i = 0; i < HAND_SIZE; i++) player.hand.push(draw(state));
  }

  return state;
}

function activePlayers(state: GameState): GamePlayer[] {
  return state.players.filter((p) => !p.finished);
}

/** Id of the next player who still has a loop to finish, after `fromId`. */
function nextActiveTurn(state: GameState, fromId: string): string | null {
  const order = state.turnOrder;
  const start = order.indexOf(fromId);
  for (let step = 1; step <= order.length; step++) {
    const candidate = order[(start + step) % order.length];
    const player = state.players.find((p) => p.id === candidate);
    if (player && !player.finished) return candidate;
  }
  return null;
}

/**
 * Cards the given player may legally play this turn. With the current rules
 * every card in hand is always playable (you finish by reaching or passing your
 * start, so there is never an "overshoot" that blocks a move).
 */
export function legalMoves(state: GameState, playerId: string): Card[] {
  if (state.status !== "playing" || state.currentTurn !== playerId) return [];
  const player = state.players.find((p) => p.id === playerId);
  if (!player || player.finished) return [];
  return player.hand.slice();
}

/**
 * Apply a card play. Validates turn + card ownership, advances the piece,
 * resolves bumps, deals a replacement card, and passes the turn. Returns the new
 * state (the input is never mutated).
 */
export function applyMove(
  state: GameState,
  playerId: string,
  cardId: string,
): GameState {
  if (state.status !== "playing") throw new GameError("The game is over.");
  if (state.currentTurn !== playerId)
    throw new GameError("It is not your turn.");

  const next = cloneState(state);
  const player = next.players.find((p) => p.id === playerId);
  if (!player) throw new GameError("Unknown player.");
  if (player.finished) throw new GameError("Your piece has already finished.");

  const cardIndex = player.hand.findIndex((c) => c.id === cardId);
  if (cardIndex === -1) throw new GameError("That card is not in your hand.");
  const card = player.hand[cardIndex];

  const fromTile = player.position;
  const toTile = (player.position + card.value) % next.ringSize;
  player.position = toTile;
  player.progress += card.value;

  const result: MoveResult = {
    playerId,
    cardValue: card.value,
    fromTile,
    toTile,
    bumped: [],
    finished: false,
    rank: null,
  };

  // Did this complete a full loop? (Reaching OR passing the start tile.)
  if (player.progress >= next.ringSize) {
    player.finished = true;
    player.position = -1; // leaves the board
    next.finishedOrder.push(player.id);
    player.rank = next.finishedOrder.length;
    result.finished = true;
    result.rank = player.rank;
  } else {
    // Bump every opponent piece sitting on the tile we landed on.
    for (const other of next.players) {
      if (other.id === player.id || other.finished) continue;
      if (other.position === toTile) {
        other.position = other.startTile;
        other.progress = 0;
        result.bumped.push(other.id);
      }
    }
  }

  // Replace the played card.
  player.hand.splice(cardIndex, 1);
  player.hand.push(draw(next));

  next.lastMove = result;

  // If only one player is left unfinished, they take the final rank and the
  // game ends — no point racing alone.
  const remaining = activePlayers(next);
  if (remaining.length <= 1) {
    if (remaining.length === 1) {
      const last = remaining[0];
      last.finished = true;
      last.position = -1;
      next.finishedOrder.push(last.id);
      last.rank = next.finishedOrder.length;
    }
    next.status = "finished";
    return next;
  }

  // Pass the turn to the next still-racing player.
  const upcoming = nextActiveTurn(next, playerId);
  if (upcoming) {
    next.currentTurn = upcoming;
    next.turnNumber += 1;
  } else {
    next.status = "finished";
  }

  return next;
}

/** Deep-ish clone sufficient for the engine's plain-data state. */
function cloneState(state: GameState): GameState {
  return {
    ...state,
    startTiles: { ...state.startTiles },
    players: state.players.map((p) => ({ ...p, hand: p.hand.map((c) => ({ ...c })) })),
    turnOrder: state.turnOrder.slice(),
    finishedOrder: state.finishedOrder.slice(),
    lastMove: state.lastMove ? { ...state.lastMove, bumped: state.lastMove.bumped.slice() } : null,
    rng: { ...state.rng },
    deck: state.deck.map((c) => ({ ...c })),
  };
}

/**
 * Project the authoritative state for one viewer: strip the deck and every other
 * player's hand so a client can never see hidden information.
 */
export function viewFor(state: GameState, viewerId: string): PlayerView {
  const me = state.players.find((p) => p.id === viewerId);
  const { deck, ...rest } = state;
  return {
    state: {
      ...rest,
      deckCount: deck.length,
      players: state.players.map((p) =>
        p.id === viewerId ? p : { ...p, hand: [] },
      ),
    },
    hand: me ? me.hand.map((c) => ({ ...c })) : [],
    yourTurn: state.currentTurn === viewerId && state.status === "playing",
    viewerId,
  };
}

/** Human-readable colour label, for logs and the UI. */
export function colorLabel(color: JadeColor): string {
  return COLOR_META[color].label;
}
