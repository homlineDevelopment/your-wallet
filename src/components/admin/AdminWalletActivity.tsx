"use client";

import { useRef, useState, useTransition } from "react";
import { unstable_rethrow } from "next/navigation";
import { changeAccountStatus } from "@/app/admin/actions";
import type { AdminFilters, WalletActivity } from "@/lib/admin/types";
import FinanceDialog from "@/components/finance/FinanceDialog";
import AdminDirectory from "./AdminDirectory";
import styles from "./Admin.module.css";

export default function AdminWalletActivity({ filters, activity }: { filters: AdminFilters; activity: WalletActivity[] }) {
  const [selected, setSelected] = useState<WalletActivity | null>(null);
  const [notice, setNotice] = useState("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  const busy = useRef(false);
  const suspend = selected?.status === "ACTIVE";
  const action = suspend ? "Suspend account" : "Reactivate account";

  function confirm() {
    if (!selected || !reason.trim() || busy.current) return;
    busy.current = true;
    setError("");
    startTransition(async () => {
      try {
        const result = await changeAccountStatus({
          userId: selected.user_id, status: suspend ? "SUSPENDED" : "ACTIVE", reason: reason.trim(),
        });
        if (!result.ok) return setError(result.message);
        setSelected(null);
        setNotice(result.message);
      } catch (err) {
        unstable_rethrow(err);
        setError("Connection interrupted. Refresh to check the account before retrying.");
      } finally {
        busy.current = false;
      }
    });
  }

  return <>
    {notice && <p className="notice-info mb-4" role="status">{notice}</p>}
    <AdminDirectory activity={activity} filters={filters} onStatus={row => {
      setNotice(""); setError(""); setReason(""); setSelected(row);
    }} />
    {selected && <FinanceDialog title={action + "?"} busy={pending} onClose={() => setSelected(null)}
      description={suspend ? "This user will lose access to their account, including existing sessions. Their records will be kept."
        : "This user will regain access to their account and wallet records."}>
      <form className={styles.editor} action={confirm}>
        <div className={styles.target}>
          <strong>{selected.full_name || "User"}</strong>
          <span>{selected.email || selected.user_id}</span>
        </div>
        <label>Reason for {suspend ? "suspension" : "reactivation"}
          <textarea required maxLength={500} rows={3} value={reason} disabled={pending}
            onChange={event => setReason(event.target.value)} placeholder="Recorded in the admin activity log" />
        </label>
        {error && <p role="alert">{error}</p>}
        <div className={styles.controls}>
          <button type="button" className="btn-secondary" disabled={pending} onClick={() => setSelected(null)}>Cancel</button>
          <button type="submit" className="btn-primary" data-suspend={suspend} disabled={pending || !reason.trim()}>
            {pending ? "Saving…" : action}
          </button>
        </div>
      </form>
    </FinanceDialog>}
  </>;
}
