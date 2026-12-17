import { QueryClient } from "@tanstack/react-query";
import { createMemoryHistory, createRouter, RouterProvider } from "@tanstack/react-router";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { resetApiSession } from "@/lib/api";
import { routeTree } from "@/routeTree.gen";

const base = "/api/v1/";
const citizen = {
  id: 4,
  role: "citizen",
  email: "resident@example.test",
  first_name: "Test",
  last_name: "Citizen",
};
const denied = { detail: "Authentication credentials were not provided." };
const generic = { detail: "If the address is eligible, an email will be sent." };
const reset = "auth/password-reset/";
const confirmReset = reset + "confirm/";
const me = "auth/me/";
const freshPassword = "New fixture password 83";

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function open(path, respond) {
  resetApiSession();
  const fetch = vi.fn(async (url, options) => {
    const endpoint = url.slice(base.length);
    const response = respond(endpoint, options);
    if (response) return response;
    if (endpoint === me) return json(denied, 403);
    if (endpoint === "auth/csrf/") return json({ csrf_token: "mock-csrf" });
    if (endpoint === "notifications/")
      return json({ count: 0, results: [], next: null, previous: null });
    throw new Error(`Unexpected request: ${endpoint}`);
  });
  vi.stubGlobal("fetch", fetch);
  const client = new QueryClient();
  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: [path] }),
    context: { queryClient: client },
  });
  render(<RouterProvider router={router} />);
  return { fetch, router, client };
}

const requests = (fetch, path, method) =>
  fetch.mock.calls.filter(([url, options]) => url === base + path && options.method === method);
const fill = (label, value) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
const click = (name) => fireEvent.click(screen.getByRole("button", { name }));

async function fillReset(token = "fixture-token", password = freshPassword) {
  await screen.findByLabelText("Account ID");
  fill("Account ID", "NA");
  fill("One-time token", token);
  fill("New password", password);
  fill("Confirm new password", password);
}

afterEach(() => vi.unstubAllGlobals());

const portalProfiles = [
  ["citizen", "/citizen/profile"],
  ["officer", "/officer/profile"],
  ["field_worker", "/field-worker/profile"],
  ["administrator", "/super-admin/profile"],
];

it.each(portalProfiles)(
  "shows and updates the %s name through the existing own-profile API",
  async (role, path) => {
    let profile = { ...citizen, role, first_name: "Existing", last_name: "Person" };
    const { fetch } = open(path, (endpoint, options) => {
      if (endpoint === me && options.method === "PATCH")
        profile = { ...profile, ...JSON.parse(options.body) };
      if (endpoint === me) return json(profile);
      if (endpoint === "departments/" || endpoint.startsWith("notifications/"))
        return json({ count: 0, results: [], next: null, previous: null });
    });
    const edit = await screen.findByRole("button", { name: "Edit profile" });
    const header = within(screen.getByRole("banner"));
    expect(header.getByText("Existing Person")).toBeVisible();
    expect(header.queryByText(profile.email)).not.toBeInTheDocument();
    expect(header.getByRole("link", { name: "My profile" })).toHaveAttribute("href", path);
    fireEvent.click(edit);
    expect(screen.getByLabelText("First name")).toHaveValue("Existing");
    expect(screen.getByLabelText("Last name")).toHaveValue("Person");
    fill("First name", " Updated ");
    fill("Last name", "Person");
    click("Save changes");
    expect(await screen.findByText("Profile updated.")).toBeVisible();
    await waitFor(() => expect(header.getByText("Updated Person")).toBeVisible());
    expect(JSON.parse(requests(fetch, me, "PATCH")[0][1].body)).toEqual({
      first_name: "Updated",
      last_name: "Person",
    });
    expect(profile.role).toBe(role);
    expect(screen.getAllByText(profile.email).length).toBeGreaterThan(0);
  },
);

