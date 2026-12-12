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

// DEMO data for the Department Admin and Officer portals (Pune West zone). Each export stands in
// for a Django REST endpoint, e.g. GET /api/staff/grievances/ and GET /api/departments/.
// Citizens' names and contact details are deliberately left out.

// SLA countdowns are measured against this fixed "now" so the demo always looks the same.
// No timers run in the browser; Django will own SLA tracking and automatic escalation.
export const DEMO_NOW = "2026-12-01T14:00:00";

export const DEPARTMENTS = [
  {
    id: "roads",
    name: "Roads and Infrastructure",
    categories: ["roads", "infrastructure"],
    slaHours: 120,
    head: "Executive Engineer, Roads",
  },
  {
    id: "sanitation",
    name: "Sanitation and Waste Management",
    categories: ["sanitation"],
    slaHours: 48,
    head: "Chief Sanitary Inspector",
  },
  {
    id: "water",
    name: "Water and Drainage",
    categories: ["water"],
    slaHours: 72,
    head: "Executive Engineer, Water",
  },
  {
    id: "electricity",
    name: "Electricity and Street Lighting",
    categories: ["streetlights"],
    slaHours: 72,
    head: "Electrical Engineer",
  },
  {
    id: "parks",
    name: "Parks and Public Spaces",
    categories: ["parks", "other"],
    slaHours: 168,
    head: "Superintendent, Gardens",
  },
];

export const OFFICERS = [
  {
    id: "o1",
    name: "Meera Kulkarni",
    department: "sanitation",
    areas: ["Kothrud", "Baner", "Aundh"],
  },
  { id: "o2", name: "Arjun Rao", department: "roads", areas: ["Aundh", "Shivajinagar", "Baner"] },
  {
    id: "o3",
    name: "Fatima Shaikh",
    department: "water",
    areas: ["Kothrud", "Shivajinagar", "Hadapsar"],
  },
  { id: "o4", name: "Vikram Singh", department: "electricity", areas: ["Baner", "Viman Nagar"] },
  { id: "o5", name: "Lakshmi Nair", department: "parks", areas: ["Aundh", "Baner", "Kothrud"] },
  {
    id: "o6",
    name: "Sameer Joshi",
    department: "sanitation",
    areas: ["Shivajinagar", "Hadapsar", "Viman Nagar"],
  },
];

export const WORKERS = [
  { id: "w1", name: "Suresh Yadav", department: "sanitation", area: "Kothrud" },
  { id: "w2", name: "Rekha Pawar", department: "sanitation", area: "Baner" },
  { id: "w3", name: "Ganesh More", department: "roads", area: "Aundh" },
  { id: "w4", name: "Imran Khan", department: "roads", area: "Shivajinagar" },
  { id: "w5", name: "Prakash Jadhav", department: "water", area: "Kothrud" },
  { id: "w6", name: "Anil Gaikwad", department: "water", area: "Hadapsar" },
  { id: "w7", name: "Rahul Shinde", department: "electricity", area: "Baner" },
  { id: "w8", name: "Sunita Kale", department: "parks", area: "Aundh" },
];

export const LOCALITIES = ["Aundh", "Baner", "Hadapsar", "Kothrud", "Shivajinagar", "Viman Nagar"];
export const PRIORITIES = ["Critical", "High", "Medium", "Low"];

// Status tabs for the admin grievance list. "Escalated" is a flag, not a status.
export const STAFF_STATUS_TABS = [
  "All",
  "New",
  "Awaiting Review",
  "Approved",
  "Assigned",
  "In Progress",
  "Resolved",
  "Rejected",
  "Reopened",
  "Escalated",
];
// Statuses that count toward each tab (resolution steps sit under In Progress / Resolved).
export const STAFF_TAB_OF = {
  New: "New",
  "Awaiting Review": "Awaiting Review",
  Approved: "Approved",
  Assigned: "Assigned",
  "In Progress": "In Progress",
  "Resolution Submitted": "In Progress",
  "Awaiting Citizen Verification": "Resolved",
  Resolved: "Resolved",
  Rejected: "Rejected",
  Reopened: "Reopened",
};

