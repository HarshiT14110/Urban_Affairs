import binImage from "@/assets/overflowing-bin.jpg";
import sanitationImage from "@/assets/sanitation-workers.jpg";
import drainageImage from "@/assets/monsoon-drainage.jpg";
import streetImage from "@/assets/hero-mumbai-street.jpg";
import repairImage from "@/assets/road-repair-workers.jpg";
import { DEMO_NOW } from "@/data/staffPortal";

// DEMO data for the Field Worker portal: tasks assigned to Suresh Yadav (Sanitation, Kothrud).
// Stands in for GET /api/field-worker/tasks/ and GET /api/field-worker/notifications/.
// Kept separate from the admin/officer and citizen datasets until Django connects them.

export const WORKER_PROFILE = {
  id: "w1",
  name: "Suresh Yadav",
  department: "Sanitation and Waste Management",
  area: "Kothrud ward (Karve Nagar, Erandwane, Paud Phata)",
  employeeId: "PMC-SAN-2214",
  supervisor: "Meera Kulkarni",
};

export const TASK_STATUSES = [
  "New Assignment",
  "Accepted",
  "In Progress",
  "Submitted for Verification",
  "Rework Required",
  "Verified",
  "Declined",
  "Reassigned",
];
export const TASK_TABS = [
  { label: "All Tasks", statuses: null },
  { label: "New Assignments", statuses: ["New Assignment"] },
  { label: "Accepted", statuses: ["Accepted"] },
  { label: "In Progress", statuses: ["In Progress"] },
  { label: "Submitted for Verification", statuses: ["Submitted for Verification"] },
  { label: "Rework Required", statuses: ["Rework Required"] },
  { label: "Verified / Completed", statuses: ["Verified"] },
];
export const ACTIVE_STATUSES = ["New Assignment", "Accepted", "In Progress", "Rework Required"];

// Workflow rules: the only actions a worker may take in each status.
// There is deliberately no "verify" action — only the officer can approve evidence.
export const WORKER_ACTIONS = {
  "New Assignment": ["accept", "decline"],
  Accepted: ["start"],
  "In Progress": ["progress", "submit"],
  "Rework Required": ["resume"],
};
export const canDo = (task, action) => (WORKER_ACTIONS[task.status] ?? []).includes(action);

export const DECLINE_REASONS = [
  "Outside my assigned service area",
  "Requires equipment or vehicle I don't have",
  "Needs a different department",
  "On approved leave during the deadline",
  "Other",
];
export const PROGRESS_TYPES = {
  progress: "Progress note",
  inspection: "Inspection finding",
  remark: "Work remark",
};

// Deadline state at the fixed demo clock: overdue | approaching (≤ 24 h) | on_track | done
export function deadlineState(task) {
  if (!ACTIVE_STATUSES.includes(task.status)) return "done";
  const hours = (new Date(task.deadline) - new Date(DEMO_NOW)) / 3600_000;
  if (hours < 0) return "overdue";
  if (hours <= 24) return "approaching";
  return "on_track";
}

// Returns { field: message } for a resolution draft; empty object when it can be submitted.
export function validateResolution(draft) {
  const errors = {};
  if (draft.afterPhotos.length === 0) errors.afterPhotos = "Add at least one after photograph.";
  if (draft.workPerformed.trim().length < 10)
    errors.workPerformed = "Describe the work performed (at least 10 characters).";
  if (draft.resolution.trim().length < 10)
    errors.resolution = "Describe how the issue was resolved (at least 10 characters).";
  if (!draft.completionDate) errors.completionDate = "Enter the completion date.";
  return errors;
}

export const emptyDraft = () => ({
  inspectionPhotos: [],
  afterPhotos: [],
  workPerformed: "",
  resolution: "",
  materials: "",
  completionDate: "",
  remarks: "",
});

