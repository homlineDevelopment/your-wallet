import Link from "next/link";
import { Search, Users, UserCheck, UserMinus } from "lucide-react";
import type { AdminFilters, ManagedUser, Overview, WalletActivity } from "@/lib/admin/types";
import { formatMoney } from "@/lib/finance/money";
import AdminPagination from "./AdminPagination";
import styles from "./Admin.module.css";

export function AccountTotals({ totals }: { totals: Overview | null }) {
  const metrics = [
    { icon: Users, label: "Total users", value: totals?.total_registered_users },
    { icon: UserCheck, label: "Active", value: totals?.active_users },
    { icon: UserMinus, label: "Suspended", value: totals?.suspended_users },
  ];
  return <dl className={styles.totals}>{metrics.map(({ icon: Icon, label, value }) =>
    <div key={label}><dt><Icon size={19} />{label}</dt><dd>{value?.toLocaleString("en-IN") ?? "—"}</dd></div>
  )}</dl>;
}

type Props = { filters: AdminFilters } & (
  { accounts: ManagedUser[]; onSelect: (account: ManagedUser) => void; activity?: never; onStatus?: never } |
  { activity: WalletActivity[]; onStatus: (account: WalletActivity) => void; accounts?: never; onSelect?: never }
);
const registered = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });

export default function AdminDirectory({ filters, accounts, activity, onSelect, onStatus }: Props) {
  const tab = activity ? "activity" : "users";
  const base = "/admin/dashboard?tab=" + tab;
  const rows = activity ?? accounts;
  const total = rows[0]?.total_count;
  const columns = activity ? ["User", "Status", "Wallets", "Transactions", "Balance (INR)", "Access"] :
    ["User", "Role", "Status", "Registered", "Details"];
  return <section className={styles.directory} aria-label={activity ? "Wallet activity" : "User directory"}>
    <form action="/admin/dashboard" method="get" className={styles.toolbar}>
      <input type="hidden" name="tab" value={tab} />
      <label className={styles.search}><Search size={17} /><input aria-label="Search users" type="search" name="q" defaultValue={filters.search}
        maxLength={100} placeholder="Search name or email" /></label>
      <select name="status" aria-label="Account status" defaultValue={filters.status}>
        <option value="">All statuses</option><option value="ACTIVE">Active</option><option value="SUSPENDED">Suspended</option>
      </select>
      <button className="btn-primary" type="submit">Search</button>
      {(filters.search || filters.status) && <Link href={base}>Clear</Link>}
    </form>
    {rows.length === 0 ? <div className={styles.empty}><h2>No users found</h2><Link href={base}>Show all users</Link></div> :
      <table className={styles.table} data-activity={activity ? "true" : undefined}>
        <thead><tr>{columns.map(column => <th scope="col" key={column}>{column}</th>)}</tr></thead>
        <tbody>{rows.map(row => {
          const name = row.full_name || ("username" in row && row.username) || row.email || "Unknown user";
          const status = <span className={styles.status} data-active={row.status === "ACTIVE"}>{row.status === "ACTIVE" ? "Active" : "Suspended"}</span>;
          return <tr key={row.user_id}>
            <th scope="row"><div className={styles.person}><span className={styles.avatar}>{name.slice(0, 1).toUpperCase()}</span>
              <div><strong>{name}</strong><small>{row.email || "No email"}</small></div></div></th>
            {"wallet_count" in row ? <>
              <td data-label="Status">{status}</td>
              <td data-label="Wallets">{row.wallet_count.toLocaleString("en-IN")}</td>
              <td data-label="Transactions">{row.transaction_count.toLocaleString("en-IN")}</td>
              <td data-label="Balance"><strong>{formatMoney(row.balance)}</strong></td>
              <td><button type="button" data-suspend={row.status === "ACTIVE"}
                aria-label={`${row.status === "ACTIVE" ? "Suspend" : "Reactivate"} ${name}`}
                onClick={() => onStatus?.(row)}>{row.status === "ACTIVE" ? "Suspend" : "Reactivate"}</button></td>
            </> : <>
              <td data-label="Role">{row.role === "ADMIN" ? "Admin" : "User"}</td>
              <td data-label="Status">{status}</td>
              <td data-label="Registered">{registered.format(new Date(row.registered_at))}</td>
              <td><button type="button" aria-label={`View details for ${name}`} onClick={() => onSelect?.(row)}>View details</button></td>
            </>}
          </tr>;
        })}</tbody>
      </table>}
    <div className={styles.paging}>
      {total !== undefined && <span>{total.toLocaleString("en-IN")} {total === 1 ? "result" : "results"}</span>}
      <AdminPagination page={filters.page} hasNext={filters.page < 5001 && filters.page * 20 < (total ?? 0)}
        href={`${base}&q=${encodeURIComponent(filters.search)}&status=${filters.status}`} />
    </div>
  </section>;
}
