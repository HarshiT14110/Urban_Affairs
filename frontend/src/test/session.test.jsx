import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, createRouter, RouterProvider } from "@tanstack/react-router";
import { act, fireEvent, render, renderHook, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AuthProvider, useAuth } from "@/auth/AuthContext";
import { InvalidProfileError, normalizeProfile, portalDestination, ROLES } from "@/auth/roles";
import { apiRequest, resetApiSession } from "@/lib/api";
import { routeTree } from "@/routeTree.gen";

const citizen = {
  id: 1,
  first_name: "Citizen",
  last_name: "Account",
  email: "citizen@example.test",
  role: "citizen",
};
const officer = {
  id: 2,
  first_name: "",
  last_name: "",
  email: "officer@example.test",
  role: "officer",
};

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function sessionHook() {
  const queryClient = new QueryClient();
  const hook = renderHook(() => useAuth(), {
    wrapper: ({ children }) => (
      <QueryClientProvider client={queryClient}>
        <AuthProvider>{children}</AuthProvider>
      </QueryClientProvider>
    ),
  });
  return { ...hook, queryClient };
}

describe("session authentication", () => {
  let requests;

  beforeEach(() => {
    resetApiSession();
    requests = vi.fn();
    vi.stubGlobal("fetch", requests);
  });

  afterEach(() => vi.unstubAllGlobals());

  it("restores the backend profile and removes old demo storage", async () => {
    localStorage.setItem("ua_demo_session", "legacy");
    sessionStorage.setItem("ua_demo_session", "legacy");
    requests.mockResolvedValueOnce(json(citizen));
    const { result } = sessionHook();
    await waitFor(() =>
      expect(result.current.user).toEqual({ ...citizen, name: "Citizen Account" }),
    );
    expect(localStorage.getItem("ua_demo_session")).toBeNull();
    expect(sessionStorage.getItem("ua_demo_session")).toBeNull();
    expect(requests).toHaveBeenCalledWith(
      "/api/v1/auth/me/",
      expect.objectContaining({ credentials: "include" }),
    );
  });

  it("uses remember_me, refreshes CSRF after login, and clears account data on switch and logout", async () => {
    requests.mockResolvedValueOnce(json(citizen));
    const { result, queryClient } = sessionHook();
    await waitFor(() => expect(result.current.ready).toBe(true));
    queryClient.setQueryData(["citizen", "private"], [1]);
    requests
      .mockResolvedValueOnce(json({ csrf_token: "before" }))
      .mockResolvedValueOnce(json(officer))
      .mockResolvedValueOnce(json({ csrf_token: "rotated" }));
    await act(async () => {
      await result.current.signIn({
        email: officer.email,
        password: "example-password",
        remember_me: true,
      });
    });
    expect(result.current.user).toEqual({ ...officer, name: officer.email });
    expect(queryClient.getQueryData(["citizen", "private"])).toBeUndefined();
    expect(requests.mock.calls.slice(1, 4).map(([url]) => url)).toEqual([
      "/api/v1/auth/csrf/",
      "/api/v1/auth/login/",
      "/api/v1/auth/csrf/",
    ]);
    expect(JSON.parse(requests.mock.calls[2][1].body)).toMatchObject({ remember_me: true });
    expect(requests.mock.calls[2][1].headers["X-CSRFToken"]).toBe("before");
    queryClient.setQueryData(["officer", "private"], [2]);
    requests
      .mockResolvedValueOnce(json({ csrf_token: "rotated" }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    await act(async () => expect(await result.current.signOut()).toBe(true));
    expect(result.current.user).toBeNull();
    expect(queryClient.getQueryData(["officer", "private"])).toBeUndefined();
    expect(requests.mock.calls[5][1].headers["X-CSRFToken"]).toBe("rotated");
  });

  it("keeps the current session on a permission denial and clears it when DRF reports expiry", async () => {
    requests.mockResolvedValueOnce(json(citizen));
    const { result, queryClient } = sessionHook();
    await waitFor(() => expect(result.current.user?.id).toBe(citizen.id));
    queryClient.setQueryData(["private"], true);
    requests.mockResolvedValueOnce(json({ detail: "Permission denied." }, 403));
    await act(async () => expect(apiRequest("staff/")).rejects.toMatchObject({ status: 403 }));
    expect(result.current.user?.id).toBe(citizen.id);
    requests.mockResolvedValueOnce(
      json({ detail: "Authentication credentials were not provided." }, 403),
    );
    await act(async () => expect(apiRequest("grievances/")).rejects.toMatchObject({ status: 403 }));
    expect(result.current.user).toBeNull();
    expect(queryClient.getQueryData(["private"])).toBeUndefined();
  });

  it("discards the previous profile and cache if the new session has an unsupported role", async () => {
    requests.mockResolvedValueOnce(json(citizen));
    const { result, queryClient } = sessionHook();
    await waitFor(() => expect(result.current.user?.id).toBe(citizen.id));
    queryClient.setQueryData(["private"], true);
    requests.mockResolvedValueOnce(json({ ...citizen, role: "super_admin" }));
    await act(async () => result.current.refreshSession());
    expect(result.current.user).toBeNull();
    expect(result.current.sessionError).toBe("Your account has no supported portal role.");
    expect(queryClient.getQueryData(["private"])).toBeUndefined();
  });

  it("maps precisely the four backend roles and confines post-login redirects", () => {
    expect(Object.keys(ROLES)).toEqual(["citizen", "officer", "field_worker", "administrator"]);
    expect(portalDestination("citizen")).toBe("/citizen/dashboard");
    expect(portalDestination("officer")).toBe("/officer/dashboard");
    expect(portalDestination("field_worker")).toBe("/field-worker/dashboard");
    expect(portalDestination("administrator")).toBe("/super-admin/dashboard");
    expect(portalDestination("citizen", "/citizen/grievances?status=open#list")).toBe(
      "/citizen/grievances?status=open#list",
    );
    expect(portalDestination("citizen", "/citizen/../officer/dashboard")).toBe(
      "/citizen/dashboard",
    );
    expect(portalDestination("citizen", "//unrelated.example/citizen/report")).toBe(
      "/citizen/dashboard",
    );
    expect(() => normalizeProfile({ ...citizen, role: "super_admin", is_superuser: true })).toThrow(
      InvalidProfileError,
    );
    expect(normalizeProfile({ ...citizen, is_superuser: true }).role).toBe("citizen");
  });

  it("submits the existing login form and opens the Officer portal instead of another role's redirect", async () => {
    requests
      .mockResolvedValueOnce(json({ detail: "Authentication credentials were not provided." }, 403))
      .mockResolvedValueOnce(json({ csrf_token: "before" }))
      .mockResolvedValueOnce(json(officer))
      .mockResolvedValueOnce(json({ csrf_token: "rotated" }));
    const router = createRouter({
      routeTree,
      history: createMemoryHistory({ initialEntries: ["/login?redirect=%2Fcitizen%2Freport"] }),
      context: { queryClient: new QueryClient() },
    });
    render(<RouterProvider router={router} />);
    const button = await screen.findByRole("button", { name: "Log in" });
    await waitFor(() => expect(button).toBeEnabled());
    fireEvent.change(screen.getByLabelText("Email address"), { target: { value: officer.email } });
    fireEvent.change(screen.getByLabelText("Password", { exact: true }), {
      target: { value: "example-password" },
    });
    fireEvent.click(button);
    await waitFor(() => expect(router.state.location.pathname).toBe("/officer/dashboard"));
    expect(requests.mock.calls[2][0]).toBe("/api/v1/auth/login/");
  });
});
