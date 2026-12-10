"use client";

import Link from "next/link";
import LogoutButton from "@/components/ui/LogoutButton";

export default function AdminError({ reset }: { reset: () => void }) {
  return <main className="mx-auto max-w-xl px-5 py-20"><div role="alert" className="rounded-2xl border border-white/10 bg-zinc-900/40 p-6"><h1 className="text-xl font-semibold">Admin access could not be verified</h1><p className="mt-3 text-sm leading-relaxed text-zinc-500">Check your connection or sign in again. On first setup, your project operator must apply the account roles and admin controls migrations in Supabase SQL Editor.</p><div className="mt-6 flex flex-wrap items-center gap-5"><button className="btn-secondary text-xs" type="button" onClick={reset}>Try again</button><Link className="auth-link text-xs" href="/login">Sign in</Link><LogoutButton /></div></div></main>;
}
