import { cn } from "@/lib/utils";
import { inputClass } from "@/components/forms/TextField";
import { PORTAL_CATEGORIES } from "@/data/citizenPortal";
import { PRIORITIES } from "@/data/staffPortal";

// Filter bar shared by Assigned Tasks and Work History. `fields` picks which controls to show.
export function TaskFilters({ filters, setFilter, tabs, counts, statuses, fields }) {
  const select = (id, label, options, allLabel) => (
    <div key={id}>
      <label htmlFor={id} className="eyebrow mb-1 block text-[0.7rem] text-muted-foreground">
        {label}
      </label>
      <select
        id={id}
        value={filters[id]}
        onChange={(e) => setFilter({ [id]: e.target.value })}
        className={inputClass(false)}
      >
        {allLabel && <option value="all">{allLabel}</option>}
        {options.map(([value, name]) => (
          <option key={value} value={value}>
            {name}
          </option>
        ))}
      </select>
    </div>
  );
  const date = (id, label) => (
    <div key={id}>
      <label htmlFor={id} className="eyebrow mb-1 block text-[0.7rem] text-muted-foreground">
        {label}
      </label>
      <input
        id={id}
        type="date"
        value={filters[id]}
        onChange={(e) => setFilter({ [id]: e.target.value })}
        className={inputClass(false)}
      />
    </div>
  );
  const controls = {
    category: () =>
      select(
        "category",
        "Category",
        PORTAL_CATEGORIES.map((c) => [c.slug, c.name]),
        "All categories",
      ),
    priority: () =>
      select(
        "priority",
        "Priority",
        PRIORITIES.map((p) => [p, p]),
        "All priorities",
      ),
    status: () =>
      select(
        "status",
        "Status",
        statuses.map((s) => [s, s]),
        "All statuses",
      ),
    sort: () =>
      select("sort", "Sort by", [
        ["deadline", "Deadline: soonest"],
        ["deadline_desc", "Deadline: latest"],
        ["priority", "Highest priority"],
        ["newest", "Newest assignment"],
      ]),
    from: () => date("from", "Assigned from"),
    to: () => date("to", "Assigned to"),
  };
  return (
    <div className="mb-5 space-y-4">
      {tabs && (
        <div
          className="flex gap-1 overflow-x-auto border-b border-border"
          role="tablist"
          aria-label="Task categories"
        >
          {tabs.map((tab) => (
            <button
              key={tab}
              type="button"
              role="tab"
              aria-selected={filters.tab === tab}
              onClick={() => setFilter({ tab })}
              className={cn(
                "-mb-px shrink-0 border-b-2 px-3 py-3 text-sm font-semibold",
                filters.tab === tab
                  ? "border-charcoal"
                  : "border-transparent text-charcoal/60 hover:text-charcoal",
              )}
            >
              {tab} <span className="ml-1 text-xs text-muted-foreground">{counts[tab]}</span>
            </button>
          ))}
        </div>
      )}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <div className="sm:col-span-2 lg:col-span-1">
          <label htmlFor="q" className="eyebrow mb-1 block text-[0.7rem] text-muted-foreground">
            Search
          </label>
          <input
            id="q"
            type="search"
            value={filters.q}
            placeholder="Grievance ID or title"
            onChange={(e) => setFilter({ q: e.target.value })}
            className={inputClass(false)}
          />
        </div>
        {fields.map((f) => controls[f]())}
      </div>
    </div>
  );
}
