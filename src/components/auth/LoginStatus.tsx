"use client";

import { useSearchParams } from "next/navigation";
import LoginForm from "./LoginForm";

// Keep query-string notices in the browser so the public login page can be
// prerendered and served from the CDN instead of invoking a server function.
export default function LoginStatus() {
  const status = useSearchParams().get("status");
  const message = status === "password-reset" ? "Password updated. Sign in with your new password." : status === "verified" ? "Email verified. You can now sign in." : status === "invalid-link" ? "This verification link is invalid or expired. Try signing in if you already verified your email." : status === "retry" ? "Please try signing in again." : "";
  return <LoginForm message={message} />;
}
