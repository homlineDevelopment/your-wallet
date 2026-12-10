import { ArrowRight, Loader2 } from "lucide-react";

export default function SubmitButton({ loading, children, loadingText = "Please wait…" }: {
  loading?: boolean; children: React.ReactNode; loadingText?: string;
}) {
  // Form-filling extensions can add fdprocessedid before React hydrates.
  return <button suppressHydrationWarning type="submit" disabled={loading} aria-busy={loading} className="btn-primary w-full">
    {loading ? <><Loader2 size={15} className="animate-spin" />{loadingText}</> : <>{children}<ArrowRight size={14} /></>}
  </button>;
}
