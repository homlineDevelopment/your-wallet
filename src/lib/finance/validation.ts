import { fromPaise, toPaise } from "./money";
import type { Field, TransactionInput } from "./types";

export function validUuid(value: unknown): value is string {
  return typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}
export function validVersion(value: unknown): value is string {
  return typeof value === "string" && value.length <= 40 && /^\d{4}-\d{2}-\d{2}T/.test(value) && Number.isFinite(Date.parse(value));
}
export function validDate(value: unknown, today: string): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value < "0001-01-01" || value > today) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}
export function validateTransaction(input: unknown, today: string):
  | { ok: true; value: TransactionInput }
  | { ok: false; message: string; field?: Field } {
  if (!input || typeof input !== "object") return { ok: false, message: "Check the transaction details and try again." };
  const value = input as Record<string, unknown>;
  if (!validUuid(value.bankId) || !validUuid(value.transactionId) || !["Income", "Expense"].includes(value.type as string)) return { ok: false, message: "Reopen the transaction form and try again." };
  const activity = typeof value.activity === "string" ? value.activity.trim() : "";
  if (!activity || [...activity].length > 200 || /[\u0000-\u001f\u007f]/.test(activity)) return { ok: false, field: "activity", message: "Enter an activity between 1 and 200 characters." };
  // Validate the raw string before any parsing or database coercion can round it.
  if (typeof value.amount !== "string" || value.amount.length > 20 || !/^\d{1,16}(\.\d{1,2})?$/.test(value.amount.trim())) return { ok: false, field: "amount", message: "Enter a positive INR amount with at most two decimal places. Do not use commas or exponents." };
  const paise = toPaise(value.amount.trim());
  if (paise <= BigInt("0") || paise >= BigInt("1000000000000000000")) return { ok: false, field: "amount", message: "Amount must be greater than zero and below 10,000,000,000,000,000 INR." };
  if (!validDate(value.date, today)) return { ok: false, field: "date", message: "Choose a valid date on or before today in Asia/Kolkata." };
  if (value.updatedAt !== undefined && !validVersion(value.updatedAt)) return { ok: false, message: "This transaction version is invalid. Refresh and try again." };
  return { ok: true, value: { bankId: value.bankId, transactionId: value.transactionId, activity, amount: fromPaise(paise), date: value.date, type: value.type as TransactionInput["type"], updatedAt: value.updatedAt as string | undefined } };
}


