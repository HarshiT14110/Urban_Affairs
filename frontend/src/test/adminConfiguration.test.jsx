import { QueryClient } from "@tanstack/react-query";
import { createMemoryHistory, createRouter, RouterProvider } from "@tanstack/react-router";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { routeTree } from "@/routeTree.gen";

const root = "/api/v1/";
const config = "admin/grievance-config/";
const region = { id: 1, code: "test-state", name: "Test State", kind: "state", is_active: true };
const authority = {
  id: 2,
  name: "Test Council",
  code: "test-council",
  region: 1,
  locality_code: "test-locality",
  authority_code: "council",
  is_active: true,
};
const second = {
  ...authority,
  id: 3,
  code: "test-board",
  authority_code: "board",
  name: "Test Board",
};
const national = {
  id: 4,
  name: "National category",
  code: "national-test",
  jurisdiction: null,
  parent: null,
  is_active: true,
};
const department = {
  id: 5,
  name: "Test department",
  code: "test-dept",
  jurisdiction: 2,
  description: "",
  is_active: true,
};
const hub = { id: 6, name: "Hub", code: "test-hub", rank: 0, jurisdiction: 2, is_active: true };
const block = {
  id: 7,
  name: "Block",
  code: "test-block",
  rank: 1,
  jurisdiction: 2,
  is_active: true,
};
const area = {
  id: 8,
  name: "Root area",
  code: "test-root",
  jurisdiction: 2,
  kind: 6,
  parent: null,
  area_type: "custom",
  is_active: true,
};
const route = {
  id: 9,
  jurisdiction: 2,
  category: 4,
  service_area: 8,
  department: 5,
  is_active: true,
};

function json(value, status = 200) {
  return new Response(JSON.stringify(value), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

const page = (results, next = null) =>
  json({ results, count: results.length, next, previous: null });

function open(path, initial = {}, override) {
  const data = structuredClone(initial);
  const writes = [];
  let id = 20;
  const fetch = vi.fn(async (url, options) => {
    const request = new URL(url, window.location.origin);
    const path = request.pathname.slice(root.length);
    if (path === "auth/me/")
      return json({
        id: 1,
        email: "admin@example.test",
        first_name: "Test",
        last_name: "Administrator",
        role: "administrator",
      });
    if (path === "auth/csrf/") return json({ csrf_token: "csrf-test" });
    const key = path.replace(config, "").split("/")[0];
    const rows = (data[key] ??= []);
    const target = path.match(/\/(\d+)\/$/)?.[1];
    const row = rows.find((entry) => entry.id === Number(target));
    if (options.method === "GET") {
      const custom = override?.(path, options, request);
      if (custom) return custom;
      const scope = request.searchParams.get("jurisdiction");
      return target
        ? json(row)
        : page(scope ? rows.filter((entry) => entry.jurisdiction === Number(scope)) : rows);
    }
    const body = JSON.parse(options.body);
    writes.push({ path, body, method: options.method, csrf: options.headers["X-CSRFToken"] });
    const custom = override?.(path, options, request, body);
    if (custom) return custom;
    if (options.method === "POST") {
      const created = { id: id++, ...body };
      rows.push(created);
      return json(created, 201);
    }
    Object.assign(row, body);
    return json(row);
  });
  vi.stubGlobal("fetch", fetch);
  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: [path] }),
    context: { queryClient: new QueryClient() },
  });
  render(<RouterProvider router={router} />);
  return { router, writes, fetch };
}

async function dialog(name) {
  fireEvent.click(await screen.findByRole("button", { name, exact: true }));
  return within(await screen.findByRole("dialog"));
}
const fill = (form, label, value) =>
  fireEvent.change(form.getByLabelText(label), { target: { value } });
const save = (form) => fireEvent.click(form.getByRole("button", { name: "Save" }));
const chooseAuthority = async () => {
  expect(
    await screen.findByRole("option", {
      name: "Test State · Test Council (test-locality / council)",
    }),
  ).toBeInTheDocument();
  fill(screen, "Operating jurisdiction", "2");
};
const portal = "/super-admin";

