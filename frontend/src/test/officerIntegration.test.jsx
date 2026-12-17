import { QueryClient } from "@tanstack/react-query";
import { createMemoryHistory, createRouter, RouterProvider } from "@tanstack/react-router";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { resetApiSession } from "@/lib/api";

import { routeTree } from "@/routeTree.gen";

const api = "/api/v1/";
const reference = "3bed2da0-cdfa-49ba-b3d7-ef053b3fdd70";
const anchor = "b997a4f6-7f57-48af-ba9a-f80996f3fdf2";
const replacement = "6cc79542-22a7-4762-bec3-e1512230096e";
const before = "5f8896dc-9e56-454a-9b2d-7df271fe5105";
const after = "86f85585-fac7-4aca-8508-15be7a5b6dfa";
const date = "2026-12-08T11:00:00Z";
const path = `grievances/${reference}/`;
const detail = `/officer/grievances/${reference}`;
const sla = { response_due_at: date, resolution_due_at: "2026-12-10T11:00:00Z" };
const grievance = {
  reference,
  title: "Drain damage",
  description: "A drain cover is broken.",
  status: "intake_queued",
  department: 2,
  jurisdiction: 3,
  handling_department: 2,
  handling_jurisdiction: 3,
  category: 4,
  sla,
  fieldwork_anchor: null,
  created_at: date,
  location: { service_area: 5, address: "Test address" },
};
const completion = {
  id: 10,
  note: "Existing cover replaced.",
  submitted_at: date,
  photos: [
    { reference: before, stage: "before" },
    { reference: after, stage: "after" },
  ],
};
const attachments = [before, after].map((reference) => ({ reference, media_type: "image/png" }));
const submitted = {
  reference: anchor,
  worker: 6,
  status: "submitted",
  offered_at: date,
  ended_at: date,
  completion,
};
const officer = {
  id: 1,
  email: "officer@example.test",
  first_name: "Case",
  last_name: "Officer",
  role: "officer",
};

function json(value, status = 200) {
  return new Response(JSON.stringify(value), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}
const page = (results = [], extra = {}) =>
  json({ count: results.length, results, next: null, previous: null, ...extra });

function open(location, { initial = {}, attempts = [], evidence = [], override } = {}) {
  resetApiSession();
  const state = {
    grievance: { ...grievance, ...initial },
    attempts: [...attempts],
    verification: null,
    reads: [],
  };
  const requests = vi.fn(async (url, options) => {
    const endpoint = url.slice(api.length);
    if (options.method === "POST") {
      const body = JSON.parse(options.body);
      state.reads.push({ endpoint, body, csrf: options.headers["X-CSRFToken"] });
      const response = override?.(endpoint, options, state);
      if (response) return response;
      switch (endpoint) {
        case path + "intake-review/":
          state.grievance.status = "intake_reviewed";
          return json(state.grievance);
        case path + "intake-rejection/":
          state.grievance.status = "intake_rejected";
          return json(state.grievance);
        case path + "assignments/": {
          state.grievance.status = "field_offered";
          state.grievance.fieldwork_anchor = anchor;
          const offered = {
            reference: anchor,
            status: "offered",
            worker: body.worker_id,
            offered_at: date,
            completion: null,
          };
          state.attempts.push(offered);
          return json(offered, 201);
        }
        case path + "assignments/reassign/": {
          state.grievance.status = "field_offered";
          state.grievance.fieldwork_anchor = replacement;
          const offered = {
            reference: replacement,
            previous: body.expected_assignment,
            status: "offered",
            worker: body.worker_id,
            offered_at: date,
            completion: null,
          };
          state.attempts.push(offered);
          state.verification = null;
          return json(offered, 201);
        }
        case path + "verification/approve/":
          state.grievance.status = "awaiting_citizen";
          state.verification = { outcome: "approved", decided_at: date, summary: body.summary };
          return json(state.verification);
        case path + "assignments/request-correction/":
          state.grievance.status = "field_triage";
          state.verification = {
            outcome: "correction",
            decided_at: date,
            correction_reason: body.reason,
          };
          return json(state.grievance);
      }
    }
    const response = override?.(endpoint, options, state);
    if (response) return response;
    switch (endpoint) {
      case "auth/me/":
        return json(officer);
      case "auth/csrf/":
        return json({ csrf_token: "officer-test-csrf" });
      case "departments/":
        return page([{ id: 2, name: "Public works" }]);
      case "service-areas/":
        return page([{ id: 5, name: "Test area" }]);
      case "jurisdictions/3/grievance-categories/":
        return page([{ category: 4, name: "Drainage" }]);
      case "notifications/?page=1":
        return page();
      case "grievances/?page=1":
        return page([state.grievance]);
      case "officer/grievances/intake/?page=1":
        return page(state.grievance.status === "intake_queued" ? [state.grievance] : []);
      case "officer/grievances/fieldwork/":
      case "officer/grievances/fieldwork/?page=1":
        return page(state.grievance.fieldwork_anchor ? [state.grievance] : []);
      case `officer/grievances/${reference}/eligible-field-workers/`:
        return page([{ id: 6, first_name: "Asha", last_name: "Worker" }]);
      case path:
        return json(state.grievance);
      case path + "assignments/":
        return page(state.attempts);
      case path + "history/":
        return page([
          {
            kind: "submitted",
            actor_role: "citizen",
            created_at: date,
            message: "Case submitted.",
          },
        ]);
      case path + "evidence/":
        return page(evidence);
      case path + "rejection-options/":
        return page([{ id: 9, name: "Outside service policy" }]);
      case path + "verification/":
        return json({
          completion: state.attempts.at(-1)?.completion ?? null,
          verification: state.verification,
          response: null,
        });
      default:
        throw new Error(`Unexpected request: ${options.method} ${endpoint}`);
    }
  });
  vi.stubGlobal("fetch", requests);
  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: [location] }),
    context: { queryClient: new QueryClient() },
  });
  render(<RouterProvider router={router} />);
  return { requests, state, router };
}

