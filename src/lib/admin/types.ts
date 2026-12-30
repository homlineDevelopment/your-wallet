export type AdminTab = "overview" | "users" | "activity" | "settings";
export type AccountStatus = "ACTIVE" | "SUSPENDED";
export type Overview = { total_registered_users: number; active_users: number; suspended_users: number; total_banks: number; total_transactions: number };
export type GrowthMonth = { month: string; registrations: number };
export type ManagedUser = { user_id: string; full_name: string | null; username: string | null; email: string | null; phone?: string | null;
  role: "USER" | "ADMIN"; status: AccountStatus; registered_at: string; email_verified: boolean; total_count: number };
export type AdminEvent = { id: string; actor_user_id: string | null; actor_source: "APP" | "SQL"; target_user_id: string;
  action: "ROLE_CHANGED" | "STATUS_CHANGED"; previous_value: string; new_value: string; reason: string; created_at: string };
export type AdminFilters = { search: string; status: "" | AccountStatus; role: "" | "USER" | "ADMIN"; page: number };
export type Settings = { fullName: string; username: string; email: string };
export type AdminActionResult = { ok: boolean; message: string };

export type WalletActivity = Pick<ManagedUser, "user_id" | "full_name" | "email" | "status" | "total_count"> & {
  wallet_count: number;
  transaction_count: number;
  balance: string;
};
export type AdminSection = Exclude<AdminTab, "overview">;
