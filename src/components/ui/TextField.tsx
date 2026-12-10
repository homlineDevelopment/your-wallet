import { forwardRef, type InputHTMLAttributes, type ReactNode } from "react";

type Props = InputHTMLAttributes<HTMLInputElement> & {
  label: string; error?: string; hint?: string; icon?: ReactNode;
  trailing?: ReactNode; labelAside?: ReactNode;
};

const TextField = forwardRef<HTMLInputElement, Props>(function TextField(
  { label, error, hint, icon, trailing, labelAside, id, className = "", ...rest }, ref,
) {
  const errorId = `${id}-error`;
  const hintId = `${id}-hint`;
  return <div>
    <div className="mb-1.5 flex items-center justify-between gap-2">
      <label htmlFor={id} className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">{label}</label>{labelAside}
    </div>
    <div className={`flex min-h-11 items-center gap-2.5 rounded-xl border bg-black/40 px-3.5 transition focus-within:ring-1 ${error ? "border-rose-500/50 focus-within:ring-rose-500/30" : "border-white/10 hover:border-white/20 focus-within:border-zinc-400 focus-within:ring-zinc-400/30"}`}>
      {icon && <span className="shrink-0 text-zinc-500">{icon}</span>}
      {/* Form-filling extensions can add fdprocessedid before hydration. */}
      <input suppressHydrationWarning ref={ref} id={id} aria-invalid={!!error} aria-describedby={error ? errorId : hint ? hintId : undefined}
        className={`app-input min-h-11 min-w-0 w-full bg-transparent py-2.5 text-base text-foreground outline-none placeholder:text-zinc-600 disabled:opacity-60 sm:text-sm ${className}`} {...rest} />
      {trailing}
    </div>
    {error ? <p id={errorId} role="alert" className="mt-1.5 text-[11px] leading-relaxed text-rose-400">{error}</p>
      : hint ? <p id={hintId} className="mt-1.5 text-[10px] leading-relaxed text-zinc-500">{hint}</p> : null}
  </div>;
});
export default TextField;
