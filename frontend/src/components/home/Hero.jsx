import { ArrowRight } from "lucide-react";
import { Container } from "@/components/common/Container";
import { Button } from "@/components/common/Button";
import heroImage from "@/assets/hero-mumbai-street.jpg";

export function Hero() {
  return (
    <section>
      <Container className="pt-10 lg:pt-14">
        {/* Masthead strip, like the dateline above a front page */}
        <div className="eyebrow flex flex-wrap justify-between gap-2 border-y border-charcoal py-3 text-charcoal/80">
          <span>Civic grievance platform</span>
          <span className="hidden sm:inline">Reporting for Indian cities</span>
          <span>Edition · Citizens first</span>
        </div>

        <div className="grid gap-10 py-12 lg:grid-cols-[1.15fr_1fr] lg:gap-0 lg:py-16">
          <div className="animate-rise flex flex-col justify-between lg:border-r lg:border-border lg:pr-14">
            <h1 className="text-[2.9rem] leading-[1.02] sm:text-7xl lg:text-[5.6rem]">
              The city has issues.
              <em className="mt-3 block font-normal text-charcoal/75">Let's get them sorted.</em>
            </h1>
            <p className="mt-10 max-w-lg border-t border-border pt-8 text-lg text-charcoal/80">
              Urban Affairs connects residents with the departments responsible for their streets.
              Report a pothole, a dark streetlight or overflowing garbage in under a minute, and
              follow it until it's fixed.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Button to="/report">
                Report an Issue <ArrowRight className="h-4 w-4" />
              </Button>
              <Button to="/explore-issues" variant="secondary">
                Explore Issues
              </Button>
            </div>
          </div>

          <figure className="animate-rise [animation-delay:150ms] lg:pl-14">
            <div className="relative">
              <img
                src={heroImage}
                alt="Evening traffic and pedestrians on a heritage street in Mumbai"
                width={1600}
                height={1104}
                fetchPriority="high"
                className="aspect-[4/3] w-full object-cover lg:aspect-[4/5]"
              />
              <div className="absolute -bottom-px left-0 bg-ivory px-4 pt-3 pr-6">
                <p className="eyebrow text-muted-foreground">Civic life across India</p>
                <p className="font-serif text-lg">Report issues in your operating area</p>
                <p className="mt-1 flex items-center gap-2 text-sm font-medium">
                  <span className="h-2 w-2 rotate-45 bg-chartreuse ring-1 ring-charcoal/40" /> Track
                  your own grievance securely
                </p>
              </div>
            </div>
            <figcaption className="caption mt-4">
              <em className="font-serif text-charcoal">Fort, Mumbai.</em> Every street tells a
              story; Urban Affairs helps residents write the next chapter.
            </figcaption>
          </figure>
        </div>
      </Container>
    </section>
  );
}
