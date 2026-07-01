import type { Card } from "../../game";
import styles from "./Hand.module.css";

interface HandProps {
  cards: Card[];
  yourTurn: boolean;
  onPlay: (cardId: string) => void;
}

/**
 * The viewer's hand. Cards are playable only on your turn; each shows how many
 * tiles it advances your jade.
 */
export function Hand({ cards, yourTurn, onPlay }: HandProps) {
  if (cards.length === 0) {
    return <p className={styles.empty}>No cards — your jade is home. 🎉</p>;
  }

  return (
    <div className={styles.hand}>
      {cards.map((card) => (
        <button
          key={card.id}
          className={`${styles.card} ${yourTurn ? styles.playable : ""}`}
          disabled={!yourTurn}
          onClick={() => onPlay(card.id)}
          aria-label={`Move ${card.value} ${card.value === 1 ? "tile" : "tiles"}`}
        >
          <span className={styles.value}>{card.value}</span>
          <span className={styles.pips} aria-hidden>
            {Array.from({ length: card.value }, (_, i) => (
              <span key={i} className={styles.pip} />
            ))}
          </span>
          <span className={styles.caption}>
            move {card.value === 1 ? "1 tile" : "2 tiles"}
          </span>
        </button>
      ))}
    </div>
  );
}
