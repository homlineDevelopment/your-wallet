import Link from "next/link";
import EnteMark from "./EnteMark";

export default function Brand({ href = "/" }: { href?: string }) {
  return <Link href={href} aria-label="Ente Wallet Home" className="inline-flex shrink-0 items-center gap-2.5">
    <span className="grid h-8 w-8 place-items-center text-foreground"><EnteMark /></span>
    <span className="font-display text-2xl tracking-wide text-foreground">Ente Wallet</span>
  </Link>;
}
