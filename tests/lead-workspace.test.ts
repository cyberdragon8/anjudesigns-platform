import { describe, expect, it } from "vitest";
import {
  agreementUpdatesFromLead,
  budgetRanges,
  feeBasisShort,
  sendChecklist,
  timings,
  emptyLead,
  fillFromEnquiry,
  hasRoom,
  leadInputOf,
  leadProposalPreview,
  noteKeys,
  noteLine,
  proposalReadiness,
  setNoteLine,
  stepAfter,
  stepForLeadField,
  toggleRoom,
  workspaceSteps,
} from "@/lib/leads/workspace";
import { defaultProposalSettings } from "@/lib/proposals/defaults";
import { renderAgreement } from "@/lib/proposals/render";
import type { LeadInput } from "@/lib/validation/leads";

const lead = (patch: Partial<LeadInput> = {}): LeadInput => ({
  ...emptyLead,
  clientName: "Sam Example",
  ...patch,
});

describe("workspace steps", () => {
  it("runs Client, Project, Proposal, Send and stops at each end", () => {
    expect(workspaceSteps.map((s) => s.label)).toEqual(["Client", "Project", "Proposal", "Send"]);
    expect(stepAfter("client", 1)).toBe("project");
    expect(stepAfter("send", 1)).toBe("send");
    expect(stepAfter("client", -1)).toBe("client");
    expect(stepAfter("proposal", -1)).toBe("project");
  });

  it("opens the step with a field's problem", () => {
    expect(stepForLeadField("clientName")).toBe("client");
    expect(stepForLeadField("email")).toBe("client");
    expect(stepForLeadField("rooms")).toBe("project");
    expect(stepForLeadField("budget")).toBe("project");
  });

  it("writes tooltips with no dashes", () => {
    for (const s of workspaceSteps) expect(/[–—]/.test(s.text)).toBe(false);
  });
});

describe("room chips", () => {
  it("adds a room once and takes it out again, ignoring case", () => {
    expect(toggleRoom("", "Kitchen")).toBe("Kitchen");
    expect(toggleRoom("Living Room, Kitchen", "kitchen")).toBe("Living Room");
    expect(toggleRoom("Living Room", "Study")).toBe("Living Room, Study");
    expect(hasRoom("living room, Study", "Living Room")).toBe(true);
    expect(hasRoom("Study", "Kitchen")).toBe(false);
  });
});

describe("answers kept as lines in the notes", () => {
  it("adds a line under the notes after a blank line, then under other answers", () => {
    const one = setNoteLine("Wants a calm living room.", noteKeys.timing, "Within 3 Months");
    expect(one).toBe("Wants a calm living room.\n\nTiming: Within 3 Months");
    const two = setNoteLine(one, noteKeys.kind, "Renovation");
    expect(two).toBe("Wants a calm living room.\n\nTiming: Within 3 Months\nKind of Project: Renovation");
    expect(setNoteLine("", noteKeys.budget, "$25,000 to $50,000")).toBe("Budget Range: $25,000 to $50,000");
  });

  it("changes a line where it is, and takes it out", () => {
    const notes = "Website enquiry.\n\nSuburb: Exampleton\nTiming: Flexible\nAgreed to Be Contacted: Yes";
    expect(noteLine(notes, noteKeys.timing)).toBe("Flexible");
    expect(setNoteLine(notes, noteKeys.timing, "Within 3 Months")).toBe("Website enquiry.\n\nSuburb: Exampleton\nTiming: Within 3 Months\nAgreed to Be Contacted: Yes");
    expect(setNoteLine(notes, noteKeys.timing, null)).toBe("Website enquiry.\n\nSuburb: Exampleton\nAgreed to Be Contacted: Yes");
    expect(setNoteLine("Just notes", noteKeys.timing, null)).toBe("Just notes");
    expect(noteLine("Just notes", noteKeys.timing)).toBeNull();
  });

  it("leaves the website's Project Type line alone", () => {
    const notes = "Project Type: Full Interior Design";
    expect(noteLine(notes, noteKeys.kind)).toBeNull();
    expect(setNoteLine(notes, noteKeys.kind, "Renovation")).toBe("Project Type: Full Interior Design\n\nKind of Project: Renovation");
  });
});

