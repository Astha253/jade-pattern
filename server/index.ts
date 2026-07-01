/**
 * Jade real-time server.
 *
 * - Serves the built client (dist/) in production.
 * - Hosts a Socket.IO endpoint that maps room/game events onto the authoritative
 *   RoomManager and broadcasts snapshots + per-viewer game views.
 *
 * Dev:   npm run server   (tsx watch; client runs on Vite and proxies /socket.io)
 * Prod:  npm run build && npm start
 */
import { createServer } from "node:http";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import express from "express";
import { Server, type Socket } from "socket.io";
import {
  EV,
  GameError,
  type ErrorPayload,
  type JoinPayload,
  type PlayPayload,
} from "../src/game/index";
import { RoomManager, type Room } from "./RoomManager";

const __dirname = dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3001;

const app = express();
const httpServer = createServer(app);
const io = new Server(httpServer, {
  cors: { origin: true, credentials: true },
});

const manager = new RoomManager();

// ── Broadcast helpers ──────────────────────────────────────────────────────
// socket.io rooms are named after the game room id, so we can target everyone in
// a room at once for the lobby snapshot, and address sockets individually for the
// hand-hiding game view.

function broadcastRoom(room: Room): void {
  io.to(room.id).emit(EV.roomState, manager.snapshot(room));
}

/** Map of socket.id → { roomId, playerId } for routing private game views. */
const sockets = new Map<string, { roomId: string; playerId: string }>();

function broadcastGame(room: Room): void {
  if (!room.game) return;
  for (const [socketId, meta] of sockets) {
    if (meta.roomId !== room.id) continue;
    const view = manager.view(room, meta.playerId);
    if (view) io.to(socketId).emit(EV.gameView, view);
  }
}

manager.onRoomChanged = broadcastRoom;
manager.onGameChanged = broadcastGame;

function fail(socket: Socket, err: unknown): void {
  const payload: ErrorPayload =
    err instanceof GameError
      ? { message: err.message }
      : { message: "Something went wrong." };
  if (!(err instanceof GameError)) console.error(err);
  socket.emit(EV.errorMsg, payload);
}

// ── Socket wiring ──────────────────────────────────────────────────────────
io.on("connection", (socket) => {
  socket.on(EV.join, (payload: JoinPayload, ack?: (a: unknown) => void) => {
    try {
      const roomId = (payload.roomId || "").toUpperCase().trim();
      if (!roomId) throw new GameError("Missing room code.");
      const { room, playerId } = manager.join(
        roomId,
        payload.name,
        payload.playerId,
        payload.color,
      );
      socket.join(roomId);
      sockets.set(socket.id, { roomId, playerId });
      const joined = { playerId, roomId };
      socket.emit(EV.joined, joined);
      ack?.(joined);
      broadcastRoom(room);
      if (room.game) {
        const view = manager.view(room, playerId);
        if (view) socket.emit(EV.gameView, view);
      }
    } catch (err) {
      fail(socket, err);
    }
  });

  const withMeta = (fn: (roomId: string, playerId: string) => void) => () => {
    const meta = sockets.get(socket.id);
    if (!meta) return;
    try {
      fn(meta.roomId, meta.playerId);
    } catch (err) {
      fail(socket, err);
    }
  };

  socket.on(EV.rename, (name: string) =>
    withMeta((r, p) => manager.rename(r, p, name))(),
  );
  socket.on(EV.setColor, (color: string) =>
    withMeta((r, p) => manager.setColor(r, p, color as never))(),
  );
  socket.on(EV.setReady, (ready: boolean) =>
    withMeta((r, p) => manager.setReady(r, p, !!ready))(),
  );
  socket.on(EV.addBot, withMeta((r, p) => manager.addBot(r, p)));
  socket.on(EV.removeBot, (botId: string) =>
    withMeta((r, p) => manager.removeBot(r, p, botId))(),
  );
  socket.on(EV.start, withMeta((r, p) => manager.start(r, p)));
  socket.on(EV.play, (payload: PlayPayload) =>
    withMeta((r, p) => manager.play(r, p, payload?.cardId))(),
  );
  socket.on(EV.leave, () => {
    const meta = sockets.get(socket.id);
    if (meta) {
      manager.markDisconnected(meta.playerId);
      socket.leave(meta.roomId);
      sockets.delete(socket.id);
    }
  });

  socket.on("disconnect", () => {
    const meta = sockets.get(socket.id);
    if (meta) {
      manager.markDisconnected(meta.playerId);
      sockets.delete(socket.id);
    }
  });
});

// ── Static client (production) ─────────────────────────────────────────────
const distDir = join(__dirname, "..", "dist");
app.use(express.static(distDir));
app.get("/healthz", (_req, res) => res.json({ ok: true }));
// SPA fallback: anything not a file → index.html (skip socket.io path).
app.get(/^(?!\/socket\.io).*/, (_req, res) => {
  res.sendFile(join(distDir, "index.html"), (err) => {
    if (err) res.status(200).send("Jade server is running. Build the client with `npm run build`.");
  });
});

httpServer.listen(PORT, () => {
  console.log(`Jade server listening on http://localhost:${PORT}`);
});