describe("Administrator configuration integration", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("shows loading, retries a failed collection, and renders a genuine empty state", async () => {
    let finish;
    let visits = 0;
    open(`${portal}/settings`, {}, (path) => {
      if (path === `${config}regions/` && ++visits === 1)
        return new Promise((resolve) => {
          finish = resolve;
        });
    });
    expect(await screen.findByText("Loading regions…")).toBeVisible();
    await act(async () => finish(json({ detail: "API unavailable." }, 503)));
    expect(await screen.findByText(/Could not load regions/)).toBeVisible();
    expect(screen.queryByRole("button", { name: "Add region" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Retry regions" }));
    expect(await screen.findByRole("button", { name: "Add region" })).toBeVisible();
    expect(screen.getAllByText("No records configured.").length).toBeGreaterThan(0);
  });

  it("uses session CSRF, shows API validation and edits only mutable region fields", async () => {
    const { writes } = open(`${portal}/settings`, {}, (path, options, _request, body) => {
      if (path === `${config}regions/` && options.method === "POST" && body.code === "duplicate")
        return json({ code: ["This code is already in use."] }, 400);
    });
    const form = await dialog("Add region");
    const name = form.getByLabelText("Name");
    name.focus();
    fill(form, "Name", "Test Territory");
    expect(name).toHaveFocus();
    fill(form, "Code", "duplicate");
    fill(form, "Region type", "union_territory");
    save(form);
    expect(await form.findByText("This code is already in use.")).toBeVisible();
    expect(form.getByLabelText("Code")).toHaveAttribute("aria-invalid", "true");
    fill(form, "Code", "test-ut");
    save(form);
    expect(await screen.findByText("Record created.")).toBeVisible();
    const editor = await dialog("Edit region Test Territory");
    expect(editor.getByLabelText("Code")).toBeDisabled();
    expect(editor.getByLabelText("Region type")).toBeDisabled();
    fill(editor, "Name", "Updated Territory");
    save(editor);
    expect(await screen.findByText("Updated Territory")).toBeVisible();
    expect(writes.slice(1)).toEqual([
      {
        path: `${config}regions/`,
        method: "POST",
        csrf: "csrf-test",
        body: {
          name: "Test Territory",
          code: "test-ut",
          kind: "union_territory",
          is_active: true,
        },
      },
      {
        path: `${config}regions/20/`,
        method: "PATCH",
        csrf: "csrf-test",
        body: { name: "Updated Territory" },
      },
    ]);
  });

  it("creates a jurisdiction, a local category and its availability using real scope IDs", async () => {
    const { writes } = open(`${portal}/settings`, { regions: [region], categories: [national] });
    const scope = await dialog("Add jurisdiction");
    fill(scope, "Name", authority.name);
    fill(scope, "Code", authority.code);
    fill(scope, "Region", "1");
    fill(scope, "Locality code", authority.locality_code);
    fill(scope, "Authority code", authority.authority_code);
    save(scope);
    expect(
      await screen.findByRole("option", { name: /Test State · Test Council/ }),
    ).toBeInTheDocument();
    fill(screen, "Operating jurisdiction", "20");
    const category = await dialog("Add category");
    expect(category.getByText(/Test State · Test Council/, { selector: "p" })).toBeVisible();
    fill(category, "Name", "Local category");
    fill(category, "Code", "local-test");
    fill(category, "Parent category", "4");
    save(category);
    expect(await screen.findByText("Local category")).toBeVisible();
    const availability = await dialog("Add category availability");
    fill(availability, "Category", "21");
    fill(availability, "Location requirement", "area");
    fireEvent.click(availability.getByLabelText("Evidence required"));
    save(availability);
    expect(await screen.findByText("Required")).toBeVisible();
    expect(writes.map(({ path, body }) => [path, body])).toEqual([
      [
        `${config}jurisdictions/`,
        {
          name: authority.name,
          code: authority.code,
          region: 1,
          locality_code: authority.locality_code,
          authority_code: authority.authority_code,
          is_active: true,
        },
      ],
      [
        `${config}categories/`,
        {
          name: "Local category",
          code: "local-test",
          jurisdiction: 20,
          parent: 4,
          is_active: true,
        },
      ],
      [
        `${config}category-availability/`,
        {
          jurisdiction: 20,
          category: 21,
          location_requirement: "area",
          requires_evidence: true,
          priority: "",
          is_active: true,
        },
      ],
    ]);
  });

  it("creates configured area kinds, append-only parent rules and scoped areas, then edits them", async () => {
    const foreign = { ...hub, id: 10, name: "Foreign kind", jurisdiction: 3 };
    const { writes } = open(`${portal}/service-areas`, {
      regions: [region],
      jurisdictions: [authority, second],
      "service-area-types": [hub, foreign],
      "service-areas": [area],
    });
    await chooseAuthority();
    const kind = await dialog("Add service-area kind");
    fill(kind, "Name", block.name);
    fill(kind, "Code", block.code);
    fill(kind, "Rank", "1");
    save(kind);
    expect(await screen.findByText("Block")).toBeVisible();
    const rule = await dialog("Add parent rule");
    fill(rule, "Child kind", "20");
    expect(rule.queryByRole("option", { name: "Foreign kind" })).not.toBeInTheDocument();
    fill(rule, "Parent kind", "6");
    save(rule);
    const parentRules = within(
      screen.getByRole("heading", { name: "Service-area parent rules" }).closest("section"),
    );
    expect(await parentRules.findByText("Record created.")).toBeVisible();
    const serviceArea = await dialog("Add service area");
    fill(serviceArea, "Name", "Test child area");
    fill(serviceArea, "Code", "test-child");
    fill(serviceArea, "Configured kind", "20");
    await serviceArea.findByRole("option", { name: "Root area (test-root)" });
    fill(serviceArea, "Parent service area", "8");
    save(serviceArea);
    expect(await screen.findByText("Test child area")).toBeVisible();
    const editor = await dialog("Edit service area Test child area");
    fill(editor, "Name", "Edited child area");
    save(editor);
    expect(await screen.findByText("Edited child area")).toBeVisible();
    expect(writes.map(({ path, body }) => [path, body])).toEqual([
      [
        `${config}service-area-types/`,
        { jurisdiction: 2, name: block.name, code: block.code, rank: 1, is_active: true },
      ],
      [`${config}service-area-parent-rules/`, { child_kind: 20, parent_kind: 6 }],
      [
        "service-areas/",
        {
          jurisdiction: 2,
          name: "Test child area",
          code: "test-child",
          area_type: "custom",
          kind: 20,
          parent: 8,
          is_active: true,
        },
      ],
      ["service-areas/22/", { name: "Edited child area" }],
    ]);
  });

  it("paginates scoped departments and edits the linked detail without changing its jurisdiction", async () => {
    const { fetch, writes } = open(
      `${portal}/departments`,
      {
        regions: [region],
        jurisdictions: [authority, second],
        departments: [department],
      },
      (path, options, request) => {
        if (
          path === "departments/" &&
          options.method === "GET" &&
          request.searchParams.get("jurisdiction") === "2" &&
          !request.searchParams.get("page")
        )
          return page([], `${root}departments/?jurisdiction=2&page=2`);
      },
    );
    await chooseAuthority();
    expect(await screen.findByRole("link", { name: department.name })).toBeVisible();
    expect(fetch.mock.calls.some(([url]) => url.endsWith("?jurisdiction=2&page=2"))).toBe(true);
    const create = await dialog("Create department");
    expect(create.getByLabelText("Operating jurisdiction")).toBeDisabled();
    fill(create, "Department name", "New department");
    fill(create, "Code", "new-dept");
    save(create);
    fireEvent.click(await screen.findByRole("link", { name: "New department" }));
    const edit = await dialog("Edit department");
    expect(edit.getByLabelText("Operating jurisdiction")).toBeDisabled();
    fireEvent.click(edit.getByLabelText("Active"));
    save(edit);
    expect(await screen.findByText("Inactive", { exact: true })).toBeVisible();
    expect(writes.map(({ path, body }) => [path, body])).toEqual([
      [
        "departments/",
        {
          name: "New department",
          code: "new-dept",
          jurisdiction: 2,
          description: "",
          is_active: true,
        },
      ],
      ["departments/20/", { is_active: false }],
    ]);
  });

  it("creates an authority-scoped route and edits a route-based SLA in minutes", async () => {
    const { writes } = open(`${portal}/sla-settings`, {
      regions: [region],
      jurisdictions: [authority, second],
      categories: [national],
      "service-areas": [area, { ...area, id: 19, jurisdiction: 3, name: "Other area" }],
      departments: [department],
      "routing-rules": [{ ...route, jurisdiction: 3 }],
    });
    await chooseAuthority();
    const rule = await dialog("Add routing rule");
    expect(rule.queryByRole("option", { name: /Other area/ })).not.toBeInTheDocument();
    fill(rule, "Category", "4");
    fill(rule, "Service area", "8");
    fill(rule, "Department", "5");
    save(rule);
    const policy = await dialog("Add SLA policy");
    fill(policy, "Routing rule", "20");
    fill(policy, "First response (minutes)", "0");
    fill(policy, "Resolution (minutes)", "120");
    save(policy);
    expect(await policy.findByText("Enter a whole number of at least 1.")).toBeVisible();
    expect(writes).toHaveLength(1);
    fill(policy, "First response (minutes)", "30");
    save(policy);
    const editor = await dialog("Edit SLA policy #21");
    expect(editor.getByLabelText("Routing rule")).toBeDisabled();
    fill(editor, "Resolution (minutes)", "150");
    save(editor);
    expect(await screen.findByText("150", { exact: true })).toBeVisible();
    expect(writes.map(({ path, body }) => [path, body])).toEqual([
      [
        `${config}routing-rules/`,
        { jurisdiction: 2, category: 4, service_area: 8, department: 5, is_active: true },
      ],
      [
        `${config}sla-policies/`,
        { routing_rule: 20, response_minutes: 30, resolution_minutes: 120, is_active: true },
      ],
      [`${config}sla-policies/21/`, { resolution_minutes: 150 }],
    ]);
  });
});
