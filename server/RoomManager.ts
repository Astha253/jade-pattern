/**
 * In-memory authority for rooms and their games. Transport-agnostic: it knows
 * nothing about sockets — the server layer wires events to these methods and
 * broadcasts the snapshots/views this returns. One process holds all rooms; a
 * production deploy would back this with Redis, but the contract stays the same.
 */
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
  type SeatInput,
} from "../src/game/index";

interface InternalPlayer extends RoomPlayer {
  /** null while disconnected (seat reserved for reconnect). */
  lastSeen: number;
}

export interface Room {
  id: string;
  players: InternalPlayer[];
  hostId: string | null;
  status: "lobby" | "in-game" | "finished";
  game: GameState | null;
}

let idCounter = 0;
function newPlayerId(): string {
  return `pl_${Date.now().toString(36)}_${(idCounter++).toString(36)}`;
}

/** First jade colour not already taken in the room. */
function firstFreeColor(room: Room, except?: string): JadeColor | null {
  const taken = new Set(
    room.players.filter((p) => p.id !== except).map((p) => p.color),
  );
  return JADE_COLORS.find((c) => !taken.has(c)) ?? null;
}

export class RoomManager {
  private rooms = new Map<string, Room>();

  /** Called whenever a room changes, so the server can rebroadcast. */
  onRoomChanged: (room: Room) => void = () => {};
  /** Called whenever a game's state changes, so the server can push views. */
  onGameChanged: (room: Room) => void = () => {};

  getRoom(roomId: string): Room | undefined {
    return this.rooms.get(roomId);
  }

  private ensureRoom(roomId: string): Room {
    let room = this.rooms.get(roomId);
    if (!room) {
      room = { id: roomId, players: [], hostId: null, status: "lobby", game: null };
      this.rooms.set(roomId, room);
    }
    return room;
  }

  /**
   * Join or reclaim a seat. Returns the (possibly newly minted) playerId. Throws
   * a GameError the caller can relay to the client.
   */
  join(roomId: string, name: string, playerId?: string, color?: JadeColor): { room: Room; playerId: string } {
    const room = this.ensureRoom(roomId);

    // Reconnect to an existing seat.
    if (playerId) {
      const existing = room.players.find((p) => p.id === playerId);
      if (existing) {
        existing.connected = true;
        existing.lastSeen = Date.now();
        if (name) existing.name = name;
        this.onRoomChanged(room);
        return { room, playerId };
      }
    }

    if (room.status !== "lobby") {
      throw new GameError("This game has already started.");
    }
    if (room.players.filter((p) => !p.isBot).length >= MAX_PLAYERS) {
      throw new GameError("This room is full.");
    }

    const wantColor = color && firstFreeColor(room) ? color : undefined;
    const assigned =
      (wantColor && firstFreeColor(room) && !room.players.some((p) => p.color === wantColor)
        ? wantColor
        : firstFreeColor(room)) ?? null;
    if (!assigned) throw new GameError("This room is full.");

    const id = playerId ?? newPlayerId();
    const player: InternalPlayer = {
      id,
      name: name || "Player",
      color: assigned,
      isHost: room.players.length === 0,
      isReady: false,
      connected: true,
      isBot: false,
      lastSeen: Date.now(),
    };
    room.players.push(player);
    if (!room.hostId) room.hostId = id;
    this.onRoomChanged(room);
    return { room, playerId: id };
  }

  rename(roomId: string, playerId: string, name: string): void {
    const room = this.rooms.get(roomId);
    const player = room?.players.find((p) => p.id === playerId);
    if (room && player && name.trim()) {
      player.name = name.trim().slice(0, 20);
      this.onRoomChanged(room);
    }
  }

  setColor(roomId: string, playerId: string, color: JadeColor): void {
    const room = this.rooms.get(roomId);
    if (!room || room.status !== "lobby") return;
    if (!JADE_COLORS.includes(color)) throw new GameError("Unknown colour.");
    if (room.players.some((p) => p.id !== playerId && p.color === color)) {
      throw new GameError("That colour is taken.");
    }
    const player = room.players.find((p) => p.id === playerId);
    if (player) {
      player.color = color;
      this.onRoomChanged(room);
    }
  }

  setReady(roomId: string, playerId: string, ready: boolean): void {
    const room = this.rooms.get(roomId);
    const player = room?.players.find((p) => p.id === playerId);
    if (room && player) {
      player.isReady = ready;
      this.onRoomChanged(room);
    }
  }

  addBot(roomId: string, requesterId: string): void {
    const room = this.requireHost(roomId, requesterId);
    if (room.status !== "lobby") return;
    if (room.players.length >= MAX_PLAYERS) throw new GameError("Room is full.");
    const color = firstFreeColor(room);
    if (!color) throw new GameError("No colours left for a bot.");
    const botNames = ["Aria", "Bolt", "Cleo", "Dax", "Echo"];
    const id = newPlayerId();
    room.players.push({
      id,
      name: botNames[room.players.filter((p) => p.isBot).length % botNames.length] + " (bot)",
      color,
      isHost: false,
      isReady: true,
      connected: true,
      isBot: true,
      lastSeen: Date.now(),
    });
    this.onRoomChanged(room);
  }

