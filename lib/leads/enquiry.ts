import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { formatTimestamp } from "@/lib/format";
import { budgetEstimateCents, budgetRangeLabel, heardFromLabel, leadSourceFor, projectTypeLabel, timingLabel, type Enquiry } from "@/lib/validation/enquiry";

// The pure parts of the website enquiry intake: checking the signature, choosing the studio, the id that
// makes a retried post safe, and how an enquiry becomes a lead and its note. Nothing here touches the
// database, so all of it is unit tested.

export const ENQUIRY_SIGNATURE_HEADER = "x-enquiry-signature";
export const ENQUIRY_TIMESTAMP_HEADER = "x-enquiry-timestamp";
/** The largest body accepted, in bytes. */
export const ENQUIRY_MAX_BYTES = 32 * 1024;
/** How far a request's timestamp may be from now, in seconds. */
export const ENQUIRY_MAX_AGE_SECONDS = 300;
/** The activity recorded against a lead that came from the website form. Its details hold where it came from. */
export const ENQUIRY_ACTION = "lead.enquiry_received";

// A secret too short to be a real one is treated as not set, so the route stays off.
export function enquirySecret(value: string | undefined | null): string | null {
  const secret = (value ?? "").trim();
  return secret.length >= 16 ? secret : null;
}

/** The signature the website sends: HMAC SHA-256 of "timestamp.body" with the shared secret, as lower case hex. */
export function signEnquiry(secret: string, timestamp: string | number, body: string): string {
  return createHmac("sha256", secret).update(`${timestamp}.${body}`, "utf8").digest("hex");
}

export type SignatureCheck = "ok" | "missing" | "stale" | "bad";

// The timestamp is in whole seconds since 1970. Anything more than five minutes old, or from the future, is
// refused so a captured request cannot be replayed later.
export function checkEnquirySignature(input: { secret: string | null | undefined; timestamp: string | null; signature: string | null; body: string; now?: number }): SignatureCheck {
  const { secret, timestamp, signature, body } = input;
  if (!secret || !timestamp || !signature) return "missing";
  if (!/^\d{1,12}$/.test(timestamp)) return "bad";
  if (Math.abs((input.now ?? Date.now()) / 1000 - Number(timestamp)) > ENQUIRY_MAX_AGE_SECONDS) return "stale";
  const given = signature.trim().replace(/^sha256=/i, "").toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(given)) return "bad";
  const expected = Buffer.from(signEnquiry(secret, timestamp, body), "hex");
  const provided = Buffer.from(given, "hex");
  return provided.length === expected.length && timingSafeEqual(provided, expected) ? "ok" : "bad";
}

// Studios made by the browser tests. They never receive real enquiries by default.
export const isTestStudioSlug = (slug: string) => slug.startsWith("e2e-");

/**
 * The studio that receives enquiries: the one named in ENQUIRY_STUDIO_SLUG, or the only real studio when
 * exactly one exists. A slug that matches nothing never falls back to another studio.
 */
export function pickEnquiryStudio<T extends { slug: string }>(studios: T[], slug: string | undefined | null): T | null {
  const wanted = (slug ?? "").trim().toLowerCase();
  if (wanted) return studios.find((s) => s.slug.toLowerCase() === wanted) ?? null;
  const real = studios.filter((s) => !isTestStudioSlug(s.slug));
  return real.length === 1 ? real[0] : null;
}

/**
 * The lead's id, worked out from the studio and the website's enquiry id. The same enquiry posted twice
 * asks for the same row, so the database itself refuses the second one. Shaped as a UUID.
 */
