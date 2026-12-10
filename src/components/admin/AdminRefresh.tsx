"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { RefreshCw } from "lucide-react";

export default function AdminRefresh({ label = "Refresh" }: { label?: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return <button type="button" disabled={pending} aria-busy={pending} onClick={() => startTransition(() => router.refresh())} className="btn-secondary text-[11px]"><RefreshCw size={13} className={pending ? "animate-spin" : ""} />{pending ? "Refreshing…" : label}</button>;
}
