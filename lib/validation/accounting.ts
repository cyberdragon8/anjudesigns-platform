import { z } from "zod";
import { parseMoney } from "@/lib/pricing/money";

const choice = (message: string) => z.string().trim().min(1, message).max(120);
const optionalChoice = z.string().trim().max(120);

export const mappingSchema = z.object({
  salesAccountCode: choice("Choose the account client invoices are recorded against"),
  salesTaxType: choice("Choose the tax rate for client invoices"),
  purchasesAccountCode: choice("Choose the account supplier bills are recorded against"),
  purchasesTaxType: choice("Choose the tax rate for supplier bills"),
  bankAccountId: optionalChoice,
  trackingCategoryName: optionalChoice,
  brandingThemeId: optionalChoice,
  approveInvoices: z.boolean(),
});
export type MappingInput = z.infer<typeof mappingSchema>;

const isDate = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`));
const dateField = (message: string) => z.string().trim().refine(isDate, message);
const money = (message: string) => z.string().trim().refine((v) => (parseMoney(v) ?? 0) > 0, message);

export const invoiceKinds = [
  { value: "deposit", label: "Deposit" },
  { value: "progress", label: "Progress Payment" },
  { value: "final", label: "Final Invoice" },
] as const;

export const newInvoiceSchema = z
  .object({
    kind: z.enum(["deposit", "progress", "final"], "Choose the kind of invoice"),
    basis: z.enum(["percent", "amount"]),
    percent: z.string().trim(),
    amount: z.string().trim(),
    dueDate: dateField("Enter the date payment is due"),
  })
  .superRefine((value, ctx) => {
    if (value.kind === "final") return;
    if (value.basis === "percent") {
      const percent = Number(value.percent);
      if (!/^\d{1,3}(\.\d{1,2})?$/.test(value.percent) || percent <= 0 || percent > 100) ctx.addIssue({ code: "custom", path: ["percent"], message: "Enter a percentage between 1 and 100" });
    } else if ((parseMoney(value.amount) ?? 0) <= 0) ctx.addIssue({ code: "custom", path: ["amount"], message: "Enter an amount in dollars, such as 5000" });
  });
export type NewInvoiceInput = z.infer<typeof newInvoiceSchema>;

export const newBillSchema = z
  .object({
    requestId: z.uuid("Choose the purchase order this bill is for"),
    supplierReference: z.string().trim().min(1, "Enter the number on the supplier\u2019s invoice").max(100, "Keep this under 100 characters"),
    issueDate: dateField("Enter the date on the supplier\u2019s invoice"),
    dueDate: dateField("Enter the date payment is due"),
    total: money("Enter the total on the supplier\u2019s invoice, including GST"),
  })
  .refine((value) => !isDate(value.issueDate) || !isDate(value.dueDate) || value.dueDate >= value.issueDate, { path: ["dueDate"], message: "The due date cannot be before the invoice date" });
export type NewBillInput = z.infer<typeof newBillSchema>;

// The Xero account card payments are recorded against. Empty means card payments wait until one is chosen.
export const cardAccountSchema = z.object({ cardAccountId: optionalChoice });
export type CardAccountInput = z.infer<typeof cardAccountSchema>;

// How the studio runs its books. Whole numbers only, entered as text in the form.
export const financeSettingsSchema = z.object({
  gstRegistered: z.boolean(),
  basPeriod: z.enum(["quarterly", "monthly"], "Choose how often you lodge a BAS"),
  paymentTermsDays: z
    .string()
    .trim()
    .refine((v) => /^\d{1,3}$/.test(v) && Number(v) >= 0 && Number(v) <= 120, "Enter a number of days from 0 to 120"),
  depositPercent: z
    .string()
    .trim()
    .refine((v) => /^\d{1,3}(\.\d{1,2})?$/.test(v) && Number(v) > 0 && Number(v) <= 100, "Enter a percentage between 1 and 100"),
  financialYearStartMonth: z
    .string()
    .trim()
    .refine((v) => /^\d{1,2}$/.test(v) && Number(v) >= 1 && Number(v) <= 12, "Choose the month your financial year starts"),
});
export type FinanceSettingsInput = z.infer<typeof financeSettingsSchema>;
