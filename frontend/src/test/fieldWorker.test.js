import { describe, expect, it } from "vitest";
import {
  WORKER_TASKS,
  canDo,
  deadlineState,
  emptyDraft,
  validateResolution,
} from "@/data/fieldWorker";

const byId = (id) => WORKER_TASKS.find((t) => t.id === id);

describe("field worker demo rules", () => {
  it("never lets a worker verify their own resolution", () => {
    for (const t of WORKER_TASKS) expect(canDo(t, "verify")).toBe(false);
    expect(canDo(byId("FT-3101"), "submit")).toBe(false); // already submitted
  });

  it("only allows accept/reject on new assignments and submit while in progress", () => {
    expect(canDo(byId("FT-3108"), "accept")).toBe(true);
    expect(canDo(byId("FT-3108"), "decline")).toBe(true);
    expect(canDo(byId("FT-3105"), "accept")).toBe(false);
    expect(canDo(byId("FT-3102"), "submit")).toBe(true);
    expect(canDo(byId("FT-3098"), "submit")).toBe(false); // must resume after rework first
    expect(canDo(byId("FT-3098"), "resume")).toBe(true);
  });

  it("requires an after photo and work details before submission", () => {
    expect(Object.keys(validateResolution(emptyDraft()))).toEqual([
      "afterPhotos",
      "workPerformed",
      "resolution",
      "completionDate",
    ]);
    const ok = {
      ...emptyDraft(),
      afterPhotos: [{ url: "x", name: "a.jpg" }],
      workPerformed: "Cleared the drain",
      resolution: "Water flows again",
      completionDate: "2026-12-01",
    };
    expect(validateResolution(ok)).toEqual({});
  });

  it("flags deadlines against the demo clock", () => {
    expect(deadlineState(byId("FT-3102"))).toBe("overdue");
    expect(deadlineState(byId("FT-3107"))).toBe("approaching");
    expect(deadlineState(byId("FT-3108"))).toBe("on_track");
    expect(deadlineState(byId("FT-3094"))).toBe("done");
  });
});
