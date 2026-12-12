import { Blob as NodeBlob } from "node:buffer";
import { QueryClient } from "@tanstack/react-query";
import { createMemoryHistory, createRouter, RouterProvider } from "@tanstack/react-router";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { resetApiSession } from "@/lib/api";
import { routeTree } from "@/routeTree.gen";

const id = "02405e20-128f-4845-bd5a-f774097d65c4";
const before = "44e30225-4999-47cf-9dc2-13e267c654da";
const after = "37f78bf7-5a79-4b3a-8b58-003025bdb99f";
const date = "2026-12-08T11:00:00Z";
const base = "field-worker/assignments/";
const taskPath = `${base}${id}/`;
const detail = `/field-worker/tasks/${id}`;
const png = [137, 80, 78, 71, 13, 10, 26, 10];

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });
const page = (results = [], options = {}) =>
  json({
    results,
    count: results.length,
    next: null,
    previous: null,
    ...options,
  });
const lastPhoto = (stage) => ({
  reference: stage === "before" ? before : after,
  stage,
  created_at: date,
});
const deferred = () => {
  let finish;
  const response = new Promise((resolve) => {
    finish = resolve;
  });
  return { response, finish };
};

function open(url, { initial = "offered", photos = [], errors, notify = false } = {}) {
  const state = {
    status: initial,
    photos: [...photos],
    writes: [],
    read: false,
  };
  const active = () => ["offered", "accepted", "in_progress"].includes(state.status);
  const denied = () => json({ detail: "Not found." }, 404);
  const task = () => ({
    reference: id,
    title: "Damaged drain",
    status: state.status,
    category: 4,
    service_area: 7,
    description: state.status === "offered" ? null : "The drain cover needs replacement.",
    location: state.status === "offered" ? null : { service_area: 7, address: "Test location" },
    offered_at: date,
    accepted_at: state.status === "offered" ? null : date,
    started_at: ["in_progress", "submitted"].includes(state.status) ? date : null,
    ended_at: active() ? null : date,
  });
  const notification = () => ({
    id: 7,
    kind: "assignment_offered",
    assignment: id,
    grievance: before,
    created_at: date,
    read_at: state.read ? date : null,
    message: "A field assignment is awaiting your response.",
  });
  const requests = vi.fn(async (url, options) => {
    const endpoint = url.slice("/api/v1/".length);
    const post = options.method === "POST";
    const body = !post
      ? undefined
      : options.body instanceof FormData
        ? options.body
        : JSON.parse(options.body);
    if (post) state.writes.push({ endpoint, body, options });
    const error = errors?.(endpoint, post, state);
    if (error) return error;
    if (endpoint === "auth/me/")
      return json({
        id: 6,
        role: "field_worker",
        first_name: "Case",
        email: "worker@example.test",
      });
    if (endpoint === "auth/csrf/") return json({ csrf_token: "worker-test-csrf" });
    if (endpoint === "notifications/?page=1")
      return page(notify && active() ? [notification()] : []);
    if (endpoint === "notifications/7/read/") {
      state.read = true;
      return json(notification());
    }
    if (endpoint === `${base}?page=1`) return page(active() ? [task()] : []);
    if (!endpoint.startsWith(taskPath)) throw new Error(`Unexpected request: ${endpoint}`);
    if (!active()) return denied();
    const action = endpoint.slice(taskPath.length);
    if (action === "") return json(task());
    if (action === "evidence/" && !post) return page(state.photos);
    if (action === "evidence/" && post) {
      const photo = lastPhoto(body.get("stage"));
      state.photos.push(photo);
      return json(photo, 201);
    }
    if (action === `evidence/${before}/`) {
      const response = new Response(null);
      response.blob = async () =>
        new NodeBlob([Buffer.from(png)], { type: "application/octet-stream" });
      return response;
    }
    const transition = {
      "accept/": "accepted",
      "decline/": "declined",
      "start/": "in_progress",
      "submit/": "submitted",
    }[action];
    if (transition) state.status = transition;
    if (transition || action === "progress/") return json(task());
    throw new Error(`Unexpected request: ${endpoint}`);
  });
  vi.stubGlobal("fetch", requests);
  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: [url] }),
    context: { queryClient: new QueryClient() },
  });
  const view = render(<RouterProvider router={router} />);
  return { ...view, state, requests, router };
}