describe("filling from a pasted enquiry", () => {
  const draft = {
    clientName: "Rowan Example",
    contactName: "Rowan Example",
    email: "rowan@example.test",
    phone: "0412345678",
    siteAddress: "",
    source: "instagram" as const,
    proposalType: "" as const,
    rooms: ["Living Room", "Kitchen"],
    budget: "45000",
    notes: "Wants help styling.",
  };

  it("fills only what the enquiry states and marks what it filled", () => {
    const { values, filled } = fillFromEnquiry(lead({ clientName: "", siteAddress: "9 Sample Road", rooms: "Kitchen" }), draft);
    expect(values.clientName).toBe("Rowan Example");
    expect(values.contactName).toBe("");
    expect(values.siteAddress).toBe("9 Sample Road");
    expect(values.rooms).toBe("Kitchen, Living Room");
    expect(values.source).toBe("instagram");
    expect(values.phone).toBe("0412 345 678");
    expect(filled).toEqual(expect.arrayContaining(["clientName", "email", "phone", "source", "rooms", "budget", "notes"]));
    expect(filled).not.toContain("siteAddress");
    expect(filled).not.toContain("proposalType");
  });

  it("adds the notes under notes already there, once", () => {
    const first = fillFromEnquiry(lead({ notes: "Called on Monday." }), draft).values;
    expect(first.notes).toBe("Called on Monday.\n\nWants help styling.");
    expect(fillFromEnquiry(first, draft).values.notes).toBe(first.notes);
  });
});

describe("the proposal before it is written", () => {
  const settings = defaultProposalSettings;
  const finance = { gstRegistered: true, depositBps: 5000 };

  it("uses the studio's standard wording, the lead's details and the suggested fee", () => {
    const { content, fee } = leadProposalPreview({
      settings,
      finance,
      lead: lead({
        siteAddress: "14 Example Avenue",
        rooms: "Living Room, Dining Room",
        budget: "45000",
      }),
      type: "furniture_styling",
    });
    expect(content.client.name).toBe("Sam Example");
    expect(content.siteAddress).toBe("14 Example Avenue");
    expect(content.rooms).toEqual(["Living Room", "Dining Room"]);
    expect(content.budget.cents).toBe(4_500_000);
    expect(content.fee.exGstCents).toBe(fee.cents);
    expect(content.scope).toEqual(settings.types.furniture_styling.scope);
    const doc = renderAgreement(content, "furniture_styling");
    expect(doc.typeLabel).toBe("Furniture and Styling");
  });

  it("copes with a blank lead", () => {
    const { content } = leadProposalPreview({
      settings,
      finance,
      lead: emptyLead,
      type: "full_interior_design",
    });
    expect(content.rooms).toEqual([]);
    expect(content.budget.cents).toBeNull();
  });
});

describe("a lead change carried into a started proposal", () => {
  it("copies only what changed", () => {
    const prev = lead({
      email: "a@example.test",
      siteAddress: "1 Old Road",
      rooms: "Kitchen",
    });
    expect(agreementUpdatesFromLead(prev, { ...prev }, { clientAddress: "1 Old Road", siteAddress: "1 Old Road" })).toEqual([]);
    expect(agreementUpdatesFromLead(prev, { ...prev, email: "b@example.test" }, { clientAddress: "", siteAddress: "" })).toEqual([["client.email", "b@example.test"]]);
    expect(agreementUpdatesFromLead(prev, { ...prev, rooms: "Kitchen, Study", budget: "9000" }, { clientAddress: "", siteAddress: "" })).toEqual([
      ["rooms", "Kitchen, Study"],
      ["budgetAmount", "9000"],
    ]);
  });

  it("moves the client's address with the site address only while they match", () => {
    const prev = lead({ siteAddress: "1 Old Road" });
    const next = { ...prev, siteAddress: "2 New Street" };
    expect(
      agreementUpdatesFromLead(prev, next, {
        clientAddress: "1 Old Road",
        siteAddress: "1 Old Road",
      }),
    ).toEqual([
      ["siteAddress", "2 New Street"],
      ["client.address", "2 New Street"],
    ]);
    expect(
      agreementUpdatesFromLead(prev, next, {
        clientAddress: "PO Box 1",
        siteAddress: "1 Old Road",
      }),
    ).toEqual([["siteAddress", "2 New Street"]]);
  });

  it("addresses the contact only when they are not the client", () => {
    const prev = lead({ contactName: "" });
    expect(agreementUpdatesFromLead(prev, { ...prev, contactName: "Alex" }, { clientAddress: "", siteAddress: "" })).toEqual([["client.attention", "Alex"]]);
    expect(agreementUpdatesFromLead(prev, { ...prev, contactName: "Sam Example" }, { clientAddress: "", siteAddress: "" })).toEqual([["client.attention", ""]]);
  });
});

