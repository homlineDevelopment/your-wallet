"use client";

import { useEffect, useRef, useState } from "react";
import { Bell, ChevronDown, LogOut, Menu, Settings, User } from "lucide-react";

import styles from "./dashboard.module.css";

type Props = { profile: { full_name: string; username: string; email: string }; date: string; onOpenSidebar: () => void; onAction: (name: string) => void };

export default function DashboardHeader({ profile, date, onOpenSidebar, onAction }: Props) {
  const [panel, setPanel] = useState<"profile" | "notifications" | null>(null);
  const controlsRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!panel) return;
    const closeOutside = (event: PointerEvent) => {
      if (event.target instanceof Node && !controlsRef.current?.contains(event.target)) setPanel(null);
    };
    const closeOnEscape = (event: KeyboardEvent) => { if (event.key === "Escape") setPanel(null); };
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [panel]);

  return (
    <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-forest/10 bg-paper/90 px-4 backdrop-blur-sm sm:px-8">
      <button type="button" className="lg:hidden" onClick={onOpenSidebar} aria-label="Open menu" aria-controls="dashboard-sidebar"><Menu /></button>
      <p className="hidden text-sm text-forest/60 lg:block">{date}</p>
      <div ref={controlsRef} className="flex items-center gap-2 sm:gap-3">
        <div className="relative">
          <button type="button" onClick={() => setPanel(panel === "notifications" ? null : "notifications")}
            aria-label="Notifications" aria-expanded={panel === "notifications"} aria-controls="mock-notifications"
            className="relative grid h-10 w-10 place-items-center rounded-full bg-white shadow-xs">
            <Bell size={18} /><span className="absolute right-2.5 top-2.5 h-2 w-2 rounded-full bg-gold" />
          </button>
          {panel === "notifications" && <div id="mock-notifications" className={`${styles.rise} absolute -right-16 mt-2 w-64 rounded-xl border border-forest/10 bg-white p-4 text-sm shadow-lg sm:right-0`}>
            <p className="font-medium">Notifications</p><p className="mt-2 text-forest/65">You have no notifications.</p>
          </div>}
        </div>
        <div className="relative">
          <button type="button" onClick={() => setPanel(panel === "profile" ? null : "profile")}
            aria-label={`${profile.full_name} account`} aria-expanded={panel === "profile"} aria-controls="mock-account-options"
            className="flex items-center gap-2 rounded-full bg-white py-1 pl-1 pr-3 shadow-xs">
            <span className="grid h-8 w-8 place-items-center rounded-full bg-forest text-sm text-gold">{profile.full_name.charAt(0).toUpperCase()}</span>
            <span className="hidden text-sm sm:block">{profile.full_name}</span><ChevronDown size={14} />
          </button>
          {panel === "profile" && <div id="mock-account-options" className={`${styles.rise} absolute right-0 mt-2 w-48 rounded-xl border border-forest/10 bg-white p-1 text-sm shadow-lg`}>
            {([[User, "Profile"], [Settings, "Account Settings"], [LogOut, "Logout"]] as const).map(([Icon, label]) => {
              const EntryIcon = Icon;
              return <button type="button" key={label} onClick={() => { onAction(label); setPanel(null); }}
                className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left hover:bg-paper"><EntryIcon size={15} />{label}</button>;
            })}
          </div>}
        </div>
      </div>
    </header>
  );
}
