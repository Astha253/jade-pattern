import type { JadeColor, PlayerView, RoomSnapshot } from "../../game";

/**
 * The single contract the UI talks to for both lobby and gameplay. It is
 * transport-agnostic: `SocketConnection` drives a real online game over
 * Socket.IO, while `LocalConnection` runs the engine in-browser against AI bots
 * for instant solo play. Pages depend only on this interface.
 */
export interface JadeConnection {
  readonly roomId: string;
  /** True for the in-browser vs-bots connection (no server, no invites). */
  readonly isLocal: boolean;

  /** Lobby snapshot, or null before the first state arrives. */
  getRoom(): RoomSnapshot | null;
  /** Per-viewer game view (null while still in the lobby). */
  getView(): PlayerView | null;
  /** This client's stable player id, once joined. */
  getPlayerId(): string | null;

  /** Subscribe to any room/game change. Returns an unsubscribe fn. */
  subscribe(listener: () => void): () => void;
  /** Subscribe to user-facing error messages. Returns an unsubscribe fn. */
  onError(listener: (message: string) => void): () => void;

  // ── Lobby actions ──
  join(name: string, color?: JadeColor): void;
  rename(name: string): void;
  setColor(color: JadeColor): void;
  setReady(ready: boolean): void;
  addBot(): void;
  removeBot(botId: string): void;
  start(): void;

  // ── Game actions ──
  play(cardId: string): void;

  /** Leave and tear down the connection. */
  leave(): void;
}
