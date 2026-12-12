import { Link } from "@tanstack/react-router";
import { ArrowUpRight } from "lucide-react";
import { Container } from "@/components/common/Container";
import { SectionHeader } from "@/components/common/SectionHeader";
import sanitationImage from "@/assets/sanitation-workers.jpg";
import drainageImage from "@/assets/monsoon-drainage.jpg";

// Preview of the main grievance categories. Two lead stories carry photographs.
const FEATURED = [
  {
    name: "Garbage & Sanitation",
    slug: "sanitation",
    examples: "Missed pickups, overflowing bins, open dumping",
    image: sanitationImage,
    alt: "Sanitation workers loading bins into a municipal garbage truck",
    color: "bg-rose",
  },
  {
    name: "Water & Drainage",
    slug: "water",
    examples: "Leaking pipelines, clogged drains, waterlogging",
    image: drainageImage,
    alt: "Pedestrians wading through a waterlogged street beside a clogged drain",
    color: "bg-periwinkle",
  },
];

const CATEGORIES = [
  {
    name: "Roads & Potholes",
    slug: "roads",
    examples: "Potholes, broken dividers, damaged speed breakers",
    color: "bg-sage/45",
  },
  {
    name: "Streetlights",
    slug: "streetlights",
    examples: "Dark poles, flickering lamps, exposed wiring",
    color: "bg-chartreuse/45",
  },
  {
    name: "Footpaths & Public Spaces",
    slug: "infrastructure",
    examples: "Encroachments, broken pavements, park upkeep",
    color: "bg-rose/45",
  },
  {
    name: "Trees & Environment",
    slug: "parks",
    examples: "Fallen branches, dangerous trees, burning waste",
    color: "bg-periwinkle/45",
  },
];

export function Categories() {
  return (
    <section id="categories" className="py-20 lg:py-28">
      <Container>
        <SectionHeader
          number="04"
          label="Issue categories"
          title="What can you report?"
          intro="Examples of civic issues. Reporting categories are configured separately for each operating authority."
        />

        <div className="mt-14 grid gap-10 md:grid-cols-2">
          {FEATURED.map((category) => (
            <Link key={category.name} to="/report" className="group block">
              <div className="overflow-hidden">
                <img
                  src={category.image}
                  alt={category.alt}
                  width={1200}
                  height={912}
                  loading="lazy"
                  className="aspect-[3/2] w-full object-cover transition-transform duration-700 group-hover:scale-[1.03]"
                />
              </div>
              <div className="mt-5 flex items-center gap-3">
                <span className={`h-3 w-3 rotate-45 ${category.color}`} />
                <span className="eyebrow text-muted-foreground">Illustrative topic</span>
              </div>
              <h3 className="mt-2 text-3xl group-hover:underline group-hover:underline-offset-4 sm:text-4xl">
                {category.name}
              </h3>
              <p className="mt-2 text-charcoal/75">{category.examples}</p>
            </Link>
          ))}
        </div>

        <div className="mt-14 grid border-t border-charcoal sm:grid-cols-2 lg:grid-cols-4">
          {CATEGORIES.map((category) => (
            <Link
              key={category.name}
              to="/report"
              className={`group flex min-h-52 flex-col justify-between border-b border-border p-6 transition-colors duration-300 hover:bg-card ${category.color} sm:border-r sm:[&:nth-child(2n)]:border-r-0 lg:[&:nth-child(2n)]:border-r lg:last:border-r-0`}
            >
              <div className="flex items-start justify-between gap-4">
                <span className="eyebrow text-charcoal/70">Report</span>
                <ArrowUpRight className="h-5 w-5 shrink-0 transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
              </div>
              <div>
                <h3 className="mt-6 text-2xl">{category.name}</h3>
                <p className="mt-2 text-base text-charcoal/70">{category.examples}</p>
              </div>
            </Link>
          ))}
        </div>

        <Link
          to="/categories"
          className="mt-8 inline-block font-semibold underline underline-offset-4 hover:text-charcoal/70"
        >
          Explore civic issue topics
        </Link>
      </Container>
    </section>
  );
}
