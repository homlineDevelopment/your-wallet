import Container from "./ui/Container";
import SectionHeading from "./ui/SectionHeading";

const steps = [
  { title: "Create an account", text: "Sign up in a minute to get your private workspace." },
  { title: "Organise your folders", text: "Set up folders for the areas of life you want to track." },
  { title: "Record income & expenses", text: "Add entries as they happen, with categories and notes." },
  { title: "Understand your finances", text: "Review reports and analytics to make confident decisions." },
];

export default function HowItWorks() {
  return (
    <section id="how" className="scroll-mt-16 bg-forest py-24 text-paper">
      <Container>
        <SectionHeading light eyebrow="How it works" title="Four simple steps to financial clarity." />
        <div className="relative mt-16">
          <div aria-hidden="true" className="absolute left-0 right-0 top-5 hidden h-px bg-paper/20 md:block" />
          <ol className="grid gap-10 md:grid-cols-4 md:gap-6">
          {steps.map((s, i) => (
            <li key={s.title} className="relative">
              <span className="relative z-10 grid h-10 w-10 place-items-center rounded-full border border-gold bg-forest font-display text-gold transition hover:bg-gold hover:text-forest-deep">{i + 1}</span>
              <h3 className="mt-6 font-display text-xl">{s.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-paper/65">{s.text}</p>
            </li>
          ))}
        </ol>
        </div>
      </Container>
    </section>
  );
}
