import { QueryClient } from "@tanstack/react-query";
import { createMemoryHistory, createRouter, RouterProvider } from "@tanstack/react-router";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { resetApiSession } from "@/lib/api";
import { routeTree } from "@/routeTree.gen";

const base = "/api/v1/";
const date = "2026-12-09T02:00:00Z";
const reference = "27224191-e132-4fa5-aa05-b1cecbf08d38";
const resolution = "860a535b-ab46-48ad-963d-98c2a0a9718e";
const prior = "0cec3295-72bb-4c23-9d97-87ab95ddadb5";
const staff = {
  id: 17,
  role: "field_worker",
  first_name: "Test",
  last_name: "Worker",
  email: "worker@example.test",
  is_active: true,
  date_joined: date,
};
const administrator = { id: 2, role: "administrator", email: "admin@example.test" };
const example = {
  reference,
  title: "Damaged fixture",
  status: "routing_unresolved",
  category: 19,
  jurisdiction: 2,
  handling_jurisdiction: 2,
  department: null,
  location: { service_area: 3 },
  priority: "",
  sla: null,
};
const scope = "admin/grievance-config/";
const queuePath = "admin/grievances/unresolved-routing/";
const reopenedPath = "admin/grievances/reopened-scope-review/";
const detailPath = `grievances/${reference}/`;

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });
const page = (results = [], options = {}) =>
  json({ results, count: results.length, next: null, previous: null, ...options });
const elements = (path) => {
  switch (path) {
    case "departments/":
      return page([
        { id: 7, name: "Unit A", jurisdiction: 2, is_active: true },
        { id: 8, name: "Unit B", jurisdiction: 3, is_active: true },
        { id: 9, name: "Inactive unit", jurisdiction: 2, is_active: false },
      ]);
    case scope + "jurisdictions/":
      return page([
        {
          id: 2,
          region: 1,
          name: "Authority A",
          locality_code: "test",
          authority_code: "a",
          is_active: true,
        },
        {
          id: 3,
          region: 1,
          name: "Authority B",
          locality_code: "test",
          authority_code: "b",
          is_active: true,
        },
      ]);
    case scope + "regions/":
      return page([{ id: 1, name: "Test region", is_active: true }]);
  }
};

function open(path, respond, user = administrator) {
  resetApiSession();
  const writes = [];
  const request = vi.fn(async (url, options) => {
    const endpoint = url.slice(base.length);
    const body = options.method === "POST" ? JSON.parse(options.body) : undefined;
    if (body) writes.push({ endpoint, body, options });
    if (endpoint === "auth/me/")
      return user
        ? json(user)
        : json({ detail: "Authentication credentials were not provided." }, 403);
    if (endpoint === "auth/csrf/") return json({ csrf_token: "admin-test-token" });
    const response = respond?.(endpoint, body);
    if (response) return response;
    return elements(endpoint) ?? page();
  });
  vi.stubGlobal("fetch", request);
  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: [path] }),
    context: { queryClient: new QueryClient() },
  });
  render(<RouterProvider router={router} />);
  return { request, writes, router };
}

const click = (name) => fireEvent.click(screen.getByRole("button", { name }));
const set = (label, value) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const selectCase = async () =>
  fireEvent.click(await screen.findByRole("button", { name: /View details for Damaged fixture/ }));
const selectScope = async () => {
  await screen.findByRole("option", { name: "Test region · Authority B (test / b)" });
  set("Operating jurisdiction", "3");
  set("Department", "8");
};
afterEach(() => vi.unstubAllGlobals());

it("loads paginated staff, requests invitations and preserves validation errors", async () => {
  let attempts = 0;
  const { writes } = open("/super-admin/users", (path) => {
    if (path === "staff/") return page([], { next: "/api/v1/staff/?page=2", count: 1 });
    if (path === "staff/?page=2") return page([staff]);
    if (path === "staff/invitations/") {
      attempts += 1;
      return attempts === 1
        ? json({ email: ["An account already uses this email address."] }, 400)
        : new Response(null, { status: 202 });
    }
  });
  expect(await screen.findByRole("link", { name: "Test Worker" })).toHaveAttribute(
    "href",
    "/super-admin/users/17",
  );
  click("Invite staff");
  set("Staff email", "worker@example.test");
  set("Staff role", "field_worker");
  click("Send invitation");
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "An account already uses this email address.",
  );
  set("Staff email", "invite@example.test");
  click("Send invitation");
  expect(await screen.findByText(/Invitation requested/)).toBeVisible();
  expect(writes.at(-1)).toMatchObject({
    endpoint: "staff/invitations/",
    body: { email: "invite@example.test", role: "field_worker" },
    options: { credentials: "include", headers: { "X-CSRFToken": "admin-test-token" } },
  });
  expect(screen.queryByText("Department Admin")).not.toBeInTheDocument();
});

