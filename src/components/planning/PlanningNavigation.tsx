"use client";

import { preloadOnIntent } from "@/lib/preload";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bell, CalendarClock, Target, Wallet, UserRound } from "lucide-react";
import { usePlanning } from "./PlanningProvider";

export function NotificationBell() {
  const { overview } = usePlanning();
  const count = overview?.status === "ready" ? overview.data.unread : 0;
  return <Link href="/dashboard/notifications" aria-label={`Notifications${count ? `, ${count} unread` : ""}`} className="relative grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-white/10 text-zinc-300 hover:bg-white/5">
    <Bell size={17} /><span role="status" className="sr-only">{count} unread notifications</span>
    {count > 0 && <span aria-hidden="true" className="absolute -right-1 -top-1 min-w-4 rounded-full bg-emerald-600 px-1 text-center text-[10px] font-semibold text-white">{count > 99 ? "99+" : count}</span>}
    {overview?.status === "error" && <span title="Notifications unavailable" className="absolute right-1 top-1 h-2 w-2 rounded-full bg-amber-400" />}
  </Link>;
}
const planningIntent = preloadOnIntent(() => import("./PlanningWorkspace"));

export default function PlanningNavigation() {
  const path = usePathname();
  return <nav aria-label="Your financial tools" data-ui="dashboard-navigation">
    {([{ href: "/dashboard", label: "Wallets", short: "Wallets", icon: Wallet }, { href: "/dashboard/goals", label: "Savings goals", short: "Goals", icon: Target }, { href: "/dashboard/payments", label: "Payments", short: "Payments", icon: CalendarClock }, { href: "/dashboard/account", label: "Account", short: "Account", icon: UserRound }] as const).map(item => <Link {...(item.icon === Target || item.icon === CalendarClock ? planningIntent : {})} key={item.href} href={item.href} aria-current={path === item.href ? "page" : undefined}
      className={`inline-flex min-h-10 shrink-0 items-center gap-2 rounded-lg px-3 text-xs ${path === item.href ? "bg-emerald-500/10 text-emerald-300" : "text-zinc-400 hover:bg-white/5"}`}><item.icon size={18} /><span data-ui="nav-label">{item.label}</span><span data-ui="nav-short-label">{item.short}</span></Link>)}
  </nav>;
}
