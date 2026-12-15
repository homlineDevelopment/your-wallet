import Brand from "@/components/ui/Brand";
import LogoutButton from "@/components/ui/LogoutButton";
import PlanningNavigation, { NotificationBell } from "@/components/planning/PlanningNavigation";

export default function BankHeader({ username, fullName }: { username: string; fullName?: string }) {
  return <header className="border-b border-white/10 bg-background/80 backdrop-blur-md"><div className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-3 px-4 sm:px-6"><Brand /><div className="flex min-w-0 items-center gap-3 sm:gap-5"><span className="hidden truncate text-xs text-zinc-500 sm:block" title={fullName}>{username}</span><NotificationBell /><LogoutButton /></div></div><PlanningNavigation /></header>;
}
