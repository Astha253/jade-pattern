import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button, Panel } from "../../components";
import { paths } from "../../routes/router";
import { savePlayerName } from "../../lib/realtime";
import type { ConnectionMode, JadeConnection } from "../../lib/realtime";
import {
  COLOR_META,
  JADE_COLORS,
  type JadeColor,
  type RoomSnapshot,
} from "../../game";
import styles from "./LobbyView.module.css";

interface LobbyViewProps {
  connection: JadeConnection;
  room: RoomSnapshot | null;
  playerId: string | null;
  mode: ConnectionMode;
  code: string;
}

export function LobbyView({ connection, room, playerId, mode, code }: LobbyViewProps) {
  const navigate = useNavigate();
  const [copied, setCopied] = useState(false);

  if (!room || !playerId) {
    return (
      <div className={styles.connecting}>
        <span className={styles.spinner} aria-hidden />
        <p>{mode === "online" ? "Connecting to room…" : "Setting up your game…"}</p>
      </div>
    );
  }

  const me = room.players.find((p) => p.id === playerId);
  const isHost = room.hostId === playerId;
  const takenColors = new Set(
    room.players.filter((p) => p.id !== playerId).map((p) => p.color),
  );
  const humans = room.players.filter((p) => !p.isBot).length;
  const allReady = room.players.every((p) => p.isReady || p.isBot);
  const enoughPlayers = room.players.length >= room.minPlayers;
  const canStart = isHost && enoughPlayers && allReady;
  const roomFull = room.players.length >= room.maxPlayers;

  async function copyInvite() {
    const url = `${window.location.origin}${paths.room(code)}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      /* clipboard blocked (insecure context) — ignore */
    }
  }

  return (
    <div className={styles.wrap}>
      <div className={styles.top}>
        <div>
          <div className={styles.eyebrow}>
            {mode === "online" ? "Online lobby" : "Solo game"}
          </div>
          <h1 className={styles.title}>
            {mode === "online" ? "Gather your players" : "Set up your race"}
          </h1>
          <div className={styles.codeRow}>
            <span className={styles.code}>{code}</span>
            {mode === "online" && (
              <Button size="sm" variant="secondary" onClick={copyInvite}>
                {copied ? "Copied ✓" : "Copy invite link"}
              </Button>
            )}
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

      <div className={styles.grid}>
        <Panel
          title="Players"
          subtitle={`${room.players.length} of ${room.maxPlayers} · need ${room.minPlayers}+ to start`}
        >
          <div className={styles.players}>
            {room.players.map((p) => (
              <div key={p.id} className={styles.player}>
                <span
                  className={styles.dot}
                  style={{ background: COLOR_META[p.color].hex }}
                />
                <span className={styles.pName}>
                  {p.name}
                  {p.id === playerId && <em> (you)</em>}
                </span>
                <span className={styles.tags}>
                  {p.isHost && <span className={`${styles.tag} ${styles.host}`}>Host</span>}
                  {p.isBot ? (
                    <span className={styles.tag}>Bot</span>
                  ) : (
                    <span
                      className={`${styles.tag} ${p.isReady ? styles.ready : ""}`}
                    >
                      {p.isReady ? "Ready" : "Waiting"}
                    </span>
                  )}
                  {isHost && p.isBot && (
                    <button
                      className={styles.remove}
                      title="Remove bot"
                      onClick={() => connection.removeBot(p.id)}
                    >
                      ✕
                    </button>
                  )}
                </span>
              </div>
            ))}
          </div>
        </Panel>

        <div className={styles.side}>
          {me && (
            <Panel title="Your jade">
              <label className={styles.fieldLabel} htmlFor="jade-name">
                Display name
              </label>
              <NameField
                id="jade-name"
                initial={me.name}
                onSubmit={(name) => {
                  connection.rename(name);
                  savePlayerName(name);
                }}
              />
              <div className={styles.fieldLabel} style={{ marginTop: 14 }}>
                Jade colour
              </div>
              <div className={styles.swatches}>
                {JADE_COLORS.map((c) => {
                  const taken = takenColors.has(c);
                  const selected = me.color === c;
                  return (
                    <button
                      key={c}
                      className={`${styles.swatch} ${selected ? styles.swatchOn : ""}`}
                      style={{ ["--sw" as string]: COLOR_META[c].hex }}
                      disabled={taken && !selected}
                      title={taken && !selected ? `${COLOR_META[c].label} taken` : COLOR_META[c].label}
                      onClick={() => connection.setColor(c as JadeColor)}
                    >
                      {selected ? "✓" : ""}
                    </button>
                  );
                })}
              </div>
            </Panel>
          )}

          <Panel>
            <div className={styles.actions}>
              {me && !me.isBot && (
                <Button
                  variant={me.isReady ? "secondary" : "primary"}
                  fullWidth
                  onClick={() => connection.setReady(!me.isReady)}
                >
                  {me.isReady ? "Not ready" : "I'm ready"}
                </Button>
              )}

              {isHost && (
                <Button
                  variant="secondary"
                  fullWidth
                  disabled={roomFull}
                  onClick={() => connection.addBot()}
                >
                  {roomFull ? "Room full" : "+ Add a bot"}
                </Button>
              )}

              {isHost && (
                <Button
                  variant="primary"
                  fullWidth
                  disabled={!canStart}
                  onClick={() => connection.start()}
                >
                  Start game
                </Button>
              )}

              <p className={styles.note}>
                {!isHost
                  ? "Waiting for the host to start the game."
                  : !enoughPlayers
                    ? mode === "local"
                      ? "Add at least one bot to begin."
                      : `Waiting for ${room.minPlayers - room.players.length} more player(s)…`
                    : !allReady
                      ? "Everyone must be ready to start."
                      : `Ready to race — ${humans} human(s) at the table.`}
              </p>
            </div>
          </Panel>
        </div>
      </div>
    </div>
  );
}

/** Small controlled name field that commits on Enter / blur. */
function NameField({
  id,
  initial,
  onSubmit,
}: {
  id: string;
  initial: string;
  onSubmit: (name: string) => void;
}) {
  const [value, setValue] = useState(initial);
  useEffect(() => setValue(initial), [initial]);

  function commit() {
    const trimmed = value.trim();
    if (trimmed && trimmed !== initial) onSubmit(trimmed);
  }

  return (
    <input
      id={id}
      className={styles.nameInput}
      value={value}
      maxLength={20}
      placeholder="Your name"
      onChange={(e) => setValue(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === "Enter") (e.target as HTMLInputElement).blur();
      }}
    />
  );
}