afterEach(() => {
  vi.unstubAllGlobals();
  resetApiSession();
});

const click = (name) => fireEvent.click(screen.getByRole("button", { name }));
const fill = (label, value) => fireEvent.input(screen.getByLabelText(label), { target: { value } });
const choose = (
  stage,
  file = new File([new Uint8Array(png)], "evidence.png", { type: "image/png" }),
) =>
  fireEvent.change(screen.getByLabelText(`Choose ${stage} photo`), { target: { files: [file] } });

it("shows queue loading, network failure, retry and a genuinely empty dashboard", async () => {
  const gate = deferred();
  let queueRequests = 0;
  open("/field-worker/dashboard", {
    initial: "declined",
    errors(endpoint) {
      if (endpoint === `${base}?page=1` && ++queueRequests === 1) return gate.response;
    },
  });
  expect(await screen.findByText("Loading assigned work…")).toBeVisible();
  await act(() => gate.finish(json({ detail: "Unavailable." }, 500)));
  expect(await screen.findByText("Could not load assigned work.")).toBeVisible();
  click("Try again");
  expect(await screen.findByText("No active assignments.")).toBeVisible();
});

it("renders real tasks and marks a persisted inbox notification read", async () => {
  const { state } = open("/field-worker/notifications", { notify: true });
  const taskLink = await screen.findByRole("link", { name: "View task" });
  expect(taskLink).toHaveAttribute("href", detail);
  click("Mark as read");
  await waitFor(() =>
    expect(screen.queryByRole("button", { name: "Mark as read" })).not.toBeInTheDocument(),
  );
  expect(state.writes[0]).toMatchObject({ endpoint: "notifications/7/read/", body: {} });
});

it("uses the paginated queue count without displaying private locations before acceptance", async () => {
  open("/field-worker/tasks", {
    errors(endpoint) {
      if (endpoint === `${base}?page=2`) return page([], { count: 51 });
      if (endpoint === `${base}?page=1`)
        return page(
          [
            {
              reference: id,
              status: "offered",
              title: "Damaged drain",
              category: 4,
              offered_at: date,
              location: { address: "Private address" },
            },
          ],
          { count: 51, next: "/api/v1/field-worker/assignments/?page=2" },
        );
    },
  });
  expect(await screen.findByText("Active assignments (51)")).toBeVisible();
  expect(screen.getAllByText("Damaged drain")).toHaveLength(2);
  expect(screen.queryByText("Private address")).not.toBeInTheDocument();
  click("Next");
  expect(await screen.findByText("Page 2")).toBeVisible();
  expect(await screen.findByText("No active assignments.")).toBeVisible();
});

it("accepts once using the existing cookie and CSRF flow, then shows the protected details", async () => {
  const { state } = open(detail);
  const accept = await screen.findByRole("button", { name: "Accept assignment" });
  expect(screen.queryByText("Test location")).not.toBeInTheDocument();
  fireEvent.click(accept);
  fireEvent.click(accept);
  expect(await screen.findByText("Test location")).toBeVisible();
  expect(screen.getByText("The drain cover needs replacement.")).toBeVisible();
  expect(state.writes).toHaveLength(1);
  expect(state.writes[0]).toMatchObject({
    endpoint: taskPath + "accept/",
    body: {},
    options: { credentials: "include", headers: { "X-CSRFToken": "worker-test-csrf" } },
  });
});

it("requires a nonblank decline reason and shows the terminal receipt after the task disappears", async () => {
  const { state } = open(detail);
  await screen.findByRole("button", { name: "Decline assignment" });
  fill("Decline reason", "   ");
  click("Decline assignment");
  expect(state.writes).toHaveLength(0);
  fill("Decline reason", "Outside my shift");
  click("Decline assignment");
  expect(await screen.findByText("Your reason was sent to the responsible Officer.")).toBeVisible();
  expect(state.writes[0]).toMatchObject({
    endpoint: taskPath + "decline/",
    body: { reason: "Outside my shift" },
  });
});

