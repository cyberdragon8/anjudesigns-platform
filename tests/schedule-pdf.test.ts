import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { copyRules, itemStatus, leadTimeText, parseColumns, parseCopy, shapeSchedule, sizeText, type ScheduleLineInput } from "@/lib/schedules/build";
import { renderSchedulePdf } from "@/lib/schedules/pdf";

const line = (over: Partial<ScheduleLineInput>): ScheduleLineInput => ({
  roomId: "living",
  roomName: "Living Room",
  slotId: Math.random().toString(36),
  item: "Sofa",
  product: "Linen Sofa",
  productId: "p1",
  supplier: "Sample Supplier",
  code: "S1",
  widthMm: 2200,
  depthMm: 950,
  heightMm: 800,
  materials: "Linen",
  colour: "Natural",
  quantity: 1,
  unitSellCents: 550000,
  unitCostCents: 330000,
  unitMarginExGstCents: 200000,
  leadTimeDays: 42,
  status: "selected",
  ...over,
});

const lines = [
  line({ slotId: "a" }),
  line({ slotId: "b", item: "Side Table", quantity: 2, unitSellCents: 44000, unitCostCents: 26400, unitMarginExGstCents: 16000 }),
  line({ slotId: "c", roomId: "dining", roomName: "Dining Room", item: "Pendant", unitSellCents: 110000, unitCostCents: 66000, unitMarginExGstCents: 40000 }),
  line({ slotId: "d", roomId: "dining", roomName: "Dining Room", item: "Rug", unitSellCents: null, unitCostCents: null, unitMarginExGstCents: null }),
];

describe("schedule grouping and totals", () => {
  it("groups by room in order, with room and project totals", () => {
    const doc = shapeSchedule(lines, { copy: "studio" });
    expect(doc.rooms.map((r) => r.name)).toEqual(["Living Room", "Dining Room"]);
    expect(doc.rooms[0].totals).toMatchObject({ items: 3, sellCents: 638000, costCents: 382800, marginExGstCents: 232000 });
    expect(doc.rooms[1].totals).toMatchObject({ items: 2, sellCents: 110000, unpriced: 1 });
    expect(doc.totals).toMatchObject({ items: 5, sellCents: 748000, costCents: 448800, unpriced: 1 });
    expect(doc.totals.sellExGstCents! + doc.totals.gstCents!).toBe(748000);
    expect(doc.totals.gstCents).toBe(68000);
    expect(doc.rooms[0].lines[1].totalSellCents).toBe(88000);
  });

  it("limits to one room", () => {
    const doc = shapeSchedule(lines, { copy: "client", roomId: "dining" });
    expect(doc.rooms.map((r) => r.id)).toEqual(["dining"]);
    expect(doc.totals.sellCents).toBe(110000);
  });
});

describe("copies", () => {
  it("never puts trade cost, margin or supplier names in a client copy", () => {
    const doc = shapeSchedule(lines, { copy: "client" });
    expect(doc.show).toEqual({ prices: true, costs: false, suppliers: false });
    for (const l of doc.rooms.flatMap((r) => r.lines)) {
      expect(l.unitCostCents).toBeNull();
      expect(l.totalCostCents).toBeNull();
      expect(l.marginExGstCents).toBeNull();
      expect(l.supplier).toBeNull();
    }
    expect(doc.totals.costCents).toBeNull();
    expect(doc.totals.marginExGstCents).toBeNull();
    const text = JSON.stringify(doc);
    expect(text).not.toContain("Sample Supplier");
    expect(text).not.toContain("330000");
    expect(text).not.toContain("200000");
  });

  it("names suppliers on a client copy only when asked, and still hides costs", () => {
    const doc = shapeSchedule(lines, { copy: "client", showSuppliers: true });
    expect(doc.rooms[0].lines[0].supplier).toBe("Sample Supplier");
    expect(doc.rooms[0].lines[0].unitCostCents).toBeNull();
  });

  it("gives the trade copy sizes and finishes but no prices", () => {
    const doc = shapeSchedule(lines, { copy: "trade" });
    expect(doc.show).toEqual({ prices: false, costs: false, suppliers: true });
    const first = doc.rooms[0].lines[0];
    expect(first).toMatchObject({ unitSellCents: null, totalSellCents: null, unitCostCents: null, size: "W 2200 x D 950 x H 800 mm", materials: "Linen", colour: "Natural" });
    expect(doc.totals.sellCents).toBeNull();
    expect(doc.totals.gstCents).toBeNull();
  });

  it("gives the studio copy everything", () => {
    expect(copyRules("studio")).toEqual({ prices: true, costs: true, suppliers: true });
    expect(shapeSchedule(lines, { copy: "studio" }).rooms[0].lines[0]).toMatchObject({ unitCostCents: 330000, marginExGstCents: 200000, supplier: "Sample Supplier" });
  });

  it("accepts only the three copies", () => {
    expect(parseCopy("client")).toBe("client");
    expect(parseCopy("everything")).toBeNull();
    expect(parseCopy(null)).toBeNull();
  });
});

describe("status, size and lead time", () => {
  it("ranks ordered over approved over selected, and drops an approval after a swap", () => {
    expect(itemStatus({ ordered: true, approval: null, variantId: "v1" })).toBe("ordered");
    expect(itemStatus({ ordered: false, approval: { decision: "approved", variantId: "v1" }, variantId: "v1" })).toBe("approved");
    expect(itemStatus({ ordered: false, approval: { decision: "approved", variantId: "v0" }, variantId: "v1" })).toBe("selected");
    expect(itemStatus({ ordered: false, approval: { decision: "declined", variantId: "v1" }, variantId: "v1" })).toBe("selected");
    expect(itemStatus({ ordered: false, approval: { decision: "approved", variantId: null }, variantId: "v1" })).toBe("approved");
  });

  it("writes sizes and lead times plainly", () => {
    expect(sizeText({ widthMm: 900, depthMm: null, heightMm: 750 })).toBe("W 900 x H 750 mm");
    expect(sizeText({ widthMm: null, depthMm: null, heightMm: null })).toBeNull();
    expect(leadTimeText(42)).toBe("6 weeks");
    expect(leadTimeText(10)).toBe("10 days");
    expect(leadTimeText(null)).toBeNull();
  });
});

