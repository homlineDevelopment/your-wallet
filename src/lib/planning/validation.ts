import { validDate, validUuid, validVersion } from "@/lib/finance/validation";
import { indianToday, toPaise } from "@/lib/finance/money";
import type { PlanningMutation } from "./types";

export function validPlanningDate(value: unknown): value is string {
  return typeof value === "string" && value >= "1900-01-01" && validDate(value, "9999-12-31");
}
export function validPlanningAmount(value: unknown, allowZero = false): value is string {
  if (typeof value !== "string" || !/^\d{1,16}(\.\d{1,2})?$/.test(value)) return false;
  const paise = toPaise(value);
  return (allowZero ? paise >= BigInt(0) : paise > BigInt(0)) && paise < BigInt("1000000000000000000");
}
export function validatePlanning(input: PlanningMutation): string | null {
  if (!input || !validUuid(input.id)) return "Refresh and try again. The record identifier is invalid.";
  if (input.kind === "goal-save" || input.kind === "payment-save") {
    if (!validUuid(input.bankId) || typeof input.name !== "string" || !input.name.trim() || [...input.name.trim()].length > 100
      || /[\u0000-\u001f\u007f]/.test(input.name) || typeof input.description !== "string" || input.description.length > 1000)
      return "Choose a wallet, a name of 1–100 characters and a description of at most 1,000 characters.";
    if (!validPlanningAmount(input.amount) || !validPlanningDate(input.date)) return "Enter a positive INR amount (up to two decimals) and a valid date from 1900 to 9999.";
    if (input.version !== undefined && !validVersion(input.version)) return "Refresh this record before editing.";
    if (input.kind === "goal-save" && (!validPlanningAmount(input.initial, true) || (input.version && toPaise(input.initial) !== BigInt(0)))) return "Enter a valid initial amount. Use contributions to change an existing goal's savings.";
    if (input.kind === "goal-save" && input.reminder !== undefined && input.reminder !== null && ![0,1,3,7].includes(input.reminder)) return "Choose a supported goal reminder period.";
    if (input.kind === "payment-save" && (!['WEEKLY','MONTHLY','QUARTERLY','YEARLY'].includes(input.frequency) || ![0,1,3,7].includes(input.reminder))) return "Choose a supported frequency and reminder period.";
    return null;
  }
  if (input.kind === "goal-allocation") return validUuid(input.requestId) && validPlanningAmount(input.amount) && typeof input.withdraw === "boolean" ? null : "Enter a positive INR amount with at most two decimals.";
  if (input.kind === "goal-use") return input.confirmed === true && validUuid(input.requestId) && validPlanningAmount(input.amount)
    && validPlanningDate(input.date) && input.date <= indianToday() && typeof input.activity === "string" && Boolean(input.activity.trim())
    && [...input.activity.trim()].length <= 200 && !/[\u0000-\u001f\u007f]/.test(input.activity) ? null : "Confirm the purchase, a positive amount, activity and a date no later than today.";
  if (input.kind === "goal-cancel") return validVersion(input.version) && input.confirmed === true ? null : "Confirm cancellation and refresh the goal first.";
  if (input.kind === "payment-status") {
    if (!validVersion(input.version) || input.confirmed !== true || !['ACTIVE','PAUSED','CANCELLED'].includes(input.status)) return "Confirm this schedule change.";
    if (input.status === "ACTIVE" && (!validPlanningDate(input.resumeDate) || input.resumeDate < indianToday())) return "Choose a resume date on or after today.";
    return null;
  }
  if (input.kind === "payment-pay") return input.confirmed === true && validUuid(input.requestId) && validPlanningAmount(input.amount)
    && validPlanningDate(input.date) && input.date <= indianToday() && (!input.existingExpense || validUuid(input.existingExpense)) ? null : "Confirm the actual amount and payment date. Payments cannot be dated in the future.";
  return "Unsupported operation.";
}
