"use client";
import { register } from "@/app/auth/actions";
import { useState, type ChangeEvent } from "react";
import Link from "next/link";
import { AlertCircle, AtSign, Mail, User } from "lucide-react";
import TextField from "@/components/ui/TextField";
import PasswordField from "@/components/ui/PasswordField";
import SubmitButton from "@/components/ui/SubmitButton";
import PasswordStrength, { isPasswordValid } from "./PasswordStrength";

type Values = { fullName: string; username: string; email: string; password: string; confirm: string };
type Errors = Partial<Record<keyof Values, string>>;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const USERNAME_RE = /^[a-z0-9_]{3,30}$/;
const empty: Values = { fullName: "", username: "", email: "", password: "", confirm: "" };

function validate(v: Values): Errors {
  const e: Errors = {};
  const name = v.fullName.trim(), user = v.username, email = v.email.trim();
  if (!name) e.fullName = "Enter your full name.";
  else if (name.length < 2) e.fullName = "Full name looks too short.";

  if (!user) e.username = "Choose a username.";
  else if (/[A-Z]/.test(user)) e.username = "Use lowercase letters only.";
  else if (user.length < 3) e.username = "Username must be at least 3 characters.";
  else if (user.length > 30) e.username = "Username must be 30 characters or fewer.";
  else if (!USERNAME_RE.test(user)) e.username = "Use only lowercase letters, numbers and underscores.";

  if (!email) e.email = "Enter your email address.";
  else if (!EMAIL_RE.test(email)) e.email = "Enter a valid email address.";

  if (!v.password) e.password = "Create a password.";
  else if (!isPasswordValid(v.password)) e.password = "Your password doesn’t meet all the requirements yet.";

  if (!v.confirm) e.confirm = "Confirm your password.";
  else if (v.confirm !== v.password) e.confirm = "Passwords don’t match.";
  return e;
}

export default function RegisterForm() {
  const [values, setValues] = useState<Values>(empty);
  const [errors, setErrors] = useState<Errors>({});
  const [loading, setLoading] = useState(false);
  const [formError, setFormError] = useState("");

  const update = (key: keyof Values) => (e: ChangeEvent<HTMLInputElement>) => {
    setValues((v) => ({ ...v, [key]: e.target.value }));
    if (errors[key]) setErrors((er) => ({ ...er, [key]: undefined }));
    if (formError) setFormError("");
  };

  async function submit(formData: FormData) {
    const submitted: Values = {
      fullName: String(formData.get("fullName") ?? ""),
      username: String(formData.get("username") ?? ""),
      email: String(formData.get("email") ?? ""),
      password: String(formData.get("password") ?? ""),
      confirm: String(formData.get("confirm") ?? ""),
    };
    const found = validate(submitted);
    setErrors(found); setFormError("");
    const first = (Object.keys(found) as (keyof Values)[])[0];
    if (first) return document.getElementById(first)?.focus();

    if (loading) return;
    setLoading(true);
    try { const result = await register(submitted); setFormError(result.message); }
    catch { setFormError("Unable to register right now. Please try again."); }
    finally { setLoading(false); setValues(v => ({ ...v, password: "", confirm: "" })); }
  }
  return (
    <>
      <h1 className="auth-title">Create your account</h1>
      <p className="auth-copy">One account. Your own wallets. A clear record of every rupee.</p>

      <form action={submit} noValidate className="mt-6 space-y-3.5">
        {formError && (
          <div role={formError.startsWith("If registration") ? "status" : "alert"} className={formError.startsWith("If registration") ? "notice-info" : "notice-error"}>
            <AlertCircle size={15} className="mt-0.5 shrink-0" /> {formError}
          </div>
        )}
        <TextField id="fullName" name="fullName" label="Full name" autoComplete="name" placeholder="Anjali Menon" icon={<User size={15} />}
          value={values.fullName} onChange={update("fullName")} error={errors.fullName} />
        <TextField id="username" name="username" label="Username" autoComplete="username" autoCapitalize="none" spellCheck={false}
          placeholder="anjali_menon" icon={<AtSign size={15} />} value={values.username} onChange={update("username")}
          hint="3–30 characters: lowercase letters, numbers and underscores." error={errors.username} />
        <TextField id="email" name="email" type="email" label="Email address" autoComplete="email" placeholder="you@example.com" icon={<Mail size={15} />}
          value={values.email} onChange={update("email")} error={errors.email} />
        <div>
          <PasswordField id="password" name="password" label="Password" autoComplete="new-password" placeholder="Create a strong password"
            value={values.password} onChange={update("password")} error={errors.password} />
          <PasswordStrength password={values.password} />
        </div>
        <PasswordField id="confirm" name="confirm" label="Confirm password" autoComplete="new-password" placeholder="Re-enter your password"
          value={values.confirm} onChange={update("confirm")} error={errors.confirm} />
        <div className="pt-2"><SubmitButton loading={loading} loadingText="Creating account…">Create Account</SubmitButton></div>
      </form>

      <p className="mt-5 border-t border-white/5 pt-4 text-center text-xs text-zinc-500">
        Already have an account?{" "}
        <Link href="/login" className="auth-link">Sign In</Link>
      </p>
    </>
  );
}
