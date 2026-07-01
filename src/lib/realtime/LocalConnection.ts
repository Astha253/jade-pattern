import {
  applyMove,
  chooseBotMove,
  createGame,
  GameError,
  JADE_COLORS,
  MAX_PLAYERS,
  MIN_PLAYERS,
  viewFor,
  type GameState,
  type JadeColor,
  type PlayerView,
  type RoomPlayer,
  type RoomSnapshot,
  type RoomStatus,
  type SeatInput,
} from "../../game";
import type { JadeConnection } from "./JadeConnection";

const BOT_NAMES = ["Aria", "Bolt", "Cleo", "Dax", "Echo"];
/** How long a bot "thinks" before playing, so solo games feel alive. */
const BOT_DELAY_MS = 700;

/** First jade colour not already taken among `players`. */
function firstFreeColor(players: RoomPlayer[]): JadeColor | null {
  const taken = new Set(players.map((p) => p.color));
  return JADE_COLORS.find((c) => !taken.has(c)) ?? null;
}

/**
 * Offline implementation of {@link JadeConnection}. Runs the exact same
 * authoritative engine the server uses, but entirely in the browser against AI
 * opponents — no network, instant start. It mirrors the server's lobby rules
 * (colour assignment, ready gating, host-only bot management) so the same Lobby
 * and Game pages drive both online and solo play unchanged.
 */
export class LocalConnection implements JadeConnection {
  readonly roomId: string;
  readonly isLocal = true;

  private readonly youId = "local-you";
  private players: RoomPlayer[] = [];
  private status: RoomStatus = "lobby";
  private game: GameState | null = null;
  private botCounter = 0;

  private listeners = new Set<() => void>();
  private errorListeners = new Set<(message: string) => void>();
  private botTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(roomId: string) {
    this.roomId = roomId;
  }

  getRoom(): RoomSnapshot | null {
    return {
      id: this.roomId,
      status: this.status,
      players: this.players.map((p) => ({ ...p })),
      hostId: this.youId,
      minPlayers: MIN_PLAYERS,
      maxPlayers: MAX_PLAYERS,
    };
  }

  getView(): PlayerView | null {
    return this.game ? viewFor(this.game, this.youId) : null;
  }

  getPlayerId(): string | null {
    return this.players.some((p) => p.id === this.youId) ? this.youId : null;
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
    if (this.players.some((p) => p.id === this.youId)) {
      if (name) this.renameYou(name);
      return;
    }
    const free = firstFreeColor(this.players);
    const wantsFree = color && !this.players.some((p) => p.color === color);
    const assigned = wantsFree ? color : free;
    this.players.push({
      id: this.youId,
      name: name || "You",
      color: assigned ?? "jade",
      isHost: true,
      isReady: false,
      connected: true,
      isBot: false,
    });
    this.emitChange();
  }

  rename(name: string): void {
    this.renameYou(name);
  }

  setColor(color: JadeColor): void {
    if (this.status !== "lobby") return;
    if (this.players.some((p) => p.id !== this.youId && p.color === color)) {
      return this.error("That colour is taken.");
    }
    const you = this.players.find((p) => p.id === this.youId);
    if (you) {
      you.color = color;
      this.emitChange();
    }
  }

  setReady(ready: boolean): void {
    const you = this.players.find((p) => p.id === this.youId);
    if (you) {
      you.isReady = ready;
      this.emitChange();
    }
  }

  addBot(): void {
    if (this.status !== "lobby") return;
    if (this.players.length >= MAX_PLAYERS) return this.error("Room is full.");
    const color = firstFreeColor(this.players);
    if (!color) return this.error("No colours left for a bot.");
    this.players.push({
      id: `bot-${this.botCounter}`,
      name: `${BOT_NAMES[this.botCounter % BOT_NAMES.length]} (bot)`,
      color,
      isHost: false,
      isReady: true,
      connected: true,
      isBot: true,
    });
    this.botCounter += 1;
    this.emitChange();
  }

  removeBot(botId: string): void {
    const idx = this.players.findIndex((p) => p.id === botId && p.isBot);
    if (idx !== -1) {
      this.players.splice(idx, 1);
      this.emitChange();
    }
  }

  start(): void {
    if (this.status !== "lobby") return;
    if (this.players.length < MIN_PLAYERS) {
      return this.error(`Need at least ${MIN_PLAYERS} players to start.`);
    }
    // Solo host has no one to wait on — auto-ready so start never dead-ends.
    const you = this.players.find((p) => p.id === this.youId);
    if (you) you.isReady = true;

    const seats: SeatInput[] = this.players.map((p) => ({
      id: p.id,
      name: p.name,
      color: p.color,
      isBot: p.isBot,
    }));
    try {
      this.game = createGame(seats);
    } catch (err) {
      return this.error(err instanceof GameError ? err.message : "Could not start the game.");
    }
    this.status = "in-game";
    this.emitChange();
    this.scheduleBot();
  }

  play(cardId: string): void {
    if (!this.game) return this.error("No active game.");
    try {
      this.game = applyMove(this.game, this.youId, cardId);
    } catch (err) {
      return this.error(err instanceof GameError ? err.message : "Illegal move.");
    }
    this.afterMove();
  }

  leave(): void {
    if (this.botTimer) clearTimeout(this.botTimer);
    this.botTimer = null;
    this.listeners.clear();
    this.errorListeners.clear();
  }

  // ── internals ──────────────────────────────────────────────────────────────

  private renameYou(name: string): void {
    const you = this.players.find((p) => p.id === this.youId);
    if (you && name.trim()) {
      you.name = name.trim().slice(0, 20);
      this.emitChange();
    }
  }

  private afterMove(): void {
    if (this.game && this.game.status === "finished") this.status = "finished";
    this.emitChange();
    this.scheduleBot();
  }

  /** If it's a bot's turn, play for them after a brief, human-feeling pause. */
  private scheduleBot(): void {
    const game = this.game;
    if (!game || game.status !== "playing") return;
    const current = this.players.find((p) => p.id === game.currentTurn);
    if (!current || !current.isBot) return;

    if (this.botTimer) clearTimeout(this.botTimer);
    this.botTimer = setTimeout(() => {
      this.botTimer = null;
      const g = this.game;
      if (!g || g.status !== "playing" || g.currentTurn !== current.id) return;
      const cardId = chooseBotMove(g);
      if (!cardId) return;
      try {
        this.game = applyMove(g, current.id, cardId);
      } catch {
        return;
      }
      this.afterMove();
    }, BOT_DELAY_MS);
  }

  private emitChange(): void {
    for (const l of this.listeners) l();
  }

  private error(message: string): void {
    for (const l of this.errorListeners) l(message);
  }
}
