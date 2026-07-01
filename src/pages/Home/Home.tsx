import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { Button, Input, Modal, Panel } from "../../components";
import { paths } from "../../routes/router";
import {
  generateRoomCode,
  isValidRoomCode,
  normalizeRoomCode,
} from "../../lib/generateRoomCode";
import styles from "./Home.module.css";

const STEPS = [
  {
    title: "Pick your jade",
    body: "Choose a jade colour — that's your single piece. It starts on its own start tile and that's the tile it must return to.",
  },
  {
    title: "Play a card to move",
    body: "On your turn, play a card from your hand of three to advance 1 or 2 tiles around the ring. Draw a fresh card and pass on.",
  },
  {
    title: "Bump your rivals",
    body: "Land exactly on a tile holding another player's jade and you knock it all the way back to its start. Timing is everything.",
  },
  {
    title: "Race home to win",
    body: "Complete one full loop back to your start tile to finish. First home wins; everyone else is ranked runner-up in the order they finish.",
  },
];

export function Home() {
  const navigate = useNavigate();
  const [joinOpen, setJoinOpen] = useState(false);
  const [code, setCode] = useState("");
  const [error, setError] = useState<string>();

  function handleCreate() {
    navigate(paths.room(generateRoomCode()));
  }

  function handleSolo() {
    navigate(paths.solo(generateRoomCode()));
  }

  function handleJoin(e: FormEvent) {
    e.preventDefault();
    const normalized = normalizeRoomCode(code);
    if (!isValidRoomCode(normalized)) {
      setError("Enter a valid room code, e.g. JADE-7K2Q.");
      return;
    }
    setError(undefined);
    navigate(paths.room(normalized));
  }

  return (
    <>
      {/* Hero */}
      <section className={styles.hero}>
        <div className={styles.heroGlow} aria-hidden />
        <div className={`container ${styles.heroInner}`}>
          <span className={styles.heroLogo}>
            <img src="/logo.jpeg" alt="Jade" />
          </span>
          <span className={styles.badge}>● Online multiplayer · 2–5 players</span>

          <h1 className={styles.title}>
            Race home with <em>Jade</em>
          </h1>

          <p className={styles.tagline}>
            A card-driven race game you can play with friends in seconds.
          </p>

          <p className={styles.lead}>
            Jade is a fast, social race game in the Ludo &amp; Pachisi family —
            but driven by the cards in your hand. Pick a jade, loop the ring, and
            bump your rivals back to the start on your way home.
          </p>

          <div className={styles.actions}>
            <Button variant="primary" size="lg" onClick={handleCreate}>
              Create Room
            </Button>
            <Button variant="secondary" size="lg" onClick={() => setJoinOpen(true)}>
              Join Room
            </Button>
            <Button variant="ghost" size="lg" onClick={handleSolo}>
              Play vs Bots
            </Button>
          </div>

          <div className={styles.metaRow}>
            <span>
              <strong>No download</strong> — plays in your browser
            </span>
            <span>
              <strong>Invite by link</strong> — share a room code
            </span>
            <span>
              <strong>Solo any time</strong> — practice against AI
            </span>
          </div>
        </div>
      </section>

      {/* How to play */}
      <section id="how-to-play" className={`container ${styles.section}`}>
        <div className={styles.sectionHead}>
          <h2 className={styles.sectionTitle}>How to Play</h2>
          <p className={styles.sectionSub}>
            One piece, one loop, three cards in hand. Here's a full game in four
            beats.
          </p>
        </div>

        <div className={styles.steps}>
          {STEPS.map((step, i) => (
            <Panel key={step.title} interactive className={styles.step}>
              <div className={styles.stepNum}>{i + 1}</div>
              <h3 className={styles.stepTitle}>{step.title}</h3>
              <p className={styles.stepBody}>{step.body}</p>
            </Panel>
          ))}
        </div>
      </section>

      {/* Join Room modal */}
      <Modal open={joinOpen} onClose={() => setJoinOpen(false)} title="Join a room">
        <form className={styles.joinForm} onSubmit={handleJoin}>
          <Input
            label="Room code"
            placeholder="JADE-7K2Q"
            autoFocus
            value={code}
            error={error}
            onChange={(e) => {
              setCode(e.target.value);
              if (error) setError(undefined);
            }}
          />
          <div className={styles.joinActions}>
            <Button variant="ghost" onClick={() => setJoinOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit">
              Join Room
            </Button>
          </div>
        </form>
      </Modal>
    </>
  );
}
