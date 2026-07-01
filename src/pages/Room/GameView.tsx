import { useNavigate } from "react-router-dom";
import { Button } from "../../components";
import { Board } from "../../components/game/Board";
import { Hand } from "../../components/game/Hand";
import { paths } from "../../routes/router";
import { generateRoomCode } from "../../lib/generateRoomCode";
import type { ConnectionMode, JadeConnection } from "../../lib/realtime";
import {
  COLOR_META,
  type GamePlayer,
  type PlayerView,
  type RoomSnapshot,
} from "../../game";
import styles from "./GameView.module.css";

interface GameViewProps {
  connection: JadeConnection;
  view: PlayerView;
  room: RoomSnapshot | null;
  mode: ConnectionMode;
}

function rankLabel(rank: number | null): string {
  if (rank === 1) return "🏆 Winner";
  if (rank === 2) return "🥈 Runner-up";
  if (rank === 3) return "🥉 Third";
  if (rank) return `${rank}th`;
  return "";
}

/** Human-readable summary of the most recent move, for the log line. */
function describeLastMove(view: PlayerView): string | null {
  const move = view.state.lastMove;
  if (!move) return null;
  const players = view.state.players;
  const mover = players.find((p) => p.id === move.playerId);
  if (!mover) return null;
  const who = move.playerId === view.viewerId ? "You" : mover.name;
  let text = `${who} moved ${move.cardValue}`;
  if (move.bumped.length) {
    const names = move.bumped.map((id) => {
      if (id === view.viewerId) return "you";
      return players.find((p) => p.id === id)?.name ?? "someone";
    });
    text += ` — bumped ${names.join(", ")} back to start!`;
  } else if (move.finished) {
    text += " and raced home! 🎉";
  }
  return text;
}

export function GameView({ connection, view, room, mode }: GameViewProps) {
  const navigate = useNavigate();
  const { state, hand, yourTurn } = view;
  const finished = state.status === "finished";

  const current = state.players.find((p) => p.id === state.currentTurn);
  const currentName =
    current?.id === view.viewerId ? "You" : current?.name ?? "—";

  const lastMove = describeLastMove(view);

  function newGame() {
    connection.leave();
    const code = generateRoomCode();
    navigate(mode === "local" ? paths.solo(code) : paths.room(code));
  }

  // Overlay ranking: finished first (by rank), then the rest.
  const ranked = [...state.players].sort((a, b) => {
    if (a.rank && b.rank) return a.rank - b.rank;
    if (a.rank) return -1;
    if (b.rank) return 1;
    return b.progress - a.progress;
  });

  return (
    <div className={styles.wrap}>
      <div className={styles.topBar}>
        <div>
          <div className={styles.eyebrow}>
            {mode === "online" ? "Online game" : "Solo game"} · {room?.id}
          </div>
          <div
            className={`${styles.turn} ${yourTurn ? styles.turnYou : ""}`}
            style={
              current ? { ["--turnc" as string]: COLOR_META[current.color].hex } : undefined
            }
          >
            {finished
              ? "Game over"
              : yourTurn
                ? "Your turn — play a card"
                : `${currentName} is playing…`}
          </div>
        </div>
        <Button
          variant="ghost"
          onClick={() => {
            connection.leave();
            navigate(paths.home);
          }}
        >
          ← Leave
        </Button>
      </div>

      <div className={styles.layout}>
        <div className={styles.boardCol}>
          <Board view={view} />
          <p className={styles.log}>{lastMove ?? "Race to loop the ring and get home first."}</p>
        </div>

        <aside className={styles.rail}>
          <div className={styles.railHead}>Players</div>
          {[...state.players]
            .sort((a, b) => (a.rank ?? 99) - (b.rank ?? 99) || b.progress - a.progress)
            .map((p) => (
              <PlayerCard
                key={p.id}
                player={p}
                ringSize={state.ringSize}
                isTurn={p.id === state.currentTurn && !finished}
                isYou={p.id === view.viewerId}
              />
            ))}
        </aside>
      </div>

      <div className={styles.handBar}>
        <Hand cards={hand} yourTurn={yourTurn} onPlay={(id) => connection.play(id)} />
      </div>

      {finished && (
        <div className={styles.overlay}>
          <div className={styles.result}>
            <h2 className={styles.resultTitle}>
              {ranked[0]?.id === view.viewerId ? "You won! 🏆" : `${ranked[0]?.name} wins!`}
            </h2>
            <ol className={styles.rankList}>
              {ranked.map((p) => (
                <li key={p.id} className={styles.rankRow}>
                  <span className={styles.dot} style={{ background: COLOR_META[p.color].hex }} />
                  <span className={styles.rankName}>
                    {p.name}
                    {p.id === view.viewerId && <em> (you)</em>}
                  </span>
                  <span className={styles.rankBadge}>{rankLabel(p.rank)}</span>
                </li>
              ))}
            </ol>
            <div className={styles.resultActions}>
              <Button variant="primary" onClick={newGame}>
                New game
              </Button>
              <Button variant="secondary" onClick={() => navigate(paths.home)}>
                Home
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function PlayerCard({
  player,
  ringSize,
  isTurn,
  isYou,
}: {
  player: GamePlayer;
  ringSize: number;
  isTurn: boolean;
  isYou: boolean;
}) {
  const pct = Math.min(100, Math.round((player.progress / ringSize) * 100));
  const hex = COLOR_META[player.color].hex;
  return (
    <div className={`${styles.pcard} ${isTurn ? styles.pcardTurn : ""}`}>
      <span className={styles.dot} style={{ background: hex }} />
      <div className={styles.pinfo}>
        <div className={styles.prow}>
          <span className={styles.pname}>
            {player.name}
            {isYou && <em> (you)</em>}
          </span>
          <span className={styles.pmeta}>
            {player.finished ? rankLabel(player.rank) : `${pct}%`}
            {!player.connected && !player.isBot && " · away"}
          </span>
        </div>
        <div className={styles.bar}>
          <span className={styles.barFill} style={{ width: `${pct}%`, background: hex }} />
        </div>
      </div>
    </div>
  );
}
