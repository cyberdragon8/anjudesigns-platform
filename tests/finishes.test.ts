import { describe, expect, it } from "vitest";
import { canMoveSample, dueBackState, nextSampleStatus, previousSampleStatus, sampleMove, sampleStatuses } from "@/lib/finishes/samples";
import { finishSchema, emptyFinish, parseTags, projectFinishSchema, sampleRequestSchema, emptySampleRequest } from "@/lib/finishes/validation";
import { buildRenderPrompt } from "@/lib/renders/prompt";

describe("sample status transitions", () => {
  it("moves forward any number of steps", () => {
    expect(canMoveSample("requested", "ordered")).toBe(true);
    expect(canMoveSample("requested", "arrived")).toBe(true);
    expect(canMoveSample("ordered", "returned")).toBe(true);
  });
  it("moves back one step at a time and never to itself", () => {
    expect(canMoveSample("arrived", "ordered")).toBe(true);
    expect(canMoveSample("returned", "arrived")).toBe(true);
    expect(canMoveSample("returned", "requested")).toBe(false);
    expect(canMoveSample("arrived", "requested")).toBe(false);
    for (const s of sampleStatuses) expect(canMoveSample(s, s)).toBe(false);
  });
  it("knows the next and previous columns", () => {
    expect(nextSampleStatus("requested")).toBe("ordered");
    expect(nextSampleStatus("returned")).toBeNull();
    expect(previousSampleStatus("requested")).toBeNull();
    expect(previousSampleStatus("arrived")).toBe("ordered");
  });
  it("stamps arrival, keeps it when returned, and clears it when moved back before arrival", () => {
    const now = new Date("2026-12-18T01:00:00Z");
    expect(sampleMove("ordered", "arrived", now)).toEqual({ status: "arrived", arrivedAt: now });
    expect(sampleMove("arrived", "returned", now)).toEqual({ status: "returned" });
    expect(sampleMove("returned", "arrived", now)).toEqual({ status: "arrived" });
    expect(sampleMove("arrived", "ordered", now)).toEqual({ status: "ordered", arrivedAt: null });
    expect(sampleMove("returned", "ordered", now)).toBeNull();
  });
  it("reminds about arrived samples that are due back soon or overdue", () => {
    expect(dueBackState("arrived", "2026-12-17", "2026-12-18")).toBe("overdue");
    expect(dueBackState("arrived", "2026-12-20", "2026-12-18")).toBe("soon");
    expect(dueBackState("arrived", "2026-12-30", "2026-12-18")).toBeNull();
    expect(dueBackState("returned", "2026-12-17", "2026-12-18")).toBeNull();
    expect(dueBackState("arrived", null, "2026-12-18")).toBeNull();
  });
});

describe("finish validation", () => {
  it("needs a name and accepts a colour as #rrggbb", () => {
    expect(finishSchema.safeParse({ ...emptyFinish, name: "Natural White", colourHex: "#E8E2D6" }).success).toBe(true);
    expect(finishSchema.safeParse({ ...emptyFinish, name: "N" }).success).toBe(false);
    expect(finishSchema.safeParse({ ...emptyFinish, name: "Natural White", colourHex: "white" }).success).toBe(false);
    expect(finishSchema.safeParse({ ...emptyFinish, name: "Natural White", imageUrl: "javascript:alert(1)" }).success).toBe(false);
  });
  it("tidies tags", () => {
    expect(parseTags(" Warm, bathroom,warm,, Low Sheen ")).toEqual(["warm", "bathroom", "low sheen"]);
  });
  it("needs a location for a project finish and a sensible sample quantity", () => {
    expect(projectFinishSchema.safeParse({ finishId: "7f1a3c52-5b0e-4b7e-9d43-3f0a8c2b1e11", roomId: "", location: "Floor" }).success).toBe(true);
    expect(projectFinishSchema.safeParse({ finishId: "7f1a3c52-5b0e-4b7e-9d43-3f0a8c2b1e11", roomId: "", location: "" }).success).toBe(false);
    expect(sampleRequestSchema.safeParse({ ...emptySampleRequest, description: "A4 drawdown" }).success).toBe(true);
    expect(sampleRequestSchema.safeParse({ ...emptySampleRequest, description: "A4 drawdown", quantity: "0" }).success).toBe(false);
  });
});

describe("finishes in renders", () => {
  it("lists the room's finishes and uses them instead of plain surfaces", () => {
    const { prompt } = buildRenderPrompt({ roomName: "Bedroom", roomSize: null, baseKind: "none", profile: null, items: [], notes: null, finishes: ["Feature wall: Natural White (paint, matte)"] });
    expect(prompt).toContain("Finishes: Feature wall: Natural White (paint, matte).");
    expect(prompt).not.toContain("plain and neutral: white walls");
  });
});
