import { z } from "zod";

// The enquiry the studio's website posts to POST /api/public/enquiry. This file imports nothing but zod, so
// the website can copy it as is and check the form with the same rules before it posts.

// ----- Cleaning: plain text only -----

// Control characters, and the invisible marks that can hide or reorder text.
const controls = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\u200B-\u200F\u2028-\u202E\u2060-\u2064\uFEFF]/g;
// Anything shaped like an HTML tag or comment. "Under < 50k" is left alone: a tag starts with a letter.
const tags = /<!--[\s\S]*?-->|<\/?[a-zA-Z][^>]*>/g;

/** Plain text with paragraphs kept: no HTML tags, no control characters, tidy line breaks. */
export function cleanText(value: string): string {
  let text = value.replace(/\r\n?/g, "\n").replace(controls, "");
  // Removing a tag can join two halves into a new one, so repeat until nothing changes.
  for (let previous = ""; previous !== text; ) {
    previous = text;
    text = text.replace(tags, "");
  }
  return text
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** Plain text on one line. */
export function cleanLine(value: string): string {
  return cleanText(value).replace(/\s+/g, " ").trim();
}

// ----- The fixed lists. The website shows the labels and posts the values. -----

export const enquiryProjectTypes = [
  { value: "furniture_styling", label: "Furniture and Styling" },
  { value: "interiors_finishes", label: "Interiors and Finishes" },
  { value: "full_interior_design", label: "Full Interior Design" },
  { value: "not_sure", label: "Not Sure Yet" },
] as const;

// estimateCents is the budget estimate saved on the lead, in cents including GST: the middle of a band, or
// the edge of an open ended one. The band itself is always kept in the lead's notes.
export const enquiryBudgetRanges = [
  { value: "under_10k", label: "Under $10,000", estimateCents: 10_000_00 },
  { value: "10k_to_25k", label: "$10,000 to $25,000", estimateCents: 17_500_00 },
  { value: "25k_to_50k", label: "$25,000 to $50,000", estimateCents: 37_500_00 },
  { value: "50k_to_100k", label: "$50,000 to $100,000", estimateCents: 75_000_00 },
  { value: "100k_to_250k", label: "$100,000 to $250,000", estimateCents: 175_000_00 },
  { value: "over_250k", label: "Over $250,000", estimateCents: 250_000_00 },
  { value: "not_sure", label: "Not Sure Yet", estimateCents: null },
] as const;

export const enquiryTimings = [
  { value: "asap", label: "As Soon as Possible" },
  { value: "within_3_months", label: "Within 3 Months" },
  { value: "3_to_6_months", label: "In 3 to 6 Months" },
  { value: "6_to_12_months", label: "In 6 to 12 Months" },
  { value: "over_12_months", label: "More Than a Year Away" },
  { value: "flexible", label: "Flexible" },
] as const;

// source is the lead source in the platform: referral, website, instagram, repeat_client or other.
export const enquiryHeardFrom = [
  { value: "google", label: "Google Search", source: "website" },
  { value: "instagram", label: "Instagram", source: "instagram" },
  { value: "facebook", label: "Facebook", source: "other" },
  { value: "pinterest", label: "Pinterest", source: "other" },
  { value: "referral", label: "Friend or Family", source: "referral" },
  { value: "word_of_mouth", label: "Word of Mouth or Referral", source: "referral" },
  { value: "past_client", label: "Worked With the Studio Before", source: "repeat_client" },
  { value: "other", label: "Somewhere Else", source: "other" },
] as const;

export type EnquiryProjectType = (typeof enquiryProjectTypes)[number]["value"];
export type EnquiryBudgetRange = (typeof enquiryBudgetRanges)[number]["value"];
export type EnquiryTiming = (typeof enquiryTimings)[number]["value"];
export type EnquiryHeardFrom = (typeof enquiryHeardFrom)[number]["value"];

const valuesOf = <T extends readonly { value: string }[]>(list: T) => list.map((item) => item.value) as [T[number]["value"], ...T[number]["value"][]];

// ----- Mobile numbers -----

export const mobileMessage = "Enter an Australian mobile number, like 0412 345 678 or +61 412 345 678";

/**
 * An Australian mobile as +614xxxxxxxx, or null when it is not one. Accepts 04xx xxx xxx, +61 4xx xxx xxx,
 * 61 4xx xxx xxx and +61 (0)4xx xxx xxx, with spaces, hyphens, dots or brackets between the digits.
 */
export function normaliseMobile(value: string): string | null {
  const compact = value.replace(/[\s().-]/g, "");
  const found = compact.match(/^(?:\+?61|0|\+?610)(4\d{8})$/);
  return found ? `+61${found[1]}` : null;
}

// ----- Consent: the two tick boxes, with the exact words shown beside each -----

/** Beside the required box. The form cannot be sent without it. It is not consent to marketing. */
export const contactConsentLabel = "I agree to be contacted about my enquiry.";
/** Beside the separate, optional box. Never ticked for the visitor. Only this one allows news and offers. */
export const marketingConsentLabel = "I would also like to receive news and offers by email. I can unsubscribe at any time.";

// ----- Field builders -----

const optionalLine = (max: number) =>
  z
    .string("Enter this as text")
    .nullish()
    .transform((v) => (v ? cleanLine(v) : ""))
    .pipe(z.string().max(max, `Keep this under ${max} characters`))
    .transform((v) => v || undefined);

// An answer from a fixed list. Left out, null and "" all mean no answer.
const optionalChoice = <T extends [string, ...string[]]>(values: T, message: string) =>
  z
    .union([z.enum(values), z.literal(""), z.null()], message)
    .optional()
    .transform((v) => (v ? (v as T[number]) : undefined));

// Extra context never stops an enquiry: anything that is not a short piece of text is dropped.
const contextLine = (max: number) =>
  z
    .string()
    .nullish()
    .catch(undefined)
    .transform((v) => (v ? cleanLine(v).slice(0, max) || undefined : undefined));

const contextUrl = z
  .string()
  .nullish()
  .catch(undefined)
  .transform((v) => {
    const text = v ? cleanLine(v) : "";
    if (!text || text.length > 500) return undefined;
    try {
      const url = new URL(text);
      return url.protocol === "https:" || url.protocol === "http:" ? url.toString() : undefined;
    } catch {
      return undefined;
    }
  });

const contextSchema = z.object({
  /** The page the form was on. */
  pageUrl: contextUrl,
  /** Where the visitor came from before the website. */
  referrer: contextUrl,
  utmSource: contextLine(120),
  utmMedium: contextLine(120),
  utmCampaign: contextLine(120),
  utmTerm: contextLine(120),
  utmContent: contextLine(120),
});

// ----- The enquiry -----

export const enquirySchema = z.object({
  /** A UUID the website makes once per submission and sends again on every retry, so a retry never makes a second lead. */
  enquiryId: z
    .string("Send the enquiry's id")
    .trim()
    .toLowerCase()
    .pipe(z.uuid("The enquiry id must be a UUID")),
  fullName: z
    .string("Enter your full name")
    .transform(cleanLine)
    .pipe(z.string().min(2, "Enter your full name").max(120, "Keep the name under 120 characters")),
  email: z
    .string("Enter your email address")
    .transform((v) => cleanLine(v).toLowerCase())
    .pipe(z.string().min(1, "Enter your email address").max(254, "That email address is too long").pipe(z.email("Enter a valid email address, like name@example.com"))),
  mobile: z
    .string(mobileMessage)
    .nullish()
    .transform((v, ctx) => {
      const text = v ? cleanLine(v) : "";
      if (!text) return undefined;
      const mobile = normaliseMobile(text);
      if (!mobile) {
        ctx.issues.push({ code: "custom", message: mobileMessage, input: v });
        return z.NEVER;
      }
      return mobile;
    }),
  suburb: optionalLine(80),
  projectType: optionalChoice(valuesOf(enquiryProjectTypes), "Choose the kind of project from the list").transform((v) => v ?? "not_sure"),
  rooms: z
    .array(z.string("Enter each room as text").max(200, "Keep each room under 60 characters"), "Send the rooms as a list")
    .max(20, "List up to 20 rooms")
    .nullish()
    .transform((list) => [...new Set((list ?? []).map(cleanLine).filter(Boolean))])
    .pipe(z.array(z.string().max(60, "Keep each room under 60 characters"))),
  budgetRange: optionalChoice(valuesOf(enquiryBudgetRanges), "Choose a budget range from the list"),
  timing: optionalChoice(valuesOf(enquiryTimings), "Choose the timing from the list"),
  heardFrom: optionalChoice(valuesOf(enquiryHeardFrom), "Choose how you heard about us from the list"),
  message: z
    .string("Tell us a little about your project")
    .transform(cleanText)
    .pipe(z.string().min(1, "Tell us a little about your project").max(4000, "Keep your message under 4,000 characters")),
  /** The required tick: contactConsentLabel. Allows messages about this enquiry only. */
  consent: z.literal(true, "Please agree to be contacted about your enquiry"),
  /** The optional tick: marketingConsentLabel. Left out, null or false all mean no. Only true means yes. */
  marketingConsent: z
    .boolean("Send true only when the box for news and offers was ticked")
    .nullish()
    .transform((v) => v === true),
  context: contextSchema.optional().catch(undefined),
});

/** What the website posts. */
export type EnquiryPayload = z.input<typeof enquirySchema>;
/** The enquiry after it has been checked and tidied. */
export type Enquiry = z.output<typeof enquirySchema>;

// ----- Labels and the mapping onto a lead -----

const labelIn = (list: readonly { value: string; label: string }[], value: string | undefined) => list.find((item) => item.value === value)?.label ?? null;

export const projectTypeLabel = (value: EnquiryProjectType | undefined) => labelIn(enquiryProjectTypes, value);
export const budgetRangeLabel = (value: EnquiryBudgetRange | undefined) => labelIn(enquiryBudgetRanges, value);
export const timingLabel = (value: EnquiryTiming | undefined) => labelIn(enquiryTimings, value);
export const heardFromLabel = (value: EnquiryHeardFrom | undefined) => labelIn(enquiryHeardFrom, value);

/** The budget estimate for a band, in integer cents, or null when there is no sensible figure. */
export function budgetEstimateCents(value: EnquiryBudgetRange | undefined): number | null {
  return enquiryBudgetRanges.find((band) => band.value === value)?.estimateCents ?? null;
}

/** The lead source for an answer to "how did you hear about us". No answer means the website. */
export function leadSourceFor(value: EnquiryHeardFrom | undefined): "referral" | "website" | "instagram" | "repeat_client" | "other" {
  return enquiryHeardFrom.find((item) => item.value === value)?.source ?? "website";
}
