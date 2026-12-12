import { QueryClient } from "@tanstack/react-query";
import { createMemoryHistory, createRouter, RouterProvider } from "@tanstack/react-router";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetApiSession } from "@/lib/api";
import { routeTree } from "@/routeTree.gen";

const reference = "4da068d8-857f-4566-9732-df102c3391e3";
const match = "6d7dab21-5c77-4cf9-aa1f-0e3248625c91";
const photo = "2a30ba8e-0c13-4e29-a785-23fd846f2dd3";
const verification = "9ab22ea6-8ccb-408f-b45b-45f90cdf2411";
const date = "2026-12-09T08:30:00Z";
const grievance = {
  reference,
  jurisdiction: 4,
  category: 9,
  department: null,
  title: "Standing water",
  description: "Water is collecting near the entrance.",
  status: "routing_unresolved",
  created_at: date,
  location: { service_area: 12, address: "", latitude: null, longitude: null },
};

const response = (value, status = 200) =>
  new Response(JSON.stringify(value), {
    status,
    headers: { "Content-Type": "application/json" },
  });
const page = (results, options = {}) =>
  response({ count: results.length, previous: null, next: null, results, ...options });

function start(path, override) {
  const fetch = vi.fn(async (url, options) => {
    const endpoint = url.replace("/api/v1/", "");
    const custom = override?.(endpoint, options);
    if (custom) return custom;
    switch (endpoint) {
      case "auth/me/":
        return response({
          id: 3,
          email: "resident@example.test",
          role: "citizen",
          first_name: "Resident",
          last_name: "",
        });
      case "auth/csrf/":
        return response({ csrf_token: "mock-token" });
      case "notifications/":
        return page([]);
      case "geography/jurisdictions/":
        return page([{ id: 4, name: "Test jurisdiction" }]);
      case "jurisdictions/4/grievance-categories/":
        return page([
          {
            category: 9,
            name: "Test category",
            location_requirement: "area",
            requires_evidence: true,
          },
        ]);
      case "service-areas/?jurisdiction=4":
        return page([{ id: 12, name: "Test service area" }]);
      default:
        throw new Error(`Unexpected request: ${options.method} ${endpoint}`);
    }
  });
  vi.stubGlobal("fetch", fetch);
  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: [path] }),
    context: { queryClient: new QueryClient() },
  });
  render(<RouterProvider router={router} />);
  return { fetch, router };
}

const writesTo = (fetch, suffix) =>
  fetch.mock.calls.filter(([url, options]) => url.endsWith(suffix) && options.method === "POST");

it("distinguishes configured authorities in the same locality without fixed city options", async () => {
  start("/citizen/report", (endpoint) =>
    endpoint === "geography/jurisdictions/"
      ? page([
          {
            id: 4,
            name: "Shared locality",
            locality_code: "shared",
            authority_code: "council",
            code: "council-a",
          },
          {
            id: 5,
            name: "Shared locality",
            locality_code: "shared",
            authority_code: "board",
            code: "board-b",
          },
        ])
      : undefined,
  );
  expect(
    await screen.findByRole("option", { name: "Shared locality (shared / council · council-a)" }),
  ).toBeVisible();
  expect(
    screen.getByRole("option", { name: "Shared locality (shared / board · board-b)" }),
  ).toBeVisible();
  expect(screen.queryByRole("option", { name: "Pune" })).toBeNull();
});

async function reportForm() {
  await screen.findByRole("option", { name: "Test jurisdiction" });
  fireEvent.change(screen.getByLabelText("Operating jurisdiction"), { target: { value: "4" } });
  await screen.findByRole("option", { name: "Test category" });
  fireEvent.change(screen.getByLabelText("Category"), { target: { value: "9" } });
  fireEvent.change(screen.getByLabelText("Grievance title"), {
    target: { value: grievance.title },
  });
  fireEvent.change(screen.getByLabelText("Detailed description"), {
    target: { value: grievance.description },
  });
  fireEvent.click(screen.getByRole("button", { name: "Continue" }));
  fireEvent.click(screen.getByRole("button", { name: "Continue" }));
  expect(screen.getByRole("alert")).toHaveTextContent("Evidence is required for this category.");
  fireEvent.change(screen.getByLabelText(/Add evidence/), {
    target: { files: [new File(["%PDF-test"], "evidence.pdf", { type: "application/pdf" })] },
  });
  fireEvent.click(screen.getByRole("button", { name: "Continue" }));
  await screen.findByRole("option", { name: "Test service area" });
  fireEvent.change(screen.getByLabelText("Service area"), { target: { value: "12" } });
  fireEvent.click(screen.getByRole("button", { name: "Continue" }));
}