// Basic performance figures from the worker's own task records
export function workerStats(tasks) {
  const verified = tasks.filter((t) => t.status === "Verified");
  const submissions = tasks.flatMap((t) => t.submissions);
  const days = verified.map(
    (t) => (new Date(t.submissions.at(-1).date) - new Date(t.assignedOn)) / 86_400_000,
  );
  return {
    completed: tasks.filter((t) => ["Submitted for Verification", "Verified"].includes(t.status))
      .length,
    verified: verified.length,
    rework: submissions.filter((s) => s.outcome === "rework").length,
    avgDays: days.length ? (days.reduce((a, b) => a + b, 0) / days.length).toFixed(1) : "—",
  };
}

const photo = (url, name) => ({ url, name });
const ev = (date, actor, type, note) => ({ date, actor, type, note });
const ME = "Suresh Yadav";
const OFFICER = "Meera Kulkarni";
const task = (fields) => ({
  category: "sanitation",
  department: "Sanitation and Waste Management",
  officer: OFFICER,
  startedOn: null,
  progress: [],
  submissions: [],
  declineReason: "",
  ...fields,
});

export const WORKER_TASKS = [
  task({
    id: "FT-3108",
    grievanceId: "UA-2026-00053",
    title: "Overflowing bins outside Kothrud vegetable market",
    priority: "High",
    status: "New Assignment",
    locality: "Kothrud",
    address: "Gate 2, Kothrud Mandai, Karve Road",
    coordinates: "18.5074° N, 73.8077° E",
    description:
      "All four community bins at the market gate are overflowing and vegetable waste is rotting on the road. Cattle are gathering around the pile.",
    images: [photo(binImage, "citizen-photo-1.jpg")],
    assignedOn: "2026-12-01T10:30:00",
    deadline: "2026-12-03T10:30:00",
    slaHours: 48,
    instructions:
      "Clear all four bins and the spill on the road. Coordinate with the compactor vehicle on the 2 pm round. Photograph each bin after clearing.",
    history: [
      ev(
        "2026-12-01T10:30:00",
        OFFICER,
        "assigned",
        "Assignment created and sent to Suresh Yadav.",
      ),
    ],
  }),
  task({
    id: "FT-3107",
    grievanceId: "UA-2026-00048",
    title: "Plastic and silt choking roadside gutter, Karve Nagar",
    priority: "Critical",
    status: "New Assignment",
    locality: "Kothrud",
    address: "Lane 7, Karve Nagar, opposite Hingne bus stop",
    coordinates: "18.4900° N, 73.8213° E",
    description:
      "The gutter is completely blocked with plastic and silt. Water is backing up into ground-floor shops whenever tankers wash the road.",
    images: [photo(drainageImage, "citizen-photo-1.jpg")],
    assignedOn: "2026-12-01T08:00:00",
    deadline: "2026-12-02T08:00:00",
    slaHours: 24,
    instructions:
      "Desilt the full 40 m stretch. Wear gloves and boots; drain contains broken glass according to the citizen.",
    history: [
      ev(
        "2026-12-01T08:00:00",
        OFFICER,
        "assigned",
        "Assignment created and sent to Suresh Yadav. Marked Critical.",
      ),
    ],
  }),
  task({
    id: "FT-3105",
    grievanceId: "UA-2026-00045",
    title: "Waste being burnt on Ideal Colony open plot",
    priority: "Medium",
    status: "Accepted",
    locality: "Kothrud",
    address: "Open plot behind Ideal Colony ground, Paud Road",
    coordinates: "18.5089° N, 73.8195° E",
    description:
      "Residents report waste being burnt every night on the open plot. Smoke enters nearby flats.",
    images: [photo(streetImage, "citizen-photo-1.jpg")],
    assignedOn: "2026-11-30T15:00:00",
    deadline: "2026-12-02T15:00:00",
    slaHours: 48,
    instructions:
      "Clear the remaining waste heap, douse embers and note any signs of who is dumping. Do not confront anyone.",
    history: [
      ev("2026-11-30T15:00:00", OFFICER, "assigned", "Assignment created."),
      ev("2026-11-30T16:20:00", ME, "accepted", "Assignment accepted."),
    ],
  }),
  task({
    id: "FT-3102",
    grievanceId: "UA-2026-00041",
    title: "Public urinal clogged, Mayur Colony",
    priority: "High",
    status: "In Progress",
    locality: "Kothrud",
    address: "Public urinal, Mayur Colony main road",
    coordinates: "18.5051° N, 73.8139° E",
    description: "The urinal outlet is clogged and waste water is flowing onto the footpath.",
    images: [photo(streetImage, "citizen-photo-1.jpg")],
    assignedOn: "2026-11-28T18:00:00",
    deadline: "2026-11-30T18:00:00",
    slaHours: 48,
    startedOn: "2026-11-29T09:00:00",
    instructions:
      "Clear the outlet blockage. If the pipe is broken, report it as an inspection finding so the officer can raise a civil works request.",
    progress: [
      {
        date: "2026-11-29T09:40:00",
        type: "inspection",
        note: "Outlet pipe is cracked 1 m from the chamber; blockage is plastic and sand.",
        photos: [photo(drainageImage, "inspection-1.jpg")],
      },
      {
        date: "2026-11-30T11:00:00",
        type: "progress",
        note: "Blockage cleared. Waiting for replacement pipe section from the ward store.",
        photos: [],
      },
    ],
    history: [
      ev("2026-11-28T18:00:00", OFFICER, "assigned", "Assignment created."),
      ev("2026-11-28T19:05:00", ME, "accepted", "Assignment accepted."),
      ev("2026-11-29T09:00:00", ME, "started", "Work started on site."),
      ev("2026-11-29T09:40:00", ME, "progress", "Inspection finding recorded."),
      ev("2026-11-30T11:00:00", ME, "progress", "Progress note added."),
    ],
  }),
  task({
    id: "FT-3101",
    grievanceId: "UA-2026-00042",
    title: "Overflowing community bin, Paud Phata",
    priority: "Medium",
    status: "Submitted for Verification",
    locality: "Kothrud",
    address: "Paud Phata chowk, near the petrol pump",
    coordinates: "18.5076° N, 73.8264° E",
    description:
      "The large community bin has not been emptied for three days and waste is spreading onto the footpath.",
    images: [photo(binImage, "citizen-photo-1.jpg")],
    assignedOn: "2026-11-28T09:00:00",
    deadline: "2026-11-30T09:00:00",
    slaHours: 48,
    startedOn: "2026-11-30T07:00:00",
    instructions: "Empty and clean the bin area. Move the bin back from the footpath if possible.",
    submissions: [
      {
        id: "S1",
        date: "2026-11-30T16:10:00",
        beforePhotos: [photo(binImage, "citizen-photo-1.jpg")],
        afterPhotos: [photo(sanitationImage, "after-1.jpg")],
        workPerformed: "Bin emptied into the compactor; surrounding area swept and disinfected.",
        resolution: "Bin moved 2 m back from the footpath edge so pedestrians can pass.",
        materials: "Bleaching powder, 2 brooms",
        completionDate: "2026-11-30",
        remarks: "",
        outcome: "pending",
      },
    ],
    history: [
      ev("2026-11-28T09:00:00", OFFICER, "assigned", "Assignment created."),
      ev("2026-11-28T10:00:00", ME, "accepted", "Assignment accepted."),
      ev("2026-11-30T07:00:00", ME, "started", "Work started on site."),
      ev(
        "2026-11-30T16:10:00",
        ME,
        "submitted",
        "Resolution submitted for officer verification (submission 1).",
      ),
    ],
  }),
  task({
    id: "FT-3098",
    grievanceId: "UA-2026-00040",
    title: "Debris left after drain cleaning, Erandwane",
    priority: "Medium",
    status: "Rework Required",
    locality: "Kothrud",
    address: "Prabhat Road, Lane 12, Erandwane",
    coordinates: "18.5146° N, 73.8370° E",
    description: "Silt removed from the drain has been left in heaps on the road edge for a week.",
    images: [photo(repairImage, "citizen-photo-1.jpg")],
    assignedOn: "2026-11-27T10:00:00",
    deadline: "2026-12-02T10:00:00",
    slaHours: 120,
    startedOn: "2026-11-28T08:00:00",
    instructions: "Remove all silt heaps along Lane 12 and sweep the road edge.",
    submissions: [
      {
        id: "S1",
        date: "2026-11-29T17:00:00",
        beforePhotos: [photo(repairImage, "citizen-photo-1.jpg")],
        afterPhotos: [photo(streetImage, "after-1.jpg")],
        workPerformed: "Silt heaps loaded and removed.",
        resolution: "Road edge cleared.",
        materials: "Tractor trolley",
        completionDate: "2026-11-29",
        remarks: "",
        outcome: "rework",
        reviewedOn: "2026-11-30T12:00:00",
        officerRemarks: "After photograph shows only the first half of the lane.",
        reason: "Evidence does not cover the full reported stretch.",
        correctiveAction:
          "Clear the remaining heaps near the Lane 12 / Lane 14 corner and photograph the whole lane from both ends.",
      },
    ],
    history: [
      ev("2026-11-27T10:00:00", OFFICER, "assigned", "Assignment created."),
      ev("2026-11-27T11:30:00", ME, "accepted", "Assignment accepted."),
      ev("2026-11-28T08:00:00", ME, "started", "Work started on site."),
      ev(
        "2026-11-29T17:00:00",
        ME,
        "submitted",
        "Resolution submitted for officer verification (submission 1).",
      ),
      ev(
        "2026-11-30T12:00:00",
        OFFICER,
        "rework",
        "Rework requested: evidence does not cover the full reported stretch.",
      ),
    ],
  }),
  task({
    id: "FT-3094",
    grievanceId: "UA-2026-00036",
    title: "Garbage not collected for four days",
    priority: "Medium",
    status: "Verified",
    locality: "Kothrud",
    address: "Corner of Lane 5, Karve Nagar, Kothrud",
    coordinates: "18.4952° N, 73.8180° E",
    description: "The community bin at the corner of Lane 5 has not been cleared since Thursday.",
    images: [photo(binImage, "citizen-photo-1.jpg")],
    assignedOn: "2026-11-22T07:00:00",
    deadline: "2026-11-24T07:00:00",
    slaHours: 48,
    startedOn: "2026-11-25T08:00:00",
    instructions: "Clear accumulated waste and wash the bin area.",
    citizenClosed: false,
    submissions: [
      {
        id: "S1",
        date: "2026-11-28T15:30:00",
        beforePhotos: [photo(binImage, "citizen-photo-1.jpg")],
        afterPhotos: [photo(sanitationImage, "after-1.jpg")],
        workPerformed: "Accumulated waste cleared.",
        resolution: "Bin area washed and disinfected.",
        materials: "Water tanker, phenyl",
        completionDate: "2026-11-28",
        remarks: "",
        outcome: "approved",
        reviewedOn: "2026-11-29T10:00:00",
        officerRemarks: "Evidence clear. Sent to citizen.",
      },
    ],
    history: [
      ev("2026-11-22T07:00:00", OFFICER, "assigned", "Assignment created."),
      ev("2026-11-22T09:00:00", ME, "accepted", "Assignment accepted."),
      ev("2026-11-25T08:00:00", ME, "started", "Work started on site."),
      ev("2026-11-28T15:30:00", ME, "submitted", "Resolution submitted (submission 1)."),
      ev(
        "2026-11-29T10:00:00",
        OFFICER,
        "approved",
        "Evidence approved. Resolution verification request sent to the citizen (simulated).",
      ),
    ],
  }),
  task({
    id: "FT-3092",
    grievanceId: "UA-2026-00034",
    title: "Overflowing drain chamber, Erandwane",
    priority: "High",
    status: "Verified",
    locality: "Kothrud",
    address: "Near Mhatre Bridge approach, Erandwane",
    coordinates: "18.5110° N, 73.8402° E",
    description: "The roadside chamber overflows with grey water and garbage every morning.",
    images: [photo(drainageImage, "citizen-photo-1.jpg")],
    assignedOn: "2026-11-18T09:00:00",
    deadline: "2026-11-20T09:00:00",
    slaHours: 48,
    startedOn: "2026-11-18T13:00:00",
    instructions: "Clear the chamber and remove the garbage pile next to it.",
    citizenClosed: true,
    submissions: [
      {
        id: "S1",
        date: "2026-11-19T12:00:00",
        beforePhotos: [photo(drainageImage, "citizen-photo-1.jpg")],
        afterPhotos: [photo(streetImage, "after-1.jpg")],
        workPerformed: "Chamber cleared.",
        resolution: "Garbage pile removed.",
        materials: "",
        completionDate: "2026-11-19",
        remarks: "",
        outcome: "rework",
        reviewedOn: "2026-11-19T16:00:00",
        officerRemarks: "Chamber cover not shown.",
        reason: "After photograph does not show the chamber.",
        correctiveAction: "Photograph the closed chamber cover and the cleared road edge.",
      },
      {
        id: "S2",
        date: "2026-11-20T08:00:00",
        beforePhotos: [photo(drainageImage, "citizen-photo-1.jpg")],
        afterPhotos: [photo(sanitationImage, "after-1.jpg"), photo(streetImage, "after-2.jpg")],
        workPerformed: "Chamber cleared and cover reseated.",
        resolution: "Garbage removed; chamber cover replaced and photographed.",
        materials: "New chamber cover",
        completionDate: "2026-11-20",
        remarks: "",
        outcome: "approved",
        reviewedOn: "2026-11-20T11:00:00",
        officerRemarks: "Approved.",
      },
    ],
    history: [
      ev("2026-11-18T09:00:00", OFFICER, "assigned", "Assignment created."),
      ev("2026-11-18T10:00:00", ME, "accepted", "Assignment accepted."),
      ev("2026-11-18T13:00:00", ME, "started", "Work started on site."),
      ev("2026-11-19T12:00:00", ME, "submitted", "Resolution submitted (submission 1)."),
      ev(
        "2026-11-19T16:00:00",
        OFFICER,
        "rework",
        "Rework requested: after photograph does not show the chamber.",
      ),
      ev("2026-11-19T17:00:00", ME, "resumed", "Work resumed."),
      ev("2026-11-20T08:00:00", ME, "submitted", "Revised resolution submitted (submission 2)."),
      ev(
        "2026-11-20T11:00:00",
        OFFICER,
        "approved",
        "Evidence approved; citizen verification requested (simulated).",
      ),
      ev(
        "2026-11-22T09:00:00",
        "Citizen",
        "closed",
        "Citizen confirmed the fix. Grievance closed.",
      ),
    ],
  }),
  task({
    id: "FT-3086",
    grievanceId: "UA-2026-00030",
    title: "Garbage pile near Kothrud bus depot",
    priority: "Low",
    status: "Reassigned",
    locality: "Kothrud",
    address: "Service road beside Kothrud PMPML depot",
    coordinates: "18.5021° N, 73.8059° E",
    description: "A small garbage pile has formed at the depot boundary wall.",
    images: [],
    assignedOn: "2026-11-24T09:00:00",
    deadline: "2026-11-26T09:00:00",
    slaHours: 48,
    instructions: "Clear the pile.",
    history: [
      ev("2026-11-24T09:00:00", OFFICER, "assigned", "Assignment created."),
      ev(
        "2026-11-24T11:00:00",
        OFFICER,
        "reassigned",
        "Reassigned to Rekha Pawar because of the depot's ward boundary change.",
      ),
    ],
  }),
];

