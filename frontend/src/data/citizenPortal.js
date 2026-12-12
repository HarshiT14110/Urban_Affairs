import potholeImage from "@/assets/pothole-road.jpg";
import repairImage from "@/assets/road-repair-workers.jpg";
import binImage from "@/assets/overflowing-bin.jpg";
import sanitationImage from "@/assets/sanitation-workers.jpg";
import drainageImage from "@/assets/monsoon-drainage.jpg";
import pipelineImage from "@/assets/leaking-pipeline.jpg";
import brokenLightImage from "@/assets/citizen-reporting.jpg";
import streetImage from "@/assets/hero-mumbai-street.jpg";
import parkImage from "@/assets/public-park-morning.jpg";
import { CATEGORIES } from "@/data/categories";
import { ISSUES } from "@/data/issues";

// DEMO data for the signed-in citizen (Ananya Iyer). Every getter here is a stand-in for a
// Django REST endpoint, e.g. GET /api/citizen/grievances/ and GET /api/citizen/notifications/.

// Portal categories: the six public ones plus a catch-all for reporting.
export const PORTAL_CATEGORIES = [
  ...CATEGORIES.map(({ slug, name }) => ({ slug, name })),
  { slug: "other", name: "Other Civic Issues" },
];

export function categoryName(slug) {
  return PORTAL_CATEGORIES.find((category) => category.slug === slug)?.name ?? "Other Civic Issues";
}

// Cities the demo service covers. "Other city" exists to show the rejected outcome.
export const SERVICE_CITIES = ["Mumbai", "Bengaluru", "Delhi", "Chennai", "Pune", "Indore"];

// Status shown to the citizen, and the filter tab each status belongs to.
export const STATUS_TABS = ["All", "Pending", "In Progress", "Resolved", "Reopened", "Rejected"];
export const STATUS_TAB_OF = {
  Pending: "Pending",
  Linked: "Pending",
  "In Progress": "In Progress",
  "Awaiting Verification": "In Progress",
  Resolved: "Resolved",
  Reopened: "Reopened",
  Rejected: "Rejected",
};

// The twelve workflow stages from the grievance process diagram, in order.
export const WORKFLOW_STAGES = [
  { key: "submitted", label: "Grievance Submitted" },
  { key: "validation", label: "System Validation" },
  { key: "duplicate_check", label: "Duplicate Check" },
  { key: "classification", label: "Category and Priority Classification" },
  { key: "routing", label: "Department Routing" },
  { key: "review", label: "Admin / Officer Review" },
  { key: "assignment", label: "Officer or Field Worker Assignment" },
  { key: "work", label: "Work In Progress" },
  { key: "resolution", label: "Resolution Evidence Submitted" },
  { key: "officer_verification", label: "Officer Verification" },
  { key: "citizen_verification", label: "Citizen Verification" },
  { key: "closed", label: "Grievance Closed" },
];
// Events outside the main sequence that can still appear on a timeline.
export const EXTRA_EVENTS = {
  rejected: "Submission Rejected",
  linked: "Linked to Existing Grievance",
  reopened: "Grievance Reopened",
};

export function stageLabel(key) {
  return WORKFLOW_STAGES.find((stage) => stage.key === key)?.label ?? EXTRA_EVENTS[key] ?? key;
}

export const CITIZEN_PROFILE = {
  fullName: "Ananya Iyer",
  email: "citizen@urbanaffairs.demo",
  mobile: "9823012345",
  city: "Pune",
  address: "Flat 4B, Sai Prasad Residency, Baner Road, Baner, Pune 411045",
};

const at = (stage, date, note) => ({ stage, date, note });

