import { describe, expect, it } from "vitest";
import { filterItems, isFilterKey, type InboxItem } from "@/lib/inbox/group";
import { isUnreadFor, unreadByProject, unreadCount, unreadText } from "@/lib/messages/unread";
import { isIssued, isOverdue, isOwing } from "@/lib/portal/invoices";
import { clientStages, clientTimeline } from "@/lib/portal/timeline";
import { stages } from "@/lib/validation/projects";
import { MESSAGE_MAX, messageSchema } from "@/lib/validation/messages";

describe("client timeline", () => {
  it("has a plain step for every project stage, in the same order", () => {
    expect(clientStages.map((s) => s.value)).toEqual(stages.map((s) => s.value));
    for (const s of clientStages) expect(s.text.length).toBeGreaterThan(10);
  });

  it("marks earlier steps done, the stage current and later ones still to come", () => {
    const t = clientTimeline("selection");
    expect(t.steps.map((s) => s.state)).toEqual(["done", "done", "current", "upcoming", "upcoming", "upcoming", "upcoming"]);
    expect(t.current.label).toBe("Selection");
    expect(t.position).toBe(3);
    expect(t.progressText).toBe("Step 3 of 7");
  });

  it("handles the first and last stages", () => {
    expect(clientTimeline("brief").steps.filter((s) => s.state === "done")).toHaveLength(0);
    const done = clientTimeline("complete");
    expect(done.steps.filter((s) => s.state === "done")).toHaveLength(6);
    expect(done.current.value).toBe("complete");
    expect(done.progressText).toBe("Step 7 of 7");
  });

  it("shows an unknown or missing stage as the first step", () => {
    expect(clientTimeline("archived").current.value).toBe("brief");
    expect(clientTimeline(null).current.value).toBe("brief");
  });

  it("uses no dashes in what clients read", () => {
    for (const s of clientStages) expect(/[–—]/.test(`${s.label} ${s.text}`)).toBe(false);
  });
});

describe("unread messages", () => {
  const fromStudio = { fromStudio: true, readByClientAt: null, readByStudioAt: "2026-12-18T00:00:00Z" };
  const fromClient = { fromStudio: false, readByClientAt: "2026-12-18T00:00:00Z", readByStudioAt: null };

  it("counts only what the other side wrote and this side has not read", () => {
    expect(isUnreadFor(fromStudio, "client")).toBe(true);
    expect(isUnreadFor(fromStudio, "studio")).toBe(false);
    expect(isUnreadFor(fromClient, "studio")).toBe(true);
    expect(isUnreadFor(fromClient, "client")).toBe(false);
    expect(unreadCount([fromStudio, fromStudio, fromClient], "client")).toBe(2);
    expect(unreadCount([fromStudio, fromClient], "studio")).toBe(1);
  });

  it("stops counting once read", () => {
    expect(unreadCount([{ ...fromStudio, readByClientAt: new Date() }], "client")).toBe(0);
    expect(unreadCount([{ ...fromClient, readByStudioAt: new Date() }], "studio")).toBe(0);
  });

  it("counts per project and leaves out projects with nothing new", () => {
    const counts = unreadByProject(
      [
        { ...fromStudio, projectId: "a" },
        { ...fromStudio, projectId: "a" },
        { ...fromStudio, projectId: "b", readByClientAt: new Date() },
        { ...fromClient, projectId: "c" },
      ],
      "client",
    );
    expect([...counts]).toEqual([["a", 2]]);
  });

  it("says the count in plain words", () => {
    expect(unreadText(0)).toBe("");
    expect(unreadText(1)).toBe("1 new message");
    expect(unreadText(3)).toBe("3 new messages");
  });
});

describe("message validation", () => {
  it("trims and accepts a normal message", () => {
    expect(messageSchema.parse({ body: "  Could we see the rug in a lighter colour?  " }).body).toBe("Could we see the rug in a lighter colour?");
  });

  it("rejects an empty message and one over the limit", () => {
    expect(messageSchema.safeParse({ body: "   " }).success).toBe(false);
    expect(messageSchema.safeParse({}).success).toBe(false);
    expect(messageSchema.safeParse({ body: "a".repeat(MESSAGE_MAX) }).success).toBe(true);
    const long = messageSchema.safeParse({ body: "a".repeat(MESSAGE_MAX + 1) });
    expect(long.success).toBe(false);
    expect(long.error?.issues[0].message).toBe("Keep your message under 4,000 characters");
  });
});

describe("client invoices", () => {
  const base = { status: "in_xero", xeroStatus: "AUTHORISED", totalCents: 110_000, paidCents: 0, dueDate: "2026-12-20" };

  it("shows only issued invoices", () => {
    expect(isIssued(base)).toBe(true);
    expect(isIssued({ ...base, status: "draft" })).toBe(false);
    expect(isIssued({ ...base, status: "voided" })).toBe(false);
    expect(isIssued({ ...base, xeroStatus: "DRAFT" })).toBe(false);
    expect(isIssued({ ...base, xeroStatus: "SUBMITTED" })).toBe(false);
  });

  it("knows what is still to pay and what is late", () => {
    expect(isOwing(base)).toBe(true);
    expect(isOwing({ ...base, status: "paid", paidCents: 110_000 })).toBe(false);
    expect(isOwing({ ...base, status: "part_paid", paidCents: 50_000 })).toBe(true);
    expect(isOverdue(base, "2026-12-20")).toBe(false);
    expect(isOverdue(base, "2026-12-21")).toBe(true);
    expect(isOverdue({ ...base, status: "paid", paidCents: 110_000 }, "2027-01-01")).toBe(false);
  });
});

describe("client messages in the studio inbox", () => {
  it("has its own filter", () => {
    expect(isFilterKey("message")).toBe(true);
    const items: InboxItem[] = [
      { id: "message:1", kind: "message", title: "Message From a Client", detail: "", projectName: "Sample Project", at: "2026-12-18T00:00:00Z", href: "/projects/p#messages" },
      { id: "comment:1", kind: "comment", title: "Comment", detail: "", projectName: "Sample Project", at: "2026-12-18T00:00:00Z", href: "/inbox" },
    ];
    expect(filterItems(items, "message").map((i) => i.id)).toEqual(["message:1"]);
  });
});
