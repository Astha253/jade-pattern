import { createBrowserRouter } from "react-router-dom";
import { AppLayout } from "../components/AppLayout";
import { Home } from "../pages/Home/Home";
import { RoomPage } from "../pages/Room/RoomPage";
import { NotFound } from "../pages/NotFound/NotFound";

/**
 * Central route table. Keep all path strings here so the rest of the app can
 * reference `paths.*` instead of hardcoding URLs (invite links, redirects, …).
 *
 * A "room" is one persistent page that shows the lobby, then swaps to the board
 * in place when the game starts — so a single live connection survives the whole
 * session (critical for local play, whose state lives in the browser).
 */
export const paths = {
  home: "/",
  /** Online room (real players over Socket.IO). */
  room: (roomId: string) => `/room/${roomId}`,
  /** Solo room (in-browser engine vs AI bots). */
  solo: (roomId: string) => `/solo/${roomId}`,
} as const;

export const router = createBrowserRouter([
  {
    element: <AppLayout />,
    children: [
      { path: "/", element: <Home /> },
      { path: "/room/:roomId", element: <RoomPage mode="online" /> },
      { path: "/solo/:roomId", element: <RoomPage mode="local" /> },
      { path: "*", element: <NotFound /> },
    ],
  },
]);
