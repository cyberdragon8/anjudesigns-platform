// Pure helpers that turn our records into what Xero expects, and Xero's answers back into ours.
// Nothing here talks to Xero or the database, so all of it is covered by unit tests.

export type XeroMapping = {
  salesAccountCode: string | null;
  purchasesAccountCode: string | null;
  salesTaxType: string | null;
  purchasesTaxType: string | null;
  trackingCategoryName: string | null;
  brandingThemeId: string | null;
  approveInvoices: boolean;
};

export type DocumentLine = { description: string; quantity: number; unitCents: number };

// Xero takes amounts as decimal numbers. Ours are whole cents.
export const toAmount = (cents: number) => Math.round(cents) / 100;
export const toCents = (amount: unknown) => (typeof amount === "number" && Number.isFinite(amount) ? Math.round(amount * 100) : 0);

export const lineTotalCents = (lines: DocumentLine[]) => lines.reduce((sum, line) => sum + line.quantity * line.unitCents, 0);

// A value inside a Xero "where" filter. Quotes are doubled so a name cannot break out of the filter.
export const whereValue = (value: string) => `"${value.replace(/"/g, '""')}"`;

export function contactPayload(input: { name: string; email: string | null; phone: string | null; address: string | null; isSupplier: boolean; accountNumber?: string | null }) {
  return {
    Name: input.name.trim().slice(0, 255),
    ...(input.email ? { EmailAddress: input.email.trim().slice(0, 255) } : {}),
    ...(input.phone ? { Phones: [{ PhoneType: "DEFAULT", PhoneNumber: input.phone.trim().slice(0, 50) }] } : {}),
    ...(input.address ? { Addresses: [{ AddressType: "STREET", AddressLine1: input.address.trim().slice(0, 500) }] } : {}),
    ...(input.accountNumber ? { AccountNumber: input.accountNumber.trim().slice(0, 50) } : {}),
    ...(input.isSupplier ? { IsSupplier: true } : { IsCustomer: true }),
  };
}

function xeroLines(lines: DocumentLine[], accountCode: string, taxType: string, tracking: { category: string | null; option: string }) {
  return lines.map((line) => ({
    Description: line.description.slice(0, 4000),
    Quantity: line.quantity,
    UnitAmount: toAmount(line.unitCents),
    AccountCode: accountCode,
    TaxType: taxType,
    ...(tracking.category ? { Tracking: [{ Name: tracking.category, Option: tracking.option.slice(0, 100) }] } : {}),
  }));
}

// A sales invoice to a client. Amounts include GST. Approved invoices can be paid online; drafts wait for the bookkeeper.
export function invoicePayload(input: { contactId: string; lines: DocumentLine[]; issueDate: string; dueDate: string; reference: string; projectName: string; mapping: XeroMapping; xeroInvoiceId: string | null }) {
  const { mapping } = input;
  if (!mapping.salesAccountCode || !mapping.salesTaxType) throw new Error("Choose the sales account and tax rate in accounting settings first");
  return {
    ...(input.xeroInvoiceId ? { InvoiceID: input.xeroInvoiceId } : {}),
    Type: "ACCREC",
    Contact: { ContactID: input.contactId },
    Date: input.issueDate,
    DueDate: input.dueDate,
    Reference: input.reference.slice(0, 255),
    LineAmountTypes: "Inclusive",
    CurrencyCode: "AUD",
    Status: mapping.approveInvoices ? "AUTHORISED" : "DRAFT",
    ...(mapping.brandingThemeId ? { BrandingThemeID: mapping.brandingThemeId } : {}),
    LineItems: xeroLines(input.lines, mapping.salesAccountCode, mapping.salesTaxType, { category: mapping.trackingCategoryName, option: input.projectName }),
  };
}

// A supplier's bill. It arrives in Xero awaiting approval unless it has been approved here.
export function billPayload(input: { contactId: string; lines: DocumentLine[]; issueDate: string; dueDate: string; supplierReference: string; projectName: string; mapping: XeroMapping; xeroInvoiceId: string | null; approved: boolean }) {
  const { mapping } = input;
  if (!mapping.purchasesAccountCode || !mapping.purchasesTaxType) throw new Error("Choose the purchases account and tax rate in accounting settings first");
  return {
    ...(input.xeroInvoiceId ? { InvoiceID: input.xeroInvoiceId } : {}),
    Type: "ACCPAY",
    Contact: { ContactID: input.contactId },
    Date: input.issueDate,
    DueDate: input.dueDate,
    InvoiceNumber: input.supplierReference.slice(0, 255),
    LineAmountTypes: "Inclusive",
    CurrencyCode: "AUD",
    Status: input.approved ? "AUTHORISED" : "SUBMITTED",
    LineItems: xeroLines(input.lines, mapping.purchasesAccountCode, mapping.purchasesTaxType, { category: mapping.trackingCategoryName, option: input.projectName }),
  };
}

