"use client";
import { unstable_rethrow } from "next/navigation";
import { register } from "@/app/auth/actions";
import { useState, type ChangeEvent } from "react";
import Link from "next/link";
import { AlertCircle, Mail, Phone, User } from "lucide-react";
import TextField from "@/components/ui/TextField";
import PasswordField from "@/components/ui/PasswordField";
import SubmitButton from "@/components/ui/SubmitButton";
import { validPassword } from "@/lib/auth/validation";
import { normalizePhone } from "@/lib/auth/phone";

type Values = { fullName: string; email: string; phone: string; password: string; confirm: string };
type Errors = Partial<Record<keyof Values, string>>;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const empty: Values = { fullName: "", email: "", phone: "", password: "", confirm: "" };

function validate(v: Values): Errors {
  const e: Errors = {};
  const name = v.fullName.trim(), email = v.email.trim();
  if (!name) e.fullName = "Enter your full name.";
  else if (name.length < 2) e.fullName = "Full name looks too short.";

  if (!email) e.email = "Enter your email address.";
  else if (!EMAIL_RE.test(email)) e.email = "Enter a valid email address.";
  if (!normalizePhone(v.phone)) e.phone = "Enter a 10-digit Indian mobile number or a number with its country code.";

  if (!v.password) e.password = "Create a password.";
  else if (!validPassword(v.password)) e.password = "Use at least 6 characters.";

  if (!v.confirm) e.confirm = "Confirm your password.";
  else if (v.confirm !== v.password) e.confirm = "Passwords don’t match.";
  return e;
}

export default function RegisterForm() {
  const [values, setValues] = useState<Values>(empty);
  const [errors, setErrors] = useState<Errors>({});
  const [loading, setLoading] = useState(false);
  const [formError, setFormError] = useState("");
  const [registered, setRegistered] = useState(false);

  const update = (key: keyof Values) => (e: ChangeEvent<HTMLInputElement>) => {
    setValues((v) => ({ ...v, [key]: e.target.value }));
    if (errors[key]) setErrors((er) => ({ ...er, [key]: undefined }));
    if (formError) setFormError("");
    setRegistered(false);
  };

  async function submit(formData: FormData) {
    const submitted: Values = {
      fullName: String(formData.get("fullName") ?? ""),
      email: String(formData.get("email") ?? ""),
      phone: String(formData.get("phone") ?? ""),
      password: String(formData.get("password") ?? ""),
      confirm: String(formData.get("confirm") ?? ""),
    };
    const found = validate(submitted);
    setErrors(found); setFormError(""); setRegistered(false);
    const first = (Object.keys(found) as (keyof Values)[])[0];
    if (first) return document.getElementById(first)?.focus();

    if (loading) return;
    setLoading(true);
    try { const result = await register(submitted); setFormError(result.message); setRegistered(result.ok); }
    catch (error) { unstable_rethrow(error); setFormError("Unable to register right now. Please try again."); }
    finally { setLoading(false); setValues(v => ({ ...v, password: "", confirm: "" })); }
  }
  return (
    <>
      <h1 className="auth-title">Create your account</h1>
      <p className="auth-copy">One account. Your own wallets. A clear record of every rupee.</p>

      <form action={submit} noValidate className="mt-6 space-y-3.5">
        {formError && (
          <div role={registered ? "status" : "alert"} className={registered ? "notice-info" : "notice-error"}>
            <AlertCircle size={15} className="mt-0.5 shrink-0" /> {formError}
            {registered && <Link href="/login" className="auth-link whitespace-nowrap">Sign in</Link>}
          </div>
        )}
        <TextField id="fullName" name="fullName" label="Full name" autoComplete="name" placeholder="Anjali Menon" icon={<User size={15} />}
          value={values.fullName} onChange={update("fullName")} error={errors.fullName} />
        <TextField id="email" name="email" type="email" label="Email address" autoComplete="email" placeholder="you@example.com" icon={<Mail size={15} />}
          value={values.email} onChange={update("email")} error={errors.email} hint="You can sign in with your email or phone number." />
        <TextField id="phone" name="phone" type="tel" label="Phone number" autoComplete="tel" inputMode="tel" placeholder="98765 43210" maxLength={40} icon={<Phone size={15} />}
          value={values.phone} onChange={update("phone")} error={errors.phone} hint="Indian numbers use +91 by default. For other countries, include +country code." />
        <div>
          <PasswordField id="password" name="password" label="Password" autoComplete="new-password" placeholder="Create a password" minLength={6} maxLength={128}
            value={values.password} onChange={update("password")} error={errors.password} />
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
