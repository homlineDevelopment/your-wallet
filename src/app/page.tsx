import Link from "next/link";
import { ArrowRight } from "lucide-react";
import Brand from "@/components/ui/Brand";
import HomeBento from "@/components/home/HomeBento";
import styles from "@/components/home/HomeBento.module.css";

export default function Home() {
  return <div className={`${styles.home} flex min-h-dvh flex-col`}>
    <header className="border-b border-white/10 bg-background/80 backdrop-blur-md">
      <nav aria-label="Main navigation" className={`${styles.navigation} mx-auto flex h-16 max-w-5xl items-center justify-between gap-3 px-4 sm:px-6`}>
        <Brand />
        <div className={`${styles.navLinks} flex items-center gap-3 sm:gap-5`}>
          <Link href="/login" className="inline-flex min-h-11 items-center text-xs font-medium text-zinc-400 transition hover:text-foreground">Login</Link>
          <Link href="/register" className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-white/10 bg-foreground px-3 py-2 text-xs font-semibold text-background transition hover:bg-zinc-200">Get Started<ArrowRight size={12} className="hidden min-[380px]:block" /></Link>
        </div>
      </nav>
    </header>

    <main id="main-content" className={`${styles.main} mx-auto w-full max-w-5xl flex-1 px-4 pb-10 sm:px-6 sm:pb-12`}>
      <section aria-labelledby="home-title" className={`${styles.reveal} ${styles.hero} px-1 pt-10 pb-8 text-center sm:pb-9`}>
        <div className={styles.heroHeading}>
        <p className="mb-3 text-[9px] font-medium uppercase tracking-[0.22em] text-zinc-500 sm:text-[10px]">Personal finance, kept simple</p>
        <h1 id="home-title" className={`${styles.heroTitle} font-display text-5xl leading-[0.98] tracking-wide min-[380px]:text-6xl sm:text-7xl lg:text-[4.75rem]`}><span className="block sm:inline">Your money.</span>{" "}<span className="block sm:inline">Your records.</span>{" "}<span className="block text-zinc-500">Your control.</span></h1>
        </div>
        <div className={`${styles.heroBody} mx-auto mt-5 flex max-w-xl flex-col items-center justify-center gap-5 sm:flex-row sm:gap-6`}>
          <p className="max-w-sm text-xs leading-relaxed text-zinc-400 sm:text-left sm:text-sm">Keep your income, expenses and financial records in one private place. A clear view of your money, without the clutter.</p>
          <Link href="/register" className="btn-primary shrink-0 text-xs">Create your wallet<ArrowRight size={14} /></Link>
        </div>
      </section>
      <HomeBento />
    </main>

    <footer className="border-t border-white/10">
      <div className={`${styles.footer} mx-auto flex max-w-5xl flex-col gap-2 px-4 py-5 text-[10px] leading-relaxed text-zinc-500 sm:flex-row sm:items-center sm:justify-between sm:gap-6 sm:px-6`}>
        <p className="shrink-0">© {new Date().getFullYear()} Your Wallet</p>
        <p className="max-w-lg sm:text-right">Your Wallet is a personal financial management application, not an actual banking institution. It does not hold or transfer money.</p>
      </div>
    </footer>
  </div>;
}
