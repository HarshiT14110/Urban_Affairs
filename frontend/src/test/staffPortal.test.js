import { describe, expect, it } from "vitest";
import { slaState, remainingLabel } from "@/data/staffPortal";
import { PERMISSIONS } from "@/components/staff/StaffPortalContext";

const withSla = (deadline, extra = {}) => ({
  status: "Assigned",
  sla: { start: "2026-11-25T00:00:00", targetHours: 72, deadline, escalation: null },
  ...extra,
});

describe("staff portal demo rules", () => {
  it("classifies SLA state against the demo clock (1 Dec 2026, 2 pm)", () => {
    expect(slaState(withSla("2026-12-05T14:00:00"))).toBe("within");
    expect(slaState(withSla("2026-12-02T08:00:00"))).toBe("approaching");
    expect(slaState(withSla("2026-11-30T14:00:00"))).toBe("breached");
    expect(
      slaState(
        withSla("2026-11-30T14:00:00", {
          sla: { deadline: "2026-11-30T14:00:00", targetHours: 72, escalation: { to: "DMC" } },
        }),
      ),
    ).toBe("escalated");
    expect(slaState(withSla("2026-11-30T14:00:00", { status: "Resolved" }))).toBe("completed");
    expect(remainingLabel("2026-11-30T12:00:00")).toBe("1 d 2 h overdue");
  });

  it("keeps evidence approval with officers and assignment with admins", () => {
    expect(PERMISSIONS.officer).toContain("verify_evidence");
    expect(PERMISSIONS.department_admin).not.toContain("verify_evidence");
    expect(PERMISSIONS.department_admin).toContain("assign");
    expect(PERMISSIONS.officer).not.toContain("assign");
  });
});
