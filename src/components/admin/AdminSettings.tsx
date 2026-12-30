"use client";

import { useState, useTransition, type FormEvent } from "react";
import { unstable_rethrow } from "next/navigation";
import { AtSign, KeyRound, Mail, Pencil, ShieldCheck } from "lucide-react";
import { changeAdminPassword, saveAdminProfile } from "@/app/admin/actions";
import type { Settings } from "@/lib/admin/types";
import FinanceDialog from "@/components/finance/FinanceDialog";
import TextField from "@/components/ui/TextField";
import PasswordField from "@/components/ui/PasswordField";
import styles from "./Admin.module.css";

type Editor = "profile" | "password";

export default function AdminSettings({ settings }: { settings: Settings }) {
  const [editor, setEditor] = useState<Editor | null>(null);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  const profile = editor === "profile";
  const name = settings.fullName || settings.username || "Administrator";
  const initials = name.trim().split(/\s+/).slice(0, 2).map(word => word[0]).join("").toUpperCase();

  function open(next: Editor) {
    setError("");
    setNotice("");
    setEditor(next);
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editor || pending) return;
    const form = event.currentTarget;
    const fields = new FormData(form);
    const read = (key: string) => String(fields.get(key) ?? "");
    setError("");
    startTransition(async () => {
      try {
        const result = profile
          ? await saveAdminProfile({ fullName: read("fullName").trim(), username: read("username") })
          : await changeAdminPassword({ current: read("current"), password: read("password"), confirm: read("confirm") });
        if (!result.ok) return setError(result.message);
        setEditor(null);
        setNotice(result.message);
      } catch (err) {
        unstable_rethrow(err);
        setError("Unable to save your changes. Please try again.");
      } finally {
        if (!profile) form.reset();
      }
    });
  }

  return <div className={styles.settings}>
    {notice && <p role="status" className="notice-info">{notice}</p>}
    <section aria-label="Administrator profile">
      <div className={styles.profile}>
        <span className={styles.initials} aria-hidden="true">{initials}</span>
        <div><h2>{name}</h2><span><ShieldCheck size={15} />Administrator</span></div>
        <button className="btn-secondary" type="button" onClick={() => open("profile")}><Pencil size={15} />Edit profile</button>
      </div>
      <dl className={styles.profileFields}>
        <div><dt><AtSign size={17} />Username</dt><dd>{settings.username || "Not set"}</dd></div>
        <div><dt><Mail size={17} />Email address</dt><dd>{settings.email || "Not set"}</dd></div>
      </dl>
    </section>
    <section className={styles.security}>
      <span aria-hidden="true"><KeyRound size={21} /></span>
      <div><h2>Password</h2><p>Use your current password to set a new one.</p></div>
      <button type="button" className="btn-secondary" onClick={() => open("password")}>Change password</button>
    </section>
    {editor && <FinanceDialog title={profile ? "Edit profile" : "Change password"} busy={pending} onClose={() => setEditor(null)}
      description={profile ? "Update your name and username." : "Choose a new password with at least 6 characters."}>
      <form className={styles.editor} onSubmit={save}>
        {profile ? <>
          <TextField id="admin-full-name" name="fullName" label="Full name" autoComplete="name" defaultValue={settings.fullName} required minLength={2} maxLength={120} disabled={pending} />
          <TextField id="admin-username" name="username" label="Username" autoComplete="username" defaultValue={settings.username} required minLength={3} maxLength={30} pattern="[a-z0-9_]{3,30}" disabled={pending} hint="Use lowercase letters, numbers and underscores." />
        </> : <>
          <PasswordField id="admin-current-password" name="current" label="Current password" autoComplete="current-password" required maxLength={128} disabled={pending} />
          <PasswordField id="admin-new-password" name="password" label="New password" autoComplete="new-password" required minLength={6} maxLength={128} disabled={pending} />
          <PasswordField id="admin-confirm-password" name="confirm" label="Confirm new password" autoComplete="new-password" required minLength={6} maxLength={128} disabled={pending} />
        </>}
        {error && <p role="alert">{error}</p>}
        <div className={styles.controls}>
          <button type="button" className="btn-secondary" disabled={pending} onClick={() => setEditor(null)}>Cancel</button>
          <button type="submit" className="btn-primary" disabled={pending}>{pending ? "Saving…" : profile ? "Save changes" : "Change password"}</button>
        </div>
      </form>
    </FinanceDialog>}
  </div>;
}