export const CITIZEN_GRIEVANCES = [
  {
    id: "UA-2026-00045",
    title: "Damaged footpath near Aundh market",
    description:
      "Several paver blocks have caved in along the footpath beside the vegetable market on ITI Road. Pedestrians are forced onto the road during evening rush hour.",
    category: "infrastructure",
    city: "Pune",
    locality: "Aundh",
    address: "ITI Road, opposite Aundh vegetable market",
    submittedOn: "2026-11-26T09:40:00",
    status: "In Progress",
    department: "Roads & Footpaths",
    images: [streetImage],
    timeline: [
      at("submitted", "2026-11-26T09:40:00", "Report received with one photograph."),
      at("validation", "2026-11-26T09:41:00", "Required details and location checked."),
      at("duplicate_check", "2026-11-26T09:41:00", "No matching open grievance found nearby."),
      at(
        "classification",
        "2026-11-26T09:42:00",
        "Classified as Public Infrastructure · Medium priority.",
      ),
      at("routing", "2026-11-26T09:42:00", "Routed to Roads & Footpaths, Aundh ward office."),
      at(
        "review",
        "2026-11-27T11:15:00",
        "Reviewed by the ward officer. Site inspection approved.",
      ),
      at(
        "assignment",
        "2026-11-28T10:00:00",
        "Assigned to a field team. Target completion: 5 working days.",
      ),
      at("work", "2026-11-30T08:30:00", "Field team on site; damaged blocks being removed."),
    ],
  },
  {
    id: "UA-2026-00043",
    title: "Water pipeline leaking on Paud Road",
    description:
      "Clean water has been gushing from a cracked pipeline joint near the Paud Road bus depot since Sunday morning, flooding the service lane.",
    category: "water",
    city: "Pune",
    locality: "Kothrud",
    address: "Paud Road service lane, near Kothrud bus depot",
    submittedOn: "2026-11-29T07:55:00",
    status: "Pending",
    department: "Water Supply",
    images: [pipelineImage],
    timeline: [
      at("submitted", "2026-11-29T07:55:00", "Report received with one photograph."),
      at("validation", "2026-11-29T07:56:00", "Required details and location checked."),
      at("duplicate_check", "2026-11-29T07:56:00", "No matching open grievance found nearby."),
      at(
        "classification",
        "2026-11-29T07:57:00",
        "Classified as Water & Drainage · High priority.",
      ),
      at("routing", "2026-11-29T07:57:00", "Routed to Water Supply, Kothrud zone."),
    ],
  },
  {
    id: "UA-2026-00041",
    title: "Hoarding blocking view at society gate",
    description:
      "A large advertising hoarding has been installed inside the compound wall of a private society, blocking the view of oncoming traffic at the gate.",
    category: "other",
    city: "Pune",
    locality: "Baner",
    address: "Inside compound, Green Park Society, Baner",
    submittedOn: "2026-11-22T18:20:00",
    status: "Rejected",
    department: "—",
    rejectionReason:
      "The hoarding stands on private property, which is outside municipal grievance jurisdiction. Please contact the society management or the licensing office.",
    images: [],
    timeline: [
      at("submitted", "2026-11-22T18:20:00", "Report received without photographs."),
      at(
        "validation",
        "2026-11-22T18:21:00",
        "Details checked; location is inside private premises.",
      ),
      at("rejected", "2026-11-23T10:05:00", "Not accepted: location is on private property."),
    ],
  },
  {
    id: "UA-2026-00040",
    title: "Broken bench and swing at Joggers Park",
    description:
      "One of the children's swings has a snapped chain and a bench near the entrance has a broken plank with exposed nails.",
    category: "parks",
    city: "Pune",
    locality: "Baner",
    address: "Joggers Park, Baner–Pashan Link Road",
    submittedOn: "2026-11-30T17:10:00",
    status: "Pending",
    department: "Gardens Department",
    images: [parkImage],
    timeline: [
      at("submitted", "2026-11-30T17:10:00", "Report received with one photograph."),
      at("validation", "2026-11-30T17:11:00", "Required details and location checked."),
      at("duplicate_check", "2026-11-30T17:11:00", "No matching open grievance found nearby."),
    ],
  },
  {
    id: "UA-2026-00038",
    title: "Storm drain overflowing on FC Road",
    description:
      "The storm-water drain outside the college gate overflows after every shower, leaving knee-deep water and silt across the footpath.",
    category: "water",
    city: "Pune",
    locality: "Shivajinagar",
    address: "FC Road, outside Fergusson College main gate",
    submittedOn: "2026-11-08T08:15:00",
    status: "Reopened",
    department: "Storm Water Drainage",
    images: [drainageImage],
    timeline: [
      at("submitted", "2026-11-08T08:15:00", "Report received with one photograph."),
      at("validation", "2026-11-08T08:16:00", "Required details and location checked."),
      at("duplicate_check", "2026-11-08T08:16:00", "No matching open grievance found nearby."),
      at(
        "classification",
        "2026-11-08T08:17:00",
        "Classified as Water & Drainage · High priority.",
      ),
      at("routing", "2026-11-08T08:17:00", "Routed to Storm Water Drainage, Shivajinagar."),
      at("review", "2026-11-09T12:30:00", "Reviewed by the drainage officer."),
      at("assignment", "2026-11-10T09:00:00", "Assigned to the desilting crew."),
      at("work", "2026-11-12T07:45:00", "Desilting work started."),
      at("resolution", "2026-11-14T16:20:00", "Field worker uploaded after-work photographs."),
      at(
        "officer_verification",
        "2026-11-15T11:00:00",
        "Officer approved the resolution evidence.",
      ),
      at(
        "reopened",
        "2026-11-18T19:40:00",
        "Citizen reported: drain overflowed again after rain on 17 Nov.",
      ),
    ],
  },
  {
    id: "UA-2026-00036",
    title: "Garbage not collected for four days",
    description:
      "The community bin at the corner of Lane 5 has not been cleared since Thursday. Waste has spilled onto the road and stray animals are scattering it.",
    category: "sanitation",
    city: "Pune",
    locality: "Kothrud",
    address: "Corner of Lane 5, Karve Nagar, Kothrud",
    submittedOn: "2026-11-20T08:05:00",
    status: "Awaiting Verification",
    department: "Solid Waste Management",
    images: [binImage],
    resolution: {
      date: "2026-11-28T15:30:00",
      notes:
        "Accumulated waste cleared and the bin area washed. The collection route for Lane 5 has been added to the daily morning round.",
      beforeImages: [binImage],
      afterImages: [sanitationImage],
    },
    timeline: [
      at("submitted", "2026-11-20T08:05:00", "Report received with one photograph."),
      at("validation", "2026-11-20T08:06:00", "Required details and location checked."),
      at("duplicate_check", "2026-11-20T08:06:00", "No matching open grievance found nearby."),
      at(
        "classification",
        "2026-11-20T08:07:00",
        "Classified as Garbage & Sanitation · Medium priority.",
      ),
      at("routing", "2026-11-20T08:07:00", "Routed to Solid Waste Management, Kothrud."),
      at("review", "2026-11-21T10:10:00", "Reviewed by the sanitation officer."),
      at("assignment", "2026-11-22T07:00:00", "Assigned to the ward collection supervisor."),
      at("work", "2026-11-27T07:30:00", "Clearance work started."),
      at(
        "resolution",
        "2026-11-28T15:30:00",
        "Field worker submitted before and after photographs.",
      ),
      at(
        "officer_verification",
        "2026-11-29T10:45:00",
        "Officer approved the evidence. Waiting for your confirmation.",
      ),
    ],
  },
  {
    id: "UA-2026-00034",
    title: "Streetlight out on Baner Road",
    description:
      "Two consecutive streetlights opposite the Baner bus stop have been off for a week, leaving the stretch dark after 7 pm.",
    category: "streetlights",
    city: "Pune",
    locality: "Baner",
    address: "Baner Road, opposite Baner bus stop",
    submittedOn: "2026-11-15T21:00:00",
    status: "In Progress",
    department: "Electrical Department",
    images: [brokenLightImage],
    timeline: [
      at("submitted", "2026-11-15T21:00:00", "Report received with one photograph."),
      at("validation", "2026-11-15T21:01:00", "Required details and location checked."),
      at("duplicate_check", "2026-11-15T21:01:00", "No matching open grievance found nearby."),
      at("classification", "2026-11-15T21:02:00", "Classified as Streetlights · Medium priority."),
      at("routing", "2026-11-15T21:02:00", "Routed to Electrical Department, Aundh–Baner."),
      at("review", "2026-11-17T09:20:00", "Reviewed by the electrical officer."),
      at("assignment", "2026-11-18T10:00:00", "Assigned to a lineman team."),
    ],
  },
  {
    id: "UA-2026-00031",
    title: "Deep pothole at Baner–Balewadi junction",
    description:
      "A wide pothole has formed in the left lane at the junction. Two-wheelers swerve sharply to avoid it, especially at night.",
    category: "roads",
    city: "Pune",
    locality: "Balewadi",
    address: "Baner–Balewadi Road junction, left lane towards Balewadi",
    submittedOn: "2026-10-28T10:30:00",
    status: "Resolved",
    department: "Roads & Footpaths",
    images: [potholeImage],
    resolution: {
      date: "2026-11-05T14:00:00",
      notes: "Pothole cut to shape, filled with hot-mix asphalt and compacted.",
      beforeImages: [potholeImage],
      afterImages: [repairImage],
    },
    feedback: { rating: 4, comment: "Quick repair. The patch is slightly uneven but safe now." },
    timeline: [
      at("submitted", "2026-10-28T10:30:00", "Report received with one photograph."),
      at("validation", "2026-10-28T10:31:00", "Required details and location checked."),
      at("duplicate_check", "2026-10-28T10:31:00", "No matching open grievance found nearby."),
      at(
        "classification",
        "2026-10-28T10:32:00",
        "Classified as Roads & Potholes · High priority.",
      ),
      at("routing", "2026-10-28T10:32:00", "Routed to Roads & Footpaths, Baner ward."),
      at("review", "2026-10-29T09:00:00", "Reviewed by the roads officer."),
      at("assignment", "2026-10-30T08:00:00", "Assigned to the road repair crew."),
      at("work", "2026-11-04T07:00:00", "Repair work started."),
      at(
        "resolution",
        "2026-11-05T14:00:00",
        "Field worker submitted before and after photographs.",
      ),
      at("officer_verification", "2026-11-06T10:00:00", "Officer approved the evidence."),
      at("citizen_verification", "2026-11-07T18:30:00", "You confirmed the issue was fixed."),
      at("closed", "2026-11-07T18:30:00", "Grievance closed with your feedback."),
    ],
  },
];

