import { io, type Socket } from "socket.io-client";
import {
  EV,
  type JadeColor,
  type JoinPayload,
  type JoinedAck,
  type PlayPayload,
  type ErrorPayload,
  type GameViewPayload,
  type PlayerView,
  type RoomSnapshot,
} from "../../game";
import type { JadeConnection } from "./JadeConnection";

/** localStorage key holding this browser's stable player id for a given room. */
function pidKey(roomId: string): string {
  return `jade:pid:${roomId}`;
}

/**
 * Online implementation of {@link JadeConnection}. Wraps a Socket.IO client
 * pointed at the same origin (Vite proxies `/socket.io` in dev; the Express
 * server serves it in prod), mirrors the authoritative room/game state pushed by
 * the server, and transparently reclaims the player's seat across reconnects by
 * persisting the server-issued player id in localStorage.
 */
export class SocketConnection implements JadeConnection {
  readonly roomId: string;
  readonly isLocal = false;

  private socket: Socket;
  private room: RoomSnapshot | null = null;
  private view: PlayerView | null = null;
  private playerId: string | null;

  // Last join intent, replayed on (re)connect so a dropped socket silently
  // rejoins the same seat with the same name/colour.
  private name = "Player";
  private color?: JadeColor;
  private hasJoined = false;

  private listeners = new Set<() => void>();
  private errorListeners = new Set<(message: string) => void>();

  constructor(roomId: string) {
    this.roomId = roomId;
    this.playerId = localStorage.getItem(pidKey(roomId));

    // Same-origin connection. Autoconnect so state starts flowing immediately.
    this.socket = io({ autoConnect: true });

    this.socket.on("connect", () => {
      // Re-issue the join on every (re)connect once the user has joined once.
      if (this.hasJoined) this.emitJoin();
    });

    this.socket.on(EV.joined, (ack: JoinedAck) => {
      this.playerId = ack.playerId;
      localStorage.setItem(pidKey(this.roomId), ack.playerId);
      this.emitChange();
    });

    this.socket.on(EV.roomState, (snapshot: RoomSnapshot) => {
      this.room = snapshot;
      this.emitChange();
    });

    this.socket.on(EV.gameView, (view: GameViewPayload) => {
      this.view = view;
      this.emitChange();
    });

    this.socket.on(EV.errorMsg, (err: ErrorPayload) => {
      // A stale/rejected seat: forget it so the next join starts clean.
      if (err.code === "not-found") {
        this.playerId = null;
        localStorage.removeItem(pidKey(this.roomId));
      }
      for (const l of this.errorListeners) l(err.message);
    });
  }

  getRoom(): RoomSnapshot | null {
    return this.room;
  }

  getView(): PlayerView | null {
    return this.view;
  }

  getPlayerId(): string | null {
    return this.playerId;
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  onError(listener: (message: string) => void): () => void {
    this.errorListeners.add(listener);
    return () => this.errorListeners.delete(listener);
  }

  join(name: string, color?: JadeColor): void {
    this.name = name || "Player";
    this.color = color;
    this.hasJoined = true;
    if (this.socket.connected) this.emitJoin();
  }

  rename(name: string): void {
    this.name = name;
    this.socket.emit(EV.rename, name);
  }

  setColor(color: JadeColor): void {
    this.color = color;
    this.socket.emit(EV.setColor, color);
  }

  setReady(ready: boolean): void {
    this.socket.emit(EV.setReady, ready);
  }

  addBot(): void {
    this.socket.emit(EV.addBot);
  }

  removeBot(botId: string): void {
    this.socket.emit(EV.removeBot, botId);
  }

  start(): void {
    this.socket.emit(EV.start);
  }

  play(cardId: string): void {
    const payload: PlayPayload = { cardId };
    this.socket.emit(EV.play, payload);
  }

  leave(): void {
    this.socket.emit(EV.leave);
    this.listeners.clear();
    this.errorListeners.clear();
    this.socket.removeAllListeners();
    this.socket.disconnect();
  }

  private emitJoin(): void {
    const payload: JoinPayload = {
      roomId: this.roomId,
      name: this.name,
      playerId: this.playerId ?? undefined,
      color: this.color,
    };
    this.socket.emit(EV.join, payload);
  }

  private emitChange(): void {
    for (const l of this.listeners) l();
  }
}
