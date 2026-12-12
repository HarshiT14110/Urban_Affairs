import { Container } from "@/components/common/Container";
import { SectionHeader } from "@/components/common/SectionHeader";
import citizenImage from "@/assets/citizen-reporting.jpg";

const STEPS = [
  { title: "Spot it", text: "Notice a problem on your street, park or market." },
  { title: "Snap & pin", text: "Add a photo, drop a pin on the map and choose a category." },
  { title: "Submit", text: "Your report gets a tracking number straight away." },
];

export function HowItWorks() {
  return (
    <section id="how-it-works" className="py-20 lg:py-28">
      <Container>
        <SectionHeader
          number="02"
          label="How it works"
          title="Reporting takes less time than a cup of chai."
          intro="Designed for everyday residents: no paperwork, no office visits. Just tell us what's wrong and where."
        />
        <div className="mt-14 grid gap-12 lg:grid-cols-[1fr_1.1fr] lg:gap-16">
          <figure>
            <img
              src={citizenImage}
              alt="A resident photographs a broken streetlight in Bengaluru"
              width={1200}
              height={1408}
              loading="lazy"
              className="aspect-[4/5] w-full object-cover"
            />
            <figcaption className="caption mt-4">
              <em className="font-serif text-charcoal">Ward 125, Bengaluru.</em> A resident logs a
              broken streetlight on her way home. The report reaches the electrical department in
              seconds.
            </figcaption>
          </figure>

          {/* Steps read like numbered paragraphs in a feature article */}
          <ol className="flex flex-col justify-center">
            {STEPS.map((step, index) => (
              <li
                key={step.title}
                className="grid grid-cols-[auto_1fr] gap-6 border-t border-border py-9 last:border-b sm:gap-10"
              >
                <span className="font-serif text-6xl leading-none text-charcoal/25 sm:text-7xl">
                  {index + 1}
                </span>
                <div>
                  <h3 className="text-3xl">{step.title}</h3>
                  <p className="mt-2 text-lg text-charcoal/75">{step.text}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </Container>
    </section>
  );
}
