import { STAFF_GRIEVANCES, slaState } from "@/data/staffPortal";

// DEMO data for the Super Admin portal (platform-wide: Pune Municipal Corporation pilot).
// Each export stands in for a Django REST endpoint, e.g. GET /api/admin/users/, /api/admin/departments/.
// Aggregate figures are illustrative; the grievance list reuses the staff sample records.

export const STAFF_ROLES = {
  department_admin: "Department Admin",
  officer: "Department Officer",
  field_worker: "Field Worker",
};
export const ALL_ROLES = { citizen: "Citizen", ...STAFF_ROLES, super_admin: "Super Admin" };

export const SA_DEPARTMENTS = [
  {
    id: "roads",
    name: "Roads and Infrastructure",
    code: "RDS",
    head: "Executive Engineer, Roads",
    adminId: "u2",
    active: true,
    slaHours: 120,
    createdOn: "2025-04-01",
  },
  {
    id: "water",
    name: "Water Supply",
    code: "WTR",
    head: "Executive Engineer, Water",
    adminId: "u12",
    active: true,
    slaHours: 72,
    createdOn: "2025-04-01",
  },
  {
    id: "sanitation",
    name: "Sanitation and Waste Management",
    code: "SAN",
    head: "Chief Sanitary Inspector",
    adminId: "u2",
    active: true,
    slaHours: 48,
    createdOn: "2025-04-01",
  },
  {
    id: "electricity",
    name: "Street Lighting",
    code: "STL",
    head: "Electrical Engineer",
    adminId: "u13",
    active: true,
    slaHours: 72,
    createdOn: "2025-04-01",
  },
  {
    id: "drainage",
    name: "Drainage and Storm Water",
    code: "DRN",
    head: "Executive Engineer, Drainage",
    adminId: null,
    active: true,
    slaHours: 72,
    createdOn: "2025-06-15",
  },
  {
    id: "parks",
    name: "Parks and Public Spaces",
    code: "PRK",
    head: "Superintendent, Gardens",
    adminId: "u14",
    active: true,
    slaHours: 168,
    createdOn: "2025-04-01",
  },
];

export const ZONES = ["Zone 1 · North", "Zone 2 · West", "Zone 3 · East", "Zone 4 · South"];

export const SERVICE_AREAS = [
  {
    id: "a1",
    name: "Kothrud",
    ward: "Ward 31",
    zone: "Zone 2 · West",
    departments: ["sanitation", "water", "parks"],
    team: "Kothrud Ward Office",
    active: true,
  },
  {
    id: "a2",
    name: "Baner",
    ward: "Ward 9",
    zone: "Zone 2 · West",
    departments: ["roads", "sanitation", "electricity"],
    team: "Aundh–Baner Ward Office",
    active: true,
  },
  {
    id: "a3",
    name: "Aundh",
    ward: "Ward 8",
    zone: "Zone 2 · West",
    departments: ["roads", "parks", "sanitation"],
    team: "Aundh–Baner Ward Office",
    active: true,
  },
  {
    id: "a4",
    name: "Shivajinagar",
    ward: "Ward 14",
    zone: "Zone 1 · North",
    departments: ["roads", "water"],
    team: "Shivajinagar–Ghole Road Ward Office",
    active: true,
  },
  {
    id: "a5",
    name: "Hadapsar",
    ward: "Ward 22",
    zone: "Zone 3 · East",
    departments: ["water", "drainage", "sanitation"],
    team: "Hadapsar Ward Office",
    active: true,
  },
  {
    id: "a6",
    name: "Viman Nagar",
    ward: "Ward 3",
    zone: "Zone 3 · East",
    departments: ["electricity", "sanitation"],
    team: "Nagar Road Ward Office",
    active: true,
  },
  {
    id: "a7",
    name: "Kondhwa",
    ward: "Ward 26",
    zone: "Zone 4 · South",
    departments: ["drainage", "roads"],
    team: "Kondhwa–Yewalewadi Ward Office",
    active: false,
  },
];

