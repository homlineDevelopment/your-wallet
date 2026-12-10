import styles from "./theme.module.css";

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return <div className={styles.dashboard}>{children}</div>;
}
