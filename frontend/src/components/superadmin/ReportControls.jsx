import { TextField } from "@/components/forms/TextField";

export function DateFilters({ filters, change }) {
  return (
    <>
      <TextField
        id="start"
        label="From (UTC)"
        type="date"
        max={filters.end || undefined}
        value={filters.start}
        onChange={(e) => change({ start: e.target.value })}
      />
      <TextField
        id="end"
        label="To (UTC)"
        type="date"
        min={filters.start || undefined}
        value={filters.end}
        onChange={(e) => change({ end: e.target.value })}
      />
    </>
  );
}

export function ReportTable({ headers, children }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[36rem] text-left text-sm">
        <thead className="border-b border-border text-xs uppercase tracking-wider text-muted-foreground">
          <tr>
            {headers.map((h) => (
              <th key={h} className="px-4 py-3 font-semibold">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-border [&_td]:px-4 [&_td]:py-3">{children}</tbody>
      </table>
    </div>
  );
}