export const WORKER_NOTIFICATION_LABELS = {
  assigned: "New assignment",
  deadline: "Assignment deadline",
  sla: "SLA warning",
  remarks: "Officer remarks",
  rework: "Rework request",
  approved: "Evidence approved",
  reassigned: "Assignment reassigned",
};

export const WORKER_NOTIFICATIONS = [
  {
    id: "n1",
    type: "assigned",
    date: "2026-12-01T10:30:00",
    read: false,
    taskId: "FT-3108",
    message: "New High-priority task: overflowing bins outside Kothrud vegetable market.",
  },
  {
    id: "n2",
    type: "sla",
    date: "2026-12-01T08:05:00",
    read: false,
    taskId: "FT-3107",
    message: "Critical task FT-3107 must be completed within 24 hours.",
  },
  {
    id: "n3",
    type: "deadline",
    date: "2026-11-30T18:00:00",
    read: false,
    taskId: "FT-3102",
    message: "Deadline passed for FT-3102 (Mayur Colony urinal). Update your progress.",
  },
  {
    id: "n4",
    type: "rework",
    date: "2026-11-30T12:00:00",
    read: false,
    taskId: "FT-3098",
    message:
      "Meera Kulkarni requested rework on FT-3098: evidence does not cover the full stretch.",
  },
  {
    id: "n5",
    type: "remarks",
    date: "2026-11-30T09:30:00",
    read: true,
    taskId: "FT-3102",
    message: "Officer remarks: raise the cracked pipe as an inspection finding with a photo.",
  },
  {
    id: "n6",
    type: "approved",
    date: "2026-11-29T10:00:00",
    read: true,
    taskId: "FT-3094",
    message: "Evidence for FT-3094 approved. The citizen has been asked to confirm the fix.",
  },
  {
    id: "n7",
    type: "reassigned",
    date: "2026-11-24T11:00:00",
    read: true,
    taskId: "FT-3086",
    message: "FT-3086 was reassigned to Rekha Pawar.",
  },
];

