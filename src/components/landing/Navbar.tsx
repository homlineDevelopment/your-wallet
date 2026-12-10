"use client";
import { useState } from "react";
import Link from "next/link";
import { Menu, X } from "lucide-react";
import Container from "./ui/Container";
import Button from "./ui/Button";

import { Logo, navLinks } from "./Navigation";

export default function Navbar() {
  const [open, setOpen] = useState(false);
  return (
    <header className="sticky top-0 z-50 border-b border-forest/10 bg-paper/85 backdrop-blur-sm">
      <Container className="flex h-16 items-center justify-between">
        <Logo />
        <nav className="hidden items-center gap-8 md:flex">
          {navLinks.map((l) => (
            <Link key={l.href} href={l.href} className="text-sm text-ink/70 transition hover:text-forest">{l.label}</Link>
          ))}
        </nav>
        <div className="hidden items-center gap-3 md:flex">
          <Link href="/login" className="px-3 text-sm font-medium text-forest">Login</Link>
          <Button href="/register" className="py-2!">Create Account</Button>
        </div>
        <button aria-label={open ? "Close menu" : "Open menu"} aria-expanded={open} aria-controls="mobile-navigation" onClick={() => setOpen(!open)} className="text-forest md:hidden">
          {open ? <X /> : <Menu />}
        </button>
      </Container>
      {open && (
        <div id="mobile-navigation" className="border-t border-forest/10 bg-paper md:hidden">
          <Container className="flex flex-col gap-1 py-4">
            {navLinks.map((l) => (
              <Link key={l.href} href={l.href} onClick={() => setOpen(false)} className="py-2 text-ink/80">{l.label}</Link>
            ))}
            <Link href="/login" className="py-2 font-medium text-forest">Login</Link>
            <Button href="/register" className="mt-2">Create Account</Button>
          </Container>
        </div>
      )}
    </header>
  );
}