const u = (id, name, email, role, department, status, createdOn, lastActive, extra = {}) => ({
  id,
  name,
  email,
  role,
  department,
  status,
  createdOn,
  lastActive,
  phone: "",
  ...extra,
});
export const SA_USERS = [
  u(
    "u1",
    "Ananya Iyer",
    "citizen@urbanaffairs.demo",
    "citizen",
    null,
    "active",
    "2026-03-12",
    "2026-12-01T09:40:00",
  ),
  u(
    "u2",
    "Rohit Deshmukh",
    "deptadmin@urbanaffairs.demo",
    "department_admin",
    "sanitation",
    "active",
    "2025-04-02",
    "2026-12-01T11:05:00",
  ),
  u(
    "u3",
    "Meera Kulkarni",
    "officer@urbanaffairs.demo",
    "officer",
    "sanitation",
    "active",
    "2025-05-10",
    "2026-12-01T12:30:00",
  ),
  u(
    "u4",
    "Suresh Yadav",
    "fieldworker@urbanaffairs.demo",
    "field_worker",
    "sanitation",
    "active",
    "2025-06-01",
    "2026-12-01T10:45:00",
  ),
  u(
    "u5",
    "Kavita Menon",
    "superadmin@urbanaffairs.demo",
    "super_admin",
    null,
    "active",
    "2025-03-20",
    "2026-12-01T14:00:00",
  ),
  u(
    "u6",
    "Arjun Rao",
    "arjun.rao@pmc.demo",
    "officer",
    "roads",
    "active",
    "2025-05-12",
    "2026-11-30T17:20:00",
  ),
  u(
    "u7",
    "Fatima Shaikh",
    "fatima.shaikh@pmc.demo",
    "officer",
    "water",
    "active",
    "2025-05-14",
    "2026-12-01T08:10:00",
  ),
  u(
    "u8",
    "Rekha Pawar",
    "rekha.pawar@pmc.demo",
    "field_worker",
    "sanitation",
    "active",
    "2025-06-03",
    "2026-12-01T08:00:00",
  ),
  u(
    "u9",
    "Ganesh More",
    "ganesh.more@pmc.demo",
    "field_worker",
    "roads",
    "active",
    "2025-06-05",
    "2026-11-30T08:30:00",
  ),
  u(
    "u10",
    "Imran Khan",
    "imran.khan@pmc.demo",
    "field_worker",
    "roads",
    "inactive",
    "2025-07-01",
    "2026-10-14T16:00:00",
  ),
  u(
    "u11",
    "Prakash Jadhav",
    "prakash.jadhav@pmc.demo",
    "field_worker",
    "water",
    "active",
    "2025-06-10",
    "2026-11-29T15:10:00",
  ),
  u(
    "u12",
    "Neha Bhosale",
    "neha.bhosale@pmc.demo",
    "department_admin",
    "water",
    "active",
    "2025-04-03",
    "2026-11-30T19:00:00",
  ),
  u(
    "u13",
    "Vikram Singh",
    "vikram.singh@pmc.demo",
    "department_admin",
    "electricity",
    "active",
    "2025-04-03",
    "2026-11-28T12:00:00",
  ),
  u(
    "u14",
    "Lakshmi Nair",
    "lakshmi.nair@pmc.demo",
    "department_admin",
    "parks",
    "active",
    "2025-04-04",
    "2026-11-27T10:00:00",
  ),
  u(
    "u15",
    "Rahul Shinde",
    "rahul.shinde@pmc.demo",
    "field_worker",
    "electricity",
    "active",
    "2025-08-20",
    "2026-11-30T21:30:00",
  ),
  u(
    "u16",
    "Sunita Kale",
    "sunita.kale@pmc.demo",
    "field_worker",
    "parks",
    "active",
    "2025-08-22",
    "2026-11-26T09:00:00",
  ),
  u(
    "u17",
    "Sameer Joshi",
    "sameer.joshi@pmc.demo",
    "officer",
    "sanitation",
    "active",
    "2025-09-01",
    "2026-12-01T07:45:00",
  ),
  u(
    "u18",
    "Pooja Kamble",
    "pooja.kamble@pmc.demo",
    "officer",
    "drainage",
    "inactive",
    "2026-01-15",
    "2026-09-02T11:00:00",
  ),
  u(
    "u19",
    "Aditya Patil",
    "aditya.p@mail.demo",
    "citizen",
    null,
    "active",
    "2026-05-02",
    "2026-11-30T20:15:00",
  ),
  u(
    "u20",
    "Farhan Qureshi",
    "farhan.q@mail.demo",
    "citizen",
    null,
    "active",
    "2026-07-19",
    "2026-11-28T18:40:00",
  ),
  u(
    "u21",
    "Shalini Rao",
    "shalini.rao@mail.demo",
    "citizen",
    null,
    "inactive",
    "2026-02-08",
    "2026-06-11T09:00:00",
  ),
];

