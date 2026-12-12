import { Container } from "@/components/common/Container";
import { Button } from "@/components/common/Button";
import parkImage from "@/assets/public-park-morning.jpg";

export function ClosingCta() {
  return (
    <section className="pb-20 lg:pb-28">
      <Container>
        <div className="relative overflow-hidden">
          <img
            src={parkImage}
            alt="Residents walking along a tree-lined path in a city park"
            width={1600}
            height={912}
            loading="lazy"
            className="absolute inset-0 h-full w-full object-cover"
          />
          <div className="absolute inset-0 bg-charcoal/80" />
          <div className="relative px-6 py-20 text-center text-ivory sm:px-12 lg:py-28">
            <p className="eyebrow text-ivory/80">Your city, your say</p>
            <h2 className="mx-auto mt-5 max-w-3xl text-4xl sm:text-5xl lg:text-6xl">
              Better cities start with one report.
            </h2>
            <p className="mx-auto mt-6 max-w-xl text-lg text-ivory/90">
              Join residents across India who are making their neighbourhoods cleaner, safer and
              easier to live in.
            </p>
            <div className="mt-10 flex flex-col justify-center gap-3 sm:flex-row">
              <Button to="/report" variant="light">
                Report an Issue
              </Button>
              <Button to="/explore-issues" variant="outlineLight">
                Explore Issues
              </Button>
            </div>
          </div>
        </div>
      </Container>
    </section>
  );
}