it.each(portalProfiles)(
  "uses an email fallback for an existing unnamed %s account",
  async (role, path) => {
    open(path, (endpoint) => {
      if (endpoint === me) return json({ ...citizen, role, first_name: "  ", last_name: "" });
      if (endpoint === "departments/" || endpoint.startsWith("notifications/"))
        return json({ count: 0, results: [], next: null, previous: null });
    });
    await screen.findByRole("button", { name: "Edit profile" });
    expect(within(screen.getByRole("banner")).getByText(citizen.email)).toBeVisible();
  },
);

it.each(["resident@example.test", "unknown@example.test"])(
  "shows the same generic reset acknowledgement for %s",
  async (email) => {
    const { fetch } = open("/forgot-password", (path) => path === reset && json(generic, 202));
    await screen.findByLabelText("Email address");
    fill("Email address", `  ${email}  `);
    click("Send reset instructions");
    expect(await screen.findByRole("status")).toHaveTextContent(generic.detail);
    expect(screen.getByRole("status")).not.toHaveTextContent(email);
    const [[, options]] = requests(fetch, reset, "POST");
    expect(JSON.parse(options.body)).toEqual({ email });
    expect(options.credentials).toBe("include");
    expect(options.headers["X-CSRFToken"]).toBe("mock-csrf");
    expect(screen.getByRole("link", { name: "Enter reset token" })).toHaveAttribute(
      "href",
      "/reset-password",
    );
  },
);

it("keeps the reset request available after an API failure", async () => {
  open("/forgot-password", (path) => path === reset && json({ detail: "Offline." }, 503));
  await screen.findByLabelText("Email address");
  fill("Email address", citizen.email);
  click("Send reset instructions");
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Could not request reset instructions.",
  );
  expect(screen.getByRole("button", { name: "Send reset instructions" })).toBeEnabled();
});

it("confirms a valid token, rechecks the Django session, and links back to login", async () => {
  let expired = false;
  const { fetch, router, client } = open("/reset-password", (path) => {
    if (path === me) return expired ? json(denied, 403) : json(citizen);
    if (path === confirmReset) {
      expired = true;
      return new Response(null, { status: 204 });
    }
  });
  await fillReset();
  await waitFor(() => expect(screen.getByRole("button", { name: "Log out" })).toBeInTheDocument());
  client.setQueryData(["citizen", "private"], true);
  click("Save new password");
  expect(
    await screen.findByText("Your password has been reset. Sign in with your new password."),
  ).toBeVisible();
  expect(client.getQueryData(["citizen", "private"])).toBeUndefined();
  const [[, options]] = requests(fetch, confirmReset, "POST");
  expect(JSON.parse(options.body)).toEqual({
    uid: "NA",
    token: "fixture-token",
    password: freshPassword,
  });
  expect(options.headers["X-CSRFToken"]).toBe("mock-csrf");
  expect(requests(fetch, me, "GET")).toHaveLength(2);
  expect(screen.queryByLabelText("One-time token")).not.toBeInTheDocument();
  expect(JSON.stringify(localStorage)).not.toContain("fixture-token");
  expect(JSON.stringify(sessionStorage)).not.toContain(freshPassword);
  fireEvent.click(screen.getByRole("link", { name: "Back to login" }));
  await waitFor(() => expect(router.state.location.pathname).toBe("/login"));
});

it.each(["invalid", "expired", "already-used"])(
  "shows Django's safe error for a %s token",
  async (token) => {
    open(
      "/reset-password",
      (path) => path === confirmReset && json({ token: ["The token is invalid or expired."] }, 400),
    );
    await fillReset(token);
    click("Save new password");
    expect(await screen.findByText("The token is invalid or expired.")).toBeVisible();
    expect(screen.getByLabelText("One-time token")).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByRole("link", { name: "Request new reset instructions" })).toBeVisible();
    expect(screen.queryByText(/Your password has been reset/)).not.toBeInTheDocument();
  },
);

