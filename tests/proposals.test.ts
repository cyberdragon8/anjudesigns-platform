import { describe, expect, it } from "vitest";
import { conversionIds, derivedId, projectFromAgreement, projectNameFor, roomTypeFor } from "@/lib/proposals/convert";
import { defaultClauseByKey, defaultClauses, defaultFeeText, defaultProposalSettings, defaultTerms, legacyFeeText, libraryClause } from "@/lib/proposals/defaults";
import { feeBreakdown, feeHeadline, listText, numberWords, roundToStep, suggestFee } from "@/lib/proposals/fees";
import { contentFromForm, formFromContent, roomsFromText } from "@/lib/proposals/form";
import {
  agreementPlainText,
  clausesFromLibrary,
  fillPlaceholders,
  missingForSending,
  newAgreementContent,
  parseBlocks,
  placeholderValues,
  renderAgreement,
  selectedClauses,
  unknownPlaceholders,
  withTypeDefaults,
} from "@/lib/proposals/render";
import { expiryChoices, libraryToSave, mergeClauses, proposalSettingsFrom } from "@/lib/proposals/settings";
import { clauseGroups, proposalTypes, type AgreementContent, type ProposalSettings } from "@/lib/proposals/types";
import { documentHash } from "@/lib/signatures/document";
import { agreementFormSchema } from "@/lib/validation/proposals";

// Fictional details only.
const settings: ProposalSettings = {
  ...defaultProposalSettings,
  studio: {
    legalName: "Example Interiors Pty Ltd",
    abn: "12 345 678 901",
    address: "1 Studio Lane, Exampleton QLD 4000",
    phone: "07 0000 0000",
    email: "hello@example.com",
    website: "example.com",
    contactLines: ["Designer One, 0400 000 001"],
    signatories: ["Designer One"],
  },
};

const facts = { clientName: "Alex and Sam Example", contactName: "Alex Example", email: "alex@example.com", phone: "0400 000 000", siteAddress: "12 Sample Street, Exampleton QLD 4000", rooms: ["Living Room", "Dining Room", "Main Bedroom"], budgetCents: 80_000_00 };

const content = (overrides: Partial<AgreementContent> = {}): AgreementContent => ({
  ...newAgreementContent({ settings, type: "furniture_styling", facts, gstRegistered: true, depositBps: 5000, feeCents: 8_500_00 }),
  date: "2026-12-18",
  ...overrides,
});

describe("design fee and GST", () => {
  it("adds 10% GST for a registered studio and splits the deposit and balance", () => {
    expect(feeBreakdown(8_500_00, true, 5000)).toEqual({ exGstCents: 8_500_00, gstCents: 850_00, incGstCents: 9_350_00, depositCents: 4_675_00, balanceCents: 4_675_00 });
  });

  it("adds no GST for a studio that is not registered", () => {
    expect(feeBreakdown(8_500_00, false, 5000)).toEqual({ exGstCents: 8_500_00, gstCents: 0, incGstCents: 8_500_00, depositCents: 4_250_00, balanceCents: 4_250_00 });
  });

  it("keeps whole cents, with the balance taking any rounding", () => {
    const b = feeBreakdown(3333, true, 3333);
    expect(b.gstCents).toBe(333);
    expect(b.incGstCents).toBe(3666);
    expect(b.depositCents + b.balanceCents).toBe(b.incGstCents);
    expect(Number.isInteger(b.depositCents)).toBe(true);
  });

  it("never goes negative or above 100% deposit", () => {
    expect(feeBreakdown(-500, true, 5000).incGstCents).toBe(0);
    expect(feeBreakdown(1000, false, 20_000).depositCents).toBe(1000);
  });

  it("writes the fee line the way the agreement does", () => {
    expect(feeHeadline(8_500_00, true)).toBe("$8,500 + GST ($9,350 inclusive of GST)");
    expect(feeHeadline(8_500_00, false)).toBe("$8,500 (GST does not apply)");
  });
});

