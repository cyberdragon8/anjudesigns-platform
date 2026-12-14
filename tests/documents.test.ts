import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { draftFromExtraction } from "@/lib/documents/draft";
import { draftSchema } from "@/lib/validation/projects";

const base = {
  projectName: null,
  clientName: "Priya Raman",
  clientEmail: "not an email",
  clientPhone: "call me",
  siteAddress: null,
  summary: "A warm coastal refresh.",
  scope: ["Living room", "Dining room"],
  constraints: [],
  budget: { totalAud: 88000.5, gstInclusive: null, notes: null },
  timeline: { startDate: "next month", targetDate: "2027-03-26", notes: null },
  rooms: [{ name: "Living Room", type: null, budgetAud: -5, lengthM: 6.2, widthM: 4500, heightM: null, notes: null }],
  openQuestions: [],
};

describe("draftFromExtraction", () => {
  const draft = draftFromExtraction(base, "Untitled Project");

  it("always produces values the review form accepts", () => {
    expect(draftSchema.safeParse(draft).success).toBe(true);
  });
  it("falls back to the current project name and assumes GST is included", () => {
    expect(draft.name).toBe("Untitled Project");
    expect(draft.gstInclusive).toBe(true);
  });
  it("keeps good values and blanks anything unusable", () => {
    expect(draft.budget).toBe("88000.50");
    expect(draft.clientEmail).toBe("");
    expect(draft.clientPhone).toBe("");
    expect(draft.startDate).toBe("");
    expect(draft.targetDate).toBe("2027-03-26");
    expect(draft.scope).toBe("Living room\nDining room");
    expect(draft.rooms[0]).toMatchObject({ include: true, length: "6.2", width: "", budget: "" });
  });
});
