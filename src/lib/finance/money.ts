/** Exact integer paise throughout calculations. Numbers are only used for chart pixels. */
export function toPaise(value: string): bigint {
  if (!/^-?\d+(\.\d{1,2})?$/.test(value)) throw new Error("Invalid monetary value");
  const negative = value.startsWith("-");
  const [whole, fraction = ""] = (negative ? value.slice(1) : value).split(".");
  const result = BigInt(whole) * BigInt("100") + BigInt(fraction.padEnd(2, "0"));
  return negative ? -result : result;
}
export function fromPaise(value: bigint): string {
  const absolute = value < BigInt("0") ? -value : value;
  return `${value < BigInt("0") ? "-" : ""}${absolute / BigInt("100")}.${String(absolute % BigInt("100")).padStart(2, "0")}`;
}
const wholeFormat = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 });
export function formatMoney(value: string): string {
  const paise = toPaise(value);
  const absolute = paise < BigInt("0") ? -paise : paise;
  return `${paise < BigInt("0") ? "−" : ""}₹${wholeFormat.format(absolute / BigInt("100"))}.${String(absolute % BigInt("100")).padStart(2, "0")}`;
}
const todayFormat = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" });
export function indianToday(now = new Date()): string {
  const parts = todayFormat.formatToParts(now);
  return ["year", "month", "day"].map(type => parts.find(part => part.type === type)!.value).join("-");
}
const dateFormat = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric" });
export function formatDate(value: string): string {
  return dateFormat.format(new Date(`${value}T00:00:00+05:30`));
}
const monthFormat = new Intl.DateTimeFormat("en-IN", { timeZone: "UTC", month: "short", year: "numeric" });
export function monthLabel(value: string): string {
  return monthFormat.format(new Date(`${value}-01T00:00:00Z`));
}
export function shiftMonth(month: string, offset: number): string {
  const index = Number(month.slice(0, 4)) * 12 + Number(month.slice(5)) - 1 + offset;
  return `${String(Math.floor(index / 12)).padStart(4, "0")}-${String(index % 12 + 1).padStart(2, "0")}`;
}