const fill = (label, value) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
const click = async (name) => fireEvent.click(await screen.findByRole("button", { name }));
const writeTo = (state, endpoint) => state.reads.find((request) => request.endpoint === endpoint);
const card = (label) =>
  within(within(screen.getByRole("region", { name: "Statistics" })).getByText(label).parentElement);

describe("Officer operations", () => {
  afterEach(() => vi.unstubAllGlobals());

  it(
    "clears a private intake draft when another Officer restores a session",
    { timeout: 30000 },
    async () => {
      let current = officer;
      open(detail, {
        override(endpoint) {
          if (endpoint === "auth/me/") return json(current);
        },
      });
      fireEvent.click(await screen.findByText("Reject intake", {}, { timeout: 10000 }));
      fill("Rejection explanation", "Confidential draft");
      current = { ...officer, id: 12, first_name: "Second", email: "other@example.test" };
      fireEvent.focus(window);
      await screen.findByText("Second Officer", {}, { timeout: 10000 });
      await click("Reject intake");
      expect(screen.getByLabelText("Rejection explanation")).toHaveValue("");
    },
  );

  it("discards inactive case data before an Officer returns with revoked access", async () => {
    let denied = false;
    const { router } = open(detail, {
      override(endpoint) {
        if (denied && endpoint === path) return json({ detail: "Not found." }, 404);
      },
    });
    await screen.findByText(grievance.description);
    await act(async () => router.navigate({ to: "/officer/profile" }));
    await waitFor(() => {
      const cached = router.options.context.queryClient.getQueryCache().getAll();
      expect(cached.some((query) => query.state.data?.reference === reference)).toBe(false);
    });
    denied = true;
    await act(async () => router.navigate({ href: detail }));
    await screen.findByRole("alert");
    expect(screen.queryByText(grievance.description)).toBeNull();
  });

  it("loads real dashboard totals, retries a failure and renders genuine empty queue states", async () => {
    let release;
    let visits = 0;
    open("/officer/dashboard", {
      override(endpoint) {
        if (endpoint === "grievances/?page=1") {
          if (++visits === 1)
            return new Promise((resolve) => {
              release = resolve;
            });
          return page([], { count: 81, next: api + "grievances/?page=2" });
        }
        if (endpoint === "officer/grievances/intake/?page=1") return page();
      },
    });
    expect(await screen.findByText("Loading grievance totals…")).toBeVisible();
    await act(async () => release(json({ detail: "Unavailable" }, 503)));
    expect(await screen.findByText("Could not load grievance totals.")).toBeVisible();
    expect(card("Accessible grievances").getByText("—")).toBeVisible();
    await click("Try again");
    expect(await card("Accessible grievances").findByText("81")).toBeVisible();
    expect(screen.getByText("No grievances awaiting intake.")).toBeVisible();
    expect(screen.getByText("No completions awaiting review.")).toBeVisible();
    expect(screen.getByText("No notifications.")).toBeVisible();
  });

  it("switches to the Officer intake endpoint and follows its server pagination", async () => {
    const { requests } = open("/officer/grievances", {
      override(endpoint) {
        if (endpoint === "officer/grievances/intake/?page=1")
          return page([grievance], { count: 52, next: api + "officer/grievances/intake/?page=2" });
        if (endpoint === "officer/grievances/intake/?page=2")
          return page([], { count: 52, previous: api + "officer/grievances/intake/" });
      },
    });
    await click("Awaiting intake");
    expect(await screen.findByText("52 grievances")).toBeVisible();
    await click("Next");
    expect(await screen.findByText("Page 2")).toBeVisible();
    expect(await screen.findByText("No grievances awaiting intake.")).toBeVisible();
    expect(
      requests.mock.calls.some(([url]) => url === api + "officer/grievances/intake/?page=2"),
    ).toBe(true);
  });

  it("accepts intake and keeps the recorded SLA deadlines", async () => {
    const { state } = open(detail, {
      evidence: [{ reference: before, media_type: "application/pdf" }],
    });
    expect(await screen.findByText("A drain cover is broken.")).toBeVisible();
    expect(await screen.findByRole("link", { name: "View attachment 1" })).toHaveAttribute(
      "href",
      api + `grievance-evidence/${before}/`,
    );
    await click("Accept for processing");
    expect(await screen.findByText("Grievance accepted for processing.")).toBeVisible();
    expect(await screen.findByText("Reviewed")).toBeVisible();
    expect(writeTo(state, path + "intake-review/")).toEqual({
      endpoint: path + "intake-review/",
      body: {},
      csrf: "officer-test-csrf",
    });
    expect(state.grievance.sla).toEqual(sla);
  });

  it("offers a retry after a non-JSON 500 without reporting a successful intake decision", async () => {
    let accepts = 0;
    const { state } = open(detail, {
      override(endpoint, options) {
        if (endpoint === path + "intake-review/" && options.method === "POST" && ++accepts === 1)
          return new Response("<h1>Server error</h1>", {
            status: 500,
            headers: { "Content-Type": "text/html" },
          });
      },
    });
    await click("Accept for processing");
    expect(await screen.findByRole("alert")).toHaveTextContent("Request failed (500).");
    expect(screen.queryByText("Grievance accepted for processing.")).not.toBeInTheDocument();
    expect(state.grievance.status).toBe("intake_queued");
    await click("Accept for processing");
    expect(await screen.findByText("Grievance accepted for processing.")).toBeVisible();
  });

  it("rejects only using an eligible rule and displays Django validation before retrying", async () => {
    let rejections = 0;
    const { state } = open(detail, {
      override(endpoint, options) {
        if (
          endpoint === path + "intake-rejection/" &&
          options.method === "POST" &&
          ++rejections === 1
        )
          return json({ explanation: ["Explain why the rule applies."] }, 400);
      },
    });
    await click("Reject intake");
    fill("Rejection rule", "9");
    fill("Rejection explanation", "Policy excludes this service.");
    await click("Reject grievance");
    expect(await screen.findByText("Explain why the rule applies.")).toBeVisible();
    expect(screen.queryByText("Grievance rejected.")).not.toBeInTheDocument();
    await click("Reject grievance");
    expect(await screen.findByText("Grievance rejected.")).toBeVisible();
    expect(state.reads.at(-1).body).toEqual({
      rejection_rule: 9,
      explanation: "Policy excludes this service.",
    });
  });

  it("shows an eligible worker from the backend's paginated response for a reviewed grievance", async () => {
    const eligibilityPath = `officer/grievances/${reference}/eligible-field-workers/`;
    const { requests } = open(detail, {
      initial: { status: "intake_reviewed" },
      override(endpoint) {
        if (endpoint === eligibilityPath)
          return page([{ id: 6, first_name: "Asha", last_name: "Worker" }], {
            count: 2,
            next: api + eligibilityPath + "?page=2",
          });
        if (endpoint === eligibilityPath + "?page=2")
          return page([{ id: 7, first_name: "Second", last_name: "Worker" }], {
            count: 2,
            previous: api + eligibilityPath,
          });
      },
    });
    await waitFor(
      () => expect(screen.queryByRole("option", { name: "Asha Worker · #6" })).not.toBeNull(),
      { onTimeout: (error) => error },
    );
    expect(requests).toHaveBeenCalledWith(
      api + eligibilityPath,
      expect.objectContaining({ method: "GET", credentials: "include" }),
    );
    expect(requests).toHaveBeenCalledWith(
      api + eligibilityPath + "?page=2",
      expect.objectContaining({ method: "GET", credentials: "include" }),
    );
    expect(screen.getByRole("option", { name: "Second Worker · #7" })).toBeVisible();
    expect(
      screen.queryByText("No Field Workers are currently eligible for this grievance."),
    ).not.toBeInTheDocument();
  });

  it("shows available names in authorised assignment and activity history", async () => {
    open(detail, {
      initial: { status: "awaiting_verification", fieldwork_anchor: anchor },
      attempts: [{ ...submitted, worker_name: "Named Worker" }],
      override(endpoint) {
        if (endpoint === path + "history/")
          return page([
            {
              kind: "intake_reviewed",
              actor_role: "officer",
              actor_name: "Named Officer",
              created_at: date,
              message: "Case reviewed.",
            },
          ]);
      },
    });
    expect(await screen.findByText("Submitted · Named Worker")).toBeVisible();
    expect(await screen.findByText(/Named Officer/)).toBeVisible();
  });

  it("offers an assignment to a server-listed worker and shows the new attempt", async () => {
    const { state } = open(detail, { initial: { status: "intake_reviewed" } });
    expect(await screen.findByRole("option", { name: "Asha Worker · #6" })).toBeVisible();
    fill("Eligible Field Worker", "6");
    await click("Assign Field Worker");
    expect(await screen.findByText("Assignment offered.")).toBeVisible();
    expect(await screen.findByText("Offered · Field Worker #6")).toBeVisible();
    expect(writeTo(state, path + "assignments/").body).toEqual({ worker_id: 6 });
  });

  it.each([[], [{ ...submitted, reference: replacement }]].map((history) => ({ history })))(
    "uses the current reopening anchor despite department-filtered history ($#)",
    async ({ history }) => {
      let attempts = 0;
      const { state } = open(detail, {
        initial: { status: "reopened", fieldwork_anchor: anchor },
        attempts: history,
        // The previous department's attempt may be hidden after an authorized transfer.
        override(endpoint, options) {
          if (
            endpoint === path + "assignments/reassign/" &&
            options.method === "POST" &&
            ++attempts === 1
          )
            return json({ detail: "This Field Worker already has an open assignment." }, 409);
        },
      });
      expect(await screen.findByRole("option", { name: /Asha Worker/ })).toBeVisible();
      fill("Eligible Field Worker", "6");
      fill("Reassignment reason", "Follow up on the reopened grievance.");
      await click("Reassign Field Worker");
      expect(await screen.findByRole("alert")).toHaveTextContent("already has an open assignment");
      expect(await screen.findByRole("button", { name: "Refresh workflow" })).toBeVisible();
      expect(writeTo(state, path + "assignments/reassign/").body).toEqual({
        worker_id: 6,
        expected_assignment: anchor,
        reason: "Follow up on the reopened grievance.",
      });
      expect(state.grievance.sla).toEqual(sla);
    },
  );

  it("reviews a completion from a later queue page and shares only explicitly selected photos", async () => {
    const { state } = open("/officer/verification", {
      initial: { status: "awaiting_verification", fieldwork_anchor: anchor },
      attempts: [submitted],
      evidence: attachments,
      override(endpoint, _options, current) {
        if (
          endpoint === "officer/grievances/fieldwork/" &&
          current.grievance.status === "awaiting_verification"
        )
          return page([], { next: api + "officer/grievances/fieldwork/?page=2" });
        if (endpoint === "officer/grievances/fieldwork/?page=2") return page([current.grievance]);
      },
    });
    await click(/Drain damage/);
    expect(await screen.findByText(completion.note)).toBeVisible();
    expect(await screen.findByRole("button", { name: "View before photo 1" })).toBeVisible();
    expect(screen.getByRole("button", { name: "View after photo 2" })).toBeVisible();
    for (const label of [
      "I reviewed the completion notes",
      "I reviewed the before and after evidence",
      "The work addresses the grievance",
    ]) {
      fireEvent.click(screen.getByRole("checkbox", { name: label }));
    }
    expect(screen.getByRole("checkbox", { name: "Share before photo 1" })).not.toBeChecked();
    fireEvent.click(screen.getByRole("checkbox", { name: "Share after photo 2" }));
    fill("Citizen-visible resolution summary", "The drain cover was replaced.");
    await click("Approve completion");
    expect(
      await screen.findByText("Completion approved and sent to the Citizen for confirmation."),
    ).toBeVisible();
    expect(writeTo(state, path + "verification/approve/").body).toEqual({
      expected_completion: 10,
      summary: "The drain cover was replaced.",
      checklist: { notes_reviewed: true, evidence_reviewed: true, addresses_grievance: true },
      photo_refs: [after],
    });
    expect(state.grievance.sla).toEqual(sla);
  });

  it("requires a correction reason and appends a fresh assignment without replacing prior history", async () => {
    const { state } = open(detail, {
      initial: { status: "awaiting_verification", fieldwork_anchor: anchor },
      attempts: [submitted],
      evidence: attachments,
    });
    await click("Request correction");
    expect(screen.queryByRole("button", { name: "Reassign Field Worker" })).not.toBeInTheDocument();
    await click("Send correction request");
    expect(writeTo(state, path + "assignments/request-correction/")).toBeUndefined();
    fill("Correction reason", "Evidence does not show the final repair.");
    await click("Send correction request");
    expect(
      await screen.findByText("Correction requested. The grievance returned to assignment triage."),
    ).toBeVisible();
    expect(writeTo(state, path + "assignments/request-correction/").body).toEqual({
      expected_completion: 10,
      reason: "Evidence does not show the final repair.",
    });
    expect(await screen.findByRole("button", { name: "Reassign Field Worker" })).toBeVisible();
    fill("Eligible Field Worker", "6");
    fill("Reassignment reason", "Complete the repair and submit new evidence.");
    await click("Reassign Field Worker");
    expect(await screen.findByText("Assignment offered.")).toBeVisible();
    const history = screen.getByRole("list", { name: "Assignment history" });
    expect(history).toHaveTextContent("Submitted");
    expect(history).toHaveTextContent(replacement);
    expect(history).toHaveTextContent(completion.note);
    expect(writeTo(state, path + "assignments/reassign/").body).toEqual({
      worker_id: 6,
      expected_assignment: anchor,
      reason: "Complete the repair and submit new evidence.",
    });
    expect(state.grievance.sla).toEqual(sla);
  });

  it.each([403, 404])(
    "keeps a case with status %i out of the UI and skips its dependent requests",
    async (status) => {
      const { requests, router } = open(detail, {
        override(endpoint) {
          if (endpoint === path) return json({ detail: "Case unavailable." }, status);
        },
      });
      expect(await screen.findByRole("alert")).toHaveTextContent(
        "You do not have access to this grievance",
      );
      expect(screen.queryByText(grievance.description)).not.toBeInTheDocument();
      await waitFor(() =>
        expect(requests.mock.calls.filter(([url]) => url.startsWith(api + path))).toHaveLength(1),
      );
      expect(router.state.location.pathname).toBe(detail);
    },
  );

  it.each([
    [401, "Authentication required."],
    [403, "Authentication credentials were not provided."],
  ])(
    "returns to login when a case request reports session expiry (%i)",
    async (status, message) => {
      const { requests, router } = open(detail, {
        override(endpoint) {
          if (endpoint === path) return json({ detail: message }, status);
        },
      });
      const navigate = router.navigate;
      const redirects = [];
      vi.spyOn(router, "navigate").mockImplementation((options) => {
        if (options.to === "/login") {
          redirects.push(options.search?.redirect);
          // Stop a regression before nested redirect parameters exhaust the browser heap.
          if (redirects.length > 4) return Promise.resolve();
        }
        return navigate(options);
      });
      await waitFor(() => expect(router.state.location.pathname).toBe("/login"));
      expect(redirects.length).toBeGreaterThan(0);
      expect(new Set(redirects)).toEqual(new Set([detail]));
      expect(router.state.location.search.redirect).toBe(detail);
      expect(screen.queryByText(grievance.description)).not.toBeInTheDocument();
      expect(requests.mock.calls.filter(([url]) => url.startsWith(api + path))).toHaveLength(1);
    },
  );

  it("keeps a forbidden private photo out of the preview and retains the Officer session", async () => {
    const photoPath = `grievance-evidence/${before}/`;
    const { requests, router } = open(detail, {
      evidence: [{ reference: before, media_type: "image/png" }],
      override(endpoint) {
        if (endpoint === photoPath) return json({ detail: "Permission denied." }, 403);
      },
    });
    await click("View attachment 1");
    expect(await screen.findByRole("alert")).toHaveTextContent("Could not load this photo.");
    expect(screen.queryByRole("img", { name: "View attachment 1" })).not.toBeInTheDocument();
    expect(requests).toHaveBeenCalledWith(
      api + photoPath,
      expect.objectContaining({ method: "GET", credentials: "include" }),
    );
    expect(router.state.location.pathname).toBe(detail);
  });
});
