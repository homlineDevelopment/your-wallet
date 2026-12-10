// All records in this module are illustrative mock data. No database is queried.
export const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
export const YEARS = [2024, 2025, 2026];
export const PERIODS = ["Daily", "Weekly", "Monthly", "Yearly"] as const;
export type Period = (typeof PERIODS)[number];
export type ChartPoint = { name: string; income: number; expense: number };
export type MockFolder = { name: string; income: number; expense: number; custom?: boolean };
export type MockTransaction = {
  id: string; date: string; activity: string; category: string; folder: string;
  method: string; type: "Income" | "Expense"; amount: number;
};
export const PALETTE = ["#0B3B2E", "#B8913A", "#3F7D63", "#D9C28A", "#7FA895", "#8A6D2B"];
export const inr = (value: number) => new Intl.NumberFormat("en-IN", {
  style: "currency", currency: "INR", maximumFractionDigits: 0,
}).format(value);
export const MOCK_DATE = new Intl.DateTimeFormat("en-IN", {
  weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Kolkata",
}).format(new Date("2026-12-07T12:00:00+05:30"));

const baseFolders: MockFolder[] = [
  { name: "Personal", income: 98500, expense: 61200 },
  { name: "Business", income: 52000, expense: 31800 },
  { name: "Family", income: 8000, expense: 18400 },
  { name: "Travel Fund", income: 0, expense: 6300, custom: true },
];
const baseTransactions = [
  { id: "salary", day: "07", activity: "Salary – Acme Pvt Ltd", category: "Salary", folder: "Personal", method: "Bank Transfer", type: "Income", amount: 85000 },
  { id: "rent", day: "06", activity: "Apartment rent", category: "Housing", folder: "Personal", method: "UPI", type: "Expense", amount: 32000 },
  { id: "invoice", day: "05", activity: "Client invoice #218", category: "Freelance", folder: "Business", method: "Bank Transfer", type: "Income", amount: 42000 },
  { id: "groceries", day: "04", activity: "Big Basket groceries", category: "Food & Dining", folder: "Family", method: "Card", type: "Expense", amount: 4850 },
  { id: "travel", day: "03", activity: "Kochi weekend trip", category: "Travel", folder: "Travel Fund", method: "UPI", type: "Expense", amount: 6300 },
  { id: "electricity", day: "02", activity: "KSEB electricity bill", category: "Utilities", folder: "Family", method: "UPI", type: "Expense", amount: 2140 },
] satisfies (Omit<MockTransaction, "date"> & { day: string })[];

export function getMockOverview(month: number, year: number) {
  // Deterministic variations make date filters demonstrable without persistence.
  const factor = (0.7 + month * (0.3 / 11)) * (1 + (year - 2026) * 0.08);
  const scale = (n: number) => Math.round(n * factor);
  const folders = baseFolders.map(f => ({ ...f, income: scale(f.income), expense: scale(f.expense) }));
  const income = folders.reduce((sum, f) => sum + f.income, 0);
  const expense = folders.reduce((sum, f) => sum + f.expense, 0);
  const transactions: MockTransaction[] = baseTransactions.map(({ day, ...t }) => ({
    ...t, amount: scale(t.amount), date: `${day} ${MONTHS[month].slice(0, 3)} ${year}`,
  }));
  const weights = [32000, 18400, 9600, 14200, 7800, 6300];
  const names = ["Housing", "Food & Dining", "Transport", "Shopping", "Utilities", "Others"];
  let allocated = 0;
  const categories = names.map((name, i) => {
    const value = i === names.length - 1 ? expense - allocated : Math.round(expense * weights[i] / 88300);
    allocated += value;
    return { name, value };
  });
  const points = (labels: string[], incomes: number[], expenses: number[]): ChartPoint[] =>
    labels.map((name, i) => ({ name, income: scale(incomes[i]), expense: scale(expenses[i]) }));
  const series: Record<Period, ChartPoint[]> = {
    Daily: points(["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"], [0, 52000, 0, 3200, 18000, 0, 4500], [1800, 6400, 2300, 9100, 4200, 12800, 3600]),
    Weekly: points(["W1", "W2", "W3", "W4"], [85000, 12000, 41000, 20500], [32000, 28500, 35400, 21800]),
    Monthly: points(Array.from({ length: 6 }, (_, i) => MONTHS[(month + 7 + i) % 12].slice(0, 3)), [118000, 124000, 121000, 133000, 128000, income / factor], [84000, 91000, 88000, 97500, 93200, expense / factor]),
    Yearly: points(Array.from({ length: 5 }, (_, i) => String(year - 4 + i)), [820000, 990000, 1180000, 1390000, 1520000], [610000, 702000, 811000, 960000, 1085000]),
  };
  return { income, expense, balance: scale(846300), folders, transactions, categories, series };
}
export type MockOverview = ReturnType<typeof getMockOverview>;
export const MOCK_PAYMENTS = [
  { name: "UPI", value: 46 }, { name: "Card", value: 28 },
  { name: "Bank Transfer", value: 14 }, { name: "Cash", value: 12 },
];
