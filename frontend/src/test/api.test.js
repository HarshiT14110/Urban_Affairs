import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { apiPage, apiRequest, onSessionExpired, resetApiSession } from "@/lib/api";

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("shared API client", () => {
  let requests;

  beforeEach(() => {
    resetApiSession();
    requests = vi.fn();
    vi.stubGlobal("fetch", requests);
  });

  afterEach(() => vi.unstubAllGlobals());

  it("fetches CSRF before writes, uses session cookies, and retains JSON validation", async () => {
    const errors = { email: ["Invalid address."] };
    requests
      .mockResolvedValueOnce(json({ csrf_token: "fresh" }))
      .mockResolvedValueOnce(json(errors, 400));
    await expect(
      apiRequest("auth/login/", { method: "POST", body: { email: "x" } }),
    ).rejects.toMatchObject({
      status: 400,
      data: errors,
    });
    expect(requests).toHaveBeenNthCalledWith(
      1,
      "/api/v1/auth/csrf/",
      expect.objectContaining({ credentials: "include" }),
    );
    expect(requests).toHaveBeenNthCalledWith(
      2,
      "/api/v1/auth/login/",
      expect.objectContaining({
        credentials: "include",
        headers: expect.objectContaining({
          "Content-Type": "application/json",
          "X-CSRFToken": "fresh",
        }),
        body: JSON.stringify({ email: "x" }),
      }),
    );
  });

  it("passes FormData directly and accepts an empty successful response", async () => {
    const body = new FormData();
    body.append("file", new File(["evidence"], "evidence.jpg"));
    requests
      .mockResolvedValueOnce(json({ csrf_token: "upload-token" }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    await expect(apiRequest("grievance-evidence/", { method: "POST", body })).resolves.toBeNull();
    expect(requests.mock.calls[1][1]).toMatchObject({
      body,
      headers: { "X-CSRFToken": "upload-token" },
    });
    expect(requests.mock.calls[1][1].headers).not.toHaveProperty("Content-Type");
  });

  it("keeps DRF paging metadata and follows only same-origin API paths", async () => {
    requests.mockResolvedValueOnce(
      json({
        count: 2,
        results: [{ id: 1 }],
        previous: null,
        next: `${window.location.origin}/api/v1/grievances/?page=2`,
      }),
    );
    await expect(apiPage("grievances/")).resolves.toEqual({
      count: 2,
      results: [{ id: 1 }],
      previous: null,
      next: "/api/v1/grievances/?page=2",
    });
    await expect(apiRequest("https://unrelated.example/api/v1/auth/me/")).rejects.toThrow(
      "same-origin",
    );
    expect(requests).toHaveBeenCalledTimes(1);
  });

  it("signals session expiry while preserving permission, CSRF, and state conflicts", async () => {
    const expired = vi.fn();
    const unsubscribe = onSessionExpired(expired);
    try {
      for (const [status, detail, authenticationRequired] of [
        [403, "Authentication credentials were not provided.", true],
        [401, "Session expired.", true],
        [403, "CSRF Failed: CSRF token incorrect.", false],
        [403, "You do not have permission to perform this action.", false],
        [409, "Assignment state changed.", false],
      ]) {
        requests.mockResolvedValueOnce(json({ detail }, status));
        await expect(apiRequest("grievances/")).rejects.toMatchObject({
          status,
          authenticationRequired,
          message: detail,
        });
      }
      expect(expired).toHaveBeenCalledTimes(2);
    } finally {
      unsubscribe();
    }
  });

  it("does not expire a newer session from an older request", async () => {
    const expired = vi.fn();
    const unsubscribe = onSessionExpired(expired);
    try {
      let finish;
      requests.mockReturnValueOnce(
        new Promise((resolve) => {
          finish = resolve;
        }),
      );
      const pending = apiRequest("grievances/");
      resetApiSession();
      finish(json({ detail: "Authentication credentials were not provided." }, 403));
      await expect(pending).rejects.toMatchObject({ status: 403 });
      expect(expired).not.toHaveBeenCalled();
    } finally {
      unsubscribe();
    }
  });

  it.each(["json", "blob"])(
    "discards private %s during an account switch",
    async (responseType) => {
      let finish;
      const body = new Promise((resolve) => {
        finish = resolve;
      });
      const read = vi.fn(() => body);
      requests.mockResolvedValueOnce({
        ok: true,
        status: 200,
        headers: new Headers({ "Content-Type": "application/json" }),
        [responseType]: read,
      });
      const pending = apiRequest("grievances/", { responseType });
      await vi.waitFor(() => expect(read).toHaveBeenCalled());
      expect(requests.mock.calls[0][1].cache).toBe("no-store");
      resetApiSession();
      finish(responseType === "blob" ? new Blob(["private"]) : { detail: "private" });
      await expect(pending).rejects.toMatchObject({ status: 409 });
    },
  );

  it("does not forward server exception details to forms", async () => {
    requests.mockResolvedValueOnce(
      json({ detail: "internal traceback", email: ["internal error"] }, 500),
    );
    await expect(apiRequest("auth/me/")).rejects.toMatchObject({
      status: 500,
      message: "Request failed (500).",
      data: null,
    });
  });

  it("does not send a queued write under a different account", async () => {
    let finish;
    requests.mockReturnValueOnce(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    const pending = apiRequest("grievances/", { method: "POST", body: { title: "Draft" } });
    resetApiSession();
    finish(json({ csrf_token: "previous-session" }));
    await expect(pending).rejects.toMatchObject({ status: 409 });
    expect(requests).toHaveBeenCalledTimes(1);
  });
});
