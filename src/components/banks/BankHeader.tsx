import Link from "next/link";
import Brand from "@/components/ui/Brand";
import LogoutButton from "@/components/ui/LogoutButton";
import PlanningNavigation, { NotificationBell } from "@/components/planning/PlanningNavigation";

export default function BankHeader({ username, fullName }: { username: string; fullName?: string }) {
  const initial = (fullName?.trim() || username).slice(0, 1).toUpperCase();
  return <header data-ui="dashboard-header"><div data-ui="header-inner"><Brand href="/dashboard" /><div data-ui="header-actions"><Link href="/dashboard/account" data-ui="profile-link" aria-label="Your account"><span data-ui="avatar" aria-hidden="true">{initial || "U"}</span><span data-ui="profile-copy"><strong>{fullName || "Personal account"}</strong><span>{username}</span></span></Link><NotificationBell /><LogoutButton /></div></div><PlanningNavigation /></header>;
}
