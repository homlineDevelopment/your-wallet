import styles from "./theme.module.css";
import PlanningProvider from "@/components/planning/PlanningProvider";

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return <div className={styles.dashboard}><PlanningProvider>{children}</PlanningProvider></div>;
}
