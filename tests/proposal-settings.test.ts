import { z } from "zod";
import { describe, expect, it } from "vitest";
import { applyContentChoice, applyLibraryChoices, contentChoices, libraryChoices, termChoices, termsSummary } from "@/lib/proposals/choices";
import { defaultClauseByKey, defaultClauses, defaultProposalSettings, libraryClause } from "@/lib/proposals/defaults";
import { suggestFee } from "@/lib/proposals/fees";
import { fromList, toList } from "@/lib/proposals/lists";
import { reminderDue } from "@/lib/proposals/reminders";
import { clausesFromLibrary, placeholderValues, newAgreementContent } from "@/lib/proposals/render";
import { mergeClauses, proposalSettingsFrom } from "@/lib/proposals/settings";
import { setupSteps } from "@/lib/proposals/setup";
import { formatAbn, isAbn, messages, normaliseAuPhone } from "@/lib/validation/common";
import { feesSectionSchema, paymentSectionSchema, studioSectionSchema } from "@/lib/validation/proposals";

const library = defaultClauses.map(libraryClause);

describe("the yes or no choices about the terms", () => {
  it("reads the standard answers: photography and interest yes, the optional ones no", () => {
    expect(libraryChoices(library)).toEqual({ photography: true, interest: true, cooling_off: false, staff: false });
  });

  it("switches the late payment terms over without touching their wording", () => {
    const edited = library.map((c) => (c.key === "late_payment" ? { ...c, body: "Our own wording." } : c));
    const next = applyLibraryChoices(edited, { interest: false, staff: true });
    expect(next.find((c) => c.key === "late_payment")).toMatchObject({ enabledByDefault: false, body: "Our own wording." });
    expect(next.find((c) => c.key === "late_payment_basic")?.enabledByDefault).toBe(true);
    expect(next.find((c) => c.key === "non_solicitation")?.enabledByDefault).toBe(true);
    expect(libraryChoices(next)).toEqual({ photography: true, interest: false, cooling_off: false, staff: true });
    // Untouched answers leave their terms alone.
    expect(next.find((c) => c.key === "photography")?.enabledByDefault).toBe(true);
  });

  it("adds a standard term back only when a yes needs it", () => {
    const without = library.filter((c) => c.key !== "photography");
    expect(applyLibraryChoices(without, { photography: false }).some((c) => c.key === "photography")).toBe(false);
    expect(applyLibraryChoices(without, { photography: true }).find((c) => c.key === "photography")?.enabledByDefault).toBe(true);
  });

  it("works the same on one proposal's terms, adding the no interest wording next to the other", () => {
    const clauses = clausesFromLibrary(library, "furniture_styling").filter((c) => c.key !== "late_payment_basic");
    const next = applyContentChoice(clauses, "interest", false);
    const keys = next.map((c) => c.key);
    expect(keys.indexOf("late_payment_basic")).toBe(keys.indexOf("late_payment") + 1);
    expect(contentChoices(next).interest).toBe(false);
    expect(contentChoices(applyContentChoice(next, "interest", true)).interest).toBe(true);
  });

  it("asks only a handful of plain questions and sums the terms up in under a dozen lines", () => {
    expect(termChoices).toHaveLength(4);
    expect(termsSummary.length).toBeGreaterThanOrEqual(8);
    expect(termsSummary.length).toBeLessThanOrEqual(10);
    for (const c of termChoices) for (const k of [...c.on, ...c.instead]) expect(defaultClauseByKey.has(k), k).toBe(true);
  });

  it("adds the no interest wording to saved libraries quietly, as it starts switched off", () => {
    const saved = library.filter((c) => c.key !== "late_payment_basic");
    const merged = mergeClauses(saved);
    expect(merged.clauses.some((c) => c.key === "late_payment_basic")).toBe(true);
    expect(merged.notices.find((n) => n.key === "late_payment_basic")).toBeUndefined();
  });
});

