import { ReceiptIndianRupee, FolderTree, FileBarChart, ChartNoAxesCombined, PiggyBank, ShieldCheck } from "lucide-react";
import Container from "./ui/Container";
import SectionHeading from "./ui/SectionHeading";

const features = [
  { icon: ReceiptIndianRupee, title: "Income & expense tracking", text: "Log every entry in seconds with category, date and notes, so nothing slips through." },
  { icon: FolderTree, title: "Multiple financial folders", text: "Keep household, savings, travel and business money in separate, tidy folders." },
  { icon: FileBarChart, title: "Financial reports", text: "Generate clear monthly and yearly summaries of where your money came from and went." },
  { icon: ChartNoAxesCombined, title: "Visual analytics", text: "Trends and category breakdowns that make patterns obvious at a glance." },
  { icon: PiggyBank, title: "Budget & savings management", text: "Set limits and goals, then watch your progress build over time." },
  { icon: ShieldCheck, title: "Private financial records", text: "Your records belong to you. Your Wallet is built around personal privacy." },
];

export default function Features() {
  return (
    <section id="features" className="scroll-mt-16 border-y border-forest/10 bg-white/60 py-24">
      <Container>
        <SectionHeading eyebrow="Features" title="Everything your records need, nothing they don’t." />
        <div className="mt-14 grid border-t border-forest/15 md:grid-cols-2">
          {features.map(({ icon: Icon, title, text }, i) => (
            <div key={title} className="group flex gap-5 border-b border-forest/15 py-8 transition-colors hover:bg-forest-soft/50 md:px-4 md:odd:border-r">
              <span className="font-display text-sm text-gold">0{i + 1}</span>
              <div>
                <Icon size={22} strokeWidth={1.6} className="text-forest transition group-hover:scale-110" />
                <h3 className="mt-4 font-display text-xl text-forest">{title}</h3>
                <p className="mt-2 max-w-sm text-sm leading-relaxed text-ink/65">{text}</p>
              </div>
            </div>
          ))}
        </div>
      </Container>
    </section>
  );
}