export const ESCALATION_REASONS = [
  "SLA deadline breached",
  "No field progress reported",
  "Repeated citizen reopening",
  "Requires inter-department coordination",
  "Safety risk to the public",
];

export const ESCALATION_AUTHORITIES = [
  "Deputy Municipal Commissioner, Zone 2",
  "Additional Commissioner (Projects)",
  "Ward Committee Chairperson",
];

export const findById = (list, id) => list.find((item) => item.id === id);
export const departmentName = (id) => findById(DEPARTMENTS, id)?.name ?? "Not routed";
export const personName = (id) => findById([...OFFICERS, ...WORKERS], id)?.name ?? "—";
export const departmentForCategory = (category) =>
  DEPARTMENTS.find((d) => d.categories.includes(category))?.id ?? "parks";

// Adds hours to an ISO date string (used for SLA deadlines).
export function addHours(iso, hours) {
  return new Date(new Date(iso).getTime() + hours * 3600_000).toISOString().slice(0, 19);
}

const h = (date, actor, type, note) => ({ date, actor, type, note });
const sla = (start, hours, escalation = null) => ({
  start,
  targetHours: hours,
  deadline: addHours(start, hours),
  escalation,
});
const g = (fields) => ({
  city: "Pune",
  images: [],
  linkedReports: [],
  duplicateCheck: { matches: [] },
  officerId: null,
  workerId: null,
  sla: null,
  ...fields,
});

