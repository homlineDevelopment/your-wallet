import Link from "next/link";
import BankHeader from "@/components/banks/BankHeader";
import NotificationList from "@/components/planning/NotificationList";
import { loadUserPageData } from "@/lib/auth/roles";
import { loadOverview, parseNotice } from "@/lib/planning/data";

export const metadata = { title: "Notifications — Pockwall" };
export default async function NotificationsPage({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const params = await searchParams;
  const page = typeof params.page === "string" && /^\d{1,5}$/.test(params.page) ? Math.max(1, Number(params.page)) : 1;
  const { user, data: { overview, notices } } = await loadUserPageData(async ({ supabase, user }) => {
    const overview = await loadOverview(supabase);
    let notices = null;
    if (overview.status === "ready") {
      // planning_overview returns the first 20 in the same stable order.
      // A shorter list proves this is the entire first page.
      const rows = overview.data.notifications;
      if (page === 1 && rows.length < 20) return { overview, notices: { rows, count: rows.length } };
      const r = await supabase.from("notifications").select("id, kind, title, body, goal_id, occurrence_id, read_at, created_at", { count: "exact" })
        .eq("user_id", user.id).order("created_at", { ascending: false }).order("id").range((page - 1) * 30, page * 30 - 1);
      if (!r.error && r.data) { try { notices = { rows: r.data.map(parseNotice), count: r.count ?? 0 }; } catch { /* No partial notifications. */ } }
    }
    return { overview, notices };
  });
  return <div className="min-h-dvh"><BankHeader username={user.email ?? ""} /><main id="dashboard-content" tabIndex={-1} className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
    <h1 className="mb-3 text-3xl font-semibold">Notifications</h1><p className="mb-6 text-xs text-zinc-400">Your private savings and payment reminders. No messages are sent outside this app.</p>
    {overview.status !== "ready" ? <p role="alert" className="notice-info">{overview.message}</p> : notices ? <NotificationList key={`${page}:${overview.data.unread}:${notices.rows[0]?.id}:${notices.rows[0]?.read_at}`} notices={notices.rows} overview={overview.data} /> : <p role="alert" className="notice-error">Notifications could not be loaded. Please refresh and try again.</p>}
    {notices && <nav aria-label="Notification pages" className="mt-5 flex items-center justify-between gap-3 text-xs text-zinc-500"><span>Page {page} · {notices.count} notifications</span><div className="flex gap-2">{page > 1 && <Link className="btn-secondary" href={`/dashboard/notifications?page=${page - 1}`}>Previous</Link>}{page * 30 < notices.count && <Link className="btn-secondary" href={`/dashboard/notifications?page=${page + 1}`}>Next</Link>}</div></nav>}
  </main></div>;
}
