import { QueryClient } from "@tanstack/react-query";
import { createMemoryHistory, createRouter, RouterProvider } from "@tanstack/react-router";
import { render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { routeTree } from "@/routeTree.gen";

afterEach(() => vi.unstubAllGlobals());

it.each(["/explore-issues?city=Pune", "/issues/sample-grievance"])(
  "shows an honest public unavailable state without requesting private grievances at %s",
  async (path) => {
    const fetch = vi.fn(async (url) => {
      if (url !== "/api/v1/auth/me/") throw new Error("Unexpected private data request");
      return new Response(
        JSON.stringify({ detail: "Authentication credentials were not provided." }),
        {
          status: 403,
          headers: { "Content-Type": "application/json" },
        },
      );
    });
    vi.stubGlobal("fetch", fetch);
    const router = createRouter({
      routeTree,
      history: createMemoryHistory({ initialEntries: [path] }),
      context: { queryClient: new QueryClient() },
    });
    render(<RouterProvider router={router} />);
    expect(
      await screen.findByText("Public grievance browsing is currently unavailable."),
    ).toBeVisible();
    expect(screen.getByRole("link", { name: "My grievances" })).toHaveAttribute(
      "href",
      "/citizen/grievances",
    );
    expect(
      screen.queryByText(/Assigned to field team|Resolution rate|Registered citizens/),
    ).toBeNull();
    expect(fetch.mock.calls.every(([url]) => url === "/api/v1/auth/me/")).toBe(true);
  },
);
