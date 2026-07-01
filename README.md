# Jade pattern

**Jade pattern** is the online version the original board game, it is a card-driven race game (inspired from mandarin colour palette and cultural significance) for 3–5 players. 
Create a room and invite friends over a shared code, or play solo against AI bots — all in the browser, no download.

Each player owns one jade piece that starts on its colour's tile. On your turn
you play a card from a hand of three to advance 1 or 2 tiles around the ring.
Land exactly on a rival and you bump it back to its start. Complete one full loop
back to your own start tile to finish; first home wins, the rest are ranked in
finishing order.

## Tech stack

- **React 18 + TypeScript** via **Vite**, **React Router** for navigation
- **CSS Modules** per component + design tokens in `src/styles/theme.css`
  (dark theme, jade/green accent)
- **Node + Express + Socket.IO** authoritative game server (`server/`)
- A **pure, deterministic game engine** (`src/game/`) shared by both sides: the
  server runs it as the single source of truth; the browser reuses the exact
  same code to run solo games against bots offline.

## Getting started

```bash
npm install
npm run dev      # runs the Vite client AND the game server together
```

`npm run dev` starts Vite (default http://localhost:5173) and the Socket.IO
server on port 3001; Vite proxies `/socket.io` to it, so the client talks to
`io()` same-origin in both dev and production.

Other scripts:

```bash
npm run build     # type-check (client + server) + production client build
npm start         # serve the built client AND the socket server from Express
npm run server    # run just the game server (tsx watch)
npm run test      # run the engine self-test
npm run lint      # type-check both tsconfigs, no emit
```

For a production-style run: `npm run build && npm start`, then open
http://localhost:3001.

## Routes

| Path             | Page | Notes                                             |
| ---------------- | ---- | ------------------------------------------------- |
| `/`              | Home | Hero, Create / Join Room, Play vs Bots, rules     |
| `/room/:roomId`  | Room | **Online** room — lobby, then board, in one page  |
| `/solo/:roomId`  | Room | **Solo** room — same page, in-browser vs AI bots  |
| `*`              | 404  | Not found                                         |

A "room" is a single persistent page: it shows the lobby, then swaps to the
board in place when the game starts, so one live connection survives the whole
session (essential for solo play, whose state lives in the browser).

## Project structure

```
server/
  index.ts           Express + Socket.IO wiring, static client, SPA fallback
  RoomManager.ts     In-memory room/game authority (join, bots, turns, reconnect)
src/
  game/              Pure, deterministic engine — no DOM, no I/O
    rng.ts           Seeded mulberry32 PRNG
    types.ts config.ts
    engine.ts        createGame / applyMove / legalMoves / viewFor
    bot.ts           Heuristic AI opponent
    protocol.ts      Socket.IO event names + payload shapes (shared wire types)
    index.ts         Barrel
  lib/
    realtime/
      JadeConnection.ts   The one interface every page depends on
      SocketConnection.ts Online play over Socket.IO (auto-reconnect, seat reclaim)
      LocalConnection.ts  Solo play: runs the engine in-browser vs bots
      index.ts            createConnection(roomId, mode) factory
    useJade.ts       Hook binding a component to a live room
    generateRoomCode.ts
  components/
    game/            Board.tsx (SVG ring + animated pieces), Hand.tsx
    Button/ Input/ Panel/ Modal/ Header/ Footer/  AppLayout.tsx
  pages/
    Home/  Room/ (RoomPage → LobbyView | GameView)  NotFound/
  styles/            theme.css (tokens), global.css
```

## Architecture

The UI depends only on the `JadeConnection` interface, never on a socket
directly:

```
useJade(roomId, mode) → createConnection(roomId, mode) → JadeConnection
                                     ├─ "online" → SocketConnection  (server-authoritative)
                                     └─ "local"  → LocalConnection   (engine in the browser)
```

Both implementations expose the same lobby + game actions and the same
per-viewer projections, so `LobbyView` and `GameView` drive online and solo play
unchanged. The server holds authoritative state in `RoomManager`; the engine
never uses `Math.random` (all randomness flows through the seeded RNG), which
keeps games deterministic and hidden information (other players' hands, the deck)
server-side via `viewFor`.
