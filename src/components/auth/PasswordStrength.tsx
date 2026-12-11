import { validPassword } from "@/lib/auth/validation";

export const isPasswordValid = validPassword;

export default function PasswordStrength({ password }: { password: string }) {
  return <p className={`mt-2 text-[11px] ${validPassword(password) ? "text-emerald-400" : "text-zinc-500"}`}>
    Use 8-128 characters. No special characters or mixed case required.
  </p>;
}
