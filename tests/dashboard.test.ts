import { describe, expect, it } from "vitest";
import { boardGroups, nextDeadline, type BoardProject } from "@/lib/dashboard/board";
import { asksForAction, pickView, stepView, tabNote, todayCount, todayGroups, todayOrder, viewHref, viewsFor } from "@/lib/dashboard/sections";
import type { InboxItem } from "@/lib/inbox/group";
import type { AttentionItem } from "@/lib/tasks/attention-items";

const inbox = (id: string, kind: InboxItem["kind"] = "comment", extra: Partial<InboxItem> = {}): InboxItem => ({ id, kind, title: id, detail: "", projectName: "Sample Project", at: "2026-12-18T00:00:00Z", href: "/inbox", ...extra });
// Kinds are typed loosely here, so the planning kinds (at_risk, order_by) can be tested before or after they exist.
const attention = (id: string, kind: string, days = 0): AttentionItem => ({ id, kind: kind as AttentionItem["kind"], title: id, detail: "", projectName: "Sample Project", href: "/tasks", days });

describe("dashboard tabs", () => {
  it("offers Money only to people who may see Finance", () => {
    expect(viewsFor({ seesMoney: true })).toEqual(["today", "projects", "money", "studio"]);
    expect(viewsFor({ seesMoney: false })).toEqual(["today", "projects", "studio"]);
  });

  it("opens the section in the address, and Today for anything else", () => {
    const all = viewsFor({ seesMoney: true });
    expect(pickView("projects", all)).toBe("projects");
    expect(pickView("MONEY", all)).toBe("money");
    expect(pickView(["studio", "money"], all)).toBe("studio");
    expect(pickView(undefined, all)).toBe("today");
    expect(pickView("reports", all)).toBe("today");
    // A designer who follows a link to Money lands on Today.
    expect(pickView("money", viewsFor({ seesMoney: false }))).toBe("today");
  });

  it("keeps Today as the plain dashboard address", () => {
    expect(viewHref("today")).toBe("/dashboard");
    expect(viewHref("money")).toBe("/dashboard?view=money");
  });

  it("moves between tabs with the arrow keys, wrapping at the ends", () => {
    const views = viewsFor({ seesMoney: false });
    expect(stepView("today", "ArrowRight", views)).toBe("projects");
    expect(stepView("studio", "ArrowRight", views)).toBe("today");
    expect(stepView("today", "ArrowLeft", views)).toBe("studio");
    expect(stepView("projects", "End", views)).toBe("studio");
    expect(stepView("studio", "Home", views)).toBe("today");
    expect(stepView("today", "Enter", views)).toBeNull();
  });

  it("shows a quiet note only when something needs action", () => {
    const calm = { today: 0, atRisk: 0, overdueInvoices: 0 };
    expect(tabNote("today", calm)).toBeNull();
    expect(tabNote("projects", calm)).toBeNull();
    expect(tabNote("money", calm)).toBeNull();
    const busy = { today: 3, atRisk: 2, overdueInvoices: 1 };
    expect(tabNote("today", busy)).toBe("3 to do");
    expect(tabNote("projects", busy)).toBe("2 at risk");
    expect(tabNote("money", busy)).toBe("1 overdue");
    expect(tabNote("studio", busy)).toBeNull();
  });
});

