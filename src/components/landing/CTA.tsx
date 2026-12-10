import { ArrowRight } from "lucide-react";
import Container from "./ui/Container";
import Button from "./ui/Button";

export default function CTA() {
  return (
    <section className="pb-24">
      <Container>
        <div className="rounded-3xl bg-forest-deep px-6 py-16 text-center text-paper ring-1 ring-gold/40 sm:px-12">
          <h2 className="mx-auto max-w-2xl font-display text-4xl leading-tight sm:text-5xl">Start keeping your records the way they deserve.</h2>
          <p className="mx-auto mt-5 max-w-lg text-paper/65">Create your account and bring every rupee into view.</p>
          <div className="mt-9 flex flex-wrap justify-center gap-3">
            <Button href="/register" variant="gold">Create Account <ArrowRight size={16} className="transition group-hover:translate-x-1" /></Button>
            <Button href="/login" variant="ghostLight">Login</Button>
          </div>
        </div>
      </Container>
    </section>
  );
}