const PRIORITY_RANK = { Critical: 0, High: 1, Medium: 2, Low: 3 };
const text = (value, fallback) => (typeof value === "string" ? value : fallback);
// URL search params for the task and history lists (plain-JS validateSearch)
export const validateTaskSearch = (search) => ({
  tab: text(search["tab"], "All Tasks"),
  q: text(search["q"], ""),
  category: text(search["category"], "all"),
  priority: text(search["priority"], "all"),
  status: text(search["status"], "all"),
  sort: text(search["sort"], "deadline"),
  from: text(search["from"], ""),
  to: text(search["to"], ""),
});

// Filters and sorts tasks. `statuses` limits to a tab's statuses (null = all). Dates filter on the assignment date.
export function filterTasks(tasks, f, statuses = null) {
  const query = f.q.trim().toLowerCase();
  return tasks
    .filter((t) => !statuses || statuses.includes(t.status))
    .filter(
      (t) => !query || [t.id, t.grievanceId, t.title].some((v) => v.toLowerCase().includes(query)),
    )
    .filter((t) => f.category === "all" || t.category === f.category)
    .filter((t) => f.priority === "all" || t.priority === f.priority)
    .filter((t) => f.status === "all" || t.status === f.status)
    .filter(
      (t) =>
        (!f.from || t.assignedOn.slice(0, 10) >= f.from) &&
        (!f.to || t.assignedOn.slice(0, 10) <= f.to),
    )
    .sort((a, b) => {
      if (f.sort === "deadline_desc") return b.deadline.localeCompare(a.deadline);
      if (f.sort === "priority") return PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
      if (f.sort === "newest") return b.assignedOn.localeCompare(a.assignedOn);
      // Deadline sort: open work first, then by soonest deadline
      const open = (t) => (ACTIVE_STATUSES.includes(t.status) ? 0 : 1);
      return open(a) - open(b) || a.deadline.localeCompare(b.deadline);
    });
}
