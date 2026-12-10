"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import {
  LayoutDashboard, ArrowLeftRight, Folder, Tags, BarChart3, Wallet, Target,
  Landmark, Repeat, Bell, History, Settings, LogOut, ChevronsLeft, X,
} from "lucide-react";

const items = [
  [LayoutDashboard, "Overview"], [ArrowLeftRight, "Transactions"], [Folder, "My Folders"],
  [Tags, "Categories"], [BarChart3, "Reports & Analytics"], [Wallet, "Budgets"],
  [Target, "Savings Goals"], [Landmark, "Debt Tracker"], [Repeat, "Recurring Transactions"],
  [Bell, "Reminders"], [History, "Activity History"], [Settings, "Account Settings"],
] as const;

type Props = {
  collapsed: boolean; open: boolean; onCollapse: () => void;
  onClose: () => void; onAction: (name: string) => void;
};

export default function DashboardSidebar({ collapsed, open, onCollapse, onClose, onAction }: Props) {
  const panelRef = useRef<HTMLElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const focusFrame = requestAnimationFrame(() => closeRef.current?.focus());
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") { onClose(); return; }
      if (event.key !== "Tab") return;
      const elements = [...(panelRef.current?.querySelectorAll<HTMLElement>('a[href], button:not([disabled])') ?? [])]
        .filter(el => el.getClientRects().length > 0);
      const first = elements[0];
      const last = elements[elements.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    }
    document.addEventListener("keydown", onKey);
    return () => {
      cancelAnimationFrame(focusFrame);
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", onKey);
      previous?.focus();
    };
  }, [open, onClose]);

  return (
    <>
      {open && <button type="button" tabIndex={-1} aria-label="Close navigation overlay" className="fixed inset-0 z-30 bg-black/40 lg:hidden" onClick={onClose} />}
      <aside ref={panelRef} id="dashboard-sidebar" aria-label="Dashboard navigation"
        className={`fixed inset-y-0 left-0 z-40 flex flex-col bg-forest text-paper/80 transition-[width,transform] duration-300 lg:sticky lg:top-0 lg:h-dvh ${open ? "translate-x-0" : "invisible -translate-x-full lg:visible lg:translate-x-0"} ${collapsed ? "w-64 lg:w-[78px]" : "w-64"}`}>
        <div className="flex h-16 shrink-0 items-center justify-between px-5">
          <Link href="/" aria-label="Ente Wallet Home" className="flex items-center gap-3">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-gold font-display text-lg font-semibold text-forest">E</span>
            <span className={`font-display text-xl text-paper ${collapsed ? "lg:hidden" : ""}`}>Ente Wallet</span>
          </Link>
          <button ref={closeRef} type="button" className="lg:hidden" onClick={onClose} aria-label="Close menu"><X size={20} /></button>
        </div>
        <nav className="min-h-0 flex-1 space-y-1 overflow-y-auto px-3 py-3">
          {items.map(([Icon, label], i) => (
            <button key={label} type="button" title={label} aria-label={label} aria-current={i === 0 ? "page" : undefined}
              onClick={() => { onAction(label); onClose(); }}
              className={`group flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm transition-colors ${i === 0 ? "bg-white/10 text-gold" : "hover:bg-white/5 hover:text-paper"}`}>
              <Icon size={18} className="shrink-0" />
              <span className={`truncate ${collapsed ? "lg:hidden" : ""}`}>{label}</span>
            </button>
          ))}
        </nav>
        <div className="shrink-0 space-y-1 border-t border-white/10 p-3">
          <button type="button" aria-label="Logout" onClick={() => { onAction("Logout"); onClose(); }} className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm hover:bg-white/5">
            <LogOut size={18} className="shrink-0" /><span className={collapsed ? "lg:hidden" : ""}>Logout</span>
          </button>
          <button type="button" onClick={onCollapse} aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            aria-expanded={!collapsed} className="hidden w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm hover:bg-white/5 lg:flex">
            <ChevronsLeft size={18} className={`shrink-0 transition-transform ${collapsed ? "rotate-180" : ""}`} />
            <span className={collapsed ? "lg:hidden" : ""}>Collapse</span>
          </button>
        </div>
      </aside>
    </>
  );
}
