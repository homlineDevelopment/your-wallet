import Link from "next/link";
import Container from "./ui/Container";
import { Logo, navLinks } from "./Navigation";

export default function Footer() {
  return (
    <footer className="border-t border-forest/10 bg-forest-soft/50 py-14">
      <Container>
        <div className="flex flex-col justify-between gap-10 md:flex-row">
          <div className="max-w-xs">
            <Logo />
            <p className="mt-4 font-display italic text-forest/80">My Money. My Records. My Control.</p>
          </div>
          <nav className="flex flex-wrap gap-x-8 gap-y-3 text-sm text-ink/70">
            {navLinks.map((l) => <Link key={l.href} href={l.href} className="hover:text-forest">{l.label}</Link>)}
            <Link href="/login" className="hover:text-forest">Login</Link>
            <Link href="/register" className="hover:text-forest">Create Account</Link>
          </nav>
        </div>
        <div className="mt-10 border-t border-forest/10 pt-6 text-xs leading-relaxed text-ink/55">
          <p>© {new Date().getFullYear()} Your Wallet. All rights reserved.</p>
          <p className="mt-1">Disclaimer: Your Wallet is a personal financial management tool. It is not a bank, financial institution or financial advisor, and does not hold or transfer funds. Figures shown are illustrative.</p>
        </div>
      </Container>
    </footer>
  );
}
