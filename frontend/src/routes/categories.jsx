import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import { Container } from "@/components/common/Container";
import { PageHeader } from "@/components/common/PageHeader";
import { CATEGORIES } from "@/data/categories";

export const Route = createFileRoute("/categories")({
  head: () => ({
    meta: [
      { title: "Issue Categories — Urban Affairs" },
      {
        name: "description",
        content:
          "Roads, sanitation, water, streetlights, public infrastructure and parks: the civic issues you can report.",
      },
      { property: "og:title", content: "Issue Categories — Urban Affairs" },
      { property: "og:description", content: "The civic issues you can report on Urban Affairs." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: CategoriesPage,
});

function CategoriesPage() {
  return (
    <>
      <PageHeader
        label="The sections"
        title={
          <>
            Everyday <em className="font-normal">civic issues.</em>
          </>
        }
        intro="These illustrations describe common civic issues. Available categories depend on your configured operating authority and are shown when you submit a report."
      />
      <Container className="pb-24">
        {/* Alternating wide and narrow rows give the grid a magazine rhythm */}
        <div className="grid gap-x-10 gap-y-16 md:grid-cols-6">
          {CATEGORIES.map((category, index) => {
            const wide = index % 4 === 0 || index % 4 === 3;
            return (
              <article
                key={category.slug}
                className={`border-t border-charcoal pt-4 ${wide ? "md:col-span-4" : "md:col-span-2"}`}
              >
                <div className="eyebrow flex justify-between text-muted-foreground">
                  <span className="flex items-center gap-2">
                    <span className={`h-2.5 w-2.5 rotate-45 ${category.color}`} /> Section{" "}
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  <span>Illustrative topic</span>
                </div>
                <figure className="mt-4">
                  <img
                    src={category.image}
                    alt={category.caption}
                    width={1200}
                    height={912}
                    loading={index < 2 ? "eager" : "lazy"}
                    className={`w-full object-cover ${wide ? "aspect-[16/9]" : "aspect-[4/5] md:aspect-[3/4]"}`}
                  />
                  <figcaption className="caption mt-3">{category.caption}</figcaption>
                </figure>
                <h2 className="mt-6 text-3xl sm:text-4xl">{category.name}</h2>
                <p className="mt-3 max-w-xl text-charcoal/75">{category.description}</p>
                <Link
                  to="/report"
                  className="mt-5 inline-flex items-center gap-2 font-semibold underline underline-offset-4 hover:text-charcoal/70"
                >
                  View configured reporting options <ArrowRight className="h-4 w-4" />
                </Link>
              </article>
            );
          })}
        </div>
      </Container>
    </>
  );
}
