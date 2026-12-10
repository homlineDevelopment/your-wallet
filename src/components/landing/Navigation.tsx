import Link from "next/link";
import EnteMark from "@/components/ui/EnteMark";

export const navLinks = [
  { label: "Home", href: "#home" },
  { label: "About", href: "#about" },
  { label: "Features", href: "#features" },
  { label: "How It Works", href: "#how" },
];

export function Logo({ light = false, href = "#home" }: { light?: boolean; href?: string }) {
  return (
    <Link href={href} className="flex items-center gap-2.5">
      <span className="grid h-9 w-9 place-items-center">
        <EnteMark size={36} />
      </span>
      <span className={`font-display text-xl tracking-tight ${light ? "text-paper" : "text-forest"}`}>Ente Wallet</span>
    </Link>
  );
}
