"use client";
import { forwardRef, useState, type ComponentPropsWithoutRef } from "react";
import { Eye, EyeOff, Lock } from "lucide-react";
import TextField from "./TextField";

type Props = Omit<ComponentPropsWithoutRef<typeof TextField>, "type" | "icon" | "trailing">;

/** Password input with built-in show/hide toggle. */
const PasswordField = forwardRef<HTMLInputElement, Props>(function PasswordField(props, ref) {
  const [show, setShow] = useState(false);
  return (
    <TextField
      ref={ref} {...props} type={show ? "text" : "password"} icon={<Lock size={15} />}
      trailing={
        <button suppressHydrationWarning type="button" onPointerDown={event => event.preventDefault()}
          onClick={() => setShow(value => !value)} aria-label={show ? "Hide password" : "Show password"}
          aria-pressed={show} aria-controls={props.id}
          disabled={props.disabled} className="relative z-10 grid min-h-11 min-w-11 shrink-0 touch-manipulation place-items-center rounded-lg bg-transparent text-zinc-400 transition hover:text-zinc-100 disabled:opacity-50">
          {show ? <EyeOff size={16} /> : <Eye size={16} />}
        </button>
      }
    />
  );
});

export default PasswordField;
