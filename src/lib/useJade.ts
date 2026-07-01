import { useEffect, useReducer, useRef, useState } from "react";
import {
  createConnection,
  loadPlayerName,
  type ConnectionMode,
  type JadeConnection,
} from "./realtime";
import type { PlayerView, RoomSnapshot } from "../game";

export interface UseJadeResult {
  /** The live connection, or null for the first tick before it is created. */
  connection: JadeConnection | null;
  /** Live lobby snapshot (null until the first state arrives). */
  room: RoomSnapshot | null;
  /** Per-viewer game view (null while still in the lobby). */
  view: PlayerView | null;
  /** This client's stable player id, once joined. */
  playerId: string | null;
  /** Most recent user-facing error, or null. */
  error: string | null;
  /** Dismiss the current error. */
  clearError: () => void;
}

/**
 * Binds a component to a live Jade room. The connection's lifetime is owned by
 * the effect — created on mount, joined, and fully torn down on unmount — so it
 * is resilient to React StrictMode's mount→unmount→mount cycle (a remount simply
 * gets a fresh, connected instance). Re-renders on every room/game update and
 * surfaces errors. Works identically for online and local play.
 */
export function useJade(roomId: string, mode: ConnectionMode): UseJadeResult {
  const connectionRef = useRef<JadeConnection | null>(null);
  const [, forceRender] = useReducer((n: number) => n + 1, 0);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const connection = createConnection(roomId, mode);
    connectionRef.current = connection;
    const unsubscribe = connection.subscribe(forceRender);
    const unsubscribeError = connection.onError(setError);
    connection.join(loadPlayerName());
    forceRender(); // reflect the freshly-created connection

    return () => {
      unsubscribe();
      unsubscribeError();
      connection.leave();
      if (connectionRef.current === connection) connectionRef.current = null;
    };
  }, [roomId, mode]);

  const connection = connectionRef.current;
  return {
    connection,
    room: connection?.getRoom() ?? null,
    view: connection?.getView() ?? null,
    playerId: connection?.getPlayerId() ?? null,
    error,
    clearError: () => setError(null),
  };
}
