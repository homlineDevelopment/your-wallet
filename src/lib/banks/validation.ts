export type CreateBankInput = { requestId: string; name: string; age: string };
export type BankField = "name" | "age" | "form";
export type BankValidation =
  | { ok: true; requestId: string; name: string; age: number | null }
  | { ok: false; message: string; field: BankField };

export function normalizeWalletName(value: unknown): string | null {
  const name = typeof value === "string" ? value.trim() : "";
  return name && [...name].length <= 80 && !/[\u0000-\u001f\u007f]/.test(name) ? name : null;
}

export function validateBankInput(input: unknown): BankValidation {
  if (!input || typeof input !== "object") return { ok: false, field: "form", message: "Check the wallet details and try again." };
  const value = input as Record<string, unknown>;
  if (typeof value.requestId !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value.requestId)) {
    return { ok: false, field: "form", message: "Reopen the dialog and try again." };
  }
  const name = normalizeWalletName(value.name);
  if (!name) {
    return { ok: false, field: "name", message: "Enter a wallet name between 1 and 80 characters." };
  }
  if (typeof value.age !== "string") return { ok: false, field: "age", message: "Enter a whole-number age, or leave it blank." };
  const ageText = value.age.trim();
  if (ageText && (!/^\d{1,3}$/.test(ageText) || Number(ageText) > 120)) {
    return { ok: false, field: "age", message: "Enter a whole-number age between 0 and 120." };
  }
  return { ok: true, requestId: value.requestId, name, age: ageText ? Number(ageText) : null };
}

/** A display estimate only: the reference date is used as an assumed birthday. */
export function estimatedOwnerAge(age: number | null, referenceDate: string | null, today: string): number | null {
  if (age === null || !referenceDate || !/^\d{4}-\d{2}-\d{2}$/.test(referenceDate) || !/^\d{4}-\d{2}-\d{2}$/.test(today)) return null;
  const anniversaryPassed = today.slice(5) >= referenceDate.slice(5);
  return Math.max(age, age + Number(today.slice(0,4)) - Number(referenceDate.slice(0,4)) - (anniversaryPassed ? 0 : 1));
}