describe("Citizen portal integration", () => {
  beforeEach(() => resetApiSession());
  afterEach(() => vi.unstubAllGlobals());

  it("opens a live resolution notification and persists its read status with CSRF", async () => {
    const update = {
      id: 51,
      kind: "resolution_verified",
      grievance: reference,
      message: "Your grievance resolution was verified and is ready for review.",
      created_at: date,
      read_at: null,
    };
    let readAt = null;
    const { fetch } = start("/citizen/notifications", (endpoint, options) => {
      if (endpoint === "notifications/")
        return page([{ ...update, read_at: readAt }], { next: "/api/v1/notifications/?page=2" });
      if (endpoint === "notifications/51/read/" && options.method === "POST") {
        readAt = date;
        return response({ ...update, read_at: readAt });
      }
      if (endpoint === "notifications/?page=2") return page([]);
    });
    expect(await screen.findByRole("link", { name: "Review resolution" })).toHaveAttribute(
      "href",
      `/citizen/grievances/${reference}`,
    );
    fireEvent.click(screen.getByRole("button", { name: "Mark as read" }));
    await waitFor(() =>
      expect(screen.queryByRole("button", { name: "Mark as read" })).not.toBeInTheDocument(),
    );
    expect(writesTo(fetch, "notifications/51/read/")).toEqual([
      [
        "/api/v1/notifications/51/read/",
        expect.objectContaining({
          method: "POST",
          credentials: "include",
          body: "{}",
          headers: expect.objectContaining({ "X-CSRFToken": "mock-token" }),
        }),
      ],
    ]);
    fireEvent.click(screen.getByRole("button", { name: "Unread" }));
    expect(screen.getByText("No unread notifications on this page.")).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(await screen.findByText("Page 2")).toBeVisible();
    await waitFor(() =>
      expect(fetch.mock.calls.some(([url]) => url.endsWith("notifications/?page=2"))).toBe(true),
    );
  });

  it("keeps a notification unread if the backend rejects its read receipt", async () => {
    start("/citizen/notifications", (endpoint) => {
      if (endpoint === "notifications/")
        return page([
          {
            id: 51,
            kind: "field_work_started",
            grievance: reference,
            message: "Field work started.",
            created_at: date,
            read_at: null,
          },
        ]);
      if (endpoint === "notifications/51/read/")
        return response({ detail: "Receipt unavailable." }, 403);
    });
    fireEvent.click(await screen.findByRole("button", { name: "Mark as read" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Receipt unavailable.");
    expect(screen.getByRole("button", { name: "Mark as read" })).toBeEnabled();
    expect(screen.getByText("New")).toBeVisible();
  });

  it("shows loading, a recoverable failure, then a genuine empty dashboard", async () => {
    let finish;
    let visits = 0;
    start("/citizen/dashboard", (url) => {
      if (url !== "grievances/?page=1") return;
      visits += 1;
      if (visits === 1)
        return new Promise((resolve) => {
          finish = resolve;
        });
      return page([]);
    });
    expect(await screen.findByText("Loading your grievances…")).toBeVisible();
    await waitFor(() => expect(finish).toBeTypeOf("function"));
    await act(async () => finish(response({ detail: "Unavailable" }, 503)));
    expect(await screen.findByText("Could not load your grievances.")).toBeVisible();
    expect(screen.queryByText("You haven’t submitted a grievance yet.")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("You haven’t submitted a grievance yet.")).toBeVisible();
  });

  it("uses server pagination and preserves the backend list order", async () => {
    start("/citizen/grievances", (url) => {
      if (url === "grievances/?page=1")
        return page([grievance], { count: 2, next: "/api/v1/grievances/?page=2" });
      if (url === "grievances/?page=2")
        return page([{ ...grievance, title: "Earlier report" }], {
          count: 2,
          previous: "/api/v1/grievances/",
        });
    });
    expect((await screen.findAllByText("Standing water")).length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    await screen.findAllByText("Earlier report");
    expect(screen.getByRole("button", { name: "Next" })).toBeDisabled();
  });

  it.each([
    ["Link my report", { action: "link", target: match }],
    ["Keep my grievance separate", { action: "continue" }],
  ])(
    "submits multipart evidence and saves the explicit duplicate choice: %s",
    async (choice, decision) => {
      const { fetch } = start("/citizen/report", (url, { method }) => {
        if (url === "grievance-evidence/") return response({ reference: photo }, 201);
        if (url === "grievances/" && method === "POST") return response(grievance, 201);
        if (url.endsWith("duplicate-suggestions/"))
          return page([{ reference: match, category: "Test category", filed_on: "2026-12-08" }]);
        if (url.endsWith("duplicate-decision/"))
          return response({ target: decision.target ?? null, created_at: date });
      });
      await reportForm();
      fireEvent.click(screen.getByRole("button", { name: "Submit grievance" }));
      const action = await screen.findByRole("button", { name: choice });
      const [[, upload]] = writesTo(fetch, "grievance-evidence/");
      expect(upload.body.get("file").name).toBe("evidence.pdf");
      expect(upload.headers).not.toHaveProperty("Content-Type");
      const [[, submitted]] = writesTo(fetch, "grievances/");
      expect(JSON.parse(submitted.body)).toEqual({
        submission_key: expect.any(String),
        jurisdiction: 4,
        category: 9,
        service_area: 12,
        title: grievance.title,
        description: grievance.description,
        address: "",
        evidence_refs: [photo],
      });
      expect(writesTo(fetch, "duplicate-decision/")).toHaveLength(0);
      fireEvent.click(action);
      await waitFor(() => expect(writesTo(fetch, "duplicate-decision/")).toHaveLength(1));
      expect(JSON.parse(writesTo(fetch, "duplicate-decision/")[0][1].body)).toEqual(decision);
      expect(writesTo(fetch, "grievances/")).toHaveLength(1);
    },
  );

  it("preserves a backend field error and does not show a submission receipt on failure", async () => {
    const { fetch } = start("/citizen/report", (url) => {
      if (url === "grievance-evidence/") return response({ reference: photo }, 201);
      if (url === "grievances/")
        return response(
          { service_area: ["Choose an active service area within the jurisdiction."] },
          400,
        );
    });
    await reportForm();
    fireEvent.click(screen.getByRole("button", { name: "Submit grievance" }));
    expect(await screen.findByLabelText("Service area")).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Choose an active service area within the jurisdiction.",
    );
    expect(screen.queryByText("Your grievance has been submitted.")).not.toBeInTheDocument();
    expect(fetch.mock.calls.some(([url]) => url.includes("duplicate-suggestions"))).toBe(false);
  });

  it("shows only the verified summary and selected photos, and posts the expected verification on rejection", async () => {
    let rejected = false;
    const { fetch } = start(`/citizen/grievances/${reference}`, (url) => {
      if (url === `grievances/${reference}/`)
        return response({ ...grievance, status: rejected ? "reopened" : "awaiting_citizen" });
      if (url.endsWith("history/"))
        return page([
          { kind: "intake_rejected", message: "Internal Officer reason", created_at: date },
        ]);
      if (url.endsWith("evidence/") || url.endsWith("duplicate-suggestions/")) return page([]);
      if (url.endsWith("resolution/"))
        return response({
          reference: verification,
          summary: "Drain cleared",
          verified_at: date,
          photos: [{ reference: photo, stage: "after", media_type: "image/png" }],
          actionable: !rejected,
          response: rejected ? { outcome: "rejected" } : null,
          correction_reason: "Private note",
        });
      if (url.endsWith("resolution/reject/")) {
        rejected = true;
        return response({ outcome: "rejected" });
      }
    });
    expect(await screen.findByText("Drain cleared")).toBeVisible();
    expect(await screen.findByText("Submission rejected")).toBeVisible();
    expect(screen.queryByText(/Internal Officer reason|Private note/)).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "View after photo 1" })).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Issue Not Fixed" }));
    fireEvent.change(screen.getByLabelText("What is still wrong?"), {
      target: { value: "Water returned." },
    });
    fireEvent.click(screen.getByRole("button", { name: "Submit reopening request" }));
    expect(await screen.findByText("You rejected this resolution.")).toBeVisible();
    expect(JSON.parse(writesTo(fetch, "resolution/reject/")[0][1].body)).toEqual({
      expected_verification: verification,
      reason: "Water returned.",
    });
  });
});
