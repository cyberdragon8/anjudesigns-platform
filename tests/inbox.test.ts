import { describe, expect, it } from "vitest";
import { countUnread, everyKindHasAFilter, filterItems, groupByWhen, inboxFilters, isFilterKey, isUnread, oneLine, overdueFrom, schemeBatchItems, sortNewestFirst, todayIn, whenLabel, type InboxItem, type SchemeRow } from "@/lib/inbox/group";

const item = (id: string, at: string, kind: InboxItem["kind"] = "comment"): InboxItem => ({ id, kind, title: id, detail: "", projectName: "Sample Project", at, href: "/inbox" });

// 10:00 am on Friday 18 December 2026 in Brisbane (UTC+10, no daylight saving).
const now = new Date("2026-12-18T00:00:00Z");

describe("inbox ordering", () => {
  it("sorts newest first and keeps a stable order for the same moment", () => {
    const sorted = sortNewestFirst([item("b", "2026-12-17T01:00:00Z"), item("c", "2026-12-18T01:00:00Z"), item("a", "2026-12-17T01:00:00Z")]);
    expect(sorted.map((i) => i.id)).toEqual(["c", "a", "b"]);
  });
});

describe("what counts as new", () => {
  const items = [item("old", "2026-12-10T00:00:00Z"), item("edge", "2026-12-15T00:00:00Z"), item("fresh", "2026-12-17T23:00:00Z")];

  it("treats everything as new when the inbox has never been seen", () => {
    expect(countUnread(items, null)).toBe(3);
    expect(countUnread(items, undefined)).toBe(3);
  });

  it("counts only items after the last time it was marked as seen", () => {
    expect(countUnread(items, new Date("2026-12-15T00:00:00Z"))).toBe(1);
    expect(countUnread(items, "2026-12-14T23:59:59Z")).toBe(2);
    expect(isUnread(items[1], "2026-12-15T00:00:00Z")).toBe(false);
  });

  it("counts nothing once everything has been seen", () => {
    expect(countUnread(items, now)).toBe(0);
    expect(countUnread([], null)).toBe(0);
  });
});

describe("grouping by day in Brisbane", () => {
  it("splits into Today, This Week and Earlier and leaves out empty groups", () => {
    const groups = groupByWhen(
      [
        item("this-morning", "2026-12-17T21:00:00Z"), // 7 am on the 18th in Brisbane
        item("yesterday-evening", "2026-12-17T09:00:00Z"), // 7 pm on the 17th
        item("six-days", "2026-12-12T02:00:00Z"),
        item("seven-days", "2026-12-11T02:00:00Z"),
      ],
      now,
    );
    expect(groups.map((g) => [g.label, g.items.map((i) => i.id)])).toEqual([
      ["Today", ["this-morning"]],
      ["This Week", ["yesterday-evening", "six-days"]],
      ["Earlier", ["seven-days"]],
    ]);
  });

  it("uses the Brisbane calendar, not UTC", () => {
    // 11 pm UTC on the 17th is already 9 am on the 18th in Brisbane.
    expect(groupByWhen([item("x", "2026-12-17T23:00:00Z")], now)[0].label).toBe("Today");
    // 1:59 pm UTC on the 17th is 11:59 pm on the 17th in Brisbane.
    expect(groupByWhen([item("y", "2026-12-17T13:59:00Z")], now)[0].label).toBe("This Week");
  });

  it("puts anything dated in the future under Today", () => {
    expect(groupByWhen([item("z", "2026-12-25T00:00:00Z")], now)[0].label).toBe("Today");
  });

  it("returns no groups for no items", () => {
    expect(groupByWhen([], now)).toEqual([]);
  });
});

describe("labels", () => {
  it("says when in plain words", () => {
    expect(whenLabel("2026-12-17T23:30:00Z", now)).toMatch(/^9:30\sam$/);
    expect(whenLabel("2026-12-17T03:00:00Z", now)).toBe("Yesterday");
    expect(whenLabel("2026-12-14T03:00:00Z", now)).toBe("Monday");
    expect(whenLabel("2026-11-02T03:00:00Z", now)).toBe("2 Nov");
  });

  it("trims long text to one line on a word", () => {
    expect(oneLine("  Could we\n\nsee a darker   fabric?  ")).toBe("Could we see a darker fabric?");
    const long = oneLine("word ".repeat(60), 40);
    expect(long.length).toBeLessThanOrEqual(43);
    expect(long.endsWith("word...")).toBe(true);
    expect(oneLine(null)).toBe("");
  });
});

