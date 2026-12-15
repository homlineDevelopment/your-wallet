import { fromPaise, toPaise } from "@/lib/finance/money";
import type { Goal, Occurrence } from "./types";

export function goalProgress(goal: Pick<Goal, "target_amount" | "saved_amount" | "target_date" | "status">, today: string) {
  const target = toPaise(goal.target_amount), saved = toPaise(goal.saved_amount);
  const remaining = target > saved ? target - saved : BigInt(0);
  // One saving opportunity per calendar month, including the current month.
  const months = Math.max(1, (Number(goal.target_date.slice(0, 4)) - Number(today.slice(0, 4))) * 12
    + Number(goal.target_date.slice(5, 7)) - Number(today.slice(5, 7)) + 1);
  const divisor = BigInt(months);
  return { remaining: fromPaise(remaining), percent: target > BigInt(0) ? Number(saved * BigInt(10000) / target) / 100 : 0,
    monthly: fromPaise((remaining + divisor - BigInt(1)) / divisor), overdue: goal.status === "ACTIVE" && goal.target_date < today };
}

export function occurrenceStatus(occurrence: Occurrence, today: string) {
  if (occurrence.status !== "PENDING") return occurrence.status;
  return occurrence.due_date < today ? "OVERDUE" : occurrence.due_date === today ? "DUE TODAY" : "UPCOMING";
}

export function paymentTotals(occurrences: Occurrence[], today: string) {
  let upcoming = BigInt(0), overdue = BigInt(0), due = BigInt(0);
  for (const p of occurrences) if (p.status === "PENDING") {
    const amount = toPaise(p.amount);
    if (p.due_date < today) overdue += amount;
    else if (p.due_date === today) due += amount;
    else upcoming += amount;
  }
  return { upcoming: fromPaise(upcoming), overdue: fromPaise(overdue), due: fromPaise(due) };
}
