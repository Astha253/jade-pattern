import { useEffect } from "react";
import { useParams } from "react-router-dom";
import { normalizeRoomCode } from "../../lib/generateRoomCode";
import type { ConnectionMode } from "../../lib/realtime";
import { useJade } from "../../lib/useJade";
import { LobbyView } from "./LobbyView";
import { GameView } from "./GameView";
import styles from "./RoomPage.module.css";

/**
 * One persistent page per room. Owns the single live connection (via useJade)
 * and swaps between the lobby and the board in place as the game starts and
 * ends, so the connection — and, for solo play, the in-browser game state — is
 * never torn down mid-session.
 */
export function RoomPage({ mode }: { mode: ConnectionMode }) {
  const { roomId = "" } = useParams();
  const code = normalizeRoomCode(roomId);
  const { connection, room, view, playerId, error, clearError } = useJade(code, mode);

  // Auto-dismiss transient errors.
  useEffect(() => {
    if (!error) return;
    const t = window.setTimeout(clearError, 4000);
    return () => window.clearTimeout(t);
  }, [error, clearError]);

  const started =
    !!view && (room?.status === "in-game" || room?.status === "finished");

  return (
    <div className={`container ${styles.page}`}>
      {error && (
        <div className={styles.error} role="alert" onClick={clearError}>
          {error}
        </div>
      )}

      {!connection ? (
        <div className={styles.booting}>
          <span className={styles.spinner} aria-hidden />
        </div>
      ) : started && view ? (
        <GameView connection={connection} view={view} room={room} mode={mode} />
      ) : (
        <LobbyView
          connection={connection}
          room={room}
          playerId={playerId}
          mode={mode}
          code={code}
        />
      )}
    </div>
  );
}