describe("filters", () => {
  const items = [item("c", "2026-12-17T00:00:00Z", "comment"), item("p", "2026-12-17T00:00:00Z", "plan"), item("d", "2026-12-17T00:00:00Z", "document"), item("i", "2026-12-17T00:00:00Z", "invoice")];

  it("shows the kinds that share a chip together", () => {
    expect(filterItems(items, "plan").map((i) => i.id)).toEqual(["p", "d"]);
    expect(filterItems(items, "money").map((i) => i.id)).toEqual(["i"]);
    expect(filterItems(items, null)).toHaveLength(4);
  });

  it("accepts only known filter names from the address bar", () => {
    expect(isFilterKey("comment")).toBe(true);
    expect(isFilterKey("drop table")).toBe(false);
    expect(isFilterKey(undefined)).toBe(false);
  });
});

describe("scheme batches", () => {
  const base = { error: null, projectId: "p1", projectName: "Sample Project", roomId: "r1", roomName: "Living Room" };
  const row = (id: string, batchId: string, status: SchemeRow["status"], minutes = 0): SchemeRow => ({ ...base, id, batchId, status, createdAt: new Date(Date.parse("2026-12-17T00:00:00Z") + minutes * 60_000) });

  it("makes one item per finished batch, timed by its latest scheme", () => {
    const items = schemeBatchItems([row("a", "b1", "ready"), row("b", "b1", "ready", 2), row("c", "b1", "failed", 1)]);
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ id: "scheme:b1", title: "Schemes Ready for Living Room", href: "/projects/p1/rooms/r1/schemes", at: "2026-12-17T00:02:00.000Z" });
    expect(items[0].detail).toContain("2 schemes are ready");
  });

  it("skips batches still being made or already chosen from", () => {
    expect(schemeBatchItems([row("a", "b1", "ready"), row("b", "b1", "proposing")])).toEqual([]);
    expect(schemeBatchItems([row("a", "b1", "chosen"), row("b", "b1", "ready")])).toEqual([]);
    expect(schemeBatchItems([row("a", "b1", "set_aside")])).toEqual([]);
  });

  it("flags a batch where every scheme failed", () => {
    const [failed] = schemeBatchItems([{ ...row("a", "b2", "failed"), error: "The catalogue has no sofas." }]);
    expect(failed).toMatchObject({ title: "Schemes Failed for Living Room", detail: "The catalogue has no sofas.", problem: true });
  });
});

describe("overdue invoices", () => {
  it("become overdue at the start of the day after they were due, in Brisbane", () => {
    expect(overdueFrom("2026-12-16")).toBe("2026-12-16T14:00:00.000Z");
  });

  it("compare against today's Brisbane date", () => {
    expect(todayIn(new Date("2026-12-17T14:30:00Z"))).toBe("2026-12-18");
    expect(todayIn(new Date("2026-12-17T13:30:00Z"))).toBe("2026-12-17");
  });
});

describe("foldRepeats", () => {
  it("folds the same thing on the same project into one entry with a count, keeping order", async () => {
    const { foldRepeats } = await import("@/lib/inbox/group");
    const a = { kind: "scheme" as const, title: "Schemes Ready for Lounge", projectName: "Coastal Home" };
    const b = { kind: "render" as const, title: "Render Finished for Lounge", projectName: "Coastal Home" };
    const folded = foldRepeats([a, b, { ...a }, { ...b, projectName: "City Flat" }]);
    expect(folded.map((f) => [f.item.title, f.item.projectName, f.count])).toEqual([
      ["Schemes Ready for Lounge", "Coastal Home", 2],
      ["Render Finished for Lounge", "Coastal Home", 1],
      ["Render Finished for Lounge", "City Flat", 1],
    ]);
  });
});

describe("inbox filters", () => {
  it("puts each kind under exactly one filter", () => {
    const kinds = inboxFilters.flatMap((f) => [...f.kinds]);
    expect(new Set(kinds).size).toBe(kinds.length);
    expect(everyKindHasAFilter).toBe(true);
    for (const kind of ["mail", "signature", "price_alert", "sample"]) expect(kinds, kind).toContain(kind);
  });

  it("has no two filters with the same key or label", () => {
    expect(new Set(inboxFilters.map((f) => f.key)).size).toBe(inboxFilters.length);
    expect(new Set(inboxFilters.map((f) => f.label)).size).toBe(inboxFilters.length);
  });
});
