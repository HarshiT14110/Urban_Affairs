import { createFileRoute } from "@tanstack/react-router";
import { Container } from "@/components/common/Container";
import { PageHeader } from "@/components/common/PageHeader";
import { SectionHeader } from "@/components/common/SectionHeader";
import { Button } from "@/components/common/Button";
import streetImage from "@/assets/hero-mumbai-street.jpg";
import sanitationImage from "@/assets/sanitation-workers.jpg";

const PRINCIPLES = [
  [
    "Citizen first",
    "Reporting should take a minute, work on any phone and never ask for more information than the problem needs.",
  ],
  [
    "Open by default",
    "Grievances and their progress are public, while the identity of the person reporting stays private.",
  ],
  [
    "Accountable by design",
    "Every stage has an owner and a time limit, and every fix is backed by evidence.",
  ],
  [
    "Closed by the citizen",
    "A grievance is only closed once the person who reported it agrees it has been resolved.",
  ],
];

export const Route = createFileRoute("/about")({
  head: () => ({
    meta: [
      { title: "About — Urban Affairs" },
      {
        name: "description",
        content:
          "Urban Affairs is a citizen-first platform for reporting civic issues and following them to resolution.",
      },
      { property: "og:title", content: "About Urban Affairs" },
      {
        property: "og:description",
        content:
          "A citizen-first platform for reporting civic issues and following them to resolution.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: AboutPage,
});

function AboutPage() {
  return (
    <>
      <PageHeader
        label="About Urban Affairs"
        title={
          <>
            A clearer line between <em className="font-normal">residents and their city.</em>
          </>
        }
        intro="Urban Affairs is a civic grievance platform for reporting everyday problems in Indian cities and following them, openly, until they are fixed."
      >
        <figure className="pb-16">
          <img
            src={streetImage}
            alt="A busy heritage street in Mumbai at sunset"
            width={1600}
            height={1104}
            className="aspect-[21/9] w-full object-cover"
          />
          <figcaption className="caption mt-4">
            <em className="font-serif text-charcoal">Fort, Mumbai.</em> Cities are shared spaces,
            and so is the work of keeping them well.
          </figcaption>
        </figure>
      </PageHeader>

      <Container className="pb-20 lg:pb-28">
        <SectionHeader
          number="01"
          label="Why it exists"
          title="Reporting a pothole shouldn't be a project."
        />
        <div className="mt-12 grid gap-10 text-lg text-charcoal/85 md:grid-cols-2 md:gap-16">
          <p>
            Today, a resident with a civic complaint often has to work out which department is
            responsible, find the right helpline or office, and then follow up repeatedly with
            little sense of progress. Many small problems are never reported at all.
          </p>
          <p>
            Urban Affairs brings that process into one place. A report is routed to the department
            responsible, given a public reference number and tracked through clear stages, so
            residents can see what is happening without chasing anyone.
          </p>
        </div>
      </Container>

      <section className="bg-card py-20 lg:py-28">
        <Container>
          <SectionHeader
            number="02"
            label="Our approach"
            title="Built around the people who report."
          />
          <div className="mt-12 grid border-t border-border sm:grid-cols-2 lg:grid-cols-4 lg:divide-x lg:divide-border">
            {PRINCIPLES.map(([title, text]) => (
              <article
                key={title}
                className="border-b border-border py-8 lg:border-b-0 lg:px-6 lg:first:pl-0 lg:last:pr-0"
              >
                <h3 className="text-2xl">{title}</h3>
                <p className="mt-3 text-charcoal/75">{text}</p>
              </article>
            ))}
          </div>
        </Container>
      </section>

      <Container className="py-20 lg:py-28">
        <div className="grid gap-12 lg:grid-cols-2 lg:items-center lg:gap-16">
          <figure>
            <img
              src={sanitationImage}
              alt="Sanitation workers on a morning collection round"
              width={1200}
              height={912}
              loading="lazy"
              className="aspect-[4/3] w-full object-cover"
            />
            <figcaption className="caption mt-4">
              Field teams see the same record as residents and officers.
            </figcaption>
          </figure>
          <div>
            <SectionHeader
              number="03"
              label="Accountability & vision"
              title="Responsive cities, one fix at a time."
            />
            <p className="mt-8 text-lg text-charcoal/85">
              By recording who owns each grievance, how long each stage takes and what evidence
              closed it, Urban Affairs gives departments a practical tool to plan their work and
              residents a reason to trust the process.
            </p>
            <p className="mt-5 text-lg text-charcoal/85">
              Our vision is simple: urban communities where reporting a problem is easy, progress is
              visible, and every resident can see their neighbourhood improving.
            </p>
            <Button to="/contact" variant="secondary" className="mt-8">
              Get in touch
            </Button>
          </div>
        </div>
      </Container>
    </>
  );
}