// One payment run for several approved bills, each paid in full for what is still owing.
export function batchPaymentPayload(input: { bankAccountId: string; date: string; reference: string; bills: { xeroInvoiceId: string; amountDueCents: number }[] }) {
  return {
    Account: { AccountID: input.bankAccountId },
    Date: input.date,
    Reference: input.reference.slice(0, 12),
    Payments: input.bills.map((bill) => ({ Invoice: { InvoiceID: bill.xeroInvoiceId }, Amount: toAmount(bill.amountDueCents) })),
  };
}

// A card payment received for a client invoice, recorded against the account card takings land in, usually a
// clearing account the payment provider's payouts are reconciled from.
export function cardPaymentPayload(input: { xeroInvoiceId: string; accountId: string; date: string; amountCents: number; reference: string }) {
  return {
    Invoice: { InvoiceID: input.xeroInvoiceId },
    Account: { AccountID: input.accountId },
    Date: input.date,
    Amount: toAmount(input.amountCents),
    Reference: input.reference.slice(0, 255),
  };
}

// Xero writes dates either as "2026-12-14T00:00:00" or as "/Date(1765670400000+0000)/".
export function parseXeroDate(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const wrapped = /\/Date\((-?\d+)/.exec(value);
  const date = wrapped ? new Date(Number(wrapped[1])) : new Date(/[zZ]|[+-]\d\d:?\d\d$/.test(value) ? value : `${value.slice(0, 19)}Z`);
  return Number.isNaN(date.getTime()) ? null : date.toISOString().slice(0, 10);
}

export type XeroDocumentState = {
  xeroInvoiceId: string;
  number: string | null;
  xeroStatus: string;
  totalCents: number;
  amountPaidCents: number;
  payments: { xeroPaymentId: string; paidOn: string; amountCents: number }[];
};

// Reads the parts of a Xero invoice or bill that we keep.
export function parseXeroDocument(raw: unknown): XeroDocumentState | null {
  if (!raw || typeof raw !== "object") return null;
  const doc = raw as Record<string, unknown>;
  if (typeof doc.InvoiceID !== "string" || typeof doc.Status !== "string") return null;
  const paid = Array.isArray(doc.Payments) ? (doc.Payments as Record<string, unknown>[]) : [];
  return {
    xeroInvoiceId: doc.InvoiceID,
    number: typeof doc.InvoiceNumber === "string" && doc.InvoiceNumber ? doc.InvoiceNumber : null,
    xeroStatus: doc.Status,
    totalCents: toCents(doc.Total),
    amountPaidCents: toCents(doc.AmountPaid),
    payments: paid.flatMap((p) => {
      const paidOn = parseXeroDate(p.Date);
      return typeof p.PaymentID === "string" && paidOn ? [{ xeroPaymentId: p.PaymentID, paidOn, amountCents: toCents(p.Amount) }] : [];
    }),
  };
}

// Our status for an invoice or bill, from what Xero says about it.
export function localStatus(kind: "invoice" | "bill", state: Pick<XeroDocumentState, "xeroStatus" | "totalCents" | "amountPaidCents">): "in_xero" | "approved" | "part_paid" | "paid" | "voided" {
  if (state.xeroStatus === "VOIDED" || state.xeroStatus === "DELETED") return "voided";
  if (state.xeroStatus === "PAID") return "paid";
  if (state.amountPaidCents > 0) return state.amountPaidCents >= state.totalCents ? "paid" : "part_paid";
  if (kind === "bill" && state.xeroStatus === "AUTHORISED") return "approved";
  return "in_xero";
}

export const statusLabels: Record<string, string> = {
  draft: "Draft",
  in_xero: "In Xero",
  approved: "Approved to Pay",
  part_paid: "Part Paid",
  paid: "Paid",
  voided: "Voided",
};

// What a project has invoiced, received, been billed and paid. Voided documents and drafts are left out.
export type MoneyDoc = { status: string; totalCents: number; amountPaidCents: number };
export function reconcile(input: { invoices: MoneyDoc[]; bills: MoneyDoc[]; plannedSellCents: number; plannedCostCents: number }) {
  const live = (docs: MoneyDoc[]) => docs.filter((d) => d.status !== "draft" && d.status !== "voided");
  const sum = (docs: MoneyDoc[], pick: (d: MoneyDoc) => number) => docs.reduce((total, d) => total + pick(d), 0);
  const invoiced = sum(live(input.invoices), (d) => d.totalCents);
  const received = sum(live(input.invoices), (d) => d.amountPaidCents);
  const billed = sum(live(input.bills), (d) => d.totalCents);
  const paid = sum(live(input.bills), (d) => d.amountPaidCents);
  return {
    invoicedCents: invoiced,
    receivedCents: received,
    owedByClientCents: invoiced - received,
    billedCents: billed,
    paidCents: paid,
    owedToSuppliersCents: billed - paid,
    stillToInvoiceCents: Math.max(0, input.plannedSellCents - invoiced),
    // Both sides include GST, so the difference is comparable like for like.
    plannedMarginCents: input.plannedSellCents - input.plannedCostCents,
    actualMarginCents: invoiced - billed,
  };
}
