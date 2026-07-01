import type { HTMLAttributes, ReactNode } from "react";
import styles from "./Panel.module.css";

export interface PanelProps
  extends Omit<HTMLAttributes<HTMLDivElement>, "title"> {
  title?: ReactNode;
  subtitle?: ReactNode;
  /** Adds hover lift + border highlight; use for clickable cards. */
  interactive?: boolean;
}

function cx(...parts: Array<string | false | undefined>): string {
  return parts.filter(Boolean).join(" ");
}

export function Panel({
  title,
  subtitle,
  interactive = false,
  className,
  children,
  ...rest
}: PanelProps) {
  return (
    <div
      className={cx(styles.panel, interactive && styles.interactive, className)}
      {...rest}
    >
      {(title || subtitle) && (
        <div className={styles.header}>
          {title && <div className={styles.title}>{title}</div>}
          {subtitle && <div className={styles.subtitle}>{subtitle}</div>}
        </div>
      )}
      {children}
    </div>
  );
}