it("accepts a staff invitation without calling citizen verification or login", async () => {
  const { writes } = open(
    "/register?step=staff-invite",
    (path) =>
      path === "auth/invitations/accept/" ? new Response(null, { status: 204 }) : undefined,
    null,
  );
  await screen.findByRole("heading", { name: "Accept staff invitation." });
  set("Account ID", "MTc");
  set("One-time token", "sample-token");
  set("Password", "Sample-password81");
  set("Confirm password", "Sample-password81");
  click("Accept invitation");
  expect(await screen.findByRole("link", { name: "Go to login" })).toBeVisible();
  expect(writes.map(({ endpoint, body }) => [endpoint, body])).toEqual([
    [
      "auth/invitations/accept/",
      { uid: "MTc", token: "sample-token", password: "Sample-password81" },
    ],
  ]);
});

it("assigns an active worker within a selected jurisdiction, displays the membership, and can end it", async () => {
  let record;
  const { writes } = open("/super-admin/users/17", (path) => {
    if (path === "staff/") return page([staff]);
    if (path === "memberships/") return page(record ? [record] : []);
    if (path === "memberships/activate/") {
      record = {
        id: 40,
        user: 17,
        department: 8,
        is_active: true,
        periods: [{ id: 1, started_at: date, ended_at: null }],
      };
      return json(record);
    }
    if (path === "memberships/40/deactivate/") {
      record = { ...record, is_active: false, periods: [{ ...record.periods[0], ended_at: date }] };
      return json(record);
    }
  });
  await selectScope();
  expect(
    within(screen.getByLabelText("Department")).queryByRole("option", { name: "Unit A" }),
  ).not.toBeInTheDocument();
  click("Assign department");
  expect(await screen.findByText("Department membership activated.")).toBeVisible();
  expect(screen.getByText(/Active membership:/)).toHaveTextContent("Unit B");
  expect(screen.queryByRole("button", { name: "Assign department" })).not.toBeInTheDocument();
  expect(writes[0]).toMatchObject({
    endpoint: "memberships/activate/",
    body: { user: 17, department: 8 },
  });
  click("End membership");
  click("Confirm");
  expect(await screen.findByText("Department membership ended.")).toBeVisible();
  expect(screen.getByRole("heading", { name: "Membership history" })).toBeVisible();
  expect(writes[1]).toMatchObject({ endpoint: "memberships/40/deactivate/", body: {} });
});

it("shows backend membership validation without displaying a successful assignment", async () => {
  const { writes } = open("/super-admin/users/17", (path) => {
    if (path === "staff/") return page([staff]);
    if (path === "memberships/activate/")
      return json({ department: ["Department is no longer available."] }, 400);
  });
  await selectScope();
  click("Assign department");
  expect(await screen.findByRole("alert")).toHaveTextContent("Department is no longer available.");
  expect(screen.getByText("No active department membership.")).toBeVisible();
  expect(writes).toHaveLength(1);
});

it("removes Administrator controls immediately after a successful self-demotion", async () => {
  const account = { ...administrator, is_active: true, date_joined: date };
  const { request } = open(
    "/super-admin/users/2",
    (path) => {
      if (path === "staff/") return page([account]);
      if (path === "staff/2/role/") {
        account.role = "officer";
        return json(account);
      }
    },
    account,
  );
  await screen.findByLabelText("Change staff role");
  set("Change staff role", "officer");
  click("Change role");
  click("Confirm");
  expect(await screen.findByRole("link", { name: "Go to my portal" })).toHaveAttribute(
    "href",
    "/officer/dashboard",
  );
  expect(screen.queryByLabelText("Change staff role")).toBeNull();
  expect(request.mock.calls.filter(([url]) => url === base + "auth/me/")).toHaveLength(2);
});

it("shows inactive staff without offering department assignment or direct activation", async () => {
  const { writes } = open("/super-admin/users/17", (path) =>
    path === "staff/" ? page([{ ...staff, is_active: false }]) : undefined,
  );
  expect(await screen.findByText(/Invited staff activate their accounts/)).toBeVisible();
  expect(screen.queryByRole("button", { name: "Assign department" })).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Activate account" })).not.toBeInTheDocument();
  expect(writes).toHaveLength(0);
});