export const STAFF_GRIEVANCES = [
  g({
    id: "UA-2026-00052",
    title: "Garbage dumped on Karve Road divider",
    category: "sanitation",
    locality: "Kothrud",
    address: "Karve Road divider, near Nal Stop flyover",
    submittedOn: "2026-12-01T09:10:00",
    status: "New",
    description:
      "Construction debris and household waste have been dumped along the divider overnight. The pile is now spilling into the right lane.",
    urgency: "High",
    systemPriority: "High",
    department: "sanitation",
    images: [binImage],
    history: [
      h("2026-12-01T09:10:00", "Citizen", "submitted", "Report submitted with one photograph."),
      h(
        "2026-12-01T09:11:00",
        "System",
        "validated",
        "Validated, classified High and routed to Sanitation and Waste Management.",
      ),
    ],
  }),
  g({
    id: "UA-2026-00051",
    title: "Pothole cluster on Baner Road service lane",
    category: "roads",
    locality: "Baner",
    address: "Baner Road service lane, opposite Balewadi High Street",
    submittedOn: "2026-12-01T08:20:00",
    status: "New",
    description:
      "Three potholes have opened next to each other on the service lane. Rickshaws are braking sharply and two-wheelers have skidded.",
    urgency: "Medium",
    systemPriority: "High",
    department: "roads",
    images: [potholeImage],
    duplicateCheck: {
      matches: [
        {
          id: "UA-2026-00031",
          title: "Deep pothole at Baner–Balewadi junction",
          status: "Resolved",
        },
      ],
    },
    history: [
      h("2026-12-01T08:20:00", "Citizen", "submitted", "Report submitted with one photograph."),
      h(
        "2026-12-01T08:21:00",
        "System",
        "validated",
        "Possible match with a resolved grievance nearby; flagged for review.",
      ),
    ],
  }),
  g({
    id: "UA-2026-00049",
    title: "Sewage overflowing from manhole",
    category: "water",
    locality: "Hadapsar",
    address: "Lane 4, Sasane Nagar, Hadapsar",
    submittedOn: "2026-11-30T19:45:00",
    status: "Awaiting Review",
    description:
      "The manhole outside the primary school overflows every evening. Sewage water has collected at the school gate.",
    urgency: "High",
    systemPriority: "Critical",
    department: "water",
    images: [drainageImage],
    linkedReports: ["UA-2026-00050"],
    duplicateCheck: {
      matches: [
        { id: "UA-2026-00050", title: "Bad smell and dirty water near school", status: "Linked" },
      ],
    },
    history: [
      h("2026-11-30T19:45:00", "Citizen", "submitted", "Report submitted with one photograph."),
      h(
        "2026-11-30T19:46:00",
        "System",
        "validated",
        "Classified Critical (school nearby) and routed to Water and Drainage.",
      ),
      h(
        "2026-12-01T07:30:00",
        "System",
        "linked",
        "UA-2026-00050 from another resident linked as supporting evidence.",
      ),
    ],
  }),
  g({
    id: "UA-2026-00047",
    title: "Streetlights flickering on Airport Road",
    category: "streetlights",
    locality: "Viman Nagar",
    address: "Airport Road, between Symbiosis gate and Phoenix Mall",
    submittedOn: "2026-11-30T21:15:00",
    status: "Awaiting Review",
    description: "Six consecutive lights flicker and go off for minutes at a time after 9 pm.",
    urgency: "",
    systemPriority: "Medium",
    department: "electricity",
    images: [streetlightsImage],
    history: [
      h("2026-11-30T21:15:00", "Citizen", "submitted", "Report submitted with one photograph."),
      h(
        "2026-11-30T21:16:00",
        "System",
        "validated",
        "Classified Medium and routed to Electricity and Street Lighting.",
      ),
    ],
  }),
  g({
    id: "UA-2026-00046",
    title: "Broken railing at Aundh lake promenade",
    category: "parks",
    locality: "Aundh",
    address: "Lakeside promenade, Aundh",
    submittedOn: "2026-11-29T10:05:00",
    status: "Approved",
    description:
      "A section of the iron railing along the water's edge has come loose and leans outward.",
    urgency: "High",
    systemPriority: "High",
    department: "parks",
    images: [parkImage],
    history: [
      h("2026-11-29T10:05:00", "Citizen", "submitted", "Report submitted with one photograph."),
      h(
        "2026-11-29T10:06:00",
        "System",
        "validated",
        "Classified High and routed to Parks and Public Spaces.",
      ),
      h(
        "2026-11-30T11:00:00",
        "Rohit Deshmukh",
        "approved",
        "Approved. Safety risk confirmed from the photograph.",
      ),
    ],
  }),
  g({
    id: "UA-2026-00044",
    title: "Collapsed bus shelter roof, Shivajinagar",
    category: "infrastructure",
    locality: "Shivajinagar",
    address: "University Road bus stop, Shivajinagar",
    submittedOn: "2026-11-28T16:40:00",
    status: "Approved",
    description:
      "Part of the shelter roof has caved in after the weekend storm. Commuters are standing in the road.",
    urgency: "Medium",
    systemPriority: "High",
    department: "roads",
    images: [shelterImage],
    history: [
      h("2026-11-28T16:40:00", "Citizen", "submitted", "Report submitted with one photograph."),
      h(
        "2026-11-28T16:41:00",
        "System",
        "validated",
        "Classified High and routed to Roads and Infrastructure.",
      ),
      h("2026-11-29T12:20:00", "Rohit Deshmukh", "approved", "Approved for assignment."),
    ],
  }),
  g({
    id: "UA-2026-00045",
    title: "Damaged footpath near Aundh market",
    category: "infrastructure",
    locality: "Aundh",
    address: "ITI Road, opposite Aundh vegetable market",
    submittedOn: "2026-11-26T09:40:00",
    status: "In Progress",
    description:
      "Several paver blocks have caved in along the footpath beside the vegetable market.",
    urgency: "Medium",
    systemPriority: "Medium",
    department: "roads",
    officerId: "o2",
    workerId: "w3",
    images: [streetImage],
    sla: sla("2026-11-28T10:00:00", 120),
    history: [
      h("2026-11-26T09:40:00", "Citizen", "submitted", "Report submitted with one photograph."),
      h(
        "2026-11-27T11:15:00",
        "Rohit Deshmukh",
        "approved",
        "Approved after site photos were checked.",
      ),
      h(
        "2026-11-28T10:00:00",
        "Rohit Deshmukh",
        "assigned",
        "Assigned to Arjun Rao · field worker Ganesh More.",
      ),
      h(
        "2026-11-30T08:30:00",
        "Ganesh More",
        "status",
        "Work started; damaged blocks being removed.",
      ),
    ],
  }),
  g({
    id: "UA-2026-00042",
    title: "Overflowing community bin, Paud Phata",
    category: "sanitation",
    locality: "Kothrud",
    address: "Paud Phata chowk, near the petrol pump",
    submittedOn: "2026-11-27T07:50:00",
    status: "Resolution Submitted",
    description:
      "The large community bin has not been emptied for three days and waste is spreading onto the footpath.",
    urgency: "Medium",
    systemPriority: "Medium",
    department: "sanitation",
    officerId: "o1",
    workerId: "w1",
    images: [binImage],
    sla: sla("2026-11-28T09:00:00", 48),
    resolution: {
      date: "2026-11-30T16:10:00",
      notes:
        "Bin emptied and the surrounding area swept and disinfected. Bin moved 2 m back from the footpath edge.",
      beforeImages: [binImage],
      afterImages: [sanitationImage],
    },
    history: [
      h("2026-11-27T07:50:00", "Citizen", "submitted", "Report submitted with one photograph."),
      h("2026-11-28T08:30:00", "Rohit Deshmukh", "approved", "Approved."),
      h(
        "2026-11-28T09:00:00",
        "Rohit Deshmukh",
        "assigned",
        "Assigned to Meera Kulkarni · field worker Suresh Yadav.",
      ),
      h("2026-11-30T07:00:00", "Suresh Yadav", "status", "Work started."),
      h(
        "2026-11-30T16:10:00",
        "Suresh Yadav",
        "evidence_submitted",
        "Marked resolved with before and after photographs.",
      ),
    ],
  }),
  g({
    id: "UA-2026-00039",
    title: "Public toilet without water supply, Baner",
    category: "sanitation",
    locality: "Baner",
    address: "Public toilet block, Baner gaon bus stop",
    submittedOn: "2026-11-24T12:30:00",
    status: "Resolution Submitted",
    description: "The public toilet block has had no running water for a week and is unusable.",
    urgency: "High",
    systemPriority: "High",
    department: "sanitation",
    officerId: "o1",
    workerId: "w2",
    images: [streetImage],
    sla: sla("2026-11-25T10:00:00", 48),
    resolution: {
      date: "2026-11-27T18:00:00",
      notes:
        "Inlet valve replaced and overhead tank cleaned. Water supply restored to all six cubicles.",
      beforeImages: [streetImage],
      afterImages: [sanitationImage],
    },
    history: [
      h("2026-11-24T12:30:00", "Citizen", "submitted", "Report submitted with one photograph."),
      h("2026-11-25T09:30:00", "Rohit Deshmukh", "approved", "Approved."),
      h(
        "2026-11-25T10:00:00",
        "Rohit Deshmukh",
        "assigned",
        "Assigned to Meera Kulkarni · field worker Rekha Pawar.",
      ),
      h(
        "2026-11-27T18:00:00",
        "Rekha Pawar",
        "evidence_submitted",
        "Marked resolved with before and after photographs.",
      ),
    ],
  }),
  g({
    id: "UA-2026-00037",
    title: "Dead animal not removed, Aundh",
    category: "sanitation",
    locality: "Aundh",
    address: "Bremen Chowk service road, Aundh",
    submittedOn: "2026-11-29T18:00:00",
    status: "In Progress",
    description: "A dead dog has been lying by the service road since yesterday evening.",
    urgency: "High",
    systemPriority: "High",
    department: "sanitation",
    officerId: "o1",
    workerId: "w2",
    sla: sla("2026-11-30T09:00:00", 48),
    history: [
      h("2026-11-29T18:00:00", "Citizen", "submitted", "Report submitted without photographs."),
      h("2026-11-30T08:40:00", "Rohit Deshmukh", "approved", "Approved."),
      h(
        "2026-11-30T09:00:00",
        "Rohit Deshmukh",
        "assigned",
        "Assigned to Meera Kulkarni · field worker Rekha Pawar.",
      ),
      h("2026-12-01T08:00:00", "Rekha Pawar", "status", "Carcass removal vehicle requested."),
    ],
  }),
  g({
    id: "UA-2026-00036",
    title: "Garbage not collected for four days",
    category: "sanitation",
    locality: "Kothrud",
    address: "Corner of Lane 5, Karve Nagar, Kothrud",
    submittedOn: "2026-11-20T08:05:00",
    status: "Awaiting Citizen Verification",
    description: "The community bin at the corner of Lane 5 has not been cleared since Thursday.",
    urgency: "Medium",
    systemPriority: "Medium",
    department: "sanitation",
    officerId: "o1",
    workerId: "w1",
    images: [binImage],
    sla: sla("2026-11-22T07:00:00", 48),
    resolution: {
      date: "2026-11-28T15:30:00",
      notes: "Accumulated waste cleared and the bin area washed.",
      beforeImages: [binImage],
      afterImages: [sanitationImage],
    },
    history: [
      h("2026-11-20T08:05:00", "Citizen", "submitted", "Report submitted."),
      h("2026-11-21T10:10:00", "Rohit Deshmukh", "approved", "Approved."),
      h(
        "2026-11-22T07:00:00",
        "Rohit Deshmukh",
        "assigned",
        "Assigned to Meera Kulkarni · field worker Suresh Yadav.",
      ),
      h("2026-11-24T07:05:00", "System", "sla_breached", "SLA target of 48 hours passed."),
      h(
        "2026-11-28T15:30:00",
        "Suresh Yadav",
        "evidence_submitted",
        "Marked resolved with photographs.",
      ),
      h(
        "2026-11-29T10:45:00",
        "Meera Kulkarni",
        "evidence_approved",
        "Evidence approved. Verification request sent to the citizen (simulated).",
      ),
    ],
  }),
  g({
    id: "UA-2026-00043",
    title: "Water pipeline leaking on Paud Road",
    category: "water",
    locality: "Kothrud",
    address: "Paud Road service lane, near Kothrud bus depot",
    submittedOn: "2026-11-29T07:55:00",
    status: "Assigned",
    description: "Clean water has been gushing from a cracked pipeline joint since Sunday morning.",
    urgency: "High",
    systemPriority: "High",
    department: "water",
    officerId: "o3",
    workerId: "w5",
    images: [pipelineImage],
    sla: sla("2026-11-29T16:00:00", 72),
    history: [
      h("2026-11-29T07:55:00", "Citizen", "submitted", "Report submitted."),
      h("2026-11-29T12:00:00", "Rohit Deshmukh", "approved", "Approved."),
      h(
        "2026-11-29T16:00:00",
        "Rohit Deshmukh",
        "assigned",
        "Assigned to Fatima Shaikh · field worker Prakash Jadhav.",
      ),
    ],
  }),
  g({
    id: "UA-2026-00038",
    title: "Storm drain overflowing on FC Road",
    category: "water",
    locality: "Shivajinagar",
    address: "FC Road, outside Fergusson College main gate",
    submittedOn: "2026-11-08T08:15:00",
    status: "Reopened",
    description: "The storm-water drain outside the college gate overflows after every shower.",
    urgency: "High",
    systemPriority: "High",
    department: "water",
    officerId: "o3",
    workerId: "w6",
    images: [drainageImage],
    sla: sla("2026-11-18T20:00:00", 72, {
      reason: "Repeated citizen reopening",
      remarks: "Second failure at the same spot; needs a culvert inspection.",
      to: "Deputy Municipal Commissioner, Zone 2",
      date: "2026-11-22T10:00:00",
      by: "Rohit Deshmukh",
    }),
    history: [
      h("2026-11-08T08:15:00", "Citizen", "submitted", "Report submitted."),
      h(
        "2026-11-10T09:00:00",
        "Rohit Deshmukh",
        "assigned",
        "Assigned to Fatima Shaikh · field worker Anil Gaikwad.",
      ),
      h("2026-11-15T11:00:00", "Fatima Shaikh", "evidence_approved", "Evidence approved."),
      h(
        "2026-11-18T19:40:00",
        "Citizen",
        "reopened",
        "Citizen reported the drain overflowed again.",
      ),
      h("2026-11-18T20:00:00", "System", "sla_restarted", "SLA restarted with a 72-hour target."),
      h(
        "2026-11-22T10:00:00",
        "Rohit Deshmukh",
        "escalated",
        "Escalated to Deputy Municipal Commissioner, Zone 2: repeated citizen reopening.",
      ),
    ],
  }),
  g({
    id: "UA-2026-00034",
    title: "Streetlight out on Baner Road",
    category: "streetlights",
    locality: "Baner",
    address: "Baner Road, opposite Baner bus stop",
    submittedOn: "2026-11-15T21:00:00",
    status: "Assigned",
    description: "Two consecutive streetlights opposite the bus stop have been off for a week.",
    urgency: "Medium",
    systemPriority: "Medium",
    department: "electricity",
    officerId: "o4",
    workerId: "w7",
    images: [brokenLightImage],
    sla: sla("2026-11-18T10:00:00", 72),
    history: [
      h("2026-11-15T21:00:00", "Citizen", "submitted", "Report submitted."),
      h("2026-11-17T09:20:00", "Rohit Deshmukh", "approved", "Approved."),
      h(
        "2026-11-18T10:00:00",
        "Rohit Deshmukh",
        "assigned",
        "Assigned to Vikram Singh · field worker Rahul Shinde.",
      ),
      h("2026-11-21T10:00:00", "System", "sla_breached", "SLA target of 72 hours passed."),
    ],
  }),
  g({
    id: "UA-2026-00033",
    title: "Missed door-to-door collection, Lane 12",
    category: "sanitation",
    locality: "Kothrud",
    address: "Lane 12, Mayur Colony, Kothrud",
    submittedOn: "2026-11-10T08:00:00",
    status: "Resolved",
    resolvedOn: "2026-11-12T09:00:00",
    description: "Wet waste has not been collected from Lane 12 for three days.",
    urgency: "Medium",
    systemPriority: "Medium",
    department: "sanitation",
    officerId: "o1",
    workerId: "w1",
    sla: sla("2026-11-10T12:00:00", 48),
    history: [
      h("2026-11-10T08:00:00", "Citizen", "submitted", "Report submitted."),
      h(
        "2026-11-10T12:00:00",
        "Rohit Deshmukh",
        "assigned",
        "Assigned to Meera Kulkarni · field worker Suresh Yadav.",
      ),
      h("2026-11-11T17:00:00", "Meera Kulkarni", "evidence_approved", "Evidence approved."),
      h("2026-11-12T09:00:00", "Citizen", "closed", "Citizen confirmed the fix. Grievance closed."),
    ],
  }),
  g({
    id: "UA-2026-00031",
    title: "Deep pothole at Baner–Balewadi junction",
    category: "roads",
    locality: "Baner",
    address: "Baner–Balewadi Road junction",
    submittedOn: "2026-10-28T10:30:00",
    status: "Resolved",
    resolvedOn: "2026-11-07T18:30:00",
    description: "A wide pothole has formed in the left lane at the junction.",
    urgency: "High",
    systemPriority: "High",
    department: "roads",
    officerId: "o2",
    workerId: "w3",
    images: [potholeImage],
    sla: sla("2026-10-30T08:00:00", 120),
    history: [
      h("2026-10-28T10:30:00", "Citizen", "submitted", "Report submitted."),
      h(
        "2026-10-30T08:00:00",
        "Rohit Deshmukh",
        "assigned",
        "Assigned to Arjun Rao · field worker Ganesh More.",
      ),
      h("2026-11-06T10:00:00", "Arjun Rao", "evidence_approved", "Evidence approved."),
      h("2026-11-07T18:30:00", "Citizen", "closed", "Citizen confirmed the fix. Grievance closed."),
    ],
  }),
  g({
    id: "UA-2026-00041",
    title: "Hoarding blocking view at society gate",
    category: "other",
    locality: "Baner",
    address: "Inside compound, Green Park Society, Baner",
    submittedOn: "2026-11-22T18:20:00",
    status: "Rejected",
    description:
      "A large hoarding inside a private compound blocks the view of traffic at the gate.",
    urgency: "Low",
    systemPriority: "Low",
    department: "parks",
    rejectionReason: "Located on private property, outside municipal grievance jurisdiction.",
    history: [
      h("2026-11-22T18:20:00", "Citizen", "submitted", "Report submitted."),
      h(
        "2026-11-23T10:05:00",
        "Rohit Deshmukh",
        "rejected",
        "Rejected: located on private property. Citizen notified (simulated).",
      ),
    ],
  }),
];

