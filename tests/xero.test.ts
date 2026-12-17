import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { addDays, draftBill, draftInvoice, todayInBrisbane, type ScheduleItem } from "@/lib/xero/drafts";
import { batchPaymentPayload, billPayload, contactPayload, invoicePayload, lineTotalCents, localStatus, parseXeroDate, parseXeroDocument, reconcile, toAmount, toCents, whereValue, type XeroMapping } from "@/lib/xero/payloads";
import { parseXeroEvents, verifyXeroSignature } from "@/lib/xero/webhook";

const mapping: XeroMapping = { salesAccountCode: "200", purchasesAccountCode: "310", salesTaxType: "OUTPUT", purchasesTaxType: "INPUT", trackingCategoryName: "Project", brandingThemeId: "theme-1", approveInvoices: true };
const items: ScheduleItem[] = [
  { slotId: "s1", description: "Lounge: Sofa, Oak Sofa", quantity: 1, unitCents: 400_000 },
  { slotId: "s2", description: "Dining: Chair, Bentwood", quantity: 6, unitCents: 50_000 },
];

describe("money for Xero", () => {
  it("converts between cents and Xero amounts without drift", () => {
    expect(toAmount(123_456)).toBe(1234.56);
    expect(toAmount(1)).toBe(0.01);
    expect(toCents(1234.56)).toBe(123_456);
    expect(toCents(0.1 + 0.2)).toBe(30);
    expect(toCents("12")).toBe(0);
    expect(lineTotalCents([{ description: "a", quantity: 6, unitCents: 50_000 }, { description: "b", quantity: 1, unitCents: -10_000 }])).toBe(290_000);
  });
  it("keeps a name from breaking out of a filter", () => {
    expect(whereValue('Smith "The Builder" & Co')).toBe('"Smith ""The Builder"" & Co"');
  });
});

describe("invoice drafts", () => {
  const base = { projectName: "Paddington Terrace", items };
  it("takes a deposit as a percentage of everything selected", () => {
    const draft = draftInvoice({ ...base, request: { kind: "deposit", basis: "percent", percentBps: 5000 }, alreadyInvoicedCents: 0 });
    expect(draft).toMatchObject({ ok: true, title: "Deposit: Paddington Terrace", totalCents: 350_000 });
    if (draft.ok) expect(draft.lines).toEqual([{ slotId: null, description: "Deposit for Paddington Terrace (50% of the furniture and finishes selected)", quantity: 1, unitCents: 350_000 }]);
  });
  it("takes a progress payment as a set amount", () => {
    expect(draftInvoice({ ...base, request: { kind: "progress", basis: "amount", amountCents: 100_000 }, alreadyInvoicedCents: 350_000 })).toMatchObject({ ok: true, totalCents: 100_000 });
  });
  it("will not invoice more than is left", () => {
    expect(draftInvoice({ ...base, request: { kind: "progress", basis: "amount", amountCents: 400_000 }, alreadyInvoicedCents: 350_000 })).toEqual({ ok: false, problem: "That is more than is left to invoice on this project." });
    expect(draftInvoice({ ...base, request: { kind: "deposit", basis: "percent", percentBps: 1000 }, alreadyInvoicedCents: 700_000 })).toMatchObject({ ok: false });
  });
  it("lists every item on a final invoice and takes off what was already invoiced", () => {
    const draft = draftInvoice({ ...base, request: { kind: "final" }, alreadyInvoicedCents: 450_000 });
    expect(draft).toMatchObject({ ok: true, totalCents: 250_000 });
    if (draft.ok) {
      expect(draft.lines).toHaveLength(3);
      expect(draft.lines[2]).toEqual({ slotId: null, description: "Less amounts already invoiced", quantity: 1, unitCents: -450_000 });
      expect(lineTotalCents(draft.lines)).toBe(draft.totalCents);
    }
  });
  it("refuses when nothing is selected or everything is already invoiced", () => {
    expect(draftInvoice({ projectName: "Empty", items: [], request: { kind: "final" }, alreadyInvoicedCents: 0 })).toMatchObject({ ok: false });
    expect(draftInvoice({ ...base, request: { kind: "final" }, alreadyInvoicedCents: 700_000 })).toEqual({ ok: false, problem: "The selected items have already been invoiced in full." });
  });
});

