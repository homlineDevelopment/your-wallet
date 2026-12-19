"use client";
import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { Bell, Check } from "lucide-react";
import { useRouter } from "next/navigation";
import { usePlanning } from "./PlanningProvider";
import type { Notice, Overview } from "@/lib/planning/types";

export default function NotificationList({ notices, overview }: { notices: Notice[]; overview: Overview }) {
  const { hydrate, markRead } = usePlanning();
  const router = useRouter();
  useEffect(() => { hydrate({ status: "ready", data: overview }); }, [hydrate, overview]);
  const [readIds, setReadIds] = useState<string[]>([]);
  const [allRead, setAllRead] = useState(false);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  function read(id?: string, all = false) {
    setError("");
    startTransition(async () => { if (await markRead(id, all)) { if (all) setAllRead(true); else if (id) setReadIds(v => [...v, id]); } else setError("Could not mark notifications as read. Please retry."); });
  }
  return <>
    <div className="mb-5 flex flex-wrap justify-end gap-2"><button type="button" disabled={pending} className="btn-secondary text-xs" onClick={() => startTransition(() => router.refresh())}>Refresh</button><button type="button" disabled={pending || allRead || overview.unread === 0} onClick={() => read(undefined, true)} className="btn-secondary text-xs"><Check size={14} />Mark all as read</button></div>
    {error && <p role="alert" className="notice-error mb-4">{error}</p>}
    {!notices.length ? <div className="rounded-2xl border border-dashed border-white/15 p-12 text-center"><Bell size={25} className="mx-auto text-zinc-500" /><p className="mt-4 text-sm text-zinc-400">You are all caught up.</p></div> : <ul className="divide-y divide-white/10 overflow-hidden rounded-2xl border border-white/10">{notices.map(n => {
      const isRead = allRead || Boolean(n.read_at) || readIds.includes(n.id);
      const href = n.goal_id ? `/dashboard/goals?goal=${n.goal_id}#goal-${n.goal_id}` : `/dashboard/payments?occurrence=${n.occurrence_id}#occurrence-${n.occurrence_id}`;
      return <li key={n.id} className={`flex flex-wrap items-start justify-between gap-4 p-5 ${isRead ? "" : "bg-emerald-500/[0.04]"}`}><div className="min-w-0 flex-1 basis-64"><h2 className={`text-sm font-semibold ${(n.kind === "OVERDUE" || n.kind === "GOAL_OVERDUE") ? "text-rose-300" : "text-zinc-200"}`}>{!isRead && <span aria-label="Unread" className="mr-2 inline-block h-1.5 w-1.5 rounded-full bg-emerald-400" />}{n.title}</h2><p className="mt-2 break-words text-xs leading-relaxed text-zinc-400">{n.body}</p><p className="mt-2 text-[10px] text-zinc-500">{new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" }).format(new Date(n.created_at))}</p><Link href={href} className="mt-3 inline-block text-xs text-emerald-300 underline underline-offset-4">{n.goal_id ? "View goal" : "View payment"}</Link></div>{!isRead && <button disabled={pending} className="btn-secondary text-xs" onClick={() => read(n.id)}>Mark read</button>}</li>;
    })}</ul>}
  </>;
}