// Platform-wide illustrative totals (not derived from the sample list)
export const PLATFORM_TOTALS = { citizens: 18_642, departments: 6, staff: 214 };

// Monthly platform figures, Jan–Nov 2026 (illustrative)
export const MONTHLY = [
  { month: "Jan", received: 820, resolved: 702, avgDays: 5.8, sla: 78 },
  { month: "Feb", received: 865, resolved: 760, avgDays: 5.5, sla: 80 },
  { month: "Mar", received: 910, resolved: 818, avgDays: 5.1, sla: 82 },
  { month: "Apr", received: 980, resolved: 870, avgDays: 4.9, sla: 83 },
  { month: "May", received: 1040, resolved: 905, avgDays: 5.2, sla: 81 },
  { month: "Jun", received: 1320, resolved: 1080, avgDays: 6.4, sla: 72 },
  { month: "Jul", received: 1480, resolved: 1190, avgDays: 6.9, sla: 69 },
  { month: "Aug", received: 1260, resolved: 1150, avgDays: 5.7, sla: 76 },
  { month: "Sep", received: 1105, resolved: 1040, avgDays: 4.8, sla: 84 },
  { month: "Oct", received: 990, resolved: 945, avgDays: 4.3, sla: 87 },
  { month: "Nov", received: 1015, resolved: 962, avgDays: 4.1, sla: 88 },
];
export const YEARLY = [
  { year: "2025 (Apr–Dec)", received: 7_430, resolved: 6_280, avgDays: 6.2, sla: 74 },
  { year: "2026 (Jan–Nov)", received: 11_785, resolved: 10_422, avgDays: 5.3, sla: 81 },
];

export const DEPARTMENT_PERFORMANCE = [
  { id: "roads", received: 3_120, resolved: 2_640, avgDays: 6.8, sla: 74 },
  { id: "water", received: 2_210, resolved: 1_990, avgDays: 4.6, sla: 83 },
  { id: "sanitation", received: 3_480, resolved: 3_250, avgDays: 2.1, sla: 89 },
  { id: "electricity", received: 1_150, resolved: 1_060, avgDays: 3.4, sla: 86 },
  { id: "drainage", received: 1_045, resolved: 830, avgDays: 7.2, sla: 66 },
  { id: "parks", received: 780, resolved: 652, avgDays: 8.9, sla: 79 },
];
export const CATEGORY_DISTRIBUTION = [
  { label: "Roads and potholes", value: 2_840 },
  { label: "Sanitation and waste", value: 3_480 },
  { label: "Water supply", value: 2_210 },
  { label: "Drainage", value: 1_045 },
  { label: "Streetlights", value: 1_150 },
  { label: "Parks and public spaces", value: 780 },
  { label: "Other infrastructure", value: 280 },
];
export const ZONE_DISTRIBUTION = [
  { label: "Zone 1 · North", value: 2_610 },
  { label: "Zone 2 · West", value: 3_940 },
  { label: "Zone 3 · East", value: 3_380 },
  { label: "Zone 4 · South", value: 1_855 },
];

export const SYSTEM_ALERTS = [
  {
    id: "al1",
    level: "critical",
    message: "Drainage and Storm Water has no Department Admin assigned.",
    to: "/super-admin/departments/drainage",
  },
  {
    id: "al2",
    level: "warning",
    message: "Drainage SLA compliance fell to 66% — lowest of all departments.",
    to: "/super-admin/analytics",
  },
  {
    id: "al3",
    level: "warning",
    message: "Kondhwa service area is inactive; new reports there will not be routed.",
    to: "/super-admin/service-areas",
  },
  {
    id: "al4",
    level: "info",
    message: "2 staff accounts are deactivated and still listed against departments.",
    to: "/super-admin/users",
  },
];

