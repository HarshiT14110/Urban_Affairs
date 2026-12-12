import { QueryClient } from "@tanstack/react-query";
import { createMemoryHistory, createRouter, RouterProvider } from "@tanstack/react-router";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { routeTree } from "@/routeTree.gen";

const prefix = "/api/v1/";
const queues = {
  routing: "admin/grievances/unresolved-routing/",
  sla: "admin/grievances/sla-review/",
  reopened: "admin/grievances/reopened-scope-review/",
};
const sources = new Set(["departments/", "staff/", "grievances/", ...Object.values(queues)]);

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function page(results = [], count = results.length, next = null) {
  return json({ results, count, next, previous: null });
}

function openDashboard(respond) {
  const fetch = vi.fn(async (url) => {
    const path = url.slice(prefix.length);
    if (path === "auth/me/") {
      return json({
        id: 7,
        email: "admin@example.test",
        first_name: "Platform",
        last_name: "Admin",
        role: "administrator",
      });
    }
    const response = respond(path);
    if (response) return response;
    if (sources.has(path)) return page();
    throw new Error(`Unexpected request: ${url}`);
  });
  vi.stubGlobal("fetch", fetch);
  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: ["/super-admin/dashboard"] }),
    context: { queryClient: new QueryClient() },
  });
  render(<RouterProvider router={router} />);
  return fetch;
}

function card(label) {
  const statistics = within(screen.getByRole("region", { name: "Statistics" }));
  return within(statistics.getByText(label).parentElement);
}

describe("Administrator dashboard API integration", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("counts active departments across pages and uses server totals for staff, grievances and queues", async () => {
    const fetch = openDashboard((path) => {
      switch (path) {
        case "departments/":
          return page([{ id: 1, is_active: true }], 3, `${prefix}departments/?page=2`);
        case "departments/?page=2":
          return page(
            [
              { id: 2, is_active: false },
              { id: 3, is_active: true },
            ],
            3,
          );
        case "staff/":
          return page(
            [{ id: 7, role: "administrator", is_active: true }],
            71,
            `${prefix}staff/?page=2`,
          );
        case "grievances/":
          return page([{ status: "closed" }], 182, `${prefix}grievances/?page=2`);
        case queues.routing:
          return page([{}], 62, `${prefix}${queues.routing}?page=2`);
        case queues.sla:
          return page([{}]);
        case queues.reopened:
          return page([{}, {}, {}]);
      }
    });

    expect(
      await screen.findByRole("heading", { name: "Platform overview, Platform." }),
    ).toBeVisible();
    expect(screen.getByText("Administrator · Platform-wide")).toBeVisible();
    expect(await card("Departments").findByText("2")).toBeVisible();
    expect(await card("Administrative staff").findByText("71")).toBeVisible();
    expect(await card("Total grievances").findByText("182")).toBeVisible();
    expect((await screen.findByText("62 cases")).closest("li")).toHaveTextContent(
      "Unresolved routing",
    );
    expect((await screen.findByText("1 case")).closest("li")).toHaveTextContent("SLA review");
    expect((await screen.findByText("3 cases")).closest("li")).toHaveTextContent(
      "Reopened scope review",
    );

    const calls = fetch.mock.calls.map(([url]) => url);
    expect(new Set(calls)).toEqual(
      new Set([...sources, "auth/me/", "departments/?page=2"].map((path) => prefix + path)),
    );
    expect(fetch.mock.calls.every(([, options]) => options.credentials === "include")).toBe(true);
  });

  it("shows genuine zero totals and distinguishes unavailable analytics from an empty response", async () => {
    openDashboard(() => undefined);

    expect(await screen.findByText("No grievances need Administrator review.")).toBeVisible();
    for (const [label, message] of [
      ["Departments", "No active departments."],
      ["Administrative staff", "No staff accounts."],
      ["Total grievances", "No grievances filed."],
    ]) {
      expect(await card(label).findByText(message)).toBeVisible();
      expect(card(label).getByText("0")).toBeVisible();
    }
    for (const label of [
      "Registered citizens",
      "Resolved",
      "Pending",
      "Overdue",
      "Resolution rate",
    ]) {
      expect(card(label).getByText("Unavailable")).toBeVisible();
    }
    expect(screen.getByText(/Grievance trend data is not available/)).toBeVisible();
    expect(screen.getByText(/Platform-wide category totals are not available/)).toBeVisible();
    expect(screen.getByText(/Department SLA compliance data is not available/)).toBeVisible();
    expect(screen.getByText(/SLA compliance metrics and trends are not available/)).toBeVisible();
    expect(screen.getByText(/A live platform activity feed is not available/)).toBeVisible();
    expect(screen.getByRole("link", { name: "Audit logs", exact: true })).toHaveAttribute(
      "href",
      "/super-admin/audit-logs",
    );
    expect(screen.queryByText(/Pune|Kondhwa|Department Admin|18,642|81%/)).not.toBeInTheDocument();
  });

  it("shows loading and retries failed pages and review queues without displaying partial totals", async () => {
    let finishDepartmentPage;
    let departmentPageAttempts = 0;
    let slaAttempts = 0;
    openDashboard((path) => {
      if (path === "departments/") {
        return page([{ id: 1, is_active: true }], 2, `${prefix}departments/?page=2`);
      }
      if (path === "departments/?page=2") {
        departmentPageAttempts += 1;
        if (departmentPageAttempts === 1) {
          return new Promise((resolve) => {
            finishDepartmentPage = resolve;
          });
        }
        return page([{ id: 2, is_active: true }], 2);
      }
      if (path === queues.sla && ++slaAttempts === 1) {
        return json({ detail: "Temporarily unavailable" }, 503);
      }
    });

    expect(await screen.findByText("Loading departments…")).toBeVisible();
    expect(await screen.findByText("Could not load SLA review.")).toBeVisible();
    expect(screen.queryByText("No grievances need Administrator review.")).not.toBeInTheDocument();
    await act(async () => finishDepartmentPage(json({ detail: "Temporarily unavailable" }, 503)));
    expect(await screen.findByText("Could not load departments.")).toBeVisible();
    expect(card("Departments").queryByText("1")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Retry departments" }));
    fireEvent.click(screen.getByRole("button", { name: "Retry SLA review" }));
    expect(await card("Departments").findByText("2")).toBeVisible();
    expect(await screen.findByText("No grievances need Administrator review.")).toBeVisible();
    expect(departmentPageAttempts).toBe(2);
    expect(slaAttempts).toBe(2);
  });
});
