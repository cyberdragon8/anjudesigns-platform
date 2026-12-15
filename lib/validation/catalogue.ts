import { z } from "zod";
import { moneyText } from "./projects";

const text = (max: number) => z.string().trim().max(max, `Keep this under ${max.toLocaleString("en-AU")} characters`);
const isWebUrl = (v: string) => {
  try {
    return ["http:", "https:"].includes(new URL(v).protocol);
  } catch {
    return false;
  }
};
const optionalUrl = z.string().trim().max(1000, "That link is too long").refine((v) => v === "" || isWebUrl(v), "Enter a full web link starting with https://");
const optionalEmail = z.string().trim().max(254).refine((v) => v === "" || z.email().safeParse(v).success, "Enter a valid email address, like orders@example.com");

export const discountText = z
  .string()
  .trim()
  .refine((v) => /^\d{1,2}(\.\d{1,2})?$/.test(v) && Number(v) <= 95, "Enter a percentage between 0 and 95, like 40 or 12.5");

const wholeNumber = (min: number, max: number, message: string) => z.string().trim().refine((v) => v === "" || (/^\d+$/.test(v) && Number(v) >= min && Number(v) <= max), message);

export const supplierSchema = z.object({
  name: z.string().trim().min(2, "Enter the supplier's name").max(120, "Keep the name under 120 characters"),
  website: optionalUrl,
  contactName: text(120),
  orderEmail: optionalEmail,
  phone: z.string().trim().refine((v) => v === "" || /^[+()\d\s-]{6,20}$/.test(v), "Enter a phone number using digits, spaces, + or brackets"),
  accountNumber: text(80),
  defaultDiscount: discountText,
  leadTimeDays: wholeNumber(0, 365, "Enter a number of days between 0 and 365"),
  freightNote: text(300),
  notes: text(4000),
  active: z.boolean(),
});
export type SupplierInput = z.infer<typeof supplierSchema>;

export const ruleSchema = z.object({
  matchType: z.enum(["brand", "category"], "Choose brand or category"),
  matchValue: z.string().trim().min(1, "Enter the brand or category this applies to").max(80, "Keep this under 80 characters"),
  discount: discountText,
});
export type RuleInput = z.infer<typeof ruleSchema>;

export const credentialsSchema = z.object({
  loginUrl: optionalUrl,
  username: z.string().trim().min(1, "Enter the username or email for the trade account").max(200),
  password: z.string().min(1, "Enter the password for the trade account").max(200),
});
export type CredentialsInput = z.infer<typeof credentialsSchema>;

export const urlLines = (value: string) =>
  value
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

export const scrapeConfigSchema = z.object({
  tier: z.enum(["structured", "html_ai", "browser"], "Choose how to read this supplier's site"),
  startUrls: z
    .string()
    .trim()
    .refine((v) => urlLines(v).length >= 1, "Add at least one page to start from")
    .refine((v) => urlLines(v).length <= 10, "Use 10 start pages or fewer")
    .refine((v) => urlLines(v).every(isWebUrl), "Each line must be a full web link starting with https://"),
  schedule: z.enum(["off", "daily", "weekly", "monthly"], "Choose how often to check"),
  useProxy: z.boolean(),
  maxProducts: z.string().trim().refine((v) => /^\d+$/.test(v) && Number(v) >= 1 && Number(v) <= 5000, "Enter a limit between 1 and 5,000"),
});
export type ScrapeConfigInput = z.infer<typeof scrapeConfigSchema>;

const mm = wholeNumber(1, 20000, "Enter millimetres between 1 and 20,000");

export const productSchema = z.object({
  supplierId: z.uuid("Choose a supplier"),
  name: z.string().trim().min(2, "Enter the product name").max(200, "Keep the name under 200 characters"),
  brand: text(120),
  category: text(120),
  description: text(4000),
  url: optionalUrl,
  imageUrl: optionalUrl,
  widthMm: mm,
  depthMm: mm,
  heightMm: mm,
  materials: text(300),
  colour: text(120),
  sku: text(80),
  retail: moneyText,
  trade: moneyText,
});
export type ProductInput = z.infer<typeof productSchema>;

export const variantPriceSchema = z.object({ retail: moneyText, trade: moneyText });
export type VariantPriceInput = z.infer<typeof variantPriceSchema>;

export const tierLabels = { structured: "Product Feed and Page Data", html_ai: "Read Pages With AI", browser: "Signed In Trade Portal" } as const;
export const scheduleLabels = { off: "Only When I Ask", daily: "Every Day", weekly: "Every Week", monthly: "Every Month" } as const;
export const runStatusLabels = { queued: "Waiting to start", running: "Running", succeeded: "Finished", partial: "Finished with gaps", failed: "Failed" } as const;

export function nextRunAfter(schedule: keyof typeof scheduleLabels, from: Date): Date | null {
  const days = { off: null, daily: 1, weekly: 7, monthly: 30 }[schedule];
  return days === null ? null : new Date(from.getTime() + days * 24 * 60 * 60 * 1000);
}

export const toInt = (v: string) => (v === "" ? null : Number(v));
export const discountToBps = (v: string) => Math.round(Number(v) * 100);