const PRIORITIES = ["Critical", "High", "Medium", "Low"];
const CATEGORIES = [
  ["roads", "Roads"],
  ["sanitation", "Sanitation"],
  ["water", "Water"],
  ["streetlights", "Streetlights"],
  ["parks", "Parks"],
  ["infrastructure", "Infrastructure"],
  ["other", "Other"],
];
const BASE_HOURS = {
  roads: 120,
  sanitation: 48,
  water: 72,
  streetlights: 72,
  parks: 168,
  infrastructure: 120,
  other: 168,
};
const FACTOR = { Critical: 0.25, High: 0.5, Medium: 1, Low: 1.5 };
// Resolution target per category × priority; response time is a fixed fraction of the target.
export const SLA_RULES = CATEGORIES.flatMap(([category, label]) =>
  PRIORITIES.map((priority) => ({
    id: `${category}-${priority}`,
    category,
    label,
    priority,
    responseHours: Math.max(2, Math.round(BASE_HOURS[category] * FACTOR[priority] * 0.1)),
    resolutionHours: Math.round(BASE_HOURS[category] * FACTOR[priority]),
  })),
);
export const ESCALATION_SETTINGS = {
  warnAtPercent: 75,
  level1AtPercent: 100,
  level2AfterHours: 24,
  level1To: "Department Admin",
  level2To: "Deputy Municipal Commissioner",
};

export const PLATFORM_SETTINGS = {
  name: "Urban Affairs",
  city: "Pune",
  corporation: "Pune Municipal Corporation",
  supportEmail: "help@urbanaffairs.demo",
  helpline: "1800-103-0222",
  categories: [
    { slug: "roads", name: "Roads and Potholes", active: true },
    { slug: "sanitation", name: "Sanitation and Waste", active: true },
    { slug: "water", name: "Water and Drainage", active: true },
    { slug: "streetlights", name: "Streetlights", active: true },
    { slug: "parks", name: "Parks and Public Spaces", active: true },
    { slug: "infrastructure", name: "Public Infrastructure", active: true },
    { slug: "other", name: "Other", active: true },
  ],
  priorities: [
    { name: "Critical", description: "Immediate risk to life or public health" },
    { name: "High", description: "Major disruption or safety concern" },
    { name: "Medium", description: "Service problem affecting a street or block" },
    { name: "Low", description: "Minor or cosmetic issue" },
  ],
  notifications: {
    citizenSms: true,
    citizenEmail: true,
    staffDigest: true,
    slaWarnings: true,
    escalationAlerts: true,
  },
  general: {
    language: "English",
    timezone: "Asia/Kolkata (IST)",
    maxPhotos: 5,
    allowAnonymous: false,
    maintenance: false,
  },
};

