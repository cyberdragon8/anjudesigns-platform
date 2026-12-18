import { describe, expect, it } from "vitest";
import { toLeadCard } from "@/lib/leads/cards";
import { extractLeadHeuristic } from "@/lib/leads/extract";
import { canMarkLost, canMarkSigned, canReopen, leadStatuses, pipelineTotals, proposalState, proposalStateDetail, statusAfter, type LeadEvent, type LeadStatus } from "@/lib/leads/pipeline";
import { leadSchema, lostReasonText, lostSchema } from "@/lib/validation/leads";

const day = 24 * 60 * 60 * 1000;
const now = new Date("2026-12-18T00:00:00Z");
const request = (over: Partial<{ status: string; expiresAt: Date; sentAt: Date; respondedAt: Date | null; firstViewedAt: Date | null; lastViewedAt: Date | null }> = {}) => ({
  status: "sent",
  sentAt: new Date(now.getTime() - 2 * day),
  expiresAt: new Date(now.getTime() + 12 * day),
  respondedAt: null,
  firstViewedAt: null,
  lastViewedAt: null,
  ...over,
});

describe("lead pipeline", () => {
  const cases: [LeadStatus, LeadEvent, LeadStatus][] = [
    ["new", "proposal_started", "proposal_drafted"],
    ["proposal_drafted", "proposal_started", "proposal_drafted"],
    ["proposal_sent", "proposal_started", "proposal_sent"],
    ["lost", "proposal_started", "proposal_drafted"],
    ["new", "proposal_sent", "proposal_sent"],
    ["proposal_drafted", "proposal_sent", "proposal_sent"],
    ["proposal_sent", "proposal_cancelled", "proposal_drafted"],
    ["proposal_sent", "proposal_declined", "proposal_drafted"],
    ["new", "proposal_declined", "new"],
    ["proposal_sent", "proposal_signed", "signed"],
    ["lost", "marked_signed", "signed"],
    ["proposal_sent", "marked_lost", "lost"],
    ["lost", "reopened", "new"],
  ];
  it.each(cases)("from %s, %s leads to %s", (from, event, to) => {
    expect(statusAfter(from, event)).toBe(to);
  });

  it("reopens to Proposal Drafted when the lead already has a proposal", () => {
    expect(statusAfter("lost", "reopened", { hasProposals: true })).toBe("proposal_drafted");
  });

  it("keeps a signed lead signed whatever happens next", () => {
    for (const event of ["proposal_started", "proposal_sent", "proposal_cancelled", "proposal_declined", "marked_lost", "reopened"] as LeadEvent[]) expect(statusAfter("signed", event)).toBe("signed");
  });

  it("only offers the moves that make sense", () => {
    expect(leadStatuses.filter(canMarkLost)).toEqual(["new", "proposal_drafted", "proposal_sent"]);
    expect(leadStatuses.filter(canReopen)).toEqual(["lost"]);
    expect(leadStatuses.filter(canMarkSigned)).toEqual(["new", "proposal_drafted", "proposal_sent", "lost"]);
  });
});

describe("where a proposal is up to", () => {
  it("is a draft until it is sent, and again after a request is cancelled", () => {
    expect(proposalState("draft", null, now)).toBe("draft");
    expect(proposalState("draft", request({ status: "cancelled" }), now)).toBe("draft");
  });

  it("is sent, then viewed once the link is opened, then expired when the link runs out", () => {
    expect(proposalState("sent", request(), now)).toBe("sent");
    expect(proposalState("sent", request({ firstViewedAt: new Date(now.getTime() - day), lastViewedAt: new Date(now.getTime() - day) }), now)).toBe("viewed");
    expect(proposalState("sent", request({ expiresAt: new Date(now.getTime() - 1000), firstViewedAt: new Date(now.getTime() - day) }), now)).toBe("expired");
  });

  it("is signed or declined once the client answers", () => {
    expect(proposalState("signed", request({ status: "signed" }), now)).toBe("signed");
    expect(proposalState("sent", request({ status: "signed" }), now)).toBe("signed");
    expect(proposalState("declined", request({ status: "declined" }), now)).toBe("declined");
  });

  it("describes it in one line", () => {
    expect(proposalStateDetail("sent", request())).toMatch(/^Sent 16 Dec 2026, open until 30 Dec 2026$/);
    expect(proposalStateDetail("viewed", request({ firstViewedAt: new Date("2026-12-17T01:00:00Z"), lastViewedAt: new Date("2026-12-17T23:00:00Z") }))).toBe("First opened 17 Dec 2026, last opened 18 Dec 2026, open until 30 Dec 2026");
    expect(proposalStateDetail("expired", request({ expiresAt: new Date("2026-12-10T00:00:00Z") }))).toBe("Link expired 10 Dec 2026, never opened");
    expect(proposalStateDetail("draft", null)).toBe("Not sent yet");
  });
});

