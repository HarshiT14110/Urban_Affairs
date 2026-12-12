import potholeImage from "@/assets/pothole-road.jpg";
import sanitationImage from "@/assets/sanitation-workers.jpg";
import drainageImage from "@/assets/monsoon-drainage.jpg";
import streetlightsImage from "@/assets/streetlights-night.jpg";
import shelterImage from "@/assets/damaged-bus-shelter.jpg";
import parkImage from "@/assets/public-park-morning.jpg";

// Sample grievance categories. `slug` is used in URLs (?category=roads) and will match the
// Django API's category identifiers later.
export const CATEGORIES = [
  {
    slug: "roads",
    name: "Roads & Potholes",
    color: "bg-sage",
    image: potholeImage,
    caption: "A water-filled pothole on an arterial road, Indore.",
    description:
      "Potholes, broken dividers, sunken manholes and damaged speed breakers that make daily commutes unsafe.",
  },
  {
    slug: "sanitation",
    name: "Garbage & Sanitation",
    color: "bg-rose",
    image: sanitationImage,
    caption: "Morning collection rounds in a Mumbai ward.",
    description:
      "Missed door-to-door pickups, overflowing community bins, open dumping and unclean public toilets.",
  },
  {
    slug: "water",
    name: "Water & Drainage",
    color: "bg-periwinkle",
    image: drainageImage,
    caption: "A blocked storm drain during the monsoon, Mumbai.",
    description:
      "Leaking pipelines, contaminated supply, clogged storm drains and streets that flood after every shower.",
  },
  {
    slug: "streetlights",
    name: "Streetlights",
    color: "bg-chartreuse",
    image: streetlightsImage,
    caption: "A repaired streetlight corridor in a Pune neighbourhood.",
    description:
      "Dark poles, flickering lamps, lights left on through the day and exposed wiring at junction boxes.",
  },
  {
    slug: "infrastructure",
    name: "Public Infrastructure",
    color: "bg-sage",
    image: shelterImage,
    caption: "A bus shelter with broken paving, Chennai.",
    description:
      "Damaged bus shelters, broken footpaths, missing signage, unsafe foot overbridges and public seating.",
  },
  {
    slug: "parks",
    name: "Parks & Public Spaces",
    color: "bg-chartreuse",
    image: parkImage,
    caption: "Early walkers in a neighbourhood park, Delhi.",
    description:
      "Poorly maintained parks, broken play equipment, fallen trees, encroachments and unsafe open grounds.",
  },
];

export function getCategory(slug) {
  return CATEGORIES.find((category) => category.slug === slug);
}
