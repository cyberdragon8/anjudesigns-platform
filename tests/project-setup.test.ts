import { describe, expect, it } from "vitest";
import { enquiryLeadValues, enquiryNote } from "@/lib/leads/enquiry";
import { checklistState, checkStep, emptySetup, findClientMatch, prefillFromLead, readEnquiryNote, readSetupData, splitBudget, suggestProjectName, surnameOf, tileFor } from "@/lib/setup/wizard";
import { enquirySchema } from "@/lib/validation/enquiry";

// Everyone here is made up.
const enquiry = enquirySchema.parse({
  enquiryId: "6f1c2f4e-3c2b-4d8a-9f00-1a2b3c4d5e6f",
  fullName: "Jordan Sample",
  email: "Jordan@Example.test",
  mobile: "+61 400 000 000",
  suburb: "Exampleton",
  projectType: "full_interior_design",
  rooms: ["Living Room", "Bedroom", "Laundry"],
  budgetRange: "50k_to_100k",
  timing: "within_3_months",
  heardFrom: "instagram",
  message: "We have just moved in.\n\nThe living room needs the most help.",
  consent: true,
});
const received = new Date("2026-12-01T09:00:00+10:00");
const leadRow = { ...enquiryLeadValues("00000000-0000-4000-8000-000000000001", enquiry, received), contactName: null, siteAddress: null };

describe("reading an enquiry back from the lead", () => {
  it("splits the message from the answers", () => {
    const answers = readEnquiryNote(enquiryNote(enquiry, received));
    expect(answers.message).toBe("We have just moved in.\n\nThe living room needs the most help.");
    expect(answers.suburb).toBe("Exampleton");
    expect(answers.budgetRange).toBe("50k_to_100k");
    expect(answers.timing).toBe("within_3_months");
    expect(answers.heardFrom).toBe("Instagram");
  });

  it("trusts the saved details over the note and keeps a hand typed note whole", () => {
    expect(readEnquiryNote(enquiryNote(enquiry, received), { budgetRange: "over_250k" }).budgetRange).toBe("over_250k");
    expect(readEnquiryNote("Rang about a kitchen.\n\nCall back Tuesday.")).toMatchObject({ message: "Rang about a kitchen.\n\nCall back Tuesday.", suburb: "", budgetRange: null });
  });
});

describe("prefill from a lead", () => {
  it("fills the client, project, rooms and brief", () => {
    const data = prefillFromLead(emptySetup(), leadRow, readEnquiryNote(leadRow.notes));
    expect(data.start).toBe("lead");
    expect(data.client).toMatchObject({ name: "Jordan Sample", email: "jordan@example.test", phone: "0400 000 000", suburb: "Exampleton" });
    expect(data.project).toMatchObject({ name: "Exampleton Sample Residence", type: "full_interior_design", timing: "within_3_months", budget: "75000", nameEdited: false });
    expect(data.rooms.map((r) => r.name)).toEqual(["Living Room", "Bedrooms", "Laundry"]);
    expect(data.brief.text).toContain("living room needs the most help");
  });

  it("matches room names to the tiles", () => {
    expect(tileFor("bedroom")).toBe("Bedrooms");
    expect(tileFor("Ensuite")).toBe("Bathrooms");
    expect(tileFor("Alfresco")).toBe("Outdoor Areas");
    expect(tileFor("Laundry")).toBeNull();
  });
});

describe("project name suggestion", () => {
  it("uses the suburb and surname", () => {
    expect(suggestProjectName({ clientName: "Jordan Sample", suburb: "exampleton" })).toBe("Exampleton Sample Residence");
    expect(suggestProjectName({ clientName: "Sam and Alex Placeholder", suburb: "" })).toBe("Placeholder Residence");
    expect(suggestProjectName({ clientName: "Riley Example", address: "1 Test Street, Sampleville QLD 4000" })).toBe("Sampleville Example Residence");
    expect(suggestProjectName({ clientName: "", suburb: "" })).toBe("");
    expect(surnameOf("The Example Family")).toBe("Example");
  });
});

describe("budget split", () => {
  it("splits into whole dollars that add up exactly", () => {
    expect(splitBudget(100_000_00, 3)).toEqual([33_334_00, 33_333_00, 33_333_00]);
    expect(splitBudget(1_000_50, 2)).toEqual([500_50, 500_00]);
    expect(splitBudget(10_000_00, 3).reduce((a, b) => a + b, 0)).toBe(10_000_00);
    expect(splitBudget(null, 2)).toEqual([0, 0]);
    expect(splitBudget(5_000_00, 0)).toEqual([]);
  });
});

describe("duplicate client match", () => {
  const clients = [
    { id: "a", name: "Casey Example", email: "Casey@Example.test", phone: null },
    { id: "b", name: "Robin Sample", email: null, phone: "+61411222333" },
  ];
  it("matches by email, then by mobile in any format", () => {
    expect(findClientMatch(clients, { email: "casey@example.test" })).toMatchObject({ client: { id: "a" }, by: "email" });
    expect(findClientMatch(clients, { email: "", phone: "0411 222 333" })).toMatchObject({ client: { id: "b" }, by: "phone" });
    expect(findClientMatch(clients, { email: "nobody@example.test", phone: "0499 999 999" })).toBeNull();
  });
});

describe("steps and drafts", () => {
  it("checks each step", () => {
    const data = emptySetup();
    expect(checkStep("start", data)).toHaveProperty("start");
    expect(checkStep("client", data)).toHaveProperty("name");
    expect(checkStep("client", { ...data, client: { ...data.client, name: "Jo Example", phone: "123" } })).toHaveProperty("phone");
    expect(checkStep("brief", { ...data, brief: { text: "", pinterestUrl: "https://example.test/board" } })).toHaveProperty("pinterestUrl");
    expect(checkStep("next", { ...data, start: "lead" })).toHaveProperty("next");
    expect(checkStep("next", { ...data, start: "fresh" })).toEqual({});
  });

  it("reads a damaged draft back safely", () => {
    const data = readSetupData({ project: { name: 4 }, rooms: "nope", team: { invite: "sometimes" } });
    expect(data.project.name).toBe("");
    expect(data.rooms).toEqual([]);
    expect(data.team.invite).toBe("later");
  });
});

describe("setup checklist", () => {
  const none = { briefWritten: false, roomCount: 0, roomsMeasured: 0, plans: 0, inspiration: 0, portalMembers: 0, depositInvoices: 0 };
  it("ticks itself from the facts", () => {
    const empty = checklistState(none, "/projects/p");
    expect(empty.done).toBe(0);
    expect(empty.allDone).toBe(false);
    const part = checklistState({ ...none, briefWritten: true, roomCount: 2, roomsMeasured: 1 }, "/projects/p");
    expect(part.items.find((i) => i.key === "rooms")?.done).toBe(false);
    expect(part.done).toBe(1);
    const all = checklistState({ briefWritten: true, roomCount: 2, roomsMeasured: 2, plans: 1, inspiration: 3, portalMembers: 1, depositInvoices: 1 }, "/projects/p");
    expect(all.allDone).toBe(true);
  });
});
