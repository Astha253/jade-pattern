/**
 * Wire protocol shared by the Socket.IO server and the browser client. Keeping
 * it in the engine module guarantees both sides speak exactly the same shapes —
 * change an event here and TypeScript flags every caller on both ends.
 */
import type { JadeColor, PlayerView } from "./types";
import { MAX_PLAYERS, MIN_PLAYERS } from "./config";

export { MAX_PLAYERS, MIN_PLAYERS };

/** A player as seen in the lobby (no private game data). */
export interface RoomPlayer {
  id: string;
  name: string;
  color: JadeColor;
  isHost: boolean;
  isReady: boolean;
  connected: boolean;
  isBot: boolean;
}

export type RoomStatus = "lobby" | "in-game" | "finished";

/** Everything a client needs to render the lobby. */
export interface RoomSnapshot {
  id: string;
  status: RoomStatus;
  players: RoomPlayer[];
  hostId: string | null;
  minPlayers: number;
  maxPlayers: number;
}

/** Socket.IO event names. One object so neither side hardcodes strings. */
export const EV = {
  // client → server
  join: "room:join",
  rename: "room:rename",
  setColor: "room:setColor",
  setReady: "room:setReady",
  addBot: "room:addBot",
  removeBot: "room:removeBot",
  start: "room:start",
  play: "game:play",
  leave: "room:leave",
  // server → client
  joined: "room:joined",
  roomState: "room:state",
  gameView: "game:view",
  errorMsg: "room:error",
} as const;

export interface JoinPayload {
  roomId: string;
  name: string;
  /** Stable id from a previous session, to reclaim a seat on reconnect. */
  playerId?: string;
  color?: JadeColor;
}

export interface JoinedAck {
  playerId: string;
  roomId: string;
}

export interface PlayPayload {
  cardId: string;
}

export interface ErrorPayload {
  message: string;
  /** Optional machine-readable code for the client to branch on. */
  code?: "room-full" | "not-host" | "bad-color" | "not-found" | "invalid-move";
}

/** Server → client game update: the per-viewer projection of authoritative state. */
export type GameViewPayload = PlayerView;
