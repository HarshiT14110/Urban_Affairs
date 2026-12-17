import { QueryClient } from "@tanstack/react-query";
import { createMemoryHistory, createRouter, RouterProvider } from "@tanstack/react-router";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { resetApiSession } from "@/lib/api";
import { routeTree } from "@/routeTree.gen";

const prefix = "/api/v1/";
const register = "auth/register/";
const verify = "auth/verify-email/";
const acceptInvitation = "auth/invitations/accept/";
const email = "resident@example.test";
const citizen = { id: 23, email, first_name: "", last_name: "", role: "citizen" };
const password = "Civic-test-only-31";
const token = "mock-one-time-token";
const uid = "MjM";
const acknowledgement = { detail: "If the address is eligible, an email will be sent." };
const invalid = { token: ["The token is invalid or expired."] };

function json(value, status = 200) {
  return new Response(JSON.stringify(value), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function browser(path, respond) {
  resetApiSession();
  const fetch = vi.fn(async (url, options) => {
    const endpoint = url.slice(prefix.length);
    const response = respond(endpoint, options);
    if (response) return response;
    if (endpoint === "auth/csrf/") return json({ csrf_token: "mock-csrf" });
    if (endpoint === "auth/me/")
      return json({ detail: "Authentication credentials were not provided." }, 403);
    throw new Error(`Unexpected endpoint: ${endpoint}`);
  });
  vi.stubGlobal("fetch", fetch);
  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: [path] }),
    context: { queryClient: new QueryClient() },
  });
  const { unmount } = render(<RouterProvider router={router} />);
  return { fetch, router, unmount };
}

const calls = (fetch, endpoint) =>
  fetch.mock.calls.filter(
    ([url, options]) => url === prefix + endpoint && options.method === "POST",
  );

function fill(label, value) {
  fireEvent.change(screen.getByLabelText(label, { exact: true }), { target: { value } });
}

function fillPassword(value = password) {
  fill("Password", value);
  fill("Confirm password", value);
}

async function registration(address = email) {
  const submit = await screen.findByRole("button", { name: "Create citizen account" });
  fill("Email address", address);
  fireEvent.click(submit);
  return submit;
}

async function verification() {
  const submit = await screen.findByRole("button", { name: "Verify email" });
  fill("Account ID", uid);
  fill("One-time token", token);
  fillPassword();
  fireEvent.click(submit);
}