describe("bill drafts", () => {
  const lines = [{ description: "Oak Sofa", quantity: 1, unitCostCents: 240_000 }, { description: "Bentwood Chair", quantity: 6, unitCostCents: 30_000 }];
  it("uses the order's lines and adds freight as its own line", () => {
    const bill = draftBill({ poNumber: "PO-2026-0001", lines, totalCents: 431_500 });
    expect(bill).toHaveLength(3);
    expect(bill[2]).toEqual({ description: "Freight and other charges", quantity: 1, unitCents: 11_500 });
    expect(lineTotalCents(bill)).toBe(431_500);
  });
  it("adds nothing when the supplier's total matches, and a negative line when it is lower", () => {
    expect(draftBill({ poNumber: null, lines, totalCents: 420_000 })).toHaveLength(2);
    expect(draftBill({ poNumber: null, lines, totalCents: 410_000 })[2]).toEqual({ description: "Adjustment to match the supplier's invoice", quantity: 1, unitCents: -10_000 });
  });
  it("falls back to one line when a cost is unknown", () => {
    expect(draftBill({ poNumber: "PO-2026-0002", lines: [...lines, { description: "Rug", quantity: 1, unitCostCents: null }], totalCents: 500_000 })).toEqual([{ description: "Purchase order PO-2026-0002", quantity: 1, unitCents: 500_000 }]);
  });
});

describe("what is sent to Xero", () => {
  const lines = [{ description: "Deposit", quantity: 1, unitCents: 350_000 }];
  it("builds a sales invoice with GST inclusive amounts, the mapped account and project tracking", () => {
    const payload = invoicePayload({ contactId: "c1", lines, issueDate: "2026-12-14", dueDate: "2026-12-28", reference: "Deposit: Paddington Terrace", projectName: "Paddington Terrace", mapping, xeroInvoiceId: null });
    expect(payload).toMatchObject({ Type: "ACCREC", Contact: { ContactID: "c1" }, Date: "2026-12-14", DueDate: "2026-12-28", LineAmountTypes: "Inclusive", CurrencyCode: "AUD", Status: "AUTHORISED", BrandingThemeID: "theme-1" });
    expect(payload.LineItems).toEqual([{ Description: "Deposit", Quantity: 1, UnitAmount: 3500, AccountCode: "200", TaxType: "OUTPUT", Tracking: [{ Name: "Project", Option: "Paddington Terrace" }] }]);
    expect(payload).not.toHaveProperty("InvoiceID");
  });
  it("sends a draft when the studio does not approve as it sends, and the Xero id when updating", () => {
    const payload = invoicePayload({ contactId: "c1", lines, issueDate: "2026-12-14", dueDate: "2026-12-28", reference: "x", projectName: "P", mapping: { ...mapping, approveInvoices: false, trackingCategoryName: null, brandingThemeId: null }, xeroInvoiceId: "inv-9" });
    expect(payload).toMatchObject({ InvoiceID: "inv-9", Status: "DRAFT" });
    expect(payload).not.toHaveProperty("BrandingThemeID");
    expect(payload.LineItems[0]).not.toHaveProperty("Tracking");
  });
  it("refuses to build anything until the accounts are chosen", () => {
    expect(() => invoicePayload({ contactId: "c1", lines, issueDate: "2026-12-14", dueDate: "2026-12-28", reference: "x", projectName: "P", mapping: { ...mapping, salesTaxType: null }, xeroInvoiceId: null })).toThrow(/accounting settings/);
    expect(() => billPayload({ contactId: "c1", lines, issueDate: "2026-12-14", dueDate: "2026-12-28", supplierReference: "x", projectName: "P", mapping: { ...mapping, purchasesAccountCode: null }, xeroInvoiceId: null, approved: false })).toThrow(/accounting settings/);
  });
  it("builds a bill awaiting approval, then approved", () => {
    const input = { contactId: "s1", lines, issueDate: "2026-12-14", dueDate: "2027-01-13", supplierReference: "GW-10443", projectName: "Paddington Terrace", mapping, xeroInvoiceId: null };
    expect(billPayload({ ...input, approved: false })).toMatchObject({ Type: "ACCPAY", InvoiceNumber: "GW-10443", Status: "SUBMITTED", LineItems: [{ AccountCode: "310", TaxType: "INPUT" }] });
    expect(billPayload({ ...input, approved: true, xeroInvoiceId: "bill-1" })).toMatchObject({ InvoiceID: "bill-1", Status: "AUTHORISED" });
  });
  it("builds contacts and batch payments", () => {
    expect(contactPayload({ name: " GlobeWest ", email: "orders@example.com", phone: null, address: null, isSupplier: true })).toEqual({ Name: "GlobeWest", EmailAddress: "orders@example.com", IsSupplier: true });
    expect(contactPayload({ name: "Jordan Example", email: null, phone: "0400 000 000", address: "2 Example St", isSupplier: false })).toMatchObject({ IsCustomer: true, Phones: [{ PhoneType: "DEFAULT", PhoneNumber: "0400 000 000" }], Addresses: [{ AddressType: "STREET", AddressLine1: "2 Example St" }] });
    expect(batchPaymentPayload({ bankAccountId: "bank-1", date: "2026-12-14", reference: "Studio Anju", bills: [{ xeroInvoiceId: "b1", amountDueCents: 431_500 }] })).toEqual({ Account: { AccountID: "bank-1" }, Date: "2026-12-14", Reference: "Studio Anju", Payments: [{ Invoice: { InvoiceID: "b1" }, Amount: 4315 }] });
  });
});

