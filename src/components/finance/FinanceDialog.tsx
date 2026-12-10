import { useEffect, useRef, type ReactNode } from "react";
import { X } from "lucide-react";

/** Native dialog supplies focus trapping, Escape support and focus restoration. */
export default function FinanceDialog({ title, description, busy, onClose, children }: {
  title: string; description: string; busy: boolean; onClose: () => void; children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const dialog = ref.current; dialog?.showModal(); return () => dialog?.close(); }, []);
  return <dialog ref={ref} aria-labelledby="finance-dialog-title" aria-describedby="finance-dialog-description"
    className="bank-dialog rounded-2xl border border-white/10 bg-zinc-900 p-5 text-foreground shadow-2xl sm:p-6"
    onCancel={event => { event.preventDefault(); if (!busy) onClose(); }}
    onClick={event => {
      if (busy || event.target !== event.currentTarget) return;
      const box = event.currentTarget.getBoundingClientRect();
      if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) onClose();
    }}>
    <div className="mb-4 flex items-center justify-between gap-3 border-b border-white/10 pb-4">
      <h2 id="finance-dialog-title" className="text-base font-semibold">{title}</h2>
      <button type="button" disabled={busy} onClick={onClose} aria-label="Close dialog" className="grid h-9 w-9 place-items-center rounded-lg text-zinc-400 hover:bg-white/5 hover:text-foreground disabled:opacity-40"><X size={17} /></button>
    </div>
    <p id="finance-dialog-description" className="mb-5 text-xs leading-relaxed text-zinc-400">{description}</p>
    {children}
  </dialog>;
}
