import Link from "next/link";
import { ArrowRight } from "lucide-react";
import Brand from "@/components/ui/Brand";
import FeatureExplorer from "@/components/home/FeatureExplorer";
import styles from "@/components/home/Home.module.css";

export default function Home() {
  return <>
    <header className={`nav ${styles.home}`}>
      <nav aria-label="Main navigation" className="wrap">
        <a href="#main-content" className={styles.skip}>Skip to content</a>
        <Brand />
        <div className="nav__actions">
          <Link href="/login">Sign in</Link>
          <Link href="/register" className={styles.join}>Get started <ArrowRight size={15} /></Link>
        </div>
      </nav>
    </header>
    <main id="main-content" className={styles.home}>
      <section className={styles.hero} data-enter aria-labelledby="home-title">
        <div className="wrap">
          <FeatureExplorer />
          <div className={styles.legal}>
            <span>© {new Date().getFullYear()} Pockwall</span>
            <span>Pockwall isn’t a bank and doesn’t hold or transfer money.</span>
          </div>
        </div>
      </section>
    </main>
  </>;
}
