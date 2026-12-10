export default function SectionHeading({ eyebrow, title, light = false }: { eyebrow: string; title: string; light?: boolean }) {
  return (
    <div className="max-w-2xl">
      <p className="mb-4 text-xs font-medium uppercase tracking-[0.22em] text-gold">{eyebrow}</p>
      <h2 className={`font-display text-4xl leading-[1.1] sm:text-5xl ${light ? "text-paper" : "text-forest"}`}>{title}</h2>
    </div>
  );
}
