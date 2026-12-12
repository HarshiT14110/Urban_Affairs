import { createFileRoute } from "@tanstack/react-router";
import { Hero } from "@/components/home/Hero";
import { Purpose } from "@/components/home/Purpose";
import { HowItWorks } from "@/components/home/HowItWorks";
import { Journey } from "@/components/home/Journey";
import { Categories } from "@/components/home/Categories";
import { ClosingCta } from "@/components/home/ClosingCta";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Urban Affairs — Report and resolve civic issues in your city" },
      {
        name: "description",
        content:
          "Report potholes, streetlights, garbage and more. Track every complaint until it's fixed.",
      },
      {
        property: "og:title",
        content: "Urban Affairs — The City Has Issues. Let's Get Them Sorted.",
      },
      {
        property: "og:description",
        content:
          "Report potholes, streetlights, garbage and more. Track every complaint until it's fixed.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: HomePage,
});

function HomePage() {
  return (
    <>
      <Hero />
      <Purpose />
      <HowItWorks />
      <Journey />
      <Categories />
      <ClosingCta />
    </>
  );
}
