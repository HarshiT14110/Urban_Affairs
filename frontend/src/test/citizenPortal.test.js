import { describe, expect, it } from "vitest";
import { findPossibleDuplicates, nextGrievanceId } from "@/data/citizenPortal";

describe("citizen portal demo rules", () => {
  it("generates the next reference in the UA-2026-00001 format", () => {
    expect(nextGrievanceId([{ id: "UA-2026-00045" }, { id: "UA-2026-MUM-00412" }])).toBe(
      "UA-2026-00046",
    );
    expect(nextGrievanceId([])).toBe("UA-2026-00001");
  });

  it("suggests open grievances with the same category and city as possible duplicates", () => {
    const own = [
      {
        id: "UA-2026-00001",
        category: "water",
        city: "Pune",
        status: "Pending",
        title: "Leak",
        locality: "Kothrud",
      },
      {
        id: "UA-2026-00002",
        category: "water",
        city: "Pune",
        status: "Resolved",
        title: "Old leak",
        locality: "Baner",
      },
    ];
    const ids = findPossibleDuplicates({ category: "water", city: "Pune" }, own).map((m) => m.id);
    expect(ids).toContain("UA-2026-00001");
    expect(ids).not.toContain("UA-2026-00002");
    expect(findPossibleDuplicates({ category: "other", city: "Pune" }, own)).toEqual([]);
  });
});
