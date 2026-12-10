"use client";

import { useState, useTransition } from "react";
import { unstable_rethrow } from "next/navigation";
import { changeAdminPassword, saveAdminProfile } from "@/app/admin/actions";
import type { AdminActionResult, Settings } from "@/lib/admin/types";
import TextField from "@/components/ui/TextField";
import PasswordField from "@/components/ui/PasswordField";
import SubmitButton from "@/components/ui/SubmitButton";

export default function AdminSettings({ settings }: { settings: Settings }) {
  const [name, setName] = useState(settings.fullName);
  const [username, setUsername] = useState(settings.username);
  const [profileResult, setProfileResult] = useState<AdminActionResult | null>(null);
  const [passwordResult, setPasswordResult] = useState<AdminActionResult | null>(null);
  const [current, setCurrent] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [profilePending, startProfile] = useTransition();
  const [passwordPending, startPassword] = useTransition();
  function saveProfile() {
    if (profilePending) return;
    setProfileResult(null);
    startProfile(async () => {
      try { setProfileResult(await saveAdminProfile({ fullName: name, username })); }
      catch (error) { unstable_rethrow(error); setProfileResult({ ok: false, message: "Unable to save your profile. Please try again." }); }
    });
  }
  function savePassword() {
    if (passwordPending) return;
    setPasswordResult(null);
    startPassword(async () => {
      try { setPasswordResult(await changeAdminPassword({ current, password, confirm })); }
      catch (error) { unstable_rethrow(error); setPasswordResult({ ok: false, message: "Unable to change your password. Please try again." }); }
      finally { setCurrent(""); setPassword(""); setConfirm(""); }
    });
  }
  const result = (value: AdminActionResult | null) => value && <p role={value.ok ? "status" : "alert"} className={value.ok ? "notice-info" : "notice-error"}>{value.message}</p>;
  return <div className="grid items-start gap-5 xl:grid-cols-2">
    <section className="rounded-2xl border border-white/10 bg-zinc-900/30 p-5 sm:p-6"><h2 className="text-sm font-medium">Your profile</h2><p className="mt-2 text-xs leading-relaxed text-zinc-500">These details belong to your own account.</p>
      <form action={saveProfile} className="mt-6 space-y-4">
        <TextField id="admin-full-name" label="Full name" autoComplete="name" value={name} onChange={event => setName(event.target.value)} required minLength={2} maxLength={120} disabled={profilePending} />
        <TextField id="admin-username" label="Username" autoComplete="username" value={username} onChange={event => setUsername(event.target.value)} required minLength={3} maxLength={30} pattern="[a-z0-9_]{3,30}" disabled={profilePending} hint="Lowercase letters, numbers and underscores. Also used to sign in." />
        <div className="rounded-xl border border-white/8 bg-black/20 px-3.5 py-3"><p className="text-[10px] uppercase tracking-wider text-zinc-500">Verified email</p><p className="mt-2 break-all text-xs text-zinc-300">{settings.email}</p></div>
        <p className="text-[10px] leading-relaxed text-zinc-600">Role: ADMIN. Email and role changes are managed privately by your project operator.</p>
        {result(profileResult)}<SubmitButton loading={profilePending} loadingText="Saving…">Save profile</SubmitButton>
      </form>
    </section>
    <section className="rounded-2xl border border-white/10 bg-zinc-900/30 p-5 sm:p-6"><h2 className="text-sm font-medium">Password & security</h2><p className="mt-2 text-xs leading-relaxed text-zinc-500">Verify your current password to choose a new one.</p>
      <form action={savePassword} className="mt-6 space-y-4">
        <PasswordField id="admin-current-password" label="Current password" autoComplete="current-password" required maxLength={128} value={current} onChange={event => setCurrent(event.target.value)} disabled={passwordPending} />
        <PasswordField id="admin-new-password" label="New password" autoComplete="new-password" required minLength={8} maxLength={128} value={password} onChange={event => setPassword(event.target.value)} disabled={passwordPending} hint="8–128 characters with uppercase, lowercase, a number and a symbol." />
        <PasswordField id="admin-confirm-password" label="Confirm new password" autoComplete="new-password" required minLength={8} maxLength={128} value={confirm} onChange={event => setConfirm(event.target.value)} disabled={passwordPending} />
        {result(passwordResult)}<SubmitButton loading={passwordPending} loadingText="Verifying & updating…">Change password</SubmitButton>
      </form>
    </section>
  </div>;
}
