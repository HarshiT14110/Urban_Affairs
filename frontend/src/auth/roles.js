export const ROLES = {
  citizen: { label: "Citizen", home: "/citizen/dashboard" },
  officer: { label: "Department Officer", home: "/officer/dashboard" },
  field_worker: { label: "Field Worker", home: "/field-worker/dashboard" },
  administrator: { label: "Administrator", home: "/super-admin/dashboard" },
};

export class InvalidProfileError extends Error {}

export function displayName(profile) {
  const name = [profile?.first_name, profile?.last_name]
    .filter((part) => typeof part === "string")
    .map((part) => part.trim())
    .filter(Boolean)
    .join(" ");
  return name || profile?.email || "";
}

export function normalizeProfile(profile) {
  if (!profile || !Object.hasOwn(ROLES, profile.role)) {
    throw new InvalidProfileError("Your account has no supported portal role.");
  }
  if (!Number.isInteger(profile.id) || typeof profile.email !== "string" || !profile.email) {
    throw new InvalidProfileError("The server did not return a valid account profile.");
  }
  const { id, email, role, first_name, last_name } = profile;
  return { id, email, role, first_name, last_name, name: displayName(profile) };
}

export function portalDestination(role, redirect) {
  const { home } = ROLES[role];
  if (!redirect?.startsWith("/") || redirect.startsWith("//") || redirect.includes("\\")) {
    return home;
  }
  const destination = new URL(redirect, window.location.origin);
  const portal = home.slice(0, home.lastIndexOf("/"));
  if (
    destination.origin !== window.location.origin ||
    (destination.pathname !== portal && !destination.pathname.startsWith(`${portal}/`))
  ) {
    return home;
  }
  return destination.pathname + destination.search + destination.hash;
}
