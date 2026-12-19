import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { decisionTargets } from "@/lib/presentations/summary";
import { sectionKinds, sectionSchema, walkthroughSectionKind } from "@/lib/validation/presentations";

describe("Walk the Home sections", () => {
  it("is a section kind that needs no room or render", () => {
    expect(sectionSchema.safeParse({ kind: "walkthrough", title: "", body: "", roomId: "", renderId: "" }).success).toBe(true);
    expect(walkthroughSectionKind.label).toBe("Walk the Home");
    // Offered only once the database supports it, so it is not in the standard list.
    expect(sectionKinds.some((k) => (k.value as string) === "walkthrough")).toBe(false);
  });
  it("asks the client for no decision", () => {
    expect(decisionTargets([{ id: "w", kind: "walkthrough", title: "Walk the Home" }])).toEqual([]);
  });
  it("adds the section kind in its own migration and nothing else", () => {
    expect(readFileSync("lib/db/migrations/0035_walkthrough.sql", "utf8").trim()).toBe(`ALTER TYPE "public"."section_kind" ADD VALUE 'walkthrough';`);
    expect(readFileSync("lib/db/schema/presentations.ts", "utf8")).toContain('"walkthrough"');
  });
  it("gives a client no product ids, pictures or prices in the walkthrough", () => {
    const source = readFileSync("lib/plans/scene-data.ts", "utf8");
    expect(source).toContain('slotOptionId: null, variantId: "", roomId: null, imageUrl: null');
    expect(source).toMatch(/imageUrl: audience === "studio"/);
  });
});