it("shows unresolved routing history and reports the actual outcome of routing retry", async () => {
  let retries = 0;
  const { writes, request } = open("/super-admin/grievances?queue=routing", (path) => {
    const grievance = retries < 2 ? example : { ...example, status: "intake_queued" };
    if (path === queuePath + "?page=1") return page(retries < 2 ? [grievance] : []);
    if (path === detailPath) return json(grievance);
    if (path === detailPath + "history/")
      return page([
        { kind: "routing_unresolved", details: { reason: "ambiguous_mapping" }, created_at: date },
      ]);
    if (path === `admin/${detailPath}retry-routing/`) {
      retries += 1;
      return json(retries === 1 ? example : { ...example, status: "intake_queued" });
    }
  });
  await selectCase();
  expect(await screen.findByText("More than one eligible routing rule matched.")).toBeVisible();
  click("Retry routing");
  expect(await screen.findByText(/still needs routing review/)).toBeVisible();
  click("Retry routing");
  expect(await screen.findByText(/The case has moved to Officer intake/)).toBeVisible();
  expect(await screen.findByText("No grievances in this queue.")).toBeVisible();
  expect(writes).toHaveLength(2);
  expect(writes[0]).toMatchObject({ endpoint: `admin/${detailPath}retry-routing/`, body: {} });
  expect(request.mock.calls.some(([url]) => url.includes("evidence"))).toBe(false);
});

it("submits authorized transfer with a reason and exact reopening and transfer references", async () => {
  let transferred = false;
  const reopened = {
    ...example,
    status: "reopened",
    department: 7,
    handling_department: 7,
    expected_resolution: resolution,
    expected_transfer: prior,
    sla: { response_due_at: date, resolution_due_at: date },
  };
  const { writes } = open("/super-admin/grievances?queue=reopened", (path) => {
    if (path === reopenedPath + "?page=1") return page(transferred ? [] : [reopened]);
    if (path === detailPath)
      return json(
        transferred ? { ...reopened, handling_department: 8, handling_jurisdiction: 3 } : reopened,
      );
    if (path === `admin/${detailPath}routing-transfers/`) {
      transferred = true;
      return json({ reference: prior });
    }
  });
  await selectCase();
  await selectScope();
  expect(screen.getByRole("button", { name: "Authorize transfer" })).toBeDisabled();
  set("Transfer reason", "  Prior operating scope is inactive.  ");
  click("Authorize transfer");
  expect(await screen.findByText(/Transfer authorized/)).toBeVisible();
  expect(writes[0]).toMatchObject({
    endpoint: `admin/${detailPath}routing-transfers/`,
    body: {
      expected_resolution: resolution,
      expected_transfer: prior,
      target_jurisdiction: 3,
      target_department: 8,
      reason: "Prior operating scope is inactive.",
    },
  });
  expect(screen.getByText("Recorded response deadline")).toBeVisible();
  expect(screen.getByText("Original jurisdiction and department")).toBeVisible();
});

it("requires a refresh after a transfer conflict and removes stale actions when the case leaves the queue", async () => {
  let conflict = false;
  const reopened = {
    ...example,
    status: "reopened",
    expected_resolution: resolution,
    expected_transfer: null,
  };
  const { writes } = open("/super-admin/grievances?queue=reopened", (path) => {
    if (path === reopenedPath + "?page=1") return page(conflict ? [] : [reopened]);
    if (path === detailPath) return json(reopened);
    if (path === `admin/${detailPath}routing-transfers/`) {
      conflict = true;
      return json({ detail: "The referenced reopening is no longer current." }, 409);
    }
  });
  await selectCase();
  await selectScope();
  set("Transfer reason", "Inactive scope");
  click("Authorize transfer");
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "The referenced reopening is no longer current.",
  );
  expect(screen.getByRole("button", { name: "Authorize transfer" })).toBeDisabled();
  click("Refresh case");
  await waitFor(() =>
    expect(screen.queryByRole("button", { name: "Authorize transfer" })).not.toBeInTheDocument(),
  );
  expect(writes).toHaveLength(1);
});

it("shows an API error with retry and a genuine empty grievances page", async () => {
  let calls = 0;
  open("/super-admin/grievances", (path) =>
    path === "grievances/?page=1" && ++calls === 1
      ? json({ detail: "Unavailable." }, 503)
      : undefined,
  );
  expect(await screen.findByText("Could not load grievances.")).toBeVisible();
  click("Try again");
  expect(await screen.findByText("No grievances in this queue.")).toBeVisible();
});

it("does not request restricted data as a non-administrator", async () => {
  const { request } = open("/super-admin/users", undefined, { ...staff, role: "officer" });
  expect(await screen.findByRole("link", { name: "Go to my portal" })).toHaveAttribute(
    "href",
    "/officer/dashboard",
  );
  expect(request.mock.calls.filter(([url]) => url !== "/api/v1/auth/me/")).toHaveLength(0);
});

it("returns an expired Administrator session to login", async () => {
  const { router } = open("/super-admin/grievances?queue=reopened", (path) =>
    path === reopenedPath + "?page=1"
      ? json({ detail: "Authentication credentials were not provided." }, 403)
      : undefined,
  );
  await waitFor(() => expect(router.state.location.pathname).toBe("/login"));
  expect(router.state.location.search.redirect).toContain("/super-admin/grievances?queue=reopened");
});