it("saves before and after photos, starts work, records progress and submits selected evidence exactly once", async () => {
  const { state } = open(detail, { initial: "accepted" });
  expect(await screen.findByRole("button", { name: "Start work" })).toBeDisabled();
  expect(screen.queryByLabelText("Choose after photo")).not.toBeInTheDocument();
  await screen.findByLabelText("Choose before photo");
  choose("before");
  click("Upload before photo");
  await waitFor(() => expect(screen.getByRole("button", { name: "Start work" })).toBeEnabled());
  const upload = state.writes[0];
  expect(upload.endpoint).toBe(taskPath + "evidence/");
  expect(upload.body.get("stage")).toBe("before");
  expect(upload.body.get("file").name).toBe("evidence.png");
  expect(upload.options.headers["Content-Type"]).toBeUndefined();
  click("Start work");
  await screen.findByLabelText("Progress note");
  fill("Progress note", "Removed the damaged cover");
  click("Save progress");
  expect(await screen.findByText("Progress update saved.")).toBeVisible();
  expect(state.writes[1]).toMatchObject({ endpoint: taskPath + "start/", body: {} });
  expect(state.writes[2]).toMatchObject({
    endpoint: taskPath + "progress/",
    body: { note: "Removed the damaged cover" },
  });
  choose("after");
  click("Upload after photo");
  await screen.findByRole("button", { name: "View after photo 1" });
  expect(state.writes[3].body.get("stage")).toBe("after");
  fireEvent.click(screen.getByRole("link", { name: "Submit resolution" }));
  await screen.findByLabelText("Include before photo 1");
  fill("Completion notes", "Replaced the cover and checked the drain.");
  click("Review submission");
  expect(await screen.findByText(/Select at least one saved before and after photo/)).toBeVisible();
  fireEvent.click(screen.getByLabelText("Include before photo 1"));
  fireEvent.click(screen.getByLabelText("Include after photo 1"));
  click("Review submission");
  const submit = screen.getByRole("button", { name: "Submit for verification" });
  fireEvent.click(submit);
  fireEvent.click(submit);
  expect(
    await screen.findByText(
      "The Officer received your completion notes and selected photos for review.",
    ),
  ).toBeVisible();
  expect(state.writes.filter((write) => write.endpoint.endsWith("/submit/"))).toEqual([
    expect.objectContaining({
      body: {
        note: "Replaced the cover and checked the drain.",
        before_photos: [before],
        after_photos: [after],
      },
    }),
  ]);
});

it("blocks invalid files and keeps the selected photo available after an upload validation error", async () => {
  let uploads = 0;
  const { state } = open(detail, {
    initial: "accepted",
    errors(endpoint, post) {
      if (post && endpoint.endsWith("/evidence/") && ++uploads === 1)
        return json({ file: ["The file is not a valid image."] }, 400);
    },
  });
  await screen.findByLabelText("Choose before photo");
  choose("before", new File(["test"], "test.svg", { type: "image/svg+xml" }));
  expect(screen.getByRole("alert")).toHaveTextContent("Choose a JPG or PNG photo.");
  expect(screen.getByRole("button", { name: "Upload before photo" })).toBeDisabled();
  expect(state.writes).toHaveLength(0);
  choose("before");
  click("Upload before photo");
  expect(await screen.findByText(/The file is not a valid image/)).toBeVisible();
  click("Upload before photo");
  expect(await screen.findByText("Photo uploaded privately.")).toBeVisible();
  expect(state.writes).toHaveLength(2);
});

