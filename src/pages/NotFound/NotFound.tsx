import { useNavigate } from "react-router-dom";
import { Button } from "../../components";
import { paths } from "../../routes/router";
import styles from "../Centered.module.css";

export function NotFound() {
  const navigate = useNavigate();

  return (
    <div className={`container ${styles.wrap}`}>
      <div className={styles.inner}>
        <div className={styles.eyebrow}>404</div>
        <h1 className={styles.title}>Off the board</h1>
        <p className={styles.body}>
          That page doesn't exist. Let's get you back to the start.
        </p>
        <div className={styles.actions}>
          <Button variant="primary" onClick={() => navigate(paths.home)}>
            Go home
          </Button>
        </div>
      </div>
    </div>
  );
}
