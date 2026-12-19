// Tidies what was typed into a field when the field is left, so it reads the way people expect and passes the same
// zod check the server runs. Anything that cannot be tidied is returned as typed, and the check then says what is wrong.

import { formatAbn } from "@/lib/validation/common";

export type FieldFormat = "email" | "money" | "dollars" | "url" | "abn" | "postcode" | "whole" | "percent" | "number";

const grouped = new Intl.NumberFormat("en-AU", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** An email address, trimmed and in lower case. */
export function tidyEmail(value: string): string {
  return value.trim().toLowerCase();
}

/** Dollars with commas and two decimals, such as 2,500.00. A $ sign, spaces and commas typed are accepted. */
export function tidyMoney(value: string): string {
  const cleaned = value.replace(/[$,\s]/g, "");
  if (cleaned === "") return "";
  if (!/^\d+(\.\d{0,2})?$/.test(cleaned)) return value.trim();
  return grouped.format(Number(cleaned));
}

const wholeDollars = new Intl.NumberFormat("en-AU", { maximumFractionDigits: 0 });

/**
 * Whole dollars with commas, such as 85,000, for budgets. A $ sign and commas typed are accepted. An amount typed
 * with cents keeps them, as 85,000.50, so nothing typed is lost.
 */
export function tidyDollars(value: string): string {
  const tidied = tidyMoney(value);
  return tidied.endsWith(".00") ? wholeDollars.format(Number(tidied.replace(/,/g, ""))) : tidied;
}

/** A web address, with https:// added when it was left off. */
export function tidyUrl(value: string): string {
  const trimmed = value.trim();
  if (trimmed === "" || /^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed)) return trimmed;
  // Something that looks like a domain, such as studioanju.com.au or www.maker.com/trade.
  return /^[^\s/]+\.[^\s/]{2,}(\/\S*)?$/.test(trimmed) ? `https://${trimmed}` : trimmed;
}

/** An ABN in the way it is printed, 51 824 753 556. */
export function tidyAbn(value: string): string {
  const digits = value.replace(/\D/g, "");
  return digits.length === 11 ? formatAbn(digits) : value.trim();
}

/** A postcode: its digits only. */
export function tidyPostcode(value: string): string {
  const trimmed = value.trim();
  return /^\d[\d\s]*$/.test(trimmed) ? trimmed.replace(/\s/g, "") : trimmed;
}

/** A whole number such as a count of days, without spaces or thousands commas. */
export function tidyWhole(value: string): string {
  const cleaned = value.replace(/[,\s]/g, "");
  return /^\d+$/.test(cleaned) ? String(Number(cleaned)) : value.trim();
}

/** A percentage without the % sign or leading zeros, such as 12.5. */
export function tidyPercent(value: string): string {
  const cleaned = value.replace(/[%\s]/g, "");
  return /^\d+(\.\d+)?$/.test(cleaned) ? String(Number(cleaned)) : value.trim();
}

/** A measurement or other number, without spaces, commas or leading zeros, such as 4.2. */
export function tidyNumber(value: string): string {
  const cleaned = value.replace(/[,\s]/g, "");
  return /^\d+(\.\d+)?$/.test(cleaned) ? String(Number(cleaned)) : value.trim();
}

export const tidy: Record<FieldFormat, (value: string) => string> = {
  email: tidyEmail,
  money: tidyMoney,
  dollars: tidyDollars,
  url: tidyUrl,
  abn: tidyAbn,
  postcode: tidyPostcode,
  whole: tidyWhole,
  percent: tidyPercent,
  number: tidyNumber,
};

/** The keyboard a phone shows for each kind of field. */
export const formatInputMode: Record<FieldFormat, "email" | "decimal" | "url" | "numeric"> = {
  email: "email",
  money: "decimal",
  dollars: "decimal",
  url: "url",
  abn: "numeric",
  postcode: "numeric",
  whole: "numeric",
  percent: "decimal",
  number: "decimal",
};
