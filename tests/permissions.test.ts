import { describe, expect, it } from "vitest";
import { can, type Action } from "@/lib/auth/permissions";

const costActions: Action[] = ["projects.view_costs", "suppliers.manage", "studio.manage_pricing_policy"];

describe("can", () => {
  it("denies everything without an actor or role", () => {
    expect(can(null, "projects.manage")).toBe(false);
    expect(can({ role: null }, "support.request")).toBe(false);
  });

  it("never lets a client see costs, suppliers or margin policy", () => {
    for (const action of costActions) expect(can({ role: "client" }, action)).toBe(false);
  });

  it("lets a client review presentations and ask for support", () => {
    expect(can({ role: "client" }, "presentations.review")).toBe(true);
    expect(can({ role: "client" }, "support.request")).toBe(true);
  });

  it("keeps team, branding and margin policy with studio admins", () => {
    for (const action of ["studio.manage_team", "studio.manage_branding", "studio.manage_pricing_policy"] as Action[]) {
      expect(can({ role: "designer" }, action)).toBe(false);
      expect(can({ role: "studio_admin" }, action)).toBe(true);
    }
  });

  it("lets a designer run projects and see costs", () => {
    expect(can({ role: "designer" }, "projects.manage")).toBe(true);
    expect(can({ role: "designer" }, "projects.view_costs")).toBe(true);
  });

  it("lets a super admin do anything", () => {
    expect(can({ platformRole: "super_admin" }, "studio.manage_team")).toBe(true);
  });
});
