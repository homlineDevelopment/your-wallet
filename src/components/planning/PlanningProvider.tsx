"use client";

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { readNotifications } from "@/app/dashboard/planning-actions";
import { createOverviewRefresh } from "@/lib/planning/refresh";
import { fetchPlanningOverview } from "@/lib/planning/client";
import type { LoadResult, Overview } from "@/lib/planning/types";

type State = LoadResult<Overview> | null;
const PlanningContext = createContext<{ overview: State; balancesDirty: boolean; invalidate: () => void; hydrate: (v: LoadResult<Overview>) => void; refresh: (force?: boolean) => Promise<void>; markRead: (id?: string, all?: boolean) => Promise<boolean> } | null>(null);
export default function PlanningProvider({ children }: { children: ReactNode }) {
  const [overview, setOverview] = useState<State>(null);
  const [balancesDirty, setBalancesDirty] = useState(false);
  const [controller] = useState(() => createOverviewRefresh(fetchPlanningOverview, next => {
    setOverview(next);
    setBalancesDirty(false);
  }, Date.now, 30000, v => v.status !== "error"));
  const { hydrate, refresh } = controller;
  function invalidate() {
    controller.invalidate();
    setBalancesDirty(true);
  }
  useEffect(() => {
    // Pages with a server-loaded planning snapshot hydrate this provider first.
    // Ordinary wallet pages reconcile in the background without blocking login.
    const check = () => { if (document.visibilityState === "visible") void refresh(); };
    check();
    document.addEventListener("visibilitychange", check);
    window.addEventListener("focus", check);
    return () => { document.removeEventListener("visibilitychange", check); window.removeEventListener("focus", check); };
  }, [refresh]);
  const markRead = useCallback(async (id?: string, all = false) => {
    try {
      const r = await readNotifications(id, all);
      if (r.ok) {
        const current = controller.value();
        if (current?.status === "ready") hydrate({ status: "ready", data: { ...current.data, unread: r.unread,
          notifications: current.data.notifications.map(n => all || n.id === id ? { ...n, read_at: n.read_at ?? new Date().toISOString() } : n) } });
        return true;
      }
    }
    catch { /* Show a retryable error in the notification view. */ }
    return false;
  }, [controller, hydrate]);
  return <PlanningContext.Provider value={{ overview, balancesDirty, invalidate, hydrate, refresh, markRead }}>{children}</PlanningContext.Provider>;
}
export function usePlanning() {
  const context = useContext(PlanningContext);
  if (!context) throw Error("PlanningProvider is missing");
  return context;
}
