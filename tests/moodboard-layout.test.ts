import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { BOARD_WIDTH, MIN_SIZE, addItem, boardHeight, bringForward, bringToFront, clampToBoard, createHistory, defaultBoard, fitToAspect, inkFor, moveItems, record, redo, removeItems, resizeItem, rotationTowards, sendBackward, sendToBack, snap, textSize, undo, type MoodboardItem } from "@/lib/moodboards/layout";
import { renderMoodboardPdf } from "@/lib/moodboards/pdf";
import { moodboardSchema } from "@/lib/validation/moodboard";

const item = (id: string, over: Partial<MoodboardItem> = {}): MoodboardItem => ({ id, kind: "swatch", refId: null, x: 100, y: 100, w: 100, h: 100, rotation: 0, z: 0, ...over });
const order = (items: MoodboardItem[]) => [...items].sort((a, b) => a.z - b.z).map((i) => i.id);

describe("board shape", () => {
  it("keeps the width and follows the paper for the height", () => {
    expect(boardHeight("landscape")).toBe(707);
    expect(boardHeight("portrait")).toBe(1414);
    expect(boardHeight("square")).toBe(BOARD_WIDTH);
  });

  it("pulls items back on when the board gets shorter", () => {
    const [moved] = fitToAspect([item("a", { y: 1300 })], "landscape");
    expect(moved.y).toBe(707 - 100);
  });
});

describe("snap", () => {
  it("rounds to the nearest grid line", () => {
    expect(snap(14)).toBe(10);
    expect(snap(15)).toBe(20);
    expect(snap(-4)).toBe(-0);
  });
});

describe("moving", () => {
  it("moves the chosen items together and leaves the rest", () => {
    const items = [item("a"), item("b", { x: 300 }), item("c", { x: 500 })];
    const out = moveItems(items, ["a", "b"], 25, 10, "landscape");
    expect(out.map((i) => i.x)).toEqual([125, 325, 500]);
    expect(out[0].y).toBe(110);
  });

  it("snaps the group's top left to the grid", () => {
    const out = moveItems([item("a", { x: 100, y: 100 })], ["a"], 13, 27, "landscape", true);
    expect([out[0].x, out[0].y]).toEqual([110, 130]);
  });

  it("stops the whole group at the board edge, keeping spacing", () => {
    const items = [item("a", { x: 800 }), item("b", { x: 850 })];
    const out = moveItems(items, ["a", "b"], 500, 0, "landscape");
    expect(out.map((i) => i.x)).toEqual([850, 900]);
  });

  it("clamps one item onto the board", () => {
    expect(clampToBoard(item("a", { x: -50, y: 900, w: 10 }), "landscape")).toMatchObject({ x: 0, y: 707 - 100, w: MIN_SIZE });
  });
});

describe("resizing", () => {
  it("grows from the bottom right corner, keeping the top left still", () => {
    expect(resizeItem(item("a"), "se", 50, 20, { aspect: "landscape" })).toMatchObject({ x: 100, y: 100, w: 150, h: 120 });
  });

  it("grows from the top left corner, keeping the bottom right still", () => {
    expect(resizeItem(item("a"), "nw", -40, -40, { aspect: "landscape" })).toMatchObject({ x: 60, y: 60, w: 140, h: 140 });
  });

  it("never goes below the smallest size", () => {
    expect(resizeItem(item("a"), "se", -500, -500, { aspect: "landscape" })).toMatchObject({ w: MIN_SIZE, h: MIN_SIZE });
  });

  it("never runs off the board", () => {
    const out = resizeItem(item("a", { x: 900, y: 600 }), "se", 500, 500, { aspect: "landscape" });
    expect(out.x + out.w).toBeLessThanOrEqual(BOARD_WIDTH);
    expect(out.y + out.h).toBeLessThanOrEqual(707);
  });

  it("keeps a picture's shape when asked", () => {
    const out = resizeItem(item("a", { w: 200, h: 100 }), "se", 100, 0, { aspect: "landscape", keepRatio: true });
    expect(out.w / out.h).toBeCloseTo(2);
    expect(out.w).toBe(300);
  });

  it("keeps the shape within the board when the limit is reached", () => {
    const out = resizeItem(item("a", { x: 700, y: 100, w: 200, h: 100 }), "se", 900, 900, { aspect: "landscape", keepRatio: true });
    expect(out.x + out.w).toBeLessThanOrEqual(BOARD_WIDTH);
    expect(out.w / out.h).toBeCloseTo(2);
  });

  it("snaps the moving edge to the grid", () => {
    expect(resizeItem(item("a"), "se", 13, 26, { aspect: "landscape", snapOn: true })).toMatchObject({ w: 110, h: 130 });
  });
});

describe("rotation", () => {
  it("points the top at the pointer, snapping to 15 degrees", () => {
    const box = item("a", { x: 0, y: 0, w: 100, h: 100 });
    expect(rotationTowards(box, 50, -100)).toBe(0);
    expect(rotationTowards(box, 200, 50)).toBe(90);
    expect(rotationTowards(box, 150, -45, true) % 15).toBe(0);
  });
});

