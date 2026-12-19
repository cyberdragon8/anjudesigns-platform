import { z } from "zod";
import { parseMoney } from "@/lib/pricing/money";

// The checks every form shares: email addresses, Australian phone numbers, ABNs, postcodes, web links, money and
// percentages. Browser forms and server actions use the same ones, so a value is judged the same way in both
// places. Phone numbers and emails come out tidied, ready to store. Pure functions, unit tested.

export const messages = {
  email: "Enter an email address like name@example.com",
  emailTooLong: "That email address is too long",
  auMobile: "Enter an Australian mobile like 0412 345 678",
  auPhone: "Enter an Australian phone number with its area code",
  abn: "Enter a valid 11 digit ABN",
  postcode: "Enter a 4 digit postcode",
  url: "Enter a full web link starting with https://",
  urlTooLong: "That link is too long",
  money: "Enter an amount in dollars, like 2500 or 2,500.50",
} as const;

// ---------------------------------------------------------------------------------------------------------------
// Email

const EMAIL_MAX = 254;
const emailFormat = z.email();

/** True for one bare address such as name@example.com. */
export function isEmailAddress(value: string | null | undefined): boolean {
  const v = (value ?? "").trim();
  return v.length <= EMAIL_MAX && emailFormat.safeParse(v).success;
}

/** A required email address. Trimmed and lower cased. */
export const email = z
  .string()
  .trim()
  .toLowerCase()
  .max(EMAIL_MAX, messages.emailTooLong)
  .refine((v) => emailFormat.safeParse(v).success, messages.email);

/** An email address, or empty. */
export const optionalEmail = z
  .string()
  .trim()
  .toLowerCase()
  .max(EMAIL_MAX, messages.emailTooLong)
  .refine((v) => v === "" || emailFormat.safeParse(v).success, messages.email);

// ---------------------------------------------------------------------------------------------------------------
// Australian phone numbers

// Spaces, dashes, dots and brackets are how people group digits. Anything else left over is a mistake.
const ungroup = (value: string) => value.replace(/[\s\-.()]/g, "");

/** Any way of typing an Australian mobile, as +614xxxxxxxx. Null when it is not one. */
export function normaliseAuMobile(value: string | null | undefined): string | null {
  // +61 (0) 412 345 678 is common on business cards, so a zero after the country code is allowed.
  const m = ungroup(value ?? "").match(/^(?:\+?610?|0)(4\d{8})$/);
  return m ? `+61${m[1]}` : null;
}

/**
 * An Australian mobile or landline with its area code, as +61xxxxxxxxx. 13, 1300 and 1800 numbers have no
 * international form and are kept as their digits. Null when it is none of these.
 */
export function normaliseAuPhone(value: string | null | undefined): string | null {
  const v = ungroup(value ?? "");
  const national = v.match(/^(?:\+?610?|0)([23478]\d{8})$/);
  if (national) return `+61${national[1]}`;
  if (/^13\d{4}$/.test(v) || /^1[38]00\d{6}$/.test(v)) return v;
  return null;
}

/** A mobile as people read it: 0412 345 678. Anything that is not an Australian mobile comes back unchanged. */
export function formatAuMobile(value: string | null | undefined): string {
  const n = normaliseAuMobile(value);
  if (!n) return (value ?? "").trim();
  return `0${n.slice(3, 6)} ${n.slice(6, 9)} ${n.slice(9)}`;
}

/**
 * A phone number as people read it: 0412 345 678, 02 9123 4567, 1300 123 456 or 13 12 34. Anything that is not an
 * Australian number, such as one saved before numbers were checked, comes back unchanged.
 */
export function formatAuPhone(value: string | null | undefined): string {
  const n = normaliseAuPhone(value);
  if (!n) return (value ?? "").trim();
  if (n.startsWith("+614")) return formatAuMobile(n);
  if (n.startsWith("+61")) return `0${n.slice(3, 4)} ${n.slice(4, 8)} ${n.slice(8)}`;
  if (n.length === 6) return `${n.slice(0, 2)} ${n.slice(2, 4)} ${n.slice(4)}`;
  return `${n.slice(0, 4)} ${n.slice(4, 7)} ${n.slice(7)}`;
}

/** A number for a tel: link. The stored form when it is Australian, otherwise the digits as typed. */
export function telHref(value: string | null | undefined): string {
  return `tel:${normaliseAuPhone(value) ?? (value ?? "").replace(/[^\d+]/g, "")}`;
}

const normalised = (normalise: (value: string) => string | null, message: string, allowEmpty: boolean) =>
  z
    .string()
    .trim()
    .max(30, message)
    .transform((value, ctx) => {
      if (allowEmpty && value === "") return "";
      const out = normalise(value);
      if (out === null) {
        ctx.addIssue({ code: "custom", message });
        return z.NEVER;
      }
      return out;
    });

