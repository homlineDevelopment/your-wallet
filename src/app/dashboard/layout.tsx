import type { Metadata } from "next";
import { Funnel_Display, Funnel_Sans } from "next/font/google";
import styles from "./theme.module.css";
import PlanningProvider from "@/components/planning/PlanningProvider";

const display = Funnel_Display({ subsets: ["latin"], variable: "--font-workspace-display", display: "swap" });
const text = Funnel_Sans({ subsets: ["latin"], variable: "--font-workspace-text", display: "swap" });

export const metadata: Metadata = {
  description: "Manage your wallets, record income and expenses, and track savings and payment reminders.",
  robots: { index: false, follow: false },
  other: { "page-type": "software", "site-kind": "software" },
};

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return <div className={`${styles.dashboard} ${display.variable} ${text.variable}`}><PlanningProvider>{children}</PlanningProvider></div>;
}
