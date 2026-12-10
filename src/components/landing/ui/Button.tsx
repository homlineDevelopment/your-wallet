import Link from "next/link";

const styles = {
  primary: "bg-forest text-paper hover:bg-forest-deep",
  gold: "bg-gold text-forest-deep hover:brightness-110",
  outline: "border border-forest/25 text-forest hover:border-forest hover:bg-forest/5",
  ghostLight: "border border-paper/30 text-paper hover:bg-paper/10",
};

export default function Button({ href, variant = "primary", children, className = "" }: {
  href: string; variant?: keyof typeof styles; children: React.ReactNode; className?: string;
}) {
  return (
    <Link href={href} className={`group inline-flex items-center justify-center gap-2 rounded-full px-6 py-3 text-sm font-medium transition duration-300 hover:-translate-y-0.5 ${styles[variant]} ${className}`}>
      {children}
    </Link>
  );
}
