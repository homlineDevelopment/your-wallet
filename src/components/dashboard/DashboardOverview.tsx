"use client";

import { useCallback, useState } from "react";
import { Plus, X } from "lucide-react";
import DashboardSidebar from "./DashboardSidebar";
import DashboardHeader from "./DashboardHeader";
import { logout } from "@/app/auth/actions";
import { EmptyState, FinancialFolders, StatCards } from "./OverviewSections";
import { MONTHS, YEARS } from "./mock-data";



export default function DashboardOverview({ profile, date }: { profile: { full_name: string; username: string; email: string; created_at: string }; date: string }) {
  const [collapsed, setCollapsed] = useState(false);
  const [open, setOpen] = useState(false);
  const [month, setMonth] = useState(() => Number(new Intl.DateTimeFormat("en", { timeZone: "Asia/Kolkata", month: "numeric" }).format(new Date())) - 1);
  const [year, setYear] = useState(() => Number(new Intl.DateTimeFormat("en", { timeZone: "Asia/Kolkata", year: "numeric" }).format(new Date())));

  const [notice, setNotice] = useState("");
  const closeSidebar = useCallback(() => setOpen(false), []);
  const onAction = useCallback((name: string) => {
    if (name === "Logout") {
      void logout().then(result => { if (result) setNotice(result.message); });
      return;
    }
    if (name === "Profile" || name === "Account Settings") {
      setNotice(`${profile.full_name} ? @${profile.username} ? ${profile.email}`); return;
    }
    setNotice(name === "Overview" ? "" : `${name} will be available in a future update.`);
  }, [profile]);
  const selectClass = "rounded-lg border border-forest/15 bg-white px-3 py-2 text-sm text-forest outline-hidden focus:border-gold";

  return <div className="flex min-h-screen bg-paper text-forest">
    <DashboardSidebar collapsed={collapsed} open={open} onCollapse={() => setCollapsed(v => !v)} onClose={closeSidebar} onAction={onAction} />
    <div className="min-w-0 flex-1">
      <DashboardHeader profile={profile} date={date} onOpenSidebar={() => setOpen(true)} onAction={onAction} />
      <main className="mx-auto max-w-7xl space-y-8 p-4 sm:p-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-3xl sm:text-4xl">Welcome back, {profile.full_name}</h1>
            <p className="mt-1 text-sm text-forest/60 lg:hidden">{date}</p>
            <p className="mt-1 hidden text-forest/60 lg:block">Here’s how your money looks for {MONTHS[month]} {year}.</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select className={selectClass} value={month} onChange={e => setMonth(Number(e.target.value))} aria-label="Month">
              {MONTHS.map((m, i) => <option key={m} value={i}>{m}</option>)}
            </select>
            <select className={selectClass} value={year} onChange={e => setYear(Number(e.target.value))} aria-label="Year">
              {YEARS.map(y => <option key={y} value={y}>{y}</option>)}
            </select>
            <button type="button" onClick={() => onAction("Add Transaction")} className="inline-flex items-center gap-2 rounded-lg bg-gold px-4 py-2 text-sm font-medium text-forest shadow-xs transition hover:brightness-105"><Plus size={16} />Add Transaction</button>
          </div>
        </div>
        <div role="status" aria-live="polite" className={notice ? "flex items-start justify-between gap-3 rounded-lg border border-gold/40 bg-white p-4 text-sm" : "sr-only"}>
          <p>{notice}</p>{notice && <button type="button" onClick={() => setNotice("")} aria-label="Dismiss preview notice"><X size={18} /></button>}
        </div>
        <StatCards income={0} expense={0} balance={0} />
        <EmptyState onAction={onAction} />
        <FinancialFolders folders={[]} onAction={onAction} />
      </main>
    </div>
  </div>;
}
