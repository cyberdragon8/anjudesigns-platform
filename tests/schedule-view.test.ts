import { describe, expect, it } from "vitest";
import { columnDefs, resolveColumns, scheduleColumns } from "@/lib/selection/columns";
import { applyChange, findItem, itemFigures, itemRooms, itemStatus, marginRate, parseQuantity, roomLines, roomSums, scheduleSums, spentAgainstBudget, sumsMarginBps, type ItemView, type OptionView, type ScheduleView } from "@/lib/selection/view-model";

const option = (over: Partial<OptionView> = {}): OptionView => ({
  id: "o1",
  productId: "p1",
  variantId: "v1",
  title: "Linen Sofa",
  brand: null,
  category: "Sofas",
  supplierName: "Test Supplier",
  sku: null,
  leadTimeDays: null,
  imageUrl: null,
  sellCents: 550_000,
  costCents: 330_000,
  marginCents: 200_000,
  priced: true,
  fitScore: 80,
  reason: null,
  selected: false,
  locked: false,
  warning: null,
  late: null,
  fit: null,
  ...over,
});
const item = (over: Partial<ItemView> = {}): ItemView => ({ id: "i1", roomId: "r1", name: "Sofa", quantity: 1, searchTerms: "", notes: "", clientPrice: "", approved: false, ordered: false, options: [option()], scheduleType: "ffe", category: null, docCode: null, revision: null, custom: {}, placements: [], components: [], makingCost: "", buildUpCents: null, ...over });
const view = (items: ItemView[], over: Partial<ScheduleView> = {}): ScheduleView => ({ projectId: "p", budgetCents: 1_000_000, gstInclusive: true, targetMarginBps: 2500, rooms: [{ id: "r1", name: "Living Room", budgetCents: null, items }], ...over });

describe("schedule view: status", () => {
  it("moves from not chosen through chosen, locked, approved and ordered", () => {
    expect(itemStatus(item())).toBe("not_chosen");
    expect(itemStatus(item({ options: [option({ selected: true })] }))).toBe("chosen");
    expect(itemStatus(item({ options: [option({ selected: true, locked: true })] }))).toBe("locked");
    expect(itemStatus(item({ approved: true, options: [option({ selected: true, locked: true })] }))).toBe("approved");
    expect(itemStatus(item({ approved: true, ordered: true, options: [option({ selected: true })] }))).toBe("ordered");
  });
  it("never calls an item approved or ordered when nothing is chosen", () => {
    expect(itemStatus(item({ approved: true, ordered: true }))).toBe("not_chosen");
  });
});

describe("schedule view: figures", () => {
  it("multiplies the chosen option by the quantity", () => {
    const f = itemFigures(item({ quantity: 3, options: [option({ selected: true })] }));
    expect(f.totalCents).toBe(1_650_000);
    expect(f.costCents).toBe(990_000);
    expect(f.marginCents).toBe(600_000);
    // $2,000 margin on $5,000 before GST.
    expect(f.marginBps).toBe(4000);
  });
  it("shows nothing when nothing is chosen, and no cost for people who may not see it", () => {
    expect(itemFigures(item()).totalCents).toBeNull();
    const f = itemFigures(item({ options: [option({ selected: true, costCents: null, marginCents: null })] }));
    expect(f.totalCents).toBe(550_000);
    expect(f.costCents).toBeNull();
    expect(f.marginBps).toBeNull();
  });
  it("works out the margin rate before GST", () => {
    expect(marginRate(200_000, 550_000)).toBe(4000);
    expect(marginRate(null, 550_000)).toBeNull();
    expect(marginRate(100, 0)).toBeNull();
  });
});

describe("schedule view: totals", () => {
  const items = [item({ id: "a", quantity: 2, options: [option({ selected: true })] }), item({ id: "b", options: [option({ id: "o2" })] }), item({ id: "c", options: [option({ id: "o3", selected: true, priced: false, costCents: null, marginCents: null })] })];
  it("counts items, chosen items and money for priced choices only", () => {
    const v0 = view(items);
    const sums = roomSums(v0, v0.rooms[0]);
    expect(sums.items).toBe(3);
    expect(sums.chosen).toBe(2);
    expect(sums.units).toBe(2);
    expect(sums.sellCents).toBe(1_100_000);
    expect(sums.sellExGstCents).toBe(1_000_000);
    expect(sums.costCents).toBe(660_000);
    expect(sums.marginCents).toBe(400_000);
    expect(sumsMarginBps(sums)).toBe(4000);
  });
  it("adds rooms together for the project, on the budget's GST basis", () => {
    const v = view(items);
    const two: ScheduleView = { ...v, rooms: [...v.rooms, { id: "r2", name: "Study", budgetCents: null, items: [item({ id: "d", roomId: "r2", options: [option({ id: "o4", selected: true })] })] }] };
    const sums = scheduleSums(two);
    expect(sums.sellCents).toBe(1_650_000);
    expect(spentAgainstBudget(sums, true)).toBe(1_650_000);
    expect(spentAgainstBudget(sums, false)).toBe(1_500_000);
  });
  it("has no margin rate with nothing sold", () => {
    expect(sumsMarginBps(scheduleSums(view([item()])))).toBeNull();
  });
});