export const CITIZEN_NOTIFICATIONS = [
  {
    id: "n10",
    type: "verification_requested",
    grievanceId: "UA-2026-00036",
    date: "2026-11-29T10:46:00",
    read: false,
    message: "Please confirm whether the garbage at Lane 5, Karve Nagar has been cleared.",
  },
  {
    id: "n9",
    type: "work_started",
    grievanceId: "UA-2026-00045",
    date: "2026-11-30T08:31:00",
    read: false,
    message: "A field team has started work on the damaged footpath near Aundh market.",
  },
  {
    id: "n8",
    type: "id_generated",
    grievanceId: "UA-2026-00040",
    date: "2026-11-30T17:11:00",
    read: false,
    message: "Your report about Joggers Park received reference number UA-2026-00040.",
  },
  {
    id: "n7",
    type: "department_assigned",
    grievanceId: "UA-2026-00043",
    date: "2026-11-29T07:57:00",
    read: true,
    message: "Your pipeline leak report was routed to the Water Supply department.",
  },
  {
    id: "n6",
    type: "resolution_submitted",
    grievanceId: "UA-2026-00036",
    date: "2026-11-28T15:31:00",
    read: true,
    message: "The field team submitted resolution photographs for the uncollected garbage report.",
  },
  {
    id: "n5",
    type: "rejected",
    grievanceId: "UA-2026-00041",
    date: "2026-11-23T10:05:00",
    read: true,
    message: "Your hoarding report was not accepted: the location is on private property.",
  },
  {
    id: "n4",
    type: "reopened",
    grievanceId: "UA-2026-00038",
    date: "2026-11-18T19:41:00",
    read: true,
    message: "Your FC Road drain grievance was reopened and sent back to the department.",
  },
  {
    id: "n3",
    type: "duplicate_linked",
    grievanceId: "UA-2026-00034",
    date: "2026-11-16T09:00:00",
    read: true,
    message:
      "Another resident's report of the same streetlight was linked to your grievance as supporting evidence.",
  },
  {
    id: "n2",
    type: "closed",
    grievanceId: "UA-2026-00031",
    date: "2026-11-07T18:31:00",
    read: true,
    message:
      "Your pothole grievance at the Baner–Balewadi junction is closed. Thank you for your feedback.",
  },
  {
    id: "n1",
    type: "submitted",
    grievanceId: "UA-2026-00031",
    date: "2026-10-28T10:30:00",
    read: true,
    message: "We received your report about the pothole at the Baner–Balewadi junction.",
  },
];

