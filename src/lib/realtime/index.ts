import type { JadeConnection } from "./JadeConnection";
import { LocalConnection } from "./LocalConnection";
import { SocketConnection } from "./SocketConnection";

export type { JadeConnection } from "./JadeConnection";

/** How a room is played: against real people online, or solo vs AI bots. */
export type ConnectionMode = "online" | "local";

/**
 * Single place the app builds a connection. `online` talks to the Socket.IO
 * server; `local` runs the engine in-browser against bots. Every page depends
 * only on the returned {@link JadeConnection}, so neither cares which it got.
 */
export function createConnection(roomId: string, mode: ConnectionMode): JadeConnection {
  return mode === "local"
    ? new LocalConnection(roomId)
    : new SocketConnection(roomId);
}

const NAME_KEY = "jade:name";

/** Remember the player's display name across sessions for a smoother rejoin. */
export function loadPlayerName(): string {
  try {
    return localStorage.getItem(NAME_KEY) ?? "";
  } catch {
    return "";
  }
}

export function savePlayerName(name: string): void {
  try {
    localStorage.setItem(NAME_KEY, name);
  } catch {
    /* storage unavailable (private mode) — non-fatal */
  }
}