it("blocks mismatched passwords and preserves Django password validation errors", async () => {
  const { fetch } = open(
    "/reset-password",
    (path) => path === confirmReset && json({ password: ["This password is too common."] }, 400),
  );
  await fillReset();
  fill("Confirm new password", "Mismatch");
  click("Save new password");
  expect(await screen.findByText("Passwords do not match.")).toBeVisible();
  expect(requests(fetch, confirmReset, "POST")).toHaveLength(0);
  fill("Confirm new password", freshPassword);
  click("Save new password");
  expect(await screen.findByText("This password is too common.")).toBeVisible();
});

it("loads the current Citizen profile and saves only editable names", async () => {
  let profile = { ...citizen, last_name: "" };
  const { fetch } = open("/citizen/profile", (path, options) => {
    if (path === me && options.method === "PATCH")
      profile = { ...profile, ...JSON.parse(options.body) };
    if (path === me) return json(profile);
  });
  expect(await screen.findByText("Not provided")).toBeVisible();
  expect(screen.getAllByText(citizen.email).length).toBeGreaterThan(0);
  click("Edit profile");
  expect(
    screen.queryByLabelText(/email|role|privileges|activation|verification|mobile|address/i),
  ).not.toBeInTheDocument();
  fill("First name", " Updated ");
  fill("Last name", "Name");
  click("Save changes");
  expect(await screen.findByText("Profile updated.")).toBeVisible();
  expect(screen.getByText("Updated")).toBeVisible();
  const [[, options]] = requests(fetch, me, "PATCH");
  expect(JSON.parse(options.body)).toEqual({ first_name: "Updated", last_name: "Name" });
  expect(options.credentials).toBe("include");
  expect(options.headers["X-CSRFToken"]).toBe("mock-csrf");
});

it("keeps backend field validation visible and allows a retry", async () => {
  const { fetch } = open("/citizen/profile", (path, options) => {
    if (path === me && options.method === "PATCH")
      return json({ first_name: ["Invalid first name."] }, 400);
    if (path === me) return json(citizen);
  });
  fireEvent.click(await screen.findByRole("button", { name: "Edit profile" }));
  fill("First name", "Applicant");
  click("Save changes");
  expect(await screen.findByText("Invalid first name.")).toBeVisible();
  expect(screen.getByLabelText("First name")).toHaveValue("Applicant");
  expect(requests(fetch, me, "PATCH")).toHaveLength(1);
  expect(screen.queryByText("Profile updated.")).not.toBeInTheDocument();
});

it("does not render a mismatched profile and offers a retry for failed reads", async () => {
  let reads = 0;
  open("/citizen/profile", (path) => {
    if (path !== me) return;
    reads += 1;
    if (reads === 2) return json({ ...citizen, id: 9, first_name: "Another resident" });
    if (reads === 3) return json({ detail: "Unavailable." }, 500);
    return json(citizen);
  });
  expect(await screen.findByText("Could not load your profile.")).toBeVisible();
  expect(screen.queryByText("Another resident")).not.toBeInTheDocument();
  click("Try again");
  await waitFor(() => expect(reads).toBe(3));
  expect(await screen.findByText("Could not load your profile.")).toBeVisible();
  click("Try again");
  expect(await screen.findByRole("button", { name: "Edit profile" })).toBeVisible();
});

it("returns to login when the profile update finds an expired session", async () => {
  const { router, client } = open("/citizen/profile", (path, options) => {
    if (path === me && options.method === "PATCH") return json(denied, 403);
    if (path === me) return json(citizen);
  });
  fireEvent.click(await screen.findByRole("button", { name: "Edit profile" }));
  client.setQueryData(["citizen", "private"], true);
  fill("First name", "Change");
  click("Save changes");
  await waitFor(() => expect(router.state.location.pathname).toBe("/login"));
  expect(router.state.location.search.redirect).toBe("/citizen/profile");
  expect(client.getQueryData(["citizen", "private"])).toBeUndefined();
  expect(screen.queryByText("Profile updated.")).not.toBeInTheDocument();
});