export const STAFF_NOTIFICATIONS = {
  department_admin: [
    {
      id: "a1",
      date: "2026-12-01T09:11:00",
      read: false,
      grievanceId: "UA-2026-00052",
      message: "New High-priority grievance in Kothrud awaiting review.",
    },
    {
      id: "a2",
      date: "2026-12-01T08:21:00",
      read: false,
      grievanceId: "UA-2026-00051",
      message: "Possible duplicate flagged on a new Baner pothole report.",
    },
    {
      id: "a3",
      date: "2026-11-21T10:00:00",
      read: false,
      grievanceId: "UA-2026-00034",
      message: "SLA breached: Baner Road streetlight has passed its 72-hour target.",
    },
    {
      id: "a4",
      date: "2026-11-30T11:00:00",
      read: true,
      grievanceId: "UA-2026-00046",
      message: "Approved grievance at Aundh lake promenade still needs assignment.",
    },
  ],
  officer: [
    {
      id: "f1",
      date: "2026-11-30T16:11:00",
      read: false,
      grievanceId: "UA-2026-00042",
      message: "Suresh Yadav submitted resolution evidence for Paud Phata bin.",
    },
    {
      id: "f2",
      date: "2026-11-27T18:01:00",
      read: false,
      grievanceId: "UA-2026-00039",
      message: "Rekha Pawar submitted resolution evidence for the Baner toilet block.",
    },
    {
      id: "f3",
      date: "2026-12-01T08:00:00",
      read: true,
      grievanceId: "UA-2026-00037",
      message: "SLA warning: Aundh carcass removal is due within 24 hours.",
    },
  ],
};

