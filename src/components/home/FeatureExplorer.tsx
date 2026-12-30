"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { ArrowRight, CalendarClock, Target, Wallet } from "lucide-react";
import FeatureArt from "./FeatureArt";
import styles from "./Home.module.css";

const features = [
  {
    label: "Wallets", icon: Wallet, hint: "Track income and expenses",
  },
  {
    label: "Goals", icon: Target, hint: "Plan your savings",
  },
  {
    label: "Bills", icon: CalendarClock, hint: "Remember payment dates",
  },
];

export default function FeatureExplorer() {
  const explorer = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const root = explorer.current;
    if (!root) return;
    // The loader resolves its effect and stylesheet relative to its public URL.
    const url = "/assets/moments/moments.js";
    const loader = import(/* webpackIgnore: true */ /* turbopackIgnore: true */ url);
    loader.then(module => module.mountAll(root)).catch(() => {
      // The headline remains readable if the optional effect is unavailable.
    });
    return () => { loader.then(module => module.unmountAll(root)).catch(() => {}); };
  }, []);

  return <div ref={explorer} className={`hero-text ${styles.explorer}`}>
    <div className={styles.stage}>
      <div className={styles.intro}>
        <h1 id="home-title" data-moment="liquid-type" data-moment-opts='{"strength":0.32}'>Personal finance,<br /><em>your way.</em></h1>
        <p>Track spending across your wallets, save for your goals and see when bills are due.</p>
        <Link href="/register" className={styles.primary}>Create your wallet <ArrowRight size={18} /></Link>
      </div>
      <FeatureArt />
    </div>
    <ul aria-label="Pockwall features" className={styles.features}>
      {features.map(({ icon: Icon, label, hint }) =>
        <li key={label}>
          <Icon aria-hidden="true" size={23} strokeWidth={1.6} />
          <span>{label}<small>{hint}</small></span>
        </li>
      )}
    </ul>
  </div>;
}
