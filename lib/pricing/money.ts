// All money is held as integer cents. Never use floating point dollars for calculations.

const aud = new Intl.NumberFormat("en-AU", { style: "currency", currency: "AUD", minimumFractionDigits: 0, maximumFractionDigits: 0 });
const audCents = new Intl.NumberFormat("en-AU", { style: "currency", currency: "AUD", minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const MAX_CENTS = 2_000_000_000; // $20m, also keeps values inside a 32 bit integer column

// Accepts "45000", "45,000", "$45,000.50". Returns null when the text is not a valid amount.
export function parseMoney(input: string | null | undefined): number | null {
  if (input == null) return null;
  const cleaned = input.replace(/[$,\s]/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return null;
  const [dollars, fraction = ""] = cleaned.split(".");
  const cents = Number(dollars) * 100 + Number(fraction.padEnd(2, "0"));
  return Number.isSafeInteger(cents) && cents <= MAX_CENTS ? cents : null;
}

export function formatMoney(cents: number | null | undefined): string {
  if (cents == null) return "Not set";
  return cents % 100 === 0 ? aud.format(cents / 100) : audCents.format(cents / 100);
}

// Plain number text for form fields, for example 4500050 becomes "45000.50".
export function moneyInputValue(cents: number | null | undefined): string {
  if (cents == null) return "";
  return cents % 100 === 0 ? String(cents / 100) : (cents / 100).toFixed(2);
}

export function dollarsToCents(dollars: number): number {
  return Math.round(dollars * 100);
}

export const GST_RATE_BPS = 1000; // 10%

export function splitGst(cents: number, gstInclusive: boolean): { exGst: number; gst: number; incGst: number } {
  if (gstInclusive) {
    const exGst = Math.round((cents * 10000) / (10000 + GST_RATE_BPS));
    return { exGst, gst: cents - exGst, incGst: cents };
  }
  const gst = Math.round((cents * GST_RATE_BPS) / 10000);
  return { exGst: cents, gst, incGst: cents + gst };
}

export function formatPercent(bps: number): string {
  return `${Number((bps / 100).toFixed(2))}%`;
}
