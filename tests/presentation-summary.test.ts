import { describe, expect, it } from "vitest";
import { changeSinceApproval, decisionTargets, screenFromParam, sizeText, tally } from "@/lib/presentations/summary";

const A = "00000000-0000-4000-8000-00000000000a";
const B = "00000000-0000-4000-8000-00000000000b";
const approved = (variantId: string | null, priceCents: number | null, product = "Linen Armchair") => ({ decision: "approved" as const, snapshot: variantId ? { variantId, product, priceCents } : null });

describe("changed since approval", () => {
  const now = { variantId: A, product: "Linen Armchair", priceCents: 330000 };

  it("is not flagged when the product and price are what the client approved", () => {
    expect(changeSinceApproval(approved(A, 330000), now)).toBeNull();
  });

  it("is flagged when the product was swapped", () => {
    expect(changeSinceApproval(approved(B, 330000, "Velvet Armchair"), now)).toEqual({ before: { product: "Velvet Armchair", priceCents: 330000 }, now: { product: "Linen Armchair", priceCents: 330000 } });
  });

  it("is flagged when the price to the client changed", () => {
    expect(changeSinceApproval(approved(A, 300000), now)?.before.priceCents).toBe(300000);
  });

  it("is flagged when a price that was to be confirmed now has a figure, and the other way", () => {
    expect(changeSinceApproval(approved(A, null), now)).not.toBeNull();
    expect(changeSinceApproval(approved(A, 330000), { ...now, priceCents: null })).not.toBeNull();
    expect(changeSinceApproval(approved(A, null), { ...now, priceCents: null })).toBeNull();
  });

  it("never flags decisions recorded before snapshots existed", () => {
    expect(changeSinceApproval(approved(null, null), { ...now, variantId: B })).toBeNull();
  });

  it("does not flag a request for changes, or no decision at all", () => {
    expect(changeSinceApproval({ decision: "declined", snapshot: { variantId: B, product: "Old", priceCents: 1 } }, now)).toBeNull();
    expect(changeSinceApproval(null, now)).toBeNull();
  });
});

describe("closing summary tallies", () => {
  const item = (slotId: string, decision: "approved" | "declined" | null, changed = false) => ({
    slotId,
    name: `Item ${slotId}`,
    variantId: A,
    priceCents: 1000,
    decision: decision ? { decision } : null,
    change: changed ? { before: { product: "Old", priceCents: 900 }, now: { product: "New", priceCents: 1000 } } : null,
  });
  const sections = [
    { id: "note", kind: "note" as const, title: "Welcome" },
    { id: "board", kind: "moodboard" as const, title: "Style", decision: { decision: "approved" as const } },
    { id: "gone", kind: "render" as const, title: "Old Render", renderId: null, decision: null },
    { id: "render", kind: "render" as const, title: "Living Room Render", renderId: "r1", decision: null },
    { id: "room", kind: "items" as const, title: "Living Room", items: [item("1", "approved"), item("2", "declined"), item("3", null), item("4", "approved", true)] },
  ];

  it("lists every decision asked for, in screen order, skipping notes and missing renders", () => {
    const targets = decisionTargets(sections);
    expect(targets.map((t) => [t.screen, t.label])).toEqual([
      [3, "Style"],
      [5, "Living Room Render"],
      [6, "Item 1, Living Room"],
      [6, "Item 2, Living Room"],
      [6, "Item 3, Living Room"],
      [6, "Item 4, Living Room"],
    ]);
  });

  it("counts approved, changes asked for and waiting, with changed approvals waiting again", () => {
    const counts = tally(decisionTargets(sections));
    expect([counts.approved, counts.declined, counts.waiting]).toEqual([2, 1, 3]);
    expect(counts.waitingList.map((t) => t.label)).toEqual(["Living Room Render", "Item 3, Living Room", "Item 4, Living Room"]);
    expect(counts.waitingList.find((t) => t.slotId === "4")?.changed).toBe(true);
    expect(counts.waitingList.find((t) => t.slotId === "3")).toMatchObject({ variantId: A, priceCents: 1000, sectionId: "room" });
  });

  it("is all zeros for a presentation of notes", () => {
    expect(tally(decisionTargets([{ id: "n", kind: "note", title: "Hello" }]))).toMatchObject({ approved: 0, declined: 0, waiting: 0 });
  });
});

describe("screen in the address", () => {
  it("reads the screen number, counting from 1, and keeps it in range", () => {
    expect(screenFromParam("3", 5)).toBe(2);
    expect(screenFromParam(["2", "4"], 5)).toBe(1);
    expect(screenFromParam("99", 5)).toBe(4);
    expect(screenFromParam("0", 5)).toBe(0);
    for (const bad of [undefined, null, "", "abc", "-2", "1e3", "2.5"]) expect(screenFromParam(bad, 5), String(bad)).toBe(0);
  });
});

describe("item size", () => {
  it("shows the known dimensions only", () => {
    expect(sizeText({ widthMm: 820, depthMm: 760, heightMm: 900 })).toBe("W 820 x D 760 x H 900 mm");
    expect(sizeText({ widthMm: 820, depthMm: null, heightMm: 900 })).toBe("W 820 x H 900 mm");
    expect(sizeText({ widthMm: null, depthMm: null, heightMm: null })).toBeNull();
  });
});