describe("suggested fee", () => {
  const rules = defaultProposalSettings.feeRules;

  it("charges each room at the rate for the type", () => {
    expect(suggestFee({ rules, type: "furniture_styling", roomCount: 4, budgetCents: null })).toEqual({ cents: 6_000_00, basis: "Based on 4 rooms at $1,500 a room, before GST." });
    expect(suggestFee({ rules, type: "full_interior_design", roomCount: 2, budgetCents: null }).cents).toBe(7_000_00);
  });

  it("never suggests less than the minimum", () => {
    const one = suggestFee({ rules, type: "furniture_styling", roomCount: 1, budgetCents: null });
    expect(one.cents).toBe(3_000_00);
    expect(one.basis).toContain("minimum");
    expect(suggestFee({ rules, type: "furniture_styling", roomCount: 0, budgetCents: null }).cents).toBe(3_000_00);
  });

  it("takes a share of the budget when the studio prefers, falling back to rooms without a budget", () => {
    const percent = { ...rules, method: "percent_of_budget" as const };
    expect(suggestFee({ rules: percent, type: "furniture_styling", roomCount: 3, budgetCents: 80_000_00 })).toEqual({ cents: 9_600_00, basis: "Based on 12% of the $80,000 budget, before GST." });
    expect(suggestFee({ rules: percent, type: "furniture_styling", roomCount: 3, budgetCents: null }).cents).toBe(4_500_00);
  });

  it("rounds to the studio's step", () => {
    expect(roundToStep(4_523_00, 50_00)).toBe(4_500_00);
    expect(roundToStep(4_526_00, 50_00)).toBe(4_550_00);
    expect(suggestFee({ rules: { ...rules, method: "percent_of_budget" }, type: "interiors_finishes", roomCount: 0, budgetCents: 77_777_00 }).cents).toBe(9_350_00);
  });
});

describe("words and lists", () => {
  it("writes small numbers the way agreements do", () => {
    expect(numberWords(2)).toBe("two (2)");
    expect(numberWords(10)).toBe("ten (10)");
    expect(numberWords(0)).toBe("zero (0)");
    expect(numberWords(25)).toBe("25");
  });

  it("joins rooms with commas and a final and", () => {
    expect(listText(["Living Room"])).toBe("Living Room");
    expect(listText(["Living Room", "Dining Room", "Main Bedroom"])).toBe("Living Room, Dining Room and Main Bedroom");
    expect(listText([" ", ""])).toBe("");
  });

  it("splits rooms typed into the form, keeping names with and", () => {
    expect(roomsFromText("Living and Dining, Main Bedroom\nStudy, living and dining")).toEqual(["Living and Dining", "Main Bedroom", "Study"]);
  });
});

describe("placeholders", () => {
  it("fills every known placeholder from the agreement", () => {
    const values = placeholderValues(content(), "furniture_styling");
    expect(fillPlaceholders("{clientName} of {siteAddress}", values)).toBe("Alex and Sam Example of 12 Sample Street, Exampleton QLD 4000");
    expect(values.designFeeExGst).toBe("$8,500");
    expect(values.designFeeIncGst).toBe("$9,350");
    expect(values.depositPercent).toBe("50%");
    expect(values.balanceDays).toBe("ten (10)");
    expect(values.roomList).toBe("Living Room, Dining Room and Main Bedroom");
    expect(values.hourlyRate).toBe("$200 + GST");
    expect(values.revisionRounds).toBe("two (2)");
    expect(values.agreementDate).toBe("18 December 2026");
    expect(values.budget).toBe("$80,000");
  });

  it("shows a bracketed label for anything not filled in yet", () => {
    const values = placeholderValues(content({ siteAddress: "", date: "", client: { ...content().client, name: "" } }), "furniture_styling");
    expect(values.siteAddress).toBe("[Site Address]");
    expect(values.agreementDate).toBe("[Date Sent]");
    expect(values.clientName).toBe("[Client Name]");
  });

  it("leaves an unknown placeholder as written and reports it", () => {
    const values = placeholderValues(content(), "furniture_styling");
    expect(fillPlaceholders("Dear {clientNmae}", values)).toBe("Dear {clientNmae}");
    expect(unknownPlaceholders("{clientName} and {clientNmae} and {clientNmae}", values)).toEqual(["clientNmae"]);
  });

  it("drops GST from the hourly rate for a studio that is not registered", () => {
    expect(placeholderValues(content({ fee: { ...content().fee, gstRegistered: false } }), "furniture_styling").hourlyRate).toBe("$200");
  });
});

describe("blocks", () => {
  it("reads paragraphs, bullets and sub-headings", () => {
    expect(parseBlocks("First line\nsame paragraph\n\n## Heading\n- one\n- two\n\nAfter")).toEqual([
      { type: "p", text: "First line same paragraph" },
      { type: "h", text: "Heading" },
      { type: "ul", items: ["one", "two"] },
      { type: "p", text: "After" },
    ]);
  });
});

