import { Container } from "@/components/common/Container";
import { SectionHeader } from "@/components/common/SectionHeader";
import repairImage from "@/assets/road-repair-workers.jpg";

// The life of a complaint, from the citizen's report to a confirmed fix.
const STAGES = [
  {
    label: "Reported",
    who: "Citizen",
    text: "A resident files the issue with photo and location.",
    color: "bg-sage",
  },
  {
    label: "Verified",
    who: "Officer",
    text: "The complaint is reviewed. Citizens decide whether to link duplicate suggestions.",
    color: "bg-periwinkle",
  },
  {
    label: "Assigned",
    who: "Department officer",
    text: "The right department takes ownership and sets a timeline.",
    color: "bg-chartreuse",
  },
  {
    label: "In progress",
    who: "Field team",
    text: "Workers on site update the status as they go.",
    color: "bg-rose",
  },
  {
    label: "Resolved",
    who: "Citizen",
    text: "The fix is photographed and the resident confirms it.",
    color: "bg-ivory",
  },
];

export function Journey() {
  return (
    <section className="bg-charcoal py-20 text-ivory lg:py-28">
      <Container>
        <SectionHeader
          dark
          number="03"
          label="The citizen-to-resolution journey"
          title={
            <>
              From a photo on your phone to a <em className="text-chartreuse">fixed road.</em>
            </>
          }
          intro="Every complaint moves through five clear stages. Residents, officers and field workers all see the same status, so nothing slips through the cracks."
        />

        {/* Timeline: a connecting line runs through the stage markers on large screens */}
        <ol className="relative mt-16 grid gap-10 sm:grid-cols-2 lg:grid-cols-5 lg:gap-0">
          <span
            className="absolute left-0 right-0 top-[7px] hidden h-px bg-ivory/30 lg:block"
            aria-hidden="true"
          />
          {STAGES.map((stage, index) => (
            <li key={stage.label} className="relative lg:pr-8">
              <span className={`relative block h-4 w-4 rotate-45 ${stage.color}`} />
              <p className="eyebrow mt-6 text-ivory/60">
                Stage {index + 1} · {stage.who}
              </p>
              <h3 className="mt-2 text-3xl">{stage.label}</h3>
              <p className="mt-3 text-ivory/75">{stage.text}</p>
            </li>
          ))}
        </ol>

        <figure className="mt-20 grid gap-8 border-t border-ivory/20 pt-12 md:grid-cols-[1.4fr_1fr] md:items-center md:gap-14">
          <img
            src={repairImage}
            alt="Municipal workers filling a pothole on a city road"
            width={1200}
            height={912}
            loading="lazy"
            className="aspect-[16/10] w-full object-cover"
          />
          <figcaption>
            <p className="font-serif text-2xl italic leading-snug text-ivory sm:text-3xl">
              “Behind every resolved complaint is a team on the ground. We give them the information
              they need to get it done.”
            </p>
            <p className="eyebrow mt-6 text-ivory/60">
              Stage 4 · A road crew patches a reported pothole
            </p>
          </figcaption>
        </figure>
      </Container>
    </section>
  );
}
