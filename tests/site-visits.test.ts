import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { draftSiteVisit, mockSiteVisitDraft, siteVisitDraftSchema, transcribeVoiceNote, type SiteVisitDraft, type VisitAiItem } from "@/lib/ai/site-visit";
import { sniffAudio } from "@/lib/site-visits/audio";
import { appendLines, appendParagraph, draftFromVisit, mergeBriefFields, planRoomChanges } from "@/lib/site-visits/draft";
import { dimensionFromLabel, dimensionsByRoom, formatMeasurement, mmToMetresText, parseMetres } from "@/lib/site-visits/measure";
import { visitDraftFormSchema, visitMeasurementSchema, type VisitDraftForm } from "@/lib/validation/site-visits";

describe("measurements", () => {
  it("reads metres in the ways people type them and stores millimetres", () => {
    expect(parseMetres("4.2")).toBe(4200);
    expect(parseMetres(" 4,25 ")).toBe(4250);
    expect(parseMetres("2.7m")).toBe(2700);
    expect(parseMetres("3 metres")).toBe(3000);
    expect(parseMetres("0.015")).toBe(15);
    expect(parseMetres("100")).toBe(100000);
  });
  it("refuses anything that is not a sensible length in metres", () => {
    for (const bad of ["", "abc", "-2", "4.2.1", "4200mm", "0", "0.005", "101", "1e3", "4.2345"]) expect(parseMetres(bad), bad).toBeNull();
  });
  it("shows millimetres back as short metres", () => {
    expect(mmToMetresText(4200)).toBe("4.2");
    expect(mmToMetresText(2715)).toBe("2.715");
    expect(formatMeasurement({ label: "Window Width", valueMm: 1800 })).toBe("Window Width: 1.8 m");
  });
  it("validates the measurement form with a clear message", () => {
    expect(visitMeasurementSchema.safeParse({ roomId: "", roomName: "", label: "Length", metres: "4.2" }).success).toBe(true);
    const bad = visitMeasurementSchema.safeParse({ roomId: "", roomName: "", label: "L", metres: "four" });
    expect(bad.success).toBe(false);
    expect(bad.error?.issues.map((i) => i.message)).toEqual(["Say what you measured, like Living Room Length", "Enter metres between 0.01 and 100, like 4.2"]);
  });
  it("only treats clear room size labels as room dimensions", () => {
    expect(dimensionFromLabel("Length")).toBe("length");
    expect(dimensionFromLabel("Room width")).toBe("width");
    expect(dimensionFromLabel("Ceiling Height")).toBe("height");
    expect(dimensionFromLabel("Window Width")).toBeNull();
    expect(dimensionFromLabel("Bench run")).toBeNull();
  });
  it("collects room sizes by room, latest wins", () => {
    const dims = dimensionsByRoom([
      { roomName: "Sunroom", measurement: { label: "Length", valueMm: 4000 } },
      { roomName: "sunroom", measurement: { label: "Length", valueMm: 4200 } },
      { roomName: "Sunroom", measurement: { label: "Width", valueMm: 3100 } },
      { roomName: "Sunroom", measurement: { label: "Window width", valueMm: 1800 } },
      { roomName: null, measurement: { label: "Length", valueMm: 9000 } },
    ]);
    expect(dims.get("sunroom")).toEqual({ length: 4200, width: 3100 });
    expect(dims.size).toBe(1);
  });
});

describe("voice note audio", () => {
  it("recognises the formats phones record", () => {
    expect(sniffAudio(Uint8Array.from([0x1a, 0x45, 0xdf, 0xa3, 0, 0, 0, 0, 0, 0, 0, 0]))).toBe("audio/webm");
    expect(sniffAudio(Uint8Array.from([0, 0, 0, 0x20, 0x66, 0x74, 0x79, 0x70, 0x4d, 0x34, 0x41, 0x20]))).toBe("audio/mp4");
    expect(sniffAudio(new TextEncoder().encode("<html>not audio</html>"))).toBeNull();
  });
});

const draft: SiteVisitDraft = {
  summary: "Walked the ground floor with the clients.",
  briefAdditions: "The living room should feel lighter.",
  scope: ["Living room layout", "living room layout", " "],
  constraints: ["Dog in the house"],
  keep: ["Keep the timber dining table"],
  style: { tags: ["relaxed"], materials: ["timber"], light: "" },
  rooms: [
    { name: "Living Room", type: "Living", lengthM: 6.2, widthM: null, heightM: 2.7, notes: "Swap the sofa." },
    { name: "Sunroom", type: null, lengthM: null, widthM: 4500, heightM: null, notes: null },
    { name: "sunroom", type: null, lengthM: null, widthM: null, heightM: null, notes: null },
  ],
  openQuestions: [],
};
const existing = [{ id: "11111111-1111-4111-8111-111111111111", name: "living room", type: null, notes: "North facing." }];

