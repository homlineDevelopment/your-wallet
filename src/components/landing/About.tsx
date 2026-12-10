import Container from "./ui/Container";
import SectionHeading from "./ui/SectionHeading";

export default function About() {
  return (
    <section id="about" className="scroll-mt-16 py-24">
      <Container className="grid gap-12 lg:grid-cols-2">
        <SectionHeading eyebrow="About Ente Wallet" title="“Ente” means mine. Your money should feel that way." />
        <div className="space-y-5 text-lg leading-relaxed text-ink/70">
          <p>Ente Wallet is a personal financial management portal. It gives you one calm place to record what you earn and spend, group it into folders, and see your financial position clearly.</p>
          <p>We believe good decisions come from good records. By keeping your rupees organised, you spend with intention, save with purpose and stay in control.</p>
          <p className="border-l-2 border-gold pl-4 text-base text-forest">Ente Wallet is a record-keeping tool. It is not a bank and does not hold or move money.</p>
        </div>
      </Container>
    </section>
  );
}
