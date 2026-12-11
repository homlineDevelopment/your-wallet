import Brand from "@/components/ui/Brand";
import LogoutButton from "@/components/ui/LogoutButton";
import styles from "@/app/dashboard/theme.module.css";

export default function AdminShell({ email, children }: { email: string; children: React.ReactNode }) {
  return <div className={styles.dashboard}><div className="flex min-h-dvh flex-col">
    <header className="border-b border-white/10"><div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 sm:px-6"><Brand /><div className="flex min-w-0 items-center gap-4"><span className="hidden truncate text-xs text-zinc-400 sm:block">{email}</span><LogoutButton /></div></div></header>
    <main id="admin-content" className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6">{children}</main>
    <footer className="mx-auto w-full px-4 py-6 text-xs text-zinc-500 sm:px-6">Your Wallet · Account administration</footer>
  </div></div>;
}
