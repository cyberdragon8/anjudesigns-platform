import { createHash } from "node:crypto";
import type { SignedDocument } from "@/lib/db/schema/signatures";

// The pure parts of e-signatures: the document fingerprint, what the signer agrees to, how evidence is shown,
// and the states a request can be in. Nothing here touches the database, so all of it is unit tested.

export type { SignedDocument };

// Everything that can be sent for signature. The target is the proposal, presentation, agreement or variation
// with that id. An agreement for a lead has no project until it is signed. Every other kind belongs to one.
export const signatureKinds = ["proposal", "presentation", "agreement", "variation"] as const;
export type SignatureKind = (typeof signatureKinds)[number];
export const isSignatureKind = (kind: string): kind is SignatureKind => (signatureKinds as readonly string[]).includes(kind);

// The kinds sent from inside a project. Agreements are sent from Proposals instead.
export const projectSignatureKinds = ["proposal", "presentation", "variation"] as const;

// Where the studio works on the thing that was sent for signature.
export function signableHref(kind: string, projectId: string | null, targetId: string): string {
  if (kind === "agreement") return `/proposals/${targetId}`;
  if (!projectId) return "/projects";
  if (kind === "proposal") return `/projects/${projectId}/proposal`;
  if (kind === "variation") return `/projects/${projectId}/variations/${targetId}`;
  return `/projects/${projectId}/presentations/${targetId}`;
}

// The words beside the checkbox. Stored with every signature exactly as shown.
export const AGREEMENT_TEXT =
  "I have read this document and agree to its terms. I agree that typing my name and pressing Sign is my electronic signature, with the same effect as signing by hand.";

// The words beside the checkbox on an interior design agreement.
export const ACCEPT_TERMS_TEXT =
  "I have read and accept the terms of this agreement. I agree that typing my name and pressing Sign and Accept is my electronic signature, with the same effect as signing by hand.";

export const agreedTextFor = (kind: string) => (kind === "agreement" ? ACCEPT_TERMS_TEXT : AGREEMENT_TEXT);

// A drawn signature is kept as a small PNG. Anything bigger than this is refused.
export const MAX_DRAWN_SIGNATURE_LENGTH = 200_000;
export const isDrawnSignature = (value: string) => value.length <= MAX_DRAWN_SIGNATURE_LENGTH && /^data:image\/png;base64,[A-Za-z0-9+/]+={0,2}$/.test(value);

// JSON with object keys in a fixed order and no spacing, so the same document always gives the same text,
// whatever order its fields were written in.
export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value ?? null);
  if (Array.isArray(value)) return `[${value.map((v) => canonicalJson(v === undefined ? null : v)).join(",")}]`;
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, v]) => v !== undefined)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonicalJson(v)}`).join(",")}}`;
}

// Every string in a value with its line endings made the same.
function deepText<T>(value: T): T {
  if (typeof value === "string") return value.replace(/\r\n?/g, "\n") as T;
  if (Array.isArray(value)) return value.map(deepText) as T;
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, deepText(v)])) as T;
  return value;
}

// Text is compared as written, apart from line endings, which differ between devices.
function normalise(doc: SignedDocument): SignedDocument {
  const text = (s: string) => s.replace(/\r\n?/g, "\n");
  if (doc.kind === "agreement") return deepText(doc);
  if (doc.kind === "proposal") return { kind: "proposal", title: text(doc.title), sections: doc.sections.map((s) => ({ heading: text(s.heading), body: text(s.body) })) };
  if (doc.kind === "variation") return { ...doc, title: text(doc.title), reason: text(doc.reason), lines: doc.lines.map((l) => ({ ...l, description: text(l.description) })) };
  return { ...doc, title: text(doc.title), intro: doc.intro == null ? null : text(doc.intro) };
}

// The SHA-256 fingerprint of a document, as 64 lowercase hex characters.
export function documentHash(doc: SignedDocument): string {
  return createHash("sha256").update(canonicalJson(normalise(doc)), "utf8").digest("hex");
}

// The fingerprint in groups of eight, so people can compare it by eye.
export const groupedHash = (hash: string) => hash.match(/.{1,8}/g)?.join(" ") ?? hash;

// An address shown on a certificate with its last part hidden: 203.0.113.42 becomes 203.0.113.x, and an IPv6
// address keeps its first three groups.
export function maskIp(ip: string | null | undefined): string {
  const value = (ip ?? "").trim();
  if (!value || value === "unknown") return "Not recorded";
  const mapped = value.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/i);
  const v4 = mapped?.[1] ?? value;
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(v4)) return `${v4.split(".").slice(0, 3).join(".")}.x`;
  if (value.includes(":")) {
    const groups = value.split("::")[0].split(":").filter(Boolean);
    return `${groups.slice(0, 3).join(":")}:x:x`;
  }
  return "Not recorded";
}

// The first address in a forwarded-for list, as the platform reports it.
export function firstIp(forwardedFor: string | null | undefined, realIp?: string | null): string {
  return ((forwardedFor ?? "").split(",")[0] || realIp || "unknown").trim().slice(0, 60) || "unknown";
}

// A short, readable description of the device from its user agent, for the certificate.
export function describeDevice(userAgent: string | null | undefined): string {
  const ua = userAgent ?? "";
  if (!ua) return "Not recorded";
  const browser = /Edg\//.test(ua) ? "Edge" : /CriOS|Chrome\//.test(ua) ? "Chrome" : /FxiOS|Firefox\//.test(ua) ? "Firefox" : /Safari\//.test(ua) ? "Safari" : "a browser";
  const device = /iPad/.test(ua) ? "iPad" : /iPhone/.test(ua) ? "iPhone" : /Android/.test(ua) ? "Android" : /Macintosh|Mac OS X/.test(ua) ? "Mac" : /Windows/.test(ua) ? "Windows" : /Linux/.test(ua) ? "Linux" : "a device";
  return `${browser} on ${device}`;
}

export type RequestState = "sent" | "signed" | "declined" | "cancelled" | "expired";

export function requestState(request: { status: string; expiresAt: Date }, now = new Date()): RequestState {
  if (request.status === "signed" || request.status === "declined" || request.status === "cancelled") return request.status;
  return request.expiresAt.getTime() <= now.getTime() ? "expired" : "sent";
}

export const requestStateLabels: Record<RequestState, string> = { sent: "Sent", signed: "Signed", declined: "Declined", cancelled: "Cancelled", expired: "Expired" };
export const requestStateTones: Record<RequestState, "neutral" | "brand" | "good" | "warn"> = { sent: "brand", signed: "good", declined: "warn", cancelled: "neutral", expired: "neutral" };

// A request lasts a set number of days, from 1 to 60.
export function signingExpiry(days: number, from = new Date()): Date {
  return new Date(from.getTime() + Math.min(60, Math.max(1, Math.round(days))) * 24 * 60 * 60 * 1000);
}

// Whether a proposal can still be edited. Once it is out for signature, or signed, it is fixed.
export const locksDocument = (states: RequestState[]) => states.some((s) => s === "sent" || s === "signed");

const signedStamp = new Intl.DateTimeFormat("en-AU", { day: "numeric", month: "long", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: "Australia/Brisbane" });
// When a document was signed, to the minute, in the studio's time zone.
export const formatSignedAt = (at: Date) => `${signedStamp.format(at)} Brisbane time`;