export const NOTIFICATION_LABELS = {
  submitted: "Grievance submitted",
  id_generated: "Grievance ID generated",
  duplicate_linked: "Duplicate grievance linked",
  rejected: "Grievance rejected",
  department_assigned: "Department assigned",
  work_started: "Work started",
  resolution_submitted: "Resolution submitted",
  verification_requested: "Verification requested",
  closed: "Grievance closed",
  reopened: "Grievance reopened",
};

// Next demo reference in the UA-2026-00001 format, one above the highest existing number.
export function nextGrievanceId(grievances) {
  const numbers = grievances.map((g) => Number(g.id.match(/^UA-2026-(\d{5})$/)?.[1] ?? 0));
  return `UA-2026-${String(Math.max(0, ...numbers) + 1).padStart(5, "0")}`;
}

// DEMO duplicate check: a simple same-category, same-city match against sample data.
// Real duplicate detection will be done by the Django backend.
export function findPossibleDuplicates(report, ownGrievances) {
  const own = ownGrievances.map((g) => ({ ...g, owned: true }));
  const open = (g) => !["Resolved", "Closed", "Rejected"].includes(g.status);
  return [...own, ...ISSUES]
    .filter((g) => open(g) && g.category === report.category && g.city === report.city)
    .slice(0, 3)
    .map((g) => ({
      id: g.id,
      title: g.title,
      city: g.city,
      locality: g.locality,
      status: g.status,
      owned: Boolean(g.owned),
    }));
}

export function formatDateTime(iso) {
  return new Date(iso).toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}
