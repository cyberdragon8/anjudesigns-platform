import { describe, expect, it } from "vitest";
import { dayHeading, feedLine, isTestEmail, peopleMeta, personName, showInFeed, snapshotOf } from "@/lib/team/people";

const labels = { "team.member_added": "added", "security.passkey_removed": "removed a passkey for", "security.sessions_revoked": "signed out", "team.role_changed": "changed the role of" };
const roles = { designer: "Designer", studio_admin: "Studio Admin" };

describe("audit snapshots of names", () => {
  it("keeps only the names and emails that are known", () => {
    expect(peopleMeta({ name: "Ada Admin", email: "ada@studio.au" }, { name: " Tess ", email: null })).toEqual({ actorName: "Ada Admin", actorEmail: "ada@studio.au", subjectName: "Tess" });
    expect(peopleMeta(null, undefined)).toEqual({});
  });

  it("reads a snapshot back from an entry", () => {
    expect(snapshotOf({ subjectName: "Edie Admin", subjectEmail: "e@x.au" }, "subject")).toEqual({ name: "Edie Admin", email: "e@x.au" });
    expect(snapshotOf(null, "actor")).toEqual({ name: null, email: null });
  });

  it("names a person today, then from the snapshot, then as a former member", () => {
    expect(personName("Edie", { name: "Old Name", email: null }, true)).toBe("Edie");
    expect(personName(null, { name: "Edie Admin", email: null }, true)).toBe("Edie Admin, no longer on the team");
    expect(personName(null, { name: null, email: "edie@x.au" }, true)).toBe("edie@x.au, no longer on the team");
    expect(personName(null, { name: null, email: null }, true)).toBe("A former member");
    expect(personName(null, { name: null, email: null }, false)).toBeNull();
  });
});

describe("test accounts in the feed", () => {
  it("spots .test addresses", () => {
    expect(isTestEmail("e2e-admin@studioanju.test")).toBe(true);
    expect(isTestEmail("someone@studio.com.au")).toBe(false);
    expect(isTestEmail("tester@testing.com")).toBe(false);
    expect(isTestEmail(null)).toBe(false);
  });

  it("hides entries about test accounts from real people only", () => {
    expect(showInFeed(["ada@studio.au", "bot@studioanju.test"], "ada@studio.au")).toBe(false);
    expect(showInFeed(["ada@studio.au", null], "ada@studio.au")).toBe(true);
    expect(showInFeed(["bot@studioanju.test"], "e2e-pm@studioanju.test")).toBe(true);
  });
});

describe("feed lines", () => {
  const base = { id: "1", actorEmail: null, targetEmail: null, at: new Date("2026-12-19T01:00:00Z") };

  it("uses the kept names once the people are gone", () => {
    const line = feedLine({ ...base, action: "security.passkey_removed", actorId: "a", actorName: null, targetId: "b", targetName: null, meta: { actorName: "Edie Admin", subjectName: "Tess", subjectEmail: "tess@x.test" } }, labels, roles);
    expect(line).toMatchObject({ kind: "key", actor: "Edie Admin, no longer on the team", verb: "removed a passkey for", subject: "Tess, no longer on the team", rest: "" });
    expect(line.emails).toEqual([null, "tess@x.test"]);
  });

  it("says Someone only when nothing is known", () => {
    expect(feedLine({ ...base, action: "team.member_added", actorId: null, actorName: null, targetId: "b", targetName: "Tess", meta: { role: "designer" } }, labels, roles)).toMatchObject({ kind: "added", actor: "Someone", subject: "Tess", rest: " as Designer" });
  });

  it("reads a change to your own account", () => {
    expect(feedLine({ ...base, action: "security.sessions_revoked", actorId: "a", actorName: "Ada", targetId: "a", targetName: "Ada", meta: null }, labels, roles)).toMatchObject({ kind: "signout", subject: null, rest: " their own account everywhere" });
  });

  it("heads each day", () => {
    const now = new Date("2026-12-19T03:00:00Z");
    expect(dayHeading(new Date("2026-12-18T20:00:00Z"), now)).toBe("Today");
    expect(dayHeading(new Date("2026-12-18T05:00:00Z"), now)).toBe("Yesterday");
    expect(dayHeading(new Date("2026-12-10T05:00:00Z"), now)).toBe("Thursday 10 December 2026");
  });
});
