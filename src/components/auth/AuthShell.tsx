import Link from "next/link";
import { ArrowLeft, LockKeyhole } from "lucide-react";
import Brand from "@/components/ui/Brand";
import styles from "./AuthShell.module.css";

/** Minimal finance-module shell shared by sign-in, sign-up and profile recovery. */
export default function AuthShell({ children, premium = false }: { children: React.ReactNode; premium?: boolean }) {
  return <div className={`${premium ? styles.premium : ""} flex min-h-dvh flex-col`}>
    <header className={`${styles.header} border-b border-white/10 bg-background/80 backdrop-blur-md`}>
      <div className={`${styles.navigation} mx-auto flex h-14 max-w-5xl items-center justify-between px-4 sm:px-6`}>
        <Brand /><Link href="/" className="inline-flex items-center gap-1.5 py-2 text-xs text-zinc-400 transition hover:text-foreground"><ArrowLeft size={13} />Home</Link>
      </div>
    </header>
    <main className={`${styles.main} flex flex-1 items-center justify-center px-4 py-10 sm:py-14`}>
      <div className={`${styles.content} w-full max-w-sm`}>
        <div className={`${styles.badge} mb-5 text-center`}><span className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 bg-zinc-900/50 text-zinc-400"><LockKeyhole size={16} /></span></div>
        <div className={`${styles.panel} rounded-2xl border border-white/10 bg-zinc-900/40 p-5 shadow-xl backdrop-blur-md sm:p-6`}>{children}</div>
        <p className={`${styles.tagline} mt-6 text-center text-[10px] text-zinc-500`}>My Money. My Records. My Control.</p>
      </div>
    </main>
    <footer className={`${styles.footer} px-4 pb-5 text-center text-[10px] text-zinc-600`}>Ente Wallet is a personal finance tool, not a bank.</footer>
  </div>;
}