describe("schedule view: changes shown before the server answers", () => {
  const start = view([item({ id: "a", options: [option({ id: "x", selected: true, locked: true }), option({ id: "y" })] }), item({ id: "b" })]);
  it("selects one option and clears the lock on the rest", () => {
    const next = applyChange(start, { kind: "choose", itemId: "a", optionId: "y", locked: false });
    expect(findItem(next, "a")!.item.options.map((o) => [o.id, o.selected, o.locked])).toEqual([
      ["x", false, false],
      ["y", true, false],
    ]);
    // The other item and the original are untouched.
    expect(findItem(next, "b")!.item).toBe(findItem(start, "b")!.item);
    expect(findItem(start, "a")!.item.options[0].selected).toBe(true);
  });
  it("clears a selection", () => {
    const next = applyChange(start, { kind: "choose", itemId: "a", optionId: null, locked: false });
    expect(findItem(next, "a")!.item.options.some((o) => o.selected)).toBe(false);
  });
  it("changes a quantity and the totals follow", () => {
    const next = applyChange(start, { kind: "quantity", itemId: "a", quantity: 4 });
    expect(scheduleSums(next).sellCents).toBe(2_200_000);
  });
  it("removes an option or an item", () => {
    expect(findItem(applyChange(start, { kind: "removeOption", itemId: "a", optionId: "x" }), "a")!.item.options.map((o) => o.id)).toEqual(["y"]);
    expect(findItem(applyChange(start, { kind: "removeItem", itemId: "a" }), "a")).toBeNull();
  });
  it("leaves the schedule alone when the item is not there", () => {
    expect(applyChange(start, { kind: "quantity", itemId: "zzz", quantity: 2 }).rooms[0]).toBe(start.rooms[0]);
  });
});

describe("schedule view: quantity text", () => {
  it("accepts whole numbers from 1 to 200 only", () => {
    expect(parseQuantity(" 12 ")).toBe(12);
    expect(parseQuantity("200")).toBe(200);
    for (const bad of ["0", "201", "1.5", "-2", "two", ""]) expect(parseQuantity(bad)).toBeNull();
  });
});

describe("schedule view: one item in several rooms", () => {
  const dining = item({ id: "chair", roomId: "r1", name: "Chair", quantity: 10, options: [option({ selected: true, sellCents: 110_000, costCents: 66_000, marginCents: 40_000 })], placements: [{ roomId: "r2", quantity: 4 }] });
  const v: ScheduleView = { projectId: "p", budgetCents: null, gstInclusive: true, targetMarginBps: 2500, rooms: [{ id: "r1", name: "Dining", budgetCents: null, items: [dining] }, { id: "r2", name: "Kitchen", budgetCents: null, items: [] }, { id: "r3", name: "Study", budgetCents: null, items: [] }] };
  it("gives each room a line with its own quantity", () => {
    expect(roomLines(v, v.rooms[0]).map((l) => [l.item.id, l.quantity, l.home])).toEqual([["chair", 6, true]]);
    expect(roomLines(v, v.rooms[1]).map((l) => [l.item.id, l.quantity, l.home])).toEqual([["chair", 4, false]]);
    expect(roomLines(v, v.rooms[2])).toEqual([]);
    expect(itemRooms(v, dining).map((r) => [r.room.name, r.quantity])).toEqual([
      ["Dining", 6],
      ["Kitchen", 4],
    ]);
  });
  it("rolls each room up by its share and the project up once", () => {
    const a = roomSums(v, v.rooms[0]);
    const b = roomSums(v, v.rooms[1]);
    const all = scheduleSums(v);
    expect(a.sellCents).toBe(660_000);
    expect(b.sellCents).toBe(440_000);
    expect(all.sellCents).toBe(1_100_000);
    expect(a.sellCents + b.sellCents).toBe(all.sellCents);
    expect(a.costCents + b.costCents).toBe(all.costCents);
    expect(a.marginCents + b.marginCents).toBe(all.marginCents);
    expect(a.units + b.units).toBe(10);
    // The item itself is counted once, in the room it belongs to.
    expect([a.items, b.items, all.items]).toEqual([1, 0, 1]);
    expect([a.chosen, b.chosen, all.chosen]).toEqual([1, 0, 1]);
  });
  it("trims what is placed elsewhere when the total drops below it", () => {
    const next = applyChange(v, { kind: "quantity", itemId: "chair", quantity: 3 });
    expect(findItem(next, "chair")!.item.placements).toEqual([{ roomId: "r2", quantity: 3 }]);
    expect(roomSums(next, next.rooms[0]).units + roomSums(next, next.rooms[1]).units).toBe(3);
  });
});

describe("schedule columns", () => {
  it("hides cost and margin from people who may not see costs", () => {
    expect(resolveColumns(scheduleColumns.ffe, { canSeeCosts: true, fields: [] }).map((c) => c.key)).toContain("margin");
    const keys = resolveColumns(scheduleColumns.ffe, { canSeeCosts: false, fields: [] }).map((c) => c.key);
    expect(keys).not.toContain("cost");
    expect(keys).not.toContain("margin");
    expect(columnDefs.cost.costOnly).toBe(true);
  });
});
