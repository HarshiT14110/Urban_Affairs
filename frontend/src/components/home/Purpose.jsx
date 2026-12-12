import { Container } from "@/components/common/Container";
import { SectionHeader } from "@/components/common/SectionHeader";

// Why the platform exists: three problems it solves, set as newspaper columns.
const PILLARS = [
  {
    title: "One place to report",
    text: "No more guessing which office, helpline or WhatsApp group handles a problem. Every complaint goes to the right department.",
  },
  {
    title: "Visible progress",
    text: "Each report has a clear status, from received to resolved, so residents are never left wondering what happened.",
  },
  {
    title: "Accountable resolution",
    text: "Officers and field teams log their work, giving wards and cities a shared record of what gets fixed and how fast.",
  },
];

export function Purpose() {
  return (
    <section className="bg-card py-20 lg:py-28">
      <Container>
        <SectionHeader
          number="01"
          label="Why Urban Affairs"
          title="Small problems shouldn't need big struggles."
        />
        <blockquote className="mt-14 max-w-4xl font-serif text-2xl italic leading-snug text-charcoal/85 sm:text-3xl">
          “A broken streetlight is a small thing, until you are the one walking home in the dark.”
        </blockquote>
        <div className="mt-14 grid border-t border-border md:grid-cols-3 md:divide-x md:divide-border">
          {PILLARS.map((pillar, index) => (
            <article
              key={pillar.title}
              className="border-b border-border py-8 md:border-b-0 md:px-8 md:first:pl-0 md:last:pr-0"
            >
              <span className="eyebrow text-muted-foreground">Part {index + 1}</span>
              <h3 className="mt-3 text-2xl sm:text-3xl">{pillar.title}</h3>
              <p className="mt-4 text-charcoal/75">{pillar.text}</p>
            </article>
          ))}
        </div>
      </Container>
    </section>
  );
}