describe("scope and deliverables as lists", () => {
  it("splits wording into an opening line and points, and back again without loss", () => {
    const text = "The Designer will:\n\n- Develop the concept\n- Prepare mood boards\n\nAnything after stays.";
    expect(toList(text)).toEqual({ lead: "The Designer will:", items: ["Develop the concept", "Prepare mood boards"], after: "Anything after stays." });
    expect(fromList(toList(text))).toBe(text);
  });

  it("round trips every standard scope and deliverables", () => {
    for (const t of Object.values(defaultProposalSettings.types)) {
      for (const s of t.scope) expect(fromList(toList(s.body))).toBe(s.body.trim());
      expect(fromList(toList(t.deliverables))).toBe(t.deliverables.trim());
    }
  });

  it("keeps wording with no points as the opening line, and drops empty points", () => {
    expect(toList("Just a paragraph.")).toEqual({ lead: "Just a paragraph.", items: [], after: "" });
    expect(fromList({ lead: "We will:", items: ["One", " ", "Two"], after: "" })).toBe("We will:\n\n- One\n- Two");
  });
});

describe("fees, deposits and the new numbers", () => {
  it("suggests a set fee when the studio uses one", () => {
    const rules = { ...defaultProposalSettings.feeRules, method: "fixed" as const, fixedCents: 6_500_00 };
    expect(suggestFee({ rules, type: "furniture_styling", roomCount: 6, budgetCents: 120_000_00 }).cents).toBe(6_500_00);
  });

  it("uses the studio's own deposit and balance timing on new proposals", () => {
    const settings = { ...defaultProposalSettings, depositBps: 3000, balanceBusinessDays: 5 };
    const facts = { clientName: "Alex Example", contactName: "", email: "", phone: "", siteAddress: "", rooms: [], budgetCents: null };
    const content = newAgreementContent({ settings, type: "furniture_styling", facts, gstRegistered: true, depositBps: 5000, feeCents: 1000 });
    expect(content.fee).toMatchObject({ depositBps: 3000, balanceBusinessDays: 5 });
    expect(newAgreementContent({ settings: defaultProposalSettings, type: "furniture_styling", facts, gstRegistered: true, depositBps: 4000, feeCents: 1000 }).fee.depositBps).toBe(4000);
  });

  it("fills the order deposit into the ordering terms", () => {
    const content = newAgreementContent({ settings: { ...defaultProposalSettings, terms: { ...defaultProposalSettings.terms, orderDepositBps: 4000 } }, type: "furniture_styling", facts: { clientName: "A", contactName: "", email: "", phone: "", siteAddress: "", rooms: [], budgetCents: null }, gstRegistered: true, depositBps: 5000, feeCents: 1000 });
    expect(placeholderValues(content, "furniture_styling").orderDeposit).toBe("40%");
    expect(defaultClauseByKey.get("fit_out_costs")?.body).toContain("{orderDeposit}");
  });

  it("reads sending, deposit and setup from saved settings, with safe defaults", () => {
    const row = { studio: {}, hourlyRateCents: 20000, revisionRounds: 2, expiryDays: 14, projectText: "", feeText: "", clauses: null, types: {} };
    const s = proposalSettingsFrom({ ...row, feeRules: { method: "fixed", fixedCents: 4_000_00, depositBps: 2500, balanceBusinessDays: 3, sending: { message: "Thanks for meeting us.", reminderDays: 2 }, setup: { fees: true } } });
    expect(s.feeRules).toMatchObject({ method: "fixed", fixedCents: 4_000_00 });
    expect(s).toMatchObject({ depositBps: 2500, balanceBusinessDays: 3, sending: { message: "Thanks for meeting us.", reminderDays: 2 }, setup: { fees: true, payment: false, types: false, terms: false } });
    const empty = proposalSettingsFrom({ ...row, feeRules: {} });
    expect(empty).toMatchObject({ depositBps: null, balanceBusinessDays: 10, sending: { message: "", reminderDays: 3 } });
  });
});

describe("setup progress", () => {
  it("counts studio details from the details, and the rest from what has been saved", () => {
    const steps = setupSteps(defaultProposalSettings);
    expect(steps.map((s) => s.done)).toEqual([false, false, false, false, false]);
    expect(steps[0].missing).toBe("Add your business name, address, who signs");
    const ready = setupSteps({ ...defaultProposalSettings, studio: { ...defaultProposalSettings.studio, legalName: "Example Interiors Pty Ltd", address: "1 Studio Lane", signatories: ["Designer One"] }, setup: { fees: true, payment: false, types: true, terms: false } });
    expect(ready.filter((s) => s.done).map((s) => s.key)).toEqual(["studio", "fees", "types"]);
  });
});

