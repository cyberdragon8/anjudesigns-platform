import { describe, expect, it } from "vitest";
import { activityFor, activitySentence } from "@/lib/team/view";

const roles = { designer: "Designer", studio_admin: "Studio Admin" };
const at = (day: number) => new Date(Date.UTC(2026, 11, day));

describe("team row panel activity", () => {
  const rows = [
    { id: "1", action: "team.member_added", actorId: "admin", actorName: "Ada", targetId: "u1", meta: { role: "designer" }, at: at(1) },
    { id: "2", action: "team.role_changed", actorId: "admin", actorName: "Ada", targetId: "u1", meta: { to: "studio_admin" }, at: at(5) },
    { id: "3", action: "security.passkey_added", actorId: "u1", actorName: "Uma", targetId: "u1", meta: null, at: at(3) },
    { id: "4", action: "team.member_added", actorId: "u1", actorName: "Uma", targetId: "u2", meta: { role: "designer" }, at: at(4) },
    { id: "5", action: "team.member_added", actorId: "admin", actorName: "Ada", targetId: "u3", meta: null, at: at(6) },
  ];

  it("keeps changes to or by the person, newest first, up to the limit", () => {
    expect(activityFor(rows, "u1").map((r) => r.id)).toEqual(["2", "4", "3", "1"]);
    expect(activityFor(rows, "u1", 2).map((r) => r.id)).toEqual(["2", "4"]);
    expect(activityFor(rows, "nobody")).toEqual([]);
  });

  it("writes each change as a plain sentence", () => {
    expect(activitySentence(rows[1], "u1", roles)).toBe("Ada changed their role to Studio Admin");
    expect(activitySentence(rows[0], "u1", roles)).toBe("Ada added them to the studio as Designer");
    expect(activitySentence(rows[2], "u1", roles)).toBe("They added a passkey");
    expect(activitySentence(rows[3], "u1", roles)).toBe("They added a team member as Designer");
    expect(activitySentence({ action: "security.sessions_revoked", actorId: null, actorName: null, targetId: "u1", meta: null }, "u1", roles)).toBe("Someone signed them out everywhere");
  });
});
