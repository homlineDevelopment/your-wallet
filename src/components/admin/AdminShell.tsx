import Link from "next/link";
import { ChartNoAxesCombined, Settings2, ShieldCheck, Users } from "lucide-react";
import Brand from "@/components/ui/Brand";
import LogoutButton from "@/components/ui/LogoutButton";
import type { AdminSection } from "@/lib/admin/types";
import AdminRefresh from "./AdminRefresh";
import styles from "./Admin.module.css";

const sections = {
  users: { icon: Users, title: "User info", copy: "Find users, review account details and manage access." },
  activity: { icon: ChartNoAxesCombined, title: "User activity", copy: "Review wallets and manage account access. Balances include savings set aside." },
  settings: { icon: Settings2, title: "Settings", copy: "Manage your administrator profile and password." },
};

export default function AdminShell({ email, section, children }: {
  email: string; section: AdminSection; children: React.ReactNode;
}) {
  return <div className={styles.shell}>
    <a href="#admin-content" className={styles.skip}>Skip to content</a>
    <aside className={styles.side}>
      <div className={styles.brand}><Brand href="/admin/dashboard" /><LogoutButton /></div>
      <nav aria-label="Administration">
        {Object.entries(sections).map(([key, { icon: Icon, title }]) =>
          <Link key={key} prefetch={false} href={`/admin/dashboard?tab=${key}`} aria-current={section === key ? "page" : undefined}>
            <Icon size={19} />{title}
          </Link>)}
      </nav>
      <div className={styles.identity}>
        <div><span className={styles.avatar}>{email[0]?.toUpperCase() ?? "A"}</span>
          <div><strong>Administrator</strong><small title={email}>{email}</small></div>
        </div>
        <LogoutButton />
      </div>
    </aside>
    <main id="admin-content" tabIndex={-1}>
      <div className={styles.heading}>
        <div><span><ShieldCheck size={16} />Administration</span><h1>{sections[section].title}</h1></div>
        {section !== "settings" && <AdminRefresh />}
      </div>
      <p className={styles.description}>{sections[section].copy}</p>
      {children}
    </main>
  </div>;
}