describe("clauses", () => {
  it("starts every clause from the library, on when it is on by default for that type, Definitions first", () => {
    const base = { summary: "", recommended: false, baseVersion: 1 };
    const library = [
      { ...base, key: "a", heading: "A", body: "Text", group: "Procurement" as const, enabledByDefault: true, types: ["furniture_styling" as const] },
      { ...base, key: "b", heading: "B", body: "Text", group: "Fees and Payment" as const, enabledByDefault: false, types: [...proposalTypes] },
      { ...base, key: "definitions", heading: "Definitions", body: "Text", group: "General" as const, enabledByDefault: true, types: [...proposalTypes] },
    ];
    expect(clausesFromLibrary(library, "furniture_styling")).toEqual([
      { key: "definitions", heading: "Definitions", body: "Text", enabled: true },
      { key: "b", heading: "B", body: "Text", enabled: false },
      { key: "a", heading: "A", body: "Text", enabled: true },
    ]);
    expect(clausesFromLibrary(library, "interiors_finishes").find((c) => c.key === "a")?.enabled).toBe(false);
  });

  it("keeps only clauses that are switched on and have words, in order", () => {
    const picked = selectedClauses([
      { key: "a", heading: "A", body: "x", enabled: true },
      { key: "b", heading: "B", body: "x", enabled: false },
      { key: "c", heading: " ", body: "x", enabled: true },
      { key: "d", heading: "D", body: " ", enabled: true },
      { key: "e", heading: "E", body: "x", enabled: true },
    ]);
    expect(picked.map((c) => c.key)).toEqual(["a", "e"]);
  });

  it("ships a full, grouped standard library with summaries and no broken words", () => {
    expect(defaultClauses.length).toBeGreaterThanOrEqual(45);
    expect(new Set(defaultClauses.map((c) => c.key)).size).toBe(defaultClauses.length);
    for (const c of defaultClauses) {
      expect(clauseGroups, c.key).toContain(c.group);
      expect(c.summary.length, c.key).toBeGreaterThan(10);
      expect(c.body.trim().length, c.key).toBeGreaterThan(40);
      expect(c.types.length, c.key).toBeGreaterThan(0);
      // Title Case headings, no long dashes.
      expect(c.heading.split(" ").every((w) => /^[A-Z(]/.test(w) || ["and", "of", "to", "the", "for", "on", "by"].includes(w)), c.heading).toBe(true);
    }
    expect(JSON.stringify(defaultClauses)).not.toMatch(/[\u2013\u2014]/);
    // The scanned original had broken words. None of them survive.
    expect(JSON.stringify(defaultClauses)).not.toMatch(/[A-Z]{2}ft|\uFB00|a\.ach|CoordinaD|ensuring all materials/);
    expect(defaultClauses[0].key).toBe("definitions");
  });

  it("switches off only the optional clauses, and leaves the goods clauses off for Interiors and Finishes", () => {
    expect(defaultClauses.filter((c) => !c.enabledByDefault).map((c) => c.key).sort()).toEqual(["arbitration", "cooling_off", "late_payment_basic", "non_solicitation"]);
    const finishes = clausesFromLibrary(defaultClauses, "interiors_finishes");
    expect(finishes.find((c) => c.key === "returns")?.enabled).toBe(false);
    expect(finishes.find((c) => c.key === "consumer_law")?.enabled).toBe(true);
  });

  it("drops the risky wording from the scanned agreement", () => {
    const text = defaultClauses.map((c) => c.body).join("\n");
    expect(text).not.toMatch(/"as is"/i);
    expect(text).not.toMatch(/ACICA/);
    expect(text).not.toMatch(/non-refundable and cannot be substituted/);
    expect(defaultFeeText).toContain("To the extent the law allows");
    expect(defaultClauseByKey.get("consumer_law")?.recommended).toBe(true);
    expect(defaultClauseByKey.get("dispute_resolution")?.body).toMatch(/mediation[\s\S]*court/);
  });
});

describe("saved clause libraries", () => {
  const legacy = defaultClauses.filter((c) => c.version === 1 && !c.change).map((c) => ({ key: c.key, heading: c.heading, body: c.body, enabledByDefault: true }));

  it("keeps the studio's own wording and flags clauses whose standard wording changed", () => {
    const edited = { key: "termination", heading: "Termination", body: "Our own termination wording.", enabledByDefault: true };
    const merged = mergeClauses([...legacy, edited]);
    expect(merged.clauses.find((c) => c.key === "termination")?.body).toBe("Our own termination wording.");
    expect(merged.notices).toContainEqual(expect.objectContaining({ key: "termination", kind: "updated" }));
  });

  it("adds new standard clauses in place, on or off as standard, and marks them new", () => {
    const merged = mergeClauses(legacy);
    const keys = merged.clauses.map((c) => c.key);
    expect(keys).toContain("consumer_law");
    expect(keys.indexOf("variations")).toBe(keys.indexOf("additional_design_work") + 1);
    expect(merged.clauses.find((c) => c.key === "arbitration")?.enabledByDefault).toBe(false);
    expect(merged.notices.filter((n) => n.kind === "new").map((n) => n.key)).toContain("privacy");
  });

  it("moves an unchanged clause on quietly, and never adds back one the studio removed", () => {
    const old = defaultClauseByKey.get("termination")!;
    const merged = mergeClauses([{ ...libraryClause(old), baseVersion: 1 }, { key: "privacy", removed: true }]);
    expect(merged.notices.find((n) => n.key === "termination")).toBeUndefined();
    expect(merged.clauses.find((c) => c.key === "termination")?.baseVersion).toBe(old.version);
    expect(merged.clauses.map((c) => c.key)).not.toContain("privacy");
    expect(merged.removed).toEqual(["privacy"]);
  });

  it("saves the library in agreement order with markers for removed standard clauses", () => {
    const keep = defaultClauses.filter((c) => c.key !== "photography").map(libraryClause).reverse();
    const saved = libraryToSave(keep);
    expect(saved[0]).toMatchObject({ key: "definitions" });
    expect(saved.at(-1)).toEqual({ key: "photography", removed: true });
    expect(mergeClauses(saved).notices).toEqual([]);
  });

  it("moves payment terms still in the old wording to the new, and flags edited ones", () => {
    const row = { studio: {}, hourlyRateCents: 20000, revisionRounds: 2, expiryDays: 14, feeRules: {}, projectText: "", clauses: null, types: {} };
    expect(proposalSettingsFrom({ ...row, feeText: legacyFeeText }).feeText).toBe(defaultFeeText);
    expect(proposalSettingsFrom({ ...row, feeText: "Our fee is non-refundable." }).feeTextNeedsReview).toBe(true);
    expect(proposalSettingsFrom({ ...row, feeText: defaultFeeText }).feeTextNeedsReview).toBe(false);
  });
});

describe("the rendered agreement", () => {
  const doc = renderAgreement(content(), "furniture_styling");

  it("has the parties, sections and terms in the agreement's order", () => {
    expect(doc.title).toBe("Interior Design Agreement");
    expect(doc.typeLabel).toBe("Furniture and Styling");
    expect(doc.client).toEqual(["Alex and Sam Example", "Attention: Alex Example", "12 Sample Street, Exampleton QLD 4000", "0400 000 000", "alex@example.com"]);
    expect(doc.designer[0]).toBe("Example Interiors Pty Ltd");
    expect(doc.designer).toContain("ABN 12 345 678 901");
    expect(doc.sections.map((s) => s.heading)).toEqual(["Project", "Design Fee", "Scope of Services", "Deliverables", "Furniture Budget"]);
    expect(doc.sections[1].lead).toBe("$8,500 + GST ($9,350 inclusive of GST)");
    expect(doc.terms).toHaveLength(defaultClauses.filter((c) => c.enabledByDefault && c.types.includes("furniture_styling")).length);
    expect(doc.terms[0]).toMatchObject({ number: 1, heading: "Definitions" });
    expect(doc.terms.map((t) => t.number)).toEqual(doc.terms.map((_, i) => i + 1));
    expect(doc.signatures).toEqual({ client: "Alex and Sam Example", studio: "Example Interiors Pty Ltd", signatories: ["Designer One"] });
    expect(doc.footer).toEqual(["example.com", "07 0000 0000", "hello@example.com"]);
  });

  it("fills placeholders in the scope and terms", () => {
    const text = agreementPlainText(doc);
    expect(text).toContain("including the Living Room, Dining Room and Main Bedroom");
    expect(text).toContain("a maximum of two (2) times");
    expect(text).toContain("$200 + GST per hour");
    expect(text).toContain("within seven (7) days of the invoice date");
    expect(text).toContain("interest on the overdue amount at 10% a year");
    expect(text).toContain("within two (2) business days");
    expect(text).toContain("free for the first fourteen (14) days");
    expect(text).toContain("1. DEFINITIONS");
    expect(text).toContain("A 50% deposit of the design fee");
    expect(text).toContain("This agreement is made on 18 December 2026 between Alex and Sam Example of 12 Sample Street");
    expect(text).not.toMatch(/\{[A-Za-z]+\}/);
  });

  it("leaves out clauses that are switched off, and the budget when it has no wording", () => {
    const c = content();
    const fewer = renderAgreement({ ...c, clauses: c.clauses.map((cl, i) => ({ ...cl, enabled: i > 1 })), budget: { ...c.budget, text: "" } }, "furniture_styling");
    expect(fewer.terms).toHaveLength(c.clauses.length - 2);
    expect(fewer.sections.map((s) => s.heading)).not.toContain("Furniture Budget");
  });

  it("gives the same fingerprint every time, and a new one when a word changes", () => {
    expect(documentHash(renderAgreement(content(), "furniture_styling"))).toBe(documentHash(doc));
    expect(documentHash(renderAgreement(content({ feeText: `${content().feeText} ` }), "furniture_styling"))).toBe(documentHash(doc));
    expect(documentHash(renderAgreement(content({ fee: { ...content().fee, exGstCents: 8_600_00 } }), "furniture_styling"))).not.toBe(documentHash(doc));
    expect(documentHash(renderAgreement(content({ projectText: content().projectText.replace(/\n/g, "\r\n") }), "furniture_styling"))).toBe(documentHash(doc));
  });

  it("switching type brings that type's scope and budget wording, keeping the fee and terms", () => {
    const switched = withTypeDefaults(content(), settings, "interiors_finishes");
    expect(switched.budget.label).toBe("Finishes Budget");
    expect(switched.scope.map((s) => s.heading)).toContain("Interior Finishes and Fixtures");
    expect(switched.fee).toEqual(content().fee);
    expect(switched.clauses).toEqual(content().clauses);
  });

  it("lists what is missing before it can be sent", () => {
    expect(missingForSending(content())).toEqual([]);
    expect(missingForSending(content({ siteAddress: "", fee: { ...content().fee, exGstCents: 0 }, studio: { ...settings.studio, legalName: "" } }))).toEqual([
      "the site address",
      "the design fee",
      "your business name, in Proposal Settings",
    ]);
  });
});

describe("builder form", () => {
  it("round trips content through the form", () => {
    const c = content();
    const form = formFromContent(c, "furniture_styling");
    expect(form.feeExGst).toBe("8500");
    expect(form.depositPercent).toBe("50");
    expect(form.rooms).toBe("Living Room, Dining Room, Main Bedroom");
    expect(agreementFormSchema.safeParse(form).success).toBe(true);
    expect(contentFromForm(form, c)).toEqual(c);
  });

  it("keeps the saved value for anything typed that does not parse yet", () => {
    const c = content();
    const next = contentFromForm({ ...formFromContent(c, "furniture_styling"), feeExGst: "85x", depositPercent: "fifty", revisionRounds: "99" }, c);
    expect(next.fee.exGstCents).toBe(c.fee.exGstCents);
    expect(next.fee.depositBps).toBe(5000);
    expect(next.revisionRounds).toBe(2);
    expect(contentFromForm({ ...formFromContent(c, "furniture_styling"), feeExGst: "" }, c).fee.exGstCents).toBe(0);
  });
});

describe("conversion", () => {
  it("works out the same ids from the same agreement every time", () => {
    const base = "8f14e45f-ceea-467a-9a36-dedd4bea2543";
    expect(derivedId(base, "project")).toBe(derivedId(base, "project"));
    expect(derivedId(base, "project")).not.toBe(derivedId(base, "client"));
    expect(derivedId(base, "project")).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    const ids = conversionIds(base, 3);
    expect(ids.rooms).toHaveLength(3);
    expect(new Set([ids.client, ids.project, ids.document, ids.invoice, ids.invoiceLine, ...ids.rooms]).size).toBe(8);
  });

  it("names the project after the street, or the client when there is no address", () => {
    expect(projectNameFor({ clientName: "Alex Example", siteAddress: "12 Sample Street, Exampleton QLD 4000" })).toBe("12 Sample Street");
    expect(projectNameFor({ clientName: "Alex Example", siteAddress: "" })).toBe("Alex Example Project");
  });

  it("guesses a room's type from its name", () => {
    expect(roomTypeFor("Main Bedroom")).toBe("Bedroom");
    expect(roomTypeFor("Living Room")).toBe("Living");
    expect(roomTypeFor("Ensuite")).toBe("Bathroom");
    expect(roomTypeFor("Alfresco")).toBe("Outdoor");
    expect(roomTypeFor("Gallery")).toBeNull();
  });

  it("maps a signed agreement onto the new project", () => {
    const c = content({ projectText: `${content().projectText}\n\nThe Client would like a warm, relaxed coastal feel.` });
    const plan = projectFromAgreement({ clientName: "Alex and Sam Example", siteAddress: c.siteAddress, rooms: [...c.rooms, "living room"], budgetCents: c.budget.cents, notes: "From the call", doc: renderAgreement(c, "furniture_styling") });
    expect(plan.name).toBe("12 Sample Street");
    expect(plan.siteAddress).toBe("12 Sample Street, Exampleton QLD 4000");
    expect(plan.budgetCents).toBe(80_000_00);
    expect(plan.gstInclusive).toBe(true);
    expect(plan.rooms).toEqual([
      { name: "Living Room", type: "Living" },
      { name: "Dining Room", type: "Dining" },
      { name: "Main Bedroom", type: "Bedroom" },
    ]);
    expect(plan.brief).toContain("The Client would like a warm, relaxed coastal feel.");
    expect(plan.brief).toContain("Furniture and Styling, as set out in the signed Interior Design Agreement.");
    expect(plan.brief).not.toContain("This agreement is made on");
    expect(plan.scope).toContain("Design Development");
    expect(plan.scope).toContain("- Full selection of furniture, lighting, rugs, artwork and decorative elements");
  });

  it("uses the lead's notes as the brief when there is no agreement", () => {
    const plan = projectFromAgreement({ clientName: "Alex Example", siteAddress: null, rooms: [], budgetCents: null, notes: "Wants help with the lounge" });
    expect(plan.brief).toBe("Wants help with the lounge");
    expect(plan.scope).toBeNull();
    expect(plan.name).toBe("Alex Example Project");
  });
});

describe("proposal settings", () => {
  it("uses the standard settings until the studio saves its own", () => {
    expect(proposalSettingsFrom(null)).toBe(defaultProposalSettings);
  });

  it("fills anything missing or out of range from the defaults", () => {
    const s = proposalSettingsFrom({
      studio: { legalName: "Example Interiors Pty Ltd", contactLines: ["a", 3] },
      hourlyRateCents: -5,
      revisionRounds: 3,
      expiryDays: 400,
      feeRules: { method: "percent_of_budget", perRoomCents: { furniture_styling: 2_000_00 }, percentBps: 1500 },
      projectText: "",
      feeText: "Pay on signing.",
      clauses: [{ heading: "Only One", body: "Text", enabledByDefault: false }, { heading: "" }, "nonsense"],
      types: { furniture_styling: { budgetLabel: "Styling Budget" } },
    });
    expect(s.studio.legalName).toBe("Example Interiors Pty Ltd");
    expect(s.studio.contactLines).toEqual(["a"]);
    expect(s.hourlyRateCents).toBe(defaultProposalSettings.hourlyRateCents);
    expect(s.revisionRounds).toBe(3);
    expect(s.expiryDays).toBe(14);
    expect(s.feeRules.method).toBe("percent_of_budget");
    expect(s.feeRules.perRoomCents.furniture_styling).toBe(2_000_00);
    expect(s.feeRules.perRoomCents.interiors_finishes).toBe(defaultProposalSettings.feeRules.perRoomCents.interiors_finishes);
    expect(s.projectText).toBe(defaultProposalSettings.projectText);
    expect(s.feeText).toBe("Pay on signing.");
    expect(s.clauses.find((c) => c.key === "only_one")).toEqual({ key: "only_one", heading: "Only One", summary: "", body: "Text", group: "General", enabledByDefault: false, types: [...proposalTypes], recommended: false, baseVersion: 1 });
    expect(s.clauses).toHaveLength(1 + defaultClauses.length);
    expect(s.terms).toEqual(defaultTerms);
    expect(s.types.furniture_styling.budgetLabel).toBe("Styling Budget");
    expect(s.types.furniture_styling.scope).toEqual(defaultProposalSettings.types.furniture_styling.scope);
    expect(s.saved).toBe(true);
  });

  it("always offers the studio's own signing time", () => {
    expect(expiryChoices(14).map((d) => d.value)).toEqual(["7", "14", "30"]);
    expect(expiryChoices(21).map((d) => d.value)).toEqual(["7", "14", "21", "30"]);
  });
});