describe("renderSchedulePdf", () => {
  for (const copy of ["client", "studio", "trade"] as const) {
    it(`produces the ${copy} copy as a PDF`, async () => {
      const pdf = await renderSchedulePdf({
        doc: shapeSchedule(lines, { copy }),
        projectName: "Sample Project",
        roomName: null,
        clientName: "Sample Client",
        studioName: "Studio Anju",
        dateText: "18 Dec 2026",
        branding: { primaryColor: "#1a1714", accentColor: "#c4453f", logo: null },
        headingFont: "Times-Roman",
        images: {},
      });
      expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
    });
  }
});

describe("schedule options: columns, prices, schedules and specification", () => {
  const specced = [
    line({ slotId: "a", docCode: "FF-01" }),
    line({ slotId: "l", item: "Pendant", docCode: "LT-01", scheduleType: "lighting", specs: [
      { label: "Wattage", value: "9 W", audiences: ["client", "trade"] },
      { label: "Fire Rating", value: "Group 1", audiences: ["trade"] },
      { label: "Studio Note", value: "Check dimmer", audiences: [] },
    ] }),
  ];
  it("reads the columns asked for and ignores names it does not know", () => {
    expect(parseColumns(null)).toBeNull();
    expect(parseColumns("lead,size,nonsense")).toEqual(["size", "lead"]);
    expect(parseColumns("")).toEqual([]);
  });
  it("includes every optional column the copy allows unless told otherwise", () => {
    expect(shapeSchedule(specced, { copy: "studio" }).columns).toEqual(["supplier", "size", "finish", "specs", "lead", "status"]);
    // A client copy has no supplier column unless suppliers are switched on.
    expect(shapeSchedule(specced, { copy: "client" }).columns).toEqual(["size", "finish", "specs", "lead", "status"]);
    expect(shapeSchedule(specced, { copy: "client", columns: ["supplier", "lead"] }).columns).toEqual(["lead"]);
    expect(shapeSchedule(specced, { copy: "client", showSuppliers: true, columns: ["supplier", "lead"] }).columns).toEqual(["supplier", "lead"]);
    expect(shapeSchedule(specced, { copy: "trade", columns: [] }).columns).toEqual([]);
    // With nothing to show, the Specification column goes.
    expect(shapeSchedule(lines, { copy: "studio" }).columns).not.toContain("specs");
  });
  it("can leave client prices off, and never adds them to a trade copy", () => {
    const off = shapeSchedule(lines, { copy: "client", prices: false });
    expect(off.show.prices).toBe(false);
    expect(off.totals.sellCents).toBeNull();
    expect(off.rooms[0].lines[0].unitSellCents).toBeNull();
    expect(shapeSchedule(lines, { copy: "trade", prices: true }).show.prices).toBe(false);
    // A studio copy with client prices off still has its costs.
    const studio = shapeSchedule(lines, { copy: "studio", prices: false });
    expect(studio.show).toMatchObject({ prices: false, costs: true });
    expect(studio.rooms[0].lines[0].unitCostCents).toBe(330000);
  });
  it("shows each reader only the specification marked for them", () => {
    const specs = (copy: "client" | "trade" | "studio") => shapeSchedule(specced, { copy }).rooms[0].lines[1].specs;
    expect(specs("client")).toEqual(["Wattage: 9 W"]);
    expect(specs("trade")).toEqual(["Wattage: 9 W", "Fire Rating: Group 1"]);
    expect(specs("studio")).toEqual(["Wattage: 9 W", "Fire Rating: Group 1", "Studio Note: Check dimmer"]);
  });
  it("includes one schedule on its own, with document codes", () => {
    const lighting = shapeSchedule(specced, { copy: "client", scheduleType: "lighting" });
    expect(lighting.scheduleType).toBe("lighting");
    expect(lighting.rooms[0].lines.map((l) => l.docCode)).toEqual(["LT-01"]);
    // Items made before schedules existed count as furniture.
    expect(shapeSchedule(lines, { copy: "client", scheduleType: "ffe" }).totals.items).toBe(5);
    expect(shapeSchedule(lines, { copy: "client", scheduleType: "joinery" }).rooms).toEqual([]);
  });
  it("renders with a cover page, chosen columns and prices off", async () => {
    const pdf = await renderSchedulePdf({
      doc: shapeSchedule(specced, { copy: "client", prices: false, columns: ["specs", "lead"], scheduleType: "lighting" }),
      projectName: "Sample Project",
      roomName: null,
      clientName: "Sample Client",
      studioName: "Studio Anju",
      dateText: "18 Dec 2026",
      branding: { primaryColor: "#1a1714", accentColor: "#c4453f", logo: null },
      headingFont: "Times-Roman",
      images: {},
      cover: true,
      scheduleTitle: "Lighting Schedule",
    });
    expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
    // Two pages: the cover and the schedule.
    expect(pdf.toString("latin1").match(/\/Type\s*\/Page\b/g)?.length).toBe(2);
    if (process.env.PDF_OUT) (await import("node:fs")).writeFileSync(process.env.PDF_OUT, pdf);
  });
});