  removeBot(roomId: string, requesterId: string, botId: string): void {
    const room = this.requireHost(roomId, requesterId);
    const idx = room.players.findIndex((p) => p.id === botId && p.isBot);
    if (idx !== -1) {
      room.players.splice(idx, 1);
      this.onRoomChanged(room);
    }
  }

  start(roomId: string, requesterId: string): void {
    const room = this.requireHost(roomId, requesterId);
    if (room.status !== "lobby") throw new GameError("Game already started.");
    if (room.players.length < MIN_PLAYERS) {
      throw new GameError(`Need at least ${MIN_PLAYERS} players to start.`);
    }
    const humans = room.players.filter((p) => !p.isBot && p.connected);
    if (!room.players.every((p) => p.isReady || p.isBot) || humans.length === 0) {
      throw new GameError("Everyone must be ready to start.");
    }

    const seats: SeatInput[] = room.players.map((p) => ({
      id: p.id,
      name: p.name,
      color: p.color,
      isBot: p.isBot,
    }));
    room.game = createGame(seats);
    room.status = "in-game";
    this.onRoomChanged(room);
    this.onGameChanged(room);
    this.maybeAutoPlay(room);
  }

  play(roomId: string, playerId: string, cardId: string): void {
    const room = this.rooms.get(roomId);
    if (!room || !room.game) throw new GameError("No active game.");
    room.game = applyMove(room.game, playerId, cardId);
    if (room.game.status === "finished") room.status = "finished";
    this.onGameChanged(room);
    this.maybeAutoPlay(room);
  }

  /**
   * If it's a bot's turn — or a disconnected human's — auto-play after a short,
   * human-feeling delay so the game never stalls.
   */
  private maybeAutoPlay(room: Room): void {
    const game = room.game;
    if (!game || game.status !== "playing") return;
    const current = room.players.find((p) => p.id === game.currentTurn);
    if (!current) return;
    const shouldAuto = current.isBot || !current.connected;
    if (!shouldAuto) return;

    setTimeout(() => {
      // Re-check: state may have changed while we waited.
      const g = room.game;
      if (!g || g.status !== "playing" || g.currentTurn !== current.id) return;
      const stillAuto = current.isBot || !current.connected;
      if (!stillAuto) return;
      const cardId = chooseBotMove(g);
      if (cardId) {
        try {
          this.play(room.id, current.id, cardId);
        } catch {
          /* a race with a real move — ignore */
        }
      }
    }, current.isBot ? 800 : 1500);
  }

  markDisconnected(playerId: string): Room | undefined {
    for (const room of this.rooms.values()) {
      const player = room.players.find((p) => p.id === playerId);
      if (player) {
        player.connected = false;
        player.lastSeen = Date.now();
        // Drop unstarted humans from the lobby entirely; keep seats mid-game.
        if (room.status === "lobby" && !player.isBot) {
          room.players = room.players.filter((p) => p.id !== playerId);
          this.reassignHost(room);
        }
        this.onRoomChanged(room);
        if (room.status === "in-game") this.maybeAutoPlay(room);
        return room;
      }
    }
    return undefined;
  }

  private reassignHost(room: Room): void {
    if (room.hostId && room.players.some((p) => p.id === room.hostId)) return;
    const next = room.players.find((p) => !p.isBot);
    room.hostId = next?.id ?? null;
    for (const p of room.players) p.isHost = p.id === room.hostId;
    if (room.players.length === 0) this.rooms.delete(room.id);
  }

  private requireHost(roomId: string, requesterId: string): Room {
    const room = this.rooms.get(roomId);
    if (!room) throw new GameError("Room not found.");
    if (room.hostId !== requesterId) throw new GameError("Only the host can do that.");
    return room;
  }

  /** Lobby snapshot for broadcasting. */
  snapshot(room: Room): RoomSnapshot {
    return {
      id: room.id,
      status: room.status,
      players: room.players.map(
        (p): RoomPlayer => ({
          id: p.id,
          name: p.name,
          color: p.color,
          isHost: p.isHost,
          isReady: p.isReady,
          connected: p.connected,
          isBot: p.isBot,
        }),
      ),
      hostId: room.hostId,
      minPlayers: MIN_PLAYERS,
      maxPlayers: MAX_PLAYERS,
    };
  }

  /** Per-viewer game projection (hides other hands). */
  view(room: Room, viewerId: string): PlayerView | null {
    if (!room.game) return null;
    return viewFor(room.game, viewerId);
  }
}
