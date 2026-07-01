import styles from "./Footer.module.css";

export function Footer() {
  return (
    <footer className={styles.footer}>
      <div className={`container ${styles.inner}`}>
        <span className={styles.left}>
          <span className={styles.dot} aria-hidden />
          Jade — a card-driven race game
        </span>
        <span className={styles.right}>
          © {new Date().getFullYear()} Jade. Prototype build.
        </span>
      </div>
    </footer>
  );
}
