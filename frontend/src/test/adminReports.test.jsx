import { QueryClient } from "@tanstack/react-query";
import { createMemoryHistory, createRouter, RouterProvider } from "@tanstack/react-router";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { routeTree } from "@/routeTree.gen";

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });
const page = (results, count = results.length) =>
  json({ results, count, next: null, previous: null });
const timestamp = "2026-11-18T04:05:06.123456Z";
function openReport(route, respond) {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
      unobserve() {}
    },
  );
  const fetch = vi.fn(async (url) => {
    const path = url.slice("/api/v1/".length);
    if (path === "auth/me/")
      return json({ id: 7, role: "administrator", email: "admin@example.test" });
    if (path === "admin/grievance-config/regions/") return page([{ id: 1, name: "Test region" }]);
    if (path === "admin/grievance-config/jurisdictions/")
      return page([
        {
          id: 3,
          region: 1,
          name: "Test authority",
          locality_code: "local",
          authority_code: "unit",
        },
      ]);
    return respond(path);
  });
  vi.stubGlobal("fetch", fetch);
  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: ["/super-admin/" + route] }),
    context: { queryClient: new QueryClient() },
  });
  render(<RouterProvider router={router} />);
  return fetch;
}
afterEach(() => vi.unstubAllGlobals());

it("shows server analytics and filters the submission cohort by date and handling authority", async () => {
  const fetch = openReport("analytics", (path) =>
    path === "admin/analytics/"
      ? json({
          total: 12,
          closed: 2,
          rejected: 1,
          active: 9,
          ever_reopened: 3,
          with_deadlines: 6,
          past_resolution_deadline: 4,
          as_of: timestamp,
          statuses: [
            { label: "Closed", value: 2 },
            { label: "Intake rejected", value: 1 },
            { label: "Queued for intake", value: 9 },
          ],
          monthly: [{ month: "2026-11", received: 12, closed: 2 }],
          departments: [
            { name: null, code: null, authority: "test", total: 12, closed: 2, past_due: 4 },
          ],
          jurisdictions: [{ code: "test", name: "Test authority", value: 12 }],
          workflow: {
            attempts: 15,
            open_attempts: 2,
            submissions: 10,
            corrections: 1,
            approvals: 5,
          },
        })
      : json({ total: 0 }),
  );
  const stats = within(await screen.findByRole("region", { name: "Statistics" }));
  expect(stats.getByText("Received").parentElement).toHaveTextContent("12");
  expect(stats.getByText("Ever reopened").parentElement).toHaveTextContent("3");
  expect(screen.getByText("Attempts").parentElement).toHaveTextContent("15");
  expect(screen.getByText("Unassigned")).toBeVisible();
  await screen.findByRole("option", { name: /Test region · Test authority/ });
  fireEvent.change(screen.getByLabelText("Current jurisdiction"), { target: { value: "3" } });
  expect(await screen.findByText("No grievances match these filters.")).toBeVisible();
  fireEvent.change(screen.getByLabelText("From (UTC)"), { target: { value: "2026-12-01" } });
  await screen.findByText("No grievances match these filters.");
  expect(fetch).toHaveBeenCalledWith(
    "/api/v1/admin/analytics/?start=2026-12-01&jurisdiction=3",
    expect.objectContaining({ credentials: "include", cache: "no-store" }),
  );
});

it("paginates original audit events and resets the page when filters change", async () => {
  const fetch = openReport("audit-logs", (path) => {
    if (path.includes("actor_role=officer")) return page([]);
    if (path.includes("source=membership_end"))
      return page([{ id: 4, membership_id: 3, user_id: 5, department_id: 9, ended_at: timestamp }]);
    const second = path.includes("page=2");
    return page(
      [
        {
          id: second ? 1 : 9,
          actor_id: 6,
          actor_role: "officer",
          kind: "intake_rejected",
          grievance: "test-reference",
          to_status: "intake_rejected",
          created_at: timestamp,
          rejection_reason: "Internal explanation",
        },
      ],
      9,
    );
  });
  expect(await screen.findByText("Event #9")).toBeVisible();
  expect(screen.getByText("Officer #6")).toBeVisible();
  expect(screen.getByText("2026-11-18 04:05:06.123456")).toBeVisible();
  expect(screen.getByText("Restricted intake explanation")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Next" }));
  await screen.findByText("Event #1");
  fireEvent.change(screen.getByLabelText("Role at event"), { target: { value: "officer" } });
  await screen.findByText("No activity matches these filters.");
  expect(fetch).toHaveBeenCalledWith(
    "/api/v1/admin/audit-logs/?source=workflow&actor_role=officer&page=1",
    expect.anything(),
  );
  fireEvent.change(screen.getByLabelText("Activity type"), { target: { value: "membership_end" } });
  expect(await screen.findByText("Member #5 · Department #9")).toBeVisible();
  expect(screen.getByText("Not recorded")).toBeVisible();
  expect(screen.queryByText("Internal explanation")).toBeNull();
});

it("uses the recorded actor name in the restricted audit feed", async () => {
  openReport("audit-logs", () =>
    page([
      {
        id: 11,
        actor_id: 6,
        actor_role: "officer",
        actor_name: "Named Officer",
        kind: "intake_reviewed",
        grievance: "test-reference",
        to_status: "intake_reviewed",
        created_at: timestamp,
      },
    ]),
  );
  expect(await screen.findByText("Named Officer")).toBeVisible();
  expect(screen.queryByText("Officer #6")).not.toBeInTheDocument();
});

it.each([
  ["analytics", "analytics"],
  ["audit-logs", "audit records"],
])("handles loading, forbidden responses and retry for %s", async (route, label) => {
  let finish;
  const pending = new Promise((resolve) => {
    finish = resolve;
  });
  let first = true;
  openReport(route, () => {
    if (first) {
      first = false;
      return pending;
    }
    return route === "analytics" ? json({ total: 0 }) : page([]);
  });
  await screen.findByText("Loading " + label + "…");
  finish(json({ detail: "Administrator access required." }, 403));
  expect(await screen.findByRole("alert")).toHaveTextContent("Administrator access required.");
  fireEvent.click(screen.getByRole("button", { name: "Retry " + label }));
  await screen.findByText(/No (grievances match|activity matches)/);
});