describe("what comes back from Xero", () => {
  it("reads both of Xero's date formats", () => {
    expect(parseXeroDate("/Date(1765670400000+0000)/")).toBe("2025-12-14");
    expect(parseXeroDate("2026-12-14T00:00:00")).toBe("2026-12-14");
    expect(parseXeroDate("nonsense")).toBeNull();
    expect(parseXeroDate(undefined)).toBeNull();
  });
  it("reads status, amounts and payments from a document", () => {
    const state = parseXeroDocument({ InvoiceID: "inv-1", InvoiceNumber: "INV-0007", Status: "AUTHORISED", Total: 3500, AmountPaid: 1000.5, Payments: [{ PaymentID: "p1", Date: "/Date(1765670400000+0000)/", Amount: 1000.5 }, { Amount: 5 }] });
    expect(state).toEqual({ xeroInvoiceId: "inv-1", number: "INV-0007", xeroStatus: "AUTHORISED", totalCents: 350_000, amountPaidCents: 100_050, payments: [{ xeroPaymentId: "p1", paidOn: "2025-12-14", amountCents: 100_050 }] });
    expect(parseXeroDocument({ Status: "PAID" })).toBeNull();
    expect(parseXeroDocument(null)).toBeNull();
  });
  it("works out our status from Xero's", () => {
    const doc = (xeroStatus: string, amountPaidCents = 0) => ({ xeroStatus, totalCents: 1000, amountPaidCents });
    expect(localStatus("invoice", doc("DRAFT"))).toBe("in_xero");
    expect(localStatus("invoice", doc("AUTHORISED"))).toBe("in_xero");
    expect(localStatus("invoice", doc("AUTHORISED", 400))).toBe("part_paid");
    expect(localStatus("invoice", doc("PAID", 1000))).toBe("paid");
    expect(localStatus("invoice", doc("VOIDED"))).toBe("voided");
    expect(localStatus("bill", doc("SUBMITTED"))).toBe("in_xero");
    expect(localStatus("bill", doc("AUTHORISED"))).toBe("approved");
    expect(localStatus("bill", doc("AUTHORISED", 1000))).toBe("paid");
    expect(localStatus("bill", doc("DELETED"))).toBe("voided");
  });
  it("adds up a project, leaving out drafts and voided documents", () => {
    const totals = reconcile({
      invoices: [{ status: "paid", totalCents: 350_000, amountPaidCents: 350_000 }, { status: "in_xero", totalCents: 100_000, amountPaidCents: 0 }, { status: "draft", totalCents: 999_999, amountPaidCents: 0 }, { status: "voided", totalCents: 5, amountPaidCents: 0 }],
      bills: [{ status: "approved", totalCents: 200_000, amountPaidCents: 0 }, { status: "paid", totalCents: 50_000, amountPaidCents: 50_000 }],
      plannedSellCents: 700_000,
      plannedCostCents: 420_000,
    });
    expect(totals).toEqual({ invoicedCents: 450_000, receivedCents: 350_000, owedByClientCents: 100_000, billedCents: 250_000, paidCents: 50_000, owedToSuppliersCents: 200_000, stillToInvoiceCents: 250_000, plannedMarginCents: 280_000, actualMarginCents: 200_000 });
  });
});

describe("Xero webhooks", () => {
  const key = "test-webhook-key";
  const body = JSON.stringify({ events: [{ resourceId: "inv-1", eventCategory: "INVOICE", eventType: "UPDATE", tenantId: "t1" }, { eventCategory: "CONTACT" }], entropy: "x" });
  const signature = createHmac("sha256", key).update(body).digest("base64");
  it("accepts only the exact body signed with the app's key", () => {
    expect(verifyXeroSignature(body, signature, key)).toBe(true);
    expect(verifyXeroSignature(`${body} `, signature, key)).toBe(false);
    expect(verifyXeroSignature(body, signature, "another-key")).toBe(false);
    expect(verifyXeroSignature(body, null, key)).toBe(false);
    expect(verifyXeroSignature(body, signature, undefined)).toBe(false);
    expect(verifyXeroSignature(body, "not base64 !!", key)).toBe(false);
  });
  it("reads the events and skips anything malformed", () => {
    expect(parseXeroEvents(body)).toEqual([{ tenantId: "t1", category: "INVOICE", resourceId: "inv-1" }]);
    expect(parseXeroEvents("{}")).toEqual([]);
    expect(parseXeroEvents("not json")).toEqual([]);
  });
});

describe("dates", () => {
  it("uses the Brisbane date, which is a day ahead of UTC in the evening", () => {
    expect(todayInBrisbane(new Date("2026-12-14T15:30:00Z"))).toBe("2026-12-15");
    expect(todayInBrisbane(new Date("2026-12-14T13:59:00Z"))).toBe("2026-12-14");
    expect(addDays("2026-12-20", 14)).toBe("2027-01-03");
  });
});
