import { fromPaise, shiftMonth, toPaise } from "./money";
import type { AgeReference, ChartRange, FinancialReport, MonthSummary, TransactionRecord } from "./types";

/** An assumed birthday, not an actual DOB. Clamp 29 February in a non-leap year. */
export function estimatedBirthDate(reference: AgeReference): string | null {
  if (reference.age === null || !reference.date) return null;
  const year = Number(reference.date.slice(0, 4)) - reference.age;
  const monthDay = reference.date.slice(5);
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  return `${String(year).padStart(4, "0")}-${monthDay === "02-29" && !leap ? "02-28" : monthDay}`;
}
export function ageAt(date: string, birthday: string): number | null {
  if (date < birthday) return null;
  return Number(date.slice(0, 4)) - Number(birthday.slice(0, 4)) - (date.slice(5) < birthday.slice(5) ? 1 : 0);
}
export function transactionOrder(a: TransactionRecord, b: TransactionRecord): number {
  return a.transaction_date.localeCompare(b.transaction_date) || a.created_at.localeCompare(b.created_at) || a.transaction_id.localeCompare(b.transaction_id);
}
export function buildReport(records: TransactionRecord[], today: string, reference: AgeReference): FinancialReport {
  return reportFromChronologicalRows(records.toSorted(transactionOrder), today, reference);
}

export function reportFromChronologicalRows(records: TransactionRecord[], today: string, reference: AgeReference): FinancialReport {
  const rows = records.filter(row => row.transaction_date <= today);
  const birthday = estimatedBirthDate(reference);
  const currentAge = birthday ? ageAt(today, birthday) : null;
  const groups = new Map<number | null, { income: bigint; count: number }>();
  const buckets = new Map<string, bigint[]>();
  let totalIncome = BigInt("0"), balance = BigInt("0"), monthlyIncome = BigInt("0"), monthlyExpenses = BigInt("0");
  for (const row of rows) {
    const month = row.transaction_date.slice(0, 7);
    if (!buckets.has(month)) buckets.set(month, []);
    const amount = toPaise(row.amount);
    const income = row.transaction_type === "Income";
    const change = income ? amount : -amount;
    buckets.get(month)!.push(change);
    balance += change;
    if (income) totalIncome += amount;
    if (month === today.slice(0, 7)) { if (income) monthlyIncome += amount; else monthlyExpenses += amount; }
    if (birthday && income) {
      const age = ageAt(row.transaction_date, birthday);
      const group = groups.get(age) ?? { income: BigInt("0"), count: 0 };
      group.income += amount; group.count++; groups.set(age, group);
    }
  }
  const months: MonthSummary[] = [];
  let running = BigInt("0");
  if (rows.length) {
    for (let month = rows[0].transaction_date.slice(0, 7); month <= today.slice(0, 7); month = shiftMonth(month, 1)) {
      const open = running;
      let high = open, low = open, income = BigInt("0"), expenses = BigInt("0");
      const entries = buckets.get(month) ?? [];
      for (const change of entries) {
        if (change > BigInt(0)) income += change;
        else expenses -= change;
        running += change;
        if (running > high) high = running;
        if (running < low) low = running;
      }
      months.push({ month, open: fromPaise(open), close: fromPaise(running), high: fromPaise(high), low: fromPaise(low), income: fromPaise(income), expenses: fromPaise(expenses), net: fromPaise(income - expenses), count: entries.length });
    }
  }
  const maxAgeIncome = [...groups.values()].reduce((max, group) => group.income > max ? group.income : max, BigInt("0"));
  return {
    balance: fromPaise(balance), monthlyIncome: fromPaise(monthlyIncome), monthlyExpenses: fromPaise(monthlyExpenses), totalIncome: fromPaise(totalIncome), months,
    age: currentAge === null ? null : {
      current: currentAge, currentIncome: fromPaise(groups.get(currentAge)?.income ?? BigInt("0")),
      groups: [...groups.entries()].sort(([a], [b]) => (b ?? -1) - (a ?? -1)).map(([age, group]) => ({ age, income: fromPaise(group.income), count: group.count, percent: maxAgeIncome ? Number(group.income * BigInt("10000") / maxAgeIncome) / 100 : 0 })),
    },
  };
}
export function chartMonths(months: MonthSummary[], range: ChartRange, today: string): MonthSummary[] {
  if (!months.length || range === "ALL") return months;
  const start = shiftMonth(today.slice(0, 7), range === "6M" ? -5 : -11);
  const result = months.filter(row => row.month >= start);
  for (let month = start; month < months[0].month; month = shiftMonth(month, 1)) {
    result.unshift({ month, open: "0.00", close: "0.00", high: "0.00", low: "0.00", income: "0.00", expenses: "0.00", net: "0.00", count: 0 });
  }
  return result.sort((a, b) => a.month.localeCompare(b.month));
}

