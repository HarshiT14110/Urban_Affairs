const API_BASE = "/api/v1/";
const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS", "TRACE"]);
const MISSING_CREDENTIALS = "Authentication credentials were not provided.";
const expiryListeners = new Set();
let csrfRequest;
let sessionVersion = 0;

export class ApiError extends Error {
  constructor(status, data) {
    if (status >= 500) data = null;
    const detail = typeof data?.detail === "string" ? data.detail : null;
    const formError = Array.isArray(data?.non_field_errors) ? data.non_field_errors[0] : null;
    super(
      detail ??
        formError ??
        {
          401: "Please sign in to continue.",
          403: "You do not have permission to perform this action.",
          409: "This record changed. Refresh it before trying again.",
        }[status] ??
        `Request failed (${status}).`,
    );
    this.name = "ApiError";
    this.status = status;
    this.data = data;
    this.authenticationRequired =
      status === 401 || (status === 403 && detail === MISSING_CREDENTIALS);
  }
}

function apiPath(path) {
  const resolved = new URL(path, new URL(API_BASE, window.location.origin));
  if (resolved.origin !== window.location.origin || !resolved.pathname.startsWith(API_BASE)) {
    throw new TypeError("Use a same-origin /api/v1/ URL.");
  }
  return resolved.pathname + resolved.search;
}

export function onSessionExpired(listener) {
  expiryListeners.add(listener);
  return () => expiryListeners.delete(listener);
}

export function resetApiSession() {
  sessionVersion += 1;
  csrfRequest = undefined;
}

export function fetchCsrfToken() {
  // Share only an in-flight request. The next write reads the current Django cookie again.
  if (!csrfRequest) {
    const request = apiRequest("auth/csrf/", { cache: "no-store", notifyExpiry: false })
      .then(({ csrf_token: token } = {}) => {
        if (typeof token !== "string" || !token) throw new Error("Could not obtain a CSRF token.");
        return token;
      })
      .finally(() => {
        if (csrfRequest === request) csrfRequest = undefined;
      });
    csrfRequest = request;
  }
  return csrfRequest;
}

export async function apiRequest(
  path,
  { method = "GET", body, signal, cache, notifyExpiry = true, responseType = "json" } = {},
) {
  const url = apiPath(path);
  const version = sessionVersion;
  function requireCurrentSession() {
    if (version !== sessionVersion) {
      throw new ApiError(409, {
        detail: "Your session changed. Review this action before retrying.",
      });
    }
  }
  const verb = method.toUpperCase();
  const headers = { Accept: responseType === "blob" ? "*/*" : "application/json" };
  let requestBody = body;
  if (body !== undefined && !(body instanceof FormData)) {
    headers["Content-Type"] = "application/json";
    requestBody = JSON.stringify(body);
  }
  if (!SAFE_METHODS.has(verb)) {
    headers["X-CSRFToken"] = await fetchCsrfToken();
    requireCurrentSession();
  }

  const response = await fetch(url, {
    method: verb,
    headers,
    body: requestBody,
    signal,
    cache: cache ?? "no-store",
    credentials: "include",
    redirect: "error",
  });
  if (response.ok) requireCurrentSession();
  if (response.status === 204) return null;
  if (response.status === 202 && responseType === "empty") return null;
  if (response.ok && responseType === "blob") {
    const blob = await response.blob();
    requireCurrentSession();
    return blob;
  }

  const isJson = /\b(?:json|[^;\s]+\+json)\b/i.test(response.headers.get("Content-Type") ?? "");
  const data = isJson ? await response.json().catch(() => null) : null;
  if (!response.ok) {
    const error = new ApiError(response.status, version === sessionVersion ? data : null);
    if (error.authenticationRequired && notifyExpiry && version === sessionVersion) {
      expiryListeners.forEach((listener) => listener());
    }
    throw error;
  }
  requireCurrentSession();
  if (!isJson || data === null)
    throw new Error("The server did not return the expected API response.");
  return data;
}

export async function apiPage(path, options) {
  const page = await apiRequest(path, options);
  if (!Array.isArray(page?.results) || !Number.isInteger(page.count)) {
    throw new TypeError("The server did not return a paginated result.");
  }
  return {
    ...page,
    next: page.next ? apiPath(page.next) : null,
    previous: page.previous ? apiPath(page.previous) : null,
  };
}
