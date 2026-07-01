import { COLOR_META, type PlayerView } from "../../game";
import styles from "./Board.module.css";

/** Ring radius in SVG user units (viewBox is centered on the origin). */
const R = 128;
const VIEW = 320;

function tileXY(index: number, ringSize: number): { x: number; y: number } {
  // Tile 0 sits at the top; tiles run clockwise around the ring.
  const angle = (index / ringSize) * Math.PI * 2 - Math.PI / 2;
  return { x: R * Math.cos(angle), y: R * Math.sin(angle) };
}

interface BoardProps {
  view: PlayerView;
}

/**
 * The board: a ring of tiles with each player's jade token sitting on its tile.
 * Tokens move by CSS-transitioning their transform, so a play animates smoothly
 * from the old tile to the new one. Start tiles are ringed in their colour.
 */
export function Board({ view }: BoardProps) {
  const { state } = view;
  const { ringSize, startTiles, players, currentTurn } = state;

  // Which colour (if any) starts on each tile, for the coloured home markers.
  const startColorByTile = new Map<number, keyof typeof COLOR_META>();
  for (const [color, tile] of Object.entries(startTiles)) {
    startColorByTile.set(tile, color as keyof typeof COLOR_META);
  }

  // Group active pieces by tile so we can fan out any that share one.
  const active = players.filter((p) => !p.finished && p.position >= 0);
  const byTile = new Map<number, string[]>();
  for (const p of active) {
    const list = byTile.get(p.position) ?? [];
    list.push(p.id);
    byTile.set(p.position, list);
  }

  const half = VIEW / 2;

  return (
    <svg
      className={styles.board}
      viewBox={`${-half} ${-half} ${VIEW} ${VIEW}`}
      role="img"
      aria-label="Jade board"
    >
      {/* Connecting ring under the tiles. */}
      <circle className={styles.track} cx={0} cy={0} r={R} />

      {/* Tiles. */}
      {Array.from({ length: ringSize }, (_, i) => {
        const { x, y } = tileXY(i, ringSize);
        const startColor = startColorByTile.get(i);
        return (
          <g key={`tile-${i}`} transform={`translate(${x} ${y})`}>
            <circle
              className={`${styles.tile} ${startColor ? styles.startTile : ""}`}
              r={11}
              style={startColor ? { stroke: COLOR_META[startColor].hex } : undefined}
            />
            {startColor && (
              <circle className={styles.startGlow} r={16} style={{ stroke: COLOR_META[startColor].hex }} />
            )}
          </g>
        );
      })}

      {/* Pieces. */}
      {active.map((p) => {
        const { x, y } = tileXY(p.position, ringSize);
        const mates = byTile.get(p.position) ?? [p.id];
        const idx = mates.indexOf(p.id);
        // Fan out shared-tile tokens tangentially.
        const spread = mates.length > 1 ? (idx - (mates.length - 1) / 2) * 11 : 0;
        const tangent = (p.position / ringSize) * Math.PI * 2 - Math.PI / 2 + Math.PI / 2;
        const ox = Math.cos(tangent) * spread;
        const oy = Math.sin(tangent) * spread;
        const isTurn = p.id === currentTurn && state.status === "playing";
        const isMe = p.id === view.viewerId;
        return (
          <g
            key={p.id}
            className={styles.piece}
            transform={`translate(${x + ox} ${y + oy})`}
          >
            {isTurn && (
              <circle className={styles.turnRing} r={13} style={{ stroke: COLOR_META[p.color].hex }} />
            )}
            <circle
              className={styles.token}
              r={9}
              style={{ fill: COLOR_META[p.color].hex }}
            />
            <text className={styles.initial} y={0.5}>
              {p.name.charAt(0).toUpperCase()}
            </text>
            {isMe && <circle className={styles.youMark} r={2.4} cy={-13} />}
          </g>
        );
      })}
    </svg>
  );
}
