"use client";

import { useState } from "react";
import { unstable_rethrow } from "next/navigation";
import { LogOut, Loader2 } from "lucide-react";
import { logout } from "@/app/auth/actions";

export default function LogoutButton() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function signOut() {
    if (busy) return;
    setBusy(true); setError("");
    try { const result = await logout(); if (result) setError(result.message); }
    catch (error) { unstable_rethrow(error); setError("Unable to sign out. Please try again."); }
    finally { setBusy(false); }
  }
  return <div className="relative">
    <button type="button" onClick={signOut} disabled={busy} className="inline-flex min-h-11 items-center gap-1.5 text-xs text-zinc-400 transition hover:text-zinc-200 disabled:opacity-50">
      {busy ? <Loader2 size={13} className="animate-spin" /> : <LogOut size={13} />}<span>Logout</span>
    </button>
    {error && <p role="alert" className="absolute right-0 top-full z-20 w-60 rounded-xl border border-rose-500/30 bg-zinc-900 p-3 text-xs text-rose-300 shadow-xl">{error}</p>}
  </div>;
}