const log = (id, date, actor, type, target, note) => ({ id, date, actor, type, target, note });
export const AUDIT_TYPES = {
  user_created: "User created",
  role_changed: "Role change",
  account_status: "Account activation",
  department: "Department update",
  grievance_status: "Grievance status",
  assignment: "Assignment",
  verification: "Officer verification",
  sla_config: "SLA configuration",
  service_area: "Service area",
  settings: "Platform settings",
};
export const AUDIT_LOGS = [
  log(
    "l1",
    "2026-12-01T12:30:00",
    "Meera Kulkarni",
    "verification",
    "UA-2026-00036",
    "Approved resolution evidence; citizen verification requested.",
  ),
  log(
    "l2",
    "2026-12-01T11:00:00",
    "Rohit Deshmukh",
    "grievance_status",
    "UA-2026-00049",
    "Status changed New → Awaiting Review.",
  ),
  log(
    "l3",
    "2026-12-01T10:30:00",
    "Meera Kulkarni",
    "assignment",
    "UA-2026-00053",
    "Assigned to field worker Suresh Yadav.",
  ),
  log(
    "l4",
    "2026-11-30T18:10:00",
    "Kavita Menon",
    "sla_config",
    "Sanitation · High",
    "Resolution target changed 36 h → 24 h.",
  ),
  log(
    "l5",
    "2026-11-30T12:00:00",
    "Meera Kulkarni",
    "verification",
    "UA-2026-00040",
    "Rework requested on field evidence.",
  ),
  log(
    "l6",
    "2026-11-29T16:20:00",
    "Kavita Menon",
    "user_created",
    "Sameer Joshi",
    "Staff account created as Department Officer, Sanitation.",
  ),
  log(
    "l7",
    "2026-11-28T10:00:00",
    "Rohit Deshmukh",
    "assignment",
    "UA-2026-00042",
    "Reassigned field worker Rekha Pawar → Suresh Yadav.",
  ),
  log(
    "l8",
    "2026-11-25T09:00:00",
    "Kavita Menon",
    "department",
    "Drainage and Storm Water",
    "Department Admin Pooja Kamble removed.",
  ),
  log(
    "l9",
    "2026-11-25T08:55:00",
    "Kavita Menon",
    "account_status",
    "Pooja Kamble",
    "Account deactivated.",
  ),
  log(
    "l10",
    "2026-11-20T15:00:00",
    "Kavita Menon",
    "role_changed",
    "Neha Bhosale",
    "Role changed Department Officer → Department Admin.",
  ),
  log(
    "l11",
    "2026-10-14T16:05:00",
    "Kavita Menon",
    "account_status",
    "Imran Khan",
    "Account deactivated (transferred out of the corporation).",
  ),
  log(
    "l12",
    "2026-10-02T11:00:00",
    "Kavita Menon",
    "service_area",
    "Kondhwa",
    "Service area deactivated pending ward boundary revision.",
  ),
];

// Grievances the Super Admin monitors (reuses the staff sample) with zone and a citizen reference ID.
// Only an anonymised citizen ID is shown — never a name or contact details.
const ZONE_OF = Object.fromEntries(SERVICE_AREAS.map((a) => [a.name, a.zone]));
export const MONITORED_GRIEVANCES = STAFF_GRIEVANCES.map((g, i) => ({
  ...g,
  zone: ZONE_OF[g.locality] ?? "Zone 2 · West",
  citizenRef: `CIT-${10_240 + i * 37}`,
}));

export const SLA_CONDITIONS = {
  within: "Within SLA",
  approaching: "Approaching deadline",
  breached: "SLA breached",
  escalated: "Escalated",
  completed: "Completed",
  none: "Not started",
};

// Filters the platform grievance list
export function filterMonitored(list, f) {
  const q = f.q.trim().toLowerCase();
  return list
    .filter((g) => !q || [g.id, g.title, g.citizenRef].some((v) => v.toLowerCase().includes(q)))
    .filter((g) => f.department === "all" || g.department === f.department)
    .filter((g) => f.category === "all" || g.category === f.category)
    .filter((g) => f.priority === "all" || g.systemPriority === f.priority)
    .filter((g) => f.status === "all" || g.status === f.status)
    .filter((g) => f.zone === "all" || g.zone === f.zone)
    .filter((g) => f.sla === "all" || slaState(g) === f.sla)
    .sort((a, b) => b.submittedOn.localeCompare(a.submittedOn));
}

// Filters users by search text, role, department and status
export function filterUsers(users, f) {
  const q = f.q.trim().toLowerCase();
  return users
    .filter((x) => !q || x.name.toLowerCase().includes(q) || x.email.toLowerCase().includes(q))
    .filter((x) => f.role === "all" || x.role === f.role)
    .filter((x) => f.department === "all" || x.department === f.department)
    .filter((x) => f.status === "all" || x.status === f.status);
}

// Staff may only hold staff roles; citizens and super admins aren't created here.
export function validateStaff(form, users, editingId = null) {
  const errors = {};
  if (form.name.trim().length < 2) errors.name = "Enter the full name.";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim()))
    errors.email = "Enter a valid email address.";
  else if (
    users.some(
      (x) => x.id !== editingId && x.email.toLowerCase() === form.email.trim().toLowerCase(),
    )
  )
    errors.email = "Another account already uses this email.";
  if (!STAFF_ROLES[form.role]) errors.role = "Choose a staff role.";
  if (!form.department) errors.department = "Choose a department.";
  return errors;
}
