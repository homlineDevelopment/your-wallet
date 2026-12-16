import Link from "next/link";
import { Wallet } from "lucide-react";
import Brand from "@/components/ui/Brand";
import LogoutButton from "@/components/ui/LogoutButton";
import PlanningNavigation, { NotificationBell } from "@/components/planning/PlanningNavigation";

export default function BankHeader({ username, fullName }: { username: string; fullName?: string }) {
  const initial = (fullName?.trim() || username).slice(0, 1).toUpperCase();
  return <header data-ui="dashboard-header">
    <a href="#dashboard-content" data-ui="skip-link">Skip to content</a>
    <div data-ui="brand-lockup"><Brand href="/dashboard" /><p>Personal finance</p></div>
    <div data-ui="header-inner"><span data-ui="workspace-label"><Wallet size={17} strokeWidth={1.5} />Your workspace</span><div data-ui="header-actions"><Link href="/dashboard/account" data-ui="profile-link" aria-label="Your account"><span data-ui="avatar" aria-hidden="true">{initial || "U"}</span><span data-ui="profile-copy"><strong>{fullName || "Personal account"}</strong><span>{username}</span></span></Link><NotificationBell /><LogoutButton /></div></div>
    <PlanningNavigation />
    <div data-ui="sidebar-note"><span>Personal records</span><p>Wallets and planning</p><span>Recorded in INR</span></div>
  </header>;
}