export function enquiryLeadId(studioId: string, enquiryId: string): string {
  const hex = createHash("sha256").update(`enquiry:${studioId}:${enquiryId.toLowerCase()}`).digest("hex");
  const variant = ((parseInt(hex[16], 16) & 0x3) | 0x8).toString(16);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-5${hex.slice(13, 16)}-${variant}${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

/** The note on the lead: their message first, then each extra answer on its own line. */
export function enquiryNote(enquiry: Enquiry, receivedAt: Date): string {
  const answers = [
    enquiry.suburb ? `Suburb: ${enquiry.suburb}` : null,
    `Project Type: ${projectTypeLabel(enquiry.projectType)}`,
    enquiry.budgetRange ? `Budget Range: ${budgetRangeLabel(enquiry.budgetRange)}` : null,
    enquiry.timing ? `Timing: ${timingLabel(enquiry.timing)}` : null,
    enquiry.heardFrom ? `Heard About the Studio: ${heardFromLabel(enquiry.heardFrom)}` : null,
    "Agreed to Be Contacted: Yes",
    `Asked for News and Offers: ${enquiry.marketingConsent ? "Yes" : "No"}`,
  ].filter(Boolean);
  return [`Website enquiry, received ${formatTimestamp(receivedAt)}.`, enquiry.message, answers.join("\n")].join("\n\n");
}

/** The lead an enquiry becomes. Nobody in the studio created it, so createdBy stays empty. */
export function enquiryLeadValues(studioId: string, enquiry: Enquiry, receivedAt: Date) {
  return {
    id: enquiryLeadId(studioId, enquiry.enquiryId),
    studioId,
    clientName: enquiry.fullName,
    email: enquiry.email,
    phone: enquiry.mobile ?? null,
    source: leadSourceFor(enquiry.heardFrom),
    proposalType: enquiry.projectType === "not_sure" ? null : enquiry.projectType,
    rooms: enquiry.rooms,
    budgetCents: budgetEstimateCents(enquiry.budgetRange),
    notes: enquiryNote(enquiry, receivedAt),
    status: "new" as const,
    createdAt: receivedAt,
    updatedAt: receivedAt,
  };
}

/** Where the enquiry came from, kept with the lead's activity: the page, the referrer and any campaign tags. */
export function enquiryMeta(enquiry: Enquiry): Record<string, unknown> {
  const c: NonNullable<Enquiry["context"]> | Record<string, undefined> = enquiry.context ?? {};
  const meta: Record<string, unknown> = { enquiryId: enquiry.enquiryId, name: enquiry.fullName };
  const extras = { pageUrl: c.pageUrl, referrer: c.referrer, utmSource: c.utmSource, utmMedium: c.utmMedium, utmCampaign: c.utmCampaign, utmTerm: c.utmTerm, utmContent: c.utmContent, budgetRange: enquiry.budgetRange, timing: enquiry.timing, heardFrom: enquiry.heardFrom, marketingConsent: enquiry.marketingConsent };
  for (const [key, value] of Object.entries(extras)) if (value) meta[key] = value;
  return meta;
}

/** marketingConsent is true only when the person ticked the separate box for news and offers. */
export type EnquiryOrigin = { receivedAt: Date; pageUrl: string | null; pageLabel: string | null; referrer: string | null; campaign: string | null; marketingConsent: boolean };

const webAddress = (value: unknown): URL | null => {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:" ? url : null;
  } catch {
    return null;
  }
};

/** Reads the saved details back for the lead page. Only web addresses are ever offered as links. */
export function enquiryOriginFrom(meta: Record<string, unknown> | null | undefined, receivedAt: Date): EnquiryOrigin {
  const m = meta ?? {};
  const page = webAddress(m.pageUrl);
  const referrer = webAddress(m.referrer);
  const campaign = [m.utmSource, m.utmMedium, m.utmCampaign].filter((v): v is string => typeof v === "string" && v.trim() !== "").join(", ");
  return {
    receivedAt,
    pageUrl: page ? page.toString() : null,
    pageLabel: page ? `${page.host}${page.pathname === "/" ? "" : page.pathname}` : null,
    referrer: referrer ? referrer.host : null,
    campaign: campaign || null,
    marketingConsent: m.marketingConsent === true,
  };
}

const looksLikeEmail = (value: string | null | undefined) => /^[^\s@<>",]+@[^\s@<>",]+\.[^\s@<>",]+$/.test((value ?? "").trim());

/**
 * Where a reply to the enquiry acknowledgement goes, and which address that is: the studio's own email from its
 * proposal settings (the details it shows clients), else the studio's own sending address from Email settings,
 * else the platform's contact address. Null when none is set, in which case the email still goes and a reply goes
 * to the platform's from address.
 */
export function enquiryReplyTo(input: { studioEmail?: string | null; sendingAddress?: string | null; platformEmail?: string | null }): { address: string; source: "studio" | "sending_address" | "platform" } | null {
  if (looksLikeEmail(input.studioEmail)) return { address: input.studioEmail!.trim(), source: "studio" };
  if (looksLikeEmail(input.sendingAddress)) return { address: input.sendingAddress!.trim(), source: "sending_address" };
  if (looksLikeEmail(input.platformEmail)) return { address: input.platformEmail!.trim(), source: "platform" };
  return null;
}

/** The studio's public website, where the acknowledgement points people at its projects. */
export function studioSiteUrl(rootDomain = process.env.NEXT_PUBLIC_ROOT_DOMAIN): string {
  return `https://${(rootDomain || "studioanju.com.au").replace(/^https?:\/\//, "").replace(/\/+$/, "")}`;
}
