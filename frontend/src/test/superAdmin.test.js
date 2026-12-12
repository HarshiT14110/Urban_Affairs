import { describe, expect, it } from "vitest";
import { SA_USERS, validateStaff } from "@/data/superAdmin";

const form = {
  name: "Nitin Gore",
  email: "nitin.gore@pmc.demo",
  phone: "",
  role: "officer",
  department: "roads",
};

describe("super admin staff accounts", () => {
  it("accepts a valid staff account", () => expect(validateStaff(form, SA_USERS)).toEqual({}));
  it("only allows staff roles, never citizen or super admin", () => {
    expect(validateStaff({ ...form, role: "citizen" }, SA_USERS).role).toBeTruthy();
    expect(validateStaff({ ...form, role: "super_admin" }, SA_USERS).role).toBeTruthy();
  });
  it("requires a department and a unique email", () => {
    expect(validateStaff({ ...form, department: "" }, SA_USERS).department).toBeTruthy();
    expect(
      validateStaff({ ...form, email: "officer@urbanaffairs.demo" }, SA_USERS).email,
    ).toBeTruthy();
    expect(validateStaff({ ...form, email: "officer@urbanaffairs.demo" }, SA_USERS, "u3")).toEqual(
      {},
    );
  });
});