describe("the Today list", () => {
  it("puts Needs You first, then overdue and due today, then order by and at risk, then waiting on others", () => {
    const groups = todayGroups({
      inbox: [inbox("comment:1")],
      attention: [attention("approval:1", "approval", 5), attention("task:2", "today"), attention("order:1", "order_by", 2), attention("task:1", "overdue", 3), attention("risk:1", "at_risk", 1), attention("request:1", "supplier", 9)],
    });
    expect(todayOrder(groups)).toEqual(["needsYou", "due", "planning", "waiting"]);
    expect(groups.due.map((i) => i.id)).toEqual(["task:1", "task:2"]);
    expect(groups.planning.map((i) => i.id)).toEqual(["risk:1", "order:1"]);
    expect(groups.waiting.map((i) => i.id)).toEqual(["approval:1", "request:1"]);
    expect(todayCount(groups)).toBe(7);
  });

  it("puts what has waited longest first within a kind", () => {
    const groups = todayGroups({ inbox: [], attention: [attention("task:a", "overdue", 1), attention("task:b", "overdue", 6), attention("task:c", "today")] });
    expect(groups.due.map((i) => i.id)).toEqual(["task:b", "task:a", "task:c"]);
  });

  it("lists an overdue task once, not again under Needs You", () => {
    const groups = todayGroups({ inbox: [inbox("task-overdue:7", "task", { problem: true }), inbox("task-overdue:8", "task", { problem: true })], attention: [attention("task:7", "overdue", 2)] });
    expect(groups.needsYou.map((i) => i.id)).toEqual(["task-overdue:8"]);
    expect(groups.due.map((i) => i.id)).toEqual(["task:7"]);
  });

  it("keeps finished work out of Needs You, but anything late or gone wrong stays", () => {
    expect(asksForAction(inbox("render:1", "render"))).toBe(false);
    expect(asksForAction(inbox("enquiry:1", "enquiry"))).toBe(true);
    expect(asksForAction(inbox("decision:1", "decision"))).toBe(true);
    expect(asksForAction(inbox("invoice:1", "invoice", { problem: true }))).toBe(true);
    const groups = todayGroups({ inbox: [inbox("render:1", "render"), inbox("mail:1", "mail")], attention: [] });
    expect(groups.needsYou.map((i) => i.id)).toEqual(["mail:1"]);
  });

  it("is empty, so the page says you are up to date, when every list is clear", () => {
    const groups = todayGroups({ inbox: [inbox("scheme:1", "scheme")], attention: [] });
    expect(todayOrder(groups)).toEqual([]);
    expect(todayCount(groups)).toBe(0);
  });

  it("leaves out an attention kind it does not know rather than guessing", () => {
    const groups = todayGroups({ inbox: [], attention: [attention("x:1", "something_new")] });
    expect(todayCount(groups)).toBe(0);
  });
});

describe("the Projects section", () => {
  const today = "2026-12-18";
  const project = (id: string, stage: string, extra: Partial<BoardProject> = {}): BoardProject => ({ id, name: id, stage, clientName: null, targetDate: null, designer: null, nextTask: null, ...extra });

  it("takes the sooner of the next task and the target date", () => {
    expect(nextDeadline({ targetDate: "2027-02-01", nextTask: { title: "Measure up", dueDate: "2026-12-21" } }, today)).toEqual({ on: "2026-12-21", what: "Measure up" });
    expect(nextDeadline({ targetDate: "2026-12-20", nextTask: { title: "Measure up", dueDate: "2026-12-21" } }, today)).toEqual({ on: "2026-12-20", what: "Target Date" });
    expect(nextDeadline({ targetDate: "2026-12-01", nextTask: null }, today)).toBeNull();
  });

  it("groups running projects by stage and counts those at risk or late", () => {
    const board = boardGroups(
      [
        project("Late Job", "concept", { targetDate: "2026-12-10" }),
        project("Soon Job", "selection", { targetDate: "2027-01-05" }),
        project("Calm Job", "selection", { targetDate: "2027-06-01" }),
        project("Done Job", "complete"),
      ],
      today,
    );
    expect(board.total).toBe(3);
    expect(board.atRisk).toBe(2);
    expect(board.groups.map((g) => g.stage)).not.toContain("complete");
    const selection = board.groups.find((g) => g.stage === "selection")!;
    expect(selection.rows.map((r) => [r.name, r.statusLabel])).toEqual([
      ["Soon Job", "At Risk"],
      ["Calm Job", "On Track"],
    ]);
    expect(board.groups.find((g) => g.stage === "concept")!.rows[0].statusLabel).toBe("Late");
  });
});
