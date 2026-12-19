export type Balance = { bank_id: string; name: string; total: string; reserved: string; available: string };
export type Goal = { id: string; bank_id: string; name: string; description: string; target_amount: string; saved_amount: string; target_date: string; status: "ACTIVE" | "COMPLETED" | "CANCELLED" | "USED"; reminder_days?: number | null; updated_at: string };
export type Allocation = { id: string; goal_id: string; amount: string; kind: "CONTRIBUTION" | "WITHDRAWAL" | "RELEASE" | "PURCHASE"; created_at: string };
export type Frequency = "WEEKLY" | "MONTHLY" | "QUARTERLY" | "YEARLY";
export type Payment = { id: string; bank_id: string; name: string; description: string; amount: string; frequency: Frequency; next_date: string | null; reminder_days: number; status: "ACTIVE" | "PAUSED" | "CANCELLED"; updated_at: string };
export type Occurrence = { id: string; bank_id: string; payment_id: string; due_date: string; amount: string; status: "PENDING" | "PAID" | "CANCELLED"; paid_amount: string | null; paid_date: string | null; expense_transaction_id: string | null };
export type Notice = { id: string; kind: "UPCOMING" | "DUE" | "OVERDUE" | "GOAL_COMPLETED" | "GOAL_UPCOMING" | "GOAL_DUE" | "GOAL_OVERDUE"; title: string; body: string; goal_id: string | null; occurrence_id: string | null; read_at: string | null; created_at: string };
export type Overview = { savingsFeatures?: boolean; balances: Balance[]; unread: number; notifications: Notice[] };
export type PlanningData = Overview & { goals: Goal[]; allocations: Allocation[]; payments: Payment[]; occurrences: Occurrence[] };
export type LoadResult<T> = { status: "ready"; data: T } | { status: "setup" | "error"; message: string };
export type Expense = { transaction_id: string; activity: string; amount: string; transaction_date: string };
export type PlanningMutation =
  | { kind: "goal-save"; id: string; bankId: string; name: string; description: string; amount: string; date: string; initial: string; version?: string; reminder?: number | null }
  | { kind: "goal-allocation"; id: string; requestId: string; amount: string; withdraw: boolean }
  | { kind: "goal-use"; id: string; requestId: string; amount: string; date: string; activity: string; confirmed: boolean }
  | { kind: "goal-cancel"; id: string; version: string; confirmed: boolean }
  | { kind: "payment-save"; id: string; bankId: string; name: string; description: string; amount: string; date: string; frequency: Frequency; reminder: number; version?: string }
  | { kind: "payment-status"; id: string; status: Payment["status"]; version: string; confirmed: boolean; resumeDate?: string }
  | { kind: "payment-pay"; id: string; requestId: string; amount: string; date: string; existingExpense?: string; confirmed: boolean };