it("fetches assignment-scoped private evidence without caching and revokes the hidden preview", async () => {
  const create = vi.fn(() => "blob:worker-test");
  const revoke = vi.fn();
  vi.stubGlobal(
    "URL",
    class extends URL {
      static createObjectURL = create;
      static revokeObjectURL = revoke;
    },
  );
  const { requests } = open(detail, { initial: "accepted", photos: [lastPhoto("before")] });
  fireEvent.click(await screen.findByRole("button", { name: "View before photo 1" }));
  expect(await screen.findByRole("img", { name: "Before photo 1" })).toHaveAttribute(
    "src",
    "blob:worker-test",
  );
  expect(requests).toHaveBeenCalledWith(
    "/api/v1/" + taskPath + `evidence/${before}/`,
    expect.objectContaining({
      method: "GET",
      credentials: "include",
      cache: "no-store",
    }),
  );
  expect(create.mock.calls[0][0].type).toBe("image/png");
  click("Hide before photo 1");
  expect(revoke).toHaveBeenCalledWith("blob:worker-test");
  expect(screen.queryByRole("img", { name: "Before photo 1" })).not.toBeInTheDocument();
});

it("requires a fresh file selection after refreshing an unconfirmed upload", async () => {
  const { state } = open(detail, {
    initial: "accepted",
    errors(endpoint, post, state) {
      if (post && endpoint.endsWith("/evidence/")) {
        state.photos.push(lastPhoto("before"));
        return json({ detail: "Connection interrupted." }, 502);
      }
    },
  });
  await screen.findByLabelText("Choose before photo");
  choose("before");
  click("Upload before photo");
  expect(await screen.findByText(/Check the saved photos before uploading again/)).toBeVisible();
  expect(screen.getByRole("button", { name: "Upload before photo" })).toBeDisabled();
  click("Refresh saved photos");
  expect(await screen.findByRole("button", { name: "View before photo 1" })).toBeVisible();
  expect(screen.getByRole("button", { name: "Upload before photo" })).toBeDisabled();
  expect(state.writes).toHaveLength(1);
});

it("does not render a preview when the private evidence request is forbidden", async () => {
  const { requests } = open(detail, {
    initial: "accepted",
    photos: [lastPhoto("before")],
    errors: (endpoint) =>
      endpoint.endsWith(`/evidence/${before}/`) ? json({ detail: "Denied." }, 403) : undefined,
  });
  fireEvent.click(await screen.findByRole("button", { name: "View before photo 1" }));
  expect(await screen.findByText("Could not load this private photo. Try again.")).toBeVisible();
  expect(screen.queryByRole("img", { name: "Before photo 1" })).not.toBeInTheDocument();
  expect(requests.mock.calls.filter(([url]) => url.includes(`/evidence/${before}/`))).toHaveLength(
    1,
  );
});

it.each([403, 404])(
  "hides unauthorized or unavailable assignment contents on HTTP %s",
  async (status) => {
    open(detail, {
      errors: (endpoint) =>
        endpoint === taskPath ? json({ detail: "Denied." }, status) : undefined,
    });
    expect(
      await screen.findByText("This assignment is unavailable in your current scope."),
    ).toBeVisible();
    expect(screen.queryByRole("button", { name: "Accept assignment" })).not.toBeInTheDocument();
  },
);

it("refreshes assignment state on a conflict and displays the backend's validation information", async () => {
  const { requests } = open(detail, {
    errors(endpoint) {
      if (endpoint === taskPath + "accept/")
        return json({ detail: "This assignment has changed." }, 409);
    },
  });
  fireEvent.click(await screen.findByRole("button", { name: "Accept assignment" }));
  expect(await screen.findByText("This assignment has changed.")).toBeVisible();
  expect(screen.getByRole("button", { name: "Refresh assignment" })).toBeVisible();
  await waitFor(() =>
    expect(requests.mock.calls.filter(([url]) => url === "/api/v1/" + taskPath).length).toBe(2),
  );
});

it("sends an expired session to the existing secure login with a return path", async () => {
  const { router } = open(detail, {
    errors(endpoint) {
      if (endpoint === taskPath)
        return json({ detail: "Authentication credentials were not provided." }, 403);
    },
  });
  await waitFor(() => expect(router.state.location.pathname).toBe("/login"));
  expect(router.state.location.search.redirect).toBe(detail);
  expect(screen.queryByRole("button", { name: "Accept assignment" })).not.toBeInTheDocument();
});
