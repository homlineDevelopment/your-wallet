export type TransactionType = "Income" | "Expense";
export type TransactionRecord = {
  transaction_id: string;
  activity: string;
  amount: string;
  transaction_type: TransactionType;
  transaction_date: string;
  created_at: string;
  updated_at: string;
};
export type AgeReference = { age: number | null; date: string | null };
export type MonthSummary = {
  month: string; income: string; expenses: string; net: string;
  open: string; high: string; low: string; close: string; count: number;
};
export type AgeEarnings = { age: number | null; income: string; count: number; percent: number };
export type FinancialReport = {
  balance: string; monthlyIncome: string; monthlyExpenses: string; totalIncome: string;
  months: MonthSummary[];
  age: { current: number; currentIncome: string; groups: AgeEarnings[] } | null;
};
export type BankSnapshot = {
  report: FinancialReport; transactions: TransactionRecord[]; count: number;
  page: number; pages: number; pageSize: number;
  cachedTransactions?: TransactionRecord[];
};
export type TransactionInput = {
  bankId: string; transactionId: string; activity: string; amount: string;
  date: string; type: TransactionType; updatedAt?: string;
};
export type Field = "activity" | "amount" | "date";
export type MutationResult = { ok: true } | { ok: false; message: string; field?: Field };
export type ChartRange = "6M" | "1Y" | "ALL";