describe("a saved lead as form values", () => {
  it("turns nulls into blanks and cents into an amount", () => {
    const values = leadInputOf({
      clientName: "Sam",
      contactName: null,
      email: null,
      phone: null,
      siteAddress: null,
      source: "referral",
      proposalType: "bogus",
      rooms: ["Kitchen", "Study"],
      budgetCents: 4_500_050,
      notes: null,
    });
    expect(values).toEqual({
      ...emptyLead,
      clientName: "Sam",
      source: "referral",
      rooms: "Kitchen, Study",
      budget: "45000.50",
    });
  });
});

describe("Proposal Settings readiness", () => {
  it("is not ready until the studio's details are in, and links to the first open part", () => {
    const settings = defaultProposalSettings;
    const r = proposalReadiness(settings);
    expect(r.ready).toBe(false);
    expect(r.href).toBe("/settings/proposals?section=studio");
    const done = {
      ...settings,
      studio: {
        ...settings.studio,
        legalName: "E2E Interiors",
        address: "1 Test Lane",
        signatories: ["Parker"],
      },
      setup: { fees: true, payment: true, types: true, terms: true },
    };
    expect(proposalReadiness(done).ready).toBe(true);
  });
});

describe("short wording for the workspace", () => {
  it("says how the fee was suggested briefly", () => {
    expect(feeBasisShort("Based on 3 rooms at $1,500 a room, before GST.")).toBe("Suggested from 3 rooms at $1,500 a room");
    expect(feeBasisShort("Based on the minimum fee, before GST.")).toBe("Suggested from your minimum fee");
    expect(feeBasisShort("Based on your set fee, before GST.")).toBe("Suggested from your set fee");
    expect(feeBasisShort("Based on the minimum fee, as 2 rooms at $500 a room comes to less, before GST.")).toBe("Suggested from your minimum fee, as 2 rooms at $500 a room comes to less");
  });

  it("keeps the notes wording for budget and timing, with short labels to show", () => {
    expect(budgetRanges.map((b) => b.short)).toEqual(["Under 10k", "10 to 25k", "25 to 50k", "50 to 100k", "100 to 250k", "250k+"]);
    expect(budgetRanges[2].label).toBe("$25,000 to $50,000");
    expect(timings.map((t) => t.short)).toEqual(["ASAP", "Under 3 Months", "3 to 6 Months", "6 to 12 Months", "Over a Year", "Flexible"]);
    expect(timings[1].label).toBe("Within 3 Months");
  });
});

describe("the Send step checklist", () => {
  it("marks what is missing and where to fix it", () => {
    const items = sendChecklist({ clientName: "Sam", email: "", site: "1 Road", rooms: [], typeLabel: "Full Interior Design", feeCents: null, scopeSections: null });
    expect(items.map((i) => i.key)).toEqual(["clientName", "email", "site", "rooms", "type", "fee", "scope"]);
    expect(items.filter((i) => i.value).length).toBe(3);
    expect(items.find((i) => i.key === "email")).toMatchObject({ value: null, step: "client" });
    expect(items.find((i) => i.key === "rooms")).toMatchObject({ value: null, step: "project" });
  });

  it("shows the values once ready", () => {
    const items = sendChecklist({ clientName: "Sam", email: "s@example.test", site: "1 Road", rooms: ["Kitchen", "Study"], typeLabel: "Furniture and Styling", feeCents: 450_000, scopeSections: 1 });
    expect(items.every((i) => i.value)).toBe(true);
    expect(items.find((i) => i.key === "fee")?.value).toBe("$4,500 + GST");
    expect(items.find((i) => i.key === "scope")?.value).toBe("1 section");
  });
});
