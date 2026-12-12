import potholeImage from "@/assets/pothole-road.jpg";
import repairImage from "@/assets/road-repair-workers.jpg";
import binImage from "@/assets/overflowing-bin.jpg";
import sanitationImage from "@/assets/sanitation-workers.jpg";
import drainageImage from "@/assets/monsoon-drainage.jpg";
import pipelineImage from "@/assets/leaking-pipeline.jpg";
import brokenLightImage from "@/assets/citizen-reporting.jpg";
import streetlightsImage from "@/assets/streetlights-night.jpg";
import shelterImage from "@/assets/damaged-bus-shelter.jpg";
import streetImage from "@/assets/hero-mumbai-street.jpg";
import parkImage from "@/assets/public-park-morning.jpg";

// Public demo grievances. Only public information is kept here: no names, phone numbers
// or addresses of the citizens who reported them. Replace with the Django API later.
export const STATUSES = [
  "Received",
  "Verified",
  "Assigned",
  "In Progress",
  "Resolved",
  "Closed",
  "Reopened",
];

export const CITIES = ["Mumbai", "Bengaluru", "Delhi", "Chennai", "Pune", "Indore"];

export const ISSUES = [
  {
    id: "UA-2026-MUM-00412",
    title: "Broken footpath outside Fort bus stop",
    description:
      "Paving tiles in front of the bus stop on D.N. Road have come loose, leaving a trench where commuters step down from buses. Elderly passengers have been seen tripping during peak hours.",
    category: "infrastructure",
    city: "Mumbai",
    locality: "Ward 7 · Fort",
    submittedOn: "2026-11-18",
    status: "Assigned",
    priority: "High",
    department: "Roads & Footpaths",
    images: [streetImage, shelterImage],
    timeline: [
      {
        status: "Received",
        date: "2026-11-18",
        note: "Report submitted with two photographs and a map pin.",
      },
      {
        status: "Verified",
        date: "2026-11-19",
        note: "Location confirmed. No duplicate reports found.",
      },
      {
        status: "Assigned",
        date: "2026-11-21",
        note: "Assigned to the ward footpath maintenance team. Target: 7 days.",
      },
    ],
  },
  {
    id: "UA-2026-IND-00198",
    title: "Deep pothole on A.B. Road near Vijay Nagar",
    description:
      "A wide pothole has formed on the left lane after recent rain. Two-wheelers swerve into the next lane to avoid it, and it fills with water every evening.",
    category: "roads",
    city: "Indore",
    locality: "Vijay Nagar",
    submittedOn: "2026-11-25",
    status: "In Progress",
    priority: "High",
    department: "Public Works",
    images: [potholeImage, repairImage],
    timeline: [
      { status: "Received", date: "2026-11-25", note: "Report submitted with a photograph." },
      {
        status: "Verified",
        date: "2026-11-25",
        note: "Merged with one similar report from the same stretch.",
      },
      { status: "Assigned", date: "2026-11-26", note: "Assigned to the road maintenance crew." },
      {
        status: "In Progress",
        date: "2026-11-28",
        note: "Crew on site. Patching work has started.",
      },
    ],
  },
  {
    id: "UA-2026-DEL-00733",
    title: "Community bin overflowing at Baisakhi Enclave",
    description:
      "The green community bin at the enclave gate has not been cleared for four days. Waste is spilling onto the footpath and attracting stray animals.",
    category: "sanitation",
    city: "Delhi",
    locality: "Pitampura",
    submittedOn: "2026-11-27",
    status: "Verified",
    priority: "Medium",
    department: "Sanitation",
    images: [binImage],
    timeline: [
      { status: "Received", date: "2026-11-27", note: "Report submitted with a photograph." },
      { status: "Verified", date: "2026-11-28", note: "Routed to the zonal sanitation office." },
    ],
  },
  {
    id: "UA-2026-MUM-00388",
    title: "Storm drain blocked on S.V. Road",
    description:
      "Plastic and leaves are blocking the storm drain grating near the market junction. The road floods ankle-deep within minutes of heavy rain.",
    category: "water",
    city: "Mumbai",
    locality: "Ward 51 · Andheri West",
    submittedOn: "2026-09-12",
    status: "Resolved",
    priority: "High",
    department: "Storm Water Drains",
    images: [drainageImage],
    timeline: [
      { status: "Received", date: "2026-09-12", note: "Report submitted during heavy rainfall." },
      { status: "Verified", date: "2026-09-12", note: "Marked urgent due to flooding risk." },
      { status: "Assigned", date: "2026-09-13", note: "Assigned to the drain cleaning team." },
      {
        status: "In Progress",
        date: "2026-09-14",
        note: "Grating cleared and the drain line flushed.",
      },
      {
        status: "Resolved",
        date: "2026-09-15",
        note: "Field team uploaded after-work photographs. Awaiting citizen confirmation.",
      },
    ],
  },
  {
    id: "UA-2026-CHE-00241",
    title: "Water pipeline leaking in Mylapore lane",
    description:
      "A municipal supply pipe along the compound wall has been leaking for over a week. Residents are collecting the water in buckets, and the lane stays wet and slippery.",
    category: "water",
    city: "Chennai",
    locality: "Mylapore",
    submittedOn: "2026-11-09",
    status: "In Progress",
    priority: "High",
    department: "Water Supply",
    images: [pipelineImage],
    timeline: [
      { status: "Received", date: "2026-11-09", note: "Report submitted with a photograph." },
      { status: "Verified", date: "2026-11-10", note: "Confirmed as a supply-line leak." },
      {
        status: "Assigned",
        date: "2026-11-11",
        note: "Assigned to the area water supply engineer.",
      },
      {
        status: "In Progress",
        date: "2026-11-20",
        note: "Replacement joint ordered. Temporary clamp fitted.",
      },
    ],
  },
  {
    id: "UA-2026-BLR-00517",
    title: "Streetlight not working on 4th Cross",
    description:
      "The streetlight outside house numbers 21–25 has been dark for two weeks. The lamp head is damaged and loose wiring is hanging from it.",
    category: "streetlights",
    city: "Bengaluru",
    locality: "Ward 125 · Jayanagar",
    submittedOn: "2026-10-30",
    status: "Closed",
    priority: "Medium",
    department: "Electrical",
    images: [brokenLightImage, streetlightsImage],
    timeline: [
      { status: "Received", date: "2026-10-30", note: "Report submitted with a photograph." },
      { status: "Verified", date: "2026-10-30", note: "Exposed wiring flagged as a safety risk." },
      {
        status: "Assigned",
        date: "2026-10-31",
        note: "Assigned to the ward electrical contractor.",
      },
      {
        status: "In Progress",
        date: "2026-11-02",
        note: "Wiring made safe. New LED fitting scheduled.",
      },
      {
        status: "Resolved",
        date: "2026-11-04",
        note: "New fitting installed. Photographs uploaded.",
      },
      {
        status: "Closed",
        date: "2026-11-05",
        note: "Citizen confirmed the light is working and rated the fix 5/5.",
      },
    ],
  },
  {
    id: "UA-2026-PUN-00164",
    title: "Lights switched on all day on Baner Road",
    description:
      "A row of six streetlights stays on through the day. Residents report it has been happening since the timer box was damaged.",
    category: "streetlights",
    city: "Pune",
    locality: "Baner",
    submittedOn: "2026-11-22",
    status: "Received",
    priority: "Low",
    department: "Electrical",
    images: [streetlightsImage],
    timeline: [
      { status: "Received", date: "2026-11-22", note: "Report submitted. Awaiting validation." },
    ],
  },
  {
    id: "UA-2026-DEL-00691",
    title: "Broken benches and lights in Lodhi Colony park",
    description:
      "Three benches along the walking track are broken and two lamp posts are not working, making the park unsafe after sunset.",
    category: "parks",
    city: "Delhi",
    locality: "Lodhi Colony",
    submittedOn: "2026-10-14",
    status: "Reopened",
    priority: "Medium",
    department: "Horticulture",
    images: [parkImage],
    timeline: [
      { status: "Received", date: "2026-10-14", note: "Report submitted with a photograph." },
      { status: "Verified", date: "2026-10-15", note: "Routed to the horticulture division." },
      {
        status: "Assigned",
        date: "2026-10-16",
        note: "Assigned to the park maintenance contractor.",
      },
      { status: "Resolved", date: "2026-10-24", note: "Benches repaired. Photographs uploaded." },
      {
        status: "Reopened",
        date: "2026-10-26",
        note: "Citizen reported the lamp posts are still not working. Sent back to the officer.",
      },
    ],
  },
  {
    id: "UA-2026-MUM-00455",
    title: "Garbage not collected on Princess Street",
    description:
      "Door-to-door collection has skipped the lane for three days. Bags are piling up at the corner next to a school entrance.",
    category: "sanitation",
    city: "Mumbai",
    locality: "Ward 3 · Kalbadevi",
    submittedOn: "2026-11-29",
    status: "Assigned",
    priority: "High",
    department: "Solid Waste Management",
    images: [sanitationImage],
    timeline: [
      { status: "Received", date: "2026-11-29", note: "Report submitted." },
      {
        status: "Verified",
        date: "2026-11-29",
        note: "Priority raised: location is next to a school.",
      },
      {
        status: "Assigned",
        date: "2026-11-30",
        note: "Assigned to the ward collection supervisor. Target: 24 hours.",
      },
    ],
  },
  {
    id: "UA-2026-CHE-00227",
    title: "Damaged bus shelter on Anna Salai",
    description:
      "The roof panel of the bus shelter is cracked and the paving in front of the bench is broken. Commuters stand in the sun or on the road.",
    category: "infrastructure",
    city: "Chennai",
    locality: "Teynampet",
    submittedOn: "2026-10-21",
    status: "Resolved",
    priority: "Medium",
    department: "Bus Route Infrastructure",
    images: [shelterImage],
    timeline: [
      { status: "Received", date: "2026-10-21", note: "Report submitted with a photograph." },
      { status: "Verified", date: "2026-10-22", note: "Routed to bus route infrastructure." },
      { status: "Assigned", date: "2026-10-23", note: "Assigned to the civil works team." },
      {
        status: "In Progress",
        date: "2026-11-03",
        note: "Paving relaid. Roof panel replacement under way.",
      },
      {
        status: "Resolved",
        date: "2026-11-12",
        note: "Work completed. Officer verified the photographs.",
      },
    ],
  },
  {
    id: "UA-2026-BLR-00562",
    title: "Waterlogging under Silk Board underpass",
    description:
      "Water collects under the underpass after every shower and takes hours to drain. Vehicles stall and pedestrians have no dry path.",
    category: "water",
    city: "Bengaluru",
    locality: "Silk Board Junction",
    submittedOn: "2026-11-15",
    status: "Verified",
    priority: "High",
    department: "Storm Water Drains",
    images: [drainageImage],
    timeline: [
      { status: "Received", date: "2026-11-15", note: "Report submitted." },
      {
        status: "Verified",
        date: "2026-11-16",
        note: "Merged with four similar reports. Escalated for a site inspection.",
      },
    ],
  },
  {
    id: "UA-2026-PUN-00139",
    title: "Road surface patched after pothole complaint",
    description:
      "A series of potholes on the service road near the IT park was reported by several residents. The stretch has now been resurfaced.",
    category: "roads",
    city: "Pune",
    locality: "Hinjewadi Phase 1",
    submittedOn: "2026-09-28",
    status: "Closed",
    priority: "Medium",
    department: "Road Maintenance",
    images: [repairImage],
    timeline: [
      { status: "Received", date: "2026-09-28", note: "Report submitted." },
      { status: "Verified", date: "2026-09-29", note: "Merged with six duplicate reports." },
      { status: "Assigned", date: "2026-09-30", note: "Assigned to the road maintenance crew." },
      { status: "In Progress", date: "2026-10-06", note: "Resurfacing started." },
      {
        status: "Resolved",
        date: "2026-10-09",
        note: "Resurfacing completed. Photographs uploaded.",
      },
      { status: "Closed", date: "2026-10-11", note: "Citizen confirmed the fix." },
    ],
  },
  {
    id: "UA-2026-IND-00211",
    title: "Fallen tree branch blocking park entrance",
    description:
      "A large branch fell during the storm and is blocking the main gate of the neighbourhood park. Walkers are climbing over the railing to enter.",
    category: "parks",
    city: "Indore",
    locality: "Palasia",
    submittedOn: "2026-11-30",
    status: "Received",
    priority: "Medium",
    department: "Horticulture",
    images: [parkImage],
    timeline: [
      { status: "Received", date: "2026-11-30", note: "Report submitted. Awaiting validation." },
    ],
  },
  {
    id: "UA-2026-DEL-00702",
    title: "Open dumping beside the Ring Road service lane",
    description:
      "Construction debris and household waste are being dumped on the open plot beside the service lane, often at night.",
    category: "sanitation",
    city: "Delhi",
    locality: "Moti Bagh",
    submittedOn: "2026-11-05",
    status: "In Progress",
    priority: "Medium",
    department: "Sanitation",
    images: [binImage],
    timeline: [
      { status: "Received", date: "2026-11-05", note: "Report submitted." },
      { status: "Verified", date: "2026-11-06", note: "Routed to the zonal sanitation office." },
      {
        status: "Assigned",
        date: "2026-11-07",
        note: "Assigned to the enforcement and clearance team.",
      },
      {
        status: "In Progress",
        date: "2026-11-17",
        note: "Clearance scheduled. SLA exceeded and escalated to the zonal officer.",
      },
    ],
  },
];

export function getIssueById(id) {
  return ISSUES.find((issue) => issue.id === id);
}

export function countIssuesInCategory(slug) {
  return ISSUES.filter((issue) => issue.category === slug).length;
}

// Dates are stored as YYYY-MM-DD; format in UTC so server and browser render the same text.
export function formatDate(isoDate) {
  return new Date(isoDate).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}
