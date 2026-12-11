"use client";

import { unstable_rethrow } from "next/navigation";
import { login } from "@/app/auth/actions";
import { useState, type ChangeEvent } from "react";
import Link from "next/link";
import { AlertCircle, User } from "lucide-react";
import TextField from "@/components/ui/TextField";
import PasswordField from "@/components/ui/PasswordField";
import SubmitButton from "@/components/ui/SubmitButton";

type Values = { identifier: string; password: string };
type Errors = Partial<Record<keyof Values, string>>;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function validate({ identifier, password }: Values): Errors {
  const errors: Errors = {};
  const id = identifier.trim();
  if (!id) errors.identifier = "Enter your email address.";
  else if (id.includes("@") && !EMAIL_RE.test(id)) errors.identifier = "Enter a valid email address.";
  else if (!id.includes("@") && id.length < 3) errors.identifier = "Username must be at least 3 characters.";
  if (!password) errors.password = "Enter your password.";
  else if (password.length < 8) errors.password = "Password must be at least 8 characters.";
  return errors;
}

export default function LoginForm({ message = "" }: { message?: string }) {
  const [values, setValues] = useState<Values>({ identifier: "", password: "" });
  const [errors, setErrors] = useState<Errors>({});
  const [loading, setLoading] = useState(false);
  const [formError, setFormError] = useState(message);

  const update = (key: keyof Values) => (e: ChangeEvent<HTMLInputElement>) => {
    setValues((v) => ({ ...v, [key]: e.target.value }));
    if (errors[key]) setErrors((er) => ({ ...er, [key]: undefined }));
    if (formError) setFormError("");
  };

  async function submit(formData: FormData) {
    const submitted: Values = {
      identifier: String(formData.get("identifier") ?? ""),
      password: String(formData.get("password") ?? ""),
    };
    const found = validate(submitted);
    setErrors(found);
    setFormError("");
    const first = (Object.keys(found) as (keyof Values)[])[0];
    if (first) {
      document.getElementById(first)?.focus();
      return;
    }
    if (loading) return;
    setLoading(true);
    try { const result = await login(submitted); setFormError(result.message); }
    catch (error) { unstable_rethrow(error); setFormError("Unable to sign in right now. Please try again."); }
    finally { setLoading(false); setValues(v => ({ ...v, password: "" })); }
  }

  return (
    <>
      <h1 className="auth-title">Welcome back</h1>
      <p className="auth-copy">Sign in to your private financial space.</p>

      <form action={submit} noValidate className="mt-6 space-y-4">
        {formError && (
          <div role={formError === message && message.startsWith("Email verified") ? "status" : "alert"} className={formError === message && message.startsWith("Email verified") ? "notice-info" : "notice-error"}>
            <AlertCircle size={15} className="mt-0.5 shrink-0" /> {formError}
          </div>
        )}
        <TextField
          id="identifier" name="identifier" label="Email address" autoComplete="username" inputMode="email" autoCapitalize="none" spellCheck={false}
          placeholder="you@example.com" icon={<User size={15} />} value={values.identifier}
          onChange={update("identifier")} error={errors.identifier}
        />
        <PasswordField
          id="password" name="password" label="Password"
          autoComplete="current-password" placeholder="Enter your password"
          value={values.password} onChange={update("password")} error={errors.password}
          labelAside={
            <button suppressHydrationWarning type="button" onClick={() => setFormError("Password reset isn’t connected yet.")}
              className="text-[11px] text-zinc-400 transition hover:text-foreground">
              Forgot password?
            </button>
          }
        />
        <SubmitButton loading={loading} loadingText="Signing in…">Sign In</SubmitButton>
      </form>

      <p className="mt-5 border-t border-white/5 pt-4 text-center text-xs text-zinc-500">
        Don’t have an account?{" "}
        <Link href="/register" className="auth-link">Create Account</Link>
      </p>
    </>
  );
}