describe("pipeline totals", () => {
  it("adds up fees and budgets for open leads only", () => {
    const totals = pipelineTotals([
      { status: "new", budgetCents: 50_000_00, feeCents: null },
      { status: "proposal_sent", budgetCents: 80_000_00, feeCents: 8_500_00 },
      { status: "proposal_drafted", budgetCents: null, feeCents: 4_000_00 },
      { status: "signed", budgetCents: 100_000_00, feeCents: 12_000_00 },
      { status: "lost", budgetCents: 30_000_00, feeCents: 3_000_00 },
    ]);
    expect(totals.open).toBe(3);
    expect(totals.openFeeCents).toBe(12_500_00);
    expect(totals.openBudgetCents).toBe(130_000_00);
    expect(totals.byStatus.signed).toEqual({ count: 1, feeCents: 12_000_00, budgetCents: 100_000_00 });
    expect(totals.byStatus.lost.count).toBe(1);
  });
});

describe("lead cards", () => {
  it("shows the newest proposal's state and fee", () => {
    const card = toLeadCard({
      lead: { id: "l1", clientName: "Alex and Sam Example", contactName: "Alex Example", email: "alex@example.com", phone: null, siteAddress: "12 Sample Street", source: "instagram", proposalType: null, rooms: ["Living Room", "Study"], budgetCents: 60_000_00, projectId: null, updatedAt: now },
      status: "proposal_sent",
      agreement: { id: "a1", version: 2, type: "full_interior_design", content: { fee: { exGstCents: 9_000_00 } } },
      request: request(),
      proposal: "sent",
    });
    expect(card.statusLabel).toBe("Proposal Sent");
    expect(card.typeLabel).toBe("Full Interior Design");
    expect(card.source).toBe("Instagram");
    expect(card.rooms).toBe(2);
    expect(card.feeCents).toBe(9_000_00);
    expect(card.contact).toBe("Alex Example, alex@example.com");
    expect(card.proposal).toMatchObject({ id: "a1", version: 2, label: "Sent" });
  });
});

describe("reading an enquiry without AI", () => {
  // A made up enquiry.
  const enquiry = `Hi there,

We found you on Instagram and love your work. We have just bought 12 Sample Street, Exampleton QLD 4000 and would like help furnishing and styling the living room, dining room and main bedroom, plus the kids' rooms. Our budget is around $45k.

You can reach me on 0400 000 000 or alex@example.com.

Thanks,
Alex Example`;

  it("finds the contact details, address, rooms, budget, type and source", () => {
    const d = extractLeadHeuristic(enquiry);
    expect(d.email).toBe("alex@example.com");
    expect(d.phone).toBe("0400 000 000");
    expect(d.siteAddress).toBe("12 Sample Street, Exampleton QLD 4000");
    expect(d.rooms).toEqual(["Living Room", "Dining Room", "Main Bedroom", "Kids' Rooms"]);
    expect(d.budget).toBe("45000");
    expect(d.proposalType).toBe("furniture_styling");
    expect(d.source).toBe("instagram");
    expect(d.clientName).toBe("Alex Example");
    expect(d.notes).toContain("Our budget is around $45k.");
  });

  it("leaves out what is not there", () => {
    const d = extractLeadHeuristic("Hello, could you tell me more about your services? We are thinking about a renovation of our kitchen next year.");
    expect(d.email).toBe("");
    expect(d.phone).toBe("");
    expect(d.budget).toBe("");
    expect(d.clientName).toBe("");
    expect(d.proposalType).toBe("interiors_finishes");
    expect(d.rooms).toEqual(["Kitchen"]);
  });

  it("is always the same for the same text", () => {
    expect(extractLeadHeuristic(enquiry)).toEqual(extractLeadHeuristic(enquiry));
  });
});

describe("lead validation", () => {
  const valid = { clientName: "Alex Example", contactName: "", email: "", phone: "", siteAddress: "", source: "referral", proposalType: "", rooms: "", budget: "", notes: "" };

  it("needs only a client name", () => {
    expect(leadSchema.safeParse(valid).success).toBe(true);
    expect(leadSchema.safeParse({ ...valid, clientName: "A" }).success).toBe(false);
  });

  it("checks email, phone, budget and choices", () => {
    expect(leadSchema.safeParse({ ...valid, email: "alex@" }).success).toBe(false);
    expect(leadSchema.safeParse({ ...valid, phone: "call me" }).success).toBe(false);
    expect(leadSchema.safeParse({ ...valid, budget: "lots" }).success).toBe(false);
    expect(leadSchema.safeParse({ ...valid, source: "billboard" }).success).toBe(false);
    expect(leadSchema.safeParse({ ...valid, proposalType: "furniture_styling", budget: "45,000" }).success).toBe(true);
  });

  it("records why a lead was lost in plain words", () => {
    const parsed = lostSchema.parse({ reason: "budget", detail: "Wanted to wait a year" });
    expect(lostReasonText(parsed)).toBe("Budget: Wanted to wait a year");
    expect(lostReasonText(lostSchema.parse({ reason: "chose_another", detail: "" }))).toBe("Chose Another Designer");
    expect(lostSchema.safeParse({ reason: "", detail: "" }).success).toBe(false);
  });
});
