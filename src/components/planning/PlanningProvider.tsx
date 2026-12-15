"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { getPlanningOverview, readNotifications } from "@/app/dashboard/planning-actions";
import type { LoadResult, Overview } from "@/lib/planning/types";

type State = LoadResult<Overview> | null;
const PlanningContext = createContext<{ overview: State; hydrate: (v: LoadResult<Overview>) => void; refresh: () => Promise<void>; markRead: (id?: string, all?: boolean) => Promise<boolean> } | null>(null);
export default function PlanningProvider({ children }: { children: ReactNode }) {
  const [overview, setOverview] = useState<State>(null);
  const loadedAt = useRef(0);
  const pending = useRef(false);
  const hydrate = useCallback((value: LoadResult<Overview>) => { loadedAt.current = Date.now(); setOverview(value); }, []);
  const refresh = useCallback(async () => {
    if (pending.current) return;
    pending.current = true;
    try { hydrate(await getPlanningOverview()); }
    catch { hydrate({ status: "error", message: "Notifications could not be refreshed. Try again." }); }
    finally { pending.current = false; }
  }, [hydrate]);
  useEffect(() => {
    // Pages with a server-loaded planning snapshot hydrate this provider first.
    // Ordinary wallet pages reconcile in the background without blocking login.
    const check = () => { if (document.visibilityState === "visible" && Date.now() - loadedAt.current > 30000) void refresh(); };
    check();
    document.addEventListener("visibilitychange", check);
    window.addEventListener("focus", check);
    return () => { document.removeEventListener("visibilitychange", check); window.removeEventListener("focus", check); };
  }, [refresh]);
  const markRead = useCallback(async (id?: string, all = false) => {
    try { const r = await readNotifications(id, all); if (r.ok) { hydrate(r.overview); return true; } }
    catch { /* Show a retryable error in the notification view. */ }
    return false;
  }, [hydrate]);
  return <PlanningContext.Provider value={{ overview, hydrate, refresh, markRead }}>{children}</PlanningContext.Provider>;
}
export function usePlanning() {
  const context = useContext(PlanningContext);
  if (!context) throw Error("PlanningProvider is missing");
  return context;
}