// SLA state for one grievance at DEMO_NOW: within | approaching | breached | escalated | completed | none
export function slaState(grievance) {
  const { sla: s, status } = grievance;
  if (!s) return "none";
  if (s.escalation) return "escalated";
  if (["Resolved", "Awaiting Citizen Verification"].includes(status)) return "completed";
  const remainingHours = (new Date(s.deadline) - new Date(DEMO_NOW)) / 3600_000;
  if (remainingHours < 0) return "breached";
  if (remainingHours <= Math.min(24, s.targetHours * 0.25)) return "approaching";
  return "within";
}

// "2 d 4 h left" / "3 d 2 h overdue", measured from DEMO_NOW
export function remainingLabel(deadline) {
  const hours = Math.round((new Date(deadline) - new Date(DEMO_NOW)) / 3600_000);
  const abs = Math.abs(hours);
  const text = abs >= 24 ? `${Math.floor(abs / 24)} d ${abs % 24} h` : `${abs} h`;
  return hours >= 0 ? `${text} left` : `${text} overdue`;
}

// Figures for dashboards and reports, computed from whichever grievances the viewer may see.
export function computeStats(grievances) {
  const count = (fn) => grievances.filter(fn).length;
  const resolved = grievances.filter((x) => x.status === "Resolved");
  const withSla = grievances.filter((x) => x.sla);
  const breachedEver = withSla.filter(
    (x) =>
      ["breached", "escalated"].includes(slaState(x)) ||
      x.history.some((e) => e.type === "sla_breached"),
  );
  const avgDays = resolved.length
    ? resolved.reduce(
        (sum, x) => sum + (new Date(x.resolvedOn) - new Date(x.submittedOn)) / 86_400_000,
        0,
      ) / resolved.length
    : 0;
  return {
    total: grievances.length,
    newCount: count((x) => x.status === "New"),
    awaitingReview: count((x) => x.status === "Awaiting Review"),
    inProgress: count((x) =>
      ["Assigned", "In Progress", "Resolution Submitted", "Reopened"].includes(x.status),
    ),
    resolved: count((x) => ["Resolved", "Awaiting Citizen Verification"].includes(x.status)),
    rejected: count((x) => x.status === "Rejected"),
    breached: count((x) => slaState(x) === "breached"),
    escalated: count((x) => slaState(x) === "escalated"),
    pendingAssignment: count((x) => x.status === "Approved"),
    awaitingEvidenceReview: count((x) => x.status === "Resolution Submitted"),
    resolutionRate: grievances.length
      ? Math.round((resolved.length / count((x) => x.status !== "Rejected")) * 100)
      : 0,
    avgResolutionDays: avgDays.toFixed(1),
    slaCompliance: withSla.length
      ? Math.round(((withSla.length - breachedEver.length) / withSla.length) * 100)
      : 100,
  };
}