/** A required Australian mobile. Use for any number that is sent text messages. Stored as +614xxxxxxxx. */
export const auMobile = normalised(normaliseAuMobile, messages.auMobile, false);
/** An Australian mobile, or empty. */
export const optionalAuMobile = normalised(normaliseAuMobile, messages.auMobile, true);
/** A required Australian landline, mobile, or 13, 1300 or 1800 number. */
export const auPhone = normalised(normaliseAuPhone, messages.auPhone, false);
/** An Australian phone number, or empty. */
export const optionalAuPhone = normalised(normaliseAuPhone, messages.auPhone, true);

// ---------------------------------------------------------------------------------------------------------------
// ABN and postcode

const ABN_WEIGHTS = [10, 1, 3, 5, 7, 9, 11, 13, 15, 17, 19];

/** The Australian Business Register's check: take one from the first digit, weight each digit, and the sum divides by 89. */
export function isAbn(value: string | null | undefined): boolean {
  const digits = (value ?? "").replace(/\s+/g, "");
  if (!/^\d{11}$/.test(digits)) return false;
  const sum = [...digits].reduce((total, d, i) => total + (Number(d) - (i === 0 ? 1 : 0)) * ABN_WEIGHTS[i], 0);
  return sum % 89 === 0;
}

/** An ABN as it is printed: 51 824 753 556. Anything else comes back unchanged. */
export function formatAbn(value: string | null | undefined): string {
  const digits = (value ?? "").replace(/\s+/g, "");
  if (!/^\d{11}$/.test(digits)) return (value ?? "").trim();
  return `${digits.slice(0, 2)} ${digits.slice(2, 5)} ${digits.slice(5, 8)} ${digits.slice(8)}`;
}

const abnOf = (allowEmpty: boolean) =>
  z
    .string()
    .trim()
    .max(20, messages.abn)
    .transform((value, ctx) => {
      if (allowEmpty && value === "") return "";
      if (!isAbn(value)) {
        ctx.addIssue({ code: "custom", message: messages.abn });
        return z.NEVER;
      }
      return value.replace(/\s+/g, "");
    });

/** A required ABN: 11 digits that pass the official check. Stored as the 11 digits. */
export const abn = abnOf(false);
/** An ABN, or empty. */
export const optionalAbn = abnOf(true);

/** A required Australian postcode. */
export const postcode = z.string().trim().regex(/^\d{4}$/, messages.postcode);
/** An Australian postcode, or empty. */
export const optionalPostcode = z.string().trim().regex(/^(\d{4})?$/, messages.postcode);

// ---------------------------------------------------------------------------------------------------------------
// Web links

const URL_MAX = 1000;

/** True for a full http or https link with a host. */
export function isWebUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return (parsed.protocol === "http:" || parsed.protocol === "https:") && Boolean(parsed.hostname);
  } catch {
    return false;
  }
}

/** A required web link. */
export const url = (message: string = messages.url) => z.string().trim().min(1, message).max(URL_MAX, messages.urlTooLong).refine(isWebUrl, message);
/** A web link, or empty. */
export const optionalUrl = (message: string = messages.url) =>
  z
    .string()
    .trim()
    .max(URL_MAX, messages.urlTooLong)
    .refine((v) => v === "" || isWebUrl(v), message);

// ---------------------------------------------------------------------------------------------------------------
// Money and percentages. These stay as the text typed, because forms show them again. Actions turn them into
// cents and basis points with parseMoney and percentToBps.

/** A required amount in dollars. With `positive`, more than zero. */
export const money = (message: string = messages.money, options: { positive?: boolean } = {}) =>
  z
    .string()
    .trim()
    .max(20, message)
    .refine((v) => {
      const cents = parseMoney(v);
      return cents !== null && (!options.positive || cents > 0);
    }, message);

/** An amount in dollars, or empty. */
export const optionalMoney = (message: string = messages.money) =>
  z
    .string()
    .trim()
    .max(20, message)
    .refine((v) => v === "" || parseMoney(v) !== null, message);

type PercentRange = { min?: number; max?: number; message?: string };

const isPercent = (v: string, min: number, max: number) => /^\d{1,3}(\.\d{1,2})?$/.test(v) && Number(v) >= min && Number(v) <= max;
const percentMessage = (min: number, max: number) => `Enter a percentage between ${min} and ${max}, like 25 or 12.5`;

/** A required percentage with up to two decimal places, from `min` (0) to `max` (100). */
export const percent = ({ min = 0, max = 100, message = percentMessage(min, max) }: PercentRange = {}) =>
  z
    .string()
    .trim()
    .refine((v) => isPercent(v, min, max), message);

/** A percentage, or empty. */
export const optionalPercent = ({ min = 0, max = 100, message = percentMessage(min, max) }: PercentRange = {}) =>
  z
    .string()
    .trim()
    .refine((v) => v === "" || isPercent(v, min, max), message);

export const percentToBps = (value: string) => Math.round(Number(value) * 100);
