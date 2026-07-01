import { Link } from "react-router-dom";
import styles from "./Header.module.css";

export function Header() {
  return (
    <header className={styles.header}>
      <div className={`container ${styles.inner}`}>
        <Link to="/" className={styles.brand} aria-label="Jade home">
          <span className={styles.mark}>
            <img src="/logo.jpeg" alt="Jade logo" />
          </span>
          <span className={styles.brandName}>
            Jade<span>.</span>
          </span>
        </Link>

        <nav className={styles.nav}>
          <a className={styles.navLink} href="/#how-to-play">
            How to Play
          </a>
          <a
            className={styles.navLink}
            href="https://github.com"
            target="_blank"
            rel="noreferrer"
          >
            GitHub
          </a>
        </nav>
      </div>
    </header>
  );
}