describe("stacking order", () => {
  const stack = () => [item("a", { z: 0 }), item("b", { z: 1 }), item("c", { z: 2 }), item("d", { z: 3 })];

  it("brings forward and sends backward by one place", () => {
    expect(order(bringForward(stack(), ["b"]))).toEqual(["a", "c", "b", "d"]);
    expect(order(sendBackward(stack(), ["c"]))).toEqual(["a", "c", "b", "d"]);
    expect(order(bringForward(stack(), ["d"]))).toEqual(["a", "b", "c", "d"]);
  });

  it("moves several items together", () => {
    expect(order(bringForward(stack(), ["a", "b"]))).toEqual(["c", "a", "b", "d"]);
    expect(order(bringToFront(stack(), ["a", "c"]))).toEqual(["b", "d", "a", "c"]);
    expect(order(sendToBack(stack(), ["d", "b"]))).toEqual(["b", "d", "a", "c"]);
  });

  it("renumbers after removing, and adds new items on top", () => {
    const left = removeItems(stack(), ["b"]);
    expect(left.map((i) => i.z).sort()).toEqual([0, 1, 2]);
    const added = addItem(left, { id: "e", kind: "text", refId: null, w: 200, h: 50, rotation: 0, text: "Hi" }, "landscape");
    expect(added.at(-1)!.z).toBe(3);
    expect(added.at(-1)!.x + 200).toBeLessThanOrEqual(BOARD_WIDTH);
  });
});

describe("undo and redo", () => {
  it("steps back and forward, and forgets the redo after a new change", () => {
    let h = createHistory(1);
    h = record(h, 2);
    h = record(h, 3);
    h = undo(h);
    expect(h.present).toBe(2);
    h = undo(h);
    expect(h.present).toBe(1);
    expect(undo(h)).toBe(h);
    h = redo(h);
    expect(h.present).toBe(2);
    h = record(h, 9);
    expect(h.future).toEqual([]);
    expect(redo(h)).toBe(h);
  });

  it("keeps only the newest steps past the limit", () => {
    let h = createHistory(0);
    for (let i = 1; i <= 10; i++) h = record(h, i, 3);
    expect(h.past).toEqual([7, 8, 9]);
  });

  it("does not record the same state twice", () => {
    const h = createHistory({ a: 1 });
    expect(record(h, h.present)).toBe(h);
  });
});

describe("starting board", () => {
  it("lays out a heading, the images and the palette inside the board", () => {
    let n = 0;
    const doc = defaultBoard({ title: "Living Room", imageIds: ["11111111-1111-4111-8111-111111111111", "22222222-2222-4222-8222-222222222222", "33333333-3333-4333-8333-333333333333"], palette: [{ hex: "#e8dfd0", name: "Warm Sand" }], newId: () => `i${n++}` });
    expect(doc.items.filter((i) => i.kind === "inspiration")).toHaveLength(3);
    expect(doc.items.filter((i) => i.kind === "swatch")).toHaveLength(1);
    expect(doc.items[0]).toMatchObject({ kind: "text", text: "Living Room" });
    for (const i of doc.items) {
      expect(i.x).toBeGreaterThanOrEqual(0);
      expect(i.x + i.w).toBeLessThanOrEqual(BOARD_WIDTH);
      expect(i.y + i.h).toBeLessThanOrEqual(boardHeight(doc.aspect));
    }
    expect(moodboardSchema.safeParse(doc).success).toBe(true);
  });
});

describe("text and ink", () => {
  it("shares the box height between lines and picks readable ink", () => {
    expect(textSize({ h: 50, text: "One" })).toBe(40);
    expect(textSize({ h: 100, text: "One\nTwo" })).toBe(40);
    expect(inkFor("#ffffff")).toBe("#1a1714");
    expect(inkFor("#2a2622")).toBe("#f6f2ec");
  });
});

describe("validation", () => {
  it("refuses a picture without a source and a bad colour", () => {
    expect(moodboardSchema.safeParse({ aspect: "square", background: "#fff", items: [] }).success).toBe(false);
    expect(moodboardSchema.safeParse({ aspect: "square", background: "#ffffff", items: [item("a", { kind: "inspiration", refId: null })] }).success).toBe(false);
  });
});

describe("renderMoodboardPdf", () => {
  it("produces a PDF", async () => {
    const pdf = await renderMoodboardPdf({
      doc: { aspect: "landscape", background: "#f6f2ec", items: [item("a", { kind: "text", text: "Coastal Calm", w: 400, h: 60 }), item("b", { colour: "#8a9a8b", text: "Sage", rotation: 10 })] },
      title: "Living Room Moodboard",
      projectName: "Sample Project",
      roomName: "Living Room",
      clientName: "Sample Client",
      studioName: "Studio Anju",
      dateText: "18 Dec 2026",
      branding: { primaryColor: "#1a1714", accentColor: "#c4453f", logo: null },
      headingFont: "Times-Roman",
      images: {},
      palette: [{ hex: "#8a9a8b", name: "Sage" }],
      materials: ["Washed Oak"],
      products: [{ name: "Linen Sofa", detail: "Linen, Natural" }],
    });
    expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
  });
});