describe("Citizen account onboarding", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("sends only email, blocks duplicate submits, and continues to verification without a session", async () => {
    let finish;
    const { fetch, router } = browser("/register", (endpoint) => {
      if (endpoint === register)
        return new Promise((resolve) => {
          finish = resolve;
        });
    });
    const submit = await registration(`  ${email}  `);
    expect(await screen.findByRole("button", { name: "Submitting…" })).toBeDisabled();
    fireEvent.submit(submit.closest("form"));
    await waitFor(() => expect(calls(fetch, register)).toHaveLength(1));
    const [, options] = calls(fetch, register)[0];
    expect(JSON.parse(options.body)).toEqual({ email });
    expect(options.credentials).toBe("include");
    expect(options.headers["X-CSRFToken"]).toBe("mock-csrf");
    expect(screen.queryByLabelText(/city|state|jurisdiction|password/i)).not.toBeInTheDocument();

    await act(async () => finish(json(acknowledgement, 202)));
    expect(await screen.findByRole("status")).toHaveTextContent(acknowledgement.detail);
    fireEvent.click(screen.getByRole("link", { name: "Verify my email" }));
    expect(await screen.findByLabelText("Account ID")).toHaveValue("");
    expect(router.state.location.search).toMatchObject({ step: "verify" });
    expect(calls(fetch, "auth/login/")).toHaveLength(0);
    expect(calls(fetch, verify)).toHaveLength(0);
  });

  it("uses Django's generic acknowledgement for an existing email", async () => {
    browser("/register", (endpoint) => endpoint === register && json(acknowledgement, 202));
    await registration("already-registered@example.test");
    expect(await screen.findByRole("status")).toHaveTextContent(acknowledgement.detail);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("shows Django's email error and allows retry after network and server failures", async () => {
    let attempts = 0;
    const { fetch } = browser("/register", (endpoint) => {
      if (endpoint !== register) return;
      switch (++attempts) {
        case 1:
          return json({ email: ["This email did not pass server validation."] }, 400);
        case 2:
          return Promise.reject(new TypeError("Offline"));
        case 3:
          return json({ detail: "Server unavailable." }, 503);
        default:
          return json(acknowledgement, 202);
      }
    });
    await registration();
    expect(await screen.findByText("This email did not pass server validation.")).toBeVisible();
    expect(screen.getByLabelText("Email address")).toHaveAttribute("aria-invalid", "true");

    for (const attempt of [2, 3]) {
      fireEvent.click(screen.getByRole("button", { name: "Create citizen account" }));
      expect(await screen.findByRole("alert")).toHaveTextContent("Please try again.");
      expect(calls(fetch, register)).toHaveLength(attempt);
      expect(screen.getByLabelText("Email address")).toHaveValue(email);
    }
    fireEvent.click(screen.getByRole("button", { name: "Create citizen account" }));
    expect(await screen.findByRole("status")).toHaveTextContent(acknowledgement.detail);
  });

  it("accepts emailed uid and token query parameters, removes them from navigation, and requires submission", async () => {
    const { fetch, router } = browser(`/register?uid=${uid}&token=${token}`, (endpoint) => {
      if (endpoint === verify) return new Response(null, { status: 204 });
    });
    expect(await screen.findByLabelText("Account ID")).toHaveValue(uid);
    await waitFor(() => expect(router.state.location.searchStr).toBe("?step=verify"));
    expect(screen.getByLabelText("One-time token")).toHaveValue(token);
    expect(calls(fetch, verify)).toHaveLength(0);
    fillPassword();
    fireEvent.click(screen.getByRole("button", { name: "Verify email" }));
    expect(await screen.findByRole("heading", { name: "Email verified." })).toBeVisible();
    expect(JSON.parse(calls(fetch, verify)[0][1].body)).toEqual({ uid, token, password });
    expect(screen.getByRole("link", { name: "Go to login" })).toHaveAttribute("href", "/login");
  });

  it("reports missing verification values and Django password validation", async () => {
    const { fetch } = browser("/register?step=verify", (endpoint) => {
      if (endpoint === verify) return json({ password: ["This password is too common."] }, 400);
    });
    fireEvent.click(await screen.findByRole("button", { name: "Verify email" }));
    expect(screen.getByText("Enter the one-time token from your email.")).toBeVisible();
    expect(calls(fetch, verify)).toHaveLength(0);
    await verification();
    expect(await screen.findByText("This password is too common.")).toBeVisible();
    expect(screen.getByLabelText("Password", { exact: true })).toHaveAttribute(
      "aria-invalid",
      "true",
    );
  });

  it("lets an invited staff member select invitation acceptance instead of Citizen verification", async () => {
    const { fetch, router } = browser("/register?step=verify", (endpoint) => {
      if (endpoint === acceptInvitation) return new Response(null, { status: 204 });
    });
    fireEvent.click(await screen.findByRole("link", { name: "Accept a staff invitation" }));
    expect(await screen.findByRole("heading", { name: "Accept staff invitation." })).toBeVisible();
    expect(router.state.location.search).toMatchObject({ step: "staff-invite" });
    fill("Account ID", uid);
    fill("One-time token", token);
    fillPassword();
    fireEvent.click(screen.getByRole("button", { name: "Accept invitation" }));
    expect(await screen.findByRole("heading", { name: "Invitation accepted." })).toBeVisible();
    expect(calls(fetch, acceptInvitation)).toHaveLength(1);
    const [, options] = calls(fetch, acceptInvitation)[0];
    expect(JSON.parse(options.body)).toEqual({ uid, token, password });
    expect(options.credentials).toBe("include");
    expect(options.headers["X-CSRFToken"]).toBe("mock-csrf");
    expect(calls(fetch, verify)).toHaveLength(0);
    expect(calls(fetch, register)).toHaveLength(0);
    expect(calls(fetch, "auth/login/")).toHaveLength(0);
    expect(screen.getByRole("link", { name: "Go to login" })).toHaveAttribute("href", "/login");
  });

  it("preserves staff invitation mode after removing token query parameters and validates password confirmation", async () => {
    const { fetch, router } = browser(
      `/register?step=staff-invite&uid=${uid}&token=${token}`,
      (endpoint) => {
        if (endpoint === acceptInvitation) return new Response(null, { status: 204 });
      },
    );
    expect(await screen.findByLabelText("Account ID")).toHaveValue(uid);
    await waitFor(() => expect(router.state.location.searchStr).toBe("?step=staff-invite"));
    expect(screen.getByLabelText("One-time token")).toHaveValue(token);
    fill("Password", password);
    fill("Confirm password", "Different-mock-password-31");
    fireEvent.click(screen.getByRole("button", { name: "Accept invitation" }));
    expect(calls(fetch, acceptInvitation)).toHaveLength(0);
    expect(screen.getByLabelText("Confirm password")).toHaveAttribute("aria-invalid", "true");
    fill("Confirm password", password);
    fireEvent.click(screen.getByRole("button", { name: "Accept invitation" }));
    expect(await screen.findByRole("heading", { name: "Invitation accepted." })).toBeVisible();
    expect(calls(fetch, acceptInvitation)).toHaveLength(1);
    expect(JSON.parse(calls(fetch, acceptInvitation)[0][1].body)).toEqual({ uid, token, password });
    expect(calls(fetch, verify)).toHaveLength(0);
  });

  it.each(["invalid", "expired", "already-used"])("offers recovery for an %s token", async () => {
    browser("/register?step=verify", (endpoint) => endpoint === verify && json(invalid, 400));
    await verification();
    expect(await screen.findByText(invalid.token[0])).toBeVisible();
    expect(screen.getByRole("link", { name: "Request a verification email" })).toHaveAttribute(
      "href",
      "/register",
    );
    expect(within(screen.getByRole("main")).getByRole("link", { name: "Log in" })).toHaveAttribute(
      "href",
      "/login",
    );
    expect(screen.queryByRole("heading", { name: "Email verified." })).not.toBeInTheDocument();
  });

  it("verifies, logs in through the session API and restores the Citizen dashboard after reload", async () => {
    let verified = false;
    let session = false;
    const respond = (endpoint, options) => {
      if (endpoint === register) return json(acknowledgement, 202);
      if (endpoint === verify) {
        verified = true;
        return new Response(null, { status: 204 });
      }
      if (endpoint === "auth/login/") {
        expect(verified).toBe(true);
        expect(JSON.parse(options.body)).toEqual({ email, password, remember_me: false });
        session = true;
        return json(citizen);
      }
      if (endpoint === "auth/me/" && session) return json(citizen);
      if (endpoint === "grievances/?page=1" || endpoint === "notifications/")
        return json({ count: 0, results: [], next: null, previous: null });
    };
    const original = browser("/register", respond);
    await registration();
    fireEvent.click(await screen.findByRole("link", { name: "Verify my email" }));
    await verification();
    fireEvent.click(await screen.findByRole("link", { name: "Go to login" }));
    expect(await screen.findByRole("heading", { name: "Welcome back." })).toBeVisible();
    expect(calls(original.fetch, "auth/login/")).toHaveLength(0);
    fill("Email address", email);
    fill("Password", password);
    const login = screen.getByRole("button", { name: "Log in" });
    await waitFor(() => expect(login).toBeEnabled());
    fireEvent.click(login);
    await waitFor(() => expect(original.router.state.location.pathname).toBe("/citizen/dashboard"));
    original.unmount();

    const restored = browser("/citizen/dashboard", respond);
    expect(await screen.findByRole("heading", { name: /Welcome back,/ })).toBeVisible();
    expect(restored.fetch).toHaveBeenCalledWith(
      prefix + "auth/me/",
      expect.objectContaining({ credentials: "include" }),
    );
    expect(calls(restored.fetch, "auth/login/")).toHaveLength(0);
  });
});
