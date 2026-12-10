import { ArrowRight } from "lucide-react";
import Container from "./ui/Container";
import Button from "./ui/Button";
import DashboardPreview from "./DashboardPreview";

export default function Hero() {
  return (
    <section id="home" className="relative overflow-hidden pb-24 pt-14 sm:pt-20">
      <Container className="grid items-center gap-16 lg:grid-cols-[1.05fr_1fr]">
        <div className="animate-rise">
          <p className="mb-6 text-xs font-medium uppercase tracking-[0.22em] text-gold">My Money. My Records. My Control.</p>
          <h1 className="font-display text-5xl leading-[1.05] text-forest sm:text-6xl lg:text-7xl">
            Take command of every <em className="text-gold">rupee</em> you earn and spend.
          </h1>
          <p className="mt-6 max-w-xl text-lg leading-relaxed text-ink/70">
            Your Wallet is a personal finance portal for recording income and expenses, organising money into folders and turning your records into clear reports.
          </p>
          <div className="mt-9 flex flex-wrap gap-3">
            <Button href="/register">Get Started <ArrowRight size={16} className="transition group-hover:translate-x-1" /></Button>
            <Button href="#features" variant="outline">Explore Features</Button>
          </div>
          <p className="mt-10 font-display text-lg italic text-forest/70">Every Rupee Matters. Every Record Counts.</p>
        </div>
        <DashboardPreview />
      </Container>
    </section>
  );
}