describe("reminders", () => {
  const day = 24 * 60 * 60 * 1000;
  const now = new Date("2026-12-19T00:00:00Z");
  it("reminds once the link runs out within the chosen days, not straight after sending, and not when off", () => {
    const sent = new Date(now.getTime() - 10 * day);
    expect(reminderDue({ sentAt: sent, expiresAt: new Date(now.getTime() + 2 * day) }, 3, now)).toBe(true);
    expect(reminderDue({ sentAt: sent, expiresAt: new Date(now.getTime() + 5 * day) }, 3, now)).toBe(false);
    expect(reminderDue({ sentAt: new Date(now.getTime() - 60_000), expiresAt: new Date(now.getTime() + day) }, 3, now)).toBe(false);
    expect(reminderDue({ sentAt: sent, expiresAt: new Date(now.getTime() + day) }, 0, now)).toBe(false);
    expect(reminderDue({ sentAt: sent, expiresAt: new Date(now.getTime() - day) }, 3, now)).toBe(false);
  });
});

describe("Australian details", () => {
  it("checks an ABN's checksum, and formats it", () => {
    expect(isAbn("51 824 753 556")).toBe(true);
    expect(isAbn("51824753557")).toBe(false);
    expect(isAbn("1234")).toBe(false);
    expect(formatAbn("51824753556")).toBe("51 824 753 556");
  });

  it("accepts Australian landlines, mobiles and 13 numbers", () => {
    for (const ok of ["07 3000 0000", "0412 345 678", "+61 412 345 678", "(02) 9000 0000", "1300 000 000", "13 00 00"]) expect(normaliseAuPhone(ok), ok).not.toBeNull();
    for (const bad of ["12345", "0912 345 678", "call me"]) expect(normaliseAuPhone(bad), bad).toBeNull();
  });

  it("validates each settings section with plain messages", () => {
    const studio = { legalName: "Example Interiors Pty Ltd", abn: "51 824 753 556", address: "1 Studio Lane, Brisbane QLD 4000", phone: "07 3000 0000", email: "hello@example.com", website: "example.com", signatories: "Designer One" };
    expect(studioSectionSchema.safeParse(studio).success).toBe(true);
    // The ABN, phone and email are the shared checks, so they come out tidied, ready to store.
    expect(studioSectionSchema.parse({ ...studio, email: " Hello@Example.com " })).toMatchObject({ abn: "51824753556", phone: "+61730000000", email: "hello@example.com" });
    expect(studioSectionSchema.parse({ ...studio, abn: "", phone: "", email: "" })).toMatchObject({ abn: "", phone: "", email: "" });
    const messageFor = (over: Record<string, string>, field: "abn" | "phone" | "email") => {
      const result = studioSectionSchema.safeParse({ ...studio, ...over });
      return result.success ? null : (z.flattenError(result.error).fieldErrors[field]?.[0] ?? null);
    };
    expect(messageFor({ abn: "51 824 753 557" }, "abn")).toBe(messages.abn);
    expect(messageFor({ phone: "0912 345 678" }, "phone")).toBe(messages.auPhone);
    expect(messageFor({ phone: "12345" }, "phone")).toBe(messages.auPhone);
    expect(messageFor({ email: "hello@example" }, "email")).toBe(messages.email);
    expect(studioSectionSchema.safeParse({ ...studio, website: "not a site" }).success).toBe(false);
    expect(studioSectionSchema.safeParse({ ...studio, abn: "51 824 753 557" }).success).toBe(false);
    expect(studioSectionSchema.safeParse({ ...studio, signatories: "" }).success).toBe(false);
    const fees = { feeMethod: "fixed", perRoomFurniture: "", perRoomInteriors: "", perRoomFull: "", percent: "", fixed: "", minimum: "", depositPercent: "50", balanceDays: "10", hourlyRate: "200", revisionRounds: "2" };
    expect(feesSectionSchema.safeParse(fees).success).toBe(false);
    expect(feesSectionSchema.safeParse({ ...fees, fixed: "6500" }).success).toBe(true);
    const payment = { paymentDays: "7", chargeInterest: true, interestRate: "", orderDeposit: "50", damageReportDays: "2", storageDays: "14" };
    expect(paymentSectionSchema.safeParse(payment).success).toBe(false);
    expect(paymentSectionSchema.safeParse({ ...payment, chargeInterest: false }).success).toBe(true);
  });
});