describe("draftFromVisit", () => {
  const form = draftFromVisit(draft, existing, new Map([["sunroom", { length: 4200, width: 3100 }]]));

  it("always produces values the review form accepts", () => {
    expect(visitDraftFormSchema.safeParse(form).success).toBe(true);
  });
  it("puts things to keep with the constraints and removes repeats", () => {
    expect(form.scope).toBe("Living room layout");
    expect(form.constraints).toBe("Keep the timber dining table\nDog in the house");
    expect(form.includeBrief && form.includeScope && form.includeConstraints).toBe(true);
  });
  it("matches existing rooms by name and fills sizes from measurements when the AI gave none", () => {
    expect(form.rooms).toHaveLength(2);
    expect(form.rooms[0]).toMatchObject({ roomId: existing[0].id, name: "living room", length: "6.2", width: "", height: "2.7" });
    // 4500 m is out of range, so the measured 3.1 m is used instead.
    expect(form.rooms[1]).toMatchObject({ roomId: "", name: "Sunroom", length: "4.2", width: "3.1" });
  });
});

describe("merging a reviewed visit into the project", () => {
  const form: VisitDraftForm = {
    summary: "",
    includeBrief: true,
    brief: "The living room should feel lighter.",
    includeScope: true,
    scope: "Living room layout\nLighting plan",
    includeConstraints: false,
    constraints: "Dog in the house",
    rooms: [],
  };

  it("adds to the brief, scope and constraints without replacing or repeating", () => {
    const merged = mergeBriefFields({ brief: "A warm coastal refresh.", scope: "Lighting plan", constraints: "Keep floors" }, form);
    expect(merged.brief).toBe("A warm coastal refresh.\n\nThe living room should feel lighter.");
    expect(merged.scope).toBe("Lighting plan\nLiving room layout");
    expect(merged.constraints).toBe("Keep floors");
  });
  it("fills empty fields and does not add a paragraph twice", () => {
    expect(mergeBriefFields({ brief: null, scope: null, constraints: null }, form)).toEqual({ brief: "The living room should feel lighter.", scope: "Living room layout\nLighting plan", constraints: null });
    expect(appendParagraph("Intro.\n\nThe living  room should feel LIGHTER.", "The living room should feel lighter.")).toBe("Intro.\n\nThe living  room should feel LIGHTER.");
    expect(appendLines("a\nb", "B\nc\nc")).toBe("a\nb\nc");
    expect(appendLines("a", "")).toBe("a");
  });
  it("updates matching rooms with measured sizes and notes, and creates the rest once", () => {
    const plan = planRoomChanges(existing, [
      { include: true, roomId: "", name: "Living Room", type: "Living", length: "6.2", width: "", height: "", notes: "Swap the sofa." },
      { include: true, roomId: "", name: "Sunroom", type: "", length: "4.2", width: "3.1", height: "", notes: "" },
      { include: true, roomId: "", name: "SUNROOM", type: "", length: "", width: "", height: "", notes: "" },
      { include: false, roomId: "", name: "Garage", type: "", length: "", width: "", height: "", notes: "" },
    ]);
    expect(plan.update).toEqual([{ id: existing[0].id, values: { lengthMm: 6200, type: "Living", notes: "North facing.\n\nSwap the sofa." } }]);
    expect(plan.create).toEqual([{ name: "Sunroom", type: null, lengthMm: 4200, widthMm: 3100, heightMm: null, notes: null }]);
  });
});

describe("AI_MOCK site visit draft", () => {
  const items: VisitAiItem[] = [
    { kind: "note", roomName: "Sunroom", text: "Lovely morning light, keep the cane chair.", measurement: null },
    { kind: "measurement", roomName: "Sunroom", text: null, measurement: { label: "Length", valueMm: 4200 } },
    { kind: "measurement", roomName: "Sunroom", text: null, measurement: { label: "Width", valueMm: 3100 } },
    { kind: "voice", roomName: null, text: "General thoughts.", measurement: null },
  ];
  beforeEach(() => vi.stubEnv("AI_MOCK", "1"));
  afterEach(() => vi.unstubAllEnvs());

  it("builds rooms from what was captured, in the stored draft shape", async () => {
    const out = await draftSiteVisit({ projectName: "Test", brief: null, scope: null, constraints: null, existingRooms: [], items, photos: [] });
    expect(siteVisitDraftSchema.safeParse(out).success).toBe(true);
    expect(out).toEqual(mockSiteVisitDraft({ items, photos: [] }));
    expect(out.rooms).toEqual([{ name: "Sunroom", type: null, lengthM: 4.2, widthM: 3.1, heightM: null, notes: "Lovely morning light, keep the cane chair." }]);
  });
  it("gives a transcript without calling a model", async () => {
    expect(await transcribeVoiceNote(Buffer.from("audio"))).toMatch(/dining table/);
  });
  it("produces a draft the review form accepts and that creates the room", () => {
    const form = draftFromVisit(mockSiteVisitDraft({ items, photos: [] }), []);
    expect(visitDraftFormSchema.safeParse(form).success).toBe(true);
    expect(planRoomChanges([], form.rooms).create).toEqual([{ name: "Sunroom", type: null, lengthMm: 4200, widthMm: 3100, heightMm: null, notes: "Lovely morning light, keep the cane chair." }]);
  });
});
