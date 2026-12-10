import { Check, Circle } from "lucide-react";

export const passwordRules = [
  { id: "len", label: "At least 8 characters", test: (p: string) => p.length >= 8 },
  { id: "case", label: "Upper & lowercase letters", test: (p: string) => /[a-z]/.test(p) && /[A-Z]/.test(p) },
  { id: "num", label: "At least one number", test: (p: string) => /\d/.test(p) },
  { id: "sym", label: "One special character", test: (p: string) => /[^A-Za-z0-9]/.test(p) },
];

export const isPasswordValid = (p: string) => passwordRules.every((r) => r.test(p));

const levels = [
  { label: "", bar: "" },
  { label: "Weak", bar: "bg-rose-400" },
  { label: "Fair", bar: "bg-amber-400" },
  { label: "Good", bar: "bg-emerald-500/70" },
  { label: "Strong", bar: "bg-emerald-400" },
];

export function getStrength(p: string): number {
  if (!p) return 0;
  const met = passwordRules.filter((r) => r.test(p)).length;
  if (met <= 2) return 1;
  if (met === 3) return 2;
  return p.length >= 12 ? 4 : 3;
}

export default function PasswordStrength({ password }: { password: string }) {
  const level = getStrength(password);
  return (
    <div className="mt-3" aria-live="polite">
      <div className="flex items-center gap-3">
        <div className="flex flex-1 gap-1.5">
          {[1, 2, 3, 4].map((i) => (
            <span key={i} className={`h-1.5 flex-1 rounded-full transition-colors duration-300 ${i <= level ? levels[level].bar : "bg-white/10"}`} />
          ))}
        </div>
        <span className="w-12 text-right text-[10px] font-medium text-zinc-500">{levels[level].label}</span>
      </div>
      <ul className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1.5">
        {passwordRules.map((r) => {
          const ok = r.test(password);
          return (
            <li key={r.id} className={`flex items-center gap-2 text-[10px] transition-colors ${ok ? "text-emerald-400" : "text-zinc-500"}`}>
              {ok ? <Check size={14} className="text-emerald-400" /> : <Circle size={14} className="text-zinc-600" />}
              {r.label}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
