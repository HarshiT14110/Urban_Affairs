import { Container } from "@/components/common/Container";

// Opening block for inner pages: dateline strip, large headline and a standfirst paragraph.
export function PageHeader({ label, title, intro, children }) {
  return (
    <Container className="pt-10 lg:pt-14">
      <div className="eyebrow flex justify-between border-y border-charcoal py-3 text-charcoal/80">
        <span>{label}</span>
        <span className="hidden sm:inline">Urban Affairs</span>
      </div>
      <div className="grid gap-8 py-12 lg:grid-cols-[1.4fr_1fr] lg:items-end lg:gap-16 lg:py-16">
        <h1 className="text-5xl sm:text-6xl lg:text-7xl">{title}</h1>
        {intro && <p className="max-w-md text-lg text-charcoal/80">{intro}</p>}
      </div>
      {children}
    </Container>
  );
}
